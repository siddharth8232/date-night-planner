#!/usr/bin/env bash
# Loads the Codex login into the live Worker's KeeperDO (spec §8). Run once, by the owner:
#   mkdir -m700 ~/.codex-datenight && CODEX_HOME=~/.codex-datenight codex login
#   bash worker/scripts/seed-codex.sh
#   rm -rf ~/.codex-datenight      # the Worker is now the only holder: refresh tokens rotate
# Nothing secret goes on a command line or to the screen: the owner key rides in a temp header
# file, the login is sent straight from auth.json, and the Worker answers with status only.
set -euo pipefail
AUTH=${CODEX_HOME:-$HOME/.codex-datenight}/auth.json
BASE=${BASE:-https://date-night.date-night-worker.workers.dev}
ORIGIN=${ORIGIN:-https://siddharth8232.github.io}
KEY_FILE=${KEY_FILE:-$HOME/.dnp-owner-key}
[ -r "$AUTH" ] || { echo "no $AUTH: run the codex login first" >&2; exit 1; }
[ -r "$KEY_FILE" ] || { echo "no $KEY_FILE: the owner key file" >&2; exit 1; }
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
printf 'Origin: %s\nAuthorization: Owner %s\n' "$ORIGIN" "$(cat "$KEY_FILE")" > "$TMP/headers"
code=$(curl -sS -o "$TMP/body" -w '%{http_code}' -X PUT -H @"$TMP/headers" -H 'Content-Type: application/json' --data-binary @"$AUTH" "$BASE/api/admin/codex")
[ "$code" = 204 ] || { echo "load failed: HTTP $code $(head -c 200 "$TMP/body")" >&2; exit 1; }
curl -sS -H @"$TMP/headers" "$BASE/api/admin/codex"; echo
