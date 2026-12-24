#!/usr/bin/env bash
# One coverage worker pool, no concurrent code-editing checkpoint.
set -eu
cd "$(dirname "$0")/../.."
export PATH="$HOME/.bun/bin:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
out=scripts/e2e/results/round-2
mkdir -p "$out"
exec >> "$out/coverage.log" 2>&1
while true; do
  if python3 -B -u scripts/e2e/round2.py run --alongside-round1 --workers "${P:-2}" --api "${E2E_API:-http://localhost:8083}"; then
    exit 0
  else
    code=$?
    printf '%s Round 2 exited with %s. Resuming saved receipts in 60 seconds.\n' "$(date)" "$code"
    sleep 60
  fi
done
