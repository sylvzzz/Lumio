"""Fitness domain calculations and Open Food Facts integration."""
import json
import math
import os
import csv
import re
from pathlib import Path
import threading
import time
import unicodedata
from datetime import date
from urllib.parse import urlencode
from urllib.request import Request, urlopen

_search_cache: dict[str, tuple[float, list[dict]]] = {}
_search_lock = threading.Lock()
_local_foods: list[dict] | None = None
_food_curation: dict[str, dict] | None = None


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
    protein_per_kg = (1.4 if activity_level in {"moderate", "active", "very_active"} else 0.8) * 1.25
    protein = round(min(weight_kg * protein_per_kg, calories * 0.35 / 4))
    baseline_protein = round(min(weight_kg * protein_per_kg / 1.25, calories * 0.35 / 4))
    baseline_carbs = round(calories * 0.45 / 4)
    baseline_fat = max(0, round((calories - baseline_protein * 4 - baseline_carbs * 4) / 9))
    fat = max(round(calories * 0.20 / 9), round(baseline_fat * 0.85))
    carbs = max(0, round((calories - protein * 4 - fat * 9) / 4))
    return {"resting_kcal": round(resting), "maintenance_kcal": maintenance, "calories": calories,
            "protein_g": protein, "carbs_g": carbs, "fat_g": fat,
            "assumptions": {"activity_factor": factors[activity_level], "goal_adjustment_kcal": adjustments[goal],
                            "exercise_included_in_activity": True, "protein_g_per_kg": protein_per_kg,
                            "protein_adjustment_percent": 25, "fat_adjustment_percent": 15,
                            "fat_minimum_energy_fraction": 0.20,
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
    exercises = {str(item['id']): item for item in db.list_exercises(limit=1000)}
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


def search_open_food_facts(query: str, limit: int = 12, page: int = 1) -> list[dict]:
    normalized_query = " ".join(query.split())
    limit = min(max(limit, 1), 20)
    page = min(max(page, 1), 100)
    cache_key = f"off:{_search_key(normalized_query)}:{limit}:{page}"
    now = time.monotonic()
    with _search_lock:
        cached = _search_cache.get(cache_key)
        if cached and now - cached[0] < 900:
            return [dict(food) for food in cached[1]]
    request = Request("https://search.openfoodfacts.org/search", data=json.dumps({
        "q": f'code:"{normalized_query}"' if re.fullmatch(r"\d{8,14}", normalized_query) else normalized_query,
        "page": page, "page_size": limit, "langs": ["pt", "en"], "boost_phrase": True,
        "fields": ["code", "product_name", "product_name_pt", "product_name_en", "nutriments", "serving_size"],
    }).encode(), headers={"User-Agent": "Lumio/1.0 (fitness nutrition)", "Accept": "application/json", "Content-Type": "application/json"}, method="POST")
    with urlopen(request, timeout=5) as response:
        payload = json.loads(response.read(2_000_000))
    foods = []
    seen_codes = set()
    for product in payload.get("hits", []):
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


_food_terms = {
    "arroz": "rice", "cozido": "cooked", "cozida": "cooked", "branco": "white", "branca": "white",
    "integral": "brown", "massa": "pasta", "frango": "chicken", "peito": "breast", "ovo": "egg",
    "ovos": "egg", "banana": "banana", "aveia": "oats", "batata": "potato", "azeite": "olive",
    "pao": "bread", "leite": "milk", "iogurte": "yogurt", "grego": "greek", "salmao": "salmon",
    "atum": "tuna", "carne": "beef", "picada": "ground", "manteiga": "butter", "amendoim": "peanut",
    "whey": "whey", "proteina": "protein", "grelhado": "grilled", "grelhada": "grilled",
    "assado": "roasted", "assada": "roasted", "cru": "raw", "crua": "raw",
}
_food_prefixes = {
    "arroz": "rice, white, long-grain", "arroz cozido": "rice, white, long-grain", "arroz integral": "rice, brown, long-grain", "rice": "rice, white, long-grain",
    "massa": "pasta,", "frango": "chicken,", "chicken breast": "chicken, broilers or fryers, breast", "ovo": "egg, whole, raw",
    "ovos": "egg, whole, raw", "banana": "bananas, raw", "aveia": "oats", "batata": "potatoes,",
    "azeite": "oil, olive", "pao": "bread, white", "leite": "milk, fluid", "iogurte grego": "yogurt, greek",
    "salmao": "salmon,", "atum": "fish, tuna", "carne picada": "beef,",
    "manteiga de amendoim": "peanut butter,", "whey protein": "beverages, protein powder", "oats": "oats (",
}


def search_local_foods(query: str, limit: int = 8, language: str = "en") -> list[dict]:
    """Search the bundled USDA SR Legacy generic catalogue, including PT aliases."""
    global _local_foods, _food_curation
    if _local_foods is None:
        path = Path(__file__).resolve().parents[1] / "catalogue" / "usda_sr_legacy.csv"
        with path.open(encoding="utf-8", newline="") as foods_file:
            _local_foods = [{**row, **{key: float(row[key]) for key in ("calories", "protein_g", "carbs_g", "fat_g")},
                             "portions": json.loads(row["portions"])} for row in csv.DictReader(foods_file)]
        _food_curation = json.loads((path.parent / "food-curation.json").read_text(encoding="utf-8"))
    normalized = _search_key(" ".join(query.split()))
    terms = [_food_terms.get(term, term) for term in normalized.split() if term not in {"de", "do", "da", "dos", "das", "com", "para"}]
    preferred = _food_prefixes.get(normalized)
    ranked = []
    for food in _local_foods:
        name = _search_key(food["name"])
        words = set(re.findall(r"[a-z0-9]+", name))
        curated = (_food_curation or {}).get(str(food["fdc_id"]), {})
        aliases = {_search_key(alias) for alias in curated.get("aliases", [])}
        alias_match = normalized in aliases
        if not alias_match and not all(term in words or term + "s" in words for term in terms):
            continue
        noise = sum(token in words for token in ("mix", "noodles", "chips", "cake", "custard", "babyfood", "beverage", "deli", "rotisserie", "prepackaged", "flavored", "seasoned", "parboiled", "dehydrated", "precooked", "instant"))
        if "cooked" not in terms and "raw" not in terms and "cooked" in words:
            noise += 2
        preferred_match = 2 if preferred and name.startswith(preferred) else 1 if preferred and preferred in name else 0
        ranked.append((2 if alias_match else preferred_match, noise, sum(name.count(term) for term in terms), food))
    ranked.sort(key=lambda item: (-item[0], item[1], -item[2], item[3]["name"].casefold()))
    return [{"id": f"fdc:{food['fdc_id']}", "source_id": food["fdc_id"], "source": "usda_fdc",
             "name": (_food_curation or {}).get(str(food["fdc_id"]), {}).get("name_pt" if language == "pt" else "name_en", food["name"]),
             "source_name": food["name"], "serving_size": "Per 100 g", "portions": food["portions"],
             **{key: food[key] for key in ("calories", "protein_g", "carbs_g", "fat_g")}}
            for _, _, _, food in ranked[:max(1, limit)]]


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


def search_food_providers(query: str, limit: int = 12, page: int = 1, language: str = "en") -> tuple[list[dict], str]:
    """Return offline generic foods first, then current branded/provider listings."""
    local = search_local_foods(query, min(8, limit), language) if page == 1 else []
    has_usda = bool(os.environ.get("USDA_FDC_API_KEY", "").strip())
    off_failed = False
    usda_failed = False
    try:
        off = search_open_food_facts(query, max(1, limit - len(local) - (4 if has_usda else 0)), page)
    except (OSError, ValueError):
        off = []
        off_failed = True
    try:
        usda = search_usda_fdc(query, min(4, max(0, limit - len(local) - len(off)))) if has_usda else []
    except (OSError, ValueError):
        usda = []
        usda_failed = True
    providers = []
    if off:
        providers.append("Open Food Facts (ODbL)")
    if usda:
        providers.append("USDA FoodData Central (public domain)")
    foods = local + off + usda
    if not foods and off_failed and (not has_usda or usda_failed):
        raise OSError("No food data provider is currently available")
    attributions = (["USDA FoodData Central SR Legacy (public domain)"] if local else []) + providers
    return foods[:limit], " · ".join(dict.fromkeys(attributions))
