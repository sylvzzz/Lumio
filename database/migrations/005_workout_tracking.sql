BEGIN;


CREATE TABLE IF NOT EXISTS exercises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
    muscle_group TEXT NOT NULL CHECK (length(muscle_group) BETWEEN 1 AND 80),
    equipment TEXT NOT NULL DEFAULT 'Bodyweight' CHECK (length(equipment) <= 80),
    instructions TEXT NOT NULL DEFAULT '' CHECK (length(instructions) <= 1200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_exercises_global_name ON exercises(lower(name)) WHERE user_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_exercises_owner_name ON exercises(user_id, lower(name));
ALTER TABLE exercises ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS exercises_visible ON exercises;
CREATE POLICY exercises_visible ON exercises FOR SELECT USING (
    user_id IS NULL OR user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID
);
DROP POLICY IF EXISTS exercises_owned ON exercises;
CREATE POLICY exercises_owned ON exercises FOR INSERT WITH CHECK (
    user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID
);
DROP POLICY IF EXISTS exercises_update_owned ON exercises;
CREATE POLICY exercises_update_owned ON exercises FOR UPDATE USING (
    user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID
) WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);
DROP POLICY IF EXISTS exercises_delete_owned ON exercises;
CREATE POLICY exercises_delete_owned ON exercises FOR DELETE USING (
    user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID
);

INSERT INTO exercises (name,muscle_group,equipment,instructions) VALUES
('Barbell bench press','Chest','Barbell','Lie with feet planted. Lower the bar under control to mid chest, then press while keeping wrists stacked.'),
('Dumbbell bench press','Chest','Dumbbells','Keep shoulders stable and lower both dumbbells beside the chest before pressing smoothly.'),
('Push-up','Chest','Bodyweight','Keep a straight line from head to heels. Lower the chest with elbows at a comfortable angle and press back up.'),
('Lat pulldown','Back','Cable machine','Brace the torso and pull the bar toward the upper chest without swinging.'),
('Seated cable row','Back','Cable machine','Sit tall and pull the handle toward the lower ribs while keeping shoulders relaxed.'),
('Goblet squat','Legs','Dumbbell','Hold the weight at the chest. Sit between the hips with heels grounded, then stand tall.'),
('Romanian deadlift','Legs','Barbell','Hinge at the hips with a soft knee bend. Keep the weight close and stop when hamstring tension limits range.'),
('Dumbbell shoulder press','Shoulders','Dumbbells','Brace the torso and press from shoulder height without arching the lower back.'),
('Dumbbell curl','Arms','Dumbbells','Keep elbows near the torso and curl without using momentum.'),
('Cable triceps pressdown','Arms','Cable machine','Keep elbows by the sides and extend the arms under control.'),
('Plank','Core','Bodyweight','Brace the trunk and maintain a straight line from shoulders through hips.')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS workout_exercises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
    exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (session_id, position)
);
CREATE INDEX IF NOT EXISTS idx_workout_exercises_owner_session ON workout_exercises(user_id,session_id,position);
ALTER TABLE workout_exercises ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workout_exercises_isolation ON workout_exercises;
CREATE POLICY workout_exercises_isolation ON workout_exercises FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

CREATE TABLE IF NOT EXISTS workout_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    workout_exercise_id UUID NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
    set_number INTEGER NOT NULL CHECK (set_number BETWEEN 1 AND 100),
    reps INTEGER NOT NULL CHECK (reps BETWEEN 1 AND 1000),
    weight_kg NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (weight_kg BETWEEN 0 AND 2000),
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (workout_exercise_id,set_number)
);
CREATE INDEX IF NOT EXISTS idx_workout_sets_owner_exercise ON workout_sets(user_id,workout_exercise_id,set_number);
ALTER TABLE workout_sets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workout_sets_isolation ON workout_sets;
CREATE POLICY workout_sets_isolation ON workout_sets FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

COMMIT;
