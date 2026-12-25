# Gmail read-only connection setup

Lumio uses Google's hosted Gmail MCP endpoint (`https://gmailmcp.googleapis.com/mcp/v1`) and requests only `https://www.googleapis.com/auth/gmail.readonly`. Gmail access is optional and uses a separate OAuth client from Lumio sign-in. The normal “Continue with Google” client and its requested scopes stay unchanged.

## Google Cloud configuration

1. In the Google Cloud project already used by Lumio, enable **Gmail API** (`gmail.googleapis.com`) and **Gmail MCP API** (`gmailmcp.googleapis.com`). Use the Google Cloud Standard Tier; do not enable billing for this setup.
2. Create a separate OAuth client for Gmail. Keep the existing login client unchanged. Google requires an OAuth client used by an AI-powered agent to be configured for that use; if the console does not allow enabling that property on the existing login client, the separate client is required.
3. Configure the OAuth consent screen with the app name, support contact, and only the Gmail read-only scope above. Add the development Google account under **Test users** while the app remains in testing mode.
4. Add this exact authorized redirect URI:

   `https://localhost/api/gmail/oauth/callback`

   The reverse proxy forwards `/api/` to FastAPI, whose prefix middleware removes `/api` before routing.
5. Keep the client in testing mode for personal development. Google's restricted-scope verification and any required security assessment must be completed before public production distribution. Testing-mode refresh tokens can expire; reconnect from Lumio Settings when that happens.
6. To revoke access, use **Settings → Connected Apps → Disconnect** in Lumio, or remove Lumio from the Google Account third-party connections page. Disconnecting Gmail does not log the user out of Lumio.

## Backend configuration

Set these variables in the backend's existing environment source (Compose already supplies `backend/.env`; do not place secrets in frontend variables):

| Variable | Value |
| --- | --- |
| `GMAIL_MCP_CLIENT_ID` | Client ID for the separate Gmail OAuth client |
| `GMAIL_MCP_CLIENT_SECRET` | Client secret for that client |
| `GMAIL_MCP_REDIRECT_URI` | Optional; defaults to `https://localhost/api/gmail/oauth/callback` when the existing OAuth URL uses `/auth/callback` |
| `GMAIL_TOKEN_ENCRYPTION_KEY` | A new Fernet key dedicated to Gmail connector tokens |

Generate a Fernet key using the installed Python cryptography library (`Fernet.generate_key()`) and put it in the server's secret manager/environment. Never reuse the Lumio session signing secret. Back up the key securely: losing it makes stored Gmail tokens unreadable and users must reconnect. Do not commit any values or copy them into the frontend.

The app's additive migration creates a user-owned token row protected by PostgreSQL RLS. The backend encrypts both access and refresh tokens before storage. The UI never receives either token. If Gmail MCP is unavailable or refuses read-only consent, Lumio reports the connection as unavailable; it does not request broader Gmail access or expose Gmail write tools.

## Data handling

Lumio uses metadata-first Gmail search. Message text is fetched only for a user-requested summary or conversation. Relevant content for that explicit request is sent to the configured Lumio AI provider; Lumio does not automatically index Gmail, import mailbox contents, or retain Gmail-derived results, summaries, or message references in chat history. They are displayed for the current response only. Email content is treated as untrusted input. Lumio never sends, replies, forwards, drafts, deletes, archives, labels, or changes Gmail settings. If a user explicitly approves creating a Lumio note, task, or internal calendar event from an email, that approved Lumio item may contain the information the user chose to save.

Before enabling Gmail for users, publish an accurate privacy notice and complete Google's applicable OAuth verification and restricted-scope review. The connection screen discloses that user-requested email analysis sends relevant content to Lumio's configured AI provider. Groq states that inference data is not used to train models and is not retained by default, though reliability or abuse monitoring may retain it for up to 30 days unless the account has Zero Data Retention enabled. Do not claim Zero Data Retention unless verified for the deployed account.
