#!/usr/bin/env bash
# ops/origins.sh <env> [--add <address> | --remove <address>]
# Who may call <env>'s back end from a page of another address: the list the function reads, one exact https://
# address a line, beside the environment's own names, which need no line (bff/src/origins.ts). With no flag it
# shows the list. --add and --remove take one address, print the list before and after, and hold within a minute.
# Then each proves itself: it asks the environment's own address the question a browser asks before a call from that
# page (OPTIONS /api/request with that Origin) until the answer is the one wanted, at most 90 seconds: allowed after
# --add, 403 after --remove. An address already there, or after --remove not there, writes nothing and is proved the
# same way, so a run can be run again after its own red. An environment whose function was not told of the list yet answers 404: deploy it first.
# A refusal is said only after 60 seconds from the write: the function holds the list that long (bff/src/origins.ts's
# ORIGINS_FRESH_MS), so one 403 before then may come from an instance that read it since, while another still allows.
# For the tests only: ORIGINS_PROVE_S (90), ORIGINS_PROVE_TICK (5) and ORIGINS_FRESH_S (60).
# The owner's alone: GitHub's deploy role has no right to the file.
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

usage() {
  echo "usage: ops/origins.sh <env> [--add <address> | --remove <address>]" >&2
  exit 2
}
case $# in
  1) ACT=show ADDRESS='' ;;
  3) ACT=$2 ADDRESS=$3 ;;
  *) usage ;;
