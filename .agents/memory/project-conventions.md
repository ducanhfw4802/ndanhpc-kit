---
type: project
created: 2026-05-25
updated: 2026-10-10
---

# Project Conventions

## Git Workflow
- Always create a new dedicated branch for major code changes.
- Branch name format should follow: `feature/[task-slug]` or `fix/[bug-slug]`.

## Supported AI platforms (NDANHPC Kit)
- Primary: Gemini CLI and Google Antigravity (`.agents/` is the source of truth).
- Secondary (since 2026-11-13, user-approved): Claude Code, Codex, Cursor via `npm run sync:platforms` (`.agents/scripts/sync_platforms.py`), which generates AGENTS.md, CLAUDE.md, .claude/ symlinks and .cursor/rules/*.mdc.
- Do not claim support for other assistants (Copilot, Windsurf, ...) unless the user expands scope.
