#!/usr/bin/env bash
# The checks CI runs, in the same order. Run before every push: ./verify.sh
# CI calls this too, so both stay identical.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
start=$(date +%s)
[[ -d node_modules ]] || npm ci
step() { printf '\n== %s\n' "$*"; "$@"; }

step npm run lint
step npm test
step npm run build

# ROADMAP.md ticks match the issues (needs gh, signed in, and network)
py=$(command -v python3 || command -v python)
step "$py" scripts/roadmap-check.py --self-test
step "$py" scripts/roadmap-check.py

printf '\n== personal data stays out of git\n'
git check-ignore -q data/profile.json
git check-ignore -q data/letters/x.json
git check-ignore -q .env
test -z "$(git ls-files data .env)"

printf '{"verify":"job-search-tool","ok":true,"secs":%d}\n' "$(( $(date +%s) - start ))"
