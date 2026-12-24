"""Fitness domain calculations and Open Food Facts integration."""
import json
import math
import os
import threading
import time
import unicodedata
from datetime import date
from urllib.parse import urlencode
from urllib.request import Request, urlopen

_search_cache: dict[str, tuple[float, list[dict]]] = {}
_search_lock = threading.Lock()


def suggest_nutrition_targets(age: int, height_cm: float, weight_kg: float, equation: str,
                              activity_level: str, goal: str, pregnant_or_breastfeeding: bool = False,
                              target_weight_kg: float | None = None, target_date: date | None = None,
                              duration_weeks: int | None = None, weekly_rate_kg: float | None = None) -> dict:
    """Return a conservative, editable estimate; never persists or overrides user targets."""
    if not 19 <= age <= 78 or pregnant_or_breastfeeding:
        raise ValueError("This adult estimate is unavailable for this age range or during pregnancy/breastfeeding")
    if equation not in {"male", "female"}:
        raise ValueError("Choose an energy equation to calculate a preview")
    factors = {"sedentary": 1.2, "light": 1.375, "moderate": 1.55, "active": 1.725, "very_active": 1.9}
    adjustments = {"maintain": 0, "lose_weight": -300, "gain_weight": 200, "recomposition": -100,
                   "general_fitness": 0, "track_only": 0}
    if activity_level not in factors or goal not in adjustments:
        raise ValueError("Activity level or goal is not supported")
    estimated_weeks = None
    direction = -1 if goal == "lose_weight" else 1 if goal == "gain_weight" else 0
    if target_weight_kg is not None:
        delta = target_weight_kg - weight_kg
        if not direction or delta * direction <= 0:
            raise ValueError("Target weight must match the selected weight-change goal")
        if target_date:
            duration_weeks = math.ceil((target_date - date.today()).days / 7)
            if duration_weeks < 1:
                raise ValueError("Target date must be in the future")
        if weekly_rate_kg is None:
            weekly_rate_kg = delta / duration_weeks if duration_weeks else (-0.3 if direction < 0 else 0.2)
        elif duration_weeks:
            expected = delta / duration_weeks
            if abs(expected - weekly_rate_kg) > 0.05:
                raise ValueError("Target weight, rate and duration do not agree")
        if direction < 0 and not -0.5 <= weekly_rate_kg <= -0.05 or direction > 0 and not 0.05 <= weekly_rate_kg <= 0.25:
            raise ValueError("Requested weekly rate is outside the supported conservative range")
        estimated_weeks = math.ceil(abs(delta / weekly_rate_kg))
        adjustments[goal] = -round(abs(weekly_rate_kg) * 7700 / 7) if direction < 0 else round(abs(weekly_rate_kg) * 7700 / 7)
    elif weekly_rate_kg is not None or target_date or duration_weeks:
        raise ValueError("A target weight is required when you set a weekly rate or timeline")
    resting = 10 * weight_kg + 6.25 * height_cm - 5 * age + (5 if equation == "male" else -161)
    maintenance = round(resting * factors[activity_level])
    calories = maintenance + adjustments[goal]
    if calories < 1000:
        raise ValueError("The estimate is below 1,000 kcal/day; set targets manually with qualified support")
    protein_per_kg = 1.4 if activity_level in {"moderate", "active", "very_active"} else 0.8
    protein = round(min(weight_kg * protein_per_kg, calories * 0.35 / 4))
    carbs = round(calories * 0.45 / 4)
    fat = max(0, round((calories - protein * 4 - carbs * 4) / 9))
    return {"resting_kcal": round(resting), "maintenance_kcal": maintenance, "calories": calories,
            "protein_g": protein, "carbs_g": carbs, "fat_g": fat,
            "assumptions": {"activity_factor": factors[activity_level], "goal_adjustment_kcal": adjustments[goal],
                            "exercise_included_in_activity": True, "protein_g_per_kg": protein_per_kg,
                            "carbohydrate_energy_fraction": 0.45, "fat_energy_fraction": "remaining 20–45%",
                            "estimated_weeks": estimated_weeks,
                            "source": "Mifflin-St Jeor; see docs/ROADMAP.md"}}


def scale_nutrients(per_100g: dict, quantity_g: float) -> dict:
    """Deterministic macro scaling; provider values are kept to 2 decimals."""
    factor = quantity_g / 100
    return {key: round(float(per_100g.get(key, 0) or 0) * factor, 2)
            for key in ("calories", "protein_g", "carbs_g", "fat_g")}


