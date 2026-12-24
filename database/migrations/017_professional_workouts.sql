BEGIN;

CREATE TABLE IF NOT EXISTS fitness_exercise_favorites (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, exercise_id)
);
CREATE INDEX IF NOT EXISTS idx_fitness_exercise_favorites_exercise ON fitness_exercise_favorites(exercise_id);
ALTER TABLE fitness_exercise_favorites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fitness_exercise_favorites_isolation ON fitness_exercise_favorites;
CREATE POLICY fitness_exercise_favorites_isolation ON fitness_exercise_favorites FOR ALL
    USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

ALTER TABLE workout_template_exercises
    ADD COLUMN IF NOT EXISTS target_sets INTEGER NOT NULL DEFAULT 3 CHECK (target_sets BETWEEN 1 AND 30),
    ADD COLUMN IF NOT EXISTS rep_min INTEGER NOT NULL DEFAULT 8 CHECK (rep_min BETWEEN 1 AND 1000),
    ADD COLUMN IF NOT EXISTS rep_max INTEGER NOT NULL DEFAULT 12 CHECK (rep_max BETWEEN 1 AND 1000),
    ADD COLUMN IF NOT EXISTS target_weight_kg NUMERIC(8,2) CHECK (target_weight_kg BETWEEN 0 AND 2000),
    ADD COLUMN IF NOT EXISTS rest_seconds INTEGER NOT NULL DEFAULT 90 CHECK (rest_seconds BETWEEN 0 AND 3600),
    ADD COLUMN IF NOT EXISTS superset_group INTEGER CHECK (superset_group BETWEEN 1 AND 30);
ALTER TABLE workout_template_exercises DROP CONSTRAINT IF EXISTS workout_template_exercises_rep_range_check;
ALTER TABLE workout_template_exercises ADD CONSTRAINT workout_template_exercises_rep_range_check CHECK (rep_max >= rep_min);

ALTER TABLE workout_exercises
    ADD COLUMN IF NOT EXISTS target_sets INTEGER NOT NULL DEFAULT 3 CHECK (target_sets BETWEEN 1 AND 30),
    ADD COLUMN IF NOT EXISTS rep_min INTEGER NOT NULL DEFAULT 8 CHECK (rep_min BETWEEN 1 AND 1000),
    ADD COLUMN IF NOT EXISTS rep_max INTEGER NOT NULL DEFAULT 12 CHECK (rep_max BETWEEN 1 AND 1000),
    ADD COLUMN IF NOT EXISTS target_weight_kg NUMERIC(8,2) CHECK (target_weight_kg BETWEEN 0 AND 2000),
    ADD COLUMN IF NOT EXISTS rest_seconds INTEGER NOT NULL DEFAULT 90 CHECK (rest_seconds BETWEEN 0 AND 3600),
    ADD COLUMN IF NOT EXISTS superset_group INTEGER CHECK (superset_group BETWEEN 1 AND 30),
    ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 2000);
ALTER TABLE workout_exercises DROP CONSTRAINT IF EXISTS workout_exercises_rep_range_check;
ALTER TABLE workout_exercises ADD CONSTRAINT workout_exercises_rep_range_check CHECK (rep_max >= rep_min);

ALTER TABLE workout_sets
    ADD COLUMN IF NOT EXISTS set_type TEXT NOT NULL DEFAULT 'working' CHECK (set_type IN ('warmup','working','drop','failure')),
    ADD COLUMN IF NOT EXISTS rpe NUMERIC(3,1) CHECK (rpe BETWEEN 1 AND 10),
    ADD COLUMN IF NOT EXISTS rir INTEGER CHECK (rir BETWEEN 0 AND 10),
    ADD COLUMN IF NOT EXISTS duration_seconds INTEGER CHECK (duration_seconds BETWEEN 1 AND 86400),
    ADD COLUMN IF NOT EXISTS distance_km NUMERIC(9,3) CHECK (distance_km BETWEEN 0 AND 10000);

COMMIT;
