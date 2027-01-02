# 01 — Execution protocol

## 0. Start with the actual checkout

The remote main inspected when this guide was authored was 5fc70dcddf4287e759a6a181c3c655b70e61ee09. The owner previously worked with a more advanced local branch (`silva` and/or `codex/frontend-redesign`). Do not assume remote main contains the local work. Never reset, replace or discard that work to match a remote baseline.

Run `git status --short`, `git branch --show-current`, `git log -10 --oneline` and inspect the staged, unstaged and untracked work; read applicable AGENTS.md and actual manifests, APIs, migrations, CI scripts and existing tests. Locate any existing `docs/FRONTEND_REDESIGN_STATUS.md`, test archive/patch or prior phase status. Prefer the owner's active development branch; if starting from a clean baseline use a dedicated implementation branch. Preserve any unrelated changes, never force-push, never rewrite history, never switch branches when it risks losing work. If the owner has local pending edits integrate the guide without overwriting them, and avoid duplicating existing implementation.

### Reported prior work (evidence to reconcile, not assumptions)

The owner's prior progress reports describe the following on a local branch:
- dashboard calendar+agenda, tasks, fitness plate/cup, custom widgets; global shell/palette, responsive assistant; Inbox and Filesystem polishing;
- filesystem lifecycle including nested folders, default Documents/Images/Archives, uploads into folders, native drag/drop, favorites, recent access, rename, copy, move, trash and restore, search/citations; approval-gated agent file mutations; migrations 022–024 reported;
- persistent Docs/Sheets (Tiptap/FortuneSheet), autosave with revision checks, history, agent proposals, CSV/XLSX import/export and charts; previously a large lazy Sheets chunk;
- Finance manual-first accounts, transactions, transfers, categories, budgets, goals, recurring costs, subscriptions, mapped CSV/XLSX import, RLS, Decimal calculations, approval-gated tools.
- Major verification gaps: PostgreSQL runner blocked by temporary Unix socket restrictions, Chromium lacked libnspr4/libnss3, Vite socket EPERM, Docker/access restrictions, npm audit blocked by network and Git index read-only. Visual fixture suite reportedly exists but screenshots and authenticated browser workflows were not verified during those cycles.

Validate each claim against source, migrations, tests and actual application. Existing working features are to be improved/tested, not reimplemented. If absent, implement. Mark a phase complete only with evidence from this checkout.

## 1. Autonomous workflow

1. Create a baseline matrix in STATUS.md: feature ID, present/partial/missing, code/API/migration, tests, screenshot evidence, blockers. Read the six actual stills and inspect the film reference CSS/TSX; capture before shots in a safe test account or fixtures if possible.
2. Map existing services and components. Create a small dependency-aware execution sequence from 03-FEATURES.md, using actual migration numbers and established abstractions. Prefer incremental vertical slices (schema + API + frontend + agent + tests) rather than placeholder routes. The UI and functionality are equally important; do not postpone the whole visual pass to a vague future task.
3. For each phase: audit gaps, implement real behavior, validate tests and visual output, fix failures, record commands/results and commit a coherent slice. Keep onward progress without asking for approval of ordinary engineering decisions. Update docs whenever actual behavior changes.
4. Continue every independent task if an environment-specific test or provider is unavailable. Try supported alternatives: existing configured test URL, project runner, Compose test profile or authorized local browser. Do not install system packages with elevated permissions or bypass sandbox/access restrictions. Record the exact command, error, expected prerequisite, and one reproducible follow-up command; *not run* is not *passed*. Mocked tests never substitute for an authenticated live integration.
5. Maintain STATUS.md after every milestone and before context compaction. When resuming, read it and git history; verify claims, then take the first unblocked incomplete task. Do not ask the owner to keep forwarding summaries or reissue the next prompt. Continue through all phases and final review.
6. Make reviewable commits on the working branch if Git is writable; no automatic main merge, deploy, external publication or destructive operation. If Git cannot write, keep all changes in the workspace, record exact modified/new files, and create a transferable patch **and** archive that includes untracked files (exclude credentials/dependencies/private data); explain recovery without claiming a commit. Never bypass the index permission.
7. At final delivery, report full acceptance matrix, commit hashes, migrated schema status, screenshot links/locations, tests/results, known limitations and minimal operator setup. If external credentials are missing, provide implementation and deterministic tests, document how user can configure and verify the integration, and clearly distinguish blocked live validation. Do not label it generally available until verified. No hidden unfinished pages.

## 2. Scope priorities and decisions

- P0: preserve existing features, data/schema safety, authenticated verification and graceful failures; visual redesign of core screens and complete responsiveness/accessibility. Fix production regressions first.
- P1 required: filesystem/editor persistence/assistant, Finance, shared research, connected apps, proactive workflows, typed GenUI and user-governed memory, existing Fitness roadmap gaps.
- P2 polish: delightful but restrained motion, shortcuts, refined layout and state coverage; performance and cleanup. Deliver these as part of phase review, not as optional future promises.
- Keep main stack and existing architecture. Adopt small, maintained, licensed libraries only for a clear benefit; audit transitive deps, security and bundle cost. No second design system or new AI provider requirement. Document significant tradeoffs.
- Do not invent bank connections, purchases, trades, paid services, autonomous medical advice, arbitrary targets, universal agent permissions, OS-level control, or external actions outside the approved integrations. No mandatory new AI/search API keys. Provider OAuth setup is separate from LLM credentials and must be user-controlled.
- A real blocker requires missing authorization, required external account/admin credential, inaccessible test infrastructure or irreconcilable existing user change; not unclear colors, library choice, generic engineering complexity, runtime error, context compression or a long task. Make reversible, safe decisions and record them. Ask only the minimal missing decision when absolutely necessary. Never require prompts for each phase.
