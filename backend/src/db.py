"""PostgreSQL access layer for Lumio.

Every query runs through row-level security: the connection sets
``app.user_id`` (see database/tools/lumio.sql policies), so results are
isolated to the user that owns the ``DB`` instance. ``DB()`` without a
user id can only be used for ``login()`` (security-definer function).
"""
import os
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
import unicodedata
from uuid import UUID

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb


def _conn_params() -> dict:
    """DATABASE_URL (local dev) or the compose-mounted secrets."""
    url = os.environ.get("DATABASE_URL")
    if url:
        return {"conninfo": url, "client_encoding": "UTF8"}

    def secret(name: str) -> str:
        try:
            return Path(f"/run/secrets/{name}").read_text().strip()
        except OSError:
            return ""

    return {
        "host": os.environ.get("DB_HOST", "database"),
        "port": 5432,
        "dbname": secret("db_name"),
        "user": secret("db_user"),
        "password": secret("db_password"),
        "client_encoding": "UTF8",
    }


def _ser(row: dict | None) -> dict | None:
    """JSON-friendly row: UUID -> str, datetime -> ISO string."""
    if row is None:
        return None
    return {
        k: str(v) if isinstance(v, UUID) else v.isoformat() if isinstance(v, (date, datetime)) else float(v) if isinstance(v, Decimal) else v
        for k, v in row.items()
    }


