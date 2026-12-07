#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage: install.sh --agent claude|codex|both [--project EXISTING_DIR] [--dry-run]

Installs this skill for the current user, or into one existing project.
Existing identical installs are left alone. Different installs are never overwritten.
Does not install the AdaCities CLI, log in, change permissions, or publish anything.
USAGE
}

agent=''
project=''
dry_run=false
while (($#)); do
  case "$1" in
    --agent|--project)
      (($# >= 2)) || { usage >&2; exit 2; }
      case "$1" in
        --agent) agent="$2" ;;
        --project) project="$2" ;;
      esac
      shift 2
      ;;
    --dry-run) dry_run=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done
[[ "$agent" == claude || "$agent" == codex || "$agent" == both ]] || { usage >&2; exit 2; }
skill_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
[[ -f "$skill_root/SKILL.md" && -f "$skill_root/scripts/publish.sh" && -f "$skill_root/references/team-setup.md" ]] || { echo 'Incomplete skill folder.' >&2; exit 1; }

if [[ -n "$project" ]]; then
  [[ -d "$project" ]] || { echo '--project must name an existing directory.' >&2; exit 2; }
  install_root="$(cd "$project" && pwd -P)"
else
  [[ -n "${HOME:-}" && -d "$HOME" ]] || { echo 'A valid home directory is required.' >&2; exit 2; }
  install_root="$HOME"
fi

destinations=()
if [[ "$agent" == claude || "$agent" == both ]]; then destinations+=("$install_root/.claude/skills/adacities-deploy"); fi
if [[ "$agent" == codex || "$agent" == both ]]; then destinations+=("$install_root/.agents/skills/adacities-deploy"); fi

# Check every destination before writing either install.
for destination in "${destinations[@]}"; do
  if [[ -e "$destination" || -L "$destination" ]]; then
    [[ -d "$destination" ]] && diff -qr "$skill_root" "$destination" >/dev/null 2>&1 || {
      printf 'Existing skill differs: %s\nCompare it with this package before replacing it. Nothing was installed.\n' "$destination" >&2
      exit 2
    }
  fi
  printf 'Install destination: %s\n' "$destination"
done
if [[ "$dry_run" == true ]]; then echo 'Dry run: no files changed.'; exit 0; fi

for destination in "${destinations[@]}"; do
  if [[ -e "$destination" ]]; then continue; fi
  mkdir -p "$(dirname "$destination")"
  cp -R "$skill_root" "$destination"
done
echo 'Skill installed. Reload the agent if it is not listed yet.'
echo 'Claude Code: /adacities-deploy | Codex: $adacities-deploy'
