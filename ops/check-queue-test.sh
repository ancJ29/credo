#!/usr/bin/env bash
# ops/check-queue-test.sh: ops/check-queue.sh, each mode and the runner run whole on a stand-in credo root under the
# test's own temp folder (a bare repo with pre-merge, wip-x, wip-y, orch and a non-wip worktree, a stand-in
# ops/gate.sh in each that prints the gate's [n/5] lines and ends as the file <root>/gate-mode says, and stand-ins for ops/test.sh,
# walk/run.sh, pnpm and make for the other menu items, each ending as its own mode file says; stand-ins for uptime
# and caffeinate first on PATH; its own queue, gate lock and shared lock): the real <credo root>/.check-queue, .gate-lock,
# /tmp/claude-<uid>/test-run.lock and logs/ are never read or written. The ticks are one second (QUEUE_TICK, QUEUE_POLL).
# Every process it starts ends inside it: each runner is stopped or ends by itself, the stand-in gates' sleeps end with
# their group, and the end checks that none is left. ops/test.sh runs it as one section; it also runs alone.
# Expected length: about 100 seconds (80 before the demo watcher cases, measured 2026-12-01; the full file 2026-12-05), 183 checks; CQ_TEST_ONLY=demo runs the demo watcher cases alone, about 20 seconds.
# shellcheck disable=SC2012,SC2030,SC2031,SC2059 # file names the test itself made; the subshells set their own queue folder; put's format is the test's own
set -uo pipefail
OPS_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
fail=0
check() { # name wanted got
  if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1: wanted '$2', got '$3'"; fail=1; fi
}
T=$(mktemp -d "${TMPDIR:-/tmp}/credo-cq-test.XXXXXX")
T=$(cd "$T" && pwd -P)
PIDS='' LIVE='' HBPIDS=''
cleanup() {
  local p
  { kill "$WATCHDOG" && wait "$WATCHDOG"; } 2>/dev/null || true
  # a stopped process takes no TERM: the demo's stand-ins are killed outright
  for p in $HBPIDS; do kill -KILL "$p" 2>/dev/null || true; done
  for p in $PIDS; do kill -TERM "$p" 2>/dev/null || true; done
  [ -z "$LIVE" ] || kill "$LIVE" 2>/dev/null || true
  [ ! -f "$T/slow.pid" ] || kill "$(cat "$T/slow.pid")" 2>/dev/null || true
  sleep 0.3
  rm -rf "$T"
}
trap cleanup EXIT
# a watchdog: a hang anywhere (a wait that never ends, a process holding the output) becomes one named failure instead of a
# silent step timeout. CQ_TEST_LIMIT seconds after the start it signals the test, which names the line it is at and ends.
CQ_LIMIT=${CQ_TEST_LIMIT:-540}
trap 'echo "  FAIL the test was still running after ${CQ_LIMIT} s, at line $LINENO of ops/check-queue-test.sh"; fail=1; exit 1' USR1
bash -c 'sleep "$1"; kill -USR1 "$2"' _ "$CQ_LIMIT" "$$" >/dev/null 2>&1 &
WATCHDOG=$!
export TMPDIR=$T/tmp
mkdir -p "$TMPDIR" "$T/bin"
# job control: a background job then takes an INT sent to it (Ctrl-C's case)
set -m
# a git that signs, reads a global file or a hook of the human's would break the stand-in repo
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
unset ONE_OFF_ID GATE_HOLDER GATE_LOCK GATE_RUN_LOCK OPS_LOG_DIR CI WALK_OS QUEUE_DIR
SHARED=$T/shared/test-run.lock
export QUEUE_SHARED_LOCK=$SHARED QUEUE_TICK=1 QUEUE_POLL=0.15

# ---- the stand-in credo root
R=$T/credo
Q=$R/.check-queue
CQ=$R/pre-merge/ops/check-queue.sh
mkdir -p "$R" "$T/seed/ops"
git init -q --bare "$R/.bare"
echo 'gitdir: ./.bare' >"$R/.git"
cp "$OPS_DIR/check-queue.sh" "$OPS_DIR/lib.sh" "$OPS_DIR/logged.sh" "$OPS_DIR/c-storage.service" "$OPS_DIR/audit-backbone.service" "$T/seed/ops/"
cat >"$T/seed/ops/gate.sh" <<'GATE'
#!/usr/bin/env bash
# the stand-in gate: what it prints and how it ends is the file <credo root>/gate-mode
root=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
mode=$(cat "$root/gate-mode" 2>/dev/null || echo green)
{
  echo "call pkg=${1:-} cwd=$PWD holder=${GATE_HOLDER:-unset} mode=$mode"
  echo "gate-owner $(cat "$root/.gate-lock/owner" 2>/dev/null || echo none)"
  echo "shared $([ -d '@SHARED@' ] && echo held || echo free) $(cat '@SHARED@/owner' 2>/dev/null)"
  echo "env GATE_LOCK=${GATE_LOCK:-unset} CI=${CI:-unset} WALK_OS=${WALK_OS:-unset} QUEUE_TICK=${QUEUE_TICK:-unset} LOGGED_TICK=${LOGGED_TICK:-unset} OPS_LOG_DIR=${OPS_LOG_DIR:-unset} RESOLVED_WRITE=${RESOLVED_WRITE:-unset}"
} >>"$root/gate-calls"
s() { printf '[%s/5] %s (0m0%ss)\n' "$1" "$2" "$1"; }
case $mode in
  green)
    s 1 typecheck; s 2 eslint; s 3 prettier; s 4 test; s 5 knip
    echo "== steps: typecheck 0 eslint 0 prettier 0 test 0 knip 0"; echo "== green"; exit 0 ;;
  cov)
    s 1 typecheck; s 2 eslint; s 3 prettier; s 4 test
    echo " FAIL  src/stack.test.ts > a stack > keeps the order"
    echo " × a stack keeps the order 3ms"
    echo "ERROR: Coverage for lines (99.48%) does not meet global threshold (100%)"
    echo "ERROR: Coverage for branches (98.00%) does not meet global threshold (100%)"
    echo "File      | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s"
    echo "All files |     100 |      100 |     100 |     100 |"
    echo " stack.ts |   88.18 |      100 |     100 |   88.18 | 50-66"
    echo "RED  test @credo/ui exit 1"
    s 5 knip
    echo "== steps: typecheck 0 eslint 0 prettier 0 test 1 knip 0"; echo "== red"; exit 1 ;;
  prettier)
    s 1 typecheck; s 2 eslint; s 3 prettier
    echo "[warn] src/a.ts"; echo "[warn] Code style issues found in the above file. Run Prettier with --write to fix."
    echo "RED  prettier exit 1"
    s 4 test; s 5 knip
    echo "== steps: typecheck 0 eslint 0 prettier 1 test 0 knip 0"; echo "== red"; exit 1 ;;
  commit)
    s 1 typecheck
    git -c user.name=t -c user.email=t@t -c commit.gpgsign=false commit -q --allow-empty -m moved
    echo "== steps: typecheck 0 eslint 0 prettier 0 test 0 knip 0"; exit 0 ;;
  liar)
    s 1 typecheck
    echo "== exit 0"; echo "== steps: typecheck 0 eslint 0 prettier 0 test 0 knip 0"; exit 1 ;;
  slow)
    s 1 typecheck
    sleep 60 &
    echo $! >"$root/slow.pid"
    wait ;;
  sigs)
    s 1 typecheck
    perl -e 'print "sigs INT=", $SIG{INT} // "default", " QUIT=", $SIG{QUIT} // "default", "\n"'
    echo "stdin $([ -t 0 ] && echo terminal || echo not-a-terminal) bytes=$(wc -c | tr -d ' ')"
    echo "== steps: typecheck 0 eslint 0 prettier 0 test 0 knip 0"; echo "== green"; exit 0 ;;
  selfint)
    s 1 typecheck
    trap 'echo got-int; exit 7' INT
    sleep 60 &
    echo $! >"$root/slow.pid"
    kill -INT $$
    wait ;;
  intr)
    s 1 typecheck
    kill -INT "$(sed -n 's/^pid=\([0-9]*\) .*/\1/p' "$root/.check-queue/runner.lock/owner")"
    sleep 60 &
    echo $! >"$root/slow.pid"
    wait ;;
  demoprobe | demored | demointr)
    # which of the test's heartbeat files (<root>/hb-*, one a stand-in process) stand still while this gate runs
    s 1 typecheck
    for f in "$root"/hb-*; do cat "$f" >"$f.a"; done
    sleep 0.7
    for f in "$root"/hb-*; do
      case $f in *.a) continue ;; esac
      if [ "$(cat "$f")" = "$(cat "$f.a")" ]; then echo "$(basename "$f") paused"; else echo "$(basename "$f") running"; fi
    done >>"$root/demo-probe"
    rm -f "$root"/hb-*.a
    if [ "$mode" = demointr ]; then
      kill -INT "$(sed -n 's/^pid=\([0-9]*\) .*/\1/p' "$root/.check-queue/runner.lock/owner")"
      sleep 60 &
      echo $! >"$root/slow.pid"
      wait
    fi
    echo "== steps: typecheck 0 eslint 0 prettier 0 test 0 knip 0"
    if [ "$mode" = demored ]; then echo "== red"; exit 1; fi
    echo "== green"; exit 0 ;;
esac
GATE
sed -i.bak "s|@SHARED@|$SHARED|g" "$T/seed/ops/gate.sh" && rm -f "$T/seed/ops/gate.sh.bak"
# the stand-in ops/test.sh, walk/run.sh and the pin file, services and visual test of the menu's other items; each ends as a file in
# <credo root> says (optest-mode, walk-mode), and records how it was called
mkdir -p "$T/seed/walk" "$T/seed/visual/src" "$T/seed/services/c-storage" "$T/seed/services/audit-backbone"
cat >"$T/seed/ops/test.sh" <<'OPTEST'
#!/usr/bin/env bash
root=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
mode=$(cat "$root/optest-mode" 2>/dev/null || echo ok)
echo "call cwd=$PWD mode=$mode args=$#" >>"$root/optest-calls"
echo "== section one"
case $mode in
  ok) echo "ops/test.sh: all checks passed"; exit 0 ;;
  early) echo "syntax error near line 9"; exit 0 ;;
  fail) echo "  FAIL case 3: wanted 'a', got 'b'"; echo "ops/test.sh: FAILURES"; exit 1 ;;
