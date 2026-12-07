---
name: adacities-deploy
description: Build, check, and publish a static site to AdaCities when asked to create or update an AdaCities site. Use for static site deployments, not routine local edits. Works with local Claude Code and Codex.
metadata:
  version: "1.2.0"
---

# Publish to AdaCities

AdaCities hosts signed-in sites for Ada and approved partner domains. Its CLI can deploy a build folder to a new site or update an existing one without a browser folder upload. See the [official docs](https://adacities.com/docs) and [CLI guide](https://adacities.com/cli) for current behavior.

This skill uses the standard Agent Skills format and Bash scripts, with no agent-specific tools. For installation in Claude Code or Codex, read [team setup](references/team-setup.md). Resolve scripts relative to this skill's installed folder, not the project working directory. Publishing needs a local shell, the official CLI, network access and the publisher's own login; uploading the skill into a hosted chat does not supply those prerequisites.

## Prepare

1. Identify the project, its build command, output folder, site slug, and whether this is a new site or an update. For an update, use the existing AdaCities URL to confirm the slug. Do not guess the destination or publish from a stale build.
2. Complete the requested local changes, run the project's required checks, and build. Inspect the output for `index.html`, expected assets, and path handling at the site's subpath. For interactive sites, check direct section links and media locally.
3. Publish only when the user has authorized that specific update. A local edit, passing build, or skill invocation alone is not an instruction to publish. If the project has a local-review workflow, preserve it.

## Deploy

- The CLI is internal, not a public npm package. Install from the [official AdaCities monorepo](https://github.com/AdaSupport/monorepo/tree/main/adacities/cli): clone the repo, enter `adacities/cli`, run `npm ci` (which builds the CLI), then `npm install -g . --prefix ~/.local`. Ensure `~/.local/bin` is on `PATH` and run `adacities --help`. Node 18 or newer is required. Use your own npm cache or prefix if the defaults are not writable. Do not fetch an unofficial package.
- Each publisher signs in with their own account using `adacities login`. The browser authorization produces a token valid for 30 days. Never copy credentials or tokens into the skill, repository, prompt, or command arguments.
- For an existing site, confirm the signed-in account can edit it. The owner, admins, and collaborators can redeploy; viewers cannot. A redeploy keeps the site's owner, name, access, and settings. `adacities read` records the current build before deploy. If the CLI reports a changed-site conflict (exit 2), stop and reconcile the newer build; never retry with `--force` automatically.
- For a new site, establish its intended audience before publishing. The helper requires an explicit choice; prefer private unless the user requests domain-wide visibility. Add collaborators only for people the site owner authorizes.
- Run `bash <skill-folder>/scripts/publish.sh --site SLUG --dir BUILD_DIR --mode existing|new` after the build and review. Replace `<skill-folder>` with this skill's actual installed path. For a new site add `--visibility private|domain`. Run once with `--dry-run` to validate the folder and see the intended destination. Then run without `--dry-run` only after publish authorization.
- The helper checks the folder, calls the CLI, and confirms the site can be read back. Finally open the actual AdaCities URL in a browser and verify the landing page, a direct route, key interaction, and any bundled media. Report that hosted result, not just CLI success.

## Team use

Install from the shared repository using the one-command instructions in the [team setup guide](references/team-setup.md). The installer supports Claude Code, Codex or both; teammates do not need to download and extract a ZIP. A complete folder or ZIP remains an offline fallback. Each teammate still needs the internal CLI, their own AdaCities login, and edit access to the target site. A skill does not grant access. Do not bundle local CLI configuration, credentials, site data or a specific teammate's filesystem paths.

For unattended publishing, AdaCities documents keyless GitHub Actions OIDC for trusted organizations. It creates a repo-owned site, so it cannot take over an existing person-owned URL. Verify the organization's trust setup and the desired URL before choosing that route. A token and deploy API are another option, but tokens last 30 days and must be stored as secrets. Keep CI setup separate from this manual, review-triggered skill; never widen a site's audience as part of setup.