def prepare_meal_plan(db, fields: dict) -> dict:
    """Resolve user-owned foods and create stable nutrient snapshots for a plan."""
    title = str(fields.get("title", "")).strip()
    start = date.fromisoformat(str(fields["start_date"]))
    end = date.fromisoformat(str(fields["end_date"]))
    if not title or len(title) > 160 or end < start or (end - start).days > 90:
        raise ValueError("Meal plan title and date range are invalid")
    meals = fields.get("meals") or []
    if not meals or len(meals) > 100:
        raise ValueError("A meal plan needs between 1 and 100 planned meals")
    normalized = []
    for meal_index, meal in enumerate(meals):
        planned_date = date.fromisoformat(str(meal["planned_date"]))
        meal_type = meal["meal_type"]
        items = meal.get("items") or []
        if planned_date < start or planned_date > end or meal_type not in {"breakfast", "lunch", "dinner", "snack"}:
            raise ValueError("Meal is outside the plan date range or has an invalid type")
        if not items or len(items) > 20:
            raise ValueError("Each planned meal needs between 1 and 20 foods")
        saved_items = []
        for item_index, item in enumerate(items):
            quantity = float(item["quantity_g"])
            if not math.isfinite(quantity) or quantity <= 0 or quantity > 20000:
                raise ValueError("Planned food quantity must be between 0 and 20000 g")
            food = db.get_fitness_food(str(item["food_id"]))
            if food is None:
                raise ValueError("Meal plan contains an unavailable verified food")
            saved_items.append({
                "food_id": str(food["id"]), "food_name": food["name"],
                "source": food["source"], "source_id": food["source_id"],
                "quantity_g": quantity,
                "calories_per_100g": float(food["calories"]),
                "protein_per_100g": float(food["protein_g"]),
                "carbs_per_100g": float(food["carbs_g"]),
                "fat_per_100g": float(food["fat_g"]), "position": item_index,
            })
        normalized.append({"planned_date": planned_date.isoformat(), "meal_type": meal_type,
                           "title": str(meal.get("title", ""))[:160], "position": meal_index, "items": saved_items})
    source_document_id = fields.get("source_document_id")
    return {"title": title, "start_date": start.isoformat(), "end_date": end.isoformat(),
            "source_document_id": str(source_document_id) if source_document_id else None,
            "meals": normalized}


def prepare_training_plan(db, fields: dict) -> dict:
    title = str(fields.get('title', '')).strip()
    objective = str(fields.get('objective', '')).strip()
    starts_on = date.fromisoformat(str(fields['starts_on']))
    weeks = int(fields['duration_weeks'])
    sessions = fields.get('sessions') or []
    if not title or len(title) > 160 or len(objective) > 200 or not 1 <= weeks <= 52 or not sessions or len(sessions) > weeks * 7:
        raise ValueError('Training plan title, duration and sessions are invalid')
    exercises = {str(item['id']): item for item in db.list_exercises()}
    normalized, used_days = [], set()
    for session in sessions:
        week, weekday = int(session['week_number']), int(session['weekday'])
        day = (week, weekday)
        if not 1 <= week <= weeks or not 0 <= weekday <= 6 or day in used_days:
            raise ValueError('Training plan has an invalid or duplicate week day')
        used_days.add(day)
        rows = []
        for position, item in enumerate(session['exercises']):
            exercise_id = str(item['exercise_id'])
            if exercise_id not in exercises:
                raise ValueError('Training plan references an unavailable exercise')
            if int(item['rep_max']) < int(item['rep_min']):
                raise ValueError('Training plan repetition range is invalid')
            rows.append({**item, 'exercise_id': exercise_id, 'position': position})
        normalized.append({**session, 'week_number': week, 'weekday': weekday, 'position': len(normalized), 'exercises': rows})
    return {'title': title, 'objective': objective, 'starts_on': starts_on.isoformat(), 'duration_weeks': weeks, 'sessions': normalized}


def shopping_list_text(items: list[dict], title: str, start_date: str, end_date: str) -> str:
    """Format exact food references and gram totals without unsafe name merging."""
    lines = [title.strip() or "Shopping list", f"{start_date} – {end_date}", "", "Ingredients"]
    if not items:
        lines.append("- No ingredients in this date range")
    for item in items:
        grams = item.get("quantity_g")
        amount = f"{float(grams):g} g" if grams is not None else "quantity to choose"
        attribution = f" ({item['source']})" if item.get("source") else ""
        check = "x" if item.get("purchased") else " "
        lines.append(f"- [{check}] {item['food_name']} — {amount}{attribution}")
    lines.extend(["", "Quantities for the selected planned meals. Verify package sizes while shopping."])
    return "\n".join(lines)


