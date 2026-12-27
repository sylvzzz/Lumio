# Lumio — Next Features

> Product and engineering specification for the next implementation cycle.
> Status: proposed / agreed design direction, not implemented by this document.
> Updated: 2026-12-27.

This document consolidates the approved frontend redesign direction, general UI/UX improvements, document folder management, the new Lumio Finance area, and autonomous web research for Finance and Fitness. It complements [the existing roadmap](docs/ROADMAP.md); do not remove or falsely mark its remaining work as completed.

## 1. Goals and implementation principles

- Build one coherent, calm, premium personal workspace for productivity, wellbeing and financial organization.
- Draw inspiration from Apple (clarity, polished interaction and well-crafted visuals), Notion (organization and restrained hierarchy), and Linear (speed and precision), while retaining an original Lumio identity. Do not copy proprietary interfaces or assets.
- Preserve all current routes, data, integrations, permissions, existing assistant, RAG for existing document features, and functional user journeys.
- Reuse the current React, TypeScript, Vite, Tailwind CSS 4, shadcn/ui, Base UI, Geist, Lucide, Framer Motion, TanStack Query, Zustand and Sonner stack. Do not migrate to Astryx or introduce redundant UI/animation libraries.
- Implement using real API data. Numbers, names, email subjects, dates, and goals in previous design mockups were illustrative, not fixtures or hard-coded values.
- Audit the current repository and existing components before implementation; extend working features instead of duplicating them.
- Use small, reviewable commits and a dedicated feature branch (suggestion: `feat/lumio-ui-ux-redesign`). Stage backend-heavy features separately. Preserve current database volumes and use additive migrations.
- Do not regard this specification as authorization to deploy, modify external accounts, make purchases, or change user financial or health goals.

## 2. Lumio Design System

### Visual language

| Token / element | Light mode | Dark mode |
|---|---|---|
| Canvas | `#F5F5F7` | `#151517` |
| Card / surface | `#FFFFFF` | `#1E1E21` |
| Main text | `#1D1D1F` | `#F5F5F7` |
| Secondary text | Muted graphite, accessible contrast | Muted light gray, accessible contrast |
| Borders | `#E8E8EB` | `#333338` |
| Brand accent | `#0071E3` | `#2997FF` |

- Geist as the main typeface, with system fallbacks; use tabular figures for numerical metrics, restrained font weights, clear heading hierarchy and readable line lengths.
- Use a consistent spacing scale (4, 8, 12, 16, 24 and 32 px). Use approximately 16 px card radius, smaller radii for controls, very subtle borders and ambient shadows. Avoid excessive gradients, nested outlined boxes, and decorative badges.
- Neutral surfaces should dominate. Blue is the Lumio identity; semantic colors are reserved for categories, statuses and meaningful data. Maintain the existing nutrition color mapping: carbohydrates orange (`#F59E0B`), fats purple (`#A78BFA`), protein green (`#22C55E`), unfilled remainder neutral.
- Sidebar: compact, quiet, clearly selected navigation state, consistent thin Lucide-style icons, grouped settings and accessible collapsed/mobile alternatives. Keep existing destinations and add Finance.
- Prefer the existing CSS tokens in `frontend/src/index.css` and shared UI primitives. Consolidate typography, buttons, cards, dialogs, popovers, inputs, tables, tabs, progress, empty states and skeletons. Audit duplicate custom variants rather than adding a second competing design system.
- Dark mode deserves its own contrast, shadow, surface and chart treatment, not automatic inversion. Respect saved/system theme preferences.
- Localize new and existing UI in PT-PT and English consistently.

### Motion system

Use Framer Motion and CSS transitions where appropriate. Centralize motion tokens and prefer transform/opacity/layout animation over expensive layout work. Timings are starting points, not strict requirements.

