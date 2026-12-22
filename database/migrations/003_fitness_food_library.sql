BEGIN;

CREATE TABLE IF NOT EXISTS fitness_foods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source TEXT NOT NULL CHECK (source IN ('open_food_facts','manual')),
    source_id TEXT,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    serving_size TEXT NOT NULL DEFAULT '',
    calories NUMERIC(10,2) NOT NULL CHECK (calories BETWEEN 0 AND 1000),
    protein_g NUMERIC(10,2) NOT NULL CHECK (protein_g BETWEEN 0 AND 100),
    carbs_g NUMERIC(10,2) NOT NULL CHECK (carbs_g BETWEEN 0 AND 100),
    fat_g NUMERIC(10,2) NOT NULL CHECK (fat_g BETWEEN 0 AND 100),
    favorite BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, source, source_id),
    CHECK (protein_g + carbs_g + fat_g <= 110)
);
CREATE INDEX IF NOT EXISTS idx_fitness_foods_user_favorites ON fitness_foods(user_id, favorite, name);
ALTER TABLE fitness_foods ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fitness_foods_isolation ON fitness_foods;
CREATE POLICY fitness_foods_isolation ON fitness_foods FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

ALTER TABLE meal_entries ADD COLUMN IF NOT EXISTS food_id UUID REFERENCES fitness_foods(id) ON DELETE SET NULL;

COMMIT;