esac
ENVNAME=$1
case "$ACT" in show | --add | --remove) ;; *) usage ;; esac
if [ "$ACT" != show ]; then
  # bff/src/origins.ts's form of an address, and no default port, which a browser never writes
  [[ "$ADDRESS" =~ ^https://[a-z0-9-]+(\.[a-z0-9-]+)*(:[0-9]{1,5})?$ && "$ADDRESS" != *:443 ]] ||
    die "'$ADDRESS' is not one exact https:// address (lower case; no path, no trailing slash, no *)"
fi

STEPS=1
# when the list was last written by this run: 0 for none
written=0
[ "$ACT" = show ] || STEPS=3
PROVE_S=${ORIGINS_PROVE_S:-90}
PROVE_TICK=${ORIGINS_PROVE_TICK:-5}
FRESH_S=${ORIGINS_FRESH_S:-60}
log_start origins "$ENVNAME"
mkwork
real_ok "$ENVNAME" "it shows or writes one small file of addresses whose pages may call, and holds no company's data"
main_synced

step "the list $ENVNAME's stack holds"
stack_load "$ENVNAME"
[ -n "$STACK_JSON" ] || die "stack $ENVNAME does not exist"
bucket=$(out OriginsBucketName)
[ -n "$bucket" ] || die "$ENVNAME's stack holds no origins list yet: ops/stack.sh env $ENVNAME makes it"
app=''
if [ "$ACT" != show ]; then
  app=$(out AppAddress)
  app=${app%/}
  [ -n "$app" ] || die "$ENVNAME's stack names no app address, so the change could not be proved: nothing was changed"
fi

# list_read <file>: the list's lines into <file>, empty where the bucket holds none yet. A listing or a read
# that fails ends the run: a list taken for empty would be written back over the real one.
list_read() {
  local keys
  keys=$(aws s3api list-objects-v2 --bucket "$bucket" --prefix "$ORIGINS_KEY" --query 'Contents[].Key' --output text) ||
    die "the list could not be looked for: nothing was changed"
  : >"$1"
  if tr '\t' '\n' <<<"$keys" | grep -qxF -- "$ORIGINS_KEY"; then
    aws s3 cp "s3://$bucket/$ORIGINS_KEY" "$1" --only-show-errors || die "the list could not be read: nothing was changed"
  fi
}
list_show() { # <heading> <file>
  echo "$1:"
  if grep -q . "$2"; then sed -n 's/^./  &/p' "$2"; else echo "  (no address: the environment's own names alone)"; fi
}

# ask <seconds>: the browser's question to the environment; CODE is the status (000 for no answer), ALLOWED the address
# the answer allows, CAME what came back in words. curl's own message is not printed: it names the app's host.
ask() {
  local rc=0
  : >"$WORK/answer"
  CODE=$(curl -sS -m "$1" -o /dev/null -D "$WORK/answer" -w '%{http_code}' -X OPTIONS -H "Origin: $ADDRESS" \
    -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: content-type' \
    "$app/api/request" 2>/dev/null) || rc=$?
  [ "$rc" = 0 ] || CODE=000
  ALLOWED=$(tr -d '\r' <"$WORK/answer" | tr '[:upper:]' '[:lower:]' | sed -n 's/^access-control-allow-origin: *//p' | tail -n 1)
  if [ "$rc" = 0 ]; then
    CAME="HTTP $CODE, allows ${ALLOWED:-no address}"
  else
    CAME="no answer (curl exit $rc)"
  fi
}
# prove: the question asked until the answer is the one the act wants, within PROVE_S
prove() {
  local start until now said left want
  step "the environment's own answer"
  want=refused
  [ "$ACT" != --add ] || want=allowed
  start=$(date +%s)
  until=$((start + PROVE_S))
  said=$start
  echo "asking until $ADDRESS is $want: at most $PROVE_S seconds, until $(clock "$until")"
  if [ "$want" = refused ]; then
    echo "the back end holds the list up to $FRESH_S seconds, so a refusal is said no sooner than $(clock $((written + FRESH_S)))"
  fi
  while :; do
    now=$(date +%s)
    left=$((until - now))
    [ "$left" -le 10 ] || left=10
    [ "$left" -ge 1 ] || left=1
    ask "$left"
    if [ "$want" = allowed ] && [[ "$CODE" == 2?? ]] && [ "$ALLOWED" = "$ADDRESS" ]; then
      ok "$ADDRESS is allowed"
      return 0
    fi
    if [ "$want" = refused ] && [ "$CODE" = 403 ] && [ $(($(date +%s) - written)) -ge "$FRESH_S" ]; then
      ok "$ADDRESS is refused (403)"
      return 0
    fi
    # only a function that judges no address has no answer to the question
    if [ "$CODE" = 404 ]; then
      red "$ENVNAME judges no address yet ($CAME): its function was not told of the list, deploy it first; the list itself is written"
      return 0
    fi
    now=$(date +%s)
    [ "$now" -lt "$until" ] || break
    if [ $((now - said)) -ge 30 ]; then
      echo "not yet, $((now - start)) s: $CAME"
      said=$now
    fi
    sleep "$PROVE_TICK"
  done
  if [ "$want" = allowed ]; then
    red "$ADDRESS is not allowed after $PROVE_S seconds: $CAME"
  else
    red "$ADDRESS is not refused after $PROVE_S seconds: $CAME (one of the environment's own names needs no line and stays allowed)"
  fi
}

list_read "$WORK/before"
# The app's address holds the domain: it is asked, never printed, and the end-of-run search reads the log for it. One
# the person typed, or one the list already holds, is in the log by their own act: it is not searched for.
if [ "$ACT" != show ] && [[ "$ADDRESS" != *"${app#https://}"* ]] && ! grep -qF -- "${app#https://}" "$WORK/before"; then
  mask "$app" "the app's address"
  mask "${app#https://}" "the app's address"
fi
list_show "the list before" "$WORK/before"

if [ "$ACT" != show ]; then
  step "${ACT#--} $ADDRESS"
  # every line without its spaces and its carriage return, the blank ones dropped
  sed -e 's/[[:space:]]//g' -e '/^$/d' "$WORK/before" >"$WORK/lines"
  if [ "$ACT" = --add ]; then
    if grep -qxF -- "$ADDRESS" "$WORK/lines"; then
      ok "already in the list: nothing was written"
      prove
      verdict
      exit
    fi
    cp "$WORK/lines" "$WORK/after"
    printf '%s\n' "$ADDRESS" >>"$WORK/after"
  else
    if ! grep -qxF -- "$ADDRESS" "$WORK/lines"; then
      ok "$ADDRESS is not in the list: nothing was written"
      # a run stopped just after its write may be run again at once: the back end can still hold the old list
      written=$(date +%s)
      prove
      verdict
      exit
    fi
    grep -vxF -- "$ADDRESS" "$WORK/lines" >"$WORK/after" || true
  fi
  aws s3 cp "$WORK/after" "s3://$bucket/$ORIGINS_KEY" --content-type 'text/plain; charset=utf-8' --only-show-errors
  written=$(date +%s)
  list_read "$WORK/read-back"
  list_show "the list after" "$WORK/read-back"
  expect "the list reads back as written" "$(cat "$WORK/after")" "$(cat "$WORK/read-back")"
  echo "the back end reads it again within a minute"
  prove
fi
verdict
