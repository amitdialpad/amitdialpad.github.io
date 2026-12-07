#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage: publish.sh --site SLUG --dir BUILD_DIR --mode existing|new [--visibility private|domain] [--dry-run]

Build and review the site before using this helper. A new site requires a visibility choice.
USAGE
}

site=''
directory=''
mode=''
visibility=''
dry_run=false

while (($#)); do
  case "$1" in
    --site|--dir|--mode|--visibility)
      (($# >= 2)) || { usage >&2; exit 2; }
      case "$1" in
        --site) site="$2" ;;
        --dir) directory="$2" ;;
        --mode) mode="$2" ;;
        --visibility) visibility="$2" ;;
      esac
      shift 2
      ;;
    --dry-run) dry_run=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done

[[ "$site" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo 'Provide a lowercase AdaCities site slug.' >&2; exit 2; }
[[ "$mode" == existing || "$mode" == new ]] || { echo 'Choose --mode existing or new.' >&2; exit 2; }
[[ -d "$directory" && -f "$directory/index.html" ]] || { echo 'Build folder must contain index.html at its root.' >&2; exit 2; }

if [[ "$mode" == new ]]; then
  [[ "$visibility" == private || "$visibility" == domain ]] || { echo 'New sites require --visibility private or domain.' >&2; exit 2; }
elif [[ -n "$visibility" ]]; then
  echo 'Existing site access is preserved; do not pass --visibility.' >&2
  exit 2
fi

if [[ -n "$(find "$directory" -type l -print -quit)" ]]; then
  echo 'Build folder contains a symlink; resolve it before publishing.' >&2
  exit 2
fi
if [[ -n "$(find "$directory" \( -name '.git' -o -name '.env*' -o -name 'node_modules' \) -print -quit)" ]]; then
  echo 'Build folder contains source metadata, environment files, or dependencies.' >&2
  exit 2
fi

directory="$(cd "$directory" && pwd -P)"
printf 'Site: %s\nBuild folder: %s\nMode: %s\n' "$site" "$directory" "$mode"
if [[ "$mode" == new ]]; then printf 'Visibility: %s\n' "$visibility"; fi

if [[ "$dry_run" == true ]]; then
  echo 'Dry run: folder validated; no AdaCities command was called.'
  exit 0
fi

command -v adacities >/dev/null || { echo 'AdaCities CLI is missing. Install it from the internal AdaCities repository, then run adacities login.' >&2; exit 1; }

if [[ "$mode" == existing ]]; then
  adacities read "$site" >/dev/null || { echo 'Cannot read the existing site. Check the slug and collaborator access.' >&2; exit 1; }
  adacities deploy "$directory" --site "$site"
elif [[ "$visibility" == private ]]; then
  adacities deploy "$directory" --site "$site" --private
else
  adacities deploy "$directory" --site "$site"
fi

adacities read "$site" >/dev/null || { echo 'Deploy returned, but site readback failed. Check AdaCities before reporting success.' >&2; exit 1; }
echo 'AdaCities readback succeeded. Open the hosted URL and verify the site in a browser.'