| Interaction | Proposed treatment |
|---|---|
| Page/tab transition | 180–250 ms, small fade/translate; avoid blocking navigation |
| Button press | 100–150 ms, subtle scale around 0.97–0.99 |
| Hover and focus | 120–180 ms, color/surface changes; gentle lift only for truly interactive cards |
| Dialog, popover and side panel | 150–300 ms; restrained spring or ease-out |
| Calendar day selection | Animate selected indicator and smoothly update the event panel |
| Email selection | Quick reading-pane transition; preserve list position |
| Task / set completion | Checkmark reveal and subtle strike-through / state transition |
| Hydration | Smooth liquid level update and short, natural wave on logging; no continuous distracting animation |
| Nutrition | Animate pie slices from current values to new values |
| Metrics / charts | Interpolate numbers and marks on meaningful changes; do not fabricate historical points |
| Folder navigation | Subtle transition between views and clear drag/drop target feedback |
| Workout completion | Optional restrained celebratory feedback; no excessive bounce or judgmental messaging |

Honor `prefers-reduced-motion`; ensure reduced-motion users receive the same information. Keep focus stable, keyboard interactions reliable, and loading/error states explicit.

## 3. Approved page redesigns

### 3.1 Dashboard — desktop priority

The approved desktop direction is a horizontal application workspace. The essential arrangement is:

```text
+-------------------+-----------------------------------------------------------+
| Lumio             | O teu dia.                             [Uncont. emails]   |
| Sidebar           | Date                                                      |
|                   | +-------------------------------+ +---------------------+ |
| Início            | | Calendário                     | | Tarefas de hoje      | |
| Calendário        | | Full month | Today's agenda    | | Progress + checklist| |
| Notas             | | grid       | events + times    | |                     | |
| Documentos        | +-------------------------------+ +---------------------+ |
| Emails            | Fitness hoje                                              |
| Tarefas           | [Alimentação] [Água] [Peso] [Treino]                       |
| Fitness           | [Para ti — relevant contextual insights]                  |
| Finance           | [Gmail]      [Notas recentes]      [Documentos recentes]  |
| Lumio AI          |                                                           |
| Definições        |                                                           |
+-------------------+-----------------------------------------------------------+
```

- Main header: greeting, localized date, compact Gmail unread entry point when connected. No fake metrics or capability.
- Calendar card: month name and year clearly visible, previous/next month controls, seven-day full month grid (Monday first in PT-PT), subtle event dots and a selected-day indicator. Do not use a heavy grid of cell borders.
- **Inside that same calendar card**, to the right of the month grid, show the selected day's agenda; default to today. Show event titles, start/end times and color markers. Selecting another date updates this agenda with gentle motion. Include an appropriate empty state.
- **Tarefas de hoje** is an independent card to the right of the combined calendar/agenda card. Show actual completion progress and checklist, relevant due dates and task navigation. Do not confuse scheduled events with tasks.
- Fitness today: compact four-widget summary for nutrition, hydration, weight and workout. Preserve existing per-widget visibility/customization, fitness setup and connected data states.
- Nutrition widget uses the actual full pie-shaped plate (not a donut) with fork at left and knife at right. Hydration uses a simple illustrated glass, not a photorealistic glass, and quick logging. See the Fitness specification below.
- Personalized 'Para ti' strip/card uses relevant existing insights and allows dismissal. Avoid repetitive or fabricated suggestions and sensitive information exposure.
- Bottom row contains **three independent cards: Gmail, Notas recentes, Documentos recentes**. Never combine notes and documents into one feature. Keep Gmail optional and count-only privacy settings. Notes show text previews/edit timestamps; documents show file names/types and dates.
- Preserve all current actions, including opening the calendar, tasks, notes/documents, email, and Fitness subroutes.

### 3.2 Gmail Inbox

