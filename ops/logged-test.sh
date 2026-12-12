#!/usr/bin/env bash
# ops/logged-test.sh: ops/logged.sh and ops/watch-log.sh, each run whole on stand-in commands with the beat
# shortened to one second (LOGGED_TICK) and the limits given in seconds. ops/test.sh runs it as one section; it
# also runs alone. Every process it starts ends inside it: the stand-in commands are short, and the one that is cut
# off (Ctrl-C's case) is checked gone at the end.
# Expected length: about 30 seconds. A stand-in that ignores TERM or would loop goes on for a bounded number of turns
# (30 seconds at most), never for ever.
set -euo pipefail
OPS_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
fail=0
check() { # name wanted got
  if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1: wanted '$2', got '$3'"; fail=1; fi
}
T=$(mktemp -d "${TMPDIR:-/tmp}/credo-logged-test.XXXXXX")
# TESTS_ENDED is set just before the line that says all checks passed. On macOS's bash 3.2 an unset variable (set -u)
# stops the file part way and leaves $? at 0 in the exit trap: a 0 without the mark is a file cut short, read as 1.
TESTS_ENDED=0
tests_exit() {
  local rc=$?
  trap - EXIT INT TERM HUP
  rm -rf "$T"
  if [ "$rc" = 0 ] && [ "$TESTS_ENDED" != 1 ]; then
    echo "ops/logged-test.sh: the file stopped before its end" >&2
    rc=1
  fi
  exit "$rc"
}
trap tests_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
mkdir -p "$T/tmp"
unset ONE_OFF_ID # a one-off's gate exports its id: the cases with no id must not see it
export TMPDIR=$T/tmp LOGGED_TICK=1

# run_logged <name> <args...>: the runner, its log folder the test's own; RC, OUT (the terminal) and LOGF (its log)
run_logged() {
  local name=$1
  shift
  RC=0
  OUT=$(OPS_LOG_DIR=$T/logs bash "$OPS_DIR/logged.sh" --name "$name" "$@" 2>&1) || RC=$?
  LOGF=$(find "$T/logs" -name "*-$name-logged.log" 2>/dev/null | head -n 1)
}
count() { grep -c -- "$1" <<<"$2" || true; }

echo "== ops/logged.sh refuses before anything runs"
refused() { # name wanted-text <args...>
  local name=$1 text=$2
  shift 2
  RC=0
  OUT=$(OPS_LOG_DIR=$T/logs bash "$OPS_DIR/logged.sh" "$@" 2>&1) || RC=$?
  check "$name" "2 1 none" "$RC $(count "^== refused: $text" "$OUT") $([ -e "$T/ran" ] && echo ran || echo none)"
}
refused "no name" "--name is required" --expect 1 -- touch "$T/ran"
refused "no expect" "--expect <minutes> is required" --name x -- touch "$T/ran"
refused "expect not minutes" "--expect takes whole minutes" --name x --expect soon -- touch "$T/ran"
refused "no command" "no command after --" --name x --expect 1
refused "a folder that is missing" "--dir $T/nope is not a folder" --name x --expect 1 --dir "$T/nope" -- touch "$T/ran"
refused "an unknown parameter" "unknown parameter: --fast" --name x --expect 1 --fast -- touch "$T/ran"
check "  and no log was made" 0 "$(find "$T/logs" -type f 2>/dev/null | wc -l | tr -d ' ')"

echo "== a command that prints, goes quiet past the limit and the expected time, then exits 3"
export LOGGED_QUIET_S=2 LOGGED_EXPECT_S=3
run_logged over --expect 1 --dir "$T" -- bash -c 'echo hello; sleep 5; echo bye; pwd; exit 3'
check "the exit is the command's" 3 "$RC"
check "  the terminal and the log agree" "$OUT" "$(cat "$LOGF")"
check "  the start line, then the expected end" "== over logged started|== expect: 1 minute, to end about" \
  "$(sed -n 1p "$LOGF" | sed 's/ [0-9-]* [0-9:]* .*//')|$(sed -n 2p "$LOGF" | cut -c1-33)"
