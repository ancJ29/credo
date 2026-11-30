#!/usr/bin/env bash
# ops/check-queue-test.sh: ops/check-queue.sh, each mode and the runner run whole on a stand-in credo root under the
# test's own temp folder (a bare repo with exp-pre-merge, exp-wip-x, exp-wip-y, exp-orch and a non-exp worktree, a stand-in
# ops/gate.sh in each that prints the gate's [n/5] lines and ends as the file <root>/gate-mode says; stand-ins for uptime
# and caffeinate first on PATH; its own queue, gate lock and shared lock): the real <credo root>/.check-queue, .gate-lock,
# /tmp/claude-<uid>/test-run.lock and logs/ are never read or written. The ticks are one second (QUEUE_TICK, QUEUE_POLL).
# Every process it starts ends inside it: each runner is stopped or ends by itself, the stand-in gates' sleeps end with
# their group, and the end checks that none is left. ops/test.sh runs it as one section; it also runs alone.
# Expected length: about 50 seconds (measured 2026-11-30: 50 and 50), 102 checks.
# shellcheck disable=SC2012,SC2030,SC2031,SC2059 # file names the test itself made; the subshells set their own queue folder; put's format is the test's own
set -uo pipefail
OPS_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
fail=0
check() { # name wanted got
  if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1: wanted '$2', got '$3'"; fail=1; fi
}
T=$(mktemp -d "${TMPDIR:-/tmp}/credo-cq-test.XXXXXX")
T=$(cd "$T" && pwd -P)
PIDS='' LIVE=''
cleanup() {
  local p
  for p in $PIDS; do kill -TERM "$p" 2>/dev/null || true; done
  [ -z "$LIVE" ] || kill "$LIVE" 2>/dev/null || true
  [ ! -f "$T/slow.pid" ] || kill "$(cat "$T/slow.pid")" 2>/dev/null || true
  sleep 0.3
  rm -rf "$T"
}
trap cleanup EXIT
export TMPDIR=$T/tmp
mkdir -p "$TMPDIR" "$T/bin"
# job control: a background job then takes an INT sent to it (Ctrl-C's case)
set -m
# a git that signs, reads a global file or a hook of the human's would break the stand-in repo
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
unset ONE_OFF_ID GATE_HOLDER GATE_LOCK GATE_RUN_LOCK OPS_LOG_DIR CI WALK_OS QUEUE_DIR
SHARED=$T/shared/test-run.lock
export QUEUE_SHARED_LOCK=$SHARED QUEUE_TICK=1 QUEUE_POLL=0.3

# ---- the stand-in credo root
R=$T/credo
Q=$R/.check-queue
CQ=$R/exp-pre-merge/ops/check-queue.sh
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
  echo "env GATE_LOCK=${GATE_LOCK:-unset} CI=${CI:-unset} WALK_OS=${WALK_OS:-unset} QUEUE_TICK=${QUEUE_TICK:-unset} LOGGED_TICK=${LOGGED_TICK:-unset} OPS_LOG_DIR=${OPS_LOG_DIR:-unset}"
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
  intr)
    s 1 typecheck
    kill -INT "$(sed -n 's/^pid=\([0-9]*\) .*/\1/p' "$root/.check-queue/runner.lock/owner")"
    sleep 60 &
    echo $! >"$root/slow.pid"
    wait ;;
esac
GATE
sed -i.bak "s|@SHARED@|$SHARED|g" "$T/seed/ops/gate.sh" && rm -f "$T/seed/ops/gate.sh.bak"
git -C "$T/seed" init -q -b exp-pre-merge
git -C "$T/seed" add -A
git -C "$T/seed" -c commit.gpgsign=false commit -q -m "stand-in ops"
git -C "$T/seed" push -q "$R/.bare" exp-pre-merge
git -C "$R" worktree add -q exp-pre-merge exp-pre-merge
git -C "$R" worktree add -q -b exp-x exp-wip-x exp-pre-merge
git -C "$R" worktree add -q -b exp-y exp-wip-y exp-pre-merge
git -C "$R" worktree add -q -b exp-orch exp-orch exp-pre-merge
git -C "$R" worktree add -q -b main main exp-pre-merge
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
chmod +x "$T/bin/uptime" "$T/bin/caffeinate"
export PATH=$T/bin:$PATH
sleep 120 &
LIVE=$!