def search_open_food_facts(query: str, limit: int = 12) -> list[dict]:
    normalized_query = " ".join(query.split())
    cache_key = f"{_search_key(normalized_query)}:{min(max(limit, 1), 20)}"
    now = time.monotonic()
    with _search_lock:
        cached = _search_cache.get(cache_key)
        if cached and now - cached[0] < 900:
            return [dict(food) for food in cached[1]]
    params = urlencode({"search_terms": normalized_query, "search_simple": "1", "action": "process", "json": "1", "lc": "pt",
                        "page_size": min(max(limit, 1), 20), "fields": "code,product_name,product_name_pt,product_name_en,nutriments,serving_size"})
    request = Request("https://world.openfoodfacts.org/cgi/search.pl?" + params,
                      headers={"User-Agent": "Lumio/1.0 (fitness nutrition)", "Accept": "application/json"})
    with urlopen(request, timeout=5) as response:
        payload = json.loads(response.read(2_000_000))
    foods = []
    seen_codes = set()
    for product in payload.get("products", []):
        n = product.get("nutriments") or {}
        name = product.get("product_name_pt") or product.get("product_name") or product.get("product_name_en")
        code = str(product.get("code") or "")
        if not name or not code or code in seen_codes or n.get("energy-kcal_100g") is None:
            continue
        try:
            raw_values = {"calories": n.get("energy-kcal_100g"), "protein_g": n.get("proteins_100g"),
                          "carbs_g": n.get("carbohydrates_100g"), "fat_g": n.get("fat_100g")}
            if any(value is None for value in raw_values.values()):
                continue
            values = {key: float(value) for key, value in raw_values.items()}
            if any(not math.isfinite(v) or v < 0 for v in values.values()):
                continue
            if values["calories"] > 1000 or any(values[key] > 100 for key in ("protein_g", "carbs_g", "fat_g")):
                continue
            if sum(values[key] for key in ("protein_g", "carbs_g", "fat_g")) > 110:
                continue
        except (TypeError, ValueError):
            continue
        seen_codes.add(code)
        foods.append({"id": code, "source_id": code, "source": "open_food_facts", "name": name[:200], "serving_size": str(product.get("serving_size") or ""), **values})
    foods.sort(key=lambda food: (_search_key(normalized_query) not in _search_key(food["name"]), food["name"].casefold()))
    foods = foods[:limit]
    with _search_lock:
        if len(_search_cache) >= 128:
            oldest = min(_search_cache, key=lambda key: _search_cache[key][0])
            _search_cache.pop(oldest, None)
        _search_cache[cache_key] = (time.monotonic(), foods)
    return [dict(food) for food in foods]


def _search_key(value: str) -> str:
    return "".join(char for char in unicodedata.normalize("NFKD", value.casefold()) if not unicodedata.combining(char))


def search_usda_fdc(query: str, limit: int = 8) -> list[dict]:
    """Search generic USDA foods when an operator-configured server key exists."""
    api_key = os.environ.get("USDA_FDC_API_KEY", "").strip()
    if not api_key:
        return []
    request = Request(
        "https://api.nal.usda.gov/fdc/v1/foods/search?" + urlencode({"api_key": api_key}),
        data=json.dumps({"query": query, "dataType": ["Foundation", "SR Legacy", "Survey"], "pageSize": min(max(limit, 1), 12)}).encode(),
        headers={"User-Agent": "Lumio/1.0 (fitness nutrition)", "Accept": "application/json", "Content-Type": "application/json"},
        method="POST",
    )
    with urlopen(request, timeout=5) as response:
        payload = json.loads(response.read(2_000_000))
    foods = []
    for item in payload.get("foods", []):
        nutrients = {str(n.get("nutrientId")): n for n in item.get("foodNutrients", []) if isinstance(n, dict)}
        kcal = nutrients.get("1008", {}).get("value")
        if kcal is None and nutrients.get("1062", {}).get("value") is not None:
            kcal = float(nutrients["1062"]["value"]) / 4.184
        values = {"calories": kcal, "protein_g": nutrients.get("1003", {}).get("value"),
                  "carbs_g": nutrients.get("1005", {}).get("value"), "fat_g": nutrients.get("1004", {}).get("value")}
        if not item.get("description") or any(v is None for v in values.values()):
            continue
        try:
            values = {key: float(value) for key, value in values.items()}
            if any(not math.isfinite(value) or value < 0 for value in values.values()):
                continue
            if values["calories"] > 1000 or any(values[key] > 100 for key in ("protein_g", "carbs_g", "fat_g")):
                continue
            if sum(values[key] for key in ("protein_g", "carbs_g", "fat_g")) > 110:
                continue
        except (TypeError, ValueError):
            continue
        source_id = str(item.get("fdcId") or "")
        foods.append({"id": f"fdc:{source_id}", "source_id": source_id, "source": "usda_fdc",
                      "name": str(item["description"])[:200], "serving_size": "Per 100 g", **values})
    return foods[:limit]


def search_food_providers(query: str, limit: int = 12) -> tuple[list[dict], str]:
    """Prefer EU/label coverage from OFF and add authoritative generic foods from FDC."""
    has_usda = bool(os.environ.get("USDA_FDC_API_KEY", "").strip())
    off_failed = False
    usda_failed = False
    try:
        off = search_open_food_facts(query, max(1, limit - 4) if has_usda else limit)
    except (OSError, ValueError):
        off = []
        off_failed = True
    try:
        usda = search_usda_fdc(query, min(4, limit)) if has_usda else []
    except (OSError, ValueError):
        usda = []
        usda_failed = True
    providers = []
    if off:
        providers.append("Open Food Facts (ODbL)")
    if usda:
        providers.append("USDA FoodData Central (public domain)")
    foods = off + usda
    if not foods and off_failed and (not has_usda or usda_failed):
        raise OSError("No food data provider is currently available")
    return foods[:limit], " · ".join(providers)