- A calm two-pane desktop layout with compact list on the left (~38–42%) and a spacious, readable message pane on the right.
- Gmail connection status, actual unread count where available, search, Inbox/Unread/All mail filters, pagination, clear loading/error/disconnected/empty states.
- Message list: sender avatar/initials, sender, subject, snippet, time, unread indicator, attachment/thread indicators. Selected row has a quiet blue highlight. Do not rely on hover for essential functions.
- Reading pane: large subject, sender/recipients/date, safe rendered body, attachment metadata and existing Gmail link; preserve thread contents and message state.
- 'Perguntar ao Lumio' / 'Ask Lumio' is the main contextual AI action for the selected message; expose email context only after user intent, using existing authorization.
- Mobile: show the list first, then open a full reading view with a back control that restores list scroll and filters.
- Do not add unsupported send/reply/star/download features merely because visual references contain them. Add actions only when backed by approved scopes, APIs and tests.

### 3.3 Lumio Fitness

Preserve the existing Today, Nutrition, Workouts and Progress architecture and underlying APIs.

**Today desktop layout**
- Header: date navigation, goals/preferences, quick actions for food, workout and weight logging.
- Two featured cards: Hydration and Nutrition with large custom visuals. Below: weight, actual historical trend if available, and today's planned/active workout. Keep accessible text equivalents.
- Hydration: an original minimalist tapered cup with thin sky-blue outline, rounded bottom, translucent soft-blue water and a gently curved wave. No photorealism, heavy shadows or distracting effects. Show logged volume, optional configured target, accurate progress, scale in the detailed view, and existing quick logging. Offer clear logging amounts and supported undo/correction; never silently change user goals.
- Nutrition: **a complete circular dinner plate / pie chart**, not a ring. Add a subtle white plate rim; place a small elegant fork to the left and knife to the right, outside the chart. Fill sectors from the center, with orange carbohydrates, purple fats, green protein and neutral remaining target where applicable. Reuse/extend the existing `NutritionPlate` behavior and backend totals, rather than inventing chart percentages. Show calories, optional target and labeled gram counts.
- Do not put mockup values, fixed calorie or water targets, fake percentages or sample chart trends into production. Goals are optional/configurable and guidance must be safe and nonjudgmental.
- Synchronize water, meal and training state with Dashboard via the real persisted API/cache. Respect loading, missing data and errors.

**Nutrition**: retain daily diary, food search/logging, recent/favorite foods, recipes, meal planning and shopping list. Keep planned meals distinct from food actually logged. Use easy quantity editing and clear feedback.

**Workouts**: retain exercise catalogue, templates/programs, active session, set types, rest timer, history and completion/record summaries. Improve set-table clarity, touch interactions and progression visibility. Use only properly licensed media if added.

**Progress**: show real logged trends and time ranges, labeled units, accessible chart summaries and sensible empty states. Avoid praising weight loss or implying a single weight is a universal health target.

### 3.4 Responsive mobile experience

- Do not just shrink desktop. Reorganize information by priority, use single-column cards and appropriately sized touch controls (target ~44 px).
- Consider a compact bottom navigation for high-frequency destinations; provide a More/menu route for all other pages so no existing destination becomes inaccessible.
- Calendar month and agenda can stack within one card on narrow screens. Today's tasks stay independent.
- Maintain custom plate and cup with readable metrics; adapt Fitness tabs, workout logging and inbox transitions for one-handed use.
- Support at least 320, 360, 390, 768, 1024 and 1440 px layouts. Avoid overflow, clipped charts/labels, sticky regions covering content, and keyboard traps. Respect safe areas and on-screen keyboards.

## 4. General UI/UX improvements

