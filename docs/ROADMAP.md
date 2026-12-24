# Roadmap

## Fitness quality milestone checklist

Branch `feature/fitness-nutrition`, initial continuation at `c756f74` and review work based on `5ff97bb`. Keep remaining phases active after this user-experience milestone.

- [x] Phase 0: apply additive migrations through 018 on the persistent development database; verify least-privilege app grants, RLS, original endpoints and Fitness routes.
- [ ] Phase 1: document Lumio's visual tokens/components and align Fitness across themes and viewports.
- [x] Phase 2: provide Today, Nutrition, Workouts and Progress destinations with explicit loading, empty and error states.
- [x] Phase 3: build resumable, optional, localized onboarding with no arbitrary targets.
- [ ] Phase 4: connect deterministic targets to editable goals and preserve target history/manual choices.
- [ ] Phase 5: add optional trend-based proposals with minimum data rules and explicit approval.
- [ ] Phase 6: make Today useful for meals, macros, weight, workouts and water, including planned meals and first-use guidance.
- [x] Phase 7: add compact, hideable Fitness information to the main dashboard without sensitive-data exposure.
- [ ] Phase 8: verify legitimate food sources, search relevance, serving integrity, attribution and provider failure behavior.
- [ ] Phase 9: complete fast diary logging, quantity handling, editing, duplication, favorites, recipes and custom foods.
- [ ] Phase 10: complete meal-plan editing and shopping-list lifecycle while keeping planned and consumed food distinct.
- [ ] Phase 11: provide a large, licensed, searchable exercise catalogue plus user-created exercises.
- [ ] Phase 12: complete persistent, touch-friendly workouts, set types, rest, performance and session summaries.
- [ ] Phase 13: complete reusable multi-week training programs and safe Calendar scheduling/editing.
- [ ] Phase 14: add persisted weight/nutrition/training progress views without fabricated data; remaining work includes exercise progression and full period verification.
- [ ] Phase 15: add optional, safe and disableable motivational feedback.
- [ ] Phase 16: extend the existing assistant/GenUI through bounded authoritative tools and existing approval rules.
- [ ] Phase 17: review Bencho/BoardUI licensing and compatibility; use only components that fit Lumio.
- [ ] Phase 18: refine accessible microinteractions with reduced-motion support.
- [ ] Phase 19: complete PT-PT and English coverage without mixed-language views.
- [ ] Phase 20: complete existing-user, PT-PT and all required viewport/theme browser journeys; new-user English flow is verified.
- [x] Phase 21: complete final full-suite verification and local milestone commits; screenshots are captured.

### Acceptance matrix — current