esac
OPTEST
cat >"$T/seed/walk/run.sh" <<'WALK'
#!/usr/bin/env bash
root=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
mode=$(cat "$root/walk-mode" 2>/dev/null || echo green)
{
  echo "call n=$# cwd=$PWD holder=${GATE_HOLDER:-unset} mode=$mode"
  i=0
  for a in "$@"; do i=$((i + 1)); printf 'arg%s=%s\n' "$i" "$a"; done
} >>"$root/walk-calls"
case $mode in
  green) echo "[1/1] services"; echo "== only: 1 of 1 tests green, 0 screens moved, 0 new; a part of $1, not the verdict"; echo "== done"; exit 0 ;;
  refused) echo "== refused: another walk, stack or fake of credo's is running"; exit 2 ;;
  noline) echo "[1/1] services"; echo "== done"; exit 0 ;;
  red) echo "== only: red: 0 of 1 tests green"; exit 1 ;;
  twonoline) echo "something broke"; exit 2 ;;
esac
WALK
echo "pinned a" >"$T/seed/visual/src/resolved.pinned.txt"
echo "// test" >"$T/seed/visual/src/resolved.test.ts"
echo "check:" >"$T/seed/services/c-storage/Makefile"
echo "check:" >"$T/seed/services/audit-backbone/Makefile"
git -C "$T/seed" init -q -b pre-merge
git -C "$T/seed" add -A
git -C "$T/seed" -c commit.gpgsign=false commit -q -m "stand-in ops"
git -C "$T/seed" push -q "$R/.bare" pre-merge
git -C "$R" worktree add -q pre-merge pre-merge
git -C "$R" worktree add -q -b x wip-x pre-merge
git -C "$R" worktree add -q -b y wip-y pre-merge
git -C "$R" worktree add -q -b orchestrator orch pre-merge
git -C "$R" worktree add -q -b main main pre-merge
# stand-ins: the load (a file the test writes) and caffeinate (records its call, then runs the command)
echo 1.50 >"$T/load"
cat >"$T/bin/uptime" <<UPT
#!/bin/sh
printf '12:00  up 1 day, 3 users, load averages: %s 1.00 1.00\n' "\$(cat "$T/load")"
UPT
cat >"$T/bin/caffeinate" <<CAF
#!/bin/sh
echo "caffeinate \$*" >>"$T/caffeinate.calls"
shift
exec "\$@"
CAF
# pnpm: the pins' stand-in, called in the worktree; its mode is <root>/pins-mode (same, write, other, red)
cat >"$T/bin/pnpm" <<'PNPM'
#!/bin/sh
[ "$1" = --version ] && { echo 9.9.9; exit 0; }
root=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
mode=$(cat "$root/pins-mode" 2>/dev/null || echo same)
echo "call cwd=$PWD RESOLVED_WRITE=${RESOLVED_WRITE:-unset} mode=$mode args=$*" >>"$root/pins-calls"
case $mode in
  same) ;;
  write) printf 'pinned b\npinned c\n' >visual/src/resolved.pinned.txt ;;
  other) printf 'pinned b\n' >visual/src/resolved.pinned.txt; echo x >stray-from-pins.txt ;;
  red) printf 'pinned b\n' >visual/src/resolved.pinned.txt; exit 1 ;;
esac
exit 0
PNPM
# make: the Go services' stand-in, records where it ran
cat >"$T/bin/make" <<'MAKE'
#!/bin/sh
root=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
echo "call cwd=$PWD args=$*" >>"$root/make-calls"
if [ "$(cat "$root/make-mode" 2>/dev/null)" = fail ]; then
  printf -- '--- FAIL: TestX (0.00s)\nFAIL\texample/pkg\t0.2s\ncoverage: these lines run in production and no test runs them -\n  internal/a.go:12-14\n'
  exit 2
fi
echo "coverage: 100 % of statements outside cmd/server"
exit 0
MAKE
# ps: the demo's stand-ins register their command line in $T/psdir/<pid> (one file a process, the text ps would print);
# `ps -axww -o pid=,command=` lists them and `ps -ww -p <pid> -o command=` reads one; any other call is the real ps, with its arguments as they came (an earlier version shifted them away, and the real ps
# then listed this shell's own processes: on Linux a live runner's command line read as another process's)
mkdir -p "$T/psdir"
cat >"$T/bin/ps" <<PS
#!/bin/sh
list=0 pid='' prev=''
for a in "\$@"; do
  case "\$a" in -axww) list=1 ;; esac
  [ "\$prev" != -p ] || pid=\$a
  prev=\$a
