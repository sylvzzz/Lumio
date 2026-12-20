-- Additive migration. Run as the database owner before deploying the agent.
BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS llm_provider TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS llm_key_encrypted TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS structured JSONB;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high'));
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE OR REPLACE FUNCTION task_completion_timestamp() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.done AND (TG_OP = 'INSERT' OR OLD.done IS DISTINCT FROM NEW.done) THEN
        NEW.completed_at = COALESCE(NEW.completed_at, NOW());
    ELSIF NOT NEW.done THEN
        NEW.completed_at = NULL;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS tasks_completion_timestamp ON tasks;
CREATE TRIGGER tasks_completion_timestamp BEFORE INSERT OR UPDATE ON tasks
FOR EACH ROW EXECUTE FUNCTION task_completion_timestamp();
DROP TRIGGER IF EXISTS calendar_updated_at ON calendar_events;
CREATE TRIGGER calendar_updated_at BEFORE UPDATE ON calendar_events
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE IF NOT EXISTS agent_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    chat_id UUID NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'cancelled', 'expired', 'completed', 'partial', 'failed')),
    actions JSONB NOT NULL,
    results JSONB NOT NULL DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes'),
    resolved_at TIMESTAMPTZ
);
ALTER TABLE agent_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS agent_plans_isolation ON agent_plans;
CREATE POLICY agent_plans_isolation ON agent_plans FOR ALL
USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);
CREATE INDEX IF NOT EXISTS agent_plans_chat_idx ON agent_plans(chat_id);
COMMIT;