| Phase | Current classification | Evidence / remaining acceptance gap |
|---|---|---|
| 0 | Implemented and verified | Persistent startup applied additive migration 018; app role remains non-superuser with no database/schema CREATE, and new exercise-favorite rows retain RLS. An authorized synthetic HTTPS user verified the four original routes, exercise aliases and Portuguese cooked-rice search; the exact test user was removed. |
| 1 | Partially implemented | Shared Lumio tokens, dashboard and Notes were compared; Fitness uses shared surfaces, typography and controls and has responsive light/dark screenshots. Full side-by-side audit across all named Lumio pages and motion/focus states remains. |
| 2 | Implemented and verified | Today/Nutrition/Workouts/Progress navigation, Today default, food logging and Progress period controls passed the synthetic browser journey. |
| 3 | Implemented and verified | Seven-step optional wizard persists profile/step, supports back/skip/resume, shows deterministic preview, accepts or skips targets, and saves initial weight; browser screenshots cover each step. |
| 4 | Partially implemented | Mifflin–St Jeor preview is connected, conservative guards and timelines are present, manual targets can be edited and goal history is shown. Separate direct age/height/activity editing, full restore-calculated flow and review UX for every manual override remain. |
| 5 | Not implemented | No trend proposal service or explicit approval UI. |
| 6 | Partially implemented | Today has calorie ring/macros, day navigation, weight, water, planned workout and quick actions. Planned meal summary and compact empty-state guidance remain. |
| 7 | Implemented and verified | Main Dashboard has a responsive, hideable Fitness summary, food shortcut and open action; current full-width screenshots are captured at explicitly set viewports. Notes/Dashboard references are included. |
| 8 | Partially implemented | Local USDA SR Legacy contains 7,793 generic foods; search returns offline generic foods first with aliases, accent folding and PT-PT labels. Open Food Facts is configured and the live Portuguese cooked-rice route returned 200. USDA live API credentials are absent; provider breadth, full aliases and verified household portions remain limited. |
| 9 | Partially implemented | Diary, favorites, custom foods, recipes, recipe nutrition and approval-gated recipe logging exist. Camera scanning is on-demand via browser `BarcodeDetector`, with manual entry fallback. Full diary move/copy actions and broad, verified conversions remain incomplete. |
| 10 | Partially implemented | Meal plans and editable persistent shopping lists exist, with localized planner/list headings and Notes linkage. Full create/edit/reorder/date-movement user flows remain incomplete. |
| 11 | Partially implemented | Source snapshot: 897 distinct Free Exercise DB IDs. Persistent dev: 892 source rows + 11 curated + 11 seed = 914 total. Read-only catalogue audit found matches for all 48 requested movements; Spider Curl, Bayesian Curl, Bench Press and accent-folded PT aliases also pass actual search checks. Metadata is Unlicense; media is omitted because upstream image rights are unclear. Full PT translation, custom alternatives and licensed media remain. |
| 12 | Partially implemented | Persistent workout builder, template configuration, active-session exercise edits, typed sets and an absolute-time rest timer exist. Full set table/previous-performance flow, completion metrics/records, supersets and accessibility alternatives remain incomplete. |
| 13 | Partially implemented | Training plans and existing Calendar scheduling/conflict checks work. Full progression rules, split templates, future-session editing and complete browser journey remain incomplete. |
| 14 | Partially implemented | Persistent editable weight/water APIs and no-fabrication charts exist. Browser checks verified 7, 30 and 90 day synthetic histories and point counts. Exercise progression and complete all-history review remain. |
| 15 | Not implemented | No optional motivational features. |
| 16 | Partially implemented | Existing assistant remains the only assistant; bounded exercise/recipe search and approval-gated recipe logging are wired. Live provider workflow and full resource/GenUI coverage remain unverified. |
| 17 | Not implemented | Bencho/BoardUI licensing and compatibility review not completed. |
| 18 | Partially implemented | Existing reduced-motion support and some Fitness transitions exist; complete accessibility/motion review remains. |
| 19 | Partially implemented | Fitness copy and document language support English and PT-PT; the browser journey checks no mixed headline labels. Broad dialog/notification audit remains, and native `type=date` display still follows browser UI locale. |
| 20 | Partially implemented | Reused Playwright + Chromium. Captures set viewport and theme, wait for fonts/content and reject blank, loading, wrong-theme and wrong-size screenshots. New-user journey covers desktop/mobile, refresh-resume, chart ranges and PT-PT. Existing-account full journey and broad localization audit remain. |
| 21 | Partially implemented | PostgreSQL/API suite: 44 passed, 2 optional skips. Full browser journey: 1 passed. Frontend build passes; lint has two pre-existing Fast Refresh warnings. Live HTTPS checks passed and the synthetic account was removed. Review package export is captured below. |

### Milestone findings and completed work

