#!/usr/bin/env bash
# Runs the forbidden-name guard and the secret scan over every commit reachable from a branch.
# Usage: scan-history.sh [branch] [--report]
# --report prints findings and exits 0. History cannot be rewritten, so older findings are recorded in STATUS.md.
# Prints commit ids, file names and pattern names only, never matched values.
set -uo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root" || exit 1
here="$(cd "$(dirname "$0")" && pwd)"
branch="${1:-HEAD}"
report=0
[[ "${2:-}" == "--report" ]] && report=1

if ! git rev-parse --verify --quiet "$branch^{commit}" >/dev/null; then
  branch=HEAD
fi

status=0
commits="$(git rev-list "$branch" | wc -l | tr -d ' ')"
echo "history-scan: $commits commits reachable from $branch"

if [[ -f "$root/.forbidden-names" ]]; then
  if ! bash "$here/check-forbidden-names.sh" --history "$branch" >/tmp/history-names.$$ 2>&1; then
    echo "history-scan: forbidden-name guard found names in history of $branch"
    grep -c 'contains a forbidden name' /tmp/history-names.$$ | sed 's/^/history-scan: forbidden-name findings: /'
    grep 'commit messages' /tmp/history-names.$$ || true
    status=1
  else
    echo "history-scan: forbidden-name guard ok"
  fi
  rm -f /tmp/history-names.$$
else
  echo "history-scan: .forbidden-names is missing" >&2
  status=1
fi

if ! bash "$here/precommit-scan.sh" --history "$branch" >/tmp/history-secrets.$$ 2>&1; then
  echo "history-scan: secret scan found secret-like content in history of $branch"
  grep -E '^[^ ]' /tmp/history-secrets.$$ | grep -viE 'bearer [A-Za-z0-9]' | awk '{print $1, $2, $NF}' | sort | uniq -c | sort -rn | head -40 | sed 's/^/history-scan: /'
  status=1
else
  echo "history-scan: secret scan ok"
fi
rm -f /tmp/history-secrets.$$

if [[ $status -ne 0 && $report -eq 1 ]]; then
  echo "history-scan: findings reported"
  exit 0
fi
if [[ $status -eq 0 ]]; then
  echo "history-scan: ok"
fi
exit $status
