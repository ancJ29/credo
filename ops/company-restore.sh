#!/usr/bin/env bash
# ops/company-restore.sh <env> <code> [--at <time>]
# Puts one company of any environment back to a moment, alone: the box's file is restored to a NEW file beside
# the live one (box_restore, as ops/restore.sh does; --at <time> is RFC 3339 as there, the newest copy without it),
# served by a second c-storage on the box's loopback for this run only, and scripts/src/ridge.ts's copy-company
# copies the named company's records from it onto the live store, removing what the restored file lacks. Its
# neighbour (the first other company of the store) is never written by the copy, and the proof writes nothing
# anywhere: before the copy the named company's and its neighbour's records are read and fingerprinted
# (company-hash); after it the compare reads the named company equal to the restored file (0 differ) and the
# neighbour's fingerprint as it was. (A neighbour whose own people write in those minutes reads as changed:
# read its count then.) The restored file is removed at the end, whatever the end. The company's activity log
# keeps every entry and its photos are untouched; its people, passwords, sign-ins and sessions go back to the moment
# with its records. The company is held for the copy (ridge.ts's hold-company: the line's `copying` mark, which the
# back end answers 503 to), so no write of its people stops the copy part-way; the hold is lifted at every end. Where
# it cannot be (the connection gone), the WARN line holds the command that restores to the same moment and lifts it.
#   In order: the code and the moment, no job, a terminal, main and this commit (no connection); the stack and the
#   tunnel; the box's disk, memory and swap, /health naming a commit of main, and the two fingerprints; what goes
#   printed and the company's code typed; the restore; the second c-storage and its forward; the copy. Nothing is
#   written before the code is typed.
# Until the first write a stop is a refusal, "== refused: <why>" and exit 2; from the write on, "error:" and
# exit 1. By hand, from a terminal, in a worktree at main with pnpm install done; GitHub's job is refused.
# Expected length: about two minutes, plus the tunnel (and up to 3 minutes if the box's memory is below its floor and settling).
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

