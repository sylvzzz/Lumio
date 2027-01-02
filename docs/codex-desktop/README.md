# Lumio Desktop — local AI agent and everyday MCP tools

**Implementation brief — separate from the current cloud launch program.** Read [the cloud launch playbook](../codex-launch/README.md), [NEXT_FEATURES](../../NEXT_FEATURES.md), actual code and applicable AGENTS.md first. Complete/stabilize the existing launch work; do not derail it or reimplement Lumio's cloud agent in a competing UI. This is a new desktop milestone.

## Owner-approved direction
- Windows and Linux first. No macOS implementation/verification claim: the owner cannot test it. Use a portable architecture that may support macOS later.
- An installable premium desktop Lumio application using the existing React design, with **Lumio Cloud** and **This Computer / Este computador** as clearly separate spaces. No automatic backup, synchronization, mirroring or merging local files into the cloud.
- An actual local agent runtime capable of everyday useful actions on authorized files and through MCP servers connected to local applications. The desktop agent is not merely the existing web chatbot in a WebView. Keep the existing cloud agent independent; reuse its orchestration, typed tool schemas, approvals and GenUI where practical.
- Local read/search/RAG, file creation and basic useful file operations; local MCP integrations, including explicitly selected applications and projects. No camera, screenshots, OCR-driven control of the desktop, computer vision, simulated mouse/keyboard, remote computer-control or unrestricted shell/terminal.
- Native reminders/notifications and optional system tray behavior: staying active when the window is closed must be opt-in, visible, easy to pause/quit, and never enable background file reads/MCP calls by default. This is a proposed safe default, not a requirement to keep the agent running when closed.
- **Lumio Voice:** push-to-talk speech-to-text, editable transcript, normal local agent workflow and natural spoken reply via local text-to-speech. No mandatory speech API key, always-listening microphone or background recording. See the [voice brief](05-VOICE.md).
- Strict BYOK: user's own provider key for cloud *and* desktop inference. Never fall back to a server, shared, other-user or bundled key; keep desktop credentials in the OS credential store. The local agent can use external AI APIs with explicit user consent; it does not imply a locally hosted LLM or fully offline inference.

## Read and execute in order

1. [01-PRODUCT-UX.md](01-PRODUCT-UX.md) — experience, navigation, local agent/MCP settings and concrete workflows.
2. [02-ARCHITECTURE.md](02-ARCHITECTURE.md) — Tauri, local agent process, storage and data separation.
3. [03-TOOLS-MCP.md](03-TOOLS-MCP.md) — tool contracts, MCP integration and practical starter workflows.
4. [04-DELIVERY-ACCEPTANCE.md](04-DELIVERY-ACCEPTANCE.md) — implementation sequence, testing, security and distribution.
5. [05-VOICE.md](05-VOICE.md) — local speech input, spoken responses and audio privacy.
6. [STATUS.md](STATUS.md) — progress, evidence and resume.

## Single future instruction to Codex
> Read every file in docs/codex-desktop and the existing launch requirements, inspect the actual development branch, and implement the complete desktop milestone autonomously. Preserve the web app, cloud data and development work. Verify locally on Windows and Linux where available. Continue independent work rather than asking for phase-by-phase prompts; maintain STATUS.md and report only genuine external blockers. Do not merge, deploy, publish releases or install untrusted MCP servers without permission.

The goal is not another chatbot. It is an assistant people genuinely use to save time on their computer, with a coherent Lumio experience, easy permission management, trusted tools, and actual execution results.