check "  the log's path is the one named" 1 "$(count "the log is $LOGF\$" "$OUT")"
check "  the command's own lines are there, run in --dir" "1 1 1" \
  "$(count '^hello$' "$OUT") $(count '^bye$' "$OUT") $(count "^$(cd "$T" && pwd)\$" "$OUT")"
check "  a beat each second, at least three" 1 "$([ "$(count '^== still running, ' "$OUT")" -ge 3 ] && echo 1 || echo 0)"
check "  a beat counts from the command's last line, not its own: it only ever grows" 1 \
  "$(count '^== still running, 0m0[0-9]s in, last output [3-5]s ago$' "$OUT" | sed 's/^[1-9].*/1/')"
check "  the quiet line, once" 1 "$(count '^== quiet for 2s: may be stuck$' "$OUT")"
check "  the overrun line, once" 1 "$(count '^== past its expected 1 minute$' "$OUT")"
check "  the log ends on the exit line with the time" "1" "$(tail -n 1 "$LOGF" | grep -c '^== exit 3 after 0m0[0-9]s$' || true)"
check "  the scratch folder is gone" 0 "$(find "$T/tmp" -mindepth 1 | wc -l | tr -d ' ')"

echo "== a command that prints nothing yet, and a clean exit"
LOGGED_EXPECT_S=60 run_logged quiet0 --expect 1 -- bash -c 'sleep 3'
check "no output yet is said, the quiet line comes, the exit is 0" "0 1 1" \
  "$RC $(count '^== still running, .* in, no output yet$' "$OUT" | sed 's/^[1-9].*/1/') $(count '^== quiet for 2s' "$OUT")"
check "  nothing past its expected time at 3 seconds" 0 "$(count '^== past' "$OUT")"

echo "== the one-off's id on each beat, only when ONE_OFF_ID is set"
LOGGED_EXPECT_S=60 ONE_OFF_ID=d2c928ba run_logged withid --expect 1 -- bash -c 'echo hi; sleep 3'
check "a beat carries (one-off <id>), none is without it, the exit is 0" "0 1 0" \
  "$RC $([ "$(count '^== still running, .* in, last output [0-9]*s ago (one-off d2c928ba)$' "$OUT")" -ge 1 ] && echo 1 || echo 0) $(count '^== still running, .* in, last output [0-9a-z]* ago$' "$OUT")"
LOGGED_EXPECT_S=60 ONE_OFF_ID=d2c928ba run_logged withid0 --expect 1 -- bash -c 'sleep 3'
check "  the no-output beat carries it too" 1 "$([ "$(count '^== still running, .* in, no output yet (one-off d2c928ba)$' "$OUT")" -ge 1 ] && echo 1 || echo 0)"
LOGGED_EXPECT_S=60 run_logged noid --expect 1 -- bash -c 'echo hi; sleep 3'
check "  with no id the beats are as before" "0 0 1" \
  "$RC $(count '(one-off [0-9a-f]' "$OUT") $([ "$(count '^== still running, .* in, last output [0-9a-z]* ago$' "$OUT")" -ge 1 ] && echo 1 || echo 0)"

echo "== a command that does not exist"
run_logged nocmd --expect 1 -- ops-logged-no-such-command
check "exit 127, the log ends on it" "127 1" "$RC $(tail -n 1 "$LOGF" | grep -c '^== exit 127 after' || true)"

