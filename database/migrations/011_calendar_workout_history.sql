BEGIN;

ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS workout_session_id UUID;
DO $$ BEGIN
    ALTER TABLE calendar_events ADD CONSTRAINT calendar_workout_session_fk
        FOREIGN KEY(workout_session_id) REFERENCES workout_sessions(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS idx_calendar_workout_session_once
    ON calendar_events(workout_session_id) WHERE workout_session_id IS NOT NULL;

CREATE OR REPLACE FUNCTION validate_calendar_workout_link() RETURNS TRIGGER AS $$
DECLARE session_owner UUID;
BEGIN
    IF NEW.workout_session_id IS NULL THEN RETURN NEW; END IF;
    SELECT user_id INTO session_owner FROM workout_sessions WHERE id=NEW.workout_session_id;
    IF session_owner IS NULL OR session_owner <> NEW.user_id THEN
        RAISE EXCEPTION 'Calendar event and workout session must belong to the same user';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS calendar_workout_link_owner ON calendar_events;
CREATE TRIGGER calendar_workout_link_owner BEFORE INSERT OR UPDATE OF workout_session_id,user_id ON calendar_events
FOR EACH ROW EXECUTE FUNCTION validate_calendar_workout_link();

COMMIT;
