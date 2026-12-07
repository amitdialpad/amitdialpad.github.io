# AdaCities publishing skill — team setup

One package for **local Claude Code and Codex**, on macOS or Linux with Bash. Windows users need a Bash environment such as WSL. The package contains no credentials or project-specific destination.

## Install once

Use the same one-command installer as Mission Control. Run the command for your agent. The `skills` installer requires Node.js 22.20 or newer.

```bash
# Claude Code
npx skills@latest add amitdialpad/amitdialpad.github.io --skill adacities-deploy -g -a claude-code

# Codex
npx skills@latest add amitdialpad/amitdialpad.github.io --skill adacities-deploy -g -a codex

# Both
npx skills@latest add amitdialpad/amitdialpad.github.io --skill adacities-deploy -g -a claude-code codex
```

The installer fetches the skill and places it in the right folders. No manual download or ZIP extraction is needed. For existing installations, review the installer's overwrite prompt before replacing a local customization.

### Offline ZIP fallback

If you received `adacities-deploy.zip` instead, unzip it. In the directory containing the extracted `adacities-deploy` folder, run the command for your agent:

```bash
# Claude Code
bash adacities-deploy/scripts/install.sh --agent claude

# Codex
bash adacities-deploy/scripts/install.sh --agent codex

# Both on the same computer
bash adacities-deploy/scripts/install.sh --agent both
```

The installer copies the same skill into `~/.claude/skills/adacities-deploy` for Claude Code and `~/.agents/skills/adacities-deploy` for current Codex. It does not overwrite a different existing skill. Use `--dry-run` to inspect destinations without changing files. Reload your agent if the skill is not listed.

To share through an existing repository instead, run:

```bash
bash adacities-deploy/scripts/install.sh --agent both --project /path/to/your/repository
```

That creates `.claude/skills/adacities-deploy` and `.agents/skills/adacities-deploy`. Include both in your normal reviewed repository change when authorized. No Git operations are performed by the installer. Existing projects using the older `~/.codex/skills` convention can copy the same folder there; avoid duplicate installations with the same name.

## Set up AdaCities once per publisher

You need access to the [internal AdaCities CLI source](https://github.com/AdaSupport/monorepo/tree/main/adacities/cli), Node.js 18 or later, your own AdaCities account and edit permission for the site you are updating. View permission alone cannot publish.

From your approved checkout of the internal monorepo:

```bash
cd /path/to/monorepo/adacities/cli
npm ci
npm install -g . --prefix "$HOME/.local"
export PATH="$HOME/.local/bin:$PATH"
adacities --help
adacities login
```

Use the CLI's browser sign-in with your own account. Keep the PATH setting in your normal shell configuration if needed. Do not install an unofficial public npm package named `adacities`, and do not share local login files or tokens.

## Use it

In Claude Code, invoke `/adacities-deploy`. In Codex, invoke `$adacities-deploy`. Then describe the actual project and destination, for example:

> Build and check this project, then update my existing AdaCities site at the URL I provide. Keep its access settings unchanged. Verify the published page and its main interaction.

The skill checks the build, validates a dry run, uses the official CLI, preserves existing site access and verifies the hosted result. A newer remote build conflict stops publishing rather than overwriting it automatically. The skill does not grant permission to publish an unrelated site or bypass your agent's normal execution permissions.

## Claude web or desktop chat

The same ZIP uses Claude's supported skill-upload format. Where enabled, it can be uploaded through **Customize → Skills** and shared using your organization's available controls. Uploading it does not give a hosted chat access to your computer's CLI, internal repository or browser sign-in. Use **local Claude Code or local Codex** for the tested publishing workflow.

## Sources

- [Claude Code skills: installation and sharing](https://code.claude.com/docs/en/skills)
- [Codex skills: format and installation locations](https://learn.chatgpt.com/docs/build-skills)
- [Claude skill uploads and sharing](https://support.claude.com/en/articles/12512180-use-skills-in-claude)
- [AdaCities CLI guide](https://adacities.com/cli)

Package version: **1.2.0**, prepared 7 December 2026. Claude Code's desktop app discovered the project-installed skill and passed a real local build, helper dry run, unsafe-build rejection and simulated conflict test. The publishing helper is unchanged from that tested version. The conflict used a command-scoped CLI stub; no live deployment was performed from Claude. Actual CLI publishing and hosted verification have been completed from Codex.