echo "== Ctrl-C: the command and the beat end with the runner, and the log ends on 130"
# the stand-in sends INT to its parent, the runner (a background job of a script ignores INT sent from outside)
# shellcheck disable=SC2016 # the stand-in's own shell expands them
run_logged intr --expect 1 -- bash -c 'echo up; sleep 20 & echo $! >"$0"; kill -s INT $PPID; wait' "$T/sleep.pid"
check "the exit is 130, the log ends on it" "130 1" "$RC $(tail -n 1 "$LOGF" | grep -c '^== exit 130 after' || true)"
check "  the stand-in wrote its sleep's pid" 1 "$([ -s "$T/sleep.pid" ] && echo 1 || echo 0)"
check "  the stand-in's sleep ends with the runner: its group is gone" 1 "$(sleep 0.3; if kill -0 "$(cat "$T/sleep.pid" 2>/dev/null || echo 999999)" 2>/dev/null; then echo 0; else echo 1; fi)"
check "  the scratch folder is gone" 0 "$(find "$T/tmp" -mindepth 1 | wc -l | tr -d ' ')"

echo "== a command that ends but leaves a child holding its output: the exit line and the code still come, bounded"
# shellcheck disable=SC2016 # the stand-in's own shell expands them
LOGGED_DRAIN_S=1 run_logged leftover --expect 1 -- bash -c 'echo up; sleep 30 & echo $! >"$0"; echo done; exit 7' "$T/left.pid"
check "the exit is the command's, the log ends on it" "7 1" "$RC $(tail -n 1 "$LOGF" | grep -c '^== exit 7 after 0m0[0-5]s$' || true)"
check "  the runner says what it ended" 1 "$(count '^== the command ended, but something it started still held its output for 1s: ended it$' "$OUT")"
check "  its own lines are there" "1 1" "$(count '^up$' "$OUT") $(count '^done$' "$OUT")"
check "  the child that held the pipe is gone" 1 "$(sleep 0.3; if kill -0 "$(cat "$T/left.pid" 2>/dev/null || echo 999999)" 2>/dev/null; then echo 0; else echo 1; fi)"
check "  the scratch folder is gone" 0 "$(find "$T/tmp" -mindepth 1 | wc -l | tr -d ' ')"

echo "== Ctrl-C after the command has ended, while a child still holds its output: the child ends too"
# shellcheck disable=SC2016
LOGGED_DRAIN_S=10 run_logged afterend --expect 1 -- bash -c 'sleep 30 & echo $! >"$0"; r=$PPID; ( sleep 1; kill -s INT $r ) >/dev/null 2>&1 & exit 0' "$T/after.pid"
check "the exit is 130, the log ends on it" "130 1" "$RC $(tail -n 1 "$LOGF" | grep -c '^== exit 130 after 0m0[0-5]s$' || true)"
check "  the child is gone" 1 "$(sleep 0.3; if kill -0 "$(cat "$T/after.pid" 2>/dev/null || echo 999999)" 2>/dev/null; then echo 0; else echo 1; fi)"

echo "== a command that stops itself (as one reading the terminal would): SIGTTIN is ignored, so it goes on"
# the stand-in has its own killer, in case a regression stops it for good
# shellcheck disable=SC2016
run_logged ttin --expect 1 -- bash -c 'me=$$; ( for _ in $(seq 1 80); do sleep 0.1; done; kill -s CONT $me; kill -s KILL $me ) >/dev/null 2>&1 & k=$!; kill -s TTIN $me; kill -s TTOU $me; echo survived; kill $k'
check "it survives both, exit 0" "0 1" "$RC $(count '^survived$' "$OUT")"

echo "== a command stopped dead (SIGSTOP): Ctrl-C ends it"
# shellcheck disable=SC2016
run_logged stopped --expect 1 -- bash -c 'echo $$ >"$0"; r=$PPID; me=$$; ( sleep 1; kill -s INT $r; sleep 8; kill -s CONT $me; kill -s KILL $me $r ) >/dev/null 2>&1 & kill -s STOP $me' "$T/stopped.pid"
check "the exit is 130, the log ends on it" "130 1" "$RC $(tail -n 1 "$LOGF" | grep -c '^== exit 130 after 0m0[0-5]s$' || true)"
check "  the stopped command is gone" 1 "$(sleep 0.3; if kill -0 "$(cat "$T/stopped.pid" 2>/dev/null || echo 999999)" 2>/dev/null; then echo 0; else echo 1; fi)"

