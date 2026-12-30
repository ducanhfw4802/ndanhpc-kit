#!/usr/bin/env python3
"""Synchronize Web Portal manifests and EMBEDDED_DATA from .agents/.

Updates:
  web/data/manifest.json
  web/manifest.json
  web/app.js (const EMBEDDED_DATA = {...};)

Usage:
  python3 .agents/scripts/sync_web_manifest.py [--check]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

from component_registry import build_manifest, load_frontmatter, normalize_list


def _load_existing_web_manifest(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        return json.loads(path.read_text("utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def _index_by_id(items: object) -> dict[str, dict[str, Any]]:
    if isinstance(items, list):
        return {str(item.get("id", item.get("name", ""))): dict(item) for item in items if isinstance(item, dict)}
    return {}


def _first_heading(path: Path) -> str:
    text = path.read_text("utf-8", errors="replace")
    match = re.search(r"^#\s+(.+)$", text, re.MULTILINE)
    return match.group(1).strip() if match else ""


def build_web_manifest(root: Path) -> dict[str, Any]:
    agents_dir = root / ".agents"
    source = build_manifest(agents_dir)
    existing = _load_existing_web_manifest(root / "web" / "data" / "manifest.json")

    prev_agents = _index_by_id(existing.get("agents"))
    prev_skills = _index_by_id(existing.get("skills"))
    prev_workflows = _index_by_id(existing.get("workflows"))
    prev_rules = _index_by_id(existing.get("rules"))

    agents = []
    for agent_id, info in sorted(source["agents"].items()):
        path = agents_dir / info["path"]
        meta = load_frontmatter(path)
        prev = prev_agents.get(agent_id, {})
        agents.append({
            "id": agent_id,
            "name": agent_id,
            "title": prev.get("title") or _first_heading(path) or agent_id,
            "description": str(meta.get("description", "")).strip(),
            "version": info["version"],
            "model": info["model"],
            "tools": info["tools"],
            "skills": sorted(info["requires"]["skills"].keys()),
            "path": info["path"],
            "category": prev.get("category", "Specialist Engineering"),
        })

    skills = []
    for skill_id, info in sorted(source["skills"].items()):
        path = agents_dir / info["path"]
        meta = load_frontmatter(path)
        prev = prev_skills.get(skill_id, {})
        skills.append({
            "id": skill_id,
            "name": skill_id,
            "description": str(meta.get("description", "")).strip(),
            "version": info["version"],
            "allowedTools": info["allowedTools"],
            "scripts": info["scripts"],
            "path": info["path"],
            "category": prev.get("category", "Other"),
        })

    workflows = []
    for wf_id, info in sorted(source["workflows"].items()):
        path = agents_dir / info["path"]
        meta = load_frontmatter(path)
        prev = prev_workflows.get(wf_id, {})
        entry: dict[str, Any] = {
            "id": wf_id,
            "name": prev.get("name") or f"/{wf_id}",
            "description": str(meta.get("description", "")).strip(),
            "version": info["version"],
            "requires": info["requires"],
            "artifactOutputs": info["artifactOutputs"],
            "path": info["path"],
        }
        if "category" in prev:
            entry["category"] = prev["category"]
        workflows.append(entry)

    rules = []
    for rule_id, info in sorted(source["rules"].items()):
        path = agents_dir / info["path"]
        meta = load_frontmatter(path)
        prev = prev_rules.get(rule_id, {})
        desc = str(meta.get("description", "")).strip() or prev.get("description", "")
        entry = {
            "id": rule_id,
            "name": rule_id,
            "description": desc,
            "version": info["version"],
            "priority": info["priority"],
            "trigger": info["trigger"],
            "path": info["path"],
        }
        if "category" in prev:
            entry["category"] = prev["category"]
        rules.append(entry)

    result: dict[str, Any] = {
        "kitVersion": source["kitVersion"],
        "schemaVersion": source["schemaVersion"],
        "counts": {
            "agents": len(agents),
            "skills": len(skills),
            "workflows": len(workflows),
            "rules": len(rules),
        },
        "agents": agents,
        "skills": skills,
        "workflows": workflows,
        "rules": rules,
        "contracts": source["contracts"],
    }
    return result


def replace_embedded_data(app_js_text: str, web_manifest: dict[str, Any]) -> str:
    serialized = json.dumps(web_manifest, indent=2, ensure_ascii=False)
    pattern = re.compile(r"(const EMBEDDED_DATA = )\{.*?\n\};", re.DOTALL)
    if not pattern.search(app_js_text):
        raise ValueError("Could not locate 'const EMBEDDED_DATA = {...};' in web/app.js")
    return pattern.sub(lambda m: f"{m.group(1)}{serialized};", app_js_text, count=1)


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync Web Portal manifests from .agents/")
    parser.add_argument("--root", default=None, help="Repository root directory")
    parser.add_argument("--check", action="store_true", help="Exit 1 if web portal files are stale")
    args = parser.parse_args()

    root = Path(args.root).resolve() if args.root else Path(__file__).resolve().parents[2]
    web_manifest = build_web_manifest(root)
    manifest_text = json.dumps(web_manifest, indent=2, ensure_ascii=False) + "\n"

    data_manifest_path = root / "web" / "data" / "manifest.json"
    root_manifest_path = root / "web" / "manifest.json"
    app_js_path = root / "web" / "app.js"

    updated_app_js = replace_embedded_data(app_js_path.read_text("utf-8"), web_manifest)

    targets = [
        (data_manifest_path, manifest_text),
        (root_manifest_path, manifest_text),
        (app_js_path, updated_app_js),
    ]

    if args.check:
        stale = [
            path for path, expected in targets
            if not path.is_file() or path.read_text("utf-8") != expected
        ]
        for path in stale:
            print(f"stale: {path.relative_to(root)}")
        return 1 if stale else 0

    for path, content in targets:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, "utf-8")
    print("Synced web/data/manifest.json, web/manifest.json, and EMBEDDED_DATA in web/app.js")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
