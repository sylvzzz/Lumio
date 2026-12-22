BEGIN;

CREATE TABLE IF NOT EXISTS training_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
    objective TEXT NOT NULL DEFAULT '' CHECK (length(objective) <= 200),
    starts_on DATE NOT NULL,
    duration_weeks SMALLINT NOT NULL CHECK (duration_weeks BETWEEN 1 AND 52),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(id,user_id)
);
CREATE INDEX IF NOT EXISTS idx_training_plans_user_updated ON training_plans(user_id,updated_at DESC);
ALTER TABLE training_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS training_plans_isolation ON training_plans;
CREATE POLICY training_plans_isolation ON training_plans FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

CREATE TABLE IF NOT EXISTS training_plan_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL,
    week_number SMALLINT NOT NULL CHECK (week_number BETWEEN 1 AND 52),
    weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
    estimated_minutes SMALLINT NOT NULL CHECK (estimated_minutes BETWEEN 10 AND 240),
    position SMALLINT NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 6),
    FOREIGN KEY(plan_id,user_id) REFERENCES training_plans(id,user_id) ON DELETE CASCADE,
    UNIQUE(plan_id,week_number,weekday),
    UNIQUE(id,user_id)
);
CREATE INDEX IF NOT EXISTS idx_training_plan_sessions_owner ON training_plan_sessions(user_id,plan_id,week_number,weekday);
ALTER TABLE training_plan_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS training_plan_sessions_isolation ON training_plan_sessions;
CREATE POLICY training_plan_sessions_isolation ON training_plan_sessions FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

CREATE TABLE IF NOT EXISTS training_plan_exercises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID NOT NULL,
    exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
    target_sets SMALLINT NOT NULL CHECK (target_sets BETWEEN 1 AND 10),
    rep_min SMALLINT NOT NULL CHECK (rep_min BETWEEN 1 AND 100),
    rep_max SMALLINT NOT NULL CHECK (rep_max BETWEEN rep_min AND 100),
    target_weight_kg NUMERIC(7,2) CHECK (target_weight_kg IS NULL OR target_weight_kg >= 0),
    rest_seconds SMALLINT NOT NULL CHECK (rest_seconds BETWEEN 0 AND 600),
    position SMALLINT NOT NULL CHECK (position BETWEEN 0 AND 29),
    FOREIGN KEY(session_id,user_id) REFERENCES training_plan_sessions(id,user_id) ON DELETE CASCADE,
    UNIQUE(session_id,position)
);
CREATE INDEX IF NOT EXISTS idx_training_plan_exercises_owner_session ON training_plan_exercises(user_id,session_id,position);
ALTER TABLE training_plan_exercises ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS training_plan_exercises_isolation ON training_plan_exercises;
CREATE POLICY training_plan_exercises_isolation ON training_plan_exercises FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

COMMIT;
