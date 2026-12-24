#!/usr/bin/env bash
# API checks from spec §11 and the security review: legitimate cases must pass, attacker cases must fail.
#
# Local (with `npx wrangler dev` running in worker/ and .dev.vars from .dev.vars.example):
#   OWNER=dev-owner-key-change-me-0123456789abcdef bash worker/test/attack.sh
# Live (after deploy):
#   MODE=live BASE=https://date-night.<subdomain>.workers.dev ORIGIN=https://siddharth8232.github.io \
#     OWNER="$(cat ~/.dnp-owner-key)" bash worker/test/attack.sh
# Local gives 70 checks, live 37: the lockouts and the flood run locally only. Live, the rate limiter
# answers about one request at a time, so a flood just times out (and would block your own IP).
# Each live run uses 2 of the 5 wrong owner keys an IP gets per hour, so run it live at most twice an hour.
#
# Local rate limits live in memory, and this script uses most of them: restart `wrangler dev` before re-running.
set -u
BASE=${BASE:-http://localhost:8787}
ORIGIN=${ORIGIN:-http://localhost:8000}
MODE=${MODE:-local}
# Local mode loads a fake Codex login and burns the owner lockout: never against a deployed Worker.
[ "$MODE" = live ] || [[ "$BASE" =~ ^http://(localhost|127\.0\.0\.1)(:[0-9]+)?$ ]] || { echo "local mode needs a localhost BASE (set MODE=live for a deployed Worker)" >&2; exit 1; }
OWNER=${OWNER:?set OWNER to the owner key}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
pass=0
fail=0

# call METHOD PATH [BODY] [AUTH] [ORIGIN] → prints the status code; the response body is in $TMP/body.
# Headers and bodies go through files, so keys never show on the command line.
call() {
  local method=$1 path=$2 body=${3:-} auth=${4:-} origin=${5-$ORIGIN}
  local args=(-s -o "$TMP/body" -w '%{http_code}' -X "$method")
  : > "$TMP/headers"
  if [ -n "$origin" ]; then printf 'Origin: %s\n' "$origin" >> "$TMP/headers"; fi
  if [ -n "$auth" ]; then printf 'Authorization: %s\n' "$auth" >> "$TMP/headers"; fi
  args+=(-H @"$TMP/headers")
  if [ -n "$body" ]; then
    printf '%s' "$body" > "$TMP/req"
    args+=(-H 'Content-Type: application/json' --data-binary @"$TMP/req")
  fi
  curl "${args[@]}" "$BASE$path"
}

check() { # check NAME WANT GOT
  if [ "$3" = "$2" ]; then
    pass=$((pass + 1)); echo "ok    $1"
  else
    fail=$((fail + 1)); echo "FAIL  $1: want $2, got $3: $(head -c 200 "$TMP/body")"
  fi
}

field() { python3 -I -c 'import json, sys; d = json.load(open(sys.argv[1])); print(eval(sys.argv[2]))' "$TMP/body" "$@"; }
rid() { python3 -I -c 'import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(16)).decode().rstrip("="))'; }

# PLAN_BODY still sends the old "theme" field: the server must ignore it.
PLAN_BODY='{"theme":"chemistry","details":{"title":"Experiment no. 1","date":"2027-01-09","area":"Dupont Circle","about":"She is a chemistry researcher"},"host":{"name":"Host","phone":"+1 202 555 0100"},"guest":{"name":"Guest","phone":"+1 202 555 0111"}}'
STOP='{"time":"19:00","name":"<img src=x onerror=alert(1)>","address":"1 Trattoria St"}'

echo "== origin"
check "no Origin → 403" 403 "$(call GET /api/plans/x '' '' '')"
check "foreign Origin → 403" 403 "$(call GET /api/plans/x '' '' https://evil.example)"
check "preflight → 204" 204 "$(call OPTIONS /api/plans)"
check "preflight from a foreign Origin → 403" 403 "$(call OPTIONS /api/plans '' '' https://evil.example)"

echo "== owner key and plan creation"
check "wrong owner key → 401" 401 "$(call POST /api/plans "$PLAN_BODY" 'Owner wrong')"
check "bad date → 400" 400 "$(call POST /api/plans "${PLAN_BODY/2027-01-09/09-01-2027}" "Owner $OWNER")"
check "same phone for both → 400" 400 "$(call POST /api/plans "${PLAN_BODY/555 0111/555 0100}" "Owner $OWNER")"
check "owner creates a plan → 200" 200 "$(call POST /api/plans "$PLAN_BODY" "Owner $OWNER")"
PLAN=$(field 'd["planId"]')
HOST=$(field 'd["session"]')
HOSTKEY=$(field 'd["keys"]["host"]')
GUESTKEY=$(field 'd["keys"]["guest"]')

echo "== sessions"
check "host reads the plan → 200" 200 "$(call GET "/api/plans/$PLAN" '' "Bearer $HOST")"
check "plan view hides link keys and login failures" False "$(field '"keys" in d["plan"] or "logins" in d["plan"]')"
VERSION=$(field 'd["version"]')
check "unchanged version → 204" 204 "$(call GET "/api/plans/$PLAN?since=$VERSION" '' "Bearer $HOST")"
check "garbage token → 401" 401 "$(call GET "/api/plans/$PLAN" '' 'Bearer nope.nope')"
check "this plan's session on another plan → 401" 401 "$(call GET "/api/plans/$(rid)" '' "Bearer $HOST")"
FORGED=$(python3 -I -c '
import base64, sys
p, s = sys.argv[1].split(".")
raw = base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)).decode().replace(".host.", ".guest.")
print(base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=") + "." + s)
' "$HOST")
check "token with an edited role → 401" 401 "$(call GET "/api/plans/$PLAN" '' "Bearer $FORGED")"
BIG=$(python3 -I -c 'print("{\"x\":\"" + "a" * 40000 + "\"}")')
check "body over 32 KB → 413" 413 "$(call POST "/api/plans/$PLAN/actions" "$BIG" "Bearer $HOST")"

echo "== messages"
MSG='{"text":"<img src=x onerror=alert(1)>","clientId":"attack-msg-1"}'
check "message with no session → 401" 401 "$(call POST "/api/plans/$PLAN/messages" "$MSG")"
LONG=$(python3 -I -c 'print("{\"text\":\"" + "x" * 1001 + "\",\"clientId\":\"attack-msg-2\"}")')
check "message of 1,001 characters → 400" 400 "$(call POST "/api/plans/$PLAN/messages" "$LONG" "Bearer $HOST")"
check "message without a clientId → 400" 400 "$(call POST "/api/plans/$PLAN/messages" '{"text":"hi"}' "Bearer $HOST")"
check "host sends a message → 200" 200 "$(call POST "/api/plans/$PLAN/messages" "$MSG" "Bearer $HOST")"
check "the same message retried → 200" 200 "$(call POST "/api/plans/$PLAN/messages" "$MSG" "Bearer $HOST")"
call GET "/api/plans/$PLAN" '' "Bearer $HOST" > /dev/null
check "…stored once" 1 "$(field 'len(d["plan"]["messages"])')"
check "…as plain text, sent by the host" 'host <img src=x onerror=alert(1)>' "$(field 'd["plan"]["messages"][0]["by"] + " " + d["plan"]["messages"][0]["text"]')"
check "…and the old theme field was ignored" False "$(field '"theme" in d["plan"]')"

echo "== catalyst: pause, and the Codex login (owner only, never shown)"
check "pause with no session → 401" 401 "$(call POST "/api/plans/$PLAN/catalyst" '{"pauseMinutes":60}')"
check "pause for two days → 400" 400 "$(call POST "/api/plans/$PLAN/catalyst" '{"pauseMinutes":2880}' "Bearer $HOST")"
check "pause with a string → 400" 400 "$(call POST "/api/plans/$PLAN/catalyst" '{"pauseMinutes":"60"}' "Bearer $HOST")"
check "host pauses Catalyst for an hour → 200" 200 "$(call POST "/api/plans/$PLAN/catalyst" '{"pauseMinutes":60}' "Bearer $HOST")"
call GET "/api/plans/$PLAN" '' "Bearer $HOST" > /dev/null
check "…and the plan says so" True "$(field 'd["plan"]["catalyst"]["pausedUntil"] > 0')"
call POST "/api/plans/$PLAN/catalyst" '{"pauseMinutes":0}' "Bearer $HOST" > /dev/null
call GET "/api/plans/$PLAN" '' "Bearer $HOST" > /dev/null
check "pauseMinutes 0 resumes: pausedUntil is 0" 0 "$(field 'd["plan"]["catalyst"]["pausedUntil"]')"
# Counts as a wrong owner key (the second of five this hour).
check "a session can't load a Codex login → 401" 401 "$(call PUT /api/admin/codex '{"access_token":"a.b.c","refresh_token":"r","account_id":"x"}' "Bearer $HOST")"
if [ "$MODE" != live ]; then # live, these would replace the real login
  check "owner loads a malformed login → 400" 400 "$(call PUT /api/admin/codex '{"access_token":"a b","refresh_token":"r","account_id":"x"}' "Owner $OWNER")"
  check "owner loads a login → 204" 204 "$(call PUT /api/admin/codex '{"tokens":{"access_token":"attack.fake.token","refresh_token":"attack-refresh","account_id":"acc"}}' "Owner $OWNER")"
fi
check "owner reads the login's state → 200" 200 "$(call GET /api/admin/codex '' "Owner $OWNER")"
check "…which never holds a token" True "$(field 'sorted(d) == ["expiresAt", "lastError", "lastRefreshAt", "loaded"] and "attack" not in json.dumps(d)')"

echo "== night"
check "night tap with no session → 401" 401 "$(call POST "/api/plans/$PLAN/night" '{"type":"start"}')"

echo "== login"
if [ "$MODE" = live ]; then
  check "fake Turnstile token → 400" 400 "$(call POST "/api/plans/$PLAN/login" '{"phone":"2025550111","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}')"
else
  # Local dev uses Turnstile's always-pass test secret with its dummy token.
  check "login on an unknown plan → 404" 404 "$(call POST "/api/plans/$(rid)/login" '{"phone":"2025550111","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}')"
fi
check "no Turnstile token → 400" 400 "$(call POST "/api/plans/$PLAN/login" '{"phone":"2025550111"}')"

if [ "$MODE" != live ]; then
  # Login bodies hold a key, so they are built outside "$(...)" too.
  LOGIN=$(printf '{"phone":"(202) 555-0111","key":"%s","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}' "$GUESTKEY")
  check "guest logs in with a formatted number → 200" 200 "$(call POST "/api/plans/$PLAN/login" "$LOGIN")"
  GUEST=$(field 'd["session"]')
  # Local only: live, the guest can't log in (Turnstile), so there's no guest session.
  check "guest pauses Catalyst too → 200" 200 "$(call POST "/api/plans/$PLAN/catalyst" '{"pauseMinutes":30}' "Bearer $GUEST")"

  echo "== actions"
  # Bodies built outside "$(...)": macOS bash 3.2 drops \" inside it, and {a,b} then brace-expands.
  PROPOSE="{\"type\":\"propose\",\"target\":\"new\",\"kind\":\"add\",\"by\":\"host\",\"data\":$STOP}"
  check "guest proposes a stop while claiming to be host → 200" 200 \
    "$(call POST "/api/plans/$PLAN/actions" "$PROPOSE" "Bearer $GUEST")"
  call GET "/api/plans/$PLAN" '' "Bearer $HOST" > /dev/null
  check "…recorded as the guest's" guest "$(field 'd["plan"]["stops"][0]["pending"]["by"]')"
  check "…markup stored as plain text" '<img src=x onerror=alert(1)>' "$(field 'd["plan"]["stops"][0]["pending"]["data"]["name"]')"
  PID=$(field 'd["plan"]["stops"][0]["pending"]["id"]')
  APPROVE="{\"type\":\"approve\",\"proposalId\":\"$PID\"}"
  check "host approves → 200" 200 "$(call POST "/api/plans/$PLAN/actions" "$APPROVE" "Bearer $HOST")"
  check "approving it again → 409" 409 "$(call POST "/api/plans/$PLAN/actions" "$APPROVE" "Bearer $HOST")"
  check "guest deletes the plan → 403" 403 "$(call DELETE "/api/plans/$PLAN" '' "Bearer $GUEST")"

  echo "== night (local: it needs the guest's session)"
  PROPOSE='{"type":"propose","target":"new","kind":"add","data":{"time":"21:00","name":"Bookshop","rate":true}}'
  call POST "/api/plans/$PLAN/actions" "$PROPOSE" "Bearer $HOST" > /dev/null
  call GET "/api/plans/$PLAN" '' "Bearer $GUEST" > /dev/null
  SID=$(field '[s for s in d["plan"]["stops"] if s["pending"]][0]["id"]')
  PID=$(field '[s for s in d["plan"]["stops"] if s["pending"]][0]["pending"]["id"]')
  APPROVE="{\"type\":\"approve\",\"proposalId\":\"$PID\"}"
  call POST "/api/plans/$PLAN/actions" "$APPROVE" "Bearer $GUEST" > /dev/null
  check "guest starts the night → 200" 200 "$(call POST "/api/plans/$PLAN/night" '{"type":"start"}' "Bearer $GUEST")"
  check "starting it again → 409" 409 "$(call POST "/api/plans/$PLAN/night" '{"type":"start"}' "Bearer $HOST")"
  TAP="{\"type\":\"late\",\"stopId\":\"$SID\",\"minutes\":15}"
  check "late by 15 min → 400" 400 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $GUEST")"
  TAP="{\"type\":\"done\",\"stopId\":\"$SID\"}"
  check "host marks Bookshop done → 200" 200 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $HOST")"
  check "…and again → 409" 409 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $GUEST")"
  TAP="{\"type\":\"rate\",\"stopId\":\"$SID\",\"score\":6}"
  check "a score of 6 → 400" 400 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $HOST")"
  TAP="{\"type\":\"rate\",\"stopId\":\"$SID\",\"score\":4}"
  check "host scores it 4 → 200" 200 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $HOST")"
  call GET "/api/plans/$PLAN" '' "Bearer $GUEST" > /dev/null
  check "…the guest's view has no host scores before the end" False "$(field '"host" in d["plan"]["night"]["scores"]')"
  check "…only that the host scored it" True "$(field 'd["plan"]["night"]["othersRated"] == [sys.argv[3]]' "$SID")"
  check "guest ends the night → 200" 200 "$(call POST "/api/plans/$PLAN/night" '{"type":"end"}' "Bearer $GUEST")"
  check "a score after the end → 409" 409 "$(call POST "/api/plans/$PLAN/night" "$TAP" "Bearer $HOST")"
  call GET "/api/plans/$PLAN" '' "Bearer $GUEST" > /dev/null
  check "…after the end, the guest sees the host's score" 4 "$(field 'd["plan"]["night"]["scores"]["host"][sys.argv[3]]' "$SID")"

  echo "== lockout"
  LOGIN=$(printf '{"phone":"2025550100","key":"%s","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}' "$GUESTKEY")
  check "guest's link with the host's number → 401" 401 "$(call POST "/api/plans/$PLAN/login" "$LOGIN")"
  LOGIN=$(printf '{"phone":"2025550199","key":"%s","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}' "$GUESTKEY")
  for i in 2 3 4 5; do
    check "wrong number #$i → 401" 401 "$(call POST "/api/plans/$PLAN/login" "$LOGIN")"
  done
  LOGIN=$(printf '{"phone":"2025550111","key":"%s","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}' "$GUESTKEY")
  check "right number while locked → 429" 429 "$(call POST "/api/plans/$PLAN/login" "$LOGIN")"
fi

echo "== delete"
check "host deletes the plan → 204" 204 "$(call DELETE "/api/plans/$PLAN" '' "Bearer $HOST")"
check "deleted plan → 404" 404 "$(call GET "/api/plans/$PLAN" '' "Bearer $HOST")"

if [ "$MODE" != live ]; then
  echo "== owner lockout (local only: live, it would lock your own IP out for an hour)"
  for i in 3 4 5; do # #1 was in "owner key and plan creation", #2 in "catalyst"
    check "wrong owner key #$i → 401" 401 "$(call POST /api/plans "$PLAN_BODY" 'Owner wrong')"
  done
  check "right owner key after 5 wrong → 429" 429 "$(call POST /api/plans "$PLAN_BODY" "Owner $OWNER")"
fi

if [ "$MODE" != live ]; then
  echo "== flood (local only, and last: it uses up this IP's 120 requests a minute)"
  got=""
  for i in $(seq 1 130); do
    got=$(call GET "/api/plans/$(rid)" '' "Bearer $HOST")
    [ "$got" = 429 ] && break
  done
  check "over 120 requests in a minute → 429" 429 "$got"
fi

echo "== $pass passed, $fail failed"
[ "$fail" -eq 0 ]