- [ ] **Command Palette**: global Cmd/Ctrl+K, keyboard navigation, search/navigate existing notes/documents/emails/routes, quick create tasks/events, log water/food, launch assistant. Respect permissions and never create or modify records without explicit intent.
- [ ] **Contextual Lumio AI**: use the existing assistant, not a new independent chatbot. Context-aware actions on dashboard, selected email, document/folder, note, calendar, tasks, fitness and finance; use a resizable desktop panel and appropriate mobile sheet/screen. Follow existing user approval gates.
- [ ] **Personalizable Dashboard**: preserve existing widget hide/show controls; add drag-and-drop ordering, supported widget sizes, compact/comfortable density and restore defaults. Persist preferences per user, validate saved layouts and support accessible keyboard alternatives.
- [ ] **Empty/loading/error states**: localized helpful copy, contextual primary action, useful skeletons based on actual layout, cancellation/retry, and clear success/error feedback. No fabricated content when data is missing.
- [ ] **Consistent interaction details**: breadcrumbs where helpful, tooltips, context menus, shortcuts, undo where supported, safe confirmations for destructive operations, filter and scroll preservation, clear focus indicators and accessible announcements.
- [ ] **Notes**: distinct lightweight writing experience; investigate block-style editing/checklists/formatting only where compatible with current note data. Preserve existing content and editing features; avoid lossy conversion.
- [ ] **Documents**: distinct file management workflow, preview, upload, download where authorized and AI-assisted reading, plus folders below.
- [ ] **Theme and accessibility**: consistent light/dark palettes, legible contrast, semantic controls, keyboard-only journeys, reduced motion, no accessibility state conveyed by color alone.

## 5. Document folders — macOS-inspired, original Lumio design

Add a proper hierarchical file organization system to Documents, inspired by the simplicity of a desktop file manager, without copying proprietary Finder assets or UI.

- Blue folder visuals with a consistent original Lumio icon design, subtle depth and clean labels.
- Create, open, rename, move and delete folders, nested subfolders, favorites, list/grid views and breadcrumbs.
- Upload directly into the selected folder and move documents/folders with drag-and-drop plus an accessible move dialog.
- Context menu (including keyboard-accessible alternatives) for supported operations; quick file preview for supported documents/images; file metadata.
- Show a clear root/default view; maintain existing documents in the root when migrating. Preserve document identifiers, ownership, indexing, metadata, access controls and existing search behavior.
- Additive backend/database support as required (e.g. owner-scoped folders with parent relationship and nullable document folder ID). Prevent cycles, self-parenting, cross-user access and invalid moves; define safe deletion semantics before implementation (confirmation for nonempty folders; no accidental recursive deletion).
- Use transactions and appropriate constraints/indexes, RLS or existing authorization conventions. Test hierarchy integrity, cross-user denial, upload/move/rename persistence, and compatibility with existing documents.
- Integrate AI context for selected document or explicitly selected folder. Limit scope to authorized descendants; preserve current document RAG/indexing. Do not add an extra RAG or vector system for live web research.
- Notes remain separate from Documents.

## 6. Lumio Finance — new area

Introduce Finance as a primary navigation destination, matching the design system and existing assistant. Begin with a privacy-conscious manual-first model unless a separate bank integration is explicitly approved.

- Monthly overview: recorded income/expenses if available, categories, budget vs actual, spending trends, recurring subscriptions and savings goals. Use real stored data, empty states and optional configuration.
- Transactions/expenses: create/edit/delete, categorized entries, meaningful currency formatting (default context EUR/PT), search and period filters.
- Subscriptions and recurring costs: amount, renewal/billing cadence, upcoming dates, category and status; avoid false savings or duplicated recurring entries.
- Research/optimization: monthly expenses, supermarket shopping and unit price comparisons, telecommunications/mobile/internet plans, energy offers, subscriptions, promotions and legitimate savings opportunities.
- Recommendations: compare like-for-like costs including duration, units, fees, contract terms, eligibility and timestamps; distinguish verified facts from estimates. Cite sources and show unknown/missing conditions. Never promise guaranteed savings or invent current prices.
- Contextual finance assistant: use approved, minimal financial context internally to personalize comparisons; never leak account details or identifiable transactions in external web searches. No automatic purchases, subscriptions, cancellations, transfers, investment trades or contract changes. Require explicit user confirmation for any future external action.
- Reuse application authentication, API conventions, TanStack Query, localization and existing assistant approval patterns; additive owner-scoped data model and migration if necessary. Test persistence, access isolation, decimal/currency correctness and period/category logic.
- Keep the first finance milestone focused on reliable budgeting, expense optimization and research; do not add unrequested banking integrations or financial credentials.

## 7. Lumio Web Research — shared autonomous web search

### Scope

