#!/usr/bin/env bash
# ops/lock-test.sh: lib.sh's one-off locks (one_off_lock, one_off_test_lock, one_off_unlock, lock_orphan, lock_clear,
# the --now that skips them, and the one-off template's QUICK), each case run whole
# through a small one-off of the test's own, under /bin/bash (3.2 on macOS) and under a newer bash when one is installed.
# The lock is a folder of the test's own (the helper's parameter), the full run's lock another (GATE_RUN_LOCK) and the
# shared test lock a third (ONE_OFF_TEST_LOCK): the real .gate-lock, .full-run-lock and test-run.lock are never read. A "dead" pid is one a process the test started and ended;
# a "reused" pid is a live sleep, whose command line does not name the owner's script. Every process it starts is
# ended by itself or at the end. ops/test.sh runs it as one section; it also runs alone.
# Expected length: about 40 seconds.
set -euo pipefail
OPS_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
fail=0
check() { # name wanted got
  if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1: wanted '$2', got '$3'"; fail=1; fi
}
T=$(mktemp -d "${TMPDIR:-/tmp}/credo-lock-test.XXXXXX")
LIVE='' HOLD_PIDS=''
# TESTS_ENDED is set just before the line that says all checks passed. On macOS's bash 3.2 an unset variable (set -u)
# stops the file part way and leaves $? at 0 in the exit trap: a 0 without the mark is a file cut short, read as 1.
TESTS_ENDED=0
cleanup() {
  local rc=$?
  trap - EXIT INT TERM HUP
  [ -z "$LIVE" ] || kill "$LIVE" 2>/dev/null || true
  { [ -z "$LIVE" ] || wait "$LIVE"; } 2>/dev/null || true
  # shellcheck disable=SC2086 # the pids are split on purpose
  [ -z "$HOLD_PIDS" ] || kill $HOLD_PIDS 2>/dev/null || true
  rm -rf "$T"
  if [ "$rc" = 0 ] && [ "$TESTS_ENDED" != 1 ]; then
    echo "ops/lock-test.sh: the file stopped before its end" >&2
    rc=1
  fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
export TMPDIR=$T

# the test's one-off: sources this tree's lib.sh, takes the lock named by LOCKP, says what it holds, goes on for DRV_HOLD
# seconds (a wait that a signal ends at once), or, with DRV_UNTIL=<file>, until the test creates that file (DRV_HOLD is then
# only the cap, in seconds, at which a holder the test never released ends by itself): a holder is never held by a duration
# the other side must beat. DRV_STEAL=1 overwrites the owner file as another one-off's before it ends
cat >"$T/drv.sh" <<'DRV'
#!/usr/bin/env bash
set -uo pipefail
. "$OPS_DIR/lib.sh"
ONE_OFF_ID=${DRV_ID-0a1b2c3d}
if [ -n "${DRV_NOW:-}" ]; then ONE_OFF_NOW=yes; fi
one_off_lock "$LOCKP" || exit $?
if [ -n "${DRV_TEST:-}" ]; then one_off_test_lock || exit $?; fi
echo "holding GATE_HOLDER=${GATE_HOLDER:-unset}"
if [ -n "${DRV_UNTIL:-}" ]; then
  n=0
  while [ ! -e "$DRV_UNTIL" ] && [ "$n" -lt $((${DRV_HOLD:-120} * 10)) ]; do
    sleep 0.1
    n=$((n + 1))
  done
elif [ -n "${DRV_HOLD:-}" ]; then
  sleep "$DRV_HOLD" &
  wait $!
fi
if [ -n "${DRV_SWAP:-}" ]; then # the test lock removed and made again by another run while this one holds it
  mv "$ONE_OFF_TEST_LOCK" "$ONE_OFF_TEST_LOCK.old"
  mkdir "$ONE_OFF_TEST_LOCK"
fi
if [ -n "${DRV_STEAL:-}" ]; then
  printf 'pid=1 id=ffffffff started=T epoch=1 script=x log=none\n' >"$LOCKP/owner"
fi
exit 0
DRV

# a stand-in ps (the sandbox this is written in refuses ps): "ps -ww -p <pid> -o command=" prints $PS_SHIM_DIR/<pid>, or nothing.
# The cases that read a command line run on it, so they run everywhere; the same two cases run once more on the real ps
# when it works (the human's terminal), and say so when it does not.
mkdir -p "$T/bin" "$T/psdir"
cat >"$T/bin/ps" <<'PS'
#!/bin/sh
while [ $# -gt 0 ]; do
  case "$1" in -p) pid=$2; shift ;; esac
  shift
done
cat "$PS_SHIM_DIR/$pid" 2>/dev/null
PS
chmod +x "$T/bin/ps"
if [ -n "$(ps -ww -p $$ -o command= 2>/dev/null || true)" ]; then REAL_PS=yes; else REAL_PS=no; fi

N=0 RC=0 OUTF=''
# run_drv [VAR=value ...]: the one-off in the foreground; RC and OUTF (its text)
run_drv() {
  N=$((N + 1))
  OUTF=$T/out-$N
  RC=0
  env -u GATE_HOLDER OPS_DIR="$OPS_DIR" LOCKP="$T/lock" GATE_RUN_LOCK="$T/runlock" ONE_OFF_LOCK_POLL=1 ONE_OFF_LOCK_WAIT=2 \
    ONE_OFF_TEST_LOCK="$T/shared/test-run.lock" \
    "$@" "$BASHX" "$T/drv.sh" >"$OUTF" 2>&1 || RC=$?
}
# run_bg [VAR=value ...]: the same in the background; BGPID, OUTF
run_bg() {
  N=$((N + 1))
  OUTF=$T/out-$N
  env -u GATE_HOLDER OPS_DIR="$OPS_DIR" LOCKP="$T/lock" GATE_RUN_LOCK="$T/runlock" ONE_OFF_LOCK_POLL=1 ONE_OFF_LOCK_WAIT=2 \
    ONE_OFF_TEST_LOCK="$T/shared/test-run.lock" \
    "$@" "$BASHX" "$T/drv.sh" >"$OUTF" 2>&1 &
  BGPID=$!
  HOLD_PIDS="$HOLD_PIDS $BGPID"
}
has() { grep -c -- "$1" "$OUTF" || true; } # <regex>: how many lines of the last run match
lock_there() { if [ -d "$T/lock" ]; then echo there; else echo gone; fi; }
await_owner() { # until the lock's owner file is written
  local _
  for _ in $(seq 1 100); do
    [ -s "$T/lock/owner" ] && return 0
    sleep 0.1
  done
  return 1
}
# await_out <regex> <what it waits for>: until the last background run's text holds a line of it, 60 s at most; past the
# bound the case fails naming what was waited for (the test never guesses a duration for the other side)
await_out() {
  local _
  for _ in $(seq 1 600); do
    if grep -qE -- "$1" "$OUTF" 2>/dev/null; then return 0; fi
    sleep 0.1
  done
  echo "  FAIL gave up after 60s waiting for $2 in $OUTF"
  fail=1
  return 1
}
RELEASE=$T/release # the holder's file: it holds until this exists
reset() {
  rm -f "$T/lock/owner"
  rmdir "$T/lock" 2>/dev/null || true
  rm -f "$T/runlock/owner"
  rmdir "$T/runlock" 2>/dev/null || true
  rmdir "$T/shared/test-run.lock" "$T/shared/test-run.lock.old" 2>/dev/null || true
}
test_lock_there() { if [ -d "$T/shared/test-run.lock" ]; then echo there; else echo gone; fi; }

# the template filled in as a one-off, in a stand-in credo root of its own: a repository holding this tree's lib.sh, the
# script in its one-off/, its logs/ beside them
mkdir -p "$T/repo/ops" "$T/one-off" "$T/tpllogs"
cp "$OPS_DIR/lib.sh" "$T/repo/ops/lib.sh"
git -C "$T/repo" init -q
git -C "$T/repo" add ops/lib.sh
git -C "$T/repo" -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false -c core.hooksPath=/dev/null commit -qm lib
TPL_BRANCH=$(git -C "$T/repo" rev-parse --abbrev-ref HEAD)
fill_template() { # <QUICK> <file>
  sed -e "s/^export ONE_OFF_ID=REPLACE_ME/export ONE_OFF_ID=0a1b2c3d/" -e "s/^STEM=REPLACE_ME/STEM=quick-case/" \
    -e "s|^TREE=REPLACE_ME|TREE=$T/repo|" -e "s/^BRANCH=REPLACE_ME/BRANCH=$TPL_BRANCH/" -e "s/^QUICK=no /QUICK=$1 /" \
    "$OPS_DIR/one-off-template.sh" >"$2"
}
fill_template no "$T/one-off/slow.sh"
fill_template yes "$T/one-off/quick.sh"
run_tpl() { # <script> [args...]: RC and OUTF
  N=$((N + 1))
  OUTF=$T/out-$N
  RC=0
  env -u GATE_HOLDER GATE_LOCK="$T/lock" GATE_RUN_LOCK="$T/runlock" ONE_OFF_TEST_LOCK="$T/shared/test-run.lock" \
    OPS_LOG_DIR="$T/tpllogs" ONE_OFF_LOCK_POLL=1 ONE_OFF_LOCK_WAIT=2 "$BASHX" "$@" >"$OUTF" 2>&1 || RC=$?
}

# the runs that must never skip a lock name neither the switch nor its option
check "the gate, the full run, the walk and the check queue never set ONE_OFF_NOW" "" \
  "$(grep -lE 'ONE_OFF_NOW' "$OPS_DIR/check-queue.sh" "$OPS_DIR/gate.sh" "$OPS_DIR/full-run.sh" "$OPS_DIR/../walk/run.sh" || true)"

sleep 600 &
LIVE=$!
sleep 0 &
DEAD=$!
wait "$DEAD" || true

BASHES=/bin/bash
for b in /opt/homebrew/bin/bash /usr/local/bin/bash; do
  if [ -x "$b" ]; then BASHES="$BASHES $b"; break; fi
done

for BASHX in $BASHES; do
  # shellcheck disable=SC2016 # the inner shell expands it
  echo "== one-off lock under $BASHX ($("$BASHX" -c 'echo $BASH_VERSION'))"
  reset

  # a free lock is taken, the owner line is written whole, GATE_HOLDER is exported, and the exit releases it
  rm -f "$RELEASE"
  run_bg DRV_UNTIL="$RELEASE"
  await_owner || true
  owner=$(cat "$T/lock/owner" 2>/dev/null || true)
  : >"$RELEASE"
  check "a free lock: the owner line holds pid, id, start, epoch, script, log" 1 \
    "$(printf '%s\n' "$owner" | grep -c "^pid=$BGPID id=0a1b2c3d started=[0-9-]* [0-9:]* epoch=[0-9][0-9]* script=.*/drv.sh log=none\$" || true)"
  wait "$BGPID" || true
  check "  the log names the id and the lock taken" 1 "$(has "^== lock $T/lock taken by 0a1b2c3d (pid $BGPID) at ")"
  check "  the first line names the id" 1 "$(sed -n 1p "$OUTF" | grep -c '^== one-off 0a1b2c3d started ' || true)"
  check "  the child sees GATE_HOLDER as the one-off's pid" 1 "$(has "^holding GATE_HOLDER=$BGPID\$")"
  check "  the release is logged, the lock free at the end" "1 gone" "$(has "^== lock $T/lock released [0-9:]*: lock free at the end: yes\$") $(lock_there)"

  # a live holder is waited for with the bound, the clock time and a line each poll; then the lock is taken
  rm -f "$RELEASE"
  run_bg DRV_UNTIL="$RELEASE"
  await_owner || true
  holder=$BGPID
  # the holder holds until the waiter has printed its waiting line and one poll line, never by a duration
  run_bg DRV_ID=1111aaaa ONE_OFF_LOCK_WAIT=30
  waiter=$BGPID
  await_out '^== waiting: lock ' "the second one-off's waiting line" && await_out '^== waiting [0-9]+s so far: lock ' "the second one-off's first poll line" || true
  : >"$RELEASE"
  RC=0
  wait "$waiter" || RC=$?
  check "a live holder: the second one-off waits, then takes it, exit 0" 0 "$RC"
  check "  before waiting: the owner, the bound and the clock time it ends" 1 \
    "$(has "^== waiting: lock $T/lock is held by: pid=$holder id=0a1b2c3d .*; it may wait up to 30s, until [0-2][0-9]:[0-5][0-9], a line every 1s\$")"
  check "  then a line each poll while it waits" 1 "$([ "$(has '^== waiting [0-9]*s so far: lock ')" -ge 1 ] && echo 1 || echo 0)"
  check "  and it took the lock under its own id" 1 "$(has '^== lock .* taken by 1111aaaa ')"
  wait "$holder" || true

  # a live holder that is not given up on: after the wait the one-off refuses, exit 2, the lock untouched
  mkdir "$T/lock"
  echo "pid=$LIVE id=2222bbbb started=T epoch=$(date +%s) script= log=none" >"$T/lock/owner"
  run_drv
  check "a live holder past the wait: refused, exit 2" 2 "$RC"
  check "  naming the lock and that nothing was run" 1 "$(has '^== refused: gave up after [0-9]*s waiting for .*lock (lock .* is held by: pid='"$LIVE"' id=2222bbbb')"
  check "  and the holder's lock is as it was" 1 "$(grep -c "^pid=$LIVE id=2222bbbb started=T " "$T/lock/owner" || true)"
  reset

  # the four orphans, each cleared with one line naming the owner, then taken
  mkdir "$T/lock"
  echo "pid=$DEAD id=3333cccc started=T epoch=$(date +%s) script=$T/other.sh log=none" >"$T/lock/owner"
  run_drv
  check "orphan 2, a pid that is not alive: cleared and taken, exit 0" 0 "$RC"
  check "  the line names why and the old owner" 1 "$(has "^== old lock cleared: the owner's pid $DEAD is not alive; its owner was: pid=$DEAD id=3333cccc ")"
  check "  and it took the lock" 1 "$(has '^== lock .* taken by 0a1b2c3d ')"

  for PSMODE in shim real; do
    if [ "$PSMODE" = real ] && [ "$REAL_PS" = no ]; then
      echo "  skip orphan 3 and the named holder on the real ps: ps cannot run here (they run in a terminal that can)"
      continue
    fi
    PSENV=(PS_SHIM_DIR="$T/psdir")
    [ "$PSMODE" = real ] || PSENV=(PATH="$T/bin:$PATH" PS_SHIM_DIR="$T/psdir")
    echo "sleep 120" >"$T/psdir/$LIVE"
    mkdir "$T/lock"
    echo "pid=$LIVE id=4444dddd started=T epoch=$(date +%s) script=$T/other.sh log=none" >"$T/lock/owner"
    run_drv "${PSENV[@]}"
    check "orphan 3 ($PSMODE ps), a live pid whose command line does not name the owner's script: cleared, exit 0" 0 "$RC"
    check "  the line says the pid was reused" 1 "$(has "^== old lock cleared: pid $LIVE is alive but its command line (.*) does not name other.sh: the pid was reused; its owner was: pid=$LIVE id=4444dddd ")"
    check "  and that process was not touched" 1 "$(kill -0 "$LIVE" 2>/dev/null && echo 1 || echo 0)"
    # a live holder whose command line names its script is not an orphan
    bash -c 'sleep 600 & p=$!; trap "kill $p" TERM; wait $p' lock-test-holder.sh &
    NAMED=$!
    HOLD_PIDS="$HOLD_PIDS $NAMED"
    echo "bash lock-test-holder.sh" >"$T/psdir/$NAMED"
    mkdir "$T/lock"
    echo "pid=$NAMED id=6666ffff started=T epoch=$(date +%s) script=/anywhere/lock-test-holder.sh log=none" >"$T/lock/owner"
    run_drv "${PSENV[@]}"
    check "a live holder that names its script ($PSMODE ps) is waited for, then refused, exit 2" 2 "$RC"
    check "  and its lock is as it was" 1 "$(grep -c "^pid=$NAMED id=6666ffff " "$T/lock/owner" || true)"
    kill "$NAMED" 2>/dev/null || true
    { wait "$NAMED"; } 2>/dev/null || true
    reset
  done

  mkdir "$T/lock"
  echo "pid=$LIVE id=5555eeee started=T epoch=$(($(date +%s) - 20000)) script= log=none" >"$T/lock/owner"
  run_drv
  check "orphan 4, an owner older than three hours: cleared, exit 0" 0 "$RC"
  check "  the line says it is hung, names the pid, and says it is not stopped" 1 \
    "$(has "^== old lock cleared: the owner started more than 3 hours ago and pid $LIVE is still alive, so it is hung: it is not stopped here")"
  check "  and nothing was killed" 1 "$(kill -0 "$LIVE" 2>/dev/null && echo 1 || echo 0)"
  # the age is tunable: a holder under the limit is a live holder
  mkdir "$T/lock"
  echo "pid=$LIVE id=5555eeee started=T epoch=$(($(date +%s) - 20000)) script= log=none" >"$T/lock/owner"
  run_drv LOCK_MAX_AGE=40000
  check "  a holder under LOCK_MAX_AGE is waited for, then refused, exit 2" 2 "$RC"
  reset

  mkdir "$T/lock"
  touch -t 202001010000 "$T/lock"
  run_drv
  check "orphan 1, a lock folder with no owner file older than a minute: cleared, exit 0" 0 "$RC"
  check "  the line says so" 1 "$(has '^== old lock cleared: the lock folder has no owner file and is [0-9]*s old (a run killed while taking it); its owner was: no owner file')"
  mkdir "$T/lock"
  run_drv
  check "  a folder just made, with no owner yet, is a run taking it: waited for, then refused, exit 2" "2 there" "$RC $(lock_there)"
  reset

  # a release leaves another's lock alone
  run_drv DRV_STEAL=1
  check "a release when the owner is another one-off's: the lock and its owner are left, exit 0" "0 there" "$RC $(lock_there)"
  check "  the owner is as the other wrote it" "pid=1 id=ffffffff started=T epoch=1 script=x log=none" "$(cat "$T/lock/owner")"
  check "  and the log says it was left alone" 1 "$(has '^== lock .* is no longer this one-off.s (owner: pid=1 id=ffffffff .*): left alone$')"
  reset

  # GATE_HOLDER: a lock whose owner's pid is the caller's is not taken again and not released
  mkdir "$T/lock"
  echo "pid=$LIVE id=7777aaaa started=T epoch=$(date +%s) script= log=none" >"$T/lock/owner"
  run_drv GATE_HOLDER="$LIVE"
  check "GATE_HOLDER is the owner's pid: not taken, exit 0" 0 "$RC"
  check "  the log says whose it is" 1 "$(has '^== lock .*: not taken, held by the calling run (pid '"$LIVE"')$')"
  check "  and the lock and its owner survive the exit, nothing released" "there 1 0" \
    "$(lock_there) $(grep -c "^pid=$LIVE id=7777aaaa " "$T/lock/owner" || true) $(has 'released')"
  run_drv GATE_HOLDER=1
  check "a GATE_HOLDER that is not the owner's pid waits like anyone, exit 2" 2 "$RC"
  reset

  # a full run's lock is waited for, the gate lock never taken
  mkdir "$T/runlock"
  echo "pid 4242 started T for walks a,b in /tree" >"$T/runlock/owner"
  run_drv
  check "a full run's lock: waited for, then refused, exit 2" "2 gone" "$RC $(lock_there)"
  check "  naming the full run's owner" 1 "$(has "^== waiting: a full run holds $T/runlock: pid 4242 started T")"
  reset

  # a bad or missing id refuses before anything
  run_drv DRV_ID=nothex
  check "an id that is not eight hex characters: refused, exit 2, no lock" "2 gone" "$RC $(lock_there)"
  run_drv DRV_ID=
  check "no id at all: refused, exit 2" 2 "$RC"

  # --now, nothing held: one line, no lock taken, none released, no GATE_HOLDER
  run_drv DRV_NOW=1
  check "--now, nothing held: exit 0, says so and that another run may be beside it" "0 1" \
    "$RC $(has "^== not waiting (--now): nothing holds $T/lock or $T/runlock; another run may be going on beside this one\$")"
  check "  no lock taken or released, no GATE_HOLDER" "gone 0 1" "$(lock_there) $(has 'taken by\|released') $(has '^holding GATE_HOLDER=unset$')"
  # --now past a live holder and a full run: both named, both left
  mkdir "$T/lock" "$T/runlock"
  echo "pid=$LIVE id=8888bbbb started=T epoch=$(date +%s) script= log=none" >"$T/lock/owner"
  echo "pid 4242 started T for walks a,b in /tree" >"$T/runlock/owner"
  run_drv DRV_NOW=1
  check "--now past a holder and a full run: exit 0, one line naming both" "0 1" \
    "$RC $(has "^== not waiting (--now): lock $T/lock is held by: pid=$LIVE id=8888bbbb .*; a full run holds $T/runlock: pid 4242 started T.*; another run may be going on beside this one\$")"
  check "  and both locks are there after its exit, their owners as they were" "1 1" \
    "$(grep -c "^pid=$LIVE id=8888bbbb " "$T/lock/owner" || true) $(grep -c '^pid 4242 ' "$T/runlock/owner" || true)"
  # --now clears no orphan
  rm -f "$T/runlock/owner" && rmdir "$T/runlock"
  echo "pid=$DEAD id=9999cccc started=T epoch=$(date +%s) script= log=none" >"$T/lock/owner"
  run_drv DRV_NOW=1
  check "  an orphan is left too" "0 1 0" "$RC $(grep -c "^pid=$DEAD id=9999cccc " "$T/lock/owner" || true) $(has 'old lock cleared')"
  # a variable left in the environment skips nothing: what the check queue, which calls one_off_lock, is given
  echo "pid=$LIVE id=8888bbbb started=T epoch=$(date +%s) script= log=none" >"$T/lock/owner"
  run_drv ONE_OFF_NOW=yes
  check "ONE_OFF_NOW=yes from the environment is not heard: waited for, refused, exit 2" "2 0" "$RC $(has 'not waiting')"
  reset

  # the shared test lock: taken, then released
  run_drv DRV_TEST=1
  check "a free test lock: taken and released at the end, exit 0" "0 1 1 gone" \
    "$RC $(has "^== test lock $T/shared/test-run.lock taken (pid ") $(has '^== test lock .* released .*: lock free at the end: yes$') $(test_lock_there)"
  mkdir "$T/shared/test-run.lock"
  run_drv DRV_TEST=1
  check "a held test lock past the wait: exit 2, the holder's folder left" "2 there" "$RC $(test_lock_there)"
  check "  before waiting: the bound, the clock time it ends and the poll" 1 \
    "$(has '^== waiting: the test lock .* is held (made [0-9]*m[0-9]*s ago); it may wait up to 2s, until [0-2][0-9]:[0-5][0-9], a line every 1s$')"
  check "  a line while it waits" 1 "$([ "$(has '^== waiting [0-9]*s so far: the test lock ')" -ge 1 ] && echo 1 || echo 0)"
  check "  the refusal names the folder and its age" 1 "$(has "^== refused: gave up after [0-9]*s waiting for the test lock $T/shared/test-run.lock, made [0-9]*m[0-9]*s ago")"
  check "  and the one-off lock it had taken is given back" gone "$(lock_there)"
  run_drv DRV_TEST=1 DRV_NOW=1
  check "--now past a held test lock: exit 0, one line, the folder left" "0 1 there" \
    "$RC $(has '^== not waiting (--now): the test lock .* is held (made .* ago); another run may be going on beside this one$') $(test_lock_there)"
  reset
  run_drv DRV_TEST=1 DRV_NOW=1
  check "--now, a free test lock: not taken" "0 1 gone" "$RC $(has '^== not waiting (--now): nothing holds the test lock ') $(test_lock_there)"
  run_drv DRV_TEST=1 DRV_SWAP=1
  check "a test lock made again by another run is left alone" "0 there 1" "$RC $(test_lock_there) $(has 'is no longer the folder this one-off made: left alone$')"
  reset

  # the template: --now is open to a quick script only
  run_tpl "$T/one-off/slow.sh" --now
  check "the template, QUICK=no: --now is refused with the reason, exit 2" "2 1" "$RC $(has '^== refused: --now is not open for this script: its QUICK is not yes (')"
  run_tpl "$T/one-off/slow.sh" --check
  check "  --check says --now is not open" "0 1" "$RC $(has '^== --now: not open (QUICK=no)$')"
  run_tpl "$T/one-off/quick.sh" --check
  check "the template, QUICK=yes: --check says --now is open" "0 1" "$RC $(has '^== --now: open (QUICK=yes)$')"
  mkdir "$T/lock"
  echo "pid=$LIVE id=8888bbbb started=T epoch=$(date +%s) script= log=none" >"$T/lock/owner"
  run_tpl "$T/one-off/quick.sh" --now
  check "  --now runs whole past a live holder, exit 0, its lock left" "0 1 there" "$RC $(has '^== not waiting (--now): lock ') $(lock_there)"
  run_tpl "$T/one-off/quick.sh"
  check "  without --now it waits for that holder and refuses, exit 2" "2 there" "$RC $(lock_there)"
  reset

  # a signal while the test lock is held releases both
  run_bg DRV_TEST=1 DRV_UNTIL="$T/never" DRV_HOLD=60
  await_out '^holding ' "the one-off holding both locks" || true
  kill -TERM "$BGPID"
  RC=0
  wait "$BGPID" || RC=$?
  check "SIGTERM while holding both: exit 143, both released" "143 gone gone" "$RC $(lock_there) $(test_lock_there)"

  # a signal ends the one-off and the exit trap still releases the lock
  run_bg DRV_UNTIL="$T/never" DRV_HOLD=60
  await_owner || true
  kill -TERM "$BGPID"
  RC=0
  wait "$BGPID" || RC=$?
  check "SIGTERM while holding: exit 143, the lock released" "143 gone" "$RC $(lock_there)"
done

[ "$fail" = 0 ] || { echo "ops/lock-test.sh: FAILURES"; exit 1; }
TESTS_ENDED=1
echo "ops/lock-test.sh: all checks passed"
