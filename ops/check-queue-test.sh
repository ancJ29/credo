#!/usr/bin/env bash
# ops/check-queue-test.sh: ops/check-queue.sh, each mode and the runner run whole on a stand-in credo root under the
# test's own temp folder (a bare repo with pre-merge, wip-x, wip-y, orch and a non-wip worktree, a stand-in
# ops/gate.sh in each that prints the gate's [n/5] lines and ends as the file <root>/gate-mode says, and stand-ins for ops/test.sh,
# walk/run.sh, pnpm and make for the other menu items, each ending as its own mode file says; stand-ins for uptime
# and caffeinate first on PATH; for the candidate item, stand-ins for gh and for `git push` alone (every other git is the
# real one), so nothing leaves this machine, and a HOME of its own; its own queue, gate lock and shared lock): the real <credo root>/.check-queue, .gate-lock,
# /tmp/claude-<uid>/test-run.lock and logs/ are never read or written. The ticks are one second (QUEUE_TICK, QUEUE_POLL).
# Every process it starts ends inside it: each runner is stopped or ends by itself, the stand-in gates' sleeps end with
# their group, and the end checks that none is left. ops/test.sh runs it as one section; it also runs alone.
# Expected length: about 240 seconds, 308 checks (180 and 274 measured 2026-12-23 in the sandbox, plus the screens part's 60 and 34).
# CQ_TEST_ONLY=demo runs the demo watcher cases alone, about 20 seconds; CQ_TEST_ONLY=candidate the candidate cases, about 130;
# CQ_TEST_ONLY=screens the screens-review cases and the list of refs, about 60; CQ_TEST_ONLY=ctrlc the candidate lane's Ctrl-C
# cases (the runner's children well and stopped), about 25.
# shellcheck disable=SC2012,SC2016,SC2030,SC2031,SC2059 # file names the test itself made; the text read from the scripts is quoted as written; the subshells set their own queue folder; put's format is the test's own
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
cp "$OPS_DIR/check-queue.sh" "$OPS_DIR/candidate.sh" "$OPS_DIR/lib.sh" "$OPS_DIR/logged.sh" "$OPS_DIR/c-storage.service" "$OPS_DIR/audit-backbone.service" "$T/seed/ops/"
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
mkdir -p "$T/seed/.github/workflows" "$T/seed/walk"
echo "name: ci" >"$T/seed/.github/workflows/ci.yml"
# the pictures are not in git: the list is, a line a picture (its sum, its path)
PIC=walk/specs/a.spec.ts-snapshots/one-linux.png
printf '%s  %s\n' "$(echo "one picture" | { shasum -a 256 2>/dev/null || sha256sum; } | cut -d' ' -f1)" "$PIC" >"$T/seed/walk/pictures.sha256"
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
# git: `push` alone is a stand-in (every other call is the real git): it records its arguments and what it could see, and keeps
# "GitHub's candidate" in <T>/remote-candidate. gh: GitHub's side of the candidate item, its answers chosen by <T>/gh-mode.
# on a Mac /usr/bin/git is a shim that looks git up again for every new HOME (slow, and noisy where its cache cannot be written)
REAL_GIT=$(xcrun -f git 2>/dev/null || command -v git)
cat >"$T/bin/git" <<GIT
#!/bin/sh
case " \$* " in
  *" push "*) ;;
  *" ls-tree "*walk/specs*)
    [ -f "$T/lands-race" ] || exec "$REAL_GIT" "\$@"
    wt=\$(cat "$T/lands-race")
    rm -f "$T/lands-race"
    "$REAL_GIT" "\$@"
    echo x >"\$wt/raced.txt"
    "$REAL_GIT" -C "\$wt" add raced.txt
    "$REAL_GIT" -C "\$wt" commit -q -m "made while the sums were read"
    exit 0
    ;;
  *) exec "$REAL_GIT" "\$@" ;;
