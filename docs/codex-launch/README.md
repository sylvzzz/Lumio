# Lumio — autonomous launch implementation

**Start here. One assignment, one complete delivery.** This is the owner's consolidated implementation brief: a genuinely useful AI-native personal workspace with the premium visual direction of Lumio's launch videos. This folder contains both product requirements and visual acceptance references. It is not a request for another plan, a prototype, a screenshot-only redesign, or a checklist of future promises.

## Single instruction to Codex

> Read this entire folder, the linked repository roadmap, and all applicable AGENTS.md files. Audit the current checkout, preserve existing work, and implement and verify the whole launch program autonomously. Continue through every unblocked phase without asking me for a new prompt after each phase. Maintain STATUS.md, make coherent commits, and resume from recorded evidence if context compacts. Use the actual reference images for visual acceptance. Stop only when every required deliverable has passed its acceptance criteria, or when all remaining work is genuinely blocked by a missing permission, credential or environment dependency. Carry out independent remaining work before reporting blockers. Do not merge or deploy without explicit permission.

## Read in order

1. [Execution protocol](01-EXECUTION.md) — branch/worktree handling, audit, autonomous work and checkpoints.
2. [UI/UX and visual contract](02-UI-UX.md) — implement the visual experience, including all six launch-film references.
3. [Feature delivery](03-FEATURES.md) — ordered end-to-end feature requirements: existing workspace, files, native editors, finance, research, connected apps, proactive assistant and GenUI.
4. [Architecture, security and privacy](04-ARCHITECTURE.md) — integration contracts, boundaries, migrations, safe operations.
5. [Acceptance and release gates](05-ACCEPTANCE.md) — real tests, screenshots and workflows; no build-only completion.
6. [STATUS.md](STATUS.md) — durable checklist and handoff; update as work progresses.

Read the existing [NEXT_FEATURES.md](../../NEXT_FEATURES.md), [Fitness roadmap and acceptance matrix](../ROADMAP.md), [project README](../../README.md), source and actual developer instructions. They remain applicable. This folder extends them; where they describe proposed or previously missing implementation, verify current code before taking action. The video references define visual intent; persisted data and tested API contracts define behavior. If a security rule conflicts with a visual mockup, implement the safe behavior.

## Visual target — actual launch-film reference stills

These are owner-approved design compositions, **not screenshots of the deployed app**. Names, dates, email content, metrics and balances are examples only. Reproduce the original Lumio design direction, not proprietary Apple, Notion, Linear or Finder interfaces. Do not include film captions, logos outside the product, demo badges, video cursor, fictional data, or motion-composition code in production.

| Area | Reference |
| --- | --- |
| Dashboard | [01 — Dashboard](references/01-Dashboard.jpg) |
| Gmail Inbox | [02 — Gmail Inbox](references/02-Gmail-Inbox.jpg) |
| Agent & Generative UI | [03 — Lumio AI](references/03-Lumio-AI.jpg) |
| Filesystem & grounded chat | [04 — Filesystem/RAG](references/04-Filesystem-RAG.jpg) |
| Fitness | [05 — Fitness](references/05-Fitness.jpg) |
| Finance | [06 — Finance](references/06-Finance.jpg) |

[Visual brief](references/VISUAL_BRIEF.md) and [film reference source](references/reference-source/) accompany the images. Source extracts are plain-text, illustrative React/CSS/Remotion fragments, not application dependencies. This is a separate implementation brief, not a video-production task.

## What success feels like

One workspace, one assistant. The user can connect apps, understand information, act on a request with approval, see the result as structured interactive UI, organize files, create/edit documents and spreadsheets, plan their day, track fitness and manage their money. The dashboard and every destination look intentionally designed as one product. Less managing. More you.

**Public beta billing rule (P0):** Lumio is strictly Bring Your Own Key (BYOK). Every user-owned AI call, including background jobs, must use that user's configured provider/key; no global environment/default key fallback. Manual non-AI features must remain usable without a key. See A04 and T13 for mandatory implementation and tests.

**Definition of done:** the real app works on desktop and mobile, in both languages and both themes; every required feature has stable API/state behavior and tests; actual screenshot comparisons show the visual direction is achieved; instructions allow maintainers to run and validate it. No fake availability, fake action results, dummy production values or hidden unfinished flows.