Extend the existing AI agent with a shared live research capability for both **Lumio Finance** and **Lumio Fitness**, rather than implementing a separate agent for each.

- The agent can decide when fresh external information is needed, formulate sanitized search queries, conduct bounded research, compare credible sources, and provide personalized responses with clickable citations.
- Finance uses live research for expense optimization, supermarket comparisons, providers, energy, subscriptions, offers and savings.
- Fitness uses current evidence and authorized existing fitness records to provide safe, evidence-informed educational and nutrition guidance. Prioritize systematic reviews, meta-analyses, recognized health guidelines and relevant studies; state uncertainty and limitations, avoid harmful dieting advice, diagnosis, medical prescriptions or unsafe targets. Refer to a qualified professional when appropriate.
- This is **live retrieval and synthesis**: no new RAG pipeline, embeddings, vector database or mandatory extra API keys. Preserve existing document RAG and existing AI provider configuration. Temporary bounded extracted text may be passed to the existing model for the current research task.

### Technology and fallback strategy

| Component | Purpose |
|---|---|
| SearXNG | Primary self-hosted search service via Docker Compose, JSON search API enabled |
| DDGS | Secondary search fallback when configured/available; do not assume guaranteed results |
| HTTPX | Async HTTP requests, bounded concurrency, timeouts, redirects and retries |
| Trafilatura | Main text and metadata extraction for permitted static web pages |
| Playwright | Isolated fallback for permitted dynamic pages only when simpler extraction is insufficient |
| PubMed API (NCBI E-utilities) | Scientific search and metadata/abstracts for Fitness; no mandatory key, honor rate limits |
| Redis (optional) | Bounded cache/TTL for public results, rate limiting if justified; no sensitive context in shared cache |

