import json
import os
import unittest
from unittest.mock import patch

from src.fitness import scale_nutrients, search_local_foods, search_open_food_facts, search_usda_fdc, shopping_list_text, suggest_nutrition_targets


class FitnessDomainTests(unittest.TestCase):
    def test_goal_preview_is_deterministic_and_does_not_depend_on_user_data(self):
        result = suggest_nutrition_targets(30, 170, 70, "female", "moderate", "lose_weight")
        self.assertEqual(result["resting_kcal"], 1452)
        self.assertEqual(result["maintenance_kcal"], 2250)
        self.assertEqual(result["calories"], 1950)
        self.assertEqual(result["protein_g"], 122)
        self.assertEqual(result["fat_g"], 65)
        self.assertEqual(result["assumptions"]["protein_adjustment_percent"], 25)
        self.assertEqual(result["assumptions"]["fat_adjustment_percent"], 15)
        self.assertLessEqual(abs(result["protein_g"] * 4 + result["carbs_g"] * 4 + result["fat_g"] * 9 - result["calories"]), 10)
        self.assertTrue(result["assumptions"]["exercise_included_in_activity"])

    def test_goal_preview_blocks_out_of_scope_adults_and_low_intake(self):
        with self.assertRaises(ValueError):
            suggest_nutrition_targets(18, 170, 70, "female", "moderate", "maintain")
        with self.assertRaises(ValueError):
            suggest_nutrition_targets(30, 150, 36, "female", "sedentary", "lose_weight")

    def test_scales_nutrients_deterministically(self):
        result = scale_nutrients({"calories": 123.4, "protein_g": 8.15, "carbs_g": 10, "fat_g": 2}, 150)
        self.assertEqual(result, {"calories": 185.1, "protein_g": 12.23, "carbs_g": 15, "fat_g": 3})

    def test_shopping_list_is_editable_checklist_with_exact_quantities(self):
        content = shopping_list_text([{"food_name": "Arroz cozido", "source": "USDA FoodData Central", "quantity_g": 250}], "Shopping list — Week plan", "2026-12-21", "2026-12-27")
        self.assertIn("- [ ] Arroz cozido — 250 g (USDA FoodData Central)", content)
        self.assertIn("2026-12-21 – 2026-12-27", content)

    def test_food_search_filters_incomplete_and_caps_results(self):
        products = [{"code": str(i), "product_name_pt": f"Food {i}", "nutriments": {
            "energy-kcal_100g": 100, "proteins_100g": 3, "carbohydrates_100g": 10, "fat_100g": 2}}
            for i in range(3)]
        products.append({"code": "bad", "product_name": "Incomplete", "nutriments": {}})
        products.append({"code": "missing-macro", "product_name": "Macro missing", "nutriments": {
            "energy-kcal_100g": 100, "proteins_100g": 3, "carbohydrates_100g": 10}})
        products.append({"code": "0", "product_name": "Duplicate", "nutriments": {
            "energy-kcal_100g": 100, "proteins_100g": 3, "carbohydrates_100g": 10, "fat_100g": 2}})
        payload = json.dumps({"hits": products}).encode()

        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): return None
            def read(self, _limit): return payload

        with patch("src.fitness.urlopen", return_value=Response()) as upstream:
            result = search_open_food_facts("arroz", limit=2)
            search_open_food_facts("arroz", limit=2)
        self.assertEqual([food["name"] for food in result], ["Food 0", "Food 1"])
        self.assertEqual(upstream.call_count, 1)

    def test_open_food_facts_barcode_lookup_uses_exact_code_query(self):
        payload = json.dumps({"hits": [{"code": "5600315281610", "product_name_pt": "Iogurte grego", "nutriments": {
            "energy-kcal_100g": 133, "proteins_100g": 5.4, "carbohydrates_100g": 18, "fat_100g": 4.8}}]}).encode()
        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): return None
            def read(self, _limit): return payload
        with patch("src.fitness.urlopen", return_value=Response()) as upstream:
            result = search_open_food_facts("5600315281610", 1)
        self.assertEqual(result[0]["source_id"], "5600315281610")
        self.assertEqual(json.loads(upstream.call_args.args[0].data)["q"], 'code:"5600315281610"')

    def test_usda_food_values_are_mapped_and_source_attributed(self):
        payload = json.dumps({"foods": [{"fdcId": 1234, "description": "Rice, white, cooked", "foodNutrients": [
            {"nutrientId": 1008, "value": 130}, {"nutrientId": 1003, "value": 2.7},
            {"nutrientId": 1005, "value": 28}, {"nutrientId": 1004, "value": 0.3},
        ]}]}).encode()

        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): return None
            def read(self, _limit): return payload

        with patch.dict(os.environ, {"USDA_FDC_API_KEY": "server-test-key"}), patch("src.fitness.urlopen", return_value=Response()):
            result = search_usda_fdc("rice")
        self.assertEqual(result[0]["source"], "usda_fdc")
        self.assertEqual(result[0]["source_id"], "1234")
        self.assertEqual(result[0]["calories"], 130)

    def test_local_catalogue_resolves_portuguese_and_english_generic_foods(self):
        for query in ("arroz cozido", "arroz integral", "massa", "frango", "ovo", "banana", "aveia", "batata", "azeite", "pão", "leite", "iogurte grego", "salmão", "atum", "carne picada", "manteiga de amendoim", "whey protein", "cooked rice", "chicken breast"):
            with self.subTest(query=query):
                foods = search_local_foods(query, 5)
                self.assertTrue(foods, query)
                self.assertTrue(all(food["source"] == "usda_fdc" and food["source_id"] for food in foods))
                self.assertTrue(all(all(key in food for key in ("calories", "protein_g", "carbs_g", "fat_g")) for food in foods))
        cooked_rice = search_local_foods("arroz cozido", 5, "en")[0]["name"].casefold()
        chicken = search_local_foods("chicken breast", 5)[0]["name"].casefold()
        self.assertIn("cooked", cooked_rice)
        self.assertEqual(search_local_foods("arroz cozido", 1, "pt")[0]["name"], "Arroz branco cozido")
        self.assertIn("Rice, white, long-grain", search_local_foods("arroz cozido", 1)[0]["source_name"])
        self.assertNotIn("parboiled", cooked_rice)
        self.assertIn("breast", chicken)
        self.assertNotIn("deli", chicken)
        self.assertIn("raw", chicken)
        self.assertEqual(search_local_foods("oats", 1)[0]["name"], "Oats, dry")


if __name__ == "__main__":
    unittest.main()
