#!/usr/bin/env bash
# Fails if any tracked file, or a commit message on the current branch, contains a name
# listed in the untracked file .forbidden-names (one name per line, case-insensitive).
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root"
names_file="$root/.forbidden-names"

if [[ ! -f "$names_file" ]]; then
  echo "forbidden-names: $names_file is missing. Create it locally; it must stay untracked." >&2
  exit 1
fi

if git ls-files --error-unmatch .forbidden-names >/dev/null 2>&1; then
  echo "forbidden-names: .forbidden-names is tracked. It must stay untracked." >&2
  exit 1
fi

mapfile -t names < <(tr -d '\r' < "$names_file" | sed -e 's/#.*$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' | grep -v '^$' || true)
if [[ ${#names[@]} -eq 0 ]]; then
  echo "forbidden-names: no names listed in .forbidden-names" >&2
  exit 1
fi

status=0
for name in "${names[@]}"; do
  if [[ "${1:-}" == "--message" ]]; then
    msg_file="${2:-}"
    if [[ -n "$msg_file" && -f "$msg_file" ]] && grep -qiF -- "$name" "$msg_file"; then
      echo "forbidden-names: commit message contains a forbidden name" >&2
      status=1
    fi
    continue
  fi

  hits="$(git grep -I -il -F -- "$name" -- . ':!.forbidden-names' || true)"
  if [[ -n "$hits" ]]; then
    echo "forbidden-names: tracked files contain a forbidden name:" >&2
    printf '%s\n' "$hits" | sed 's/^/  /' >&2
    status=1
  fi

  while IFS= read -r path; do
    [[ -z "$path" ]] && continue
    base="$(basename "$path")"
    if [[ "${base,,}" == *"${name,,}"* ]]; then
      echo "forbidden-names: tracked path contains a forbidden name: $path" >&2
      status=1
    fi
  done < <(git ls-files)

  if [[ "${1:-}" == "--history" ]]; then
    range="${2:-HEAD}"
    if git log "$range" --format=%B | grep -qiF -- "$name"; then
      echo "forbidden-names: commit messages in $range contain a forbidden name" >&2
      status=1
    fi
    while IFS= read -r commit; do
      [[ -z "$commit" ]] && continue
      if git grep -I -il -F -- "$name" "$commit" -- . >/dev/null 2>&1; then
        echo "forbidden-names: commit $commit contains a forbidden name in a tracked file" >&2
        status=1
      fi
    done < <(git rev-list "$range")
  fi
done

if [[ $status -ne 0 ]]; then
  exit 1
fi
if [[ "${1:-}" == "--message" ]]; then
  echo "forbidden-names: commit message ok"
else
  echo "forbidden-names: ok"
fi
