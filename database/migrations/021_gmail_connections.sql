BEGIN;

CREATE TABLE IF NOT EXISTS gmail_connections (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    account_email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'reauth_required')),
    encrypted_token TEXT NOT NULL,
    connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE gmail_connections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gmail_connections_isolation ON gmail_connections;
CREATE POLICY gmail_connections_isolation ON gmail_connections FOR ALL
    USING (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID)
    WITH CHECK (user_id = NULLIF(current_setting('app.user_id', TRUE), '')::UUID);

COMMIT;
