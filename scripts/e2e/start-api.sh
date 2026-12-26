#!/usr/bin/env bash
set -euo pipefail

workspace=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
e2e_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# All local campaign ports and restarts use the same provider budget and cache.
export RAIDR_E2E_NOMINATIM_DB="$e2e_dir/results/provider-pacing/nominatim.sqlite"
export PORT="${PORT:-8071}"
export PHOTON_URL="${PHOTON_URL:-https://photon.sudobility.com}"
export RAIDR_E2E_ENGINE="${RAIDR_E2E_ENGINE:-claude}"
export AI_INTENT_SHORTLIST="${AI_INTENT_SHORTLIST:-1}"
# The last-resort web search runs on the Claude Code CLI, not a paid search API.
if [[ "$RAIDR_E2E_ENGINE" == claude ]]; then
  export RAIDR_WEB_FALLBACK_SEARCH="${RAIDR_WEB_FALLBACK_SEARCH:-claude}"
fi

# A site whose tools never answer is queued to be crawled and parsed again
# (raidr_agent_api services/toolTrackRecord). The queue is the one the local
# crawl workers read, and the key is the crawler's own.
crawler_env="${RAIDR_CRAWLER_DIR:-$workspace/raidr_crawler}/.env"
if [[ -z "${RAIDR_CRAWL_KEY:-}" && -f "$crawler_env" ]]; then
  crawler_value() {
    sed -n "s/^$1=//p" "$crawler_env" | head -n 1 | sed -e "s/^[\"']//" -e "s/[\"']\$//"
  }
  crawl_key=$(crawler_value RAIDR_API_KEY)
  crawl_url=$(crawler_value RAIDR_API_URL)
  if [[ -n "$crawl_key" && -n "$crawl_url" ]]; then
    export RAIDR_CRAWL_KEY="$crawl_key" RAIDR_CRAWL_URL="$crawl_url"
  fi
fi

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
