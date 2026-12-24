BEGIN;

ALTER TABLE fitness_profiles
    DROP CONSTRAINT IF EXISTS fitness_profiles_onboarding_step_check;
ALTER TABLE fitness_profiles
    ADD CONSTRAINT fitness_profiles_onboarding_step_check
    CHECK (onboarding_step BETWEEN 0 AND 30);

COMMIT;
