---
name: virtual-pm-contributor
description: Capture source-linked project work for a Virtual PM or Workloop pilot from a local Git repository, and build local pod and personal update previews. Use when a contributor wants their project activity recorded or reviewed; this skill does not publish sites or grant access.
---

# Virtual PM Contributor

This is the contributor-facing part of Virtual PM. A contributor installs this one skill in Codex or Claude Code. The AdaCities publishing skill belongs to a trusted publisher, not every teammate. The central Confluence and page updater is a separate worker, not another contributor install.

## When working in a project

1. Find the project repository and any existing Workloop plan. Do not replace a real plan with a starter or assume a repository is a pod.
2. Run `node <skill-folder>/scripts/cli.mjs init` from the repository only if this project has no contributor configuration. It detects the local Git name, email and origin without a setup wizard and writes a local configuration. Inspect the inferred identity and project before treating them as correct. Git metadata is not company authentication.
3. If the project has a task map, use only mappings backed by the actual plan and paths. Leave unrecognised changes held. For the older branch-push Workloop workflow, follow the existing [Workloop setup guide](https://amitdialpad.github.io/virtual-pm/agent-setup.md) and verify its installed files and GitHub Actions result. Installing this skill alone does not silently install that workflow or grant repository write access.
4. After meaningful work, run `node <skill-folder>/scripts/cli.mjs inspect [project.json]`, then `node <skill-folder>/scripts/cli.mjs build [project.json]`. Inspect the local pod and personal pages plus `confluence-update.html`. The build reads registered sources and never writes to Confluence, Jira, GitHub or AdaCities.
5. Show the source and actual status. A commit can show **Working**; it cannot show **Done**, release or QA success. A local document without verified authorship stays held. Preserve held items and source failures instead of filling gaps with a guess.

The first pilot is one contributor on one project. A later second-person test must verify identity, pod membership, access and correct attribution before publishing a team view. The local build writes only the configured contributor's personal page; its pod page and `model.json` still contain project-wide evidence. Keep all generated pages and data local until the hosting service enforces pod and per-person authorization. Do not send invitations or messages as part of capture. Do not publish raw source paths, credentials, private page bodies or customer data.

## Installation

The skill is published in the shared repository and installs with the standard Agent Skills installer for Codex or Claude Code. The identical `SKILL.md` and scripts serve both agents. The current local pilot has a project-specific configuration and is not packaged as the reusable skill.
