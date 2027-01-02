#!/usr/bin/env bash
# ops/photo-sweep.sh <env> [--delete]
# Lists, company by company, the days of delivery and order photos on <env> that are past the time their own company
# chose to keep them, and 30 days more. A company that chose no time is not listed and loses nothing. With --delete it
# lists the same, asks for the environment's name typed, and then deletes those photos from the bucket for good, only
# if the list is still the one shown. No record is written. It may be run again after any stop.
# The work is scripts/src/photo-sweep.ts, through a tunnel to the box, with the bucket's key from the box.
# The human's alone: it refuses to run in GitHub's job or without a terminal.
# Needs the first app deploy done and the photo store's file written (ops/photo-store.sh).
# Run from a worktree whose ops/ is origin/main's, with pnpm install done. Expected length: a minute.
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

usage() {
  echo "usage: ops/photo-sweep.sh <env> [--delete]" >&2
  exit 2
}
[ $# -ge 1 ] && [ $# -le 2 ] && [ "${2:---delete}" = --delete ] || usage
ENVNAME=$1
DELETE=${2:-}
STEPS=3
[ -z "$DELETE" ] || STEPS=4
# A port no other script takes.
LOCAL_PORT=${PHOTO_SWEEP_LOCAL_PORT:-3188}

[ "${GITHUB_ACTIONS:-}" != true ] || die "photos are deleted by a person, never by a job: run this by hand"

log_start photo-sweep "$ENVNAME"
mkwork
real_ok "$ENVNAME" "it deletes only photos past the time their own company chose, after they are listed"

step "main, and the terminal"
main_synced
# OPS_TEST_NO_TTY is ops/test.sh's alone (real_ok refuses it on an environment that may hold real data).
[ -t 0 ] || [ "${OPS_TEST_NO_TTY:-}" = 1 ] || die "no terminal on the input: a person reads the list, and types the name before a delete"
command -v node >/dev/null || die "needs node on PATH, with pnpm install done"

step "the box, its keys and the bucket's"
stack_load "$ENVNAME"
[ -n "$STACK_JSON" ] || die "stack $ENVNAME does not exist"
app_load || die "$ENVNAME's stack holds no layer four yet: ops/stack.sh env $ENVNAME first"
refuse_taken_port "$LOCAL_PORT" "free it, or set PHOTO_SWEEP_LOCAL_PORT"
box_open "$ENVNAME" "$LOCAL_PORT" || die "the box does not answer through the endpoint, or 127.0.0.1:$LOCAL_PORT could not be bound"
read_keys
box test -e /etc/c-storage/bff.env || die "the box holds no bff.env: the first app deploy makes the BFF's service (ops/app.sh $ENVNAME)"
bff_env_read
photo_store_read
[ -n "$PHOTO_STORE_URL" ] || die "the box holds no photo-store.env: there is no bucket to list"

# sweep <list|delete> <env> [<mark>]: the command, with the connection and the bucket's key in its environment alone
sweep() {
  INTERNAL_ACCESS_KEY=$INTERNAL_KEY SERVICE_CODE=$SERVICE_CODE SERVICE_ACCESS_KEY=$SERVICE_ACCESS_KEY C_STORAGE_URL=http://127.0.0.1:$LOCAL_PORT \
    PHOTO_STORE_URL=$PHOTO_STORE_URL PHOTO_STORE_KEY_ID=$PHOTO_STORE_KEY_ID PHOTO_STORE_KEY_SECRET=$PHOTO_STORE_KEY_SECRET \
    ridge_cli photo-sweep "$@"
}

step "the photos past their company's time"
rc=0
sweep list "$ENVNAME" >"$WORK/list" || rc=$?
cat "$WORK/list"
# The list ends on its count and its mark only where it was made whole.
count=$(sed -n 's/^to delete: \([0-9][0-9]*\) photos\{0,1\} (list [^)]*)$/\1/p' "$WORK/list")
mark=$(sed -n 's/^to delete: .* (list \([^)]*\))$/\1/p' "$WORK/list")
[ -n "$count" ] && [ -n "$mark" ] || die "the list could not be made: nothing was deleted"
[ "$rc" = 0 ] || red "a company was skipped: its line above says why"

if [ -n "$DELETE" ]; then
  step "the delete"
  if [ "$count" = 0 ]; then
    echo "nothing is past its time: nothing to delete"
  else
    # the list reaches the terminal through tee; the question comes after it
    sleep 1
    printf '   type %s to delete for good the photos listed above, %s in all (anything else stops): ' "$ENVNAME" "$count" >&3
    typed=''
    IFS= read -r typed || true
    printf '\n' >&3
    [ "$typed" = "$ENVNAME" ] || die "that is not the environment's name: nothing was deleted"
    dc=0
    sweep delete "$ENVNAME" "$mark" >"$WORK/done" || dc=$?
    cat "$WORK/done"
    [ "$dc" = 0 ] || red "the delete ended red: read the lines above; it may be run again"
  fi
fi
verdict
