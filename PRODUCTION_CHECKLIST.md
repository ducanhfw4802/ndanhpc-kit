# Production Release Checklist — NDANHPC Kit

Run all automated and manual gates before tagging a release or publishing to npm.

## 1. Automated Verification Gates

```bash
npm run generate:agents
npm run sync:platforms
npm run check:agents
npm run check:antigravity
npm run test:antigravity
npm run test:toolkit
python3 .agents/scripts/generate_manifest.py --check
python3 .agents/scripts/dependency_graph.py --check
python3 .agents/scripts/sync_platforms.py --check
```

## 2. Security & Integrity Gates

- [ ] No real secrets, API tokens, or credentials committed (`.agents/mcp_config.json` keeps placeholders only).
- [ ] `python3 .agents/skills/vulnerability-scanner/scripts/security_scan.py . --output summary --fail-on high` exits `0`.
- [ ] `python3 .agents/skills/vulnerability-scanner/scripts/dependency_analyzer.py .` reports no issues.
- [ ] `PreToolUse` safety hook blocks destructive root/disk commands and allows normal project cleanup.
- [ ] Integration sub-packages (`convert_excel`, `google_sheet`, `jira`) dependencies are reviewed before use (note: `xlsx@0.18.5` has known npm advisories for untrusted spreadsheets).

## 3. Packaging & Version Alignment

- [ ] `.agents/VERSION`, `package.json`, `web/package.json`, `web/data/manifest.json`, and `web/manifest.json` share the same CalVer release string.
- [ ] `npm run build:antigravity-plugin` succeeds and `dist/antigravity-plugin/PLUGIN_CONTENTS.json` is up to date.
- [ ] `npm pack --dry-run` contains no unintended cache files, secrets, or local scratch artifacts.

## 4. Hands-On Runtime Smoke Test

- [ ] Open the workspace in Google Antigravity and verify rules, skills, and slash workflows are discovered.
- [ ] Verify `AGENTS.md`, `CLAUDE.md`, `.claude/`, and `.cursor/rules/*.mdc` match `.agents/` (including `globs` in `design-rules.mdc`).
- [ ] Test installing into a clean temporary directory via `ndanhpc-kit init` and running `ndanhpc-kit doctor` in consumer-project mode.