done
if [ "\$list" = 1 ]; then
  for f in "$T"/psdir/*; do [ -f "\$f" ] && printf '%s %s\n' "\$(basename "\$f")" "\$(cat "\$f")"; done
  exit 0
fi
if [ -n "\$pid" ] && [ -f "$T/psdir/\$pid" ]; then cat "$T/psdir/\$pid"; exit 0; fi
exec /bin/ps "\$@"
PS
chmod +x "$T/bin/uptime" "$T/bin/caffeinate" "$T/bin/pnpm" "$T/bin/make" "$T/bin/ps"
export PATH=$T/bin:$PATH
sleep 120 &
LIVE=$!

# ---- helpers
count() { grep -c -- "$1" "$2" 2>/dev/null || true; }
await() { # <seconds> <command...>: until the command succeeds; when the bound ends it says what it waited for
  local n=$1 i
  shift
  for i in $(seq 1 $((n * 10))); do
    if "$@" >/dev/null 2>&1; then return 0; fi
    sleep 0.1
  done
  echo "  note: waited $n s and gave up: $*"
  return 1
}
ended() { ! kill -0 "$1" 2>/dev/null; }
# reap <pid> <seconds> <what>: waits for a background job's end, never longer than the bound; at the bound it names what it
# waited for, counts a failure and kills it; RRC is its exit code
reap() {
  RRC=0
  if ! await "$2" ended "$1"; then
    echo "  FAIL $3: still running after $2 s (pid $1): killed"
    fail=1
    kill -KILL "$1" 2>/dev/null || true
  fi
  wait "$1" 2>/dev/null || RRC=$?
}
N_RUN=0 N_ID=0 RPID='' ROUT='' ID='' REQRC=0
start_runner() { # [VAR=value ...]: a runner in the background; RPID, ROUT
  N_RUN=$((N_RUN + 1))
  ROUT=$T/runner-$N_RUN.out
  env "$@" bash "$CQ" >"$ROUT" 2>&1 &
  RPID=$!
  PIDS="$PIDS $RPID"
  await 15 grep -q '^== idle' "$ROUT"
}
stop_runner() { # asks the runner to stop, waits for its end; RRC
  bash "$CQ" --stop >/dev/null 2>&1
  reap "$RPID" 15 "the runner's end after --stop"
}
askx() { # <worktree> <item> [--key value ...]: queues a request of any item for the worktree's tip; ID, REQRC; a refusal is a FAIL in the writer's words
  local wt=$1 item=$2 out
  shift 2
  N_ID=$((N_ID + 1))
  ID=$(printf 'cmd-%06x' $((0xaa0000 + N_ID)))
  REQRC=0
  out=$(bash "$CQ" --request --id "$ID" --check "$item" "$@" --worktree "$wt" --commit "$(git -C "$wt" rev-parse HEAD)" --by test 2>&1) || REQRC=$?
  if [ "$REQRC" != 0 ]; then echo "  FAIL askx $item: the writer refused a request the case expected queued (exit $REQRC): $(printf '%s' "$out" | head -n 2 | cut -c1-300)"; fail=1; fi
}
ask() { # <worktree> <pkg> [<commit>]: queues a request; ID, REQRC; a refusal is a FAIL in the writer's words
  local out
  N_ID=$((N_ID + 1))
  ID=$(printf 'cmd-%06x' $((0xaa0000 + N_ID)))
  REQRC=0
  out=$(bash "$CQ" --request --id "$ID" --check gate --pkg "$2" --worktree "$1" --commit "${3:-$(git -C "$1" rev-parse HEAD)}" --by test 2>&1) || REQRC=$?
  if [ "$REQRC" != 0 ]; then echo "  FAIL ask gate $2: the writer refused a request the case expected queued (exit $REQRC): $(printf '%s' "$out" | head -n 2 | cut -c1-300)"; fail=1; fi
}
vf() { echo "$Q/done/$1.verdict"; }
await_verdict() { await "${2:-30}" test -f "$(vf "$1")"; }
field() { sed -n "s/^$2: //p" "$(vf "$1")" | head -n 1; } # <id> <key>
calls() { count '^call ' "$R/gate-calls"; }
locks_free() { if [ ! -d "$R/.gate-lock" ] && [ ! -d "$SHARED" ]; then echo free; else echo held; fi; }
hold() { # <lock folder> <id>: a lock held by a live process of the test's
  mkdir -p "$(dirname "$1")"
  mkdir "$1"
  echo "pid=$LIVE id=$2 started=T epoch=$(date +%s) script= log=none" >"$1/owner"
}
unhold() { rm -f "$1/owner"; rmdir "$1" 2>/dev/null || true; }
gate_mode() { echo "$1" >"$R/gate-mode"; }
queue_files_n() { find "$Q" -type f 2>/dev/null | wc -l | tr -d ' '; }
REAL_QUEUE_BEFORE=$(ls -d "$OPS_DIR"/../../.check-queue 2>/dev/null || echo none)

# demo_cases: the demo's watcher section; CQ_TEST_ONLY=demo runs it alone (about 30 seconds), else it runs last
demo_cases() {
WX=${WX:-$R/wip-x}
echo "== the local demo's UI watcher is paused while a gate or whole check runs, and resumed on green, red and Ctrl-C; no demo is a no-op"
# stand-ins: a keeper and a watcher are processes that count in a file (<root>/hb-*): a stopped one stops counting. Each is
# registered in $T/psdir with the command line the real one has (ps is the stand-in above), and only the watcher of this root is paused.
hb_start() { # <name> <registered command line> [<folder it runs in>]: a counter in <root>/hb-<name>; HBP
  bash -c 'cd "$2" || exit 1; i=0; while :; do i=$((i + 1)); echo "$i" >"$1"; sleep 0.1; done' _ "$R/hb-$1" "${3:-.}" >/dev/null 2>&1 &
  HBP=$!
  HBPIDS="$HBPIDS $HBP"
  printf '%s\n' "$2" >"$T/psdir/$HBP"
}
hb_moves() { local a; a=$(cat "$R/hb-$1" 2>/dev/null || echo 0); sleep 0.5; [ "$(cat "$R/hb-$1" 2>/dev/null || echo 0)" != "$a" ]; }
hb_state() { if hb_moves "$1"; then echo running; else echo paused; fi; }
demo_lines() { count "== demo: $1" "$2"; } # <text> <log>
# the watcher is told apart by its folder (/proc/<pid>/cwd on Linux, lsof on a Mac, for the relative path the real one has); relwatch has
# a relative path and runs in this root, so the runner reads its folder from the operating system, as on each platform
hb_start watch "node --import tsx $R/pre-merge/scripts/src/local-main.ts up --watch"
WATCH=$HBP
mkdir -p "$R/pre-merge/scripts"
hb_start relwatch "node --import tsx src/local-main.ts up --watch" "$R/pre-merge/scripts"
RELWATCH=$HBP
hb_start shwrap "sh -c node --import tsx $R/pre-merge/scripts/src/local-main.ts up --watch"
SHWRAP=$HBP
hb_start other "node --import tsx /elsewhere/credo/pre-merge/scripts/src/local-main.ts up --watch"
OTHER=$HBP
hb_start keeper "node --import tsx $R/pre-merge/scripts/src/local-main.ts keep $R"
KEEPHB=$HBP
mkdir -p "$R/.local-env"
printf '{\n  "ports": {\n    "front": 3180\n  },\n  "keeper": %s,\n  "dataDir": "x"\n}\n' "$KEEPHB" >"$R/.local-env/handle.json"
HANDLE_BEFORE=$(cksum <"$R/.local-env/handle.json")
rm -f "$R/demo-probe"
gate_mode demoprobe
start_runner
ask "$WX" ui
DEMO1=$ID
await_verdict "$DEMO1" || true
check "a gate with the demo up: green, exit 0" "green 0" "$(field "$DEMO1" verdict) $(field "$DEMO1" exit)"
check "  during the gate only the watchers of this root (its path absolute, and relative with the folder read from the system) stood still; the sh -c of it, another root's, and the keeper ran" "hb-keeper running hb-other running hb-relwatch paused hb-shwrap running hb-watch paused" \
  "$(sort "$R/demo-probe" | tr '\n' ' ' | sed 's/ $//')"
check "  after it the watcher counts again" running "$(hb_state watch)"
check "  one line each, naming the pid, in the runner's terminal" "1 1" "$(demo_lines "the UI watcher (pid $WATCH) is paused" "$ROUT") $(demo_lines "the UI watcher (pid $WATCH) is resumed" "$ROUT")"
check "  the pause is after both locks and before the check starts, the resume after the check ended" "1" \
  "$(awk -v w="$WATCH" '/^== shared lock .* taken by/ {t = NR} index($0, "== demo: the UI watcher (pid " w ") is paused") {p = NR} /^== check .* starts at/ {s = NR} index($0, "== demo: the UI watcher (pid " w ") is resumed") {r = NR} /^== check .* ended at/ {e = NR; exit} END {print (t < p && p < s && s < r && r < e) ? 1 : 0}' "$ROUT")"
check "  the keeper, the lookalikes and the handle were left as they were" "1 1 1 1" \
  "$(demo_lines "the UI watcher (pid $SHWRAP)" "$ROUT" | grep -c '^0$') $(demo_lines "the UI watcher (pid $OTHER)" "$ROUT" | grep -c '^0$') $(demo_lines "the UI watcher (pid $KEEPHB)" "$ROUT" | grep -c '^0$') $([ "$(cksum <"$R/.local-env/handle.json")" = "$HANDLE_BEFORE" ] && echo 1 || echo 0)"
check "  the handle's keys are not in the log" 0 "$(grep -c '3180' "$ROUT")"
rm -f "$R/demo-probe"
gate_mode demored
ask "$WX" ui
DEMO2=$ID
await_verdict "$DEMO2" || true
check "a red gate: red, and the watcher is paused during it and resumed after" "red paused running" "$(field "$DEMO2" verdict) $(grep '^hb-watch ' "$R/demo-probe" | cut -d' ' -f2) $(hb_state watch)"
rm -f "$R/demo-probe"
gate_mode demoprobe
askx "$WX" whole
DEMO3=$ID
await_verdict "$DEMO3" || true
check "a whole check is paused for too: green, paused during, running after" "green paused running" "$(field "$DEMO3" verdict) $(grep '^hb-watch ' "$R/demo-probe" | cut -d' ' -f2) $(hb_state watch)"
stop_runner
rm -f "$R/demo-probe" "$R/slow.pid"
gate_mode demointr
start_runner
ask "$WX" ui
DEMO4=$ID
reap "$RPID" 20 "the runner's end"
SLOWPID=$(cat "$R/slow.pid" 2>/dev/null || echo 0)
check "Ctrl-C during a gate: the runner exits 130, the verdict is stopped, the watcher was paused and counts again" "130 stopped paused running" \
  "$RRC $(field "$DEMO4" verdict) $(grep '^hb-watch ' "$R/demo-probe" | cut -d' ' -f2) $(hb_state watch)"
check "  and its resume is one logged line" 1 "$(demo_lines "the UI watcher (pid $WATCH) is resumed" "$ROUT")"
[ "$SLOWPID" = 0 ] || kill "$SLOWPID" 2>/dev/null || true
# no demo: no handle, a dead keeper, no watcher; each is one line, nothing paused, the gate runs as before
rm -f "$R/demo-probe" "$R/slow.pid"
gate_mode demoprobe
mv "$R/.local-env" "$R/.local-env.away"
start_runner
ask "$WX" ui
DEMO5=$ID
await_verdict "$DEMO5" || true
check "no demo (no handle): green, the watcher untouched, one line says so" "green running 1" \
  "$(field "$DEMO5" verdict) $(grep '^hb-watch ' "$R/demo-probe" | cut -d' ' -f2) $(demo_lines 'no handle in' "$ROUT")"
mv "$R/.local-env.away" "$R/.local-env"
printf '{\n  "keeper": 99999999\n}\n' >"$R/.local-env/handle.json"
rm -f "$R/demo-probe"
ask "$WX" ui
DEMO6=$ID
await_verdict "$DEMO6" || true
check "a handle whose keeper is gone: green, the watcher untouched, one line says so" "green running 1" \
  "$(field "$DEMO6" verdict) $(grep '^hb-watch ' "$R/demo-probe" | cut -d' ' -f2) $(demo_lines "the handle's keeper 99999999 is not a live keeper" "$ROUT")"
printf '{\n  "keeper": %s\n}\n' "$KEEPHB" >"$R/.local-env/handle.json"
rm -f "$T/psdir/$WATCH" "$T/psdir/$RELWATCH"
rm -f "$R/demo-probe"
ask "$WX" ui
DEMO7=$ID
await_verdict "$DEMO7" || true
check "a live keeper and no watcher: green, one line says so, no pause line beyond the first runner's" "green 1 0" \
  "$(field "$DEMO7" verdict) $(demo_lines "the keeper $KEEPHB is up but no UI watcher" "$ROUT") $(demo_lines "the UI watcher (pid $WATCH) is paused" "$ROUT" | sed -n '$p' | tr -d '\n')"
stop_runner
{ for p in $HBPIDS; do kill -KILL "$p" 2>/dev/null || true; reap "$p" 5 "a demo stand-in killed"; done; } 2>/dev/null
HBPIDS=''
rm -rf "$R/.local-env"
gate_mode green

}
finish_up() {
echo "== nothing of the test reached the real thing, and no process is left"
LEFT=0
for p in $PIDS; do kill -0 "$p" 2>/dev/null && LEFT=$((LEFT + 1)); done
[ ! -f "$R/slow.pid" ] || { kill -0 "$(cat "$R/slow.pid")" 2>/dev/null && LEFT=$((LEFT + 1)); }
check "every runner has ended" 0 "$LEFT"
check "  the real queue folder was not made by this test" "$REAL_QUEUE_BEFORE" "$(ls -d "$OPS_DIR"/../../.check-queue 2>/dev/null || echo none)"

[ "$fail" = 0 ] || { echo "ops/check-queue-test.sh: FAILURES"; exit 1; }
echo "ops/check-queue-test.sh: all checks passed"
}
if [ "${CQ_TEST_ONLY:-}" = demo ]; then
  demo_cases
  finish_up
  exit 0
fi

echo "== --request refuses each bad value: exit 2, one line naming why, nothing written"
refused() { # <name> <text> <args...>
  local name=$1 text=$2 out rc=0
  shift 2
  out=$(bash "$CQ" --request "$@" 2>&1) || rc=$?
  check "$name" "2 1 0" "$rc $(grep -c -- "^== refused: .*$text" <<<"$out" || true) $(queue_files_n)"
}
WX=$R/wip-x
SHA=$(git -C "$WX" rev-parse HEAD)
refused "an unknown check" "not on the menu" --id cmd-a00001 --check walk --pkg ui --worktree "$WX" --commit "$SHA"
refused "a package off the list" "is not one of" --id cmd-a00001 --check gate --pkg nope --worktree "$WX" --commit "$SHA"
refused "orch" "is not <credo root>/pre-merge or" --id cmd-a00001 --check gate --pkg ui --worktree "$R/orch" --commit "$SHA"
refused "a worktree that is not a pre-merge or wip one" "is not <credo root>/pre-merge or" --id cmd-a00001 --check gate --pkg ui --worktree "$R/main" --commit "$SHA"
refused "a path outside the credo root" "is not <credo root>/pre-merge or" --id cmd-a00001 --check gate --pkg ui --worktree /tmp/elsewhere --commit "$SHA"
refused "a path with .." "has a '.', '..' or empty part" --id cmd-a00001 --check gate --pkg ui --worktree "$WX/../orch" --commit "$SHA"
refused "a relative path" "is not an absolute path" --id cmd-a00001 --check gate --pkg ui --worktree wip-x --commit "$SHA"
refused "a worktree git does not list" "does not list" --id cmd-a00001 --check gate --pkg ui --worktree "$R/wip-none" --commit "$SHA"
refused "the old exp-pre-merge place" "is an old place: a check runs on $R/pre-merge or $R/wip-<slug> now" --id cmd-a00001 --check gate --pkg ui --worktree "$R/exp-pre-merge" --commit "$SHA"
refused "the old exp-wip-<slug> place" "is an old place: a check runs on $R/pre-merge or $R/wip-<slug> now" --id cmd-a00001 --check gate --pkg ui --worktree "$R/exp-wip-x" --commit "$SHA"
for rs in main pre-merge orchestrator experiment; do
  refused "a slug that would make branch $rs" "would be branch $rs, which is never run" --id cmd-a00001 --check gate --pkg ui --worktree "$R/wip-$rs" --commit "$SHA"
done
refused "a commit that is not hex" "is not 7 to 40 lowercase hex" --id cmd-a00001 --check gate --pkg ui --worktree "$WX" --commit zzzzzzz
refused "a commit too short" "is not 7 to 40 hex" --id cmd-a00001 --check gate --pkg ui --worktree "$WX" --commit abc12
refused "an id that is not cmd- and six hex" "is not cmd- and six hex" --id cmd-xyz --check gate --pkg ui --worktree "$WX" --commit "$SHA"
refused "a control character in --by" "control character" --id cmd-a00001 --check gate --pkg ui --worktree "$WX" --commit "$SHA" --by "$(printf 'a\tb')"
refused "a newline in --by" "control character" --id cmd-a00001 --check gate --pkg ui --worktree "$WX" --commit "$SHA" --by "$(printf 'a\nb')"
refused "a value twice" "given twice" --id cmd-a00001 --id cmd-a00002 --check gate --pkg ui --worktree "$WX" --commit "$SHA"
refused "a missing value" "all required" --id cmd-a00001 --check gate --pkg ui --worktree "$WX"
refused "an unknown parameter" "unknown parameter" --run "touch $T/pwned"
echo "== hostile values: refused before anything ran or was written"
refused "a command substitution in the worktree" "holds a character outside" --id cmd-a00001 --check gate --pkg ui --worktree "$WX\$(touch $T/pwned1)" --commit "$SHA"
refused "a semicolon in the package" "is not one of" --id cmd-a00001 --check gate --pkg "ui;touch $T/pwned2" --worktree "$WX" --commit "$SHA"
refused "backticks in the commit" "is not 7 to 40 lowercase hex" --id cmd-a00001 --check gate --pkg ui --worktree "$WX" --commit "\`touch $T/pwned3\`"
refused "a newline in the worktree" "holds a character outside" --id cmd-a00001 --check gate --pkg ui --worktree "$(printf '%s\ntouch %s' "$WX" "$T/pwned4")" --commit "$SHA"
refused "a command in the id" "is not cmd- and six hex" --id "cmd-aaaaaa;touch $T/pwned5" --check gate --pkg ui --worktree "$WX" --commit "$SHA"
check "  nothing the values named ran" 0 "$(ls "$T"/pwned* 2>/dev/null | wc -l | tr -d ' ')"

echo "== the menu's values: an item takes its own keys and values from a fixed list or shape, or the writer refuses, nothing written"
T201=$(printf 'a%.0s' $(seq 1 201))
T41=$(printf 'a%.0s' $(seq 1 41))
refused "an item off the menu (a push)" "not on the menu" --id cmd-a00001 --check push --worktree "$WX" --commit "$SHA"
refused "whole with a package" "a key the whole check does not use (pkg)" --id cmd-a00001 --check whole --pkg ui --worktree "$WX" --commit "$SHA"
refused "pins with a title" "a key the pins check does not use (title)" --id cmd-a00001 --check pins --title x --worktree "$WX" --commit "$SHA"
refused "ops-test with a service" "a key the ops-test check does not use (service)" --id cmd-a00001 --check ops-test --service c-storage --worktree "$WX" --commit "$SHA"
refused "a gate with a service" "a key the gate check does not use (service)" --id cmd-a00001 --check gate --pkg ui --service c-storage --worktree "$WX" --commit "$SHA"
refused "a gate without its package" "the gate check needs pkg" --id cmd-a00001 --check gate --worktree "$WX" --commit "$SHA"
refused "go with a package" "a key the go check does not use (pkg)" --id cmd-a00001 --check go --pkg ui --worktree "$WX" --commit "$SHA"
refused "go without its service" "the go check needs service" --id cmd-a00001 --check go --worktree "$WX" --commit "$SHA"
refused "a service off the list" "is not one of c-storage audit-backbone" --id cmd-a00001 --check go --service bff --worktree "$WX" --commit "$SHA"
refused "a path as the service" "is not one of c-storage audit-backbone" --id cmd-a00001 --check go --service ../c-storage --worktree "$WX" --commit "$SHA"
refused "a command as the service" "is not one of c-storage audit-backbone" --id cmd-a00001 --check go --service "c-storage;touch $T/pwned11" --worktree "$WX" --commit "$SHA"
refused "walk-only with a package" "a key the walk-only check does not use (pkg)" --id cmd-a00001 --check walk-only --pkg ui --walk services --pass fake --title t --worktree "$WX" --commit "$SHA"
refused "walk-only without a title" "the walk-only check needs title" --id cmd-a00001 --check walk-only --walk services --pass fake --worktree "$WX" --commit "$SHA"
refused "walk-only without a pass" "the walk-only check needs pass" --id cmd-a00001 --check walk-only --walk services --title t --worktree "$WX" --commit "$SHA"
refused "a pass off the list" "is not fake or stack" --id cmd-a00001 --check walk-only --walk services --pass real --title t --worktree "$WX" --commit "$SHA"
refused "a walk with a command" "is not a plain word" --id cmd-a00001 --check walk-only --walk "services;touch $T/pwned12" --pass fake --title t --worktree "$WX" --commit "$SHA"
refused "a walk in capitals" "is not a plain word" --id cmd-a00001 --check walk-only --walk Services --pass fake --title t --worktree "$WX" --commit "$SHA"
refused "a walk starting with a dash" "is not a plain word" --id cmd-a00001 --check walk-only --walk --serial --pass fake --title t --worktree "$WX" --commit "$SHA"
refused "a walk of 41 characters" "longer than 40" --id cmd-a00001 --check walk-only --walk "$T41" --pass fake --title t --worktree "$WX" --commit "$SHA"
refused "an empty title" "the title is empty" --id cmd-a00001 --check walk-only --walk services --pass fake --title "" --worktree "$WX" --commit "$SHA"
refused "a tab in the title" "the title holds a control character" --id cmd-a00001 --check walk-only --walk services --pass fake --title "$(printf 'a\tb')" --worktree "$WX" --commit "$SHA"
refused "a newline in the title" "the title holds a control character" --id cmd-a00001 --check walk-only --walk services --pass fake --title "$(printf 'a\nb')" --worktree "$WX" --commit "$SHA"
refused "a title of 201 bytes" "more than 200" --id cmd-a00001 --check walk-only --walk services --pass fake --title "$T201" --worktree "$WX" --commit "$SHA"
refused "a title that starts with a dash" "starts with a dash" --id cmd-a00001 --check walk-only --walk services --pass fake --title "--grep x" --worktree "$WX" --commit "$SHA"
refused "a key given twice" "--title is given twice" --id cmd-a00001 --check walk-only --walk services --pass fake --title a --title b --worktree "$WX" --commit "$SHA"
check "  nothing the values named ran" 0 "$(ls "$T"/pwned1[12] 2>/dev/null | wc -l | tr -d ' ')"

echo "== --request: a good one is written whole and named in one line; a second of the same id is refused"
RC=0
OUT=$(bash "$CQ" --request --id cmd-a10001 --check gate --pkg ui --worktree "$WX" --commit "$SHA" --by "the test" 2>&1) || RC=$?
REQ=$(ls "$Q"/requests/*-cmd-a10001.req 2>/dev/null | head -n 1)
check "exit 0, the queue holds one file" "0 1" "$RC $(queue_files_n)"
check "  the line names the request, how many are ahead, the beat and the verdict's path" "1 1 1 1" \
  "$(grep -c '^== queued cmd-a10001: gate ui on wip-x at ' <<<"$OUT") $(grep -c ", 0 ahead; the runner is not beating (no beat file); the verdict will be $Q/done/cmd-a10001.verdict\$" <<<"$OUT") $(grep -c "^== the runner is not up: .*check-queue.sh)\$" <<<"$OUT") $(grep -c '^== done$' <<<"$OUT")"
check "  the file is key=value lines, format=1" "format=1 id=cmd-a10001 check=gate pkg=ui $(printf 'worktree=%s commit=%s by=the test' "$WX" "$SHA")" \
  "$(sed -n '1,6p;7p' "$REQ" | grep -v '^asked=' | tr '\n' ' ' | sed 's/ $//' | sed 's/ by=the test.*/ by=the test/')"
