# Data Model

## Users

| Field | Type | Notes |
|---|---|---|
| id | UUID | Primary key |
| email | string | Unique |
| name | string | |
| google_id | string | Nullable |
| outlook_id | string | Nullable |
| avatar_url | string | |
| created_at | datetime | |
| updated_at | datetime | |

## Email Accounts

| Field | Type | Notes |
|---|---|---|
| id | UUID | |
| user_id | FK → users | |
| provider | enum | "gmail" \| "outlook" |
| email | string | |
| access_token | encrypted | OAuth token |
| refresh_token | encrypted | |
| expires_at | datetime | |
| is_active | boolean | |

## Emails

| Field | Type | Notes |
|---|---|---|
| id | UUID | |
| account_id | FK → email_accounts | |
| provider_id | string | Gmail/Outlook message ID |
| thread_id | string | |
| subject | string | |
| from_email | string | |
| from_name | string | |
| to | JSON | List of recipients |
| cc | JSON | |
| bcc | JSON | |
| body_text | text | Plain text body |
| body_html | text | HTML body |
| received_at | datetime | |
| is_read | boolean | |
| is_starred | boolean | |
| embedding | vector(1536) | pgvector for RAG |
| created_at | datetime | |

## Notes

| Field | Type | Notes |
|---|---|---|
| id | UUID | |
| user_id | FK → users | |
| content | text | Simple text |
| is_pinned | boolean | |
| embedding | vector(1536) | pgvector for RAG |
| created_at | datetime | |
| updated_at | datetime | |

## Document Folders

| Field | Type | Notes |
|---|---|---|
| id | UUID | |
| user_id | FK → users | |
| name | string | |
| parent_id | FK → self | Nullable, for nesting |
| created_at | datetime | |

## Documents

| Field | Type | Notes |
|---|---|---|
| id | UUID | |
| user_id | FK → users | |
| folder_id | FK → document_folders | Nullable |
| filename | string | Original filename |
| file_type | string | "pdf" \| "csv" \| "txt" |
| file_size | integer | Bytes |
| storage_path | string | Local path or S3 key |
| extracted_text | text | Full text content |
| embedding | vector(1536) | pgvector for RAG |
| created_at | datetime | |
| updated_at | datetime | |

## Calendar Events

| Field | Type | Notes |
|---|---|---|
| id | UUID | |
| user_id | FK → users | |
| title | string | |
| description | text | |
| start_time | datetime | |
| end_time | datetime | |
| all_day | boolean | |
| color | string | Hex color |
| created_at | datetime | |
| updated_at | datetime | |

## Chat Messages

| Field | Type | Notes |
|---|---|---|
| id | UUID | |
| user_id | FK → users | |
| session_id | UUID | Groups messages into conversations |
| role | enum | "user" \| "assistant" |
| content | text | |
| sources | JSON | References to notes/docs/emails used |
| created_at | datetime | |

## Assistant Context and Structured UI

| Storage | Purpose and integrity |
|---|---|
| `chats.context_summary` | Nullable JSONB rolling, extractive continuity summary with a source message index range. Stored on the RLS-owned conversation row. It is explicitly untrusted, cannot establish approval or action completion, and may only help resolve conversational references. The original `messages` rows are retained and remain the source for history retrieval. Migration `013_assistant_context_summary.sql` adds the column. |
| `messages.structured` | Versioned JSONB for registered Generative UI components and approval references. Version 1 remains readable; version 2 is written for current responses. Payloads are schema-validated and bounded before persistence/rendering. Resource references are authorization-checked by their native endpoints and RLS. |

## Fitness & Nutrition

All user-owned fitness tables have PostgreSQL row-level security policies scoped to the authenticated `app.user_id` set by the API connection. Food and exercise catalogues expose shared read-only catalogue rows and user-owned rows; users can only create, update or delete their own records.

