# Lumio Desktop — delivery status

This is a documentation-only handoff. No desktop app, MCP server/client or new tools are implemented by this folder. Verify actual checkout and existing work, then update this file during implementation.

| Phase | Status | Evidence / next action |
| --- | --- | --- |
| D00 Audit and scope | pending | Read existing launch playbook and actual code |
| D01 Tauri and separate Cloud/local UI | pending | Audit shared frontend/native setup |
| D02 Secure local Filesystem | pending | Implement grant broker and actual file flows |
| D03 Desktop agent + local RAG + BYOK | pending | Reuse existing runtime where practical |
| D04 MCP client and real starter connector | pending | Validate protocol/SDK and trust policy |
| D05 Everyday workflows and optional tray | pending | Native actions, GenUI, reminders |
| D05a Lumio Voice — local STT/TTS | pending | Follow 05-VOICE.md, test actual native audio in Windows and Linux |
| D06 Windows/Linux packaging and tests | pending | Actual runtime and security validation |

Platforms: Windows and Linux are requested. macOS is explicitly not required/tested. Keep local/cloud data separate, no automatic sync or whole-disk access. User explicitly does not want computer vision or simulated computer control; arbitrary terminal execution is excluded from this milestone. Optional background/system tray proposed off by default. Provider APIs external only with user's own key and explicit scope/disclosure. No shared fallback.

For each phase list implementation paths, commits, automated tests with commands/pass-fail-skip, actual OS used, screenshots, app behavior, security/privacy findings, decisions and exact remaining blockers. Preserve current cloud work; independent desktop milestone. No release publication/deployment or unapproved third-party MCP installation.
