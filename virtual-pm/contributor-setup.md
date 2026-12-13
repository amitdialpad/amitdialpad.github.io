# Virtual PM Contributor — pilot setup

One contributor skill works in local Codex and Claude Code. The same skill records source-linked work and prepares local pod and personal previews. It does **not** grant publishing access, create a pod, authenticate to company systems, or mark a task Done.

## Install the skill

Use the published installer for your coding agent. Node.js 22.20 or newer is required by `skills`.

```sh
# Codex
npx skills@latest add amitdialpad/amitdialpad.github.io --skill virtual-pm-contributor -g -a codex

# Claude Code
npx skills@latest add amitdialpad/amitdialpad.github.io --skill virtual-pm-contributor -g -a claude-code
```

For a local checkout, the skill lives at `skills/virtual-pm-contributor/`. Its script can be run without installing anything globally:

```sh
node skills/virtual-pm-contributor/scripts/cli.mjs init
node skills/virtual-pm-contributor/scripts/cli.mjs inspect
node skills/virtual-pm-contributor/scripts/cli.mjs build
```

`init` creates a local contributor configuration from Git identity and the repository origin. It does not select a pod or assume the Git identity proves a company account. If the task map is empty, code is held for review rather than assigned to an invented task. A project owner can register the real plan, paths, Confluence home, and permitted sources in the local configuration. An existing Workloop branch-push workflow continues to follow the [plan and QA setup guide](agent-setup.md); the new skill does not overwrite it.

For the hosted pilot, the agent runs `node <installed-skill-folder>/scripts/cli.mjs connect` from the project repository. The first run may ask for a Workloop device sign-in. The skill uses the signed-in account's member projects and the repository's exact GitHub origin and watched branch; it never asks the contributor to choose a pod by hand. A mismatch or multiple bound projects remain held. A `matched` result identifies a member-accessible project, **not** verified GitHub authorship or Owners membership.

## What the first build produces

- A local pod page with source-linked project activity.
- A personal page with only the configured contributor's source-linked activity.
- A held-items section for ambiguous authorship or unmapped work.
- A local Confluence checkpoint proposal. A trusted project worker must compare that proposal with the current Confluence page and its version before writing. This script never writes there.

The first hosted pilot test used Amit's account. Josh's pairing test requires verified Owners pod membership and a private Workloop project invitation. GitHub account linking and signed push-initiator attribution are not live, so a commit cannot be credited to a person automatically. The trusted publishing worker continues to use the separate [AdaCities publishing skill](https://amitdialpad.github.io/adacities-deploy/) to update a shared reader page after source and audience checks. These connections and the one-install experience must pass the two-person test before they are described as automatic.

The existing public Workloop project pages are published snapshots. Their timestamp and source links matter; they are not proof that this new end-to-end contributor journey is already automated.
