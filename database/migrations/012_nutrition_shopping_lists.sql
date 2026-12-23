BEGIN;

CREATE TABLE IF NOT EXISTS nutrition_shopping_lists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id UUID,
    note_id UUID REFERENCES notes(id) ON DELETE SET NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (plan_id,user_id) REFERENCES meal_plans(id,user_id) ON DELETE SET NULL (plan_id),
    UNIQUE (id,user_id),
    CHECK (end_date >= start_date AND end_date - start_date <= 90)
);
ALTER TABLE nutrition_shopping_lists ADD COLUMN IF NOT EXISTS note_synced_content TEXT;
CREATE INDEX IF NOT EXISTS idx_nutrition_shopping_lists_user_updated ON nutrition_shopping_lists(user_id,updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_nutrition_shopping_lists_plan_range ON nutrition_shopping_lists(user_id,plan_id,start_date,end_date) WHERE plan_id IS NOT NULL;
ALTER TABLE nutrition_shopping_lists ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nutrition_shopping_lists_isolation ON nutrition_shopping_lists;
CREATE POLICY nutrition_shopping_lists_isolation ON nutrition_shopping_lists FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

CREATE TABLE IF NOT EXISTS nutrition_shopping_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    list_id UUID NOT NULL,
    food_id UUID REFERENCES fitness_foods(id) ON DELETE SET NULL,
    food_name TEXT NOT NULL CHECK (length(trim(food_name)) BETWEEN 1 AND 200),
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','open_food_facts','usda_fdc')),
    source_id TEXT,
    quantity_g NUMERIC(10,2) CHECK (quantity_g IS NULL OR quantity_g > 0),
    purchased BOOLEAN NOT NULL DEFAULT FALSE,
    manually_added BOOLEAN NOT NULL DEFAULT FALSE,
    excluded BOOLEAN NOT NULL DEFAULT FALSE,
    position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
    FOREIGN KEY (list_id,user_id) REFERENCES nutrition_shopping_lists(id,user_id) ON DELETE CASCADE,
    UNIQUE (id,user_id)
);
CREATE INDEX IF NOT EXISTS idx_nutrition_shopping_items_list ON nutrition_shopping_items(user_id,list_id,position,id);
ALTER TABLE nutrition_shopping_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nutrition_shopping_items_isolation ON nutrition_shopping_items;
CREATE POLICY nutrition_shopping_items_isolation ON nutrition_shopping_items FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

COMMIT;
