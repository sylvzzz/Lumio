BEGIN;

CREATE TABLE IF NOT EXISTS meal_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    source_document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_date >= start_date AND end_date - start_date <= 90),
    UNIQUE (id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_meal_plans_user_dates ON meal_plans(user_id,start_date,end_date);
ALTER TABLE meal_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS meal_plans_isolation ON meal_plans;
CREATE POLICY meal_plans_isolation ON meal_plans FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

CREATE TABLE IF NOT EXISTS planned_meals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL,
    planned_date DATE NOT NULL,
    meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast','lunch','dinner','snack')),
    title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 160),
    position INTEGER NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 19),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (plan_id,user_id) REFERENCES meal_plans(id,user_id) ON DELETE CASCADE,
    UNIQUE (id,user_id),
    UNIQUE (plan_id,planned_date,meal_type,position)
);
CREATE INDEX IF NOT EXISTS idx_planned_meals_user_date ON planned_meals(user_id,planned_date,meal_type,position);
ALTER TABLE planned_meals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS planned_meals_isolation ON planned_meals;
CREATE POLICY planned_meals_isolation ON planned_meals FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

CREATE TABLE IF NOT EXISTS planned_meal_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    planned_meal_id UUID NOT NULL,
    food_id UUID NOT NULL REFERENCES fitness_foods(id) ON DELETE RESTRICT,
    food_name TEXT NOT NULL CHECK (length(food_name) BETWEEN 1 AND 200),
    source TEXT NOT NULL CHECK (source IN ('manual','open_food_facts','usda_fdc')),
    source_id TEXT,
    quantity_g NUMERIC(8,2) NOT NULL CHECK (quantity_g > 0 AND quantity_g <= 20000),
    calories_per_100g NUMERIC(10,4) NOT NULL CHECK (calories_per_100g >= 0),
    protein_per_100g NUMERIC(10,4) NOT NULL CHECK (protein_per_100g >= 0),
    carbs_per_100g NUMERIC(10,4) NOT NULL CHECK (carbs_per_100g >= 0),
    fat_per_100g NUMERIC(10,4) NOT NULL CHECK (fat_per_100g >= 0),
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 19),
    FOREIGN KEY (planned_meal_id,user_id) REFERENCES planned_meals(id,user_id) ON DELETE CASCADE,
    UNIQUE (planned_meal_id,position)
);
CREATE INDEX IF NOT EXISTS idx_planned_items_user_meal ON planned_meal_items(user_id,planned_meal_id,position);
ALTER TABLE planned_meal_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS planned_meal_items_isolation ON planned_meal_items;
CREATE POLICY planned_meal_items_isolation ON planned_meal_items FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

ALTER TABLE meal_entries ADD COLUMN IF NOT EXISTS source_planned_item_id UUID REFERENCES planned_meal_items(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_consumed_planned_item_once ON meal_entries(user_id,source_planned_item_id) WHERE source_planned_item_id IS NOT NULL;

COMMIT;