esac
gd='' last=''
for a in "\$@"; do
  case "\$a" in --git-dir=*) gd=\${a#--git-dir=} ;; esac
  last=\$a
done
sha=\${last%%:*}
{
  echo push-call
  for a in "\$@"; do echo "arg \$a"; done
  echo "ssh \${GIT_SSH_COMMAND:-unset}"
  echo "global \${GIT_CONFIG_GLOBAL:-unset} system \${GIT_CONFIG_SYSTEM:-unset}"
  echo "url-settings \$("$REAL_GIT" --git-dir="\$gd" config --get-regexp '^url\\.' | wc -l | tr -d ' ')"
  echo "object \$("$REAL_GIT" --git-dir="\$gd" cat-file -t "\$sha" 2>/dev/null)"
} >>"$T/push.calls"
[ ! -f "$T/push-fail" ] || { echo "fatal: refused by the stand-in"; exit 128; }
# as git: a branch already at the commit is not moved, and no run starts
there=remote-candidate
[ "\${last#*:}" != refs/heads/screens/review ] || there=remote-screens
[ "\$(cat "$T/\$there" 2>/dev/null)" != "\$sha" ] || { echo "Everything up-to-date"; exit 0; }
if [ "\${last#*:}" = refs/heads/screens/review ]; then
  # a push that moves the branch starts one run of the workflow screens
  echo "\$sha" >"$T/remote-screens"
  n=\$(cat "$T/screens-runs" 2>/dev/null | wc -l | tr -d ' ')
  echo "\$((301 + n)) \$sha" >>"$T/screens-runs"
  [ "\$(cat "$T/gh-mode" 2>/dev/null)" != late ] || : >"$T/hide-new"
else
  echo "\$sha" >"$T/remote-candidate"
  mkdir -p "$T/walk-of"
  echo >>"$T/walk-of/\$sha"
  [ "\$(cat "$T/gh-mode" 2>/dev/null)" != late ] || : >"$T/hide-new"
fi
echo "pushed"
GIT
cat >"$T/bin/gh" <<'GH'
#!/usr/bin/env bash
T=@T@
R=$T/credo
mode=$(cat "$T/gh-mode" 2>/dev/null || echo green)
echo "gh $*" >>"$T/gh.calls"
there=$(cat "$T/remote-candidate" 2>/dev/null)
arg_after() { local f=$1 p='' a; shift; for a in "$@"; do [ "$p" != "$f" ] || { echo "$a"; return; }; p=$a; done; }
sum() { if command -v shasum >/dev/null 2>&1; then shasum -a 256 | cut -d' ' -f1; else sha256sum | cut -d' ' -f1; fi; }
# runs <file, a line a run> <first id> <workflow> <branch> <hide file>: the list, newest first, each later run 1000 on;
# while the hide file is there (`late`), one list lacks the newest
runs() {
  local n
  n=$(wc -l <"$1" | tr -d ' ')
  if [ -e "$5" ]; then n=$((n - 1)); rm -f "$5"; fi
  jq -nc --argjson n "$n" --argjson first "$2" --arg w "$3" --arg b "$4" \
    '[range($n - 1; -1; -1) | {databaseId: ($first + 1000 * .), workflowName: $w, headBranch: $b}]'
}
job() { # <name> <conclusion> <steps>
  printf '{"name":"%s","status":"completed","conclusion":"%s","startedAt":"2026-01-01T00:00:00Z","completedAt":"2026-01-01T00:12:00Z","steps":%s}' "$1" "$2" "$3"
}
case "$1 $2" in
  "auth status") exit 0 ;;
  api\ *)
    case $2 in
      repos/o/r/git/ref/heads/main) [ -s "$T/gh-main" ] && cat "$T/gh-main" || exit 1 ;;
      repos/o/r/git/ref/heads/candidate) [ ! -e "$T/tip-unread" ] && [ -n "$there" ] && echo "$there" || exit 1 ;;
      repos/o/r/git/ref/heads/screens/review) [ ! -e "$T/tip-unread" ] && cat "$T/remote-screens" 2>/dev/null || exit 1 ;;
      *) exit 1 ;;
    esac
    ;;
  "workflow run")
    mkdir -p "$T/ci-of"
    echo >>"$T/ci-of/$there"
    [ "$mode" != late ] || : >"$T/hide-ci"
    ;;
  "run list")
    sha=$(arg_after --commit "$@")
    out='[]'
    case $(arg_after --event "$@") in
      push)
        branch=candidate
        [ "$mode" != otherbranch ] || branch=main
        [ ! -e "$T/walk-of/$sha" ] || out=$(runs "$T/walk-of/$sha" 111 walk "$branch" "$T/hide-new")
        # the screens runs of this commit, newest first; `late`: the first list after a push lacks the new one
        ids=$(awk -v s="$sha" '$2 == s { print $1 }' "$T/screens-runs" 2>/dev/null | sort -rn)
        if [ -e "$T/hide-new" ]; then ids=$(printf '%s\n' "$ids" | tail -n +2); rm -f "$T/hide-new"; fi
        if [ -n "$ids" ]; then
          out=$(printf '%s\n' $ids | jq -s 'map({databaseId: ., workflowName: "screens", headBranch: "screens/review"})')
        fi
        ;;
      workflow_dispatch) [ "$mode" = noci ] || [ ! -e "$T/ci-of/$sha" ] || out=$(runs "$T/ci-of/$sha" 222 ci candidate "$T/hide-ci") ;;
    esac
    printf '%s' "$out" | jq -r "$(arg_after --jq "$@")"
    ;;
  "run view")
    id=$5
    if [ "$id" -ge 300 ] && [ "$id" -lt 1000 ]; then
      sha=$(awk -v i="$id" '$1 == i { print $2 }' "$T/screens-runs")
      why="not set up: the channel review has no Netlify site or no server in ops/screens-channels; nothing will be published"
      case " $* " in
        *" --log-failed "*) echo "the failed step of $id"; exit 0 ;;
        *" --log "*)
          [ "$mode" != nolog ] || exit 1
          printf 'build\tPrepare the site\t2026-01-01T00:00:00Z channel review: a line of run %s\n' "$id"
          # said <job> <text>: a line of the run's log, as `gh run view --log` gives it
          said() { printf '%s\tA step\t2026-01-01T00:00:00.1234567Z %s\n' "$1" "$2"; }
          case $mode in
            notsetup) printf 'build\tPrepare the site\t2026-01-01T00:00:00Z %s\n' "$why" ;;
            otherjob) printf 'publish\tPublish\t2026-01-01T00:00:00Z %s\n' "$why" ;;
            saidquick | saidsilent | saidrefasked | saidrefgreen)
              # first, what is not read: another job's lines, and words that do not start a line
              said publish 'check: not this job'
              said publish 'refused: not this job'
              said build '  echo "refused: not at the start"'
              said build 'check: quick, against the server of deploy/fjord'
              said build "server: fjord runs 1cabb1147, the same server code"
              case $mode in
                saidsilent) said asked 'asked: the page is this build; fjord did not answer (503), so whether it allows the page is not known' ;;
                saidrefasked) said asked 'refused: fjord does not allow https://review--x.netlify.app: ops/origins.sh fjord --add https://review--x.netlify.app' ;;
                saidrefgreen) said build 'refused: said in a run that ended green' ;;
                *) said asked 'asked: the page is this build, and fjord allows it' ;;
              esac
              ;;
            saidlook) said build 'check: look (no environment for this channel)' ;;
            saidother) said build "server: fjord runs 1cabb1147, other server code $(printf '\033') $(printf 'x%.0s' $(seq 1 300))" ;;
            saidrefbuild)
              said build 'check: quick, against the server of deploy/fjord'
              said build "refused: the screens hold newer forms of order than fjord's server (1cabb1147): deploy the server first"
              ;;
          esac
          exit 0
          ;;
      esac
      status=completed conc=success build=success pub=success ask='' steps='[{}]'
      case $mode in
        notsetup | nolog | otherjob) pub=skipped ;;
        buildred | saidrefbuild) conc=failure build=failure pub=skipped ;;
        pubred) conc=failure pub=failure ;;
        saidrefasked) conc=failure ask=failure ;;
        replaced) conc=cancelled pub=cancelled; echo 0123456789012345678901234567890123456789 >"$T/remote-screens" ;;
        scancel) conc=cancelled pub=cancelled ;;
        nostep) conc=failure pub=failure steps='[]' ;;
        otherhead) sha=0123456789012345678901234567890123456789 ;;
        slow) status=in_progress conc='' ;;
      esac
      pubsteps=$steps
      [ "$pub" != skipped ] || pubsteps='[]'
      # the job `asked` runs after a publish that succeeded; `oldflow` is a workflow that has none
      [ -n "$ask" ] || { ask=success; [ "$pub" = success ] || ask=skipped; }
      asked=",$(job asked "$ask" "$steps")"
      [ "$mode" != oldflow ] || asked=''
      printf '{"databaseId":%s,"headSha":"%s","headBranch":"screens/review","status":"%s","conclusion":"%s","url":"https://github.com/o/r/actions/runs/%s","jobs":[%s,%s%s]}\n' \
        "$id" "$sha" "$status" "$conc" "$id" "$(job build "$build" "$steps")" "$(job publish "$pub" "$pubsteps")" "$asked"
      exit 0
    fi
    case " $* " in *" --log-failed "*) echo "the failed step of $id"; exit 0 ;; esac
    kind=$((id % 1000))
    conc=success steps='[{}]'
    case $kind:$mode in
      111:walkred | 111:shotsred) conc=failure ;;
      111:cancelled) conc=cancelled ;;
      222:cired) conc=failure ;;
      222:nostep) conc=failure steps='[]' ;;
    esac
    if [ "$kind" = 111 ]; then jobs="$(job build success "$steps"),$(job verdict "$conc" "$steps")"
    else jobs="$(job check success "$steps"),$(job app-ui "$conc" "$steps")"; fi
    case $kind:$mode in
      222:redjob) jobs="$(job check success "$steps"),$(job app-ui failure "$steps")" ;;
      222:skipjob) jobs="$(job check success "$steps"),$(job app-ui skipped '[]')" ;;
    esac
    head=$there
    [ "$mode" != otherhead ] || head=0123456789012345678901234567890123456789
    status=completed
    if [ "$mode" = slow ]; then status=in_progress conc=''; fi
    # as gh: a field is there only when --json names it
    attempt=''
    case $(arg_after --json "$@") in
      *attempt*)
        attempt='"attempt":1,'
        case $kind:$mode in 111:walktry2 | 222:citry2) attempt='"attempt":2,' ;; esac
        ;;
    esac
    printf '{"databaseId":%s,"headSha":"%s","headBranch":"candidate","status":"%s","conclusion":"%s",%s"url":"u","jobs":[%s]}
' "$id" "$head" "$status" "$conc" "$attempt" "$jobs"
    ;;
  "run download")
    dir=$(arg_after -D "$@")
    case $(arg_after -n "$@") in
      walk-verdict)
        mkdir -p "$dir"
        case $mode in
          nojoin) echo x >"$dir/results.txt" ;;
          shots | shotsred)
            # as walk/run.sh's join writes them; the comparisons that are not full-1 to the bases are not counted
            cat >"$dir/join.log" <<'JOIN'
-- compare fake to full-1: one (elapsed 1m00s)
compare fake to full-1: one: 6 pictures, 1 moved, 0 new, 0 without a counterpart, 0 unreadable
  moved 9-not-counted-en-390.png: 9999 px, shade 1, box 1,1 to 2,2 (named)
-- compare full-1 to the bases: one (elapsed 1m01s)
compare full-1 to the bases: one: 6 pictures, 4 moved, 1 new, 0 without a counterpart, 0 unreadable
  moved 1-list-en-1280.png: 40 px, shade 1, box 1,1 to 2,2 (named)
  moved 1-list-vi-390.png: 718 px, shade 1, box 1,1 to 2,2 (named)
  moved 2-form-en-390.png: size 390x10 against 390x12 (named)
  moved 2-form-vi-390.png: 5000 px, shade 1, box 1,1 to 2,2 (named)
  new 3-added-en-768.png
  within the tolerance 8-not-counted-en-390.png: 400 px, shade 1, box 1,1 to 2,2 (at most 1000 px reads the same)
-- compare full-1 to the bases: two (elapsed 1m02s)
compare full-1 to the bases: two: 3 pictures, 0 moved, 0 new, 0 without a counterpart, 0 unreadable
== 5/6 the next part
  moved 7-not-counted-en-390.png: 9 px
JOIN
            ;;
          noshots) printf -- '-- compare full-1 to the bases: one (elapsed 1m01s)\n' >"$dir/join.log" ;;
          *) echo "== verdict: the stand-in's" >"$dir/join.log" ;;
        esac
        ;;
      walk-bases)
        [ "$mode" != nobases ] || exit 1
        mkdir -p "$dir"
        [ "$mode" != shots ] || echo "walk/specs/four.spec.ts-snapshots/4-gone-en-1280-four-full-linux.png" >"$dir/removed.txt"
        if [ "$mode" = otherbases ]; then echo 0123456789012345678901234567890123456789; else echo "$there"; fi >"$dir/run.txt"
        if [ "$mode" = moved ]; then
          echo "$(echo moved | sum)  walk/specs/a.spec.ts-snapshots/one-linux.png" >"$dir/bases.sha256"
        else
          git --git-dir="$R/.bare" cat-file blob "$there:walk/pictures.sha256" >"$dir/bases.sha256"
        fi
        ;;
      walk-pictures)
        mkdir -p "$dir/walk/specs/x-snapshots"
        echo new >"$dir/walk/specs/x-snapshots/n.png"
        ;;
      *) exit 1 ;;
    esac
    ;;
  *) exit 1 ;;
