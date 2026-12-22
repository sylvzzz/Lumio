BEGIN;

CREATE TABLE IF NOT EXISTS workout_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_workout_templates_user_updated ON workout_templates(user_id, updated_at DESC);
ALTER TABLE workout_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workout_templates_isolation ON workout_templates;
CREATE POLICY workout_templates_isolation ON workout_templates FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

CREATE TABLE IF NOT EXISTS workout_template_exercises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    template_id UUID NOT NULL REFERENCES workout_templates(id) ON DELETE CASCADE,
    exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 29),
    UNIQUE (template_id, position)
);
CREATE INDEX IF NOT EXISTS idx_workout_template_exercises_owner_template ON workout_template_exercises(user_id, template_id, position);
ALTER TABLE workout_template_exercises ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workout_template_exercises_isolation ON workout_template_exercises;
CREATE POLICY workout_template_exercises_isolation ON workout_template_exercises FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

COMMIT;
