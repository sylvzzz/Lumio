BEGIN;

ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS training_session_id UUID;
DO $$ BEGIN
    ALTER TABLE calendar_events ADD CONSTRAINT calendar_training_session_fk
        FOREIGN KEY(training_session_id) REFERENCES training_plan_sessions(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS idx_calendar_training_session_once
    ON calendar_events(training_session_id) WHERE training_session_id IS NOT NULL;

CREATE OR REPLACE FUNCTION validate_calendar_training_link() RETURNS TRIGGER AS $$
DECLARE session_owner UUID;
BEGIN
    IF NEW.training_session_id IS NULL THEN RETURN NEW; END IF;
    SELECT user_id INTO session_owner FROM training_plan_sessions WHERE id=NEW.training_session_id;
    IF session_owner IS NULL OR session_owner <> NEW.user_id THEN
        RAISE EXCEPTION 'Calendar event and training session must belong to the same user';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS calendar_training_link_owner ON calendar_events;
CREATE TRIGGER calendar_training_link_owner BEFORE INSERT OR UPDATE OF training_session_id,user_id ON calendar_events
FOR EACH ROW EXECUTE FUNCTION validate_calendar_training_link();

COMMIT;
