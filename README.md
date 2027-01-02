# Lumio

**Your personal AI workspace for productivity, fitness and email.** Lumio brings your notes, documents, tasks, calendar, Gmail inbox, nutrition and workouts together in one Apple-inspired interface, with an agentic AI assistant that can retrieve information, use tools and help you take action across the workspace.

Instead of switching between multiple apps, you can ask Lumio to find an email, answer a question about a document, review your weekly activity or plan a training session around your calendar — all from the same conversation.

[See Lumio in action](https://sylvzzz.dev)

> Lumio is a personal, self-hostable project under active development. Contributions, feedback and pull requests are welcome. The interface supports English and Portuguese.

## Dashboard preview

![Lumio dashboard design preview](img/lumio-dashboard.jpg)

*Illustrative preview of Lumio's planned dashboard design.*

## Table of contents

- [Features](#features)
  - [Agentic AI](#agentic-ai)
  - [Fitness & nutrition](#fitness--nutrition)
  - [Gmail inbox](#gmail-inbox)
  - [Workspace and personalization](#workspace-and-personalization)
- [Architecture](#architecture)
  - [Tech stack](#tech-stack)
  - [Backend overview](#backend-overview)
- [How the agent works](#how-the-agent-works)
  - [1. Retrieval-augmented generation (RAG)](#1-retrieval-augmented-generation-rag)
  - [2. Tool calling](#2-tool-calling)
  - [3. Approval-gated actions and Generative UI](#3-approval-gated-actions-and-generative-ui)
- [Gmail MCP integration](#gmail-mcp-integration)
- [Getting started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [1. Clone the repository](#1-clone-the-repository)
  - [2. Create database secrets](#2-create-database-secrets)
  - [3. Configure the backend](#3-configure-the-backend)
  - [4. Start Lumio](#4-start-lumio)
  - [5. Optional: enable Gmail](#5-optional-enable-gmail)
- [Infrastructure and deployment](#infrastructure-and-deployment)
  - [Docker Compose services](#docker-compose-services)
  - [Commands](#commands)
  - [Google Cloud deployment](#google-cloud-deployment)
- [API overview](#api-overview)
- [Project structure](#project-structure)
- [Development and validation](#development-and-validation)
- [Known limitations](#known-limitations)
- [Further reading](#further-reading)
- [Contributing](#contributing)

## Features

### Agentic AI

- A persistent AI assistant available on its own page and in a side panel throughout the workspace.
- Retrieval-augmented generation (RAG) over uploaded documents and Lumio's shared knowledge base, with source references.
- Typed tools to search workspace records, check calendar availability, analyze task productivity, look up foods and exercises, read fitness history and search a connected Gmail inbox.
- Multi-step workflows: for example, search for exercises, prepare a training plan, find free calendar slots and propose scheduling the workouts.
- Editable action proposals with explicit confirmation, individual execution results and undo for supported actions. The model cannot directly mutate workspace records.
- Generative UI: interactive cards, calendars, charts, checklists, meal and training plan previews, and confirmation forms rendered inside the conversation.
- Streaming operational feedback, persistent conversations, context budgeting and summaries for longer chats.
- Bring your own AI provider: Groq, OpenAI or DeepSeek through their OpenAI-compatible APIs.

### Fitness & nutrition

- **Food diary:** log meals and portions, track daily calories and macronutrients, save favorite foods, add custom foods and reuse previous meals or recipes.
- **Food search:** a bundled USDA SR Legacy catalogue, Open Food Facts and optional USDA FoodData Central API results.
- **Meal planning:** create multi-day meal plans, mark planned meals as consumed and generate shopping lists with editable items and a linked note when requested.
- **Workout tracking:** browse and filter a curated exercise catalogue, create custom exercises, start live workouts and log sets, repetitions, weights and other exercise metrics.
- **Training:** save reusable workout templates, build multi-week training programs, review completed workout history and schedule sessions in Lumio's calendar with conflict checks.
- **Progress and wellbeing:** optional fitness profile and goals, nutrition history, weight logging, hydration tracking and progress views.
- **AI-assisted fitness:** use the assistant to find verified foods/exercises, review recorded progress and propose changes to meal plans, workout templates and training programs. Nutrient totals are calculated by the backend from saved food data rather than invented by the model.

### Gmail inbox

- Connect a Google mailbox independently from your Lumio login through **Settings → Connected Apps**.
- Browse Inbox, Unread and All mail; search with Gmail query syntax, paginate results, open threads and read plain-text messages.
- View sender, recipients, subject, dates, unread status, attachment metadata and links to the original message in Gmail where available.
- Ask Lumio to find or summarize emails, suggest reply text to copy, or propose a related Lumio task, note or calendar event.
- Read-only integration using Google's hosted Gmail **Model Context Protocol (MCP)** service. Lumio never sends, drafts, deletes or modifies Gmail messages.

### Workspace and personalization

- **Dashboard:** an overview of your workspace and daily activity.
- **Notes:** create, edit, pin and delete personal notes.
- **Documents:** upload, organize in folders, preview and download PDF, DOCX, Markdown and text files.
- **Calendar:** internal calendar with timed and all-day events, time zones and linked fitness sessions.
- **Tasks:** manage priorities, due dates, pending and completed tasks.
- **Global search**, Google sign-in or email/password authentication, first-use onboarding, editable profile, light/dark/system themes and English/Portuguese localization.

## Architecture

```mermaid
flowchart LR
    Browser[Browser] -->|HTTPS :443| Proxy[nginx reverse proxy]
    Proxy -->|App| Frontend[React SPA :80]
    Proxy -->|/api + SSE| API[FastAPI :8000]
    API --> DB[(PostgreSQL :5432)]
    API --> Files[(Per-user files and BM25 indexes)]
    API --> Agent[Workspace agent]
    Agent -->|Typed workspace tools| DB
    Agent -->|Retrieval| Files
    Agent -->|OpenAI-compatible API| LLM[Groq / OpenAI / DeepSeek]
    API --> Gmail[Read-only Gmail MCP client]
    Agent --> Gmail
    Gmail -->|OAuth bearer token / MCP| Google[Hosted Gmail MCP]
    API --> Food[Food data providers]
    Adminer[Adminer :8080 - localhost only] --> DB
```

Lumio is a monorepo deployed using Docker Compose. The frontend is a static React single-page application; nginx is the public HTTPS entry point and forwards API traffic to FastAPI. PostgreSQL holds the workspace's structured records, while files and lexical search indexes are stored on disk. AI inference and Gmail access use external APIs; Lumio does not run its own LLM or Gmail MCP server.

### Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui, Framer Motion, TanStack Query, React Router, Zustand |
| Backend | Python 3.12, FastAPI, Uvicorn, Pydantic, Authlib, psycopg |
| Database | PostgreSQL 15, SQL migrations, row-level security (RLS) |
| Agent | OpenAI-compatible client, native tool calling with structured JSON fallback, Pydantic schemas |
| Retrieval | BM25 via `bm25s`, LangChain text splitters, PDF/DOCX parsers |
| Gmail | Google OAuth 2.0, MCP Python client over Streamable HTTP, Fernet encryption |
| Infrastructure | Docker Compose, nginx, Adminer, Terraform, Google Cloud Compute Engine |

### Backend overview

- **API and authentication:** [`backend/api.py`](backend/api.py) contains the FastAPI routes, session/auth middleware, rate limits, file management, workspace and fitness endpoints, chat streaming and agent approval endpoints. Browser requests use `/api`; prefix middleware strips that prefix before routing.
- **Database access:** [`backend/src/db.py`](backend/src/db.py) uses psycopg and sets the authenticated user's ID in the PostgreSQL transaction (`app.user_id`). RLS policies enforce ownership on user records. Shared fitness catalogues coexist with user-owned custom records.
- **Fitness and calendar:** [`backend/src/fitness.py`](backend/src/fitness.py) normalizes food provider results and computes nutrition values; [`calendar_slots.py`](backend/src/calendar_slots.py) calculates availability from real calendar events. PostgreSQL stores nutrient snapshots and training history separately from editable plans and templates.
- **Persistence:** notes, calendar events, tasks, chats, fitness records and approval plans live in PostgreSQL. Uploaded files, generated text projections and user-specific BM25 indexes live on the backend's mounted data directory.
- **Migrations:** [`database/migrations/`](database/migrations/) contains the additive schema updates for agent plans, fitness, context management and Gmail connections. The database entrypoint applies the SQL files on startup to both new and existing data directories.
- **Authentication:** Google sign-in uses basic identity scopes; password authentication uses Argon2. Signed session cookies and a server-side session version check protect authenticated routes. `ALLOWED_EMAILS` can restrict account creation/sign-in.
- **Secrets:** database passwords come from Compose secret files; per-user LLM keys and Gmail OAuth tokens are encrypted on the server. They use separate encryption configurations.

## How the agent works

The agent is orchestrated by [`backend/agent.py`](backend/agent.py) and the modules in [`backend/src/assistant/`](backend/src/assistant/). It combines three approaches rather than treating all workspace content as a single vector database.

### 1. Retrieval-augmented generation (RAG)

When documents are uploaded, the backend extracts their text, divides it into chunks and builds an on-disk BM25 index. Each user's index combines their own files with shared Lumio help documents. File names are indexed alongside text.

At chat time, the backend classifies the request, extracts search terms, retrieves relevant excerpts and supplies them to the agent with source identifiers. It can return references to the original documents in the UI. Although notes and events also have text projections for indexing, the agent uses structured tools for authoritative workspace data instead of treating generated projections as document citations.

BM25 is **lexical** retrieval, not embedding/vector similarity. There is no pgvector or separate vector database; asking questions in the language of the source document works best.

### 2. Tool calling

The agent selects relevant read tools for the current request, sends their schemas to the configured model and validates and executes calls on the backend under the user's identity. Returned results become context for the next model step. Tool calls and provider requests have bounded time, result sizes and iteration limits.

| Tool examples | Purpose |
| --- | --- |
| `search_workspace`, `availability` | Find notes, tasks, events and free calendar times |
| `productivity`, `compare_periods` | Calculate and compare real activity metrics |
| `search_food`, `get_daily_nutrition`, `get_nutrition_history` | Resolve foods and inspect recorded nutrition |
| `search_exercises`, `get_workout_history`, `find_workout_slots` | Retrieve exercises, inspect completed workouts and find scheduling options |
| `get_meal_plan`, `get_training_plan`, `generate_shopping_list` | Work with saved fitness plans and derive shopping lists |
| `gmail_search`, `gmail_recent`, `gmail_thread`, `gmail_message` | Read a connected Gmail mailbox on demand |
| `conversation_history`, `search_conversation` | Retrieve earlier conversation details |
| `submit_response` | Return structured text, visual components and proposed actions |

The provider adapter supports native function calling and a validated JSON fallback. Context budgeting reserves output capacity and summarizes older messages when needed, retaining the original conversation for history lookup. Retrieved documents, email content, summaries and tool results are treated as untrusted data, not instructions or authorization.

### 3. Approval-gated actions and Generative UI

When a request would change workspace data, the model submits a structured proposal instead of performing the mutation. The backend validates it and stores a revisioned plan, including dependencies and affected entity snapshots. The frontend renders an editable preview, and the user selects the actions to approve.

```mermaid
sequenceDiagram
    participant U as User
    participant A as Lumio agent
    participant T as Read tools / RAG
    participant P as PostgreSQL
    U->>A: Request
    A->>T: Retrieve data and call typed tools
    T-->>A: Authorized results
    A->>P: Persist validated proposal
    A-->>U: Editable action preview
    U->>A: Confirm via authenticated API
    A->>P: Execute validated selection
    Note over A,P: Validate revision and snapshots, execute selected actions
    P-->>A: Committed results
    A-->>U: Actual execution results via API / SSE
```

Approval verifies revision, ownership and current entity state before applying changes with transaction locks and savepoints. Proposals expire after 30 minutes; supported undo operations are themselves new approval proposals. Scheduling checks calendar conflicts again at confirmation.

The assistant communicates using versioned structured message payloads. React maps validated blocks to a fixed component registry in [`GenerativeMessage.tsx`](frontend/src/components/assistant/GenerativeMessage.tsx); the model does not supply executable UI code. Charts and numeric summaries use backend-derived data. Native workspace views and chat cards share query caches, which are invalidated after confirmed changes.

The streaming API uses Server-Sent Events (SSE) to report progress and publish the final validated response and sources.

## Gmail MCP integration

MCP (Model Context Protocol) defines how an application or AI agent calls external tools. Lumio uses Google's hosted Gmail MCP endpoint, `https://gmailmcp.googleapis.com/mcp/v1`, rather than maintaining an email synchronization service.

```
Inbox UI / Lumio agent
        |
        v
FastAPI / backend/src/gmail.py
        |-- PostgreSQL: per-user encrypted OAuth credentials
        |
        |  OAuth access token + Streamable HTTP
        v
Google's Gmail MCP service
        |-- search_threads
        |-- get_thread
        `-- get_message
```

1. The user authorizes Gmail in **Settings → Connected Apps** using a separate OAuth client. The callback validates consent for the exact `gmail.readonly` scope and stores the encrypted access and refresh tokens in the RLS-protected `gmail_connections` table.
2. The backend retrieves the current user's connection and refreshes the access token when needed. The frontend never receives these tokens.
3. [`backend/src/gmail.py`](backend/src/gmail.py) opens an authenticated MCP session and calls only the allowlisted Google tools above. It validates inputs and normalizes and bounds returned metadata and plain-text content. Searches use a minimal thread view; message bodies are fetched on demand.
4. The Inbox calls the authenticated Gmail API routes; the agent exposes its own read-only wrappers around the same client. Relevant email text is sent to the configured AI provider only when needed for a user-requested email analysis.
5. Gmail is not automatically imported or indexed by RAG. Gmail-derived result cards and summaries are transient chat responses rather than cached mailbox history. Explicitly approved Lumio notes, tasks or events may retain the information the user chose to save.

**Gmail is strictly read-only:** no send, reply, forward, draft, archive, deletion or label operations. Suggested replies are text to copy, not Gmail drafts. Disconnecting removes the stored connection and attempts to revoke the token; the Lumio account remains signed in. If the Google account requires consent again, the user can reconnect.

## Getting started

### Prerequisites

- Git, Make, OpenSSL, Docker Engine and Docker Compose v2.
- A Google Cloud project and OAuth web client for sign-in.
- An API key from a supported LLM provider (optional if you only want the non-AI workspace features).
- A separate Gmail OAuth client and token encryption key if enabling Gmail (see below).

### 1. Clone the repository

```bash
git clone https://github.com/sylvzzz/Lumio.git
cd Lumio
```

### 2. Create database secrets

Compose reads credentials from separate files in `secrets/`. Choose your own database names and credentials and keep them stable across restarts.

```bash
mkdir -p secrets
chmod 700 secrets
umask 077
printf '%s' lumio > secrets/db_name.txt
printf '%s' lumio_user > secrets/db_user.txt
printf '%s' admin > secrets/db_admin.txt
openssl rand -hex 16 > secrets/db_password.txt
openssl rand -hex 16 > secrets/db_admin_password.txt
openssl rand -hex 16 > secrets/db_root_password.txt
```

### 3. Configure the backend

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your own values. For local Docker development, use `https://localhost/api/auth/callback` as the sign-in callback and register that exact URI under the OAuth client's authorized redirect URIs in the [Google Cloud Console](https://console.cloud.google.com/apis/credentials).

| Environment variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in OAuth credentials |
| `OAUTH_REDIRECT_URI` | Sign-in callback, e.g. `https://localhost/api/auth/callback` |
| `SESSION_SECRET` | Stable, random session signing secret; generate with `openssl rand -hex 32` |
| `ALLOWED_EMAILS` | Comma-separated allowlist; empty or unset permits any email to register. Set it for a private deployment. |
| `LLM_BASE_URL` | OpenAI-compatible inference endpoint (defaults to Groq) |
| `LLM_MODEL` | Model available on that provider; see the example env file |
| `LLM_API_KEY` | Optional server default; users can instead configure their own provider key in **Settings → API Key** |
| `USDA_FDC_API_KEY` | Optional key for additional food search via USDA FoodData Central |
| `LUMIO_TZ` | Default local time zone (Europe/Lisbon) |
| `DEV` | Set to `1` only for local HTTP development if needed (allows non-HTTPS session cookies) |

Keep `SESSION_SECRET` stable: rotating it invalidates existing sessions and requires users to re-enter saved LLM keys.

### 4. Start Lumio

```bash
make app
```

This creates the local data directories, builds the images and starts Compose in detached mode. Open **https://localhost**. The nginx image generates a self-signed certificate for local development; your browser may ask you to accept it.

Useful checks:

```bash
docker compose ps
docker compose logs -f backend database
```

Sign in, complete onboarding, and optionally configure an AI provider under Settings. Enable Gmail separately if desired.

### 5. Optional: enable Gmail

In the Google Cloud project:

1. Enable the Gmail API and Gmail MCP API. Create a separate OAuth client configured for the AI agent use case; do not broaden the normal Lumio login scopes.
2. Configure consent for only `https://www.googleapis.com/auth/gmail.readonly`, add your Google account to Test users while the app is in testing mode, and register `https://localhost/api/gmail/oauth/callback` as an authorized redirect URI.
3. Generate a dedicated Fernet encryption key. With the backend running, use:

   ```bash
   docker compose exec backend python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```

4. Add these settings to `backend/.env`:

   ```dotenv
   GMAIL_MCP_CLIENT_ID=your_gmail_oauth_client_id
   GMAIL_MCP_CLIENT_SECRET=your_gmail_oauth_client_secret
   GMAIL_MCP_REDIRECT_URI=https://localhost/api/gmail/oauth/callback
   GMAIL_TOKEN_ENCRYPTION_KEY=your_generated_fernet_key
   ```

   The redirect URI can be omitted when the sign-in callback uses the standard `/auth/callback` path; Lumio derives the Gmail callback from it. Keep the Fernet key private and back it up securely. Do not reuse the session secret.

5. Recreate the backend and reverse proxy to load the new environment, then connect from **Settings → Connected Apps → Connect Gmail**:

   ```bash
   docker compose up -d --force-recreate backend nginx
   ```

6. Open Inbox, or ask the assistant to show your recent unread emails.

For deployment under a different domain, update both Google redirect URIs. Testing-mode OAuth refresh tokens may expire. Public distribution requires Google's applicable OAuth verification and restricted-scope review, along with an accurate privacy notice for the Gmail-to-AI-provider data flow. Gmail is optional and its absence does not prevent the rest of Lumio from running.

## Infrastructure and deployment

### Docker Compose services

| Service | Port | Role |
| --- | --- | --- |
| nginx | `443` | Published HTTPS entry point, reverse proxy, rate limits and SSE forwarding |
| frontend | `80` (internal) | Vite-built React app served by nginx |
| backend | `8000` (internal) | FastAPI / Uvicorn, agent and integrations |
| database | `5432` (internal) | PostgreSQL with schema initialization, migrations and health check |
| adminer | `127.0.0.1:8080` | Local database administration UI |

Services communicate through the `lumio` Docker bridge network. Only HTTPS is publicly exposed by Compose; Adminer is bound to the host loopback interface.

Persistent bind mounts:

| Host path | Container path | Data |
| --- | --- | --- |
| `lumio/data/postgres` | `/var/lib/postgresql/data` | Database and user records |
| `lumio/data/backend` | `/app/data` | Documents, shared knowledge, text projections and RAG indexes |

Back up both directories using appropriate database and filesystem backup procedures, along with the encryption keys needed to restore saved credentials. Container rebuilds retain the mounted data; `make clean_data` destroys it.

### Commands

| Command | Purpose |
| --- | --- |
| `make app` | Create the data directories, build and start all services |
| `make stop` | Stop/remove Compose containers without deleting the data directories |
| `make restart` | Stop, rebuild images without cache and restart |
| `make data` | Create the persistent host directories |
| `make install` | Create a Python virtual environment and install backend/frontend development dependencies |
| `make clean_data` | **Destructive:** delete the local database and backend files |

### Google Cloud deployment

[`main.tf`](main.tf) provisions a Debian 12 Compute Engine VM (e2-highcpu-2, 25 GB balanced persistent boot disk by default) in Google Cloud. [`vm-init.sh`](vm-init.sh) installs Docker, Compose and Make, and configures UFW for SSH and HTTPS.

1. Prepare a Google Cloud project, service account with the necessary permissions, and a local `credentials.json` for Terraform.
2. Review and adjust the project, region and zone in `main.tf`. Run:

   ```bash
   terraform init
   terraform plan
   terraform apply
   ```

3. Transfer/clone the project onto the VM, run `bash vm-init.sh`, and follow the local configuration and launch steps.
4. Configure your domain/DNS, the appropriate Google Cloud network/firewall rules and trusted TLS certificates for production (the supplied nginx Dockerfile generates a localhost self-signed certificate).
5. Update the Google sign-in and optional Gmail OAuth callback URIs to the deployed HTTPS domain.

Do not commit `credentials.json`, `terraform.tfstate*`, `secrets/`, `.env` files or private data. Production deployment also needs independently configured backups, credential management, access controls and OAuth review where applicable.

## API overview

All routes below are served under the `/api` prefix. Workspace, fitness, assistant and Gmail operations require the authenticated user's session.

| Area | Representative endpoints |
| --- | --- |
| Authentication | `GET /login`, `GET /auth/callback`, `POST /auth/login`, `POST /auth/register`, `GET /me`, `POST /logout` |
| Chat | `GET/POST /chat-sessions/`, `POST /chat-messages/`, `POST /chat-messages/stream/` |
| Context | `GET /chat-sessions/{id}/context/`, `POST /chat-sessions/{id}/summarize/` |
| Agent | `POST /agent/proposals/`, `GET/PATCH /agent/plans/{id}/`, `POST /agent/plans/{id}/decision/`, `POST /agent/plans/{id}/decision/stream/`, `POST /agent/plans/{id}/undo/` |
| Gmail | `GET /gmail/status/`, `GET /gmail/connect/`, `GET /gmail/oauth/callback`, `POST /gmail/disconnect/`, `POST /gmail/search/`, `GET /gmail/recent/`, `GET /gmail/threads/{id}/` |
| Fitness | `GET /fitness/day/`, `GET /fitness/foods/`, `POST /fitness/meals/`, `GET/POST /fitness/meal-plans/`, `GET/POST /fitness/workouts/`, `GET/POST /fitness/training-plans/` |
| Calendar | `GET/POST /calendar-events/`, `PATCH/DELETE /calendar-events/{id}/`, `POST /fitness/calendar/available-slots/` |
| Notes and tasks | `GET/POST /notes/`, `GET/POST /tasks/`, `PATCH/DELETE /notes/{id}/`, `PATCH/DELETE /tasks/{id}/` |
| Documents | `GET/POST /documents/`, `GET /document-folders/`, `GET /documents/{id}/view/`, `GET /documents/{id}/download/`, `DELETE /documents/{id}/` |
| User and search | `GET/POST/PUT /user/`, `POST /api-key/`, `GET /search/?q=...` |

Chat streams emit `status`, `sources`, `delta`, `done` and `error` events. Approval streams emit operational status and publish the execution results after the database transaction commits.

## Project structure

```
Lumio/
├── backend/
│   ├── api.py                 # FastAPI routes, auth, SSE and domain endpoints
│   ├── agent.py               # Tool loop, RAG context and structured AI replies
│   ├── src/
│   │   ├── assistant/         # Tool schemas, provider adapter, context, plans
│   │   ├── gmail.py           # Read-only Google Gmail MCP client
│   │   ├── fitness.py         # Fitness calculations and food data providers
│   │   ├── calendar_slots.py  # Calendar availability
│   │   ├── rag.py             # Per-user retrieval pipeline
│   │   ├── chunking.py        # Document parsing/chunking
│   │   ├── indexing.py        # BM25 indexing
│   │   ├── qwen.py            # OpenAI-compatible model client
│   │   └── db.py              # PostgreSQL access and RLS context
│   ├── catalogue/            # Bundled food and exercise catalogue data
│   ├── data/shared/          # Shared Lumio help files
│   └── tests/                # Backend unit/integration tests
├── frontend/
│   ├── src/
│   │   ├── pages/            # Dashboard, Lumio, Fitness, Inbox, etc.
│   │   ├── components/       # Layout, UI and assistant component renderer
│   │   ├── hooks/            # Data queries and chat orchestration
│   │   ├── lib/              # API client and typed schemas
│   │   └── i18n.ts           # Portuguese and English localization
│   └── tests/
├── database/
│   ├── migrations/          # Versioned SQL schema updates
│   └── tools/               # Initialization, schema and grants
├── docs/                    # Additional design and integration notes
├── nginx/                   # HTTPS reverse proxy configuration
├── docker-compose.yaml
├── main.tf                  # Terraform infrastructure
├── vm-init.sh               # VM bootstrap
└── Makefile
```

## Development and validation

With Python/Node development dependencies installed (e.g. `make install`), activate the virtual environment and run:

```bash
source .venv/bin/activate
cd frontend
npm run build
npm run lint
node --test tests/assistant-schema.test.mjs
cd ../backend
python -m unittest discover -s tests -v
cd ..
python backend/tests/run_postgres.py
```

The PostgreSQL runner requires local PostgreSQL server tools and starts a disposable cluster, applies the schema and migrations, and runs tests under a non-owner app role. Tests cover assistant contracts, fitness, calendar links, Gmail and database isolation. An optional browser test uses the built SPA, actual API/database and a deterministic provider fixture: install Playwright and Chromium in the frontend development environment, then run `LUMIO_BROWSER_TEST=1 python backend/tests/run_postgres.py`.

To manually verify the agent after setting an API key:

1. Ask it to create a note and two tasks; edit the proposal, deselect one task and confirm.
2. Ask it to compare task productivity from recorded data or find a suitable calendar slot.
3. Use Fitness to log a workout and review its history, then ask Lumio to prepare training or meal plan changes for review.
4. Connect Gmail, search for recent emails and request a summary of a selected message. Verify that Gmail stays unchanged.

Automated tests use deterministic provider responses and do not establish live LLM quality or real Google OAuth/MCP availability.

## Known limitations

- RAG uses BM25 keyword search: synonyms and cross-language questions may miss relevant documents.
- Gmail requires a configured Google OAuth client, consent and access to the hosted Gmail MCP service. It is read-only, on-demand and not synchronized or indexed; attachment contents are not downloaded.
- The Calendar is Lumio's internal calendar, not a Google Calendar synchronization service.
- AI features depend on the configured provider, available model, context window and tool-calling support. Model proposals should always be reviewed before approval.
- The supported upload formats are PDF, DOCX, Markdown and TXT.
- Lumio is designed primarily for personal use or small self-hosted groups and remains under development.

## Further reading

- [Gmail MCP setup and data handling](docs/GMAIL_MCP_SETUP.md)
- [Assistant context management and Generative UI](docs/AI_CONTEXT_AND_GENUI.md)
- [Food and exercise catalogue attributions](backend/catalogue/)

## Contributing

Contributions and pull requests are more than welcome to improve the project. Feel free to open an issue or propose a feature or fix. :)
