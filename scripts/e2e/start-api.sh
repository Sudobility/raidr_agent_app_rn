#!/usr/bin/env bash
set -euo pipefail

workspace=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
e2e_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# All local campaign ports and restarts use the same provider budget and cache.
export RAIDR_E2E_NOMINATIM_DB="$e2e_dir/results/provider-pacing/nominatim.sqlite"
export PORT="${PORT:-8071}"
export RAIDR_E2E_ENGINE="${RAIDR_E2E_ENGINE:-claude}"
export AI_INTENT_SHORTLIST="${AI_INTENT_SHORTLIST:-1}"

if [[ "$RAIDR_E2E_ENGINE" != claude && "$RAIDR_E2E_ENGINE" != cloud ]]; then
  printf '%s\n' 'RAIDR_E2E_ENGINE must be claude or cloud.' >&2
  exit 2
fi

if [[ "$RAIDR_E2E_ENGINE" == claude ]]; then
  if ! env -u ANTHROPIC_API_KEY -u ANTHROPIC_AUTH_TOKEN -u ANTHROPIC_BASE_URL \
    claude auth status --json | bun -e '
      const auth = await new Response(Bun.stdin.stream()).json().catch(() => null);
      process.exit(auth?.loggedIn && auth.authMethod === "claude.ai" ? 0 : 1);
    '; then
    printf '%s\n' 'The E2E API requires a Claude Code subscription login. Run claude auth login and retry.' >&2
    exit 75
  fi
fi

cd "${RAIDR_AGENT_API_DIR:-$workspace/raidr_agent_api}"
exec bun run src/index.ts