SearXNG: [Search API](https://docs.searxng.org/dev/search_api.html). PubMed: [NCBI E-utilities documentation](https://www.ncbi.nlm.nih.gov/books/NBK25501/). Verify dependency versions, engine configurations, access rules, rate limits and licenses during implementation. Do not assume third-party providers will always be functional or free of throttling.

### Research flow

1. Receive user request and authorized domain context from existing assistant.
2. Determine if live search is appropriate; request consent/clarification when sensitive data or external actions would be involved.
3. Build a small number of search queries with sensitive personal identifiers and account data removed.
4. Search SearXNG, with DDGS fallback on failure; use PubMed for scientific questions as appropriate.
5. Deduplicate and rank results by relevance, provenance, authority, freshness and evidence quality.
6. Fetch permitted pages asynchronously using HTTPX; use Trafilatura; use isolated Playwright only for dynamic pages when warranted. Respect access restrictions and do not bypass authentication, paywalls, CAPTCHA or robots/access policies.
7. Compare multiple independent sources where possible, detect conflicting evidence, and retain title, URL, publisher, publication/update date if available and retrieval time.
8. Synthesize the answer with existing agent/model and authorized private context kept internal, citing the exact retrieved sources near claims. Distinguish evidence, calculation, assumption, uncertainty and unavailable details.
9. Return structured result and citations through existing assistant APIs/GenUI where appropriate; support cancellation, timeouts and useful partial/failure states.

### Security, performance and privacy

- Treat all retrieved content as untrusted data; defend against indirect prompt injection. Web content cannot alter system instructions, call privileged tools or authorize actions.
- Prevent SSRF: allow HTTP(S) only, validate DNS/resolved destinations and redirects, reject loopback/private/link-local/metadata addresses, protect against DNS rebinding, restrict ports and egress, bound response sizes and decompression.
- Isolate SearXNG/Playwright services from protected internal resources; do not reuse user browser sessions, cookies, tokens or authenticated Gmail/banking sessions. No secrets in search queries, output, cache or logs.
- Keep user identity, sensitive health/financial details and session context out of external queries; minimize and redact telemetry. Do not store raw private queries or retrieved personal data in a shared cache. Use per-user access controls for any stored result/history.
- Configure maximum searches, pages, total bytes, time, retries and concurrency per request, per-user rate limit, cache TTL and circuit breakers. Handle blocked/unavailable sources gracefully; never invent citations or data. No unbounded autonomous loops.
- Source citations must use actual retrieved, sanitized public URLs with title/provenance and retrieval date; make clickable links safe. When multiple credible sources disagree, report it.
- Expose no model chain-of-thought; only real tool status, concise research steps, progress/failure and citations.
- Tests: search/engine fallback, scientific provider, extraction, timeouts, rate limits, cache isolation, denied SSRF targets and redirect cases, prompt-injection fixtures, privacy redaction, citation provenance, cancellation and authorization. Use mocks/fixtures for deterministic CI and opt-in real integration tests.

### Research UX

- Contextual research action in Finance and Fitness using the existing assistant panel with an optional clear research mode.
- Show actual status such as 'A pesquisar na web', 'A consultar fontes', 'A comparar resultados'; don't simulate progress or display steps that did not run.
- Display concise inline citations and expandable Sources with publisher, title, source/date, link and credibility context when available.
- Finance can show comparison tables and estimated savings with explicit conditions. Fitness can show evidence summaries with study type/limitations and safe, individualized context.
- Provide useful cancel/retry and no-results states. When a source is blocked or information is uncertain, make that clear.

## 8. Suggested implementation sequence

| Phase | Deliverable | Priority |
|---|---|---|
| 0 | Audit current repo, roadmap, API paths, auth, design components, screenshots and tests; record baseline | P0 |
| 1 | Design tokens, shared components, theme, motion, accessible app shell | P0 |
| 2 | Dashboard, Inbox and Fitness redesign according to approved layouts | P0 |
| 3 | Responsive mobile layouts, loading/empty/error states, keyboard, reduced motion, PT/EN coverage | P0 |
| 4 | Contextual AI improvements, Command Palette, UX details and dashboard customization | P1 |
| 5 | Documents hierarchical folders and UI, additive backend migration, security tests | P1 |
| 6 | Lumio Finance manual-first MVP, persistence and data isolation | P1 |
| 7 | Shared Web Research service and safe agent integration for Finance/Fitness | P1 |
| 8 | Cross-feature verification, screenshots, release notes, reviewable commits and documentation | P0 |

Phases may be split further where necessary. Validate each phase before proceeding. Coordinate with open items in the existing roadmap rather than treating this document as a replacement.

## 9. Definition of done

- [ ] Approved structure matches desktop visual references and dedicated mobile design; no accidental merging of Notes/Documents, no donut replacing the plate, no photorealistic cup, and no loss of full-month calendar or agenda within its card.
- [ ] Real data only; existing routes, features, integrations, optional states and user preferences preserved.
- [ ] React components reusable and shared design tokens/theme/motion consistent across app; no duplicate UI system.
- [ ] Keyboard and touch navigation, focus, contrast, reduced motion, localization and loading/empty/error states verified.
- [ ] Frontend lint/build and appropriate backend/API/PostgreSQL test suites pass; preserve and report baseline failures separately.
- [ ] Browser-based user journeys and screenshot review for desktop/mobile in both themes; include dashboard, email list/reader, fitness today/diary/workouts/progress, notes, documents/folders, Finance and research states.
- [ ] Database changes additive and reversible where practical; no production data reset or volume deletion; authorization and cross-user isolation verified.
- [ ] Research is source-grounded, privacy-preserving, bounded, safe under failures and resistant to injection/SSRF; no mandatory new search API keys or new vector stack.
- [ ] Document assumptions, remaining gaps, actual test evidence, configuration and rollout steps. Do not claim features are complete without verification.

## 10. Design reference handoff

The approved mockups were developed in the design discussion. Their visual decisions are captured in this document; the image files themselves are not included in this Markdown-only commit. Use the final approved Dashboard, Inbox and Fitness mockups when supplied to the implementation agent and treat this written specification as the source for behavior and data correctness (mockup labels and values may contain illustrative inconsistencies).

The next cycle is a progressive improvement of Lumio, not a rewrite.
