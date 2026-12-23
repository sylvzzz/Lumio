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
| `training_plans` | User-owned multi-week programs with objective and start date. |
| `training_plan_sessions` | Week/day-specific planned workouts with duration estimates. |
| `training_plan_exercises` | Ordered verified exercise IDs and target set/repetition/rest/optional weight prescriptions. |
| `calendar_events.training_session_id` | Nullable one-to-one link to a planned workout session. The normal Calendar event owns scheduled start/end; same-user trigger, foreign key and partial unique index prevent cross-user and duplicate links. Deleting a Calendar event clears the optional link and leaves the training session intact. |

`meal_entries.source_planned_item_id` optionally links consumed diary items to the source planned food. A partial unique index allows at most one consumed record per planned item, protecting retries. Deleting a plan preserves the diary snapshot and clears only this optional link. Shopping list aggregation sums quantities only for the same food ID and provider source. Starting a training-plan session creates a new active workout session from verified exercise IDs; historical sessions retain their own exercise rows and performance. Calendar event times are the source of truth for a scheduled session, so Calendar edits need no secondary synchronization writes. Deleting an event sets the session link to null. Migration files `002`–`010` add these structures. Fitness records are not included in vector search; transactional totals and progress should use indexed SQL queries. PostgreSQL/API tests set `LUMIO_DATA_DIR` to a temporary directory, isolating generated Notes/RAG files from repository data.