check "  and an asked line of date and time" 1 "$(grep -c '^asked=[0-9-]* [0-9:]*$' "$REQ")"
RC=0
OUT=$(bash "$CQ" --request --id cmd-a10001 --check gate --pkg ui --worktree "$WX" --commit "$SHA" 2>&1) || RC=$?
check "an id already in the queue: refused, exit 2, still one file" "2 1" "$RC $(queue_files_n)"
RC=0
OUT=$(bash "$CQ" --request --id cmd-a10002 --check gate --pkg ui --worktree "$R/pre-merge" --commit "$(git -C "$R/pre-merge" rev-parse HEAD)" 2>&1) || RC=$?
check "a request on <credo root>/pre-merge (branch pre-merge) is queued" "0 2" "$RC $(queue_files_n)"
rm -f "$Q"/requests/*-cmd-a10002.req
RC=0
OUT=$(bash "$CQ" --status 2>&1) || RC=$?
check "--status: the queued request and the beat" "0 1 1" "$RC $(grep -c '^== queued 1: cmd-a10001: gate ui on wip-x$' <<<"$OUT") $(grep -c 'the runner is not beating' <<<"$OUT")"
RC=0
OUT=$(bash "$CQ" --cancel cmd-ffffff 2>&1) || RC=$?
check "--cancel of an id the queue does not hold: refused, exit 2, nothing written" "2 0" "$RC $(find "$Q/cancel" -type f 2>/dev/null | wc -l | tr -d ' ')"
rm -rf "$Q"

echo "== the start refuses: ops/ not clean, a start from another worktree, and nothing runs"
echo '# edited' >>"$R/pre-merge/ops/lib.sh"
RC=0
OUT=$(bash "$CQ" 2>&1) || RC=$?
check "ops/ edited in pre-merge: refused, exit 2, no queue made" "2 1 none" "$RC $(grep -c '^== refused: ops/ is not clean' <<<"$OUT") $([ -e "$Q" ] && echo made || echo none)"
git -C "$R/pre-merge" checkout -q -- ops/lib.sh
RC=0
OUT=$(bash "$WX/ops/check-queue.sh" 2>&1) || RC=$?
check "started from another worktree: refused, exit 2" "2 1" "$RC $(grep -c '^== refused: the runner starts from .*pre-merge only' <<<"$OUT")"
git -C "$R" worktree add -q -b exp-pre-merge exp-pre-merge pre-merge
RC=0
OUT=$(bash "$R/exp-pre-merge/ops/check-queue.sh" 2>&1) || RC=$?
check "started from the old exp-pre-merge place: refused, exit 2, the line names the new place" "2 1" "$RC $(grep -c "^== refused: the runner starts from $R/pre-merge now, not the old $R/exp-pre-merge" <<<"$OUT")"
git -C "$R" worktree remove --force exp-pre-merge
git -C "$R" branch -q -D exp-pre-merge
mkdir -p "$Q/runner.lock"
echo "pid=$LIVE id=runner-0 started=T epoch=$(date +%s) script= log=none" >"$Q/runner.lock/owner"
RC=0
OUT=$(bash "$CQ" 2>&1) || RC=$?
check "a live runner's lock: refused, exit 2, its lock as it was" "2 1 1" "$RC $(grep -c '^== refused: another runner is live' <<<"$OUT") $(count "pid=$LIVE id=runner-0" "$Q/runner.lock/owner")"
rm -rf "$Q"

echo "== hostile request files, written by hand: the runner refuses each, nothing runs, nothing is written"
mkdir -p "$Q/requests"
SEQ=0
base_req() { printf 'format=1\nid=%s\ncheck=gate\npkg=ui\nworktree=%s\ncommit=%s\nby=t\nasked=2026-11-30 12:00:00\n' "$1" "$WX" "$SHA"; }
put() { # <id> <key> <value-as-printf-string>: a request with that key replaced (or added)
  local f
  SEQ=$((SEQ + 1))
  f=$Q/requests/$(printf '20261130-12%04d' "$SEQ")-$1.req
  { base_req "$1" | grep -v "^$2=" || true; printf "$2=$3\n"; } >"$f"
}
put cmd-b00001 worktree "$WX\$(touch $T/pwned6)"
put cmd-b00002 pkg "ui;touch $T/pwned7"
put cmd-b00003 commit "\`touch $T/pwned8\`"
put cmd-b00004 by "a\ntouch $T/pwned9"
put cmd-b00005 worktree "$WX/../orch"
put cmd-b00006 worktree "$R/orch"
put cmd-b00007 worktree "$R/main"
put cmd-b00008 worktree "/tmp/elsewhere"
put cmd-b00009 evil "1"
put cmd-b00010 pkg "ui"; printf "pkg=bff\n" >>"$Q/requests/$(ls "$Q/requests" | tail -n 1)"
put cmd-b00011 by "a\tb"
put cmd-b00012 format "2"
put cmd-b00013 id "cmd-ffffff"
put cmd-b00014 service "c-storage"
put cmd-b00015 commit "abc"
start_runner QUEUE_WAIT_S=4
for i in $(seq 1 15); do await_verdict "$(printf 'cmd-b%05d' "$i")" 20 || true; done
v() { field "$(printf 'cmd-b%05d' "$1")" "${2:-why}"; }
check "every one has its verdict, refused" 15 "$(grep -l '^verdict: refused$' "$Q"/done/cmd-b*.verdict 2>/dev/null | wc -l | tr -d ' ')"
check "  a command in the worktree" 1 "$(v 1 | grep -c 'holds a character outside')"
check "  a semicolon in the package" 1 "$(v 2 | grep -c 'is not one of')"
check "  backticks in the commit" 1 "$(v 3 | grep -c 'is not 7 to 40 lowercase hex')"
check "  a newline in a value is a line with no '='" 1 "$(v 4 | grep -c "has no '='")"
check "  a .. in the path" 1 "$(v 5 | grep -c "has a '.', '..'")"
check "  orch, the non-wip worktree and a path outside" "1 1 1" "$(v 6 | grep -c 'is not <credo root>') $(v 7 | grep -c 'is not <credo root>') $(v 8 | grep -c 'is not <credo root>')"
check "  an unknown key and a repeated key" "1 1" "$(v 9 | grep -c "unknown key 'evil'") $(v 10 | grep -c "is repeated")"
check "  a control character" 1 "$(v 11 | grep -c 'control character')"
check "  a newer format says to restart the runner" 1 "$(v 12 | grep -c 'is not the runner.s (1): restart the runner')"
check "  an id that is not the file's, and a key the gate does not use" "1 1" "$(v 13 | grep -c "is not its file's") $(v 14 | grep -c 'a key the gate check does not use')"
check "  a short commit" 1 "$(v 15 | grep -c 'is not 7 to 40 hex')"
check "  nothing ran: no pwned file, no gate call, the worktree clean" "0 0 0" \
  "$(ls "$T"/pwned* 2>/dev/null | wc -l | tr -d ' ') $([ -e "$R/gate-calls" ] && echo 1 || echo 0) $(git -C "$WX" status --porcelain | wc -l | tr -d ' ')"
check "  the requests moved to done/, none left in requests/ or running/" "15 0 0" \
  "$(ls "$Q"/done/cmd-b*.req | wc -l | tr -d ' ') $(ls "$Q"/requests | wc -l | tr -d ' ') $(ls "$Q"/running | wc -l | tr -d ' ')"
stop_runner

echo "== the runner: the frozen copy, its start lines, its beat; one live runner at a time; --stop"
rm -rf "$Q"
mkdir -p "$Q/done"
echo old >"$Q/done/old.verdict"
touch -t 202001010000 "$Q/done/old.verdict"
echo new >"$Q/done/new.verdict"
# A log is named by the second and appended to, so an earlier runner started in the same second shares this one's file:
# the check counts the "started" lines over every runner log before and after this start, and holds that exactly one came.
STARTED_BEFORE=$(cat "$R"/logs/*-check-queue-runner.log 2>/dev/null | grep -c '^== check-queue runner started' || true)
start_runner RESOLVED_WRITE=1 GATE_LOCK=/nonexistent/lock CI=1 WALK_OS=x LOGGED_TICK=99 OPS_LOG_DIR="$T/elsewhere" QUEUE_LIMIT_S=30 QUEUE_WAIT_S=6
SHORT=$(git -C "$R/pre-merge" rev-parse HEAD | cut -c1-10)
COPY=$Q/runner-$SHORT
check "the copy is made from the tip: its five files, a record, read-only" "5 1 0" \
  "$(ls "$COPY"/ops | wc -l | tr -d ' ') $([ -f "$COPY/SUMS" ] && echo 1 || echo 0) $(find "$COPY/ops" -type f -perm -u+w | wc -l | tr -d ' ')"
check "  the copy equals the committed files" 0 "$(for f in check-queue.sh lib.sh logged.sh c-storage.service audit-backbone.service; do git -C "$R/pre-merge" show "HEAD:ops/$f" | cmp -s - "$COPY/ops/$f" || echo diff; done | wc -l | tr -d ' ')"
check "  the record holds five checksums" 1 "$(grep -c '^\([0-9a-f]\{64\} \)\{4\}[0-9a-f]\{64\}  ' "$COPY/SUMS")"
check "  the start lines: runner and copy, node, pnpm, go, queue, life" "1 1 1 1 1 1" \
  "$(grep -c "^== runner $SHORT, run from the copy $COPY;" "$ROUT") $(grep -c '^== node: ' "$ROUT") $(grep -c '^== pnpm: ' "$ROUT") $(grep -c '^== go: ' "$ROUT") $(grep -c "^== queue: $Q;" "$ROUT") $(grep -c '^== life: ends at [0-2][0-9]:[0-5][0-9] at the latest, after 4 hours with no request' "$ROUT")"
check "  the runner's own log is in the credo root's logs/" 1 \
  "$(($(cat "$R"/logs/*-check-queue-runner.log 2>/dev/null | grep -c '^== check-queue runner started' || true) - STARTED_BEFORE))"
sleep 2
check "  the idle line each tick, alive beaten, the lock and the info there" "1 1 1 1" \
  "$([ "$(count '^== idle, 0 queued' "$ROUT")" -ge 2 ] && echo 1 || echo 0) $([ -f "$Q/alive" ] && echo 1 || echo 0) $(grep -c "^pid=$RPID id=runner-" "$Q/runner.lock/owner") $(grep -c "^commit=$SHORT$" "$Q/runner.info")"
check "  done/ keeps a new file and prunes the one older than 7 days" "gone there" \
  "$([ -e "$Q/done/old.verdict" ] && echo there || echo gone) $([ -e "$Q/done/new.verdict" ] && echo there || echo gone)"
RC=0
bash "$CQ" >"$T/second.out" 2>&1 &
SECOND=$!
PIDS="$PIDS $SECOND"
if ! await 20 ended "$SECOND"; then
  echo "  FAIL a second start served instead of being refused: still running after 20 s (pid $SECOND), killed; its lines: $(head -n 3 "$T/second.out" | tr '\n' '|' | cut -c1-300)"
  fail=1
  kill -KILL "$SECOND" 2>/dev/null || true
fi
wait "$SECOND" 2>/dev/null || RC=$?
OUT=$(cat "$T/second.out")
check "a second start while this one beats: refused, exit 2, the first's lock as it was" "2 1 1" "$RC $(grep -c '^== refused: another runner is live' <<<"$OUT") $(grep -c "^pid=$RPID " "$Q/runner.lock/owner")"
RC=0
OUT=$(bash "$CQ" --status 2>&1) || RC=$?
check "--status: the beat, the commit, nothing queued" "0 1 1" "$RC $(grep -c "the runner's last beat was [0-9]*s ago; it runs commit $SHORT" <<<"$OUT") $(grep -c '^== queued: none$' <<<"$OUT")"

echo "== a green gate: run in its worktree under both locks, the switches of the human's shell unset"
gate_mode green
echo 1.50 >"$T/load"
ask "$WX" ui
check "the request is queued" 0 "$REQRC"
await_verdict "$ID" || true
check "the verdict is green, exit 0" "green 0" "$(field "$ID" verdict) $(field "$ID" exit)"
check "  the gate ran in the worktree, called by the runner (GATE_HOLDER is the runner's pid)" "1 1 1" \
  "$(grep -c "^call pkg=ui cwd=$WX holder=$RPID mode=green" "$R/gate-calls") $(grep -c "^gate-owner pid=$RPID id=[0-9a-f]\{8\} .* log=.*check-queue-runner.log\$" "$R/gate-calls") $(grep -c "^shared held pid=$RPID id=queue-[0-9a-f]\{8\} " "$R/gate-calls")"
check "  caffeinate -i ran it, and no switch of the shell reached it" "1 1" \
  "$(grep -c '^caffeinate -i bash ' "$T/caffeinate.calls") $(grep -c '^env GATE_LOCK=unset CI=unset WALK_OS=unset QUEUE_TICK=unset LOGGED_TICK=unset OPS_LOG_DIR=unset RESOLVED_WRITE=unset$' "$R/gate-calls")"
check "  the gate's own log is in <root>/logs, not where OPS_LOG_DIR pointed" "1 0" \
  "$(ls "$R"/logs/*-"$ID-gate-ui"-logged.log | wc -l | tr -d ' ') $([ -e "$T/elsewhere" ] && echo 1 || echo 0)"
check "  both locks are free at the end" free "$(await 5 test ! -d "$R/.gate-lock"; locks_free)"
check "  the verdict's lines" "1 1 1 1 1 1 1" \
  "$(grep -c "^id: $ID\$" "$(vf "$ID")") $(grep -c '^check: gate ui$' "$(vf "$ID")") $(grep -c "^worktree: $WX (x)\$" "$(vf "$ID")") $(grep -c "^commit: $(git -C "$WX" rev-parse HEAD) (as asked; the tree clean at the start and at the end)\$" "$(vf "$ID")") $(grep -c '^times: asked [0-9:]*, taken [0-9:]*, started [0-9:]* after [0-9]*m[0-9]*s (the locks and the load), ended [0-9:]* after [0-9]*m[0-9]*s$' "$(vf "$ID")") $(grep -c '^steps: typecheck 0 eslint 0 prettier 0 test 0 knip 0$' "$(vf "$ID")") $(grep -c "^log: $R/logs/.*-$ID-gate-ui-logged.log\$" "$(vf "$ID")")"
check "  the runner's terminal shows its verdict, exit and log lines; the request is beside the verdict" "1 1 1 1" \
  "$(grep -c '^   verdict: green$' "$ROUT") $(grep -c '^   exit: 0$' "$ROUT") $(grep -c "^   log: $R/logs/" "$ROUT") $([ -f "$Q/done/$ID.req" ] && echo 1 || echo 0)"

echo "== a coverage red: read: the test step's lines, seen: the coverage error once and the row with uncovered lines"
gate_mode cov
ask "$WX" ui
await_verdict "$ID" || true
LOGF=$(field "$ID" log)
A=$(grep -n '^\[4/5\] test' "$LOGF" | head -n 1 | cut -d: -f1)
B=$(($(grep -n '^\[5/5\] knip' "$LOGF" | head -n 1 | cut -d: -f1) - 1))
check "the verdict is red, exit 1, the steps line says test 1" "red 1 typecheck 0 eslint 0 prettier 0 test 1 knip 0" "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" steps)"
check "  read: names the test step and its first and last line in the log" "test, lines $A to $B of the log" "$(field "$ID" read)"
SEEN=$(field "$ID" seen)
check "  seen: holds the coverage error once, the table row, the failing test and the RED line, not the clean row" "1 1 1 1 1 0" \
  "$(grep -o 'ERROR: Coverage' <<<"$SEEN" | wc -l | tr -d ' ') $(grep -c 'stack.ts | 88.18 | 100 | 100 | 88.18 | 50-66' <<<"$SEEN") $(grep -c 'FAIL src/stack.test.ts' <<<"$SEEN") $(grep -c '× a stack' <<<"$SEEN") $(grep -c 'RED test @credo/ui exit 1' <<<"$SEEN") $(grep -c 'All files' <<<"$SEEN")"

echo "== a prettier red"
gate_mode prettier
ask "$WX" ui
await_verdict "$ID" || true
check "red, read: the prettier step, seen: its [warn] file line" "red|1|1" "$(field "$ID" verdict)|$(field "$ID" read | grep -c '^prettier, lines [0-9]* to [0-9]* of the log$')|$(field "$ID" seen | grep -c '\[warn\] src/a.ts')"

echo "== the exit is logged.sh's, never a line of the output: a stand-in that prints == exit 0 and exits 1 reads red"
gate_mode liar
ask "$WX" ui
await_verdict "$ID" || true
check "red, exit 1" "red 1" "$(field "$ID" verdict) $(field "$ID" exit)"

echo "== a tree that moves under the check: void, the exit shown"
gate_mode commit
WY=$R/wip-y
ask "$WY" ui
await_verdict "$ID" || true
check "the stand-in committed in the worktree: void, its exit 0 shown, the why names the new tip" "void|0|1" "$(field "$ID" verdict)|$(field "$ID" exit)|$(field "$ID" why | grep -c 'not the asked')"
gate_mode green

echo "== a moved tip and a dirty tree are refused, nothing run"
CALLS=$(calls)
OLD=$(git -C "$WY" rev-parse HEAD~1)
ask "$WY" ui "$OLD"
await_verdict "$ID" || true
check "an old commit: refused, the tip named, no gate call" "refused 1 $CALLS" "$(field "$ID" verdict) $(field "$ID" why | grep -c 'not the asked') $(calls)"
echo x >"$WY/stray.txt"
ask "$WY" ui
await_verdict "$ID" || true
check "an untracked file: refused, the path named, no gate call" "refused 1 $CALLS" "$(field "$ID" verdict) $(field "$ID" why | grep -c 'is not clean (first paths: stray.txt') $(calls)"
rm -f "$WY/stray.txt"
check "  both locks free" free "$(await 5 test ! -d "$R/.gate-lock"; locks_free)"

echo "== the locks and the load: the gate lock held, then the shared lock, then a load of 9: each waited for, then taken"
echo 1.50 >"$T/load"
hold "$R/.gate-lock" held-gate
hold "$SHARED" held-shared
ask "$WX" ui
await 8 grep -q '^== waiting: lock .*gate-lock is held by' "$ROUT" || true
check "the gate lock's wait prints its bound and clock time first" 1 "$(grep -c "^== waiting: lock $R/.gate-lock is held by: pid=$LIVE id=held-gate .*; it may wait up to 6s, until [0-2][0-9]:[0-5][0-9], a line every 1s\$" "$ROUT")"
sleep 1.1
unhold "$R/.gate-lock"
await 8 grep -q "^== waiting: the shared lock" "$ROUT" || true
check "  then the shared lock's wait, the gate lock already the runner's" "1 1" \
  "$(grep -c "^== waiting: the shared lock $SHARED is held by: pid=$LIVE id=held-shared .*(pid $LIVE is still alive); it may wait up to 6s, until [0-2][0-9]:[0-5][0-9], a line every 1s\$" "$ROUT") $(grep -c "^pid=$RPID id=[0-9a-f]\{8\} " "$R/.gate-lock/owner")"
sleep 1.2
check "  a line a tick while it waits" 1 "$([ "$(count '^== waiting [0-9]*s so far: the shared lock ' "$ROUT")" -ge 1 ] && echo 1 || echo 0)"
echo 9.00 >"$T/load"
unhold "$SHARED"
await 8 grep -q 'is not under 8' "$ROUT" || true
check "  then the load of 9" 1 "$(grep -c "^== waiting [0-9]*s so far: the one-minute load 9.00 is not under 8 " "$ROUT")"
sleep 1.2
echo 1.50 >"$T/load"
await_verdict "$ID" 15 || true
check "  then the gate ran: green, and both locks are free at the end" "green free" "$(field "$ID" verdict) $(await 5 test ! -d "$R/.gate-lock"; locks_free)"

echo "== past the wait's bound: refused naming the holder; a live holder's lock is not cleared; the gate lock goes back"
hold "$SHARED" held-shared
CALLS=$(calls)
ask "$WX" ui
await_verdict "$ID" 15 || true
check "refused, the holder named, no gate call" "refused 1 $CALLS" "$(field "$ID" verdict) $(field "$ID" why | grep -c "gave up after [0-9]*s waiting: the shared lock $SHARED is held by: pid=$LIVE id=held-shared") $(calls)"
check "  the shared lock is still the holder's, the gate lock is free" "1 gone" "$(grep -c "id=held-shared" "$SHARED/owner") $([ -d "$R/.gate-lock" ] && echo there || echo gone)"
unhold "$SHARED"

echo "== a shared lock whose owner is dead (a runner killed hard) is cleared, and the check runs"
sleep 0 &
DEAD=$!
wait "$DEAD" 2>/dev/null || true
mkdir -p "$(dirname "$SHARED")"
mkdir "$SHARED"
echo "pid=$DEAD id=dead-shared started=T epoch=$(date +%s) script= log=none" >"$SHARED/owner"
ask "$WX" ui
await_verdict "$ID" 15 || true
check "the verdict is green, the old lock's clearing is said with its owner, and the locks are free" "green 1 free" \
  "$(field "$ID" verdict) $(grep -c "^== old shared lock cleared: the owner's pid $DEAD is not alive; its owner was: pid=$DEAD id=dead-shared" "$ROUT") $(await 5 test ! -d "$R/.gate-lock"; locks_free)"

echo "== a shared lock with no owner file, older than 60 s (another project's plain mkdir), is waited for and named, never cleared"
mkdir -p "$(dirname "$SHARED")"
mkdir "$SHARED"
touch -t 202601010000 "$SHARED"
ask "$WX" ui
await_verdict "$ID" 15 || true
check "refused naming the lock with no owner, nothing cleared, the lock folder still there" "refused 1 0 there" \
  "$(field "$ID" verdict) $(field "$ID" why | grep -c "gave up after [0-9]*s waiting: the shared lock $SHARED is held by: owner unknown") $(grep -c 'the lock folder has no owner file' "$ROUT") $([ -d "$SHARED" ] && echo there || echo gone)"
unhold "$SHARED"

echo "== the gate lock held past the bound: refused naming the holder"
hold "$R/.gate-lock" held-gate
ask "$WX" ui
await_verdict "$ID" 15 || true
check "refused, the gate lock's holder named" "refused 1" "$(field "$ID" verdict) $(field "$ID" why | grep -c "gate lock .* could not be taken.*id=held-gate")"
unhold "$R/.gate-lock"

echo "== --wait reads files only: its first line, the verdict on landing, exit 3 on a dead beat, exit 4 at its bound, exit 2 unknown"
mkdir -p "$T/wq"
WQ=$T/wq
(
  export QUEUE_DIR=$WQ
  bash "$CQ" --request --id cmd-c00001 --check gate --pkg shared --worktree "$WX" --commit "$SHA" >/dev/null
  touch "$WQ/alive"
  bash "$CQ" --wait cmd-c00001 >"$T/wait1.out" 2>&1 &
  W=$!
  sleep 1.5
  mkdir -p "$WQ/done"
  printf 'id: cmd-c00001\nverdict: green\n' >"$WQ/done/.t"
  mv "$WQ/done/.t" "$WQ/done/cmd-c00001.verdict"
  reap "$W" 20 "--wait's verdict"
  RC=$RRC
  echo "$RC" >"$T/wait1.rc"
)
check "the first line, then the verdict whole, exit 0" "0 1 1 1" \
  "$(cat "$T/wait1.rc") $(sed -n 1p "$T/wait1.out" | grep -c "^== waiting for cmd-c00001's verdict: at most 60 minutes, until [0-2][0-9]:[0-5][0-9]\$") $(grep -c '^verdict: green$' "$T/wait1.out") $(wc -l <"$T/wait1.out" | tr -d ' ' | sed 's/^3$/1/')"
(
  export QUEUE_DIR=$WQ QUEUE_STALE_S=2
  bash "$CQ" --request --id cmd-c00002 --check gate --pkg shared --worktree "$WX" --commit "$SHA" >/dev/null
  touch -t 202001010000 "$WQ/alive"
  RC=0
  bash "$CQ" --wait cmd-c00002 >"$T/wait2.out" 2>&1 || RC=$?
  echo "$RC" >"$T/wait2.rc"
  rm -f "$WQ/alive"
  RC=0
  bash "$CQ" --wait cmd-c00002 >"$T/wait3.out" 2>&1 || RC=$?
  echo "$RC" >"$T/wait3.rc"
)
check "an old beat: exit 3, one line saying so and that the request is queued" "3 1" "$(cat "$T/wait2.rc") $(grep -c '^== the runner has not beaten for [0-9]*s (stopped, killed or the Mac asleep); cmd-c00002 is queued$' "$T/wait2.out")"
check "  no beat file at all: exit 3" "3 1" "$(cat "$T/wait3.rc") $(grep -c '^== the runner has not beaten at all' "$T/wait3.out")"
(
  export QUEUE_DIR=$WQ QUEUE_STALE_S=100 QUEUE_WAIT_S=2
  touch "$WQ/alive"
  RC=0
  bash "$CQ" --wait cmd-c00002 >"$T/wait4.out" 2>&1 || RC=$?
  echo "$RC" >"$T/wait4.rc"
  RC=0
  bash "$CQ" --wait cmd-c0ffff >"$T/wait5.out" 2>&1 || RC=$?
  echo "$RC" >"$T/wait5.rc"
)
check "its bound: exit 4, one line after the first" "4 2" "$(cat "$T/wait4.rc") $(wc -l <"$T/wait4.out" | tr -d ' ')"
check "  an unknown id: exit 2, refused" "2 1" "$(cat "$T/wait5.rc") $(grep -c '^== refused: no request cmd-c0ffff' "$T/wait5.out")"

echo "== --stop: the runner ends after the check in hand, every lock released, one verdict line, no process left"
stop_runner
check "exit 0, one verdict line, one done line, the log ends on the exit line" "0 1 1 1" \
  "$RRC $(grep -c '^== verdict: the runner ended: a stop was asked; no check in hand, every lock released$' "$ROUT") $(grep -c '^== done$' "$ROUT") $(tail -n 1 "$ROUT" | grep -c '^== exit 0 after ')"
check "  the lock, the beat and the info are gone, both locks free" "gone gone gone free" \
  "$([ -d "$Q/runner.lock" ] && echo there || echo gone) $([ -e "$Q/alive" ] && echo there || echo gone) $([ -e "$Q/runner.info" ] && echo there || echo gone) $(locks_free)"
check "  no process of the runner is left" 1 "$(ended "$RPID" && echo 1 || echo 0)"

echo "== the runner's own bounds: its life, and no request for a while"
start_runner QUEUE_LIFE_S=2
reap "$RPID" 10 "the runner's end"
check "the life over: it ends by itself, exit 0, one line" "0 1 1" "$RRC $(grep -c '^== verdict: the runner ended: its life of 2s is over;' "$ROUT") $(grep -c '^== done$' "$ROUT")"
start_runner QUEUE_IDLE_S=2
reap "$RPID" 10 "the runner's end"
check "no request for the bound: it ends by itself, exit 0, one line" "0 1 gone" "$RRC $(grep -c '^== verdict: the runner ended: no request for 2s;' "$ROUT") $([ -d "$Q/runner.lock" ] && echo there || echo gone)"

echo "== a dead runner's lock is cleared with one logged line, then the runner serves"
mkdir -p "$Q/runner.lock"
sleep 0 &
DEAD=$!
wait "$DEAD" || true
echo "pid=$DEAD id=runner-dead started=T epoch=$(date +%s) script=x log=none" >"$Q/runner.lock/owner"
start_runner
check "cleared, one line, taken by the new runner" "1 1" "$(grep -c "^== old runner lock cleared: the owner's pid $DEAD is not alive; its owner was: pid=$DEAD id=runner-dead" "$ROUT") $(grep -c "^pid=$RPID " "$Q/runner.lock/owner")"

echo "== a queued request is cancelled (its verdict at once); a running one is stopped at its cancel; the limit stops a slow one"
stop_runner
gate_mode slow
start_runner QUEUE_LIMIT_S=3
ask "$WX" ui
RUN1=$ID
await 15 test -s "$R/slow.pid" || true
SLOWPID=$(cat "$R/slow.pid" 2>/dev/null || echo 0)
ask "$WY" ui
QUEUED=$ID
bash "$CQ" --cancel "$QUEUED" >/dev/null
await_verdict "$QUEUED" 6 || true
check "the queued one: stopped before it started, while the first is still running" "stopped 1 1" \
  "$(field "$QUEUED" verdict) $(field "$QUEUED" why | grep -c '^cancelled before it started$') $([ -f "$Q/running/$RUN1.req" ] && echo 1 || echo 0)"
rm -f "$R/slow.pid"
await_verdict "$RUN1" 15 || true
check "the first, past its limit of 3s: stopped, the why names the limit, exit 143" "stopped 1 143" \
  "$(field "$RUN1" verdict) $(field "$RUN1" why | grep -c '^past its limit of ') $(field "$RUN1" exit)"
check "  its group is gone (the gate's sleep) and both locks are free" "gone free" \
  "$(sleep 0.5; kill -0 "$SLOWPID" 2>/dev/null && echo alive || echo gone) $(await 5 test ! -d "$R/.gate-lock"; locks_free)"
ask "$WX" ui
RUN2=$ID
await 15 test -s "$R/slow.pid" || true
SLOWPID=$(cat "$R/slow.pid" 2>/dev/null || echo 0)
bash "$CQ" --cancel "$RUN2" >/dev/null
await_verdict "$RUN2" 10 || true
check "a running one cancelled: stopped, the why names the cancel, its group gone" "stopped 1 gone" \
  "$(field "$RUN2" verdict) $(field "$RUN2" why | grep -c '^cancelled by a request') $(sleep 0.5; kill -0 "$SLOWPID" 2>/dev/null && echo alive || echo gone)"
stop_runner
gate_mode green

echo "== Ctrl-C while a check runs: the check, both locks and the runner end, the verdict is stopped, the log ends on 130"
gate_mode intr
rm -f "$R/slow.pid"
start_runner
ask "$WX" ui
RUN3=$ID
reap "$RPID" 15 "the runner's end"
SLOWPID=$(cat "$R/slow.pid" 2>/dev/null || echo 0)
check "the runner exits 130, its log ends on it" "130 1" "$RRC $(tail -n 1 "$ROUT" | grep -c '^== exit 130 after ')"
check "  the check in hand got a stopped verdict, its group is gone, the locks are free" "stopped gone free" \
  "$(field "$RUN3" verdict) $(sleep 0.5; kill -0 "$SLOWPID" 2>/dev/null && echo alive || echo gone) $(locks_free)"
check "  the runner lock and the beat are gone" "gone gone" "$([ -d "$Q/runner.lock" ] && echo there || echo gone) $([ -e "$Q/alive" ] && echo there || echo gone)"
gate_mode green

echo "== a check starts with INT and QUIT at their defaults, its stdin empty and not a terminal; one that sends itself an INT ends"
gate_mode sigs
rm -f "$R/slow.pid"
start_runner
ask "$WX" ui
await_verdict "$ID" 15 || true
SIGLOG=$(ls "$R"/logs/*-"$ID-gate-ui"-logged.log 2>/dev/null | head -n 1)
check "through the runner: green, both signals read default" "green 1" "$(field "$ID" verdict) $(grep -c '^sigs INT=default QUIT=default$' "$SIGLOG")"
check "  its stdin is not a terminal and reads nothing" "1" "$(grep -c '^stdin not-a-terminal bytes=0$' "$SIGLOG")"
gate_mode selfint
ask "$WX" ui
await_verdict "$ID" 15 || true
SIGLOG=$(ls "$R"/logs/*-"$ID-gate-ui"-logged.log 2>/dev/null | head -n 1)
SLOWPID=$(cat "$R/slow.pid" 2>/dev/null || echo 0)
check "a check that sends itself an INT takes it: red, its own exit 7, its trap ran (it did not hang)" "red 7 1" "$(field "$ID" verdict) $(field "$ID" exit) $(grep -c '^got-int$' "$SIGLOG")"
check "  its sleep is gone with its group, both locks are free" "gone free" "$(sleep 0.5; kill -0 "$SLOWPID" 2>/dev/null && echo alive || echo gone) $(await 5 test ! -d "$R/.gate-lock"; locks_free)"
stop_runner
gate_mode green

echo "== a copy changed under the runner stops it before the next check, though its record file is rewritten to match"
start_runner
COPY=$Q/runner-$(git -C "$R/pre-merge" rev-parse HEAD | cut -c1-10)
CALLS=$(calls)
# the copy is read just before the exec, after the lock waits: the change is made while the shared lock is waited for
hold "$SHARED" held-shared
ask "$WX" ui
await 8 grep -q "^== waiting: the shared lock" "$ROUT" || true
chmod u+w "$COPY/ops/lib.sh"
echo '# changed under the runner' >>"$COPY/ops/lib.sh"
printf '%s %s %s  ops/check-queue.sh ops/lib.sh ops/logged.sh\n' "$(shasum -a 256 "$COPY/ops/check-queue.sh" | cut -d' ' -f1)" "$(shasum -a 256 "$COPY/ops/lib.sh" | cut -d' ' -f1)" "$(shasum -a 256 "$COPY/ops/logged.sh" | cut -d' ' -f1)" >"$COPY/SUMS"
unhold "$SHARED"
await_verdict "$ID" 15 || true
reap "$RPID" 10 "the runner's end"
check "the request is stopped, nothing run, the runner ends by itself, exit 1" "stopped 1 $CALLS 1" \
  "$(field "$ID" verdict) $(field "$ID" why | grep -c "the runner's own copy changed under it: restart the runner") $(calls) $RRC"
check "  the runner says so in one line, and holds no lock" "1 gone free" \
  "$(grep -c "^== verdict: the runner ended: the runner's own copy changed under it;" "$ROUT") $([ -d "$Q/runner.lock" ] && echo there || echo gone) $(locks_free)"

echo "== the rest of the menu on one runner (the real limits): hand-written requests refused first, then whole, ops-test, pins, go, walk-only"
rm -rf "$Q"
mkdir -p "$Q/requests"
SEQ=0
FOOT=$(printf 'worktree=%s\ncommit=%s\nby=t\nasked=2026-11-30 12:00:00\n' "$WX" "$SHA")
hand() { # <id> <the request's key lines, printf string>: a request written by hand, whole, before the runner starts
  SEQ=$((SEQ + 1))
  { printf 'format=1\nid=%s\n' "$1"; printf "$2" "${@:3}"; echo "$FOOT"; } >"$Q/requests/$(printf '20261130-13%04d' "$SEQ")-$1.req"
}
hand cmd-d00001 'check=walk-only\nwalk=services;touch x\npass=fake\ntitle=t\n'
hand cmd-d00002 'check=walk-only\nwalk=services\npass=fake\ntitle=a\tb\n'
hand cmd-d00003 'check=walk-only\nwalk=services\npass=real\ntitle=t\n'
hand cmd-d00004 'check=go\nservice=../x\n'
hand cmd-d00005 'check=pins\npkg=ui\n'
hand cmd-d00006 'check=whole\ntitle=x\n'
hand cmd-d00007 'check=walk-only\nwalk=services\ntitle=t\n'
hand cmd-d00008 'check=walk-only\nwalk=services\npass=fake\ntitle=%s\n' "$T201"
hand cmd-d00009 'check=push\n'
hand cmd-d00010 'check=walk-only\nwalk=services\npass=fake\ntitle=\n'
hand cmd-d00011 'check=walk-only\nwalk=services\npass=fake\ntitle=a\ntitle=b\n'
hand cmd-d00012 'check=walk-only\nwalk=services\npass=fake\ntitle=--grep x\n'
start_runner RESOLVED_WRITE=1 QUEUE_WAIT_S=4
for i in $(seq 1 12); do await_verdict "$(printf 'cmd-d%05d' "$i")" 20 || true; done
dv() { field "$(printf 'cmd-d%05d' "$1")" why; }
check "every hand-written one has its verdict, refused" 12 "$(grep -l '^verdict: refused$' "$Q"/done/cmd-d*.verdict 2>/dev/null | wc -l | tr -d ' ')"
check "  a walk with a command, a tab, a pass off the list" "1 1 1" "$(dv 1 | grep -c 'is not a plain word') $(dv 2 | grep -c 'control character') $(dv 3 | grep -c 'is not fake or stack')"
check "  a path as the service, keys the item does not use, keys it lacks" "1 1 1 1" "$(dv 4 | grep -c 'is not one of c-storage') $(dv 5 | grep -c 'does not use (pkg)') $(dv 6 | grep -c 'does not use (title)') $(dv 7 | grep -c 'needs pass')"
check "  a title of 201 bytes, an item off the menu, an empty title, a repeated key, a dash first" "1 1 1 1 1" "$(dv 8 | grep -c 'more than 200') $(dv 9 | grep -c 'not on the menu') $(dv 10 | grep -c 'title is empty') $(dv 11 | grep -c 'is repeated') $(dv 12 | grep -c 'starts with a dash')"
check "  nothing ran: no call of any stand-in, nothing written, the worktree clean" "0 0 0 0 0 0" \
  "$(ls "$R"/walk-calls "$R"/make-calls "$R"/pins-calls "$R"/optest-calls 2>/dev/null | wc -l | tr -d ' ') $(find "$T" "$PWD" "$OPS_DIR" -maxdepth 2 -name 'pwnd-*' 2>/dev/null | wc -l | tr -d ' ') $(git -C "$WX" status --porcelain | wc -l | tr -d ' ') $(ls "$Q"/requests | wc -l | tr -d ' ') $(ls "$Q"/running | wc -l | tr -d ' ') $(locks_free | grep -c held)"

gate_mode green
askx "$WX" whole
await_verdict "$ID" || true
check "whole: green, exit 0, the gate called with no package, its limit twice 12 minutes" "green 0 whole 1 1" \
  "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" check) $(grep -c "^call pkg= cwd=$WX holder=$RPID mode=green" "$R/gate-calls") $(grep -c "^== check $ID starts at .* it ends at its limit of 24 minutes" "$ROUT")"
check "  its steps are read, its log is named for the item" "1 1" "$(field "$ID" steps | grep -c '^typecheck 0 eslint 0 prettier 0 test 0 knip 0$') $(field "$ID" log | grep -c -- "-$ID-whole-logged.log\$")"

echo ok >"$R/optest-mode"
askx "$WX" ops-test
await_verdict "$ID" || true
check "ops-test: green with its last line, exit 0, run in the worktree, its limit twice 13 minutes" "green 0 ops-test 1 1" \
  "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" check) $(grep -c "^call cwd=$WX mode=ok args=0" "$R/optest-calls") $(grep -c "^== check $ID starts at .* it ends at its limit of 26 minutes" "$ROUT")"
echo early >"$R/optest-mode"
askx "$WX" ops-test
await_verdict "$ID" || true
check "  exit 0 without its last line: red, ended early, the exit 0 still shown" "red 0 1" "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" why | grep -c "^ended early: exit 0 without the line 'ops/test.sh: all checks passed'")"
echo fail >"$R/optest-mode"
askx "$WX" ops-test
await_verdict "$ID" || true
check "  a failing one: red, exit 1, seen: the FAIL line" "red 1 1" "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" seen | grep -c 'FAIL case 3')"

echo same >"$R/pins-mode"
askx "$WX" pins
await_verdict "$ID" || true
check "pins: green, the pin file unchanged, RESOLVED_WRITE=1 for the item, run in the worktree, limit 15 minutes" "green 0 pins 1 1" \
  "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" check) $(grep -c "^call cwd=$WX RESOLVED_WRITE=1 mode=same args=--filter @credo/visual exec vitest run src/resolved.test.ts\$" "$R/pins-calls") $(grep -c "^== check $ID starts at .* it ends at its limit of 15 minutes" "$ROUT")"
check "  the verdict says the pin file is unchanged" 1 "$(field "$ID" pins | grep -c '^the pin file is unchanged$')"
echo write >"$R/pins-mode"
askx "$WX" pins
await_verdict "$ID" || true
check "  a stand-in that writes the pin file: green, its lines counted, the file changed for the session to read" "green 0 1 M" \
  "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" pins | grep -c '^2 lines added, 1 removed in visual/src/resolved.pinned.txt$') $(git -C "$WX" status --porcelain | cut -c1-2 | tr -d ' ')"
askx "$WX" gate --pkg ui
await_verdict "$ID" 10 || true
check "  while the pin file is changed, the next request is refused (the tree is not clean)" "refused 1" "$(field "$ID" verdict) $(field "$ID" why | grep -c 'is not clean (first paths: visual/src/resolved.pinned.txt')"
git -C "$WX" checkout -q -- visual/src/resolved.pinned.txt
echo other >"$R/pins-mode"
askx "$WX" pins
await_verdict "$ID" || true
check "  one that also writes another file: void, its exit 0 shown, the other file named" "void 0 1" "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" why | grep -c 'stray-from-pins.txt')"
rm -f "$WX/stray-from-pins.txt"
git -C "$WX" checkout -q -- visual/src/resolved.pinned.txt
askx "$WX" gate --pkg ui
await_verdict "$ID" || true
check "a gate after the pins: RESOLVED_WRITE is not in its environment (the runner's start unset it too)" "green 1" "$(field "$ID" verdict) $(tail -n 1 "$R/gate-calls" | grep -c ' RESOLVED_WRITE=unset$')"

askx "$WX" go --service c-storage
await_verdict "$ID" || true
check "go: green, make check run in the service's folder, limit 15 minutes" "green 0 go c-storage 1 1" \
  "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" check) $(grep -c "^call cwd=$WX/services/c-storage args=check\$" "$R/make-calls") $(grep -c "^== check $ID starts at .* it ends at its limit of 15 minutes" "$ROUT")"
echo fail >"$R/make-mode"
askx "$WX" go --service c-storage
await_verdict "$ID" || true
SEEN=$(field "$ID" seen)
check "  a failing one: red, exit 2, seen: the failing test, the package line, the coverage line and the uncovered lines" "red 2 1 1 1 1" \
  "$(field "$ID" verdict) $(field "$ID" exit) $(grep -c -- '--- FAIL: TestX' <<<"$SEEN") $(grep -c 'FAIL.example/pkg' <<<"$SEEN") $(grep -c 'coverage: these lines' <<<"$SEEN") $(grep -c 'internal/a.go:12-14' <<<"$SEEN")"
rm -f "$R/make-mode"

# the would-be files have short relative names, so the title's length never depends on the temp folder's path (a terminal's is long)
TITLE="it's \"q\" \$(touch pwnd-a) \`touch pwnd-b\`; touch pwnd-c & x=y  a  b"
nopwnd() { find "$WX" "$R" "$T" "$PWD" "$OPS_DIR" -maxdepth 2 -name 'pwnd-*' 2>/dev/null | wc -l | tr -d ' '; }
askx "$WX" walk-only --walk services --pass fake --title "$TITLE"
await_verdict "$ID" || true
check "walk-only on the fake: green, the walk's own line beside exit 0, its limit 15 minutes" "green 0 1" \
  "$(field "$ID" verdict) $(field "$ID" exit) $(grep -c "^== check $ID starts at .* it ends at its limit of 15 minutes" "$ROUT")"
check "  the walk got four arguments, --fake-look among them, the hostile title as the one last" "1 1 1 1 1 0" \
  "$(grep -c "^call n=4 cwd=$WX holder=$RPID " "$R/walk-calls") $(grep -c '^arg1=services$' "$R/walk-calls") $(grep -c '^arg2=--fake-look$' "$R/walk-calls") $(grep -c '^arg3=--only$' "$R/walk-calls") $(grep -cxF "arg4=$TITLE" "$R/walk-calls") $(grep -c '^arg5=' "$R/walk-calls")"
check "  nothing the title named ran or was written, the tree is clean, the verdict names the title" "0 0 1" \
  "$(nopwnd) $(git -C "$WX" status --porcelain | wc -l | tr -d ' ') $(grep -c '^title: it.s ' "$(vf "$ID")")"
askx "$WX" walk-only --walk services --pass stack --title "services status"
await_verdict "$ID" || true
check "on the stack: no --fake-look, three arguments" "green 1 1" \
  "$(field "$ID" verdict) $(grep -c '^call n=3 cwd=' "$R/walk-calls") $(grep -c '^arg2=--only$' "$R/walk-calls")"
T200=$(printf 'a%.0s' $(seq 1 200))
askx "$WX" walk-only --walk services --pass stack --title "$T200"
await_verdict "$ID" || true
check "  a title of exactly 200 bytes is taken whole" "green 1" "$(field "$ID" verdict) $(grep -c "^arg3=$T200\$" "$R/walk-calls")"
echo refused >"$R/walk-mode"
askx "$WX" walk-only --walk services --pass fake --title t
await_verdict "$ID" || true
check "the walk's own refusal (exit 2): refused, with the walk's line" "refused 2 1" \
  "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" why | grep -c "^the walk refused: == refused: another walk, stack or fake of credo's is running\$")"
echo noline >"$R/walk-mode"
askx "$WX" walk-only --walk services --pass fake --title t
await_verdict "$ID" || true
check "exit 0 without the walk's '== only:' line: red, ended early" "red 0 1" "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" why | grep -c '^ended early')"
echo red >"$R/walk-mode"
askx "$WX" walk-only --walk services --pass fake --title t
await_verdict "$ID" || true
check "a red walk: red, exit 1, seen: its '== only: red:' line" "red 1 1" "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" seen | grep -c '== only: red:')"
stop_runner
check "the runner ends on its stop, both locks free" "0 free" "$RRC $(locks_free)"

demo_cases
finish_up