- [x] Confirmed branch/baseline and preserved the pre-existing `backend/.env.example` modification.
- [x] Inspected the data model, migration files, API handlers, DB queries, test migration runner and Docker database startup script.
- [x] Found that the volume startup path did not apply migration 013, although chat queries now select `chats.context_summary`.
- [x] Found that the existing-volume startup grant list omitted workout-template, meal-plan, training-program and shopping-list tables.
- [x] Changed fresh/existing startup paths to apply every ordered migration file; existing volumes still use additive migrations and are never reset.
- [x] Granted the app role DML access to all existing public tables after migrations; RLS policies remain enforced.
- [x] Changed the isolated PostgreSQL test runner to use the same migration glob twice. Migrations completed twice; API test setup stopped because Python lacks `argon2`. The test run reported 26 tests with one setup error and two skips.
- [x] Bounded TanStack Query retries to one retry globally (no retry for HTTP 401) and added error states for meal plans, workout templates, training programs and chat sessions.
- [x] Frontend lint and production build passed. Shell syntax, Python compile and `git diff --check` passed.
- [x] Located the actual Compose entry at `https://localhost` (Nginx HTTPS :443 → frontend/backend); the persistent PostgreSQL 15 bind directory was present. Created and verified `/tmp/lumio-fitness-backup/postgres-before-fitness-migrations-20261223.tar.gz` (SHA-256 `5dca25ff676e6b6ad77abd4341ddb4802dfce0bc07fd1a244ada849c95713577`) before startup.
- [x] Rebuilt and started existing services without removing volumes. Database startup applied migrations through 013; persistent schema check confirmed `chats.context_summary`, meal plans, templates and training plans.
- [x] Tightened app grants to CONNECT, schema USAGE, table-scoped DML on 27 app tables and four auth functions; removed database/schema CREATE and blanket table/function grants. All public tables were RLS-enabled.
- [x] Authenticated HTTPS checks returned 200 for the four original routes and all Fitness GET routes. Food provider search returned 503 when unavailable; no HTTP 500 or traceback appeared in backend logs.
- [x] Verified chat cross-user isolation using two temporary accounts and removed both exact synthetic accounts and their test chat.
- [x] Created and verified `/tmp/lumio-before-exercise-coverage-20261224.dump` before migration 018; additive migrations were applied by the Compose startup path without resetting the database or removing volumes.
- [x] Added 018 exercise aliases and two curated variations; persistent counts are 892 Free Exercise DB, 11 curated, 11 prior seed rows. The app role remains non-superuser and exercise favorites retain RLS.
- [x] Authenticated an authorized disposable HTTPS account after service rebuild. The four original 500 routes, Spider/Bayesian/Bench/accent-folded calf searches and Portuguese cooked-rice search returned 200; removed that exact account.
- [x] Restored the existing Playwright/Chromium setup. Full PostgreSQL/API suite passed 44 tests (2 optional skips); full browser journey passed 1 test, including chart histories, workout resume/completion, PT-PT themes and 360–1440 px screenshot checks.
- [x] Rebuilt the frontend-only service and rechecked `https://localhost/` (200). No persistent volume or user data was reset.
- [x] Exported and dimension/content-validated 77 screenshots into `C:\Users\Diogo\Downloads\Lumio-Fitness-Milestone-3\`; replaced two blank Dashboard references with current rendered English light/dark captures and relabeled a 390×844 Settings image as mobile.
- [x] Rechecked exported dimensions and image content: no blank images, no 1440-labeled mobile captures; folder counts are 14, 8, 13, 9, 11, 4, 1, 3, 2 and 12 in the requested order.

### Runtime verification — current

- Browser automation used the pre-existing Playwright package and Chromium cache outside the project; no dependency was added.
- Live USDA FoodData Central API and live AI calls were not exercised because no valid provider key is configured; offline USDA catalogue and scripted assistant paths are covered by tests.
- The first HTTPS probe during frontend container startup returned a transient 502; after readiness the same route returned 200 and remained healthy.
- `input[type=date]` continues to use the browser/OS native date presentation; PT-PT document language is set, but the control can still render an en-US date shape under the current Chromium locale.

### Continued milestone work (2026-12-23)

- [x] Removed the fabricated 2,000 kcal / 100 g protein target returned to accounts without a saved target. API now returns explicit null targets; food logging remains available and the UI presents an unset-target state. Existing target rows are preserved.
- [x] Added regression coverage for unset targets and retained assistant partial-target edits after a user has first saved a complete target.
- [x] Frontend TypeScript production build and lint passed after the unset-target change.
- [x] Applied Lumio's existing accent token and shared dashboard content width to the Fitness summary/header, removing the custom green accent.
- [x] Added a compact, hideable Dashboard Fitness summary via the existing cached day query; PT-PT and English controls are provided, and hidden widgets can be restored.
- [x] Added a deterministic target-preview service and authenticated preview endpoint. It uses explicit Mifflin-St Jeor equation selection, adult/activity/goal inputs, returns assumptions, leaves saved targets untouched, and rejects under-19/over-78, pregnancy/breastfeeding and estimates below 1,000 kcal/day.
- [x] Added deterministic equation, eligibility, low-intake and API non-persistence regression checks. Goal adjustments (−300 kcal/day for loss, +200 for gain, −100 for recomposition) are conservative product assumptions, not guaranteed outcome rates.
- [x] The full PostgreSQL/API suite passed after updating the assistant partial-target fixture to explicitly save a baseline and adding target preview coverage: 38 passed, 2 optional skips.
- [ ] Phase 1 audit is documented from the current shared Lumio tokens: Geist Variable; semantic canvas/card/muted/accent/border surfaces; 6–20 px radii; apple-sm through apple-xl shadows; shared button/input/dialog components; 44 px mobile controls; reduced-motion support. Full theme/component/motion visual verification remains.

### Nutrition target preview references and limits

- Resting energy uses the Mifflin–St Jeor equations (male +5, female −161), originally evaluated in healthy adults aged 19–78: [original study, PubMed](https://pubmed.ncbi.nlm.nih.gov/2305711/).
- The user selects which equation applies. The API does not infer a value from the general Lumio gender field. Inputs use metric units and do not include exercise expenditure separately; the selected activity multiplier is treated as including habitual exercise to avoid double counting.
- The NIDDK Body Weight Planner is intended for adults 18+ and excludes pregnancy/breastfeeding; it flags daily targets below 1,000 kcal as dangerously low. This preview uses the stricter Mifflin study age range and rejects such targets: [NIDDK planner](https://www.niddk.nih.gov/bwp.).
- The protein allocation uses 0.8 g/kg for sedentary/light activity and 1.4 g/kg for moderate or greater activity, capped at 35% energy; ISSN describes 1.4–2.0 g/kg/day as sufficient for most exercising individuals: [ISSN position stand](https://pmc.ncbi.nlm.nih.gov/articles/PMC5477153/).
- Carbohydrate is set at 45% of calories; protein is kept at or below 35%; fat receives the remaining estimated calories. These values sit at or within the adult AMDR ranges (carbohydrate 45–65%, fat 20–35%, protein 10–35%): [National Academies AMDR table](https://www.ncbi.nlm.nih.gov/books/NBK610333/?report=reader).
- Activity factors (1.2, 1.375, 1.55, 1.725, 1.9) and goal adjustments are exposed in response assumptions; they are approximations, have not been individually validated, and outputs remain estimates. Users can continue tracking without any estimate. The onboarding preview consumes the endpoint; complete recalculation/override provenance remains partial.

## Fitness & Nutrition (Lumio integration)

### Discovery and architecture

Lumio remains the source of truth: React 19/Vite/TypeScript, Tailwind 4 and shadcn/ui, FastAPI, psycopg, PostgreSQL RLS, cookie sessions, TanStack Query, and the existing OpenAI-compatible agent. Fitness records use the existing database and authenticated `DB(user_id)` scope. Calculations stay deterministic in Python; the agent reads verified records and does not invent values.

Nutrio's useful references include Open Food Facts search and attribution, serving-to-gram handling, quality checks for incomplete nutrition records, deterministic nutrient calculation, cached food references, meal diary, targets, recipes/plans, exercise catalogues and workout logs. Its separate Next.js, SQLAlchemy/Alembic, auth, schema and agent are not suitable for porting. Provider data is untrusted and may be incomplete; logged numeric snapshots preserve historical totals.

### Progress checklist

- [x] Inspect Lumio and Nutrio, their docs, schemas, API/tool patterns, navigation and design tokens.
- [x] Add nutrition migrations, RLS ownership, validated API contracts and deterministic nutrient snapshots.
- [x] Implement provider-backed food search, daily diary, targets, custom/favorite/recent foods, meal editing/deletion/repeat, and assistant read tools.
- [x] Add optional USDA FoodData Central support alongside Open Food Facts with provider attribution and no invented fallback data.
- [x] Add a searchable exercise catalogue, custom exercise ownership, active workout persistence, exercise selection, set logging, previous performance, retry-safe set numbers, rest timer and finish action.
- [x] Add optional fitness preferences in Settings using Lumio's existing user age field, plus per-user RLS profile storage.
- [x] Extend the existing approval plan engine for multi-food meal logging, meal updates/deletes, nutrition target updates and fitness preference updates. Nutrient values resolve from user-owned provider/custom food snapshots and use deterministic server calculations.
- [x] Add context-selected assistant read tools for food search, daily and bounded nutrition history, profile preferences, exercise search and completed workout history. Fitness tools and their detailed instructions are omitted from unrelated calls.
- [x] Add a context-selected workout-template discovery tool, validated create/update/delete proposals through the shared approval executor, persistent RLS-owned templates, and start-from-template support in Fitness.
- [x] Add persistent meal plans and planned meals with user RLS, real user-owned food references, source attribution and nutrient snapshots, bounded date ranges, duplication, deterministic per-meal totals, shopping-list aggregation and idempotent planned-to-consumed logging.
- [x] Add context-selected assistant meal-plan lookup and shopping-list tools; meal plan create/update proposals use the shared approval executor. Planned meals remain separate from diary entries until explicit consumption.
- [x] Add Fitness UI for saved meal plans, duplication, explicit planned-meal logging and shopping-list quantities.
- [x] Return deterministic, editable Markdown shopping-checklist content from the shopping-list tool for approval-gated creation through Lumio Notes; preserve the saved plan title and selected date range.
- [x] Add persistent RLS-owned multi-week training programs with week/day sessions, estimated duration, verified exercise IDs and set/rep/rest targets; expose validated manual CRUD and assistant approval mutations, plus start-from-program session support.
- [x] Link a Calendar event to at most one owned training session. Calendar is the source of truth for scheduled time; editing or deleting the normal event is reflected in Fitness without a sync loop. Calendar can start the linked workout. Assistant event proposals verify the session, check current availability and recheck conflicts on approval; duplicate links are rejected.
- [x] Add individual schedule, reschedule and cancellation controls in Fitness; keep Calendar event times as source of truth and invalidate both views after Calendar/Fitness writes. Event details navigate back to Fitness, start linked sessions and show started/completed linkage.
- [x] Add deterministic free-slot discovery and bulk training-program scheduling previews. The backend checks owned Calendar events, all-day blockers, preferred days/windows and workout duration; proposal confirmation rechecks availability under a per-user advisory lock and creates the full batch atomically. Users can adjust per-session times/durations, view conflicts and unscheduled sessions, confirm or cancel.
- [x] Diagnose the browser return-to-Fitness failure: linked program rows passed `weekday` together with `dateStyle` to `Date.toLocaleString`, which throws `TypeError: Invalid option : option` after scheduling. Use compatible explicit date/time fields and keep the expanded program stable through query updates. The browser test now exercises that return path and waits for accessible route/content conditions.
- [x] Verify Calendar/Fitness browser journey twice against the disposable PostgreSQL app: bulk preview with an existing blocker, confirmation, per-session reschedule/cancel, opening the linked Calendar event, starting and completing a workout, and repeated desktop/mobile navigation. Latest full runs: 29 tests passed, 1 live-provider test skipped per run.
- [x] Keep the optional browser run's screenshots under `/tmp/lumio-fitness-review`, outside temporary database and RAG data. The test runner chooses a randomized local PostgreSQL port and stores test data in an automatically cleaned temporary directory.
- [x] Link Calendar events to the started workout session; start retries return the same workout. Program edits preserve session IDs and linked events; removed scheduled sessions and program deletion are rejected until their events are cancelled. Completed workout records survive event deletion.
- [x] Use Lumio's existing assistant tool context and approval flow for deterministic `find_workout_slots`, grouped event proposals, revision checks and event conflict revalidation.
- [x] Route API test file/index output through `LUMIO_DATA_DIR`; the PostgreSQL runner sets a TemporaryDirectory-backed path, which is removed automatically when tests finish. Removed eight verified synthetic shopping-note files and matching RAG indexes from earlier runs; no ambiguous user files were touched.
- [x] Add localized structured approval previews/editing for meals, targets and fitness profile updates; confirmation invalidates Fitness/profile query data.
- [x] Lazy-load route pages and the AI panel; reduce the initial JavaScript entry bundle below the configured warning threshold.
- [x] Verify authenticated APIs, RLS isolation, idempotent migrations, calculation validation, approved multi-food and workout-template writes, and browser journeys for food search/approval plus existing productivity writes. The browser scripts the model tool response; it does not verify a live LLM conversation.
- [x] Review rendered Fitness against Notes and capture desktop light/dark and mobile dark screenshots under `/tmp/lumio-fitness-review`.
- [x] Refine Fitness into progressive Nutrition and Workout sections, move food logging into a focused dialog, improve the active-workout and schedule-preview layouts, align linked Calendar actions, and restore the saved theme before any route renders. Verify screenshots at 1440×900, 1280×800, 768×1024, 390×844 and 360×800 under `/tmp/lumio-fitness-review/design-refinement`.
- [x] Add an optional structured fitness profile/preferences surface and approved assistant updates; profile context is retrieved only for relevant requests.
- [x] Add per-invocation assistant context budgeting with conservative Unicode/JSON token estimation, configurable model limits/output reserve/safety margin, 60%/75%/85% compaction thresholds, output caps, and a single bounded retry after provider context overflow. The agent loop, API classifier/source attribution and document RAG calls are budget checked; logs contain token counts only.
- [x] Add incremental persisted extractive continuity summaries for old chat ranges, retaining original messages and source indexes. Summaries carry user requests/objectives, preference/constraint/correction/question excerpts, assistant responses, pending/completed approval snapshots and resource-reference candidates. They are explicitly untrusted and never establish approval, execution or ownership. Oversized history, tool results and structured prior responses are selectively compacted while retaining the latest request and active tool-call/result pairs.
- [x] Add versioned trusted GenUI validation (legacy version 1 read, version 2 write), payload/component bounds and a native nutrition summary rendered from authenticated daily nutrition tool results. Existing registered charts, calendar, task, note, checklist, form and approval renderers remain in the shared registry. No arbitrary HTML or code is accepted.
- [x] Add context-budget and summary unit coverage for 4K/8K/16K/32K simulated limits, long histories, incremental source ranges, tool-call relationships, typed nutrition payloads and frontend malformed/oversized payload fallbacks.
- [x] Expand the registered component contract and renderer with validated backend-fed line, bar, area, pie and donut charts plus backend-derived KPI cards. Productivity, nutrition history and recorded workout history can populate charts; chart/KPI values are injected from authenticated service results, not accepted from the model. Training and meal plan previews retrieve current RLS-protected records, shopping-list checkboxes persist through the shopping-item API, and available time slots come from deterministic Calendar search with selection returning to the assistant for normal approval. Add a reusable two-language Chat context estimate and manual summary action on both chat surfaces; original messages remain intact.
- [x] Add bounded deterministic lexical search over original conversation text and source filenames for older details, alongside chronological history paging. Add a long synthetic retention evaluation with repeated incremental compactions, user correction, source document references, pending approval references, old program references and all four simulated context capacities.
- [ ] Live semantic memory quality, natural multi-component choice, provider-reported token accuracy and assistant latency remain unverified without a valid development provider. Deterministic lexical search does not provide semantic recall for paraphrases; additional domain previews such as persisted shopping-list checkboxes, citations, dynamic slot selection and document previews still need end-to-end resource-backed wiring.
- [ ] Live tokenization accuracy and live model-driven GenUI selection remain unverified without valid development provider credentials. Current estimator is deliberately conservative, not an exact tokenizer; configure `LUMIO_CONTEXT_LIMIT`, `LUMIO_CONTEXT_OUTPUT_RESERVE`, and `LUMIO_CONTEXT_SAFETY_MARGIN` for the deployed model.
- [ ] Add progress reporting (weight, weekly nutrition and training progression).
- [ ] Add shopping category metadata and verify assistant workflows with a live provider.
- [ ] Add recurring Calendar events and availability semantics such as free/transparent events. Lumio's current Calendar schema has neither recurrence nor availability status, so current slot discovery treats all stored events as blocking. Training programs create one event per workout session.
- [ ] Add assistant-driven structured meal-plan generation, document source extraction and meal replacements. Persistent plans can currently be created/edited through the shared approval contract and user-facing API, but the live provider workflow is blocked by the invalid development key described below.
- [ ] Verify real provider driven conversations end to end. Attempted with a disposable user and configured development provider on 2026-12-22; provider returned HTTP 401 `Invalid API Key` on the first request. No prompt was processed. Scripted provider tests continue to validate the tool/approval path; live latency/token behavior is unavailable until a valid dev key is configured.
- [x] Add persistent workout templates with RLS and approval-based assistant creation/updates/deletes; allow templates to start a persisted active workout.
- [ ] Add exercise completion state and program-level progression. Scheduled sessions are linked through Calendar events in migration `010_calendar_training_links.sql`.
- [ ] Finish manual plan creation, full meal replacement/reordering/date movement and AI granular meal edits. Current manual editor supports quantity changes and meal deletion; existing plan duplication and explicit consume remain available.
- [ ] Add custom serving units, provider-aware portion conversion and weekly summaries.
- [x] Add API coverage for bulk preview/confirmation, stale conflict rollback, user isolation, linked workout idempotency, rescheduling, cancellation, plan edits, and Europe/Lisbon DST gaps/folds. Browser scheduling and navigation journeys are in the opt-in PostgreSQL/browser suite.
- [x] Reject Open Food Facts results with missing macro fields instead of treating unknown values as zero; normalize whitespace/diacritics for cache keys, deduplicate provider codes and rank direct name matches. USDA FDC remains the generic-food complement when its operator key is configured.
- [x] Add RLS-owned persistent shopping lists and items, linked to a source plan/date range and optionally one Lumio Note. Refreshing a list retains purchased state for unchanged food/source identities; notes are a one-way projection of the structured list and update when list items change.
- [x] Add an approval-gated assistant `shopping_list` create action. Its preview includes the deterministic ingredient aggregate; acceptance stores the structured list and optionally creates its linked Notes checklist in the same approval transaction, with source-plan/range idempotency.
- [x] Add manual planned meal metadata edits, quantity edits using stored nutrition snapshots and deletion; consumed diary snapshots remain independent. Plan shopping lists refresh after planned item/date/type/deletion changes.
- [x] Add quantity-scaled live nutrient preview, explicit Today navigation, persistent shopping list checklist and Notes opening to the Nutrition UI; extend PostgreSQL and browser coverage.
- [x] Preserve user edits made directly in a generated shopping-list Note: track the last generated projection and only update or delete the Note while its content still matches that snapshot. Structured shopping data remains authoritative, and purchased/manual item state survives plan refreshes.
- [x] Extend the assistant approval card with a localized shopping-list action editor and deterministic ingredient preview; scripted confirmation creates the persistent list and optional linked Note through the existing approval transaction. Full PostgreSQL/API/browser suite: 29 tests passed, 1 live-provider test skipped. Frontend lint and production build passed.
- [x] Verify concurrent bulk confirmations under PostgreSQL locking and Lisbon DST gap/fold/local-time behavior with deterministic service/API tests.
- [ ] Expand browser coverage across user timezones. The requested timezone is carried by the browser/chat request and is not stored as a profile setting.

### 2026-12-23 first-user milestone verification

- [x] Created and verified `/tmp/lumio-fitness-backup/pre-user-experience-20261223.dump` (119,230 bytes; SHA-256 `5823dd97694f6302b4def1fd85b54aadcc7d30993275c4a1e01c552219b0ddc2`; `pg_restore -l` succeeded) before modifying the persistent database.
- [x] Existing Compose startup applied migrations through 014 twice without resetting the database or removing volumes. Verified app role `sylvzzz` is non-superuser, has no database/role creation or public schema CREATE, and has table-scoped CRUD on RLS-enabled Fitness tables.
- [x] Authenticated two disposable synthetic accounts through `https://localhost`; the four original routes and new Fitness/profile/progress/goal-preview/weight/water routes returned 200. Cross-account weight and water isolation passed. Both accounts were removed with their owned rows.
- [x] Restored Chromium by extracting only `libnspr4` and `libnss3` under `/tmp/lumio-browser-libs`; no package or dependency was added to the repo or installed system-wide.
- [x] Added optional resumable onboarding, deterministic target preview, no-target completion, goal edit/history, Today, persistent weight/water, Progress charts, Dashboard summary and targetless assistant nutrition summaries.
- [x] Ran the full PostgreSQL/API and browser suite against the disposable test database after the final UI changes: 38 tests passed, with 1 live-provider test skipped because no valid AI provider credential is available. The browser journey covers new-user onboarding through workout scheduling/completion, foods, shopping, weight/water, Progress, Dashboard and Notes comparison.
- [x] Rebuilt the frontend and restarted the existing Compose dependencies without removing volumes; the application is serving the updated bundle at `https://localhost/` (HTTP 200).