class DB:
    """All SQL Lumio runs, one instance per request, scoped to one user by RLS.

    # ponytail: one new connection per `with` (no pool); psycopg_pool if
    # connection concurrency/latency ever becomes a problem.
    """

    _USER_COLS = "id, email, google_id, name, gender, age, language, created_at"
    _NOTE_COLS = "id, content, is_pinned, created_at, updated_at"
    _TASK_COLS = "id, title, done, priority, due_date, completed_at, created_at, updated_at"
    _EVENT_COLS = "id, title, description, start_time, end_time, all_day, color, training_session_id, workout_session_id, created_at, updated_at"
    _CHAT_COLS = "id, title, created_at, updated_at, context_summary"
    _MSG_COLS = "id, role, content, sources, structured, sent_at AS created_at"
    _DOC_COLS = (
        "id, folder, filename, file_type, file_size, storage_path,"
        " extracted_text, created_at, updated_at"
    )

    def __init__(self, user_id: str | None = None):
        self.user_id = user_id
        self.conn: psycopg.Connection | None = None

    def __enter__(self) -> "DB":
        self.conn = psycopg.connect(row_factory=dict_row, **_conn_params())
        self.conn.execute("SELECT set_config('app.user_id', %s, true)", [self.user_id or ""])
        return self

    def __exit__(self, *exc) -> None:
        try:
            if exc[0] is None:
                self.conn.commit()
            else:
                self.conn.rollback()
        finally:
            self.conn.close()

    # -- generic helpers --------------------------------------------------

    def fetch_all(self, sql: str, params: list | None = None) -> list[dict]:
        return [_ser(r) for r in self.conn.execute(sql, params or []).fetchall()]

    def fetch_one(self, sql: str, params: list | None = None) -> dict | None:
        return _ser(self.conn.execute(sql, params or []).fetchone())

    def execute(self, sql: str, params: list | None = None) -> None:
        self.conn.execute(sql, params or [])

    def _update(self, table: str, row_id: str, fields: dict, allowed: set, cols: str) -> dict | None:
        """UPDATE with whitelisted columns; column names come from code, never user input."""
        keys = [k for k in fields if k in allowed]
        if not keys:
            return self.fetch_one(f"SELECT {cols} FROM {table} WHERE id = %s", [row_id])
        sets = ", ".join(f"{k} = %s" for k in keys)
        params = [fields[k] for k in keys] + [row_id]
        return self.fetch_one(f"UPDATE {table} SET {sets} WHERE id = %s RETURNING {cols}", params)

    def lock_workspace(self) -> None:
        self.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", [self.user_id])

    # -- users ---------------------------------------------------------------

    def login(self, email: str, google_id: str | None) -> str:
        """Create-or-fetch the user row for an email (security definer, RLS-exempt)."""
        return self.fetch_one("SELECT lumio_login(%s, %s) AS id", [email, google_id])["id"]

    def get_user(self) -> dict | None:
        return self.fetch_one(f"SELECT {self._USER_COLS} FROM users")

    # -- optional read-only Gmail connection (ciphertext only) ------------
    def gmail_connection(self) -> dict | None:
        return self.fetch_one("SELECT account_email, status, encrypted_token FROM gmail_connections WHERE user_id = %s", [self.user_id])

    def save_gmail_connection(self, email: str, encrypted_token: str) -> None:
        self.execute("INSERT INTO gmail_connections (user_id, account_email, status, encrypted_token) VALUES (%s, %s, 'connected', %s) ON CONFLICT (user_id) DO UPDATE SET account_email = EXCLUDED.account_email, status = 'connected', encrypted_token = EXCLUDED.encrypted_token, updated_at = NOW()", [self.user_id, email, encrypted_token])

    def update_gmail_token(self, encrypted_token: str) -> None:
        self.execute("UPDATE gmail_connections SET encrypted_token = %s, status = 'connected', updated_at = NOW() WHERE user_id = %s", [encrypted_token, self.user_id])

    def mark_gmail_reauth(self) -> None:
        self.execute("UPDATE gmail_connections SET status = 'reauth_required', updated_at = NOW() WHERE user_id = %s", [self.user_id])

    def delete_gmail_connection(self) -> None:
        self.execute("DELETE FROM gmail_connections WHERE user_id = %s", [self.user_id])

    # -- session revocation (RLS-scoped) ---------------------------------
    # `password_updated_at` (or `created_at` while no password was ever set)
    # doubles as the session epoch: the session carries the value it was
    # created with, and any later change invalidates it. Logout bumps it,
    # revoking every session for the user.

    def get_auth_epoch(self) -> str | None:
        row = self.fetch_one(
            "SELECT COALESCE(password_updated_at, created_at)::text AS auth_epoch FROM users"
        )
        return row["auth_epoch"] if row else None

    def bump_auth_epoch(self) -> None:
        self.execute("UPDATE users SET password_updated_at = NOW() WHERE id = %s",
                     [self.user_id])


    # -- password auth (hash is never part of _USER_COLS) -----------------

    def get_credentials(self, email: str) -> dict | None:
        """{id, name, password_hash} for an email, or None (security definer, pre-session)."""
        return self.fetch_one("SELECT * FROM lumio_get_credentials(%s)", [email])

    def set_password_by_email(self, email: str, password_hash: str) -> str:
        """Create-or-update the user's password hash by email (security definer)."""
        return self.fetch_one("SELECT lumio_set_password(%s, %s) AS id", [email, password_hash])["id"]

    def register(self, email: str, name: str | None, password_hash: str) -> str | None:
        """Create a new password account; None if the email already has an account."""
        return self.fetch_one("SELECT lumio_register(%s, %s, %s) AS id",
                              [email, name, password_hash])["id"]

    def get_password_hash(self) -> str | None:
        row = self.fetch_one("SELECT password_hash FROM users")
        return row["password_hash"] if row else None

    def clear_password_hash(self) -> None:
        """Remove the current user's password (RLS-scoped)."""
        self.execute(
            "UPDATE users SET password_hash = NULL, password_updated_at = NULL WHERE id = %s",
            [self.user_id],
        )

    def set_password_hash(self, password_hash: str) -> None:
        """Update the current user's own hash (RLS-scoped)."""
        self.execute(
            "UPDATE users SET password_hash = %s, password_updated_at = NOW() WHERE id = %s",
            [password_hash, self.user_id],
        )

    def update_user(self, fields: dict) -> dict:
        return self._update("users", self.user_id, fields,
                            {"name", "gender", "age", "language"}, self._USER_COLS)

    # -- notes ------------------------------------------------------------------

    def list_notes(self) -> list[dict]:
        return self.fetch_all(f"SELECT {self._NOTE_COLS} FROM notes ORDER BY created_at")

    def create_note(self, content: str, is_pinned: bool = False) -> dict:
        return self.fetch_one(
            f"INSERT INTO notes (user_id, content, is_pinned) VALUES (%s, %s, %s) RETURNING {self._NOTE_COLS}",
            [self.user_id, content, is_pinned],
        )

    def update_note(self, note_id: str, content: str | None = None, is_pinned: bool | None = None) -> dict | None:
        fields = {k: v for k, v in {"content": content, "is_pinned": is_pinned}.items() if v is not None}
        return self._update("notes", note_id, fields, {"content", "is_pinned"}, self._NOTE_COLS)

    def delete_note(self, note_id: str) -> None:
        self.execute("DELETE FROM notes WHERE id = %s", [note_id])

    # -- tasks ---------------------------------------------------------------------

    def list_tasks(self) -> list[dict]:
        return self.fetch_all(f"SELECT {self._TASK_COLS} FROM tasks ORDER BY created_at")

    def create_task(self, title: str, priority: str = "normal", due_date: str | None = None, done: bool = False) -> dict:
        return self.fetch_one(
            f"INSERT INTO tasks (user_id, title, priority, due_date, done) VALUES (%s, %s, %s, %s, %s) RETURNING {self._TASK_COLS}",
            [self.user_id, title, priority, due_date, done],
        )

    def update_task(self, task_id: str, fields: dict) -> dict | None:
        return self._update("tasks", task_id, fields, {"title", "done", "priority", "due_date"}, self._TASK_COLS)

    def delete_task(self, task_id: str) -> None:
        self.execute("DELETE FROM tasks WHERE id = %s", [task_id])

    # -- calendar --------------------------------------------------------------------

    def list_events(self) -> list[dict]:
        return self.fetch_all(f"SELECT {self._EVENT_COLS} FROM calendar_events ORDER BY start_time")

    def calendar_events_between(self, start: datetime, end: datetime) -> list[dict]:
        return self.fetch_all(f"SELECT {self._EVENT_COLS} FROM calendar_events WHERE start_time < %s AND end_time > %s ORDER BY start_time,end_time", [end, start])

    def create_event(self, ev: dict) -> dict:
        self.lock_workspace()
        session_id = ev.get("training_session_id")
        if session_id:
            session = self.training_session(str(session_id))
            if not session:
                raise ValueError("Training session not found")
            if session.get("calendar_event_id"):
                raise ValueError("Training session is already scheduled")
            conflict = self.fetch_one("SELECT title FROM calendar_events WHERE start_time < %s AND end_time > %s ORDER BY start_time LIMIT 1", [ev["end_time"], ev["start_time"]])
            if conflict:
                raise ValueError(f"Workout time conflicts with {conflict['title']}")
        return self.fetch_one(
            "INSERT INTO calendar_events"
            " (user_id, title, description, start_time, end_time, all_day, color, training_session_id)"
            f" VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING {self._EVENT_COLS}",
            [self.user_id, ev["title"], ev.get("description") or "", ev["start_time"],
             ev["end_time"], bool(ev.get("all_day")), ev.get("color") or "#3b82f6", ev.get("training_session_id")],
        )

    def training_session(self, session_id: str) -> dict | None:
        return self.fetch_one(
            "SELECT id,plan_id,week_number,weekday,title,estimated_minutes,position,"
            "(SELECT id FROM calendar_events WHERE training_session_id=training_plan_sessions.id) AS calendar_event_id,"
            "(SELECT workout_session_id FROM calendar_events WHERE training_session_id=training_plan_sessions.id) AS workout_session_id "
            "FROM training_plan_sessions WHERE id=%s", [session_id])

    def update_event(self, event_id: str, fields: dict) -> dict | None:
        self.lock_workspace()
        current = self.fetch_one("SELECT id,title,start_time,end_time,training_session_id FROM calendar_events WHERE id=%s", [event_id])
        if current and current.get("training_session_id") and ({"start_time", "end_time", "all_day"} & fields.keys()):
            start = fields.get("start_time", current["start_time"])
            end = fields.get("end_time", current["end_time"])
            conflict = self.fetch_one("SELECT title FROM calendar_events WHERE id<>%s AND start_time < %s AND end_time > %s ORDER BY start_time LIMIT 1", [event_id, end, start])
            if conflict:
                raise ValueError(f"Workout time conflicts with {conflict['title']}")
        return self._update("calendar_events", event_id, fields,
                            {"title", "description", "start_time", "end_time", "all_day", "color"},
                            self._EVENT_COLS)

    def delete_event(self, event_id: str) -> None:
        self.lock_workspace()
        self.execute("DELETE FROM calendar_events WHERE id = %s", [event_id])

    # -- fitness and nutrition --------------------------------------------------

    def nutrition_goals(self) -> dict:
        row = self.fetch_one("SELECT user_id AS id, calories, protein_g, carbs_g, fat_g FROM nutrition_goals WHERE user_id = %s", [self.user_id])
        if row:
            return row
        return {"id": self.user_id, "calories": None, "protein_g": None, "carbs_g": None, "fat_g": None}

    def update_nutrition_goals(self, fields: dict) -> dict:
        goals = {**self.nutrition_goals(), **fields}
        if any(goals.get(key) is None for key in ("calories", "protein_g", "carbs_g", "fat_g")):
            raise ValueError("Set all nutrition targets before saving")
        source = fields.get("source", "manual")
        with self.conn.transaction():
            saved = self.fetch_one(
                "INSERT INTO nutrition_goals (user_id, calories, protein_g, carbs_g, fat_g, source) VALUES (%s,%s,%s,%s,%s,%s) "
                "ON CONFLICT (user_id) DO UPDATE SET calories=EXCLUDED.calories, protein_g=EXCLUDED.protein_g, "
                "carbs_g=EXCLUDED.carbs_g, fat_g=EXCLUDED.fat_g, source=EXCLUDED.source, updated_at=NOW() "
                "RETURNING user_id AS id, calories, protein_g, carbs_g, fat_g, source",
                [self.user_id, goals["calories"], goals["protein_g"], goals["carbs_g"], goals["fat_g"], source],
            )
            self.execute("INSERT INTO nutrition_goal_history(user_id,calories,protein_g,carbs_g,fat_g,source) VALUES(%s,%s,%s,%s,%s,%s)",
                         [self.user_id, saved["calories"], saved["protein_g"], saved["carbs_g"], saved["fat_g"], source])
        return saved

    def fitness_profile(self) -> dict:
        profile = self.fetch_one(
            "SELECT user_id AS id,height_cm,weight_kg,objectives,activity_level,dietary_restrictions,allergies,"
            "dietary_preferences,training_experience,available_equipment,preferred_training_days,"
            "preferred_workout_minutes,measurement_system,energy_equation,goal_type,target_weight_kg,target_date,"
            "weekly_rate_kg,onboarding_step,onboarding_completed,onboarding_skipped FROM fitness_profiles WHERE user_id=%s", [self.user_id])
        if profile is None:
            profile = {"id": self.user_id, "height_cm": None, "weight_kg": None, "objectives": [],
                       "activity_level": None, "dietary_restrictions": [], "allergies": [],
                       "dietary_preferences": [], "training_experience": None, "available_equipment": [],
                       "preferred_training_days": [], "preferred_workout_minutes": None, "measurement_system": "metric",
                       "energy_equation": None, "goal_type": None, "target_weight_kg": None, "target_date": None,
                       "weekly_rate_kg": None, "onboarding_step": 0, "onboarding_completed": False, "onboarding_skipped": False}
        user = self.get_user()
        profile["age"] = user.get("age") if user else None
        return profile

    def update_fitness_profile(self, fields: dict) -> dict:
        if "age" in fields:
            self.execute("UPDATE users SET age=%s WHERE id=%s", [fields.pop("age"), self.user_id])
        allowed = {"height_cm", "weight_kg", "objectives", "activity_level", "dietary_restrictions", "allergies",
                   "dietary_preferences", "training_experience", "available_equipment", "preferred_training_days",
                   "preferred_workout_minutes", "measurement_system", "energy_equation", "goal_type", "target_weight_kg",
                   "target_date", "weekly_rate_kg", "onboarding_step", "onboarding_completed", "onboarding_skipped"}
        current = self.fetch_one("SELECT user_id AS id,height_cm,weight_kg,objectives,activity_level,dietary_restrictions,allergies,"
            "dietary_preferences,training_experience,available_equipment,preferred_training_days,preferred_workout_minutes,measurement_system,"
            "energy_equation,goal_type,target_weight_kg,target_date,weekly_rate_kg,onboarding_step,onboarding_completed,onboarding_skipped "
            "FROM fitness_profiles WHERE user_id=%s", [self.user_id])
        defaults = {"height_cm": None,"weight_kg": None,"objectives": [],"activity_level": None,"dietary_restrictions": [],
            "allergies": [],"dietary_preferences": [],"training_experience": None,"available_equipment": [],
            "preferred_training_days": [],"preferred_workout_minutes": None,"measurement_system": "metric", "energy_equation": None,
            "goal_type": None,"target_weight_kg": None,"target_date": None,"weekly_rate_kg": None,"onboarding_step": 0,
            "onboarding_completed": False,"onboarding_skipped": False}
        values = {**defaults, **(current or {}), **{key: value for key, value in fields.items() if key in allowed}}
        cols = ("height_cm,weight_kg,objectives,activity_level,dietary_restrictions,allergies,dietary_preferences,training_experience,"
                "available_equipment,preferred_training_days,preferred_workout_minutes,measurement_system,energy_equation,goal_type,"
                "target_weight_kg,target_date,weekly_rate_kg,onboarding_step,onboarding_completed,onboarding_skipped")
        keys = tuple(cols.split(","))
        args = [values[key] for key in keys]
        return self.fetch_one(f"INSERT INTO fitness_profiles(user_id,{cols}) VALUES(%s," + ",".join(["%s"] * len(keys)) + ") "
            "ON CONFLICT(user_id) DO UPDATE SET " + ",".join(f"{key}=EXCLUDED.{key}" for key in keys) + ",updated_at=NOW() "
            f"RETURNING user_id AS id,{cols}", [self.user_id, *args])

    def weight_entries(self, start: date | None = None, end: date | None = None) -> list[dict]:
        return self.fetch_all("SELECT id,recorded_on,weight_kg,created_at,updated_at FROM fitness_weight_entries WHERE (%s::date IS NULL OR recorded_on >= %s) AND (%s::date IS NULL OR recorded_on <= %s) ORDER BY recorded_on DESC,id", [start,start,end,end])

    def save_weight_entry(self, recorded_on: date, weight_kg: float, entry_id: str | None = None) -> dict:
        with self.conn.transaction():
            if entry_id:
                saved = self.fetch_one("UPDATE fitness_weight_entries SET recorded_on=%s,weight_kg=%s,updated_at=NOW() WHERE id=%s RETURNING id,recorded_on,weight_kg,created_at,updated_at", [recorded_on,weight_kg,entry_id])
            else:
                saved = self.fetch_one("INSERT INTO fitness_weight_entries(user_id,recorded_on,weight_kg) VALUES(%s,%s,%s) ON CONFLICT(user_id,recorded_on) DO UPDATE SET weight_kg=EXCLUDED.weight_kg,updated_at=NOW() RETURNING id,recorded_on,weight_kg,created_at,updated_at", [self.user_id,recorded_on,weight_kg])
            if saved is None:
                return None
            self.execute("INSERT INTO fitness_profiles(user_id,weight_kg) VALUES(%s,%s) ON CONFLICT(user_id) DO UPDATE SET weight_kg=%s,updated_at=NOW()", [self.user_id,weight_kg,weight_kg])
        return saved

    def delete_weight_entry(self, entry_id: str) -> bool:
        with self.conn.transaction():
            result = self.conn.execute("DELETE FROM fitness_weight_entries WHERE id=%s", [entry_id])
            latest = self.fetch_one("SELECT weight_kg FROM fitness_weight_entries WHERE user_id=%s ORDER BY recorded_on DESC,id DESC LIMIT 1", [self.user_id])
            self.execute("INSERT INTO fitness_profiles(user_id,weight_kg) VALUES(%s,%s) ON CONFLICT(user_id) DO UPDATE SET weight_kg=%s,updated_at=NOW()", [self.user_id,latest["weight_kg"] if latest else None,latest["weight_kg"] if latest else None])
        return result.rowcount > 0

    def water_goal(self) -> dict:
        return self.fetch_one("SELECT target_ml FROM fitness_water_goals WHERE user_id=%s", [self.user_id]) or {"target_ml": None}

    def update_water_goal(self, target_ml: int) -> dict:
        return self.fetch_one("INSERT INTO fitness_water_goals(user_id,target_ml) VALUES(%s,%s) ON CONFLICT(user_id) DO UPDATE SET target_ml=EXCLUDED.target_ml,updated_at=NOW() RETURNING target_ml", [self.user_id,target_ml])

    def water_entries(self, start: datetime, end: datetime) -> list[dict]:
        return self.fetch_all("SELECT id,logged_at,amount_ml FROM fitness_water_entries WHERE logged_at >= %s AND logged_at < %s ORDER BY logged_at,id", [start,end])

    def add_water_entry(self, amount_ml: int, logged_at: datetime) -> dict:
        return self.fetch_one("INSERT INTO fitness_water_entries(user_id,amount_ml,logged_at) VALUES(%s,%s,%s) RETURNING id,logged_at,amount_ml", [self.user_id,amount_ml,logged_at])

    def update_water_entry(self, entry_id: str, amount_ml: int, logged_at: datetime | None = None) -> dict | None:
        return self.fetch_one("UPDATE fitness_water_entries SET amount_ml=%s,logged_at=COALESCE(%s,logged_at) WHERE id=%s RETURNING id,logged_at,amount_ml", [amount_ml,logged_at,entry_id])

    def delete_water_entry(self, entry_id: str) -> bool:
        return self.conn.execute("DELETE FROM fitness_water_entries WHERE id=%s", [entry_id]).rowcount > 0

    def nutrition_goal_history(self, limit: int = 50) -> list[dict]:
        return self.fetch_all("SELECT id,calories,protein_g,carbs_g,fat_g,source,created_at FROM nutrition_goal_history ORDER BY created_at DESC,id DESC LIMIT %s", [min(max(limit,1),100)])

    def fitness_progress(self, start: date | None, end: date, tz_name: str) -> dict:
        weights = self.weight_entries(start, end)
        nutrition = self.fetch_all("SELECT (eaten_at AT TIME ZONE %s)::date AS date,ROUND(SUM(calories),2) AS calories,ROUND(SUM(protein_g),2) AS protein_g,ROUND(SUM(carbs_g),2) AS carbs_g,ROUND(SUM(fat_g),2) AS fat_g FROM meal_entries WHERE (%s::date IS NULL OR (eaten_at AT TIME ZONE %s)::date >= %s) AND (eaten_at AT TIME ZONE %s)::date <= %s GROUP BY 1 ORDER BY 1", [tz_name,start,tz_name,start,tz_name,end])
        water = self.fetch_all("SELECT (logged_at AT TIME ZONE %s)::date AS date,SUM(amount_ml) AS amount_ml FROM fitness_water_entries WHERE (%s::date IS NULL OR (logged_at AT TIME ZONE %s)::date >= %s) AND (logged_at AT TIME ZONE %s)::date <= %s GROUP BY 1 ORDER BY 1", [tz_name,start,tz_name,start,tz_name,end])
        workouts = self.fetch_all("SELECT (s.started_at AT TIME ZONE %s)::date AS date,COUNT(DISTINCT s.id) AS count,COALESCE(SUM(ws.weight_kg*ws.reps),0) AS volume_kg_reps FROM workout_sessions s LEFT JOIN workout_exercises we ON we.session_id=s.id LEFT JOIN workout_sets ws ON ws.workout_exercise_id=we.id WHERE s.ended_at IS NOT NULL AND (%s::date IS NULL OR (s.started_at AT TIME ZONE %s)::date >= %s) AND (s.started_at AT TIME ZONE %s)::date <= %s GROUP BY 1 ORDER BY 1", [tz_name,start,tz_name,start,tz_name,end])
        return {"weights": weights, "nutrition": nutrition, "water": water, "workouts": workouts}

    def list_meals(self, start: datetime, end: datetime) -> list[dict]:
        return self.fetch_all(
            "SELECT id, eaten_at, meal_type, food_name, quantity_g, calories, protein_g, carbs_g, fat_g, source, source_id, source_planned_item_id "
            "FROM meal_entries WHERE eaten_at >= %s AND eaten_at < %s ORDER BY eaten_at, id", [start, end])

    def list_meal_plans(self, limit: int = 30) -> list[dict]:
        return self.fetch_all("SELECT id,title,start_date,end_date,source_document_id,created_at,updated_at FROM meal_plans ORDER BY updated_at DESC,id LIMIT %s", [min(max(limit,1),50)])

    def meal_plan(self, plan_id: str, lock: bool = False) -> dict | None:
        plan = self.fetch_one("SELECT id,title,start_date,end_date,source_document_id,created_at,updated_at FROM meal_plans WHERE id=%s" + (" FOR UPDATE" if lock else ""), [plan_id])
        if plan is None:
            return None
        plan["meals"] = self.fetch_all("SELECT id,planned_date,meal_type,title,position FROM planned_meals WHERE plan_id=%s ORDER BY planned_date,CASE meal_type WHEN 'breakfast' THEN 0 WHEN 'lunch' THEN 1 WHEN 'dinner' THEN 2 ELSE 3 END,position,id", [plan_id])
        for meal in plan["meals"]:
            meal["items"] = self.fetch_all("SELECT i.id,i.food_id,i.food_name,i.source,i.source_id,i.quantity_g,i.calories_per_100g,i.protein_per_100g,i.carbs_per_100g,i.fat_per_100g,i.position,EXISTS(SELECT 1 FROM meal_entries e WHERE e.source_planned_item_id=i.id) AS consumed FROM planned_meal_items i WHERE i.planned_meal_id=%s ORDER BY i.position,i.id", [meal["id"]])
            from .fitness import scale_nutrients
            for item in meal["items"]:
                item.update(scale_nutrients({"calories": item["calories_per_100g"], "protein_g": item["protein_per_100g"], "carbs_g": item["carbs_per_100g"], "fat_g": item["fat_per_100g"]}, float(item["quantity_g"])))
            meal["totals"] = {key: round(sum(float(item[key]) for item in meal["items"]), 2) for key in ("calories", "protein_g", "carbs_g", "fat_g")}
        return plan

    def save_meal_plan(self, title: str, start_date: str, end_date: str, meals: list[dict], source_document_id: str | None = None, plan_id: str | None = None) -> dict:
        if source_document_id and not self.fetch_one("SELECT id FROM documents WHERE id=%s", [source_document_id]):
            raise ValueError("Source document not found")
        with self.conn.transaction():
            if plan_id:
                existing = self.fetch_one("SELECT id FROM meal_plans WHERE id=%s FOR UPDATE", [plan_id])
                if not existing:
                    raise ValueError("Meal plan not found")
                consumed = self.fetch_one("SELECT 1 AS found FROM planned_meal_items i JOIN planned_meals m ON m.id=i.planned_meal_id WHERE m.plan_id=%s AND EXISTS (SELECT 1 FROM meal_entries e WHERE e.source_planned_item_id=i.id) LIMIT 1", [plan_id])
                if consumed:
                    raise ValueError("A plan with consumed meals cannot be overwritten; duplicate it instead")
                header = self.fetch_one("UPDATE meal_plans SET title=%s,start_date=%s,end_date=%s,source_document_id=%s,updated_at=NOW() WHERE id=%s RETURNING id", [title,start_date,end_date,source_document_id,plan_id])
                self.execute("DELETE FROM planned_meals WHERE plan_id=%s", [plan_id])
            else:
                header = self.fetch_one("INSERT INTO meal_plans(user_id,title,start_date,end_date,source_document_id) VALUES(%s,%s,%s,%s,%s) RETURNING id", [self.user_id,title,start_date,end_date,source_document_id])
            for meal in meals:
                planned = self.fetch_one("INSERT INTO planned_meals(user_id,plan_id,planned_date,meal_type,title,position) VALUES(%s,%s,%s,%s,%s,%s) RETURNING id", [self.user_id,header["id"],meal["planned_date"],meal["meal_type"],meal["title"],meal["position"]])
                for item in meal["items"]:
                    self.execute("INSERT INTO planned_meal_items(user_id,planned_meal_id,food_id,food_name,source,source_id,quantity_g,calories_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,position) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,planned["id"],item["food_id"],item["food_name"],item["source"],item.get("source_id"),item["quantity_g"],item["calories_per_100g"],item["protein_per_100g"],item["carbs_per_100g"],item["fat_per_100g"],item["position"]])
            self.refresh_shopping_lists_for_plan(str(header["id"]))
            return self.meal_plan(header["id"])

    def duplicate_meal_plan(self, plan_id: str, title: str | None = None) -> dict:
        plan = self.meal_plan(plan_id)
        if not plan:
            raise ValueError("Meal plan not found")
        duplicated = [{"planned_date": meal["planned_date"],"meal_type": meal["meal_type"],"title": meal["title"],"position": meal["position"],"items": [{key:item[key] for key in ("food_id","food_name","source","source_id","quantity_g","calories_per_100g","protein_per_100g","carbs_per_100g","fat_per_100g","position")} for item in meal["items"]]} for meal in plan["meals"]]
        return self.save_meal_plan(title or f"{plan['title']} (copy)",plan["start_date"],plan["end_date"],duplicated,plan.get("source_document_id"))

    def delete_meal_plan(self, plan_id: str) -> None:
        # Consumed diary snapshots remain intact; their optional plan link is nulled by FK.
        self.execute("DELETE FROM meal_plans WHERE id=%s", [plan_id])

    def restore_meal_plan(self, plan_id: str, plan: dict) -> dict:
        self.fetch_one("INSERT INTO meal_plans(id,user_id,title,start_date,end_date,source_document_id,created_at,updated_at) VALUES(%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id", [plan_id,self.user_id,plan['title'],plan['start_date'],plan['end_date'],plan.get('source_document_id'),plan.get('created_at') or datetime.now(timezone.utc),plan.get('updated_at') or datetime.now(timezone.utc)])
        for meal in plan['meals']:
            saved = self.fetch_one("INSERT INTO planned_meals(user_id,plan_id,planned_date,meal_type,title,position) VALUES(%s,%s,%s,%s,%s,%s) RETURNING id", [self.user_id,plan_id,meal['planned_date'],meal['meal_type'],meal.get('title',''),meal.get('position',0)])
            for item in meal['items']:
                self.execute("INSERT INTO planned_meal_items(user_id,planned_meal_id,food_id,food_name,source,source_id,quantity_g,calories_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,position) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,saved['id'],item['food_id'],item['food_name'],item['source'],item.get('source_id'),item['quantity_g'],item['calories_per_100g'],item['protein_per_100g'],item['carbs_per_100g'],item['fat_per_100g'],item.get('position',0)])
        return self.meal_plan(plan_id)

    def shopping_list(self, start_date: str, end_date: str, plan_ids: list[str] | None = None) -> list[dict]:
        return self.fetch_all("SELECT i.food_id,i.food_name,i.source,i.source_id,ROUND(SUM(i.quantity_g),2) AS quantity_g,COUNT(DISTINCT m.id) AS meal_uses FROM planned_meal_items i JOIN planned_meals m ON m.id=i.planned_meal_id JOIN meal_plans p ON p.id=m.plan_id WHERE m.planned_date >= %s AND m.planned_date <= %s AND (%s::uuid[] IS NULL OR p.id=ANY(%s::uuid[])) GROUP BY i.food_id,i.food_name,i.source,i.source_id ORDER BY i.food_name,i.food_id", [start_date,end_date,plan_ids,plan_ids])

    def create_shopping_list(self, title: str, start_date: str, end_date: str, plan_id: str | None = None, save_note: bool = False) -> dict:
        if plan_id and not self.meal_plan(plan_id):
            raise ValueError("Meal plan not found")
        with self.conn.transaction():
            saved = self.fetch_one("INSERT INTO nutrition_shopping_lists(user_id,plan_id,title,start_date,end_date) VALUES(%s,%s,%s,%s,%s) ON CONFLICT (user_id,plan_id,start_date,end_date) WHERE plan_id IS NOT NULL DO UPDATE SET title=EXCLUDED.title,updated_at=NOW() RETURNING id", [self.user_id,plan_id,title,start_date,end_date])
            if not self.fetch_one("SELECT 1 AS found FROM nutrition_shopping_items WHERE list_id=%s LIMIT 1",[saved["id"]]):
                for position, item in enumerate(self.shopping_list(start_date,end_date,[plan_id] if plan_id else None)):
                    self.execute("INSERT INTO nutrition_shopping_items(user_id,list_id,food_id,food_name,source,source_id,quantity_g,position) VALUES(%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,saved["id"],item["food_id"],item["food_name"],item["source"],item["source_id"],item["quantity_g"],position])
            if save_note:
                self.ensure_shopping_note(saved["id"])
            return self.get_shopping_list(saved["id"])

    def find_shopping_list(self, plan_id: str, start_date: str, end_date: str) -> dict | None:
        row = self.fetch_one("SELECT id FROM nutrition_shopping_lists WHERE plan_id=%s AND start_date=%s AND end_date=%s",[plan_id,start_date,end_date])
        return self.get_shopping_list(row["id"]) if row else None

    def get_shopping_list(self, list_id: str) -> dict | None:
        result = self.fetch_one("SELECT id,plan_id,note_id,note_synced_content,title,start_date,end_date,created_at,updated_at FROM nutrition_shopping_lists WHERE id=%s", [list_id])
        if result:
            result["items"] = self.fetch_all("SELECT id,food_id,food_name,source,source_id,quantity_g,purchased,manually_added,position FROM nutrition_shopping_items WHERE list_id=%s AND NOT excluded ORDER BY position,id", [list_id])
        return result

    def refresh_shopping_list(self, list_id: str) -> dict:
        with self.conn.transaction():
            current = self.fetch_one("SELECT id,plan_id,start_date,end_date FROM nutrition_shopping_lists WHERE id=%s FOR UPDATE", [list_id])
            if not current:
                raise ValueError("Shopping list not found")
            aggregate = self.shopping_list(current["start_date"],current["end_date"],[str(current["plan_id"])] if current["plan_id"] else None)
            old = self.fetch_all("SELECT id,food_id,source,source_id,purchased,excluded FROM nutrition_shopping_items WHERE list_id=%s AND NOT manually_added FOR UPDATE", [list_id])
            old_by_key = {(str(row["food_id"]) if row["food_id"] else None,row["source"],row["source_id"]): row for row in old}
            new_keys = {(str(item["food_id"]),item["source"],item["source_id"]) for item in aggregate}
            for key, row in old_by_key.items():
                if key not in new_keys:
                    self.execute("DELETE FROM nutrition_shopping_items WHERE id=%s", [row["id"]])
            for position, item in enumerate(aggregate):
                key = (str(item["food_id"]),item["source"],item["source_id"])
                existing = old_by_key.get(key)
                if existing:
                    if existing["excluded"]:
                        continue
                    self.execute("UPDATE nutrition_shopping_items SET food_name=%s,quantity_g=%s,position=%s WHERE id=%s", [item["food_name"],item["quantity_g"],position,existing["id"]])
                else:
                    self.execute("INSERT INTO nutrition_shopping_items(user_id,list_id,food_id,food_name,source,source_id,quantity_g,position) VALUES(%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,list_id,item["food_id"],item["food_name"],item["source"],item["source_id"],item["quantity_g"],position])
            self.execute("UPDATE nutrition_shopping_lists SET updated_at=NOW() WHERE id=%s", [list_id])
            return self.get_shopping_list(list_id)

    def refresh_shopping_lists_for_plan(self, plan_id: str) -> None:
        lists = self.fetch_all("SELECT id FROM nutrition_shopping_lists WHERE plan_id=%s",[plan_id])
        for item in lists:
            self.refresh_shopping_list(item["id"])
            self.sync_shopping_note(item["id"])

    def update_shopping_item(self, item_id: str, purchased: bool | None = None, food_name: str | None = None, quantity_g: float | None = None) -> dict | None:
        fields = {key:value for key,value in {"purchased":purchased,"food_name":food_name,"quantity_g":quantity_g}.items() if value is not None}
        item = self._update("nutrition_shopping_items",item_id,fields,{"purchased","food_name","quantity_g"},"id,list_id,food_id,food_name,source,source_id,quantity_g,purchased,manually_added,position")
        if item:
            self.execute("UPDATE nutrition_shopping_lists SET updated_at=NOW() WHERE id=%s", [item["list_id"]])
        return item

    def add_shopping_item(self, list_id: str, food_name: str, quantity_g: float | None = None) -> dict:
        current = self.get_shopping_list(list_id)
        if not current:
            raise ValueError("Shopping list not found")
        item = self.fetch_one("INSERT INTO nutrition_shopping_items(user_id,list_id,food_name,quantity_g,manually_added,position) VALUES(%s,%s,%s,%s,TRUE,%s) RETURNING id,food_id,food_name,source,source_id,quantity_g,purchased,manually_added,position", [self.user_id,list_id,food_name,quantity_g,len(current["items"])])
        self.execute("UPDATE nutrition_shopping_lists SET updated_at=NOW() WHERE id=%s", [list_id])
        return item

    def delete_shopping_item(self, item_id: str) -> None:
        self.execute("UPDATE nutrition_shopping_items SET excluded=TRUE WHERE id=%s AND NOT manually_added", [item_id])
        self.execute("DELETE FROM nutrition_shopping_items WHERE id=%s AND manually_added", [item_id])

    def link_shopping_note(self, list_id: str, note_id: str, synced_content: str) -> dict | None:
        if not self.fetch_one("SELECT id FROM notes WHERE id=%s", [note_id]):
            return None
        return self.fetch_one("UPDATE nutrition_shopping_lists SET note_id=%s,note_synced_content=%s,updated_at=NOW() WHERE id=%s RETURNING id,plan_id,note_id,title,start_date,end_date,created_at,updated_at", [note_id,synced_content,list_id])

    def ensure_shopping_note(self, list_id: str) -> dict | None:
        shopping = self.get_shopping_list(list_id)
        if not shopping:
            return None
        if shopping.get("note_id"):
            self.sync_shopping_note(list_id)
            return self.fetch_one(f"SELECT {self._NOTE_COLS} FROM notes WHERE id=%s",[shopping["note_id"]])
        from .fitness import shopping_list_text
        content = shopping_list_text(shopping["items"],shopping["title"],shopping["start_date"],shopping["end_date"])
        note = self.create_note(content)
        self.link_shopping_note(list_id,note["id"],content)
        return note

    def delete_shopping_list(self, list_id: str) -> None:
        shopping = self.get_shopping_list(list_id)
        if not shopping:
            return
        if shopping.get("note_id"):
            from .fitness import shopping_list_text
            note = self.fetch_one(f"SELECT {self._NOTE_COLS} FROM notes WHERE id=%s",[shopping["note_id"]])
            expected = shopping_list_text(shopping["items"],shopping["title"],shopping["start_date"],shopping["end_date"])
            if note and shopping.get("note_synced_content") is not None and note["content"] == shopping["note_synced_content"]:
                self.delete_note(shopping["note_id"])
        self.execute("DELETE FROM nutrition_shopping_lists WHERE id=%s",[list_id])

    def sync_shopping_note(self, list_id: str) -> dict | None:
        shopping = self.get_shopping_list(list_id)
        if not shopping:
            return None
        if not shopping.get("note_id"):
            return shopping
        from .fitness import shopping_list_text
        content = shopping_list_text(shopping["items"],shopping["title"],shopping["start_date"],shopping["end_date"])
        note = self.fetch_one(f"SELECT {self._NOTE_COLS} FROM notes WHERE id=%s",[shopping["note_id"]])
        if not note:
            self.execute("UPDATE nutrition_shopping_lists SET note_id=NULL,note_synced_content=NULL WHERE id=%s",[list_id])
            return shopping
        previous = shopping.get("note_synced_content")
        if previous is None:
            if note["content"] == content:
                self.execute("UPDATE nutrition_shopping_lists SET note_synced_content=%s WHERE id=%s",[content,list_id])
            return shopping
        if note["content"] == previous:
            self.update_note(shopping["note_id"],content=content)
            self.execute("UPDATE nutrition_shopping_lists SET note_synced_content=%s WHERE id=%s",[content,list_id])
        return shopping

    def planned_meal_item(self, item_id: str) -> dict | None:
        return self.fetch_one("SELECT i.id,i.food_id,i.food_name,i.source,i.source_id,i.quantity_g,i.calories_per_100g,i.protein_per_100g,i.carbs_per_100g,i.fat_per_100g,m.planned_date,m.meal_type,m.id AS planned_meal_id FROM planned_meal_items i JOIN planned_meals m ON m.id=i.planned_meal_id WHERE i.id=%s", [item_id])

    def update_planned_meal_item(self, item_id: str, quantity_g: float | None = None, food_id: str | None = None) -> dict | None:
        item = self.planned_meal_item(item_id)
        if not item:
            return None
        food = self.get_fitness_food(food_id) if food_id else None
        if food_id and not food:
            raise ValueError("Meal plan contains an unavailable verified food")
        self.fetch_one("UPDATE planned_meal_items SET quantity_g=%s,food_id=%s,food_name=%s,source=%s,source_id=%s,calories_per_100g=%s,protein_per_100g=%s,carbs_per_100g=%s,fat_per_100g=%s WHERE id=%s RETURNING id", [quantity_g if quantity_g is not None else item["quantity_g"],food["id"] if food else item["food_id"],food["name"] if food else item["food_name"],food["source"] if food else item["source"],food["source_id"] if food else item["source_id"],food["calories"] if food else item["calories_per_100g"],food["protein_g"] if food else item["protein_per_100g"],food["carbs_g"] if food else item["carbs_per_100g"],food["fat_g"] if food else item["fat_per_100g"],item_id])
        return self.meal_plan(self.fetch_one("SELECT plan_id FROM planned_meals WHERE id=%s",[item["planned_meal_id"]])["plan_id"])

    def update_planned_meal(self, meal_id: str, fields: dict) -> dict | None:
        allowed = {key:value for key,value in fields.items() if key in {"planned_date","meal_type","title"} and value is not None}
        if not allowed:
            return self.fetch_one("SELECT id,plan_id,planned_date,meal_type,title,position FROM planned_meals WHERE id=%s",[meal_id])
        return self._update("planned_meals",meal_id,allowed,{"planned_date","meal_type","title"},"id,plan_id,planned_date,meal_type,title,position")

    def delete_planned_meal(self, meal_id: str) -> None:
        self.execute("DELETE FROM planned_meals WHERE id=%s",[meal_id])

    def consume_planned_meal(self, planned_meal_id: str, quantities: dict[str, float] | None = None, eaten_at: datetime | None = None) -> list[dict]:
        meal = self.fetch_one("SELECT id,planned_date,meal_type FROM planned_meals WHERE id=%s", [planned_meal_id])
        if not meal:
            raise ValueError("Planned meal not found")
        items = self.fetch_all("SELECT id,food_id,food_name,source,source_id,quantity_g,calories_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g FROM planned_meal_items WHERE planned_meal_id=%s ORDER BY position", [planned_meal_id])
        quantities = quantities or {}
        if set(quantities) - {item["id"] for item in items}:
            raise ValueError("Quantity override references another planned meal")
        from .fitness import scale_nutrients
        consumed = []
        for item in items:
            quantity = quantities.get(item["id"], item["quantity_g"])
            if quantity <= 0 or quantity > 20000:
                raise ValueError("Quantity must be between 0 and 20000 g")
            per_100 = {"calories":item["calories_per_100g"],"protein_g":item["protein_per_100g"],"carbs_g":item["carbs_per_100g"],"fat_g":item["fat_per_100g"]}
            consumed.append(self.create_meal({"eaten_at":eaten_at or datetime.now(timezone.utc),"meal_type":meal["meal_type"],"food_id":item["food_id"],"food_name":item["food_name"],"source":item["source"],"source_id":item["source_id"],"quantity_g":quantity,"source_planned_item_id":item["id"],**scale_nutrients(per_100,quantity)}))
        return consumed

    def get_meal(self, meal_id: str) -> dict | None:
        return self.fetch_one("SELECT id,eaten_at,meal_type,food_name,quantity_g,calories,protein_g,carbs_g,fat_g,source,source_id,food_id,source_planned_item_id,created_at FROM meal_entries WHERE id=%s", [meal_id])

    def create_meal(self, meal: dict) -> dict:
        return self.fetch_one(
            "INSERT INTO meal_entries (user_id,eaten_at,meal_type,food_name,quantity_g,calories,protein_g,carbs_g,fat_g,source,source_id,food_id,source_planned_item_id) "
            "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (user_id,source_planned_item_id) WHERE source_planned_item_id IS NOT NULL DO NOTHING "
            "RETURNING id,eaten_at,meal_type,food_name,quantity_g,calories,protein_g,carbs_g,fat_g,source,source_id,food_id,source_planned_item_id",
            [self.user_id, meal["eaten_at"], meal["meal_type"], meal["food_name"], meal["quantity_g"], meal["calories"], meal["protein_g"], meal["carbs_g"], meal["fat_g"], meal["source"], meal.get("source_id"), meal.get("food_id"), meal.get("source_planned_item_id")]) or self.fetch_one(
                "SELECT id,eaten_at,meal_type,food_name,quantity_g,calories,protein_g,carbs_g,fat_g,source,source_id,food_id,source_planned_item_id FROM meal_entries WHERE user_id=%s AND source_planned_item_id=%s",
                [self.user_id, meal.get("source_planned_item_id")])

    def update_meal(self, meal_id: str, fields: dict) -> dict | None:
        return self._update("meal_entries", meal_id, fields,
                            {"eaten_at", "meal_type", "food_name", "quantity_g", "calories", "protein_g", "carbs_g", "fat_g", "source", "source_id", "food_id"},
                            "id,eaten_at,meal_type,food_name,quantity_g,calories,protein_g,carbs_g,fat_g,source,source_id")

    def restore_meal(self, meal_id: str, meal: dict) -> dict:
        return self.fetch_one("INSERT INTO meal_entries(id,user_id,eaten_at,meal_type,food_name,quantity_g,calories,protein_g,carbs_g,fat_g,source,source_id,food_id,created_at) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id,eaten_at,meal_type,food_name,quantity_g,calories,protein_g,carbs_g,fat_g,source,source_id", [meal_id,self.user_id,meal["eaten_at"],meal["meal_type"],meal["food_name"],meal["quantity_g"],meal["calories"],meal["protein_g"],meal["carbs_g"],meal["fat_g"],meal["source"],meal.get("source_id"),meal.get("food_id"),meal.get("created_at") or datetime.now(timezone.utc)])

    def delete_meal(self, meal_id: str) -> None:
        self.execute("DELETE FROM meal_entries WHERE id = %s", [meal_id])

    def recent_foods(self, limit: int = 12) -> list[dict]:
        return self.fetch_all(
            "SELECT id,name,serving_size,calories,protein_g,carbs_g,fat_g,source,source_id FROM ("
            "SELECT DISTINCT ON (food_name,COALESCE(source_id,'')) COALESCE(food_id::text,source_id,'') AS id, food_name AS name, '' AS serving_size, "
            "calories*100/quantity_g AS calories, protein_g*100/quantity_g AS protein_g, carbs_g*100/quantity_g AS carbs_g, fat_g*100/quantity_g AS fat_g, source, source_id,eaten_at "
            "FROM meal_entries ORDER BY food_name,COALESCE(source_id,''),eaten_at DESC) foods ORDER BY eaten_at DESC LIMIT %s", [limit])

    def save_fitness_food(self, food: dict, favorite: bool = False) -> dict:
        if food.get("source_id"):
            return self.fetch_one(
                "INSERT INTO fitness_foods (user_id,source,source_id,name,serving_size,calories,protein_g,carbs_g,fat_g,favorite) "
                "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (user_id,source,source_id) DO UPDATE SET "
                "name=EXCLUDED.name,serving_size=EXCLUDED.serving_size,calories=EXCLUDED.calories,protein_g=EXCLUDED.protein_g,"
                "carbs_g=EXCLUDED.carbs_g,fat_g=EXCLUDED.fat_g,favorite=fitness_foods.favorite OR EXCLUDED.favorite,updated_at=NOW() "
                "RETURNING id,source,source_id,name,serving_size,calories,protein_g,carbs_g,fat_g,favorite",
                [self.user_id,food["source"],food["source_id"],food["name"],food.get("serving_size", ""),food["calories"],food["protein_g"],food["carbs_g"],food["fat_g"],favorite])
        return self.fetch_one(
            "INSERT INTO fitness_foods (user_id,source,name,serving_size,calories,protein_g,carbs_g,fat_g,favorite) "
            "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id,source,source_id,name,serving_size,calories,protein_g,carbs_g,fat_g,favorite",
            [self.user_id,food["source"],food["name"],food.get("serving_size", ""),food["calories"],food["protein_g"],food["carbs_g"],food["fat_g"],favorite])

    def get_fitness_food(self, food_id: str) -> dict | None:
        return self.fetch_one("SELECT id,source,source_id,name,serving_size,calories,protein_g,carbs_g,fat_g,favorite FROM fitness_foods WHERE id=%s", [food_id])

    def list_fitness_foods(self, favorites_only: bool = False, limit: int = 100) -> list[dict]:
        return self.fetch_all("SELECT id,source,source_id,name,serving_size,calories,protein_g,carbs_g,fat_g,favorite FROM fitness_foods WHERE NOT %s OR favorite ORDER BY favorite DESC,updated_at DESC,id LIMIT %s", [favorites_only,limit])

    def set_fitness_food_favorite(self, food_id: str, favorite: bool) -> dict | None:
        return self.fetch_one("UPDATE fitness_foods SET favorite=%s,updated_at=NOW() WHERE id=%s RETURNING id,source,source_id,name,serving_size,calories,protein_g,carbs_g,fat_g,favorite", [favorite,food_id])

    def list_fitness_recipes(self) -> list[dict]:
        rows = self.fetch_all("SELECT id,name,servings,instructions,created_at,updated_at FROM fitness_recipes ORDER BY updated_at DESC,id")
        for recipe in rows:
            recipe["items"] = self.fetch_all("SELECT id,food_id,food_name,source,source_id,quantity_g,calories_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,position FROM fitness_recipe_items WHERE recipe_id=%s ORDER BY position,id", [recipe["id"]])
        return rows

    def fitness_recipe(self, recipe_id: str, lock: bool = False) -> dict | None:
        recipe = self.fetch_one("SELECT id,name,servings,instructions,created_at,updated_at FROM fitness_recipes WHERE id=%s" + (" FOR UPDATE" if lock else ""), [recipe_id])
        if recipe:
            recipe["items"] = self.fetch_all("SELECT id,food_id,food_name,source,source_id,quantity_g,calories_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,position FROM fitness_recipe_items WHERE recipe_id=%s ORDER BY position,id", [recipe_id])
        return recipe

    def save_fitness_recipe(self, recipe: dict, recipe_id: str | None = None) -> dict | None:
        if recipe_id:
            saved = self.fetch_one("UPDATE fitness_recipes SET name=%s,servings=%s,instructions=%s,updated_at=NOW() WHERE id=%s RETURNING id", [recipe["name"],recipe["servings"],recipe["instructions"],recipe_id])
            if not saved:
                return None
            recipe_id = saved["id"]
            self.execute("DELETE FROM fitness_recipe_items WHERE recipe_id=%s", [recipe_id])
        else:
            recipe_id = self.fetch_one("INSERT INTO fitness_recipes(user_id,name,servings,instructions) VALUES(%s,%s,%s,%s) RETURNING id", [self.user_id,recipe["name"],recipe["servings"],recipe["instructions"]])["id"]
        for position, item in enumerate(recipe["items"]):
            nutrients = item["nutrients_per_100g"]
            self.execute("INSERT INTO fitness_recipe_items(user_id,recipe_id,food_id,food_name,source,source_id,quantity_g,calories_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,position) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,recipe_id,item.get("food_id"),item["food_name"],item["source"],item.get("source_id"),item["quantity_g"],nutrients["calories"],nutrients["protein_g"],nutrients["carbs_g"],nutrients["fat_g"],position])
        return self.fitness_recipe(recipe_id)

    def delete_fitness_recipe(self, recipe_id: str) -> None:
        self.execute("DELETE FROM fitness_recipes WHERE id=%s", [recipe_id])

    def list_workouts(self) -> list[dict]:
        return self.fetch_all("SELECT s.id,s.title,s.started_at,s.ended_at,s.notes,ROUND(EXTRACT(EPOCH FROM (COALESCE(s.ended_at,NOW())-s.started_at))/60)::int AS duration_minutes,COUNT(DISTINCT we.id)::int AS exercise_count,COUNT(ws.id)::int AS set_count,COALESCE(SUM(ws.reps),0)::int AS total_reps,COALESCE(SUM(ws.weight_kg*ws.reps) FILTER (WHERE e.category='strength' AND ws.weight_kg>0),0) AS volume_kg_reps FROM workout_sessions s LEFT JOIN workout_exercises we ON we.session_id=s.id LEFT JOIN exercises e ON e.id=we.exercise_id LEFT JOIN workout_sets ws ON ws.workout_exercise_id=we.id GROUP BY s.id ORDER BY s.started_at DESC LIMIT 50")

    def workout_history(self, limit: int = 20, exercise_query: str = "") -> list[dict]:
        return self.fetch_all("SELECT s.id,s.title,s.started_at,s.ended_at,COALESCE(jsonb_agg(jsonb_build_object('exercise',COALESCE(CASE WHEN (SELECT language FROM users WHERE id=%s)='pt' THEN e.name_pt END,e.name_en,e.name),'muscle_group',e.muscle_group,'sets',sets.data) ORDER BY we.position) FILTER (WHERE we.id IS NOT NULL),'[]'::jsonb) AS exercises FROM workout_sessions s LEFT JOIN workout_exercises we ON we.session_id=s.id LEFT JOIN exercises e ON e.id=we.exercise_id LEFT JOIN LATERAL (SELECT COALESCE(jsonb_agg(jsonb_build_object('reps',ws.reps,'weight_kg',ws.weight_kg,'set_type',ws.set_type,'rpe',ws.rpe,'rir',ws.rir,'duration_seconds',ws.duration_seconds,'distance_km',ws.distance_km,'completed_at',ws.completed_at) ORDER BY ws.set_number),'[]'::jsonb) AS data FROM workout_sets ws WHERE ws.workout_exercise_id=we.id) sets ON TRUE WHERE s.ended_at IS NOT NULL AND (%s='' OR EXISTS(SELECT 1 FROM workout_exercises x JOIN exercises ex ON ex.id=x.exercise_id WHERE x.session_id=s.id AND (ex.name ILIKE %s OR COALESCE(ex.name_en,'') ILIKE %s OR COALESCE(ex.name_pt,'') ILIKE %s OR array_to_string(ex.aliases,' ') ILIKE %s))) GROUP BY s.id ORDER BY s.started_at DESC LIMIT %s", [self.user_id, exercise_query, f"%{exercise_query}%",f"%{exercise_query}%",f"%{exercise_query}%",f"%{exercise_query}%", min(max(limit,1),30)])

    def create_workout(self, title: str, started_at: datetime, notes: str = "", active: bool = False) -> dict:
        return self.fetch_one("INSERT INTO workout_sessions (user_id,title,started_at,ended_at,notes) VALUES (%s,%s,%s,%s,%s) RETURNING id,title,started_at,ended_at,notes", [self.user_id,title,started_at,None if active else started_at,notes])

    def update_completed_workout(self, session_id: str, title: str, notes: str) -> dict | None:
        return self.fetch_one("UPDATE workout_sessions SET title=%s,notes=%s WHERE id=%s AND ended_at IS NOT NULL RETURNING id,title,started_at,ended_at,notes", [title,notes,session_id])

    def delete_completed_workout(self, session_id: str) -> bool:
        return self.fetch_one("DELETE FROM workout_sessions WHERE id=%s AND ended_at IS NOT NULL RETURNING id", [session_id]) is not None

    def list_exercises(self, query: str = "", *, muscle: str = "", equipment: str = "", category: str = "", favorites_only: bool = False, limit: int = 60, offset: int = 0) -> list[dict]:
        folded = "".join(char for char in unicodedata.normalize("NFKD", query.casefold()) if not unicodedata.combining(char))
        accents = "'áàãâäéèêëíìîïóòõôöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'"
        return self.fetch_all("""
            SELECT e.id, COALESCE(CASE WHEN (SELECT language FROM users WHERE id=%s)='pt' THEN e.name_pt END,e.name_en,e.name) AS name,
                   e.name AS source_name,e.source,e.source_id,e.muscle_group,e.secondary_muscles,e.equipment,e.category,
                   e.movement_pattern,e.aliases,e.instructions,(e.user_id IS NOT NULL) AS custom,
                   EXISTS(SELECT 1 FROM fitness_exercise_favorites f WHERE f.exercise_id=e.id) AS favorite
            FROM exercises e
            WHERE (e.user_id IS NULL OR e.user_id=%s)
              AND (%s='' OR translate(lower(e.name),""" + accents + """) ILIKE %s OR translate(lower(COALESCE(e.name_en,'')),""" + accents + """) ILIKE %s OR translate(lower(COALESCE(e.name_pt,'')),""" + accents + """) ILIKE %s OR EXISTS(SELECT 1 FROM unnest(e.aliases) a WHERE translate(lower(a),""" + accents + """) ILIKE %s))
              AND (%s='' OR e.muscle_group ILIKE %s OR EXISTS(SELECT 1 FROM unnest(e.secondary_muscles) m WHERE m ILIKE %s))
              AND (%s='' OR e.equipment ILIKE %s)
              AND (%s='' OR e.category ILIKE %s)
              AND (NOT %s OR EXISTS(SELECT 1 FROM fitness_exercise_favorites f WHERE f.exercise_id=e.id))
            ORDER BY (e.user_id IS NOT NULL),
                     CASE WHEN %s<>'' AND translate(lower(COALESCE(e.name_en,e.name)),""" + accents + """)=%s THEN 0
                          WHEN %s<>'' AND translate(lower(COALESCE(e.name_pt,'')),""" + accents + """)=%s THEN 1 ELSE 2 END,
                     COALESCE(e.name_en,e.name)
            LIMIT %s OFFSET %s
        """, [self.user_id,self.user_id,folded,f"%{folded}%",f"%{folded}%",f"%{folded}%",f"%{folded}%",
                muscle,f"%{muscle}%",f"%{muscle}%",equipment,f"%{equipment}%",category,f"%{category}%",favorites_only,
                folded,folded,folded,folded,min(max(limit,1),1000),min(max(offset,0),10000)])

    def exercise_detail(self, exercise_id: str) -> dict | None:
        exercise = next(iter(self.fetch_all("SELECT id,COALESCE(CASE WHEN (SELECT language FROM users WHERE id=%s)='pt' THEN name_pt END,name_en,name) AS name,name AS source_name,source,source_id,muscle_group,secondary_muscles,equipment,category,movement_pattern,aliases,instructions,(user_id IS NOT NULL) AS custom FROM exercises WHERE id=%s", [self.user_id,exercise_id])), None)
        if exercise:
            exercise["history"] = self.exercise_history(exercise_id)
            candidates = [item for item in self.list_exercises(muscle=exercise["muscle_group"], category=exercise["category"], limit=100) if item["id"] != exercise_id]
            def alternative_score(item: dict) -> tuple[int, str]:
                score = 0
                if exercise.get("movement_pattern") and item.get("movement_pattern") == exercise["movement_pattern"]: score += 4
                if item.get("muscle_group") == exercise["muscle_group"]: score += 3
                if item.get("category") == exercise.get("category"): score += 2
                if item.get("equipment") == exercise.get("equipment"): score += 1
                if "olympic" in f"{item.get('movement_pattern', '')} {item.get('category', '')}".lower(): score -= 5
                return (-score, item.get("name", ""))
            exercise["alternatives"] = sorted(candidates, key=alternative_score)[:6]
        return exercise

    def exercise_history(self, exercise_id: str, limit: int = 50) -> list[dict]:
        return self.fetch_all("SELECT s.id AS workout_id,s.title,s.started_at,ws.set_number,ws.reps,ws.weight_kg,ws.set_type,ws.rpe,ws.rir,ws.duration_seconds,ws.distance_km,ws.completed_at FROM workout_exercises we JOIN workout_sessions s ON s.id=we.session_id JOIN workout_sets ws ON ws.workout_exercise_id=we.id WHERE we.exercise_id=%s AND s.ended_at IS NOT NULL ORDER BY ws.completed_at DESC LIMIT %s", [exercise_id,min(max(limit,1),100)])

    def exercise_catalogue_count(self) -> int:
        return int(self.fetch_one("SELECT count(*) AS total FROM exercises WHERE user_id IS NULL OR user_id=%s", [self.user_id])["total"])

    def set_exercise_favorite(self, exercise_id: str, favorite: bool) -> None:
        if favorite:
            self.execute("INSERT INTO fitness_exercise_favorites(user_id,exercise_id) SELECT %s,id FROM exercises WHERE id=%s AND (user_id IS NULL OR user_id=%s) ON CONFLICT DO NOTHING", [self.user_id,exercise_id,self.user_id])
        else:
            self.execute("DELETE FROM fitness_exercise_favorites WHERE exercise_id=%s", [exercise_id])

    def workout_template(self, template_id: str, lock: bool = False) -> dict | None:
        row = self.fetch_one("SELECT id,title,created_at,updated_at FROM workout_templates WHERE id=%s" + (" FOR UPDATE" if lock else ""), [template_id])
        if row:
            details = self.fetch_all("SELECT exercise_id,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,superset_group FROM workout_template_exercises WHERE template_id=%s ORDER BY position", [template_id])
            row["exercise_ids"] = [item["exercise_id"] for item in details]
            row["exercise_configs"] = details
            row["exercise_names"] = [item["name"] for item in self.fetch_all("SELECT COALESCE(CASE WHEN (SELECT language FROM users WHERE id=%s)='pt' THEN e.name_pt END,e.name_en,e.name) AS name FROM workout_template_exercises te JOIN exercises e ON e.id=te.exercise_id WHERE te.template_id=%s ORDER BY te.position", [self.user_id,template_id])]
        return row

    def workout_templates(self) -> list[dict]:
        rows = self.fetch_all("SELECT id,title,created_at,updated_at FROM workout_templates ORDER BY updated_at DESC,id LIMIT 50")
        for row in rows:
            details = self.fetch_all("SELECT exercise_id,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,superset_group FROM workout_template_exercises WHERE template_id=%s ORDER BY position", [row["id"]])
            row["exercise_ids"] = [item["exercise_id"] for item in details]
            row["exercise_configs"] = details
            row["exercise_names"] = [item["name"] for item in self.fetch_all("SELECT COALESCE(CASE WHEN (SELECT language FROM users WHERE id=%s)='pt' THEN e.name_pt END,e.name_en,e.name) AS name FROM workout_template_exercises te JOIN exercises e ON e.id=te.exercise_id WHERE te.template_id=%s ORDER BY te.position", [self.user_id,row["id"]])]
        return rows

    def save_workout_template(self, title: str, exercise_ids: list[str], template_id: str | None = None, exercise_configs: list[dict] | None = None) -> dict:
        # IDs are verified in the same RLS-scoped connection; the child rows
        # retain FK integrity while template ownership remains explicit.
        valid = {str(row["id"]) for row in self.list_exercises(limit=1000)}
        if not exercise_ids or len(exercise_ids) > 30 or len(set(exercise_ids)) != len(exercise_ids) or any(item not in valid for item in exercise_ids):
            raise ValueError("Template exercises must be unique catalogue entries")
        with self.conn.transaction():
            if template_id:
                row = self.fetch_one("UPDATE workout_templates SET title=%s,updated_at=NOW() WHERE id=%s RETURNING id,title,created_at,updated_at", [title, template_id])
                if not row:
                    raise ValueError("Workout template not found")
                self.execute("DELETE FROM workout_template_exercises WHERE template_id=%s", [template_id])
            else:
                row = self.fetch_one("INSERT INTO workout_templates(user_id,title) VALUES(%s,%s) RETURNING id,title,created_at,updated_at", [self.user_id, title])
            for position, exercise_id in enumerate(exercise_ids):
                config = exercise_configs[position] if exercise_configs and position < len(exercise_configs) else {}
                self.execute("INSERT INTO workout_template_exercises(user_id,template_id,exercise_id,position,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,superset_group) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,row["id"],exercise_id,position,config.get("target_sets",3),config.get("rep_min",8),config.get("rep_max",12),config.get("target_weight_kg"),config.get("rest_seconds",90),config.get("superset_group")])
            row["exercise_ids"] = exercise_ids
            names = {item["id"]:item["name"] for item in self.list_exercises(limit=1000)}
            row["exercise_names"] = [names[exercise_id] for exercise_id in exercise_ids]
            row["exercise_configs"] = self.fetch_all("SELECT exercise_id,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,superset_group FROM workout_template_exercises WHERE template_id=%s ORDER BY position", [row["id"]])
            return row

    def restore_workout_template(self, template_id: str, fields: dict) -> dict:
        valid = {row["id"] for row in self.list_exercises(limit=1000)}
        if not fields.get("exercise_ids") or any(item not in valid for item in fields["exercise_ids"]):
            raise ValueError("Template exercises are no longer available")
        row = self.fetch_one("INSERT INTO workout_templates(id,user_id,title,created_at,updated_at) VALUES(%s,%s,%s,%s,%s) RETURNING id,title,created_at,updated_at", [template_id,self.user_id,fields["title"],fields.get("created_at") or datetime.now(timezone.utc),fields.get("updated_at") or datetime.now(timezone.utc)])
        configs = fields.get("exercise_configs", [])
        for position, exercise_id in enumerate(fields["exercise_ids"]):
            config = configs[position] if position < len(configs) else {}
            self.execute("INSERT INTO workout_template_exercises(user_id,template_id,exercise_id,position,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,superset_group) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,template_id,exercise_id,position,config.get("target_sets",3),config.get("rep_min",8),config.get("rep_max",12),config.get("target_weight_kg"),config.get("rest_seconds",90),config.get("superset_group")])
        row["exercise_ids"] = fields["exercise_ids"]
        names = {item["id"]:item["name"] for item in self.list_exercises(limit=1000)}
        row["exercise_names"] = [names[exercise_id] for exercise_id in fields["exercise_ids"]]
        row["exercise_configs"] = self.fetch_all("SELECT exercise_id,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,superset_group FROM workout_template_exercises WHERE template_id=%s ORDER BY position", [template_id])
        return row

    def delete_workout_template(self, template_id: str) -> None:
        self.execute("DELETE FROM workout_templates WHERE id=%s", [template_id])

    def start_workout_template(self, template_id: str) -> dict:
        template = self.workout_template(template_id)
        if not template:
            raise ValueError("Workout template not found")
        configs = {str(item["exercise_id"]): item for item in template["exercise_configs"]}
        return self.start_active_workout(template["title"], template["exercise_ids"], configs)

    def training_plans(self) -> list[dict]:
        return self.fetch_all("SELECT id,title,objective,starts_on,duration_weeks,created_at,updated_at FROM training_plans ORDER BY updated_at DESC,id LIMIT 50")

    def training_plan(self, plan_id: str, lock: bool = False) -> dict | None:
        plan = self.fetch_one("SELECT id,title,objective,starts_on,duration_weeks,created_at,updated_at FROM training_plans WHERE id=%s" + (" FOR UPDATE" if lock else ""), [plan_id])
        if not plan: return None
        plan["sessions"] = self.fetch_all("SELECT s.id,s.week_number,s.weekday,s.title,s.estimated_minutes,s.position,"
            "e.id AS calendar_event_id,e.start_time AS scheduled_start_time,e.end_time AS scheduled_end_time,e.workout_session_id "
            "FROM training_plan_sessions s LEFT JOIN calendar_events e ON e.training_session_id=s.id "
            "WHERE s.plan_id=%s ORDER BY s.week_number,s.weekday,s.position", [plan_id])
        for session in plan["sessions"]:
            session["exercises"] = self.fetch_all("SELECT pe.id,pe.exercise_id,COALESCE(CASE WHEN (SELECT language FROM users WHERE id=%s)='pt' THEN e.name_pt END,e.name_en,e.name) AS name,e.muscle_group,e.secondary_muscles,e.equipment,e.instructions,pe.target_sets,pe.rep_min,pe.rep_max,pe.target_weight_kg,pe.rest_seconds,pe.position FROM training_plan_exercises pe JOIN exercises e ON e.id=pe.exercise_id WHERE pe.session_id=%s ORDER BY pe.position", [self.user_id,session["id"]])
        return plan

    def save_training_plan(self, title: str, objective: str, starts_on: str, duration_weeks: int, sessions: list[dict], plan_id: str | None = None) -> dict:
        valid = {str(row["id"]) for row in self.list_exercises(limit=1000)}
        if not sessions or len(sessions) > duration_weeks * 7:
            raise ValueError("Training plan session count is invalid")
        if any(not session["exercises"] or any(item["exercise_id"] not in valid for item in session["exercises"]) for session in sessions):
            raise ValueError("Training plan contains an unavailable exercise")
        with self.conn.transaction():
            if plan_id:
                row = self.fetch_one("UPDATE training_plans SET title=%s,objective=%s,starts_on=%s,duration_weeks=%s,updated_at=NOW() WHERE id=%s RETURNING id", [title,objective,starts_on,duration_weeks,plan_id])
                if not row: raise ValueError("Training plan not found")
                existing = self.fetch_all("SELECT s.id,s.week_number,s.weekday,e.id AS calendar_event_id FROM training_plan_sessions s LEFT JOIN calendar_events e ON e.training_session_id=s.id WHERE s.plan_id=%s", [plan_id])
                incoming_keys = {(item["week_number"], item["weekday"]) for item in sessions}
                removed_scheduled = [item for item in existing if (item["week_number"], item["weekday"]) not in incoming_keys and item["calendar_event_id"]]
                if removed_scheduled:
                    raise ValueError("Cancel scheduled Calendar events before removing those program sessions")
                incoming_ids = []
                for session in sessions:
                    current = next((item for item in existing if (item["week_number"], item["weekday"]) == (session["week_number"], session["weekday"])), None)
                    if current:
                        session_id = current["id"]
                        self.execute("UPDATE training_plan_sessions SET title=%s,estimated_minutes=%s,position=%s WHERE id=%s", [session["title"],session["estimated_minutes"],session["position"],session_id])
                        self.execute("DELETE FROM training_plan_exercises WHERE session_id=%s", [session_id])
                    else:
                        session_id = self.fetch_one("INSERT INTO training_plan_sessions(user_id,plan_id,week_number,weekday,title,estimated_minutes,position) VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING id", [self.user_id,row["id"],session["week_number"],session["weekday"],session["title"],session["estimated_minutes"],session["position"]])["id"]
                    incoming_ids.append(session_id)
                    for item in session["exercises"]:
                        self.execute("INSERT INTO training_plan_exercises(user_id,session_id,exercise_id,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,position) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,session_id,item["exercise_id"],item["target_sets"],item["rep_min"],item["rep_max"],item.get("target_weight_kg"),item["rest_seconds"],item["position"]])
                for current in existing:
                    if current["id"] not in incoming_ids:
                        self.execute("DELETE FROM training_plan_sessions WHERE id=%s", [current["id"]])
                return self.training_plan(row["id"])
            else:
                row = self.fetch_one("INSERT INTO training_plans(user_id,title,objective,starts_on,duration_weeks) VALUES(%s,%s,%s,%s,%s) RETURNING id", [self.user_id,title,objective,starts_on,duration_weeks])
            for session in sessions:
                saved = self.fetch_one("INSERT INTO training_plan_sessions(user_id,plan_id,week_number,weekday,title,estimated_minutes,position) VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING id", [self.user_id,row["id"],session["week_number"],session["weekday"],session["title"],session["estimated_minutes"],session["position"]])
                for item in session["exercises"]:
                    self.execute("INSERT INTO training_plan_exercises(user_id,session_id,exercise_id,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,position) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,saved["id"],item["exercise_id"],item["target_sets"],item["rep_min"],item["rep_max"],item.get("target_weight_kg"),item["rest_seconds"],item["position"]])
            return self.training_plan(row["id"])

    def delete_training_plan(self, plan_id: str) -> None:
        scheduled = self.fetch_one("SELECT s.id FROM training_plan_sessions s JOIN calendar_events e ON e.training_session_id=s.id WHERE s.plan_id=%s LIMIT 1", [plan_id])
        if scheduled:
            raise ValueError("Cancel scheduled Calendar events before deleting this program")
        self.execute("DELETE FROM training_plans WHERE id=%s", [plan_id])

    def restore_training_plan(self, plan_id: str, plan: dict) -> dict:
        self.fetch_one("INSERT INTO training_plans(id,user_id,title,objective,starts_on,duration_weeks,created_at,updated_at) VALUES(%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id", [plan_id,self.user_id,plan['title'],plan['objective'],plan['starts_on'],plan['duration_weeks'],plan.get('created_at') or datetime.now(timezone.utc),plan.get('updated_at') or datetime.now(timezone.utc)])
        for session in plan['sessions']:
            saved = self.fetch_one("INSERT INTO training_plan_sessions(user_id,plan_id,week_number,weekday,title,estimated_minutes,position) VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING id", [self.user_id,plan_id,session['week_number'],session['weekday'],session['title'],session['estimated_minutes'],session.get('position',0)])
            for item in session['exercises']:
                self.execute("INSERT INTO training_plan_exercises(user_id,session_id,exercise_id,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,position) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,saved['id'],item['exercise_id'],item['target_sets'],item['rep_min'],item['rep_max'],item.get('target_weight_kg'),item['rest_seconds'],item.get('position',0)])
        return self.training_plan(plan_id)

    def start_training_plan_session(self, plan_id: str, session_id: str) -> dict:
        self.lock_workspace()
        plan = self.training_plan(plan_id)
        if not plan: raise ValueError("Training plan not found")
        session = next((item for item in plan["sessions"] if item["id"] == session_id), None)
        if not session: raise ValueError("Training plan session not found")
        if session.get("workout_session_id"):
            existing = self.workout_detail(str(session["workout_session_id"]))
            if existing:
                return existing
        workout = self.start_active_workout(session["title"], [str(item["exercise_id"]) for item in session["exercises"]])
        if session.get("calendar_event_id"):
            self.execute("UPDATE calendar_events SET workout_session_id=%s WHERE id=%s AND training_session_id=%s", [workout["id"],session["calendar_event_id"],session_id])
        return workout

    def calendar_workout(self, event_id: str) -> dict | None:
        return self.fetch_one("SELECT training_session_id FROM calendar_events WHERE id=%s", [event_id])

    def create_exercise(self, values: dict) -> dict:
        return self.fetch_one("INSERT INTO exercises(user_id,name,name_en,name_pt,muscle_group,secondary_muscles,equipment,category,movement_pattern,instructions,aliases,source,source_name) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,'custom',%s) RETURNING id,name,muscle_group,equipment,instructions,TRUE AS custom", [self.user_id,values["name"],values.get("name_en"),values.get("name_pt"),values["muscle_group"],values.get("secondary_muscles",[]),values["equipment"],values.get("category","strength"),values.get("movement_pattern",""),values["instructions"],values.get("aliases",[]),values["name"]])

    def active_workout(self) -> dict | None:
        row = self.fetch_one("SELECT id,title,started_at,ended_at,notes FROM workout_sessions WHERE ended_at IS NULL ORDER BY started_at DESC LIMIT 1")
        return None if row is None else self.workout_detail(row["id"])

    def workout_detail(self, session_id: str) -> dict | None:
        session = self.fetch_one("SELECT id,title,started_at,ended_at,notes FROM workout_sessions WHERE id=%s", [session_id])
        if session is None: return None
        session["exercises"] = self.fetch_all("SELECT we.id, e.id AS exercise_id,COALESCE(CASE WHEN (SELECT language FROM users WHERE id=%s)='pt' THEN e.name_pt END,e.name_en,e.name) AS name,e.muscle_group,e.secondary_muscles,e.equipment,e.category,e.instructions,we.target_sets,we.rep_min,we.rep_max,we.target_weight_kg,we.rest_seconds,we.superset_group,we.position,we.notes FROM workout_exercises we JOIN exercises e ON e.id=we.exercise_id WHERE we.session_id=%s ORDER BY we.position", [self.user_id,session_id])
        for exercise in session["exercises"]:
            exercise["sets"] = self.fetch_all("SELECT id,set_number,reps,weight_kg,set_type,rpe,rir,duration_seconds,distance_km,completed_at FROM workout_sets WHERE workout_exercise_id=%s ORDER BY set_number", [exercise["id"]])
            previous_id = self.fetch_one("SELECT s.id FROM workout_sessions s JOIN workout_exercises we ON we.session_id=s.id WHERE we.exercise_id=%s AND s.id<>%s AND s.ended_at IS NOT NULL ORDER BY s.started_at DESC LIMIT 1", [exercise["exercise_id"],session_id])
            exercise["previous_sets"] = self.fetch_all("SELECT ws.id,ws.set_number,ws.reps,ws.weight_kg,ws.set_type,ws.rpe,ws.rir,ws.duration_seconds,ws.distance_km,ws.completed_at FROM workout_sets ws JOIN workout_exercises we ON we.id=ws.workout_exercise_id WHERE we.session_id=%s AND we.exercise_id=%s ORDER BY ws.set_number", [previous_id["id"],exercise["exercise_id"]]) if previous_id else []
            exercise["previous"] = exercise["previous_sets"][-1] if exercise["previous_sets"] else None
            history = self.exercise_history(str(exercise["exercise_id"]), 100)
            by_workout: dict[str, float] = {}
            for entry in history:
                by_workout[entry["workout_id"]] = by_workout.get(entry["workout_id"], 0) + entry["weight_kg"] * entry["reps"]
            exercise["records"] = {
                "heaviest_kg": max((entry["weight_kg"] for entry in history), default=None),
                "best_reps": max((entry["reps"] for entry in history if entry["weight_kg"] == max((row["weight_kg"] for row in history), default=-1)), default=None),
                "best_set_volume": max((entry["weight_kg"] * entry["reps"] for entry in history), default=None),
                "best_session_volume": max(by_workout.values(), default=None),
                "estimated_1rm_kg": max((entry["weight_kg"] * (1 + entry["reps"] / 30) for entry in history if 0 < entry["reps"] <= 12), default=None),
            }
        return session

    def start_active_workout(self, title: str, exercise_ids: list[str], exercise_configs: dict[str, dict] | None = None) -> dict:
        available = {row["id"] for row in self.list_exercises(limit=1000)}
        if any(exercise_id not in available for exercise_id in exercise_ids): raise ValueError("Exercise not found")
        if self.active_workout() is not None: raise ValueError("An active workout already exists")
        session = self.create_workout(title, datetime.now().astimezone(), active=True)
        for position, exercise_id in enumerate(exercise_ids):
            config = (exercise_configs or {}).get(str(exercise_id), {})
            self.execute("INSERT INTO workout_exercises(user_id,session_id,exercise_id,position,target_sets,rep_min,rep_max,target_weight_kg,rest_seconds,superset_group) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)", [self.user_id,session["id"],exercise_id,position,config.get("target_sets",3),config.get("rep_min",8),config.get("rep_max",12),config.get("target_weight_kg"),config.get("rest_seconds",90),config.get("superset_group")])
        return self.workout_detail(session["id"])

    def add_workout_exercise(self, session_id: str, exercise_id: str) -> dict | None:
        if self.fetch_one("SELECT id FROM workout_sessions WHERE id=%s AND ended_at IS NULL", [session_id]) is None: return None
        if self.fetch_one("SELECT id FROM exercises WHERE id=%s", [exercise_id]) is None: return None
        position = self.fetch_one("SELECT COALESCE(MAX(position)+1,0) AS position FROM workout_exercises WHERE session_id=%s", [session_id])["position"]
        row = self.fetch_one("INSERT INTO workout_exercises(user_id,session_id,exercise_id,position) VALUES(%s,%s,%s,%s) RETURNING id", [self.user_id,session_id,exercise_id,position])
        return self.fetch_one("SELECT we.id,e.id AS exercise_id,COALESCE(CASE WHEN (SELECT language FROM users WHERE id=%s)='pt' THEN e.name_pt END,e.name_en,e.name) AS name,e.muscle_group,e.equipment,e.instructions,we.position FROM workout_exercises we JOIN exercises e ON e.id=we.exercise_id WHERE we.id=%s", [self.user_id,row["id"]])

    def reorder_workout_exercises(self, session_id: str, exercise_ids: list[str]) -> dict | None:
        workout = self.fetch_one("SELECT id FROM workout_sessions WHERE id=%s AND ended_at IS NULL", [session_id])
        if not workout:
            return None
        current = [str(row["id"]) for row in self.fetch_all("SELECT id FROM workout_exercises WHERE session_id=%s ORDER BY position", [session_id])]
        if len(current) != len(exercise_ids) or set(current) != set(exercise_ids):
            raise ValueError("Reorder must include every active exercise exactly once")
        with self.conn.transaction():
            self.execute("UPDATE workout_exercises SET position=position+50 WHERE session_id=%s", [session_id])
            for position, row_id in enumerate(exercise_ids):
                self.execute("UPDATE workout_exercises SET position=%s WHERE id=%s AND session_id=%s", [position,row_id,session_id])
        return self.workout_detail(session_id)

    def update_workout_exercise(self, exercise_id: str, values: dict) -> dict | None:
        row = self.fetch_one("SELECT we.id,we.session_id,we.exercise_id,s.ended_at FROM workout_exercises we JOIN workout_sessions s ON s.id=we.session_id WHERE we.id=%s", [exercise_id])
        if not row or row["ended_at"] is not None:
            return None
        if "exercise_id" in values:
            if not self.fetch_one("SELECT id FROM exercises WHERE id=%s AND (user_id IS NULL OR user_id=%s)", [values["exercise_id"],self.user_id]):
                raise ValueError("Exercise is not available")
            if values["exercise_id"] != str(row["exercise_id"]) and self.fetch_one("SELECT id FROM workout_sets WHERE workout_exercise_id=%s LIMIT 1", [exercise_id]):
                raise ValueError("An exercise with logged sets cannot be replaced")
        allowed = {key:value for key,value in values.items() if key in {"exercise_id","target_sets","rep_min","rep_max","target_weight_kg","rest_seconds","superset_group","notes"}}
        self._update("workout_exercises",exercise_id,allowed,{"exercise_id","target_sets","rep_min","rep_max","target_weight_kg","rest_seconds","superset_group","notes"},"id")
        return self.workout_detail(str(row["session_id"]))

    def remove_workout_exercise(self, session_id: str, exercise_id: str) -> bool:
        return self.fetch_one("DELETE FROM workout_exercises we USING workout_sessions s WHERE we.id=%s AND we.session_id=s.id AND s.id=%s AND s.ended_at IS NULL RETURNING we.id", [exercise_id,session_id]) is not None

    def log_workout_set(self, exercise_id: str, number: int, reps: int, weight: float, set_type: str = "working", rpe: float | None = None, rir: int | None = None, duration_seconds: int | None = None, distance_km: float | None = None) -> dict | None:
        if self.fetch_one("SELECT we.id FROM workout_exercises we JOIN workout_sessions s ON s.id=we.session_id WHERE we.id=%s AND s.ended_at IS NULL", [exercise_id]) is None: return None
        return self.fetch_one("INSERT INTO workout_sets(user_id,workout_exercise_id,set_number,reps,weight_kg,set_type,rpe,rir,duration_seconds,distance_km) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(workout_exercise_id,set_number) DO UPDATE SET reps=EXCLUDED.reps,weight_kg=EXCLUDED.weight_kg,set_type=EXCLUDED.set_type,rpe=EXCLUDED.rpe,rir=EXCLUDED.rir,duration_seconds=EXCLUDED.duration_seconds,distance_km=EXCLUDED.distance_km,completed_at=NOW() RETURNING id,set_number,reps,weight_kg,set_type,rpe,rir,duration_seconds,distance_km,completed_at", [self.user_id,exercise_id,number,reps,weight,set_type,rpe,rir,duration_seconds,distance_km])

    def delete_workout_set(self, exercise_id: str, number: int) -> bool:
        with self.conn.transaction():
            active = self.fetch_one("SELECT we.id FROM workout_exercises we JOIN workout_sessions s ON s.id=we.session_id WHERE we.id=%s AND s.ended_at IS NULL FOR UPDATE OF s", [exercise_id])
            if not active: return False
            deleted = self.fetch_one("DELETE FROM workout_sets WHERE workout_exercise_id=%s AND set_number=%s RETURNING id", [exercise_id,number])
            if not deleted: return False
            self.execute("UPDATE workout_sets SET set_number=set_number+100 WHERE workout_exercise_id=%s AND set_number>%s", [exercise_id,number])
            self.execute("UPDATE workout_sets SET set_number=set_number-101 WHERE workout_exercise_id=%s AND set_number>=101", [exercise_id])
            return True

    def finish_workout(self, session_id: str) -> dict | None:
        return self.fetch_one("UPDATE workout_sessions SET ended_at=NOW() WHERE id=%s AND ended_at IS NULL RETURNING id,title,started_at,ended_at,notes", [session_id])

    # -- chats --------------------------------------------------------------------------

    def list_chats(self) -> list[dict]:
        chats = self.fetch_all(f"SELECT {self._CHAT_COLS} FROM chats ORDER BY updated_at DESC")
        return [self._chat_with_messages(c) for c in chats]

    def get_chat(self, chat_id: str) -> dict | None:
        chat = self.fetch_one(f"SELECT {self._CHAT_COLS} FROM chats WHERE id = %s", [chat_id])
        return None if chat is None else self._chat_with_messages(chat)

    def _chat_with_messages(self, chat: dict) -> dict:
        msgs = self.fetch_all(
            f"SELECT {self._MSG_COLS} FROM messages WHERE chat_id = %s"
            " ORDER BY sent_at, role DESC",
            [chat["id"]],
        )
        return {"chat_id": chat["id"], "title": chat["title"],
                "created_at": chat["created_at"], "updated_at": chat["updated_at"],
                "messages": msgs, "context_summary": chat.get("context_summary")}

    def save_chat_context_summary(self, chat_id: str, summary: dict) -> None:
        """Store continuity metadata on an RLS-scoped chat; source messages are retained."""
        self.execute("UPDATE chats SET context_summary = %s WHERE id = %s", [Jsonb(summary), chat_id])

    def create_chat(self, title: str) -> dict:
        chat = self.fetch_one(
            f"INSERT INTO chats (user_id, title) VALUES (%s, %s) RETURNING {self._CHAT_COLS}",
            [self.user_id, title],
        )
        return self._chat_with_messages(chat)

    def append_exchange(self, chat_id: str, prompt: str, answer: str,
                        sources: list | None = None, structured: dict | None = None) -> tuple[dict, dict]:
        row = self.fetch_one("SELECT id FROM chats WHERE id = %s", [chat_id])
        if row is None:
            chat_id = self.fetch_one(
                "INSERT INTO chats (user_id, title) VALUES (%s, %s) RETURNING id",
                [self.user_id, prompt[:80]],
            )["id"]
        else:
            self.execute("UPDATE chats SET updated_at = NOW() WHERE id = %s", [chat_id])
        # Both messages share the transaction's NOW(); role DESC keeps user first.
        messages = []
        for role, content, src in (("user", prompt, None), ("assistant", answer, sources)):
            messages.append(self.fetch_one(
                "INSERT INTO messages (user_id, chat_id, role, content, sources, structured)"
                f" VALUES (%s, %s, %s, %s, %s, %s) RETURNING {self._MSG_COLS}",
                [self.user_id, chat_id, role, content, Jsonb(src or []), Jsonb(structured) if role == "assistant" and structured else None],
            ))
        return tuple(messages)

    def append_assistant(self, chat_id: str, content: str, structured: dict) -> dict:
        self.execute("UPDATE chats SET updated_at = NOW() WHERE id = %s", [chat_id])
        return self.fetch_one(
            f"INSERT INTO messages (user_id, chat_id, role, content, structured) VALUES (%s, %s, 'assistant', %s, %s) RETURNING {self._MSG_COLS}",
            [self.user_id, chat_id, content, Jsonb(structured)],
        )

    def delete_chat(self, chat_id: str) -> None:
        self.execute("DELETE FROM chats WHERE id = %s", [chat_id])

    # -- documents -------------------------------------------------------------------------

    def list_documents(self) -> list[dict]:
        return self.fetch_all(f"SELECT {self._DOC_COLS} FROM documents ORDER BY created_at DESC")

    def get_document(self, document_id: str) -> dict | None:
        return self.fetch_one(f"SELECT {self._DOC_COLS} FROM documents WHERE id = %s", [document_id])

    def insert_document(self, doc_id: str, filename: str, file_type: str,
                        file_size: int, storage_path: str, extracted_text: str = "") -> dict:
        return self.fetch_one(
            "INSERT INTO documents"
            " (user_id, id, filename, file_type, file_size, storage_path, extracted_text)"
            f" VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING {self._DOC_COLS}",
            [self.user_id, doc_id, filename, file_type, file_size, storage_path, extracted_text],
        )

    def delete_document(self, document_id: str) -> None:
        self.execute("DELETE FROM documents WHERE id = %s", [document_id])