esac
GH
sed -i.bak "s|^T=@T@\$|T=$T|" "$T/bin/gh" && rm -f "$T/bin/gh.bak"
chmod +x "$T/bin/uptime" "$T/bin/caffeinate" "$T/bin/pnpm" "$T/bin/make" "$T/bin/ps" "$T/bin/git" "$T/bin/gh"
# the runner reads the human's git settings at its start (it unsets every GIT_ variable): a HOME of the test's own
mkdir -p "$T/home"
printf '[core]\n\tsshCommand = ssh -i held-key\n' >"$T/home/.gitconfig"
export HOME=$T/home
unset XDG_CONFIG_HOME
git -C "$R" config remote.origin.url git@github.com:o/r.git
git -C "$R/pre-merge" rev-parse HEAD >"$T/gh-main"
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
    # what a hang looks like, before the kill: the runner's last lines, and its process group as ps shows it
    echo "  the runner's last 15 lines, then its group (pid, group, state, command):"
    tail -n 15 "$ROUT" 2>/dev/null | sed 's/^/ | /'
    ps -A -o pid=,pgid=,stat=,command= 2>&1 | awk -v g="$1" '$2 == g || tolower($0) ~ /not permitted/' | sed 's/^/ | /'
    kill -KILL -- "-$1" 2>/dev/null || kill -KILL "$1" 2>/dev/null || true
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
# candidate_cases: the candidate item on the stand-ins for gh and git push; CQ_TEST_ONLY=candidate runs it alone
# lane_setup: the worktree wip-z and the helpers both GitHub items' cases use; sets WZ and BASE
lane_setup() {
rm -rf "$Q"
WZ=$R/wip-z
[ -d "$WZ" ] || git -C "$R" worktree add -q -b z wip-z pre-merge
BASE=$(git -C "$WZ" rev-parse HEAD)
pushes() { local p; p=$(count '^push-call' "$T/push.calls"); echo "${p:-0}"; }
cstart() { start_runner QUEUE_CAND_TICK=1 QUEUE_CAND_TRIES=2; }
gh_mode() { echo "$1" >"$T/gh-mode"; }
cask() { # <worktree> [<commit>]: a candidate request; ID
  local o
  N_ID=$((N_ID + 1))
  ID=$(printf 'cmd-%06x' $((0xaa0000 + N_ID)))
  o=$(bash "$CQ" --request --id "$ID" --check candidate --worktree "$1" --commit "${2:-$(git -C "$1" rev-parse HEAD)}" --by test 2>&1) ||
    { echo "  FAIL cask: the writer refused: $o"; fail=1; }
}
crun() { cask "$@"; await_verdict "$ID" 40 || true; } # <worktree> [<commit>]
fresh() { git -C "$WZ" commit -q --allow-empty -m "${1:-next}" ${2:+-m "$2"}; } # a new tip on wip-z
back() { git -C "$WZ" reset -q --hard "$BASE"; }
clog() { ls "$R"/logs/*-"$1-candidate"-logged.log 2>/dev/null | head -n 1; }
cpid() { sed -n 's/^== candidate.sh pid \([0-9]*\)$/\1/p' "$(clog "$1")" 2>/dev/null | head -n 1; }
waiting() { grep -q '^== waiting for the runs' "$(clog "$1")" 2>/dev/null; }
refusal() { # <name> <text of the why> <worktree> [<commit>]: refused by the runner, and no push was called
  local name=$1 text=$2 before
  shift 2
  before=$(pushes)
  crun "$@"
  check "$name: refused, no push was called" "refused 1 $before" "$(field "$ID" verdict) $(field "$ID" why | grep -c -- "$text") $(pushes)"
}
# plant <line>: a commit on wip-z adding a file that holds the line
plant() {
  printf '%s\n' "$1" >"$WZ/planted.txt"
  git -C "$WZ" add planted.txt
  git -C "$WZ" commit -q -m planted
}
}
candidate_cases() {
local c out rc T0 B KEY LOGF CPID n A
echo "== candidate: a branch, address or ref given as a value is refused by the writer; nothing is queued or pushed"
lane_setup
refused "candidate with a branch" "unknown parameter: --branch" --id cmd-a00001 --check candidate --branch main --worktree "$WZ" --commit "$BASE"
refused "candidate with an address" "unknown parameter: --address" --id cmd-a00001 --check candidate --address git@github.com:x/y.git --worktree "$WZ" --commit "$BASE"
refused "candidate with a ref" "unknown parameter: --ref" --id cmd-a00001 --check candidate --ref main --worktree "$WZ" --commit "$BASE"
refused "a ref as the commit" "is not 7 to 40 lowercase hex" --id cmd-a00001 --check candidate --worktree "$WZ" --commit refs/heads/main
refused "a key of another item" "a key the candidate check does not use (pkg)" --id cmd-a00001 --check candidate --pkg ui --worktree "$WZ" --commit "$BASE"
check "  no push was called" 0 "$(pushes)"

echo "== candidate: the runner's start says where it may push; the commit's rules, each refusal with no push called"
rm -f "$T/push.calls" "$T/gh.calls" "$T/remote-candidate"
gh_mode green
cstart
check "the start prints the address, the branch, the ssh command and the workflow files" "1 1" \
  "$(grep -c '^== candidate: may push to git@github.com:o/r.git, the branches candidate and screens/review and no other; ssh: ssh -i held-key$' "$ROUT") $(grep -c "^== candidate: the workflow files are main's\$" "$ROUT")"
fresh
refusal "a commit that is not the tip" "is neither the tip of .* nor an empty commit on it" "$WZ" "$BASE"
printf 'format=1\nid=cmd-c10001\ncheck=candidate\nworktree=%s\ncommit=zzzzzzz\nby=t\nasked=2026-11-30 12:00:00\n' "$WZ" >"$Q/requests/20261130-140000-cmd-c10001.req"
await_verdict cmd-c10001 20 || true
check "a hand-written commit that is not hex: refused, no push was called" "refused 1 0" "$(field cmd-c10001 verdict) $(field cmd-c10001 why | grep -c 'is not 7 to 40 lowercase hex') $(pushes)"
git -C "$R" worktree add -q --detach wip-o pre-merge
git -C "$R/wip-o" checkout -q --orphan o
git -C "$R/wip-o" commit -q -m "no main in it"
refusal "a commit without main" "main is not in" "$R/wip-o"
c=$(printf '100644 blob %s\tx\n' "$(echo x | git -C "$WZ" hash-object -w --stdin)" | git -C "$WZ" mktree)
c=$(git -C "$WZ" commit-tree "$c" -p "$(git -C "$WZ" rev-parse HEAD)" -m "not empty")
refusal "an 'empty' commit with changed files" "is not empty" "$WZ" "$c"
c=$(git -C "$WZ" commit-tree "$(git -C "$WZ" rev-parse 'HEAD^{tree}')" -p "$(git -C "$WZ" rev-parse HEAD)" -p "$BASE" -m two)
refusal "a commit of two parents" "is neither the tip of .* nor an empty commit on it" "$WZ" "$c"
echo x >"$WZ/stray.txt"
refusal "a dirty tree" "is not clean (first paths: stray.txt" "$WZ"
rm -f "$WZ/stray.txt"
echo "on: push" >>"$WZ/.github/workflows/ci.yml"
git -C "$WZ" commit -q -am "a workflow"
refusal "a changed .github" "is not that of the commit the runner was started at (workflows/ci.yml" "$WZ"
back
# built here, so this file holds no key shape of its own
KEY="AKIA$(printf 'Q%.0s' $(seq 1 16))"
echo "key = $KEY" >"$WZ/planted.txt"
git -C "$WZ" add planted.txt
git -C "$WZ" commit -q -m planted
refusal "a planted key" "a key shape in the lines added since main, in: planted.txt" "$WZ"
check "  the line is never printed" 0 "$(cat "$(vf "$ID")" "$(clog "$ID")" "$ROUT" | grep -c "$KEY")"
git -C "$WZ" rm -q planted.txt
git -C "$WZ" commit -q -m "removed again"
refusal "  and one removed again in a later commit, which the push would still publish" "in: planted.txt" "$WZ"
back
fresh "a message with $KEY"
refusal "a key in a commit message" "a key shape in a commit message" "$WZ"
back
echo "== candidate: GitHub's own main is where the search starts, whatever the local main says"
plant "key = $KEY"
git -C "$R/main" reset -q --hard "$(git -C "$WZ" rev-parse HEAD)"
refusal "a key under a local main moved forward over it" "in: planted.txt" "$WZ"
git -C "$R/main" reset -q --hard "$BASE"
back
mv "$T/gh-main" "$T/gh-main.away"
refusal "GitHub's main unread" "GitHub's main could not be read" "$WZ"
echo "not-an-id" >"$T/gh-main"
refusal "GitHub's main not 40 hex" "GitHub's main could not be read" "$WZ"
git -C "$WZ" commit-tree "$(git -C "$WZ" rev-parse 'HEAD^{tree}')" -m "elsewhere" >"$T/gh-main"
refusal "GitHub's main not under the commit" "GitHub's main .* is not in" "$WZ"
mv "$T/gh-main.away" "$T/gh-main"
echo "== candidate: the search does not obey the shared repository's configuration"
fresh "a message with $KEY"
git -C "$R" config i18n.logOutputEncoding UTF-16
refusal "a key in a message, the log's encoding set to UTF-16" "a key shape in a commit message" "$WZ"
git -C "$R" config --unset i18n.logOutputEncoding
back
# a root commit of its own adds the key, the next removes the file, then merged: only the root commit's own lines hold it
git -C "$R" worktree add -q --detach wip-r pre-merge
git -C "$R/wip-r" checkout -q --orphan r
git -C "$R/wip-r" rm -q -rf .
printf 'key = %s\n' "$KEY" >"$R/wip-r/rooted.txt"
git -C "$R/wip-r" add rooted.txt
git -C "$R/wip-r" commit -q -m "a root"
git -C "$R/wip-r" rm -q rooted.txt
git -C "$R/wip-r" commit -q -m "removed"
git -C "$WZ" merge -q --no-edit --allow-unrelated-histories r
git -C "$R" config log.showRoot false
refusal "a key in a merged root commit, log.showRoot off" "in: rooted.txt" "$WZ"
git -C "$R" config --unset log.showRoot
back
echo "== candidate: each key shape is refused; prose and an EXAMPLE line are not"
L40=$(printf 'a%.0s' $(seq 1 36))
L22=$(printf 'b%.0s' $(seq 1 22))
shape() { # <name> <line>
  plant "$2"
  refusal "a key shape: $1" "in: planted.txt" "$WZ"
  back
}
shape "an AWS key id" "id $KEY"
shape "a bearer token with a digit" "Authorization: Bearer $(printf 'abcdefg%s' 1)"
shape "a bearer token of 20 characters" "Authorization: Bearer $(printf 'q%.0s' $(seq 1 20))"
shape "a GitHub token" "t ghp_$L40"
shape "a fine-grained GitHub token" "t github_pat_$L22"
shape "a private key" "-----BEGIN $(printf 'RSA') PRIVATE KEY-----"
shape "a Slack webhook" "https://hooks.slack$(printf '.com')/services/T000/B000/xxxx"
gh_mode green
plant "Bearer authentication is used; key = ${KEY} (an EXAMPLE)"
crun "$WZ"
check "prose after Bearer, and a line holding EXAMPLE: green" "green" "$(field "$ID" verdict)"
back
stop_runner

echo "== candidate: what the start refuses for its runner: a rewriting setting, another shape of address, a second address setting, an ssh command of the repository's own"
start_refusal() { # <name> <text> <git config args to set> ; the caller unsets
  cstart
  refusal "$1" "$2" "$WZ"
  check "  and the start says so" 1 "$(grep -c "^== candidate and screens-review: refused for this runner: .*$2" "$ROUT")"
  stop_runner
}
git -C "$R" config url.git@evil.example:.insteadOf git@github.com:
start_refusal "an insteadOf" "a setting rewrites addresses"
git -C "$R" config --unset url.git@evil.example:.insteadOf
git -C "$R" config url.git@evil.example:.pushInsteadOf git@github.com:
start_refusal "a pushInsteadOf" "a setting rewrites addresses"
git -C "$R" config --unset url.git@evil.example:.pushInsteadOf
git -C "$R" config remote.origin.url https://github.com/o/r.git
start_refusal "an address of another shape" "does not read git@github.com:<owner>/<repository>.git"
git -C "$R" config remote.origin.url git@github.com:o/r.git
git -C "$R" config remote.origin.pushurl git@github.com:o/other.git
start_refusal "a pushurl" "origin has a pushurl"
git -C "$R" config --unset remote.origin.pushurl
git -C "$R" config --add remote.origin.url git@github.com:o/other.git
start_refusal "a second address" "origin has more than one address"
git -C "$R" config --unset remote.origin.url o/other
git -C "$R" config core.sshCommand "sh -c false"
start_refusal "an ssh command in the repository's own config" "set in the repository's own configuration"
git -C "$R" config --unset core.sshCommand
echo "# pre-merge alone" >>"$R/pre-merge/.github/workflows/ci.yml"
git -C "$R/pre-merge" commit -q -am "a workflow on pre-merge"
cstart
check "workflow files that differ from main's are named at the start" 1 "$(grep -c "^== candidate: the workflow files differ from main's in 1 files: .github/workflows/ci.yml\$" "$ROUT")"
stop_runner
git -C "$R/pre-merge" reset -q --hard HEAD~1

echo "== candidate: a whole green run: the push's exact arguments, the held values though the config changes, ci pressed, both read, saved"
cstart
git -C "$R" config url.git@evil.example:.insteadOf git@github.com:
git -C "$R" config core.sshCommand "sh -c false"
git -C "$R" config remote.origin.url git@github.com:o/changed.git
rm -f "$T/push.calls" "$T/gh.calls"
fresh green
# an empty commit on the tip, holding main: the branch does not move
c=$(git -C "$WZ" commit-tree "$(git -C "$WZ" rev-parse 'HEAD^{tree}')" -p "$(git -C "$WZ" rev-parse HEAD)" -m "again, please")
crun "$WZ" "$c"
git -C "$R" config --unset url.git@evil.example:.insteadOf
git -C "$R" config --unset core.sshCommand
git -C "$R" config remote.origin.url git@github.com:o/r.git
GREEN=$ID
check "green, exit 0, lands yes" "green 0 yes" "$(field "$ID" verdict) $(field "$ID" exit) $(field "$ID" lands)"
check "  one push, its arguments exactly these after its own git folder" "1 1 push --force --no-verify --no-follow-tags --no-recurse-submodules git@github.com:o/r.git $c:refs/heads/candidate" \
  "$(pushes) $(grep -c '^arg --git-dir=.*/push.git$' "$T/push.calls") $(sed -n 's/^arg //p' "$T/push.calls" | tail -n +2 | tr '\n' ' ' | sed 's/ $//')"
check "  the ssh command of the start, no global or system config, no url setting seen, the object there" "1 1 1 1" \
  "$(grep -c '^ssh ssh -i held-key$' "$T/push.calls") $(grep -c '^global /dev/null system /dev/null$' "$T/push.calls") $(grep -c '^url-settings 0$' "$T/push.calls") $(grep -c '^object commit$' "$T/push.calls")"
check "  ci started once, on candidate, all literal; gh asked for the start's repository" "1 1 0" \
  "$(grep -c '^gh workflow run' "$T/gh.calls") $(grep -cx 'gh workflow run ci.yml --ref candidate -R o/r' "$T/gh.calls") $(grep -c 'changed' "$T/gh.calls")"
check "  the verdict's lines: walk, ci, saved, code tree" "run 111, success, 12 min|run 222, success, 12 min|1 1" \
  "$(field "$ID" walk)|$(field "$ID" ci)|$(field "$ID" code-tree | grep -c '^[0-9a-f]\{40\}$') $(field "$ID" saved | grep -c "^$R/logs/[0-9-]*-$ID-candidate\$")"
check "  saved: each run's jobs, the walk's verdict and bases" "4" \
  "$(cd "$(field "$ID" saved)" && ls walk-jobs.json ci-jobs.json walk-verdict/join.log walk-bases/bases.sha256 2>/dev/null | wc -l | tr -d ' ')"
check "  the new pictures fetched into the same folder, after the verdict" "1 1" \
  "$([ -s "$(field "$ID" saved)/walk-bases/walk/specs/x-snapshots/n.png" ] && echo 1 || echo 0) $(awk '/^== verdict: green/ {v = 1} v && /^== artifact walk-pictures: saved/ {print 1; exit}' "$(clog "$ID")")"
check "  and added to the Mac's copy under its sum" "new 1" \
  "$(cat "$R/pictures/$(echo new | { shasum -a 256 2>/dev/null || sha256sum; } | cut -d' ' -f1)" 2>/dev/null) $(grep -c "^== pictures: [0-9]* added to $R/pictures\$" "$(clog "$ID")")"
T0=$(git -C "$WZ" rev-parse HEAD)
rc=0
out=$(bash "$CQ" --lands "$GREEN" --worktree "$WZ" 2>&1) || rc=$?
check "--lands on the tip, no picture moved: yes, exit 0" "0 1" "$rc $(grep -c "^== lands: yes: main may move to $T0 (1 base pictures" <<<"$out")"

echo "== candidate: the same commit asked again: read, not pushed, ci not pressed again"
n=$(pushes)
crun "$WZ" "$c"
check "green, no further push, no further press" "green $n 1 1" \
  "$(field "$ID" verdict) $(pushes) $(grep -c '^gh workflow run' "$T/gh.calls") $(grep -c 'nothing is pushed, its runs are read' "$(clog "$ID")")"

echo "== candidate: the branch's tip unread: the push moves nothing, and the runs that are there are read"
: >"$T/tip-unread"
n=$(pushes)
crun "$WZ" "$c"
rm -f "$T/tip-unread"
check "green on the first runs, one push that moved nothing, ci not pressed again" "green|run 111, success, 12 min|run 222, success, 12 min|$((n + 1)) 1 1" \
  "$(field "$ID" verdict)|$(field "$ID" walk)|$(field "$ID" ci)|$(pushes) $(grep -c '^gh workflow run' "$T/gh.calls") $(grep -c '^== the push moved nothing' "$(clog "$ID")")"

echo "== candidate: the branch moved back to an older commit: its new runs are read, never the old ones the list shows first"
fresh older
A=$(git -C "$WZ" rev-parse HEAD)
crun "$WZ"
fresh newer
crun "$WZ"
git -C "$WZ" reset -q --hard "$A"
gh_mode late
n=$(count '^gh workflow run' "$T/gh.calls")
crun "$WZ"
check "green on the second runs of walk and ci, ci pressed again" "green|run 1111, success, 12 min|run 1222, success, 12 min|$((n + 1))" \
  "$(field "$ID" verdict)|$(field "$ID" walk)|$(field "$ID" ci)|$(count '^gh workflow run' "$T/gh.calls")"
gh_mode green

echo "== candidate: a Mac copy that cannot be made leaves the verdict as it is"
rm -rf "$R/pictures"
: >"$R/pictures"
fresh nocopy
crun "$WZ"
check "green, lands yes, the line says none was added" "green yes 1" \
  "$(field "$ID" verdict) $(field "$ID" lands) $(grep -c "^== pictures: the Mac's copy .* cannot be made: none added\$" "$(clog "$ID")")"
rm -f "$R/pictures"

echo "== candidate: red is red: the walk, ci, a run never listed, no step run, a cancel on GitHub, the bases unread, a failed push"
red_case() { # <mode> <name> <text of the why>
  gh_mode "$1"
  fresh "$1"
  crun "$WZ"
  check "$2: red, lands no" "red no 1" "$(field "$ID" verdict) $(field "$ID" lands) $(field "$ID" why | grep -c -- "$3")"
}
red_case walkred "the walk red" "walk: run 111, failure, 12 min; red jobs: verdict"
check "  its failed steps' log is saved" 1 "$([ -s "$(field "$ID" saved)/walk-failed-steps.log" ] && echo 1 || echo 0)"
red_case cired "ci red" "ci: run 222, failure, 12 min; red jobs: app-ui"
red_case noci "ci never listed" "ci: never listed"
red_case nostep "GitHub ran no step" "GitHub ran no step"
red_case cancelled "a run cancelled" "walk: run 111, cancelled"
check "  the why says how to ask again" 1 "$(field "$ID" why | grep -c 'ask again with a new empty commit on the tip')"
red_case otherhead "a run of another commit" "walk: run 111 is not of this commit"
red_case redjob "a red job under a run that says success" "ci: run 222, success, 12 min; red jobs: app-ui"
red_case skipjob "a skipped job under a run that says success" "ci: run 222, success, 12 min; red jobs: app-ui"
red_case nojoin "the walk's verdict without its join.log" "the walk's verdict artifact could not be read"
red_case otherbases "bases of another commit" "the walk's bases are not of this commit"
red_case otherbranch "a walk run of another branch" "walk: never listed"
red_case nobases "the bases unread" "the walk's bases could not be read"
: >"$T/push-fail"
red_case green "a push that fails" "the push to candidate failed"
rm -f "$T/push-fail"
rc=0
out=$(bash "$CQ" --lands "$ID" --worktree "$WZ" 2>&1) || rc=$?
check "--lands of a red: no, exit 1" "1 1" "$rc $(grep -c "^== lands: no: $ID is not green\$" <<<"$out")"

echo "== candidate: a run's second try is said, of ci and of the walk; a first try says nothing"
for c in "citry2|run 111, success, 12 min|run 222, success, 12 min, try 2" "walktry2|run 111, success, 12 min, try 2|run 222, success, 12 min"; do
  gh_mode "${c%%|*}"
  fresh "${c%%|*}"
  crun "$WZ"
  check "${c%%|*}: green, the second try said on its own line alone" "green|${c#*|}" "$(field "$ID" verdict)|$(field "$ID" walk)|$(field "$ID" ci)"
done

echo "== candidate: the moved screens are named after a green whole walk, and change no verdict"
gh_mode shots
fresh shots
crun "$WZ"
check "green, lands yes; screens, pictures and names, each new and removed one marked" \
  "green yes|4 screens, 6 pictures against the kept ones: 1-list, 2-form, 3-added (new), 4-gone (removed)" \
  "$(field "$ID" verdict) $(field "$ID" lands)|$(field "$ID" moved)"
check "  moved.txt: walk, screen, pictures, the largest count or size, how" \
  "one 1-list 2 718 px moved;one 2-form 2 size moved;one 3-added 1 - new;four 4-gone 1 - removed;" \
  "$(tr '\t\n' ' ;' <"$(field "$ID" saved)/moved.txt")"
for c in "noshots|green|none" "green|green|not read" "shotsred|red|not read"; do
  gh_mode "${c%%|*}"
  fresh "moved-${c%%|*}"
  crun "$WZ"
  check "the walk ${c%%|*}: moved reads ${c##*|}" "${c#*|}" "$(field "$ID" verdict)|$(field "$ID" moved)"
done
gh_mode green

echo "== candidate: a part (Walk-only:) starts the walk alone and never lands"
gh_mode green
rm -f "$T/gh.calls"
fresh part "Walk-only: services"
crun "$WZ"
check "green, lands no, ci not run and not pressed" "green no 1 0" \
  "$(field "$ID" verdict) $(field "$ID" lands) $(field "$ID" ci | grep -c '^not run (a part') $(grep -c '^gh workflow run' "$T/gh.calls")"
rc=0
out=$(bash "$CQ" --lands "$ID" --worktree "$WZ" 2>&1) || rc=$?
check "  --lands says no" "1 1" "$rc $(grep -c '^== lands: no: .* says lands: no' <<<"$out")"

echo "== candidate: the lane takes no lock: it ends while both are held by others; a local gate runs and ends while the lane waits"
hold "$R/.gate-lock" held-gate
hold "$SHARED" held-shared
fresh nolock
crun "$WZ"
check "green with both locks held by others" "green 1 1" "$(field "$ID" verdict) $(grep -c id=held-gate "$R/.gate-lock/owner") $(grep -c id=held-shared "$SHARED/owner")"
unhold "$R/.gate-lock"
unhold "$SHARED"
gh_mode slow
gate_mode green
fresh slow
cask "$WZ"
n=$ID
await 20 waiting "$n" || true
check "while the lane waits, neither lock is held" free "$(locks_free)"
ask "$WX" ui
await_verdict "$ID" 20 || true
check "  a local gate ran to green, and the candidate is still running" "green 1 none" \
  "$(field "$ID" verdict) $([ -f "$Q/running/$n.req" ] && echo 1 || echo 0) $([ -f "$(vf "$n")" ] && echo there || echo none)"

echo "== candidate: cancel, stop and Ctrl-C leave no process"
CPID=$(cpid "$n")
bash "$CQ" --cancel "$n" >/dev/null
await_verdict "$n" 30 || true
check "cancelled: stopped, lands no, candidate.sh gone" "stopped no 1 gone" \
  "$(field "$n" verdict) $(field "$n" lands) $(field "$n" why | grep -c '^cancelled by a request') $(sleep 0.5; [ -n "$CPID" ] && ! kill -0 "$CPID" 2>/dev/null && echo gone || echo "there:$CPID")"
fresh stop
cask "$WZ"
n=$ID
await 20 waiting "$n" || true
bash "$CQ" --stop >/dev/null
sleep 1.5
check "--stop waits for the candidate in hand" "alive 1" "$(kill -0 "$RPID" 2>/dev/null && echo alive || echo gone) $(grep -c "^== waiting for the lane's item in hand" "$ROUT")"
gh_mode green
reap "$RPID" 30 "the runner's end after the candidate"
check "  it ends green, then the runner, exit 0" "green 0" "$(field "$n" verdict) $RRC"
ctrlc_cases

echo "== candidate: a copy changed under the runner stops the lane's run; a lane that is gone ends the runner"
gh_mode green
cstart
fresh copy
COPY=$Q/runner-$(git -C "$R/pre-merge" rev-parse HEAD | cut -c1-10)
chmod u+w "$COPY/ops/candidate.sh"
echo '# changed under the runner' >>"$COPY/ops/candidate.sh"
n=$(pushes)
crun "$WZ"
reap "$RPID" 20 "the runner's end"
check "the changed copy: stopped, no push, the runner ends, exit 1" "stopped 1 $n 1"   "$(field "$ID" verdict) $(field "$ID" why | grep -c "the runner's own copy changed under it") $(pushes) $RRC"
cstart
CPID=$(sed -n 's/^== the candidate lane is pid \([0-9]*\)$/\1/p' "$ROUT")
[ -z "$CPID" ] || kill -KILL "$CPID" 2>/dev/null
reap "$RPID" 15 "the runner's end once its lane is gone"
check "a lane that is gone: the runner ends by itself, exit 1, saying so" "1 1 gone" \
  "$RRC $(grep -c '^== verdict: the runner ended: the candidate lane is gone' "$ROUT") $([ -d "$Q/runner.lock" ] && echo there || echo gone)"

echo "== --lands where pictures moved: no on the commit GitHub ran, yes with exactly its list, no with a list changed, short, over or
a picture in git, or a code line"
back
gh_mode moved
cstart
fresh moved
crun "$WZ"
B=$ID
stop_runner
check "green, lands yes" "green yes" "$(field "$B" verdict) $(field "$B" lands)"
lands() { rc=0; out=$(bash "$CQ" --lands "$B" --worktree "$WZ" 2>&1) || rc=$?; } # rc, out
NOT_GH='^== lands: no: walk/pictures.sha256 is not GitHub.s list: '
lands
check "on the commit GitHub ran: no, the picture named" "1 1" "$rc $(grep -c "$NOT_GH.*one-linux.png" <<<"$out")"
LIST=$WZ/walk/pictures.sha256
cp "$(field "$B" saved)/walk-bases/bases.sha256" "$LIST"
git -C "$WZ" commit -q -am "walk: the pictures' list"
lands
check "with GitHub's list on top, one commit, no second run: yes" "0 1" "$rc $(grep -c '^== lands: yes:' <<<"$out")"
GOOD=$(git -C "$WZ" rev-parse HEAD)
echo "$WZ" >"$T/lands-race"
lands
check "a commit made while the list is read: the line names the commit that was read, not the new one" "0 1 moved" \
  "$rc $(grep -c "^== lands: yes: main may move to $GOOD " <<<"$out") $([ "$(git -C "$WZ" rev-parse HEAD)" != "$GOOD" ] && echo moved || echo same)"
git -C "$WZ" reset -q --hard "$GOOD"
chmod +x "$LIST"
git -C "$WZ" commit -q -am "executable"
lands
check "a list committed as 100755: no" "1 1" "$rc $(grep -c '^== lands: no: .*not a plain file' <<<"$out")"
git -C "$WZ" reset -q --hard "$GOOD"
cp "$LIST" "$T/outside.sha256"
ln -sf "$T/outside.sha256" "$LIST"
git -C "$WZ" commit -q -am "a link"
lands
check "a list that is a link to a file outside: no" "1 1" "$rc $(grep -c '^== lands: no: .*not a plain file' <<<"$out")"
git -C "$WZ" reset -q --hard "$GOOD"
sed "s/^[0-9a-f]\{64\}/$(printf '%064d' 0)/" "$LIST" >"$T/list" && cp "$T/list" "$LIST"
git -C "$WZ" commit -q -am "a sum changed by hand"
lands
check "a sum changed by hand: no" "1 1" "$rc $(grep -c "$NOT_GH" <<<"$out")"
cp "$(field "$B" saved)/walk-bases/bases.sha256" "$LIST"
git -C "$WZ" update-index --assume-unchanged walk/pictures.sha256
lands
check "  and hidden by assume-unchanged: the committed one is read, no" "1 1" "$rc $(grep -c "$NOT_GH" <<<"$out")"
git -C "$WZ" update-index --no-assume-unchanged walk/pictures.sha256
git -C "$WZ" reset -q --hard "$GOOD"
: >"$LIST"
git -C "$WZ" commit -q -am "a line missing"
lands
check "a line missing: no" "1 1" "$rc $(grep -c "$NOT_GH.*1 of GitHub.s not in it" <<<"$out")"
git -C "$WZ" reset -q --hard "$GOOD"
printf '%064d  walk/specs/a.spec.ts-snapshots/two-linux.png\n' 0 >>"$LIST"
git -C "$WZ" commit -q -am "a line over"
lands
check "a line more: no" "1 1" "$rc $(grep -c "$NOT_GH""1 of its lines" <<<"$out")"
git -C "$WZ" reset -q --hard "$GOOD"
mkdir -p "$WZ/walk/specs/a.spec.ts-snapshots"
echo moved >"$WZ/$PIC"
git -C "$WZ" add -f "$PIC"
git -C "$WZ" commit -q -m "a picture in git"
lands
check "a picture committed beside the right list: no" "1 1" "$rc $(grep -c '^== lands: no: git holds pictures' <<<"$out")"
git -C "$WZ" reset -q --hard "$GOOD"
echo "// one line" >>"$WZ/walk/run.sh"
lands
check "with a tree not clean: no" "1 1" "$rc $(grep -c 'is not clean' <<<"$out")"
git -C "$WZ" commit -q -am "one code line"
lands
check "with one code line more: no" "1 1" "$rc $(grep -c '^== lands: no: the code is not what GitHub ran' <<<"$out")"
rc=0
out=$(bash "$CQ" --lands cmd-ffffff --worktree "$WZ" 2>&1) || rc=$?
check "of an id with no verdict: no, exit 1" "1 1" "$rc $(grep -c '^== lands: no: there is no verdict' <<<"$out")"
back
gh_mode green
}

# ctrlc_cases: a Ctrl-C with a candidate in hand, the runner's two children well and then stopped (SIGSTOP: they take no TERM);
# CQ_TEST_ONLY=ctrlc runs it alone
ctrlc_start() { # [VAR=value ...]: a runner with a candidate that waits for its runs; n, CPID, LPID (the lane), BPID (the beat's helper)
  gh_mode slow
  start_runner QUEUE_CAND_TICK=1 QUEUE_CAND_TRIES=2 "$@"
  fresh intr
  cask "$WZ"
  n=$ID
  await 20 waiting "$n" || true
  CPID=$(cpid "$n")
  LPID=$(sed -n 's/^== the candidate lane is pid \([0-9]*\)$/\1/p' "$ROUT")
  BPID=$(sed -n "s/^== the beat's helper is pid \([0-9]*\)\$/\1/p" "$ROUT")
}
ctrlc_end() { # <name>: as a terminal's Ctrl-C, to the runner's whole group; what every such end leaves
  kill -INT -- "-$RPID"
  reap "$RPID" 45 "the runner's end"
  check "$1: the runner exits 130, the verdict is stopped and not red, candidate.sh gone, locks free" "130 stopped gone free" \
    "$RRC $(field "$n" verdict) $(sleep 0.5; [ -n "$CPID" ] && ! kill -0 "$CPID" 2>/dev/null && echo gone || echo "there:$CPID") $(locks_free)"
}
killed_line() { grep -c "^== ending: $1 (pid $2) was still there after $3 s: killed\$" "$ROUT"; } # <what> <pid> <seconds>
ctrlc_cases() {
  local n CPID LPID BPID
  echo "== candidate: Ctrl-C ends the runner, its children well, its lane stopped, its beat's helper stopped"
  ctrlc_start
  ctrlc_end "Ctrl-C"
  check "  each end is said, none needed a kill" "1 1 0" \
    "$(grep -c "^== ending: the candidate lane (pid $LPID), at most 35 s\$" "$ROUT") $(grep -c "^== ending: the beat's helper (pid $BPID), at most 5 s\$" "$ROUT") $(grep -c ': killed$' "$ROUT")"

  ctrlc_start QUEUE_END_S=2
  HBPIDS="$HBPIDS $LPID"
  kill -STOP "${LPID:-0}"
  ctrlc_end "Ctrl-C, the lane stopped"
  check "  the lane was killed and said so; the request reads stopped, lands no, and is out of running/" "1 no 1 gone" \
    "$(killed_line "the candidate lane" "$LPID" 2) $(field "$n" lands) $(field "$n" why | grep -c '^the runner ended') $([ -f "$Q/running/$n.req" ] && echo there || echo gone)"

  ctrlc_start QUEUE_END_S=2
  HBPIDS="$HBPIDS $BPID"
  kill -STOP "${BPID:-0}"
  ctrlc_end "Ctrl-C, the beat's helper stopped"
  check "  the helper was killed and said so" 1 "$(killed_line "the beat's helper" "$BPID" 2)"

  ctrlc_start QUEUE_END_S=2
  HBPIDS="$HBPIDS $LPID"
  kill -STOP "${LPID:-0}"
  printf 'id: %s\nverdict: green\n' "$n" >"$(vf "$n")"
  kill -INT -- "-$RPID"
  reap "$RPID" 45 "the runner's end"
  check "Ctrl-C, the lane stopped, the request's verdict there already: it is left as it is, the request moved beside it" "130 green 2 gone there gone" \
    "$RRC $(field "$n" verdict) $(wc -l <"$(vf "$n")" | tr -d ' ') $([ -f "$Q/running/$n.req" ] && echo there || echo gone) $([ -f "$Q/done/$n.req" ] && echo there || echo gone) $(sleep 0.5; [ -n "$CPID" ] && ! kill -0 "$CPID" 2>/dev/null && echo gone || echo "there:$CPID")"
  gh_mode green
}

# screens_cases: the screens-review item on the same stand-ins; CQ_TEST_ONLY=screens runs it alone
screens_cases() {
local c n out rc s1 A CALLS
lane_setup
echo "== the whole list of refs the runner's scripts can push, and of what they write to GitHub, read from their text"
# code_lines: the lines of the four scripts the runner runs, comments left out
code_lines() { cat "$OPS_DIR/check-queue.sh" "$OPS_DIR/lib.sh" "$OPS_DIR/logged.sh" "$OPS_DIR/candidate.sh" | grep -v '^[[:space:]]*#'; }
check "one push command, its refspec the commit and the item's ref" '1 "$CAND_ADDRESS" "$SHA:$REF"' \
  "$(code_lines | grep -cE '(^|[;&|( ])(git|git_safe|iso|g)( +-[^ ]+| +"[^"]*"| +[A-Za-z0-9_.]+=[^ ]+)* +push( |$)') $(code_lines | grep -E ' push --' | grep -o '"\$CAND_ADDRESS" "[^"]*"')"
check "  the ref is set to these two literals and nothing else" "refs/heads/candidate refs/heads/screens/review" \
  "$(code_lines | grep -oE "(^|[^A-Za-z_])REF=[^ ;]+" | sed 's/^.*REF=//' | grep -v "^''$" | sort -u | tr '\n' ' ' | sed 's/ $//')"
check "  gh: reads, and one workflow run, ci on candidate" "api auth_status run_download run_list run_view workflow_run|1|0" \
  "$(code_lines | grep -oE '(^ *|\$\(|bounded [0-9]+ |[;|&] *|if |! )gh (api|[a-z]+ [a-z]+) ' | sed 's/^.*gh //;s/ $//;s/ /_/' | sort -u | tr '\n' ' ' | sed 's/ $//')|$(code_lines | grep -cF 'gh workflow run ci.yml --ref candidate -R "$SLUG"')|$(code_lines | grep -E 'gh api' | grep -cE -- ' (-X|-f|-F|--method|--field|--raw-field|--input)([ =]|$)')"

echo "== screens-review: a request names no branch and no address; the commit is the worktree's tip alone"
refused "screens-review with a branch" "unknown parameter: --branch" --id cmd-a00002 --check screens-review --branch screens/live --worktree "$WZ" --commit "$BASE"
refused "screens-review with an address" "unknown parameter: --address" --id cmd-a00002 --check screens-review --address git@github.com:x/y.git --worktree "$WZ" --commit "$BASE"
refused "a ref as its commit" "is not 7 to 40 lowercase hex" --id cmd-a00002 --check screens-review --worktree "$WZ" --commit refs/heads/main
refused "a key of another item" "a key the screens-review check does not use (walk)" --id cmd-a00002 --check screens-review --walk x --worktree "$WZ" --commit "$BASE"
rm -f "$T/push.calls" "$T/gh.calls" "$T/remote-screens" "$T/screens-runs"
gh_mode notsetup
mkdir -p "$Q/requests"
printf 'format=1\nid=cmd-c20001\ncheck=screens-review\nbranch=screens/live\nworktree=%s\ncommit=%s\nby=t\nasked=2026-11-30 12:00:00\n' "$WZ" "$BASE" >"$Q/requests/20261130-150000-cmd-c20001.req"
cstart
await_verdict cmd-c20001 20 || true
check "a hand-written request with a branch: refused, no push" "refused 1 0" "$(field cmd-c20001 verdict) $(field cmd-c20001 why | grep -c "unknown key 'branch'") $(pushes)"
sask() { # <worktree> [<commit>]: a screens-review request, waited for; ID
  askx_at screens-review "$@"
  await_verdict "$ID" 40 || true
}
askx_at() { # <item> <worktree> [<commit>]
  local o
  N_ID=$((N_ID + 1))
  ID=$(printf 'cmd-%06x' $((0xaa0000 + N_ID)))
  o=$(bash "$CQ" --request --id "$ID" --check "$1" --worktree "$2" --commit "${3:-$(git -C "$2" rev-parse HEAD)}" --by test 2>&1) ||
    { echo "  FAIL askx_at: the writer refused: $o"; fail=1; }
}
slog() { ls "$R"/logs/*-"$1-screens-review"-logged.log 2>/dev/null | head -n 1; }
swaiting() { grep -q '^== waiting for the runs' "$(slog "$1")" 2>/dev/null; }
fresh one
c=$(git -C "$WZ" commit-tree "$(git -C "$WZ" rev-parse 'HEAD^{tree}')" -p "$(git -C "$WZ" rev-parse HEAD)" -m "empty, off the tip")
sask "$WZ" "$c"
check "an empty commit on the tip: refused, no push" "refused 1 0" "$(field "$ID" verdict) $(field "$ID" why | grep -c 'is not the tip of') $(pushes)"
echo x >"$WZ/stray.txt"
sask "$WZ"
check "a dirty tree: refused, no push" "refused 1 0" "$(field "$ID" verdict) $(field "$ID" why | grep -c 'is not clean') $(pushes)"
rm -f "$WZ/stray.txt"
plant "key = AKIA$(printf 'Q%.0s' $(seq 1 16))"
sask "$WZ"
check "a planted key: refused, no push" "refused 1 0" "$(field "$ID" verdict) $(field "$ID" why | grep -c 'a key shape in the lines added since main') $(pushes)"
back

echo "== screens-review: the push to screens/review, the run waited for, its log saved; not set up is green and says why"
fresh notsetup
s1=$(git -C "$WZ" rev-parse HEAD)
rm -f "$T/gh.calls"
sask "$WZ"
A=$ID
check "green, exit 0" "green 0" "$(field "$A" verdict) $(field "$A" exit)"
check "  the check is named, the run's address, published: no with the workflow's reason" "screens-review|https://github.com/o/r/actions/runs/301|1" \
  "$(field "$A" check)|$(field "$A" run)|$(field "$A" published | grep -c '^no: not set up: the channel review has no Netlify site or no server in ops/screens-channels; nothing will be published$')"
check "  one push, to screens/review alone" "1 1 $s1:refs/heads/screens/review" "$(pushes) $(grep -c '^arg git@github.com:o/r.git$' "$T/push.calls") $(sed -n 's/^arg //p' "$T/push.calls" | tail -n 1)"
check "  no ci: no workflow run started, no lands line" "0 0" "$(grep -c '^gh workflow run' "$T/gh.calls") $(grep -c '^lands:' "$(vf "$A")")"
check "  saved: the run's log and its jobs" "1 1" \
  "$(grep -c 'a line of run 301' "$(field "$A" saved)/screens-run.log") $([ -s "$(field "$A" saved)/screens-jobs.json" ] && echo 1 || echo 0)"
rc=0
out=$(bash "$CQ" --lands "$A" --worktree "$WZ" 2>&1) || rc=$?
check "  --lands of it: no, it is not a candidate" "1 1" "$rc $(grep -c "^== lands: no: $A is not a candidate\$" <<<"$out")"

echo "== screens-review: asked again for the commit the branch is at: nothing pushed, its run read"
gh_mode green
n=$(pushes)
sask "$WZ"
check "no further push, the same run, published: yes" "green $n https://github.com/o/r/actions/runs/301 yes 1" \
  "$(field "$ID" verdict) $(pushes) $(field "$ID" run) $(field "$ID" published) $(grep -c 'is .* already: nothing is pushed, its run is read' "$(slog "$ID")")"
: >"$T/tip-unread"
n=$(pushes)
sask "$WZ"
rm -f "$T/tip-unread"
check "its tip unread: a push that moves nothing, the same run read, published: yes" "green $((n + 1)) https://github.com/o/r/actions/runs/301 yes 1" \
  "$(field "$ID" verdict) $(pushes) $(field "$ID" run) $(field "$ID" published) $(grep -c '^== the push moved nothing' "$(slog "$ID")")"
gh_mode late
fresh two
sask "$WZ"
git -C "$WZ" reset -q --hard "$s1"
sask "$WZ"
check "the branch moved back to an older commit whose run the list shows first: the new run is read, not the old one" \
  "green https://github.com/o/r/actions/runs/303 1" "$(field "$ID" verdict) $(field "$ID" run) $(grep -c 'is not listed for this commit yet' "$(slog "$ID")")"
back

echo "== screens-review: red is red, replaced is not red"
screens_case() { # <mode> <verdict> <name> <published's text> <why's text>
  gh_mode "$1"
  fresh "s-$1"
  sask "$WZ"
  check "$3" "$2 1 1" "$(field "$ID" verdict) $(field "$ID" published | grep -c -- "$4") $(field "$ID" why | grep -c -- "$5")"
}
screens_case buildred red "the build red: published no" '^no: screens: run [0-9]*, failure' 'jobs not green: build, publish'
check "  its failed steps' log is saved" 1 "$([ -s "$(field "$ID" saved)/screens-failed-steps.log" ] && echo 1 || echo 0)"
screens_case pubred red "the publish red: published no" '^no: screens: run [0-9]*, failure' 'jobs not green: publish'
screens_case scancel red "cancelled with the branch still at the commit: red" '^no: ' 'screens: run [0-9]*, cancelled'
screens_case nostep red "GitHub ran no step" '^no: ' 'GitHub ran no step'
screens_case otherhead red "a run of another commit" '^no: ' 'is not of this commit'
screens_case nolog red "skipped and the reason unread: red" '^no: ' 'could not be read from its log'
screens_case otherjob red "the reason printed by another job than build is not read" '^no: ' 'could not be read from its log'
screens_case replaced replaced "a run cancelled by a newer push: replaced" '^no: replaced by a newer push$' '^a newer push moved screens/review to 0123456789012345678901234567890123456789'

echo "== screens-review: what the run said of itself: which check, which server code, what the page and the server answered"
# said_case <mode> <name> <verdict|published> <browser> <server> <asked>
said_case() {
  gh_mode "$1"
  fresh "$1"
  sask "$WZ"
  check "$2" "$3|$4|$5|$6" \
    "$(field "$ID" verdict) $(field "$ID" published)|$(field "$ID" browser)|$(field "$ID" server)|$(field "$ID" asked)"
}
quick='quick, against the server of deploy/fjord'
same='fjord runs 1cabb1147, the same server code'
said_case saidquick "quick, the same server code, allowed; another job's lines and words inside a line not read" \
  "green yes" "$quick" "$same" "the page is this build, and fjord allows it"
check "  and nothing is refused" 0 "$(grep -c '^why:' "$(vf "$ID")")"
said_case saidlook "look: no server and nothing asked in the log" "green yes" "look (no environment for this channel)" "not read" "not read"
said_case saidsilent "a server that did not answer is said, and the verdict green" "green yes" "$quick" "$same" \
  "the page is this build; fjord did not answer (503), so whether it allows the page is not known"
gh_mode saidother
fresh saidother
sask "$WZ"
check "other server code: said, its control character replaced and the line cut at 200" "green 192 1 1" \
  "$(field "$ID" verdict) $(v=$(field "$ID" server); echo "${#v}") $(field "$ID" server | grep -c '^fjord runs 1cabb1147, other server code ? x') $(field "$ID" browser | grep -c '^not read$')"
said_case saidrefbuild "refused by the build job: red, published no" "red no: screens: run $(($(wc -l <"$T/screens-runs") + 301)), failure, 12 min; jobs not green: build, publish, asked" \
  "$quick" "not read" "not read"
check "  the refusal is first in why, before the red jobs" "1" \
  "$(field "$ID" why | grep -c "^refused: the screens hold newer forms of order than fjord's server (1cabb1147): deploy the server first; screens: run [0-9]*, failure, 12 min; jobs not green: build, publish, asked\$")"
said_case saidrefasked "refused after the publish: red, and the page is still out" "red yes" "$quick" "$same" "not read"
check "  and why says what is wrong with it" "1" \
  "$(field "$ID" why | grep -c '^refused: fjord does not allow https://review--x.netlify.app: ops/origins.sh fjord --add https://review--x.netlify.app; screens: run [0-9]*, failure, 12 min; jobs not green: asked$')"
said_case saidrefgreen "a refused line is a red also where the run ended green" "red yes" "$quick" "$same" "not read"
check "  its why is that line alone" "refused: said in a run that ended green" "$(field "$ID" why)"
said_case oldflow "an older commit's workflow, with none of the lines: not read, its colour kept" "green yes" "not read" "not read" "not read"
gh_mode green
: >"$T/push-fail"
fresh pushfail
sask "$WZ"
check "a push that fails: red, naming the branch" "red 1" "$(field "$ID" verdict) $(field "$ID" why | grep -c 'the push to screens/review failed')"
rm -f "$T/push-fail"
stop_runner

echo "== screens-review takes its turn in the lane behind a candidate; a local gate runs beside; cancel and --stop as candidate's"
cstart
gh_mode slow
gate_mode green
fresh lane
cask "$WZ"
n=$ID
await 20 waiting "$n" || true
askx_at screens-review "$WZ"
A=$ID
ask "$WX" ui
await_verdict "$ID" 20 || true
check "the gate ran to green; the candidate still running, the screens request still queued" "green 1 1" \
  "$(field "$ID" verdict) $([ -f "$Q/running/$n.req" ] && echo 1 || echo 0) $(ls "$Q"/requests/*-"$A".req 2>/dev/null | wc -l | tr -d ' ')"
bash "$CQ" --cancel "$n" >/dev/null
await_verdict "$n" 30 || true
await 20 swaiting "$A" || true
bash "$CQ" --cancel "$A" >/dev/null
await_verdict "$A" 30 || true
check "then it is taken, and its cancel stops it" "stopped stopped 1" \
  "$(field "$n" verdict) $(field "$A" verdict) $(field "$A" published | grep -c '^not read$')"
stop_runner
check "both locks free" free "$(locks_free)"
gh_mode green
back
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
if [ "${CQ_TEST_ONLY:-}" = candidate ]; then
  candidate_cases
  finish_up
  exit 0
fi
if [ "${CQ_TEST_ONLY:-}" = ctrlc ]; then
  lane_setup
  ctrlc_cases
  finish_up
  exit 0
fi
if [ "${CQ_TEST_ONLY:-}" = screens ]; then
  screens_cases
  finish_up
  exit 0
fi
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
check "the copy is made from the tip: its six files, a record, read-only" "6 1 0" \
  "$(ls "$COPY"/ops | wc -l | tr -d ' ') $([ -f "$COPY/SUMS" ] && echo 1 || echo 0) $(find "$COPY/ops" -type f -perm -u+w | wc -l | tr -d ' ')"
check "  the copy equals the committed files" 0 "$(for f in check-queue.sh lib.sh logged.sh candidate.sh c-storage.service audit-backbone.service; do git -C "$R/pre-merge" show "HEAD:ops/$f" | cmp -s - "$COPY/ops/$f" || echo diff; done | wc -l | tr -d ' ')"
check "  the record holds six checksums" 1 "$(grep -c '^\([0-9a-f]\{64\} \)\{5\}[0-9a-f]\{64\}  ' "$COPY/SUMS")"
check "  the start lines: runner and copy, node, pnpm, go, queue, life" "1 1 1 1 1 1" \
  "$(grep -c "^== runner $SHORT, run from the copy $COPY;" "$ROUT") $(grep -c '^== node: ' "$ROUT") $(grep -c '^== pnpm: ' "$ROUT") $(grep -c '^== go: ' "$ROUT") $(grep -c "^== queue: $Q;" "$ROUT") $(grep -c '^== life: ends at [0-2][0-9]:[0-5][0-9] at the latest, after 16 hours with no request' "$ROUT")"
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
candidate_cases
screens_cases
finish_up