Screenshots are stored under `/tmp/lumio-fitness-review/user-experience-20261223`.

### Decisions and limits

No new dependency/service. Open Food Facts provides Portuguese/EU packaged-food coverage. Its user-contributed catalogue can be sparse for generic staples, so optional USDA FoodData Central search adds generic foods when `USDA_FDC_API_KEY` is configured server-side. Both providers use bounded timeouts, small result limits, server-side sanity checks and source attribution. FDC requires an API key and requests attribution; its generic datasets complement local European packaged-product data. Provider failure returns an error, never fabricated data. Incomplete OFF macro rows are excluded rather than zero-filled. Logged nutrition snapshots are stable over time. Shopping aggregation merges only the same verified food ID and provider source; cooked/raw or otherwise different food references stay separate. Structured shopping data is the source of truth; linked Notes are regenerated projections, so editing a shopping item through Fitness updates the note, while hand-editing the note does not flow back to the structured list. The development AI test reached the configured provider and received HTTP 401 `Invalid API Key`; live workflow validation still requires a valid development credential.

Calendar-specific limit: Calendar has no recurrence or transparent/free availability status. All stored events block availability, and a multi-week program creates one linked event per session. Ambiguous/nonexistent local wall times are rejected; one-off event timestamps are timezone-aware. User timezone persistence is not included in this iteration. The live LLM provider was not called in the calendar browser runs; assistant tool registration and scripted approval paths are covered by the existing API suite, while live AI remains unavailable until a valid development key is configured.