| Table | Purpose and integrity |
|---|---|
| `nutrition_goals` | One row per user with daily calorie and macro targets. |
| `fitness_foods` | User-owned custom foods and favorites; source and nutrient values are retained. |
| `meal_entries` | Diary records with quantity and a per-entry nutrient snapshot, so provider changes do not rewrite history. Indexed by owner and eaten time. |
| `workout_sessions` | Workout history and active session timestamps. Legacy history writes are completed sessions; active sessions have no `ended_at`. |
| `exercises` | Shared curated catalogue plus user-owned custom exercises. |
| `workout_exercises` | Ordered exercise instances attached to an owned workout session. |
| `workout_sets` | Per-user completed set, reps, weight in kg and timestamp. `(workout_exercise_id, set_number)` is unique, so a retried set write updates the same set. |
| `fitness_profiles` | Optional per-user height, weight, objectives, dietary restrictions/preferences, allergies, activity, equipment, training experience, schedule preferences and unit system. Age remains in Lumio's existing `users.age` field. |
| `workout_templates` | User-owned reusable workout title and timestamps. Assistant changes use the existing revisioned approval plans. |
| `workout_template_exercises` | Ordered, user-owned links from a template to shared or user-owned exercise definitions; exercise IDs are foreign-key checked. |
| `meal_plans` | User-owned reusable date-bounded plans with an optional source document reference. Plans are distinct from daily diary records. |
| `planned_meals` | Dated breakfast/lunch/dinner/snack entries, ordered within a plan. |
| `planned_meal_items` | Food references and source/nutrient snapshots per 100 g plus planned quantity. Food IDs must belong to the same user. |
| `nutrition_shopping_lists` | User-owned shopping list tied optionally to one owned meal plan and a bounded date range. An optional Lumio Notes ID points to a generated editable projection; `note_synced_content` records the last generated body so later Fitness refreshes do not overwrite direct user edits. |
| `nutrition_shopping_items` | User-owned ingredient rows with verified food/source identity when available, quantity in grams, purchased state, manual-item flag, and excluded state. Refresh preserves checked state for unchanged food/source identities and preserves manual or removed items appropriately. |
| `training_plans` | User-owned multi-week programs with objective and start date. |
| `training_plan_sessions` | Week/day-specific planned workouts with duration estimates. |
| `training_plan_exercises` | Ordered verified exercise IDs and target set/repetition/rest/optional weight prescriptions. |
| `calendar_events.training_session_id` | Nullable one-to-one link to a planned workout session. The normal Calendar event owns scheduled start/end; same-user trigger, foreign key and partial unique index prevent cross-user and duplicate links. Deleting a Calendar event clears the optional link and leaves the training session intact. |
| `calendar_events.workout_session_id` | Nullable one-to-one link to the active or completed workout started from a scheduled event. A same-user trigger/FK and partial unique index prevent cross-user and duplicate links. Calendar deletion clears the link but preserves the workout record and its sets. |

`meal_entries.source_planned_item_id` optionally links consumed diary items to the source planned food. A partial unique index allows at most one consumed record per planned item, protecting retries. Deleting a plan preserves the diary snapshot and clears only this optional link. Shopping list aggregation sums quantities only for the same food ID and provider source. Structured shopping rows are authoritative. Linked Notes are generated projections; Fitness updates a note only while its body still matches the last generated snapshot, preserving later direct edits made in Notes. Manual changes to Notes do not flow back to structured shopping rows. A partial unique index prevents duplicate lists for the same user/plan/date range. Shopping item and list RLS policies enforce ownership; plan ownership uses a composite foreign key. Migration `012_nutrition_shopping_lists.sql` adds the list model and note projection snapshot. Starting a training-plan session creates an active workout session from verified exercise IDs and links it to the Calendar event when one exists. Repeated starts return the same workout; completed history remains separate from templates/program changes. Calendar event times are the source of truth for a scheduled session, so Calendar edits need no secondary synchronization writes. Per-user advisory transaction locks serialize scheduling writes; a batch is rechecked and inserted atomically. `calendar_events.workout_session_id` (migration `011_calendar_workout_history.sql`) is a nullable, unique same-user link to the actual active/completed workout. Deleting an event clears its session/workout links but preserves workout history. Training programs with scheduled sessions cannot remove those sessions or be deleted until their events are cancelled. Migration files `002`–`012` add these structures. The Calendar currently has no recurring-event or transparent/free status model; every stored event blocks workout availability. Fitness records are not included in vector search; transactional totals and progress should use indexed SQL queries. PostgreSQL/API tests set `LUMIO_DATA_DIR` to a temporary directory, isolating generated Notes/RAG files from repository data.

Workout scheduling uses Calendar timestamps as the sole persisted source of truth. Fitness displays the linked event and writes scheduling changes through the same Calendar event service. Per-user advisory transaction locks serialize schedule creation, and bulk confirmation rechecks conflicts before atomically inserting events. Availability uses the requested IANA timezone and rejects ambiguous or nonexistent local start times around daylight-saving transitions. The current schema does not store a user's timezone and does not model recurring or transparent events, so each scheduled workout is one event and all events block a candidate slot.
