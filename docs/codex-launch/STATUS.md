# Launch delivery — live status

This is the initial checklist, **not an implementation report**. The first implementation agent must inspect its actual branch and replace unknowns with evidence. Read README.md and 01–05. Update this document on every phase completion and before ending/context compaction; keep it in the implementation branch. The documentation-only handoff does not mark features complete.

## Worktree / environment baseline

- Baseline inspected for this instruction pack: remote main 5fc70dcddf4287e759a6a181c3c655b70e61ee09.
- Actual active branch / HEAD: pending audit.
- Local pending changes and preservation strategy: pending audit.
- Existing migrations / persisted app / tests / provider config: pending audit.
- Actual screenshots and code gaps vs six reference images: pending audit.
- Repository-specific commands and runtime/credential limitations: pending audit.

Use status values: **unknown**, **missing**, **partial**, **implemented (unverified)**, **verified**, **blocked (specific gate)**. Add individual subrows as needed. For verification include tests, commit, file/line or screenshot evidence; never tick based on earlier summaries alone. Record mock and live verification independently.

## Feature matrix

| ID | Deliverable | Status | Evidence / next action |
| --- | --- | --- | --- |
| A01 | Audit/branch preservation and baseline | unknown | Audit checkout |
| A02 | Premium shared shell, preferences/palette/Dashboard | unknown | Audit and compare actual UI |
| A03 | Runtime, dependencies, regressions | unknown | Establish test baseline |
| A04 / T13 | Strict per-user BYOK; no default/global provider key fallback | missing on inspected main (verify actual checkout) | Audit config/model factory + all user/worker inference; add mock isolation tests before public beta |
| B01–B02 | Filesystem persistent lifecycle and UX | unknown | Check prior work and verify |
| B03–B04 | Grounded retrieval + agent file tools | unknown | Check previous tools and RAG |
| B05–B06 | Docs/Sheets persistent editors, versions, charts/import/export | unknown | Check editor/API and browser |
| C01–C04 | Finance, recurring, receipts, data, agent | unknown | Check actual backend/API and UI |
| C05 / E | Finance and Fitness web research | unknown | Implement/verify actual service |
| D01–D04 | Remaining Fitness roadmap + workspace completeness | unknown | Reconcile docs/ROADMAP.md |
| F01 | Gmail read + approved actions | unknown | Inspect read-only MCP and scopes |
| F02–F05 | Slack, GitHub, Teams and unified connectors | unknown | Implement/verify provider adapters |
| G01 | Notifications, rules and durable worker | unknown | Audit worker architecture |
| G02–G03 | Meeting and project-document workflows | unknown | Test real local workflows |
| G04–G05 | Reminders and user-governed memory | unknown | Implement/verify |
| G06–G07 | Typed GenUI and coordinated assistant | unknown | Extend existing registry and tools |
| H | Final release-quality verification + docs | unknown | Complete all gates |

## Visual acceptance matrix

| Reference | Actual before/after | Light/dark/mobile | Review and adjustments | Status |
| --- | --- | --- | --- | --- |
| UI-01 Dashboard | pending | pending | pending | unknown |
| UI-02 Inbox | pending | pending | pending | unknown |
| UI-03 AI / GenUI | pending | pending | pending | unknown |
| UI-04 Filesystem | pending | pending | pending | unknown |
| UI-05 Fitness | pending | pending | pending | unknown |
| UI-06 Finance | pending | pending | pending | unknown |
| UI-07 remaining routes | pending | pending | pending | unknown |

## Validation evidence (T01–T13, gates 1–4)

| Suite / command | Environment (fixture / real isolated / opt-in external) | Status / pass-fail-skip | Evidence |
| --- | --- | --- | --- |
| Build, lint, diff check | pending | pending | pending |
| Unit, API/DB/RLS and migrations | pending | pending | pending |
| XLSX/Docs and agent contracts | pending | pending | pending |
| Research and connector safety | pending | pending | pending |
| Proactive workflow / restart / approval | pending | pending | pending |
| Browser journeys & visual review | pending | pending | pending |
| Audit / accessibility / performance | pending | pending | pending |

## Checkpoint log

Add dated entries: phase, implemented changes, paths/commit, verification command/results, exact screenshot paths, decisions and next unblocked work. Do not add credentials or private user data.

## Blockers / resume instructions

For each genuine blocker: affected ID/gate; command and exact error; what was tried; specific missing external permission, credential or dependency; safe local reproduction/setup command; independent work continued; where to resume. Never classify entire program blocked if other required phases can proceed. No claim of release readiness while core migration/authorization/browser validation is unverified.