usage() {
  echo "usage: ops/company-restore.sh <env> <code> [--at <time>]" >&2
  exit 2
}
[ $# -ge 2 ] || usage
ENVNAME=$1
CODE=$2
shift 2
AT=-
if [ $# -gt 0 ]; then
  [ $# -eq 2 ] && [ "$1" = --at ] || usage
  AT=$2
  # The time goes to the box as one word, so it is nothing but an RFC 3339 time (as restore.sh reads it).
  [[ "$AT" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(Z|[+-][0-9]{2}:[0-9]{2})$ ]] || usage
fi
STEPS=8
# Neither the local stack's port (3181), the check's (3191), the tunnel's (3192), the deploy's (3193), the
# operator's (3194) nor the check's added box (3196).
LIVE_PORT=${COMPANY_RESTORE_LIVE_PORT:-3198}
RESTORED_PORT=${COMPANY_RESTORE_RESTORED_PORT:-3199}
# The second c-storage's port on the box's loopback, and the most seconds it may live: it ends by itself.
# (ops/test.sh sets it to the local forward's own port, so that the forward is a no-op beside its stand-in box.)
BOX_RESTORED_PORT=${COMPANY_RESTORE_BOX_PORT:-3182}
SERVE_SECONDS=900

# A stop before the first write is a refusal (walk/run.sh's form), lib.sh's guards included.
WRITTEN=0
die() {
  if [ "$WRITTEN" = 1 ]; then
    echo "error: $*" >&2
    exit 1
  fi
  echo "== refused: $*"
  exit 2
}

RESTORED_FILE=''
# 1 while the company's line may carry the restore's hold (ridge.ts's hold-company): its calls are answered 503 meanwhile.
HELD=0
# The command that restores to the same moment again, set before the restore: a later run's newest copy holds the
# company as this run left it, half put back.
AGAIN=''
NEIGHBOUR=''
BEFORE_NEIGHBOUR=''
# live_cli <ridge_cli arguments...>: a command of the product's own on the live environment, through the tunnel
live_cli() {
  INTERNAL_ACCESS_KEY=$INTERNAL_KEY SERVICE_CODE=$SERVICE_CODE SERVICE_ACCESS_KEY=$SERVICE_ACCESS_KEY C_STORAGE_URL=http://127.0.0.1:$LIVE_PORT \
    ridge_cli "$@"
}
# The clock time by which the second c-storage has ended by itself, once it is started; empty before.
SERVE_ENDS=''
# The line every 30 seconds while the copy's whole-company walks run: a silent wait cannot be told from a freeze.
HEARTBEAT_PID=''
heartbeat() { # <clock time to give up by>
  while :; do
    for _ in $(seq 1 30); do sleep 1; done
    echo "still copying ($(date '+%H:%M:%S')); the second c-storage ends by itself by $1"
  done
}
# cleanup_extra: whatever the end, the second c-storage is ended and the restored file removed. When the connection
# is gone the call fails, and a WARN line names what was left and how to clear it (ops/check.sh's form), the run's
# verdict kept.
cleanup_extra() {
  if [ "$HELD" = 1 ]; then
    if live_cli hold-company "$CODE" off >/dev/null; then HELD=0; else
      echo "WARN $CODE is still held (its line carries a copying mark to the box restore, and every call of the company is answered 503): before anyone is told it is back, run: $AGAIN"
    fi
  fi
  if [ -n "$HEARTBEAT_PID" ]; then kill "$HEARTBEAT_PID" 2>/dev/null || true; fi
  if [ -n "$RESTORED_FILE" ] && ! box_stop_restored "$RESTORED_FILE"; then
    echo "WARN the restored file $RESTORED_FILE (a whole copy of every company's records), its -wal and -shm, and /run/c-storage-restored.pid may be left on the box, and the second c-storage may still run${SERVE_ENDS:+ (it ends by itself by $SERVE_ENDS)}: on the box, sudo rm -f those three files and the pid file after it has ended"
  fi
}

log_start company-restore "$ENVNAME"
mkwork

real_ok "$ENVNAME" "it writes only the named company's records, after its code is typed"
step "the code and the moment, no job, a terminal, main, and this commit"
[ "${GITHUB_ACTIONS:-}" != true ] || die "the company's code is typed by a person: GitHub's job never runs this"
# OPS_TEST_NO_TTY is ops/test.sh's alone (real_ok refuses it on an environment that may hold real data): the code is then read from the input.
[ -t 0 ] || [ "${OPS_TEST_NO_TTY:-}" = 1 ] || die "no terminal on the input: the company's code has to be typed by you"
checked=$(ridge_cli copy-company --check "$CODE") || die "$CODE is refused (the line above): nothing was changed"
echo "$checked"
CODE=$(sed -n 's/^checked: \([^ ]*\) is a company code$/\1/p' <<<"$checked")
[ -n "$CODE" ] || die "the code was not read back"
main_synced
sha=$(git -C "$REPO_DIR" rev-parse HEAD)
git -C "$REPO_DIR" merge-base --is-ancestor "$sha" origin/main || die "$sha is not a commit of main: only main's code is run on the shared environment"
git -C "$REPO_DIR" diff --quiet HEAD || die "this tree differs from $sha: the copy would run code /health cannot name"
command -v node >/dev/null || die "needs node on PATH, with pnpm install done"
[ -d "$REPO_DIR/scripts/node_modules" ] || [ -n "${RIDGE_SCRIPTS_DIR:-}" ] || die "needs pnpm install done, for the copy's code"
echo "commit: $sha"

step "the stack, and the tunnel"
stack_load "$ENVNAME"
[ -n "$STACK_JSON" ] || die "stack $ENVNAME does not exist"
app_load || die "$ENVNAME's stack holds no layer four yet: ops/stack.sh env $ENVNAME first"
refuse_taken_port "$LIVE_PORT" "free it, or set COMPANY_RESTORE_LIVE_PORT"
refuse_taken_port "$RESTORED_PORT" "free it, or set COMPANY_RESTORE_RESTORED_PORT"
box_open "$ENVNAME" "$LIVE_PORT" || die "the box does not answer through the endpoint, or 127.0.0.1:$LIVE_PORT could not be bound"

step "the box's disk, memory and swap, /health naming a commit of main, and the two fingerprints"
box_floor
health_main_read "$LIVE_PORT"
[ -z "$HEALTH_PROBLEM" ] || die "$HEALTH_PROBLEM: nothing was written"
ok "/health names $HEALTH_BUILD, a commit of main"
read_keys
box test -e /etc/c-storage/bff.env || die "the box holds no bff.env: the first app deploy makes the BFF's service (ops/app.sh $ENVNAME)"
bff_env_read
# Read-only: the named company's count and fingerprint, and the first other company's (none where it is alone).
before=$(live_cli company-hash --neighbour "$CODE") || die "$CODE could not be read on $ENVNAME (the line above): nothing was changed"
echo "$before"
grep -q '^company ' <<<"$before" || die "no fingerprint of $CODE was read"
BEFORE_NEIGHBOUR=$(grep '^neighbour' <<<"$before") || die "no neighbour line was read"
NEIGHBOUR=$(sed -n 's/^neighbour \([^ :]*\):.*$/\1/p' <<<"$BEFORE_NEIGHBOUR")

step "what goes, and the company's code typed"
moment='the newest copy of the continuous copy'
[ "$AT" = - ] || moment="the copy as of $AT"
echo "On $ENVNAME, $CODE's records are put back to $moment:"
echo "  - every record of $CODE written since that moment is replaced by the copy's, and a record made since is removed;"
echo "  - $CODE's people, their passwords, sign-ins and sessions go back to that moment too: a person removed since signs in again, a password changed since is the old one again, and everyone who signed in since is signed out;"
echo "  - $CODE is held for the copy, up to $((SERVE_SECONDS / 60)) minutes: every call of the company is answered 503 (try again), so nobody writes meanwhile; the hold is lifted at every end of the run;"
echo "  - $CODE's activity log keeps every entry, and its photos are untouched;"
if [ -n "$NEIGHBOUR" ]; then
  echo "  - no other company is written: $NEIGHBOUR's records are read before and after, and must read the same."
else
  echo "  - no other company is written (none is on this store)."
fi
echo "Type the company's code ($CODE) and press Enter to go on. Anything else stops here, with nothing changed."
printf '> ' >&3
TYPED=''
if [ "${OPS_TEST_NO_TTY:-}" = 1 ]; then
  read -r TYPED || TYPED=''
else
  read -r TYPED </dev/tty || TYPED=''
fi
echo "typed: $TYPED"
TYPED=$(printf '%s' "$TYPED" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')
[ "$TYPED" = "$CODE" ] || die "the typed code was not $CODE: nothing was changed"

step "the box's file restored to a new file"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
# The name is known before the restore writes (box_restore names its file from the stamp), so a stop inside it
# still removes the file.
RESTORED_FILE=$RECORDS_MOUNT/restored-c$stamp.db
BACK_AT=$AT
[ "$BACK_AT" != - ] || BACK_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
AGAIN="ops/company-restore.sh $ENVNAME $CODE --at $BACK_AT"
got=$(box_restore "$AT" 0 "c$stamp") || die "the restore failed on the box; it touched nothing live"
[ "$(sed -n 's/^restored=//p' <<<"$got")" = "$RESTORED_FILE" ] || die "the restore named another file than $RESTORED_FILE"
echo "restored: $RESTORED_FILE"

step "a second c-storage on the restored file, for this run alone"
SERVE_ENDS=$(clock $(($(date +%s) + SERVE_SECONDS + 60)))
box_serve_restored "$RESTORED_FILE" "$BOX_RESTORED_PORT" "$SERVE_SECONDS" || die "the second c-storage did not start"
box_forward "$RESTORED_PORT" "$BOX_RESTORED_PORT" || die "the second forward could not be opened"
curl -fsS -m 5 -o /dev/null "http://127.0.0.1:$RESTORED_PORT/health" || die "the second c-storage does not answer through its forward"
ok "the restored file answers on 127.0.0.1:$RESTORED_PORT"

step "the company held, and copied back from the restored file"
# Before the call: a mark written whose answer was lost is lifted by the cleanup (off writes nothing where there is none).
HELD=1
live_cli hold-company "$CODE" on || die "$CODE could not be held (the line above): no record was written, and a mark, if one was written, is being lifted"
WRITTEN=1
copy_ends=$(clock $(($(date +%s) + SERVE_SECONDS)))
echo "the copy's three whole-company walks over the tunnel may take up to $((SERVE_SECONDS / 60)) minutes (the second c-storage ends by itself then), until $copy_ends; a line follows every 30 seconds"
heartbeat "$copy_ends" &
HEARTBEAT_PID=$!
rc=0
FROM_C_STORAGE_URL=http://127.0.0.1:$RESTORED_PORT FROM_INTERNAL_ACCESS_KEY=$INTERNAL_KEY FROM_SERVICE_CODE=$SERVICE_CODE FROM_SERVICE_ACCESS_KEY=$SERVICE_ACCESS_KEY \
  live_cli copy-company "$CODE" | tee "$WORK/copy.out" || rc=$?
kill "$HEARTBEAT_PID" 2>/dev/null || true
HEARTBEAT_PID=''
live_cli hold-company "$CODE" off || die "$CODE could not be released: its line still carries the restore's hold, and every call of the company is answered 503; the end of this run tries once more; to finish the restore, run: $AGAIN"
HELD=0
[ "$rc" = 0 ] || die "the copy stopped (the lines above say where); to start it over from the same moment, run: $AGAIN"

step "the verdict"
# The compare reads the named company and the restored file as equal (the copy's own "after" line, which the copy
# also holds its exit 1 on), and the neighbour as it was: nothing is written to prove either.
expect "the named company reads equal to the restored file" yes \
  "$(grep -qE "^$CODE after: the source holds [0-9]+ records, 0 differ on the target$" "$WORK/copy.out" && echo yes || echo no)"
if [ -n "$NEIGHBOUR" ]; then
  after=$(live_cli company-hash "$NEIGHBOUR" | sed 's/^company /neighbour /') || die "the neighbour $NEIGHBOUR could not be read after the copy"
  echo "$after"
  expect "the neighbour's records read as they were before" yes "$([ "$after" = "$BEFORE_NEIGHBOUR" ] && echo yes || echo no)"
fi
verdict
