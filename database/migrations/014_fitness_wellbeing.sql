BEGIN;

ALTER TABLE fitness_profiles
    ADD COLUMN IF NOT EXISTS energy_equation TEXT CHECK (energy_equation IN ('male', 'female')),
    ADD COLUMN IF NOT EXISTS goal_type TEXT CHECK (goal_type IN ('lose_weight', 'gain_weight', 'maintain', 'build_muscle', 'recomposition', 'general_fitness', 'track_only')),
    ADD COLUMN IF NOT EXISTS target_weight_kg NUMERIC(5,1) CHECK (target_weight_kg BETWEEN 20 AND 500),
    ADD COLUMN IF NOT EXISTS target_date DATE,
    ADD COLUMN IF NOT EXISTS weekly_rate_kg NUMERIC(4,2) CHECK (weekly_rate_kg BETWEEN -2 AND 2),
    ADD COLUMN IF NOT EXISTS onboarding_step SMALLINT NOT NULL DEFAULT 0 CHECK (onboarding_step BETWEEN 0 AND 7),
    ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS onboarding_skipped BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE nutrition_goals ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'calculated'));
UPDATE fitness_profiles SET onboarding_completed=TRUE
WHERE height_cm IS NOT NULL OR weight_kg IS NOT NULL OR cardinality(objectives) > 0 OR activity_level IS NOT NULL;
CREATE TABLE IF NOT EXISTS nutrition_goal_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    calories INTEGER NOT NULL CHECK (calories BETWEEN 500 AND 10000),
    protein_g NUMERIC(8,2) NOT NULL CHECK (protein_g BETWEEN 0 AND 1000),
    carbs_g NUMERIC(8,2) NOT NULL CHECK (carbs_g BETWEEN 0 AND 2000),
    fat_g NUMERIC(8,2) NOT NULL CHECK (fat_g BETWEEN 0 AND 1000),
    source TEXT NOT NULL CHECK (source IN ('manual', 'calculated')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_nutrition_goal_history_user_date ON nutrition_goal_history(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS fitness_weight_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recorded_on DATE NOT NULL,
    weight_kg NUMERIC(5,1) NOT NULL CHECK (weight_kg BETWEEN 20 AND 500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, recorded_on)
);
CREATE INDEX IF NOT EXISTS idx_fitness_weight_entries_user_date ON fitness_weight_entries(user_id, recorded_on DESC);

CREATE TABLE IF NOT EXISTS fitness_water_goals (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    target_ml INTEGER CHECK (target_ml BETWEEN 250 AND 10000),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS fitness_water_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    amount_ml INTEGER NOT NULL CHECK (amount_ml BETWEEN 1 AND 5000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fitness_water_entries_user_date ON fitness_water_entries(user_id, logged_at DESC);

DO $$
DECLARE table_name TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY['nutrition_goal_history','fitness_weight_entries','fitness_water_goals','fitness_water_entries'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
        EXECUTE format('DROP POLICY IF EXISTS %I ON %I', table_name || '_isolation', table_name);
        EXECUTE format('CREATE POLICY %I ON %I FOR ALL USING (user_id = NULLIF(current_setting(''app.user_id'', TRUE), '''')::UUID) WITH CHECK (user_id = NULLIF(current_setting(''app.user_id'', TRUE), '''')::UUID)', table_name || '_isolation', table_name);
    END LOOP;
END $$;

COMMIT;