# ---- helpers
count() { grep -c -- "$1" "$2" 2>/dev/null || true; }
await() { # <seconds> <command...>: until the command succeeds
  local n=$1 i
  shift
  for i in $(seq 1 $((n * 10))); do
    if "$@" >/dev/null 2>&1; then return 0; fi
    sleep 0.1
  done
  return 1
}
ended() { ! kill -0 "$1" 2>/dev/null; }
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
  await 15 ended "$RPID"
  RRC=0
  wait "$RPID" 2>/dev/null || RRC=$?
}
ask() { # <worktree> <pkg> [<commit>]: queues a request; ID, REQRC
  N_ID=$((N_ID + 1))
  ID=$(printf 'cmd-%06x' $((0xaa0000 + N_ID)))
  REQRC=0
  bash "$CQ" --request --id "$ID" --check gate --pkg "$2" --worktree "$1" --commit "${3:-$(git -C "$1" rev-parse HEAD)}" --by test >/dev/null 2>&1 || REQRC=$?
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

echo "== --request refuses each bad value: exit 2, one line naming why, nothing written"
refused() { # <name> <text> <args...>
  local name=$1 text=$2 out rc=0
  shift 2
  out=$(bash "$CQ" --request "$@" 2>&1) || rc=$?
  check "$name" "2 1 0" "$rc $(grep -c -- "^== refused: .*$text" <<<"$out" || true) $(queue_files_n)"
}
WX=$R/exp-wip-x
SHA=$(git -C "$WX" rev-parse HEAD)
refused "an unknown check" "not on the menu" --id cmd-a00001 --check walk --pkg ui --worktree "$WX" --commit "$SHA"
refused "a package off the list" "is not one of" --id cmd-a00001 --check gate --pkg nope --worktree "$WX" --commit "$SHA"
refused "exp-orch" "is not <credo root>/exp-pre-merge or" --id cmd-a00001 --check gate --pkg ui --worktree "$R/exp-orch" --commit "$SHA"
refused "a worktree that is not an exp one" "is not <credo root>/exp-pre-merge or" --id cmd-a00001 --check gate --pkg ui --worktree "$R/main" --commit "$SHA"
refused "a path outside the credo root" "is not <credo root>/exp-pre-merge or" --id cmd-a00001 --check gate --pkg ui --worktree /tmp/elsewhere --commit "$SHA"
refused "a path with .." "has a '.', '..' or empty part" --id cmd-a00001 --check gate --pkg ui --worktree "$WX/../exp-orch" --commit "$SHA"
refused "a relative path" "is not an absolute path" --id cmd-a00001 --check gate --pkg ui --worktree exp-wip-x --commit "$SHA"
refused "a worktree git does not list" "does not list" --id cmd-a00001 --check gate --pkg ui --worktree "$R/exp-wip-none" --commit "$SHA"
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

echo "== --request: a good one is written whole and named in one line; a second of the same id is refused"
RC=0
OUT=$(bash "$CQ" --request --id cmd-a10001 --check gate --pkg ui --worktree "$WX" --commit "$SHA" --by "the test" 2>&1) || RC=$?
REQ=$(ls "$Q"/requests/*-cmd-a10001.req 2>/dev/null | head -n 1)
check "exit 0, the queue holds one file" "0 1" "$RC $(queue_files_n)"
check "  the line names the request, how many are ahead, the beat and the verdict's path" "1 1 1 1" \
  "$(grep -c '^== queued cmd-a10001: gate ui on exp-wip-x at ' <<<"$OUT") $(grep -c ", 0 ahead; the runner is not beating (no beat file); the verdict will be $Q/done/cmd-a10001.verdict\$" <<<"$OUT") $(grep -c "^== the runner is not up: .*check-queue.sh)\$" <<<"$OUT") $(grep -c '^== done$' <<<"$OUT")"
check "  the file is key=value lines, format=1" "format=1 id=cmd-a10001 check=gate pkg=ui $(printf 'worktree=%s commit=%s by=the test' "$WX" "$SHA")" \
  "$(sed -n '1,6p;7p' "$REQ" | grep -v '^asked=' | tr '\n' ' ' | sed 's/ $//' | sed 's/ by=the test.*/ by=the test/')"
check "  and an asked line of date and time" 1 "$(grep -c '^asked=[0-9-]* [0-9:]*$' "$REQ")"
RC=0
OUT=$(bash "$CQ" --request --id cmd-a10001 --check gate --pkg ui --worktree "$WX" --commit "$SHA" 2>&1) || RC=$?
check "an id already in the queue: refused, exit 2, still one file" "2 1" "$RC $(queue_files_n)"
RC=0
OUT=$(bash "$CQ" --status 2>&1) || RC=$?
check "--status: the queued request and the beat" "0 1 1" "$RC $(grep -c '^== queued 1: cmd-a10001: gate ui on exp-wip-x$' <<<"$OUT") $(grep -c 'the runner is not beating' <<<"$OUT")"
RC=0
OUT=$(bash "$CQ" --cancel cmd-ffffff 2>&1) || RC=$?
check "--cancel of an id the queue does not hold: refused, exit 2, nothing written" "2 0" "$RC $(find "$Q/cancel" -type f 2>/dev/null | wc -l | tr -d ' ')"
rm -rf "$Q"

echo "== the start refuses: ops/ not clean, a start from another worktree, and nothing runs"
echo '# edited' >>"$R/exp-pre-merge/ops/lib.sh"
RC=0
OUT=$(bash "$CQ" 2>&1) || RC=$?
check "ops/ edited in exp-pre-merge: refused, exit 2, no queue made" "2 1 none" "$RC $(grep -c '^== refused: ops/ is not clean' <<<"$OUT") $([ -e "$Q" ] && echo made || echo none)"
git -C "$R/exp-pre-merge" checkout -q -- ops/lib.sh
RC=0
OUT=$(bash "$WX/ops/check-queue.sh" 2>&1) || RC=$?
check "started from another worktree: refused, exit 2" "2 1" "$RC $(grep -c '^== refused: the runner starts from .*exp-pre-merge only' <<<"$OUT")"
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
put cmd-b00005 worktree "$WX/../exp-orch"
put cmd-b00006 worktree "$R/exp-orch"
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
check "  exp-orch, the non-exp worktree and a path outside" "1 1 1" "$(v 6 | grep -c 'is not <credo root>') $(v 7 | grep -c 'is not <credo root>') $(v 8 | grep -c 'is not <credo root>')"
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
start_runner GATE_LOCK=/nonexistent/lock CI=1 WALK_OS=x LOGGED_TICK=99 OPS_LOG_DIR="$T/elsewhere" QUEUE_LIMIT_S=30 QUEUE_WAIT_S=4
SHORT=$(git -C "$R/exp-pre-merge" rev-parse HEAD | cut -c1-10)
COPY=$Q/runner-$SHORT
check "the copy is made from the tip: its five files, a record, read-only" "5 1 0" \
  "$(ls "$COPY"/ops | wc -l | tr -d ' ') $([ -f "$COPY/SUMS" ] && echo 1 || echo 0) $(find "$COPY/ops" -type f -perm -u+w | wc -l | tr -d ' ')"
check "  the copy equals the committed files" 0 "$(for f in check-queue.sh lib.sh logged.sh c-storage.service audit-backbone.service; do git -C "$R/exp-pre-merge" show "HEAD:ops/$f" | cmp -s - "$COPY/ops/$f" || echo diff; done | wc -l | tr -d ' ')"
check "  the record holds five checksums" 1 "$(grep -c '^\([0-9a-f]\{64\} \)\{4\}[0-9a-f]\{64\}  ' "$COPY/SUMS")"
check "  the start lines: runner and copy, node, pnpm, go, queue, life" "1 1 1 1 1 1" \
  "$(grep -c "^== runner $SHORT, run from the copy $COPY;" "$ROUT") $(grep -c '^== node: ' "$ROUT") $(grep -c '^== pnpm: ' "$ROUT") $(grep -c '^== go: ' "$ROUT") $(grep -c "^== queue: $Q;" "$ROUT") $(grep -c '^== life: ends at [0-2][0-9]:[0-5][0-9] at the latest, after 4 hours with no request' "$ROUT")"
check "  the runner's own log is in the credo root's logs/" 1 \
  "$(grep -c "^== check-queue runner started" "$(ls -t "$R"/logs/*-check-queue-runner.log | head -n 1)")"
sleep 2
check "  the idle line each tick, alive beaten, the lock and the info there" "1 1 1 1" \
  "$([ "$(count '^== idle, 0 queued' "$ROUT")" -ge 2 ] && echo 1 || echo 0) $([ -f "$Q/alive" ] && echo 1 || echo 0) $(grep -c "^pid=$RPID id=runner-" "$Q/runner.lock/owner") $(grep -c "^commit=$SHORT$" "$Q/runner.info")"
check "  done/ keeps a new file and prunes the one older than 7 days" "gone there" \
  "$([ -e "$Q/done/old.verdict" ] && echo there || echo gone) $([ -e "$Q/done/new.verdict" ] && echo there || echo gone)"
RC=0
OUT=$(bash "$CQ" 2>&1) || RC=$?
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
  "$(grep -c '^caffeinate -i bash ' "$T/caffeinate.calls") $(grep -c '^env GATE_LOCK=unset CI=unset WALK_OS=unset QUEUE_TICK=unset LOGGED_TICK=unset OPS_LOG_DIR=unset$' "$R/gate-calls")"
check "  the gate's own log is in <root>/logs, not where OPS_LOG_DIR pointed" "1 0" \
  "$(ls "$R"/logs/*-"$ID-gate-ui"-logged.log | wc -l | tr -d ' ') $([ -e "$T/elsewhere" ] && echo 1 || echo 0)"
check "  both locks are free at the end" free "$(await 5 test ! -d "$R/.gate-lock"; locks_free)"
check "  the verdict's lines" "1 1 1 1 1 1 1" \
  "$(grep -c "^id: $ID\$" "$(vf "$ID")") $(grep -c '^check: gate ui$' "$(vf "$ID")") $(grep -c "^worktree: $WX (exp-x)\$" "$(vf "$ID")") $(grep -c "^commit: $(git -C "$WX" rev-parse HEAD) (as asked; the tree clean at the start and at the end)\$" "$(vf "$ID")") $(grep -c '^times: asked [0-9:]*, taken [0-9:]*, started [0-9:]* after [0-9]*m[0-9]*s (the locks and the load), ended [0-9:]* after [0-9]*m[0-9]*s$' "$(vf "$ID")") $(grep -c '^steps: typecheck 0 eslint 0 prettier 0 test 0 knip 0$' "$(vf "$ID")") $(grep -c "^log: $R/logs/.*-$ID-gate-ui-logged.log\$" "$(vf "$ID")")"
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
WY=$R/exp-wip-y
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
check "the gate lock's wait prints its bound and clock time first" 1 "$(grep -c "^== waiting: lock $R/.gate-lock is held by: pid=$LIVE id=held-gate .*; it may wait up to 4s, until [0-2][0-9]:[0-5][0-9], a line every 1s\$" "$ROUT")"
sleep 1.1
unhold "$R/.gate-lock"
await 8 grep -q "^== waiting: the shared lock" "$ROUT" || true
check "  then the shared lock's wait, the gate lock already the runner's" "1 1" \
  "$(grep -c "^== waiting: the shared lock $SHARED is held by: pid=$LIVE id=held-shared .*(pid $LIVE is still alive); it may wait up to 4s, until [0-2][0-9]:[0-5][0-9], a line every 1s\$" "$ROUT") $(grep -c "^pid=$RPID id=[0-9a-f]\{8\} " "$R/.gate-lock/owner")"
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
  RC=0
  wait "$W" || RC=$?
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
await 10 ended "$RPID" || true
RRC=0
wait "$RPID" 2>/dev/null || RRC=$?
check "the life over: it ends by itself, exit 0, one line" "0 1 1" "$RRC $(grep -c '^== verdict: the runner ended: its life of 2s is over;' "$ROUT") $(grep -c '^== done$' "$ROUT")"
start_runner QUEUE_IDLE_S=2
await 10 ended "$RPID" || true
RRC=0
wait "$RPID" 2>/dev/null || RRC=$?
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
await 15 ended "$RPID" || true
RRC=0
wait "$RPID" 2>/dev/null || RRC=$?
SLOWPID=$(cat "$R/slow.pid" 2>/dev/null || echo 0)
check "the runner exits 130, its log ends on it" "130 1" "$RRC $(tail -n 1 "$ROUT" | grep -c '^== exit 130 after ')"
check "  the check in hand got a stopped verdict, its group is gone, the locks are free" "stopped gone free" \
  "$(field "$RUN3" verdict) $(sleep 0.5; kill -0 "$SLOWPID" 2>/dev/null && echo alive || echo gone) $(locks_free)"
check "  the runner lock and the beat are gone" "gone gone" "$([ -d "$Q/runner.lock" ] && echo there || echo gone) $([ -e "$Q/alive" ] && echo there || echo gone)"
gate_mode green

echo "== a copy changed under the runner stops it before the next check, though its record file is rewritten to match"
start_runner
COPY=$Q/runner-$(git -C "$R/exp-pre-merge" rev-parse HEAD | cut -c1-10)
chmod u+w "$COPY/ops/lib.sh"
echo '# changed under the runner' >>"$COPY/ops/lib.sh"
printf '%s %s %s  ops/check-queue.sh ops/lib.sh ops/logged.sh\n' "$(shasum -a 256 "$COPY/ops/check-queue.sh" | cut -d' ' -f1)" "$(shasum -a 256 "$COPY/ops/lib.sh" | cut -d' ' -f1)" "$(shasum -a 256 "$COPY/ops/logged.sh" | cut -d' ' -f1)" >"$COPY/SUMS"
CALLS=$(calls)
ask "$WX" ui
await_verdict "$ID" 10 || true
await 10 ended "$RPID" || true
RRC=0
wait "$RPID" 2>/dev/null || RRC=$?
check "the request is stopped, nothing run, the runner ends by itself, exit 1" "stopped 1 $CALLS 1" \
  "$(field "$ID" verdict) $(field "$ID" why | grep -c "the runner's own copy changed under it: restart the runner") $(calls) $RRC"
check "  the runner says so in one line, and holds no lock" "1 gone free" \
  "$(grep -c "^== verdict: the runner ended: the runner's own copy changed under it;" "$ROUT") $([ -d "$Q/runner.lock" ] && echo there || echo gone) $(locks_free)"

echo "== nothing of the test reached the real thing, and no process is left"
LEFT=0
for p in $PIDS; do kill -0 "$p" 2>/dev/null && LEFT=$((LEFT + 1)); done
[ ! -f "$R/slow.pid" ] || { kill -0 "$(cat "$R/slow.pid")" 2>/dev/null && LEFT=$((LEFT + 1)); }
check "every runner has ended" 0 "$LEFT"
check "  the real queue folder was not made by this test" "$REAL_QUEUE_BEFORE" "$(ls -d "$OPS_DIR"/../../.check-queue 2>/dev/null || echo none)"

[ "$fail" = 0 ] || { echo "ops/check-queue-test.sh: FAILURES"; exit 1; }
echo "ops/check-queue-test.sh: all checks passed"
