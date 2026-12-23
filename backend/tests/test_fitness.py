import json
import os
import unittest
from unittest.mock import patch

from src.fitness import scale_nutrients, search_open_food_facts, search_usda_fdc, shopping_list_text, suggest_nutrition_targets


class FitnessDomainTests(unittest.TestCase):
    def test_goal_preview_is_deterministic_and_does_not_depend_on_user_data(self):
        result = suggest_nutrition_targets(30, 170, 70, "female", "moderate", "lose_weight")
        self.assertEqual(result["resting_kcal"], 1452)
        self.assertEqual(result["maintenance_kcal"], 2250)
        self.assertEqual(result["calories"], 1950)
        self.assertEqual(result["protein_g"], 98)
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
        payload = json.dumps({"products": products}).encode()

        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): return None
            def read(self, _limit): return payload

        with patch("src.fitness.urlopen", return_value=Response()) as upstream:
            result = search_open_food_facts("arroz", limit=2)
            search_open_food_facts("arroz", limit=2)
        self.assertEqual([food["name"] for food in result], ["Food 0", "Food 1"])
        self.assertEqual(upstream.call_count, 1)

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


if __name__ == "__main__":
    unittest.main()
