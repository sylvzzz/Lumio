BEGIN;

CREATE TABLE IF NOT EXISTS fitness_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    height_cm NUMERIC(5,1) CHECK (height_cm BETWEEN 50 AND 260),
    weight_kg NUMERIC(5,1) CHECK (weight_kg BETWEEN 20 AND 500),
    objectives TEXT[] NOT NULL DEFAULT '{}',
    activity_level TEXT CHECK (activity_level IN ('sedentary','light','moderate','active','very_active')),
    dietary_restrictions TEXT[] NOT NULL DEFAULT '{}',
    allergies TEXT[] NOT NULL DEFAULT '{}',
    dietary_preferences TEXT[] NOT NULL DEFAULT '{}',
    training_experience TEXT CHECK (training_experience IN ('beginner','intermediate','advanced')),
    available_equipment TEXT[] NOT NULL DEFAULT '{}',
    preferred_training_days SMALLINT[] NOT NULL DEFAULT '{}',
    preferred_workout_minutes SMALLINT CHECK (preferred_workout_minutes BETWEEN 10 AND 240),
    measurement_system TEXT NOT NULL DEFAULT 'metric' CHECK (measurement_system IN ('metric','imperial')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (cardinality(preferred_training_days) <= 7)
);
ALTER TABLE fitness_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS fitness_profiles_isolation ON fitness_profiles;
CREATE POLICY fitness_profiles_isolation ON fitness_profiles FOR ALL
 USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
 WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

COMMIT;
