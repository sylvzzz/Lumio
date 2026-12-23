-- Persisted, user-scoped continuity metadata. Original chat messages remain intact.
BEGIN;
ALTER TABLE chats ADD COLUMN IF NOT EXISTS context_summary JSONB;
COMMIT;
