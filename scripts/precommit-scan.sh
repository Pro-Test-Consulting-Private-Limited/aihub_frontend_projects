#!/usr/bin/env bash
# Fails when files have secret-like names or secret-like content.
# Usage: precommit-scan.sh [--staged|--all|--history [range]]
# Prints file names, line numbers and pattern names only, never the matched values.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
exec node "$here/precommit-scan.mjs" "$@"