echo "== Ctrl-C and a command that ignores TERM: KILL follows after the grace"
# shellcheck disable=SC2016
LOGGED_GRACE_S=1 run_logged stubborn --expect 1 -- bash -c 'trap "" TERM; echo $$ >"$0"; kill -s INT $PPID; for _ in $(seq 1 150); do sleep 0.2; done' "$T/stubborn.pid"
check "the exit is 130, the log ends on it" "130 1" "$RC $(tail -n 1 "$LOGF" | grep -c '^== exit 130 after 0m0[0-5]s$' || true)"
check "  the command is gone" 1 "$(sleep 0.3; if kill -0 "$(cat "$T/stubborn.pid" 2>/dev/null || echo 999999)" 2>/dev/null; then echo 0; else echo 1; fi)"

echo "== a runner killed outright writes no exit line: its screen copier ends by itself, within seconds"
# The terminal here is a pipe, whose reading end sees its end only once every process holding the writing end is gone:
# the screen copier is one of them. The stand-in writes the runner's pid (its own parent) and its own, and waits.
# shellcheck disable=SC2016
{ OPS_LOG_DIR=$T/logs bash "$OPS_DIR/logged.sh" --name killed --expect 1 -- bash -c 'echo "$PPID $$" >"$0"; exec sleep 30' "$T/killed.pid" 2>&1; } |
  { cat >"$T/killed.out"; : >"$T/killed.eof"; } &
for _ in $(seq 1 50); do [ -s "$T/killed.pid" ] && break; sleep 0.1; done
read -r runner command_pid <"$T/killed.pid"
kill -KILL "$runner"
kill -KILL "$command_pid" 2>/dev/null || true
for _ in $(seq 1 80); do [ -e "$T/killed.eof" ] && break; sleep 0.1; done
check "  the terminal is let go within 8 seconds: nothing the runner started still holds it" 1 "$([ -e "$T/killed.eof" ] && echo 1 || echo 0)"
if [ ! -e "$T/killed.eof" ]; then
  # a copier that would never end: the exit line it waits for, so the test leaves nothing behind
  echo '== exit 0 after 0m00s' >>"$(find "$T/logs" -name '*-killed-logged.log' | head -n 1)"
fi
wait 2>/dev/null || true

echo "== the run line hides what follows a flag named key, token, password or secret; the command still gets it"
# shellcheck disable=SC2016
run_logged secret --expect 1 -- bash -c '[ "$0" = --password=hun""ter2 ] && [ "$2" = abc""123 ] && [ "$4" = s3cr""3t ] && echo received' \
  --password=hunter2 --token abc123 --Secret s3cr3t --token --verbose
check "the command received the real values, exit 0" "0 1" "$RC $(count '^received$' "$OUT")"
check "  the run line shows *** and keeps the other arguments" 1 \
  "$(count '^== run: bash -c .* --password=\*\*\* --token \*\*\* --Secret \*\*\* --token --verbose (in ' "$OUT")"
check "  no value is in the log or on the terminal" "0 0" "$(grep -c -e hunter2 -e abc123 -e s3cr3t "$LOGF" || true) $(grep -c -e hunter2 -e abc123 -e s3cr3t <<<"$OUT" || true)"

echo "== the run line also hides a NAME=value word of a secret's name, what follows -p, and a flag named pass or auth; the command still gets it"
# shellcheck disable=SC2016
run_logged secret2 --expect 1 -- bash -c '[ "$0" = API_TOKEN=tok""en9 ] && [ "$1" = -p ] && [ "$2" = pw""77 ] && [ "$3" = --pass ] && [ "$4" = pa""ss5 ] && [ "$5" = --auth ] && [ "$6" = au""th6 ] && [ "$7" = --authfile=f""ile8 ] && [ "$8" = MODE=plain ] && echo received' \
  API_TOKEN=token9 -p pw77 --pass pass5 --auth auth6 --authfile=file8 MODE=plain