## Phase 1 — Foundation
- [ ] Django project setup with DRF
- [ ] React project with Tailwind + shadcn/ui
- [ ] Docker + docker-compose (PostgreSQL, backend, frontend)
- [ ] Google OAuth authentication
- [ ] Basic layout: sidebar, main content area, top bar

## Phase 2 — Core Features
- [ ] Notes CRUD
- [ ] Document upload + folder management
- [ ] Calendar (create/view events)
- [ ] Search across notes, documents, and calendar

## Phase 3 — Email Integration
- [ ] Gmail OAuth flow
- [ ] Fetch and sync emails
- [ ] Display inbox UI
- [ ] Outlook OAuth flow

## Phase 4 — AI Chatbot
- [ ] Embedding pipeline for notes, docs, emails
- [ ] pgvector indexing
- [ ] RAG retrieval endpoint
- [ ] Groq LLM integration
- [ ] Chat UI (persistent panel)
- [ ] Session history

## Phase 5 — Polish
- [ ] Loading/empty/error states everywhere
- [ ] Animations and transitions
- [ ] Responsive design
- [ ] Performance optimization
- [ ] Production deployment config

## Post-v1.0
- AI executing actions (create notes, schedule events)
- Tasks feature
- More email providers
- Rich text editing
- Mobile app
- Team/collaboration
