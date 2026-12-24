BEGIN;

CREATE TABLE IF NOT EXISTS fitness_recipes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
    servings INTEGER NOT NULL CHECK (servings BETWEEN 1 AND 100),
    instructions TEXT NOT NULL DEFAULT '' CHECK (length(instructions) <= 10000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_fitness_recipes_user_updated ON fitness_recipes(user_id, updated_at DESC);
ALTER TABLE fitness_recipes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fitness_recipes_isolation ON fitness_recipes;
CREATE POLICY fitness_recipes_isolation ON fitness_recipes FOR ALL
    USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

CREATE TABLE IF NOT EXISTS fitness_recipe_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipe_id UUID NOT NULL,
    food_id UUID REFERENCES fitness_foods(id) ON DELETE SET NULL,
    food_name TEXT NOT NULL CHECK (length(food_name) BETWEEN 1 AND 200),
    source TEXT NOT NULL CHECK (source IN ('open_food_facts','usda_fdc','manual')),
    source_id TEXT,
    quantity_g NUMERIC(10,2) NOT NULL CHECK (quantity_g BETWEEN 0.1 AND 20000),
    calories_per_100g NUMERIC(10,2) NOT NULL CHECK (calories_per_100g BETWEEN 0 AND 1000),
    protein_per_100g NUMERIC(8,2) NOT NULL CHECK (protein_per_100g BETWEEN 0 AND 100),
    carbs_per_100g NUMERIC(8,2) NOT NULL CHECK (carbs_per_100g BETWEEN 0 AND 100),
    fat_per_100g NUMERIC(8,2) NOT NULL CHECK (fat_per_100g BETWEEN 0 AND 100),
    position INTEGER NOT NULL CHECK (position >= 0),
    CHECK (protein_per_100g + carbs_per_100g + fat_per_100g <= 110),
    FOREIGN KEY (user_id, recipe_id) REFERENCES fitness_recipes(user_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fitness_recipe_items_recipe ON fitness_recipe_items(user_id, recipe_id, position);
ALTER TABLE fitness_recipe_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fitness_recipe_items_isolation ON fitness_recipe_items;
CREATE POLICY fitness_recipe_items_isolation ON fitness_recipe_items FOR ALL
    USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

COMMIT;
