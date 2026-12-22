BEGIN;

ALTER TABLE meal_entries DROP CONSTRAINT IF EXISTS meal_entries_source_check;
ALTER TABLE meal_entries ADD CONSTRAINT meal_entries_source_check
    CHECK (source IN ('open_food_facts','usda_fdc','manual'));
ALTER TABLE fitness_foods DROP CONSTRAINT IF EXISTS fitness_foods_source_check;
ALTER TABLE fitness_foods ADD CONSTRAINT fitness_foods_source_check
    CHECK (source IN ('open_food_facts','usda_fdc','manual'));

COMMIT;