check "the command received the real values, exit 0" "0 1" "$RC $(count '^received$' "$OUT")"
check "  the run line shows *** for each and keeps the other words" 1 \
  "$(count '^== run: bash -c .* API_TOKEN=\*\*\* -p \*\*\* --pass \*\*\* --auth \*\*\* --authfile=\*\*\* MODE=plain (in ' "$OUT")"
check "  no value is in the log or on the terminal" "0 0" "$(grep -c -e token9 -e pw77 -e pass5 -e auth6 -e file8 "$LOGF" || true) $(grep -c -e token9 -e pw77 -e pass5 -e auth6 -e file8 <<<"$OUT" || true)"

echo "== a terminal that takes nothing (a pipe nobody reads) does not stop the log or the command"
mkfifo "$T/blocked.fifo"
( exec 7<>"$T/blocked.fifo"; exec sleep 60 ) &
holder=$!
# shellcheck disable=SC2016
big='i=0; while [ $i -lt 2000 ]; do echo "line $i xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"; i=$((i+1)); done; echo last'
began=$(date +%s)
RC=0
OPS_LOG_DIR=$T/logs LOGGED_DRAIN_S=1 bash "$OPS_DIR/logged.sh" --name blocked --expect 1 -- bash -c "$big" >"$T/blocked.fifo" 2>&1 || RC=$?
took=$(($(date +%s) - began))
kill "$holder" 2>/dev/null || true
wait "$holder" 2>/dev/null || true
LOGF=$(find "$T/logs" -name '*-blocked-logged.log' | head -n 1)
check "the exit is the command's, and it came in bounded time" "0 1" "$RC $([ "$took" -lt 15 ] && echo 1 || echo 0)"
check "  the log holds every line, the last one and the exit line" "2000 1 1" \
  "$(grep -c '^line ' "$LOGF") $(grep -c '^last$' "$LOGF") $(tail -n 1 "$LOGF" | grep -c '^== exit 0 after ' || true)"

echo "== ops/watch-log.sh on the finished log: only the lines that change the next action, then its own exit"
unset LOGGED_QUIET_S LOGGED_EXPECT_S
export WATCH_POLL=1
run_logged over2 --expect 1 -- bash -c 'echo hello; echo "RED  one thing"; echo "  FAIL a check: wanted 1, got 2"; echo "  ok   fine"; exit 1'
RC=0
WOUT=$(bash "$OPS_DIR/watch-log.sh" "$LOGF" --silence 5 2>&1) || RC=$?
check "it exits 0 after the exit line" 0 "$RC"
check "  it passes the start, the expect, the RED, the FAIL and the exit lines" "5" "$(grep -c -E '^(== over2 logged started|== expect|RED  one thing|  FAIL a check|== exit 1 after)' <<<"$WOUT")"
check "  and nothing else" 5 "$(wc -l <<<"$WOUT" | tr -d ' ')"
RC=0
WOUT=$(bash "$OPS_DIR/watch-log.sh" "$T/logs/$(basename "$(find "$T/logs" -name '*-over-logged.log')")" --silence 5 2>&1) || RC=$?
check "  a log with the quiet and the overrun lines passes both" "1 1" "$(count '^== quiet' "$WOUT") $(count '^== past' "$WOUT")"
check "  and never a beat" 0 "$(count '^== still running' "$WOUT")"

