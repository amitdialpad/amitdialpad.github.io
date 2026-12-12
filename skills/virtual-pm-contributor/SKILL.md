---
name: virtual-pm-contributor
description: Find a contributor's signed-in Workloop project from the current Git repository, then inspect source-linked work or build local pod and personal previews. Use when a contributor wants their project activity recorded or reviewed; this skill does not publish sites or grant access.
---

# Virtual PM Contributor

This is the contributor-facing part of Virtual PM. A contributor installs this one skill in Codex or Claude Code. The AdaCities publishing skill belongs to a trusted publisher, not every teammate. The central Confluence and page updater is a separate worker, not another contributor install.

## When working in a project

1. From the current project repository, run `node <skill-folder>/scripts/cli.mjs connect` on first use. If no Workloop session exists, it gives a short-lived device sign-in link. The signed-in account's member projects are matched to the repository's GitHub origin and watched branch, without asking the contributor to pick a pod. Only the approved Workloop host is contacted. The result contains no credential.
2. A `matched` result proves only that the signed-in Workloop account can access one project bound to this repository and branch. Git email equality is a check, not proof of GitHub authorship or Owners membership. If the result is `review`, `unmatched`, or `ambiguous`, hold automatic association and explain the specific mismatch; do not choose a project by name or guess a pod. Never treat a Git author string as company authentication.
3. Workloop's project owner connects the repository and maps paths once. The existing GitHub Action then records mapped pushes and actual QA in the private project; it cannot mark work Done. The contributor does not need the AdaCities publisher. Installing this skill alone does not create the owner map, the Action secret, or an Owners pod.
4. For an optional **local** preview, use `node <skill-folder>/scripts/cli.mjs init` only if the project has no configuration. It detects Git metadata but does not establish trusted identity or task mapping. Use actual plan-backed paths before `inspect` or `build`; leave unrecognised changes held. The local build never writes to Confluence, Jira, GitHub or AdaCities.
5. Show the source and actual status. A commit can show **Working**; it cannot show **Done**, release or QA success. A local document without verified authorship stays held. Preserve held items and source failures instead of filling gaps with a guess.

The current pilot is Amit as the sole contributor. Workloop project discovery now works through its member-scoped hosted API, but Owners pod membership and GitHub author identity require independent checks before a cross-person update is trusted. The local build writes only the configured contributor's personal page; its pod page and `model.json` still contain project-wide evidence. Keep all generated pages and data local until the hosting service enforces pod and per-person authorization. Do not send invitations or messages as part of capture. Do not publish raw source paths, credentials, private page bodies or customer data.

## Installation

The skill is published in the shared repository and installs with the standard Agent Skills installer for Codex or Claude Code. The identical `SKILL.md` and scripts serve both agents. The current local pilot has a project-specific configuration and is not packaged as the reusable skill.
