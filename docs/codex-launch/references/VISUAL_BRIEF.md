# Lumio — approved visual references
These six desktop reference images were rendered from the editable React/Remotion launch-film compositions. They represent the owner's approved direction, not screenshots of a running product or a source of production data. The surrounding film branding, "PRODUCT VISION" tag, cursor and caption are not part of the application shell.

## Priority: redesign, not new feature scope
Audit the actual frontend and compare each page to the attached reference. Rework layout, content hierarchy, spacing, proportions, colors and UI components, rather than only adding new screens. Preserve the existing routes, APIs, persistence and data. Do not copy fictional dates, names, balances, source citations, nutrition goals or email content into production.

Use the images as visual acceptance criteria:
- 01 Dashboard: compact horizontal sidebar; clear, generous header; full month grid and selected-day agenda within ONE calendar card; independent daily tasks checklist; four distinct fitness widgets; a contextual insight; separate Gmail, notes and documents cards.
- 02 Gmail: calm two-pane reader with list and clear selected message, provenance/attachment metadata, contextual Lumio action.
- 03 AI: readable chat, actual tool execution status, structured results, review and approval, contextual panel; no fabricated tool runs.
- 04 Documents: original sky-blue folder tiles, local navigation, grid/list, breadcrumbs, document preview and contextual RAG. Folder operations must use real supported services only.
- 05 Fitness: two featured cards with a large, simple illustrated water glass and full circular pie plate with fork and knife, actual goals and values; below, weight graph and workout.
- 06 Finance: compact summary row, a purposeful category-spending chart and recurring-cost area, an integrated assistant/research section. Production empty state should be elegant and truthful. When APIs are unavailable, one coherent onboarding/unavailable state is preferable to a wall of identical empty cards; preview realistic populated states only in isolated visual-test fixtures. Backend implementation is a separate task.

Apply the same visual language to all app pages, including Docs, Sheets, Notes, Settings, Calendar and Tasks. Match the light-theme references and intentionally adapt colors/contrast for dark mode. Create a responsive mobile layout rather than scaling the desktop. Keep original Lumio app branding and usable keyboard/touch controls.

## Acceptance
Compare actual screenshots at 1440/1920 desktop and 390 mobile in light and dark modes with the references. Make reviewable commits on the redesign branch. Validate real data behavior with supported APIs; use isolated fixture data only for testing. Report unavailable API dependencies separately. No merge, deployment, fake data, or backend changes in this visual-redesign phase.

## Source of the visuals
The `reference-source/` files are extracts from the owner-approved launch-film source. The CSS contains the visual spacing, colors and component proportions; the TSX files show layout and illustrative UI composition. Do **not** copy them wholesale into the product: they use Remotion frame timing and fictional demo data, not production behavior. Translate the visual design into the existing frontend components and APIs, using the established production stack and responsive layouts.

## Use with this consolidated implementation brief

The stills are distributed here as 1920 × 1080 JPEGs. Source extracts are renamed to `.txt` so they cannot be imported as application modules. The visual-only phase above was the original design handoff; the parent launch program now explicitly includes backend and persistence work. Follow [the feature brief](../03-FEATURES.md) for functionality and [the visual contract](../02-UI-UX.md) for visual review.