echo "== ops/watch-log.sh: the silence line, then its own exit when the runner is seen dead twice"
printf '== x logged started now\n== expect: 1 minute, to end about 12:00; the log is here\nworking\n' >"$T/dead.log"
RC=0
WOUT=$(bash "$OPS_DIR/watch-log.sh" "$T/dead.log" --silence 2 2>&1) || RC=$?
check "exit 3, the silence line twice" "3 2" "$RC $(count '^== watcher: no line for 2s, the runner may be dead$' "$WOUT")"
check "  a line in between resets it: written once, seen dead once, then the exit line ends it" "0 1" "$(
  rm -f "$T/late.log"
  printf '== y logged started now\n' >"$T/late.log"
  ( sleep 3; echo '== exit 0 after 0m03s' >>"$T/late.log" ) &
  RC=0
  WOUT=$(bash "$OPS_DIR/watch-log.sh" "$T/late.log" --silence 2 2>&1) || RC=$?
  wait
  echo "$RC $(count '^== watcher: no line' "$WOUT")"
)"

echo "== ops/watch-log.sh: a gate's own '== exit' line inside the output does not end it, the runner's does"
printf '== g logged started now\n== exit 0\nRED  after the gate\n== exit 1 after 0m05s\nnever\n' >"$T/gate.log"
RC=0
WOUT=$(bash "$OPS_DIR/watch-log.sh" "$T/gate.log" --silence 5 2>&1) || RC=$?
check "it ends 0 on the runner's line, and passes the RED after the gate's line" "0 3 1" "$RC $(wc -l <<<"$WOUT" | tr -d ' ') $(count '^RED  after the gate$' "$WOUT")"

echo "== ops/watch-log.sh waits for a log that does not exist yet"
(
  sleep 2
  printf '== z logged started now\n== exit 0 after 0m00s\n' >"$T/later.log"
) &
RC=0
WOUT=$(bash "$OPS_DIR/watch-log.sh" "$T/later.log" --silence 30 2>&1) || RC=$?
wait
check "it prints the start and the exit, and ends 0" "0 2" "$RC $(wc -l <<<"$WOUT" | tr -d ' ')"

echo "== ops/watch-log.sh --name: armed before the run, it takes the first log of that name that is new"
mkdir -p "$T/logs"
printf '== OLD logged started now\n== exit 0 after 0m01s\n' >"$T/logs/2000-01-01-000000-armedrun-logged.log"
WATCH_POLL=1 bash "$OPS_DIR/watch-log.sh" --name armedrun --dir "$T/logs" --silence 30 >"$T/armed.out" 2>&1 &
watcher=$!
sleep 2
check "  nothing printed while no new log exists" 0 "$(wc -c <"$T/armed.out" | tr -d ' ')"
run_logged armedrun --expect 1 -- bash -c 'echo hi; echo "RED  seen"; exit 0'
RC=0
wait "$watcher" || RC=$?
check "it ends 0 on the new run's exit line, never reading the old log" "0 0 1 1 1" \
  "$RC $(grep -c OLD "$T/armed.out") $(grep -c '^== armedrun logged started' "$T/armed.out") $(grep -c '^RED  seen$' "$T/armed.out") $(grep -c '^== exit 0 after' "$T/armed.out")"
RC=0
bash "$OPS_DIR/watch-log.sh" --name x "$T/x.log" >/dev/null 2>&1 || RC=$?
check "a path with --name: exit 2" 2 "$RC"
RC=0
bash "$OPS_DIR/watch-log.sh" --dir "$T" "$T/x.log" >/dev/null 2>&1 || RC=$?
check "--dir without --name: exit 2" 2 "$RC"

echo "== ops/watch-log.sh refuses a bad call"
RC=0
bash "$OPS_DIR/watch-log.sh" >/dev/null 2>&1 || RC=$?
check "no log: exit 2" 2 "$RC"
RC=0
bash "$OPS_DIR/watch-log.sh" "$T/x.log" --silence soon >/dev/null 2>&1 || RC=$?
check "a silence that is not seconds: exit 2" 2 "$RC"

[ "$fail" = 0 ] || { echo "ops/logged-test.sh: FAILURES"; exit 1; }
TESTS_ENDED=1
echo "ops/logged-test.sh: all checks passed"
