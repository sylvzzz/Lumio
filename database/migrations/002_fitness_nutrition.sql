BEGIN;

CREATE TABLE IF NOT EXISTS nutrition_goals (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    calories INTEGER NOT NULL DEFAULT 2000 CHECK (calories BETWEEN 500 AND 10000),
    protein_g NUMERIC(8,2) NOT NULL DEFAULT 100 CHECK (protein_g BETWEEN 0 AND 1000),
    carbs_g NUMERIC(8,2) NOT NULL DEFAULT 250 CHECK (carbs_g BETWEEN 0 AND 2000),
    fat_g NUMERIC(8,2) NOT NULL DEFAULT 67 CHECK (fat_g BETWEEN 0 AND 1000),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS meal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    eaten_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast','lunch','dinner','snack')),
    food_name TEXT NOT NULL CHECK (length(food_name) BETWEEN 1 AND 200),
    quantity_g NUMERIC(10,2) NOT NULL CHECK (quantity_g > 0 AND quantity_g <= 20000),
    calories NUMERIC(10,2) NOT NULL CHECK (calories >= 0),
    protein_g NUMERIC(10,2) NOT NULL CHECK (protein_g >= 0),
    carbs_g NUMERIC(10,2) NOT NULL CHECK (carbs_g >= 0),
    fat_g NUMERIC(10,2) NOT NULL CHECK (fat_g >= 0),
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('open_food_facts','manual')),
    source_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_meal_entries_user_date ON meal_entries(user_id, eaten_at DESC);
ALTER TABLE nutrition_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS nutrition_goals_isolation ON nutrition_goals;
CREATE POLICY nutrition_goals_isolation ON nutrition_goals FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);
DROP POLICY IF EXISTS meal_entries_isolation ON meal_entries;
CREATE POLICY meal_entries_isolation ON meal_entries FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

CREATE TABLE IF NOT EXISTS workout_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (ended_at IS NULL OR ended_at >= started_at)
);
CREATE INDEX IF NOT EXISTS idx_workout_sessions_user_date ON workout_sessions(user_id, started_at DESC);
ALTER TABLE workout_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workout_sessions_isolation ON workout_sessions;
CREATE POLICY workout_sessions_isolation ON workout_sessions FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

COMMIT;
