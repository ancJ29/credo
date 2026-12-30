#!/usr/bin/env bash
# ops/check-queue.sh (no mode: serve) | --request --id <cmd-id> --check <item> [--pkg <pkg>|--service <svc>|--walk <walk> --pass <fake|stack> --title <title>] --worktree <path> --commit <sha> [--by <who>] | --wait <id> [--bound <minutes>] | --lands <id> --worktree <path> | --status | --cancel <id> | --stop
# The check queue: the human starts the runner once in a terminal of their own; a session then queues a check from the menu
# below on a named commit and reads its verdict from one Monitor, so no command is handed for it.
# THE MENU (one table, below it in `item_plan`; each item's command is an array built from checked values, run in the named
# worktree at its tip, under the gate lock, the shared test lock and the load; its limit is twice its expected minutes, at least 15):
#   gate --pkg <bff|scripts|shared|site|ui|visual|walk>   bash ops/gate.sh <pkg>                      expect 1 to 8 by package
#   whole                                                 bash ops/gate.sh                             expect 12
#   pins                                                  RESOLVED_WRITE=1 (this item alone) pnpm --filter @credo/visual exec vitest run src/resolved.test.ts
#                                                         expect 3; the tree may change only in visual/src/resolved.pinned.txt (any other change: void);
#                                                         the verdict's `pins:` line counts the lines added and removed, the session reads the diff and commits it
#   ops-test                                              bash ops/test.sh                             expect 13; exit 0 without the line
#                                                         `ops/test.sh: all checks passed` is red, "ended early"
#   go --service <c-storage|audit-backbone>               make check in services/<service>             expect 4
#   walk-only --walk <word> --pass <fake|stack> --title <t>  bash walk/run.sh <walk> [--fake-look] --only <title>   expect 2 on the fake, 5 on the stack;
#                                                         green needs exit 0 and the walk's `== only: n of m tests green` line; the walk's own refusal
#                                                         (exit 2, a `== refused:` line) reads `refused` with that line; the walk is one plain word
#                                                         ([a-z0-9-], at most 40), the title one argument of at most 200 bytes, no control character,
#                                                         none first dash: quotes, $(…), backticks, ; and spaces are text
#   candidate                                             bash <copy>/ops/candidate.sh       expect 35; no key. One of the two items that reach GitHub: it pushes the
#                                                         commit to the branch `candidate`, starts `ci` there (the push starts `walk`), waits for both and saves
#                                                         them (ops/candidate.sh's header holds the push's limits). The commit is the worktree's tip, or one empty
#                                                         commit on that tip, holding main. The verdict adds `walk:`, `ci:`, `moved:`, `saved:`, `code-tree:` and
#                                                         `lands:`. A run's second try is said (`, try 2`); `moved:` names the screens whose pictures differ from the
#                                                         kept ones after a green whole walk (also <saved>/moved.txt), `none`, or `not read`; it changes no colour.
#   screens-review                                        bash <copy>/ops/candidate.sh       expect 15; no key. The other item that reaches GitHub: it pushes the
#                                                         worktree's tip (holding main) to the branch `screens/review`, waits for the workflow `screens` there, saves
#                                                         its log; it starts no `ci` itself. The verdict is green, red or `replaced` (cancelled by a newer push) and
#                                                         adds `run:` (the run's address), `published:` (yes, or no with why, as "not set up"), `browser:`
#                                                         (which check ran, `quick, …` or `look (…)`), `server:` (the server code it met), `asked:` (what the
#                                                         published page and the server answered; each `not read` where the run's log says none) and `saved:`.
#                                                         A `refused:` line of the workflow is a red, first in `why:`.
# A key an item does not use, or one it needs and lacks, is a refusal.
# THE LANE: `candidate` and `screens-review` requests run in a second loop of the runner's (a subshell), one at a time, beside the check in hand. It
# takes no gate lock, no test lock and no load wait, keeps the Mac awake, and --stop waits for the one in hand. If the wait ends,
# the Mac sleeps or the runner dies, GitHub goes on: asking again for the same commit pushes nothing and reads the runs there.
# AT ITS START the runner reads once, prints and holds: the address it may push to (origin's, which must read
# git@github.com:<owner>/<repository>.git), the ssh command, and the .github of the commit it runs; any url.*.insteadOf or
# pushInsteadOf setting, a pushurl, a second address or an ssh command set in the repository's own config refuses `candidate`
# and `screens-review` for that runner (the other items go on). Neither is read again.
#   serve    (no mode) the runner, started from <credo root>/pre-merge on branch pre-merge with ops/ clean. It copies
#            ops/check-queue.sh, ops/lib.sh, ops/logged.sh and ops/candidate.sh out of git at that tip into <queue>/runner-<commit>/ and runs
#            from the copy (exec; no lock is held yet); the copy's checksums are held in the runner's memory and checked
#            before each check, the file beside the copy is only a record and is never read back. It takes one request at a
#            time, oldest first: re-checks every value, the copy, the tip and a clean tree, takes the gate lock
#            (<credo root>/.gate-lock) and then the machine's shared test lock (/tmp/claude-<uid>/test-run.lock) with the
#            one-minute load under 8, runs `caffeinate -i <the item's command>` through ops/logged.sh, and writes
#            <queue>/done/<id>.verdict. Each check ends at twice its expected minutes (at least 15), at cancel/<id> or at
#            Ctrl-C. The runner ends by itself after 16 hours (idle or not: it holds no lock while idle), at <queue>/stop or
#            at Ctrl-C, every lock released. A request's format stays 1: a runner of piece 1 refuses an item it does not know as "not on the menu".
#   --request  checks every value as the runner will, writes requests/<stamp>-<id>.req, prints one line. Exit 0 queued, 2 refused.
#              The values are --id --check --worktree --commit [--by] and the keys the item uses (--pkg, --service, or --walk --pass --title).
#   --lands    reads files only (git's too), seconds: may `main` move to the worktree's commit? Exit 0 when the verdict <id> is a
#              green, whole `candidate`, the tree is clean, holds main and has the verdict's code tree (every file but the
#              walks' list of base pictures), git holds no picture, and the committed walk/pictures.sha256 is byte for byte
#              GitHub's list (bases.sha256). Else exit 1 and why.
# THE END (Ctrl-C, a signal): the runner ends its lane and then its beat's helper, each by end_child: one line
# (`== ending: <what> (pid …), at most … s`), TERM, a wait by the clock (the lane 35 s, since it may take 30 to stop its own run;
# the helper 5), then KILL and one line saying so. A lane that had to be killed ended nothing: the runner then ends the lane's
# logged run (TERM, KILL after 10 s) and writes the verdict of the lane's request still in running/ (`stopped`, as the lane
# would), never one for a request that has its verdict.
#   --wait     reads files only: prints how long it may wait and until what clock time, then the verdict whole (exit 0), or
#              exit 3 when the runner has not beaten for 90 seconds, exit 4 at its bound (60 minutes), exit 2 for an unknown id.
#   --status   the runner's beat and commit, the check in hand, the queue, the last five verdicts.
#   --cancel   writes cancel/<id>: a queued request is dropped, a running check is stopped.   --stop  writes stop: the runner
#              ends after the check in hand.
# THE DEMO'S WATCHER: while a `gate` or a `whole` check runs, the local demo's UI watcher (`pnpm local up --watch`) is paused,
# so the gate does not share the Mac with its rebuilds (the load that timed `scripts`' stack tests out at 120 s). Once the
# runner holds both locks, it reads <credo root>/.local-env/handle.json for the keeper's pid only (the file holds keys: it
# is never printed, nothing else of it is read) and goes on only if that pid is alive and its command line is
# `local-main.ts keep <credo root>`; the watcher is then each process whose command line is `node ... local-main.ts up --watch`
# (first word node, last three words exactly that) and whose own folder, or the path of local-main.ts when absolute, is under
# <credo root>/. Each gets SIGSTOP and one logged line naming its pid. SIGCONT goes to the same pids, only while their command
# line is still the recorded one, on every way out of the check (its end, a refusal after the pause, a cancel, the limit,
# Ctrl-C, the stop file) with one logged line each. No handle, no live keeper or no watcher is one logged line and
# nothing else. The demo's servers are never touched and keep serving the last build; no other process is signalled. A
# runner killed hard (SIGKILL) cannot resume it: its log names the pid, and `kill -CONT <pid>` does.
# A request is data, never a command: one key=value a line from a fixed set, read with `read -r`, never sourced and never
# eval'd; every command is an array built from checked values, and the runner checks every value again.
# WHAT IT CHANGES: <credo root>/.check-queue/ (requests, running, done, cancel, alive, runner.lock, runner-<commit>/, stop),
# the runner's log <credo root>/logs/<stamp>-check-queue-runner.log, each check's own logs, and the two locks while a check runs.
# TIME: the modes other than serve end in seconds (--wait waits at most its bound); the runner lives at most 16 hours.
# Hidden, for the tests only: QUEUE_DIR, QUEUE_SHARED_LOCK, QUEUE_TICK (30), QUEUE_POLL (2), QUEUE_LIFE_S, QUEUE_IDLE_S,
# QUEUE_LIMIT_S, QUEUE_WAIT_S, QUEUE_STALE_S, QUEUE_CAND_TICK, QUEUE_CAND_TRIES, QUEUE_CAND_LIMIT_S, QUEUE_END_S (in place of
# the lane's 35 and the helper's 5). The runner reads them once and unsets them, with the gate's and the logged
# runner's switches, so a check never sees one.
# Written for bash 3.2 and Ubuntu's; the whole file is parsed before main runs (its last line), so an edit under a running
# runner cannot change it.
set -uo pipefail
LC_ALL=C
export LC_ALL GIT_OPTIONAL_LOCKS=0

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

USAGE='usage: ops/check-queue.sh | --request --id <cmd-id> --check <gate|whole|pins|ops-test|go|walk-only|candidate|screens-review> [--pkg <pkg>|--service <svc>|--walk <walk> --pass <fake|stack> --title <title>] --worktree <path> --commit <sha> [--by <who>] | --wait <id> [--bound <minutes>] | --lands <id> --worktree <path> | --status | --cancel <id> | --stop'
ROOT=$(dirname "$(git -C "$REPO_DIR" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)")
Q=${QUEUE_DIR:-$ROOT/.check-queue}
TICK=${QUEUE_TICK:-30}
POLL=${QUEUE_POLL:-2}
STALE_S=${QUEUE_STALE_S:-90}
LOGGED=$OPS_DIR/logged.sh
SEEN_PATTERN='^RED |^ *(FAIL|×) |^--- FAIL:|^FAIL[[:space:]]|^coverage: these lines|^ +[^ ]+\.go:([0-9]+(-[0-9]+)?| no test loads it)$|^== (only|look|refused): |ERROR: Coverage|^ *[^|]+\|( *[0-9.]+ *\|){4} *[0-9]|^\[warn\] |^✖ [0-9]+ problems?|^/[^ ]+\.(ts|tsx|js|jsx|mjs|cjs)$|^Unused |^Unlisted '
# the keys a request may hold, and the values the state below keeps
R_ID='' R_CHECK='' R_PKG='' R_SERVICE='' R_WALK='' R_PASS='' R_TITLE='' R_SEEN=' ' R_WORKTREE='' R_COMMIT='' R_BY='' R_ASKED='' BAD=''
# the runner's own state, read by its cleanup
SHARED_LOCK='' SHARED_HELD=no SHARED_ID='' RUNNER_HELD=no RUNNER_ID='' LOGGED_PID='' NAP_PID='' BEAT_PID=''
CUR_ID='' C_TAKEN=0 C_STARTED=0 C_ENDED=0 C_EXIT='' C_BRANCH='' SUMS_HELD='' COPY_DIR='' STOP_WHY='' END_RC=0
LIMIT_S='' WAIT_S='' END_S='' COMMIT_RUN=''
# the item in hand, from item_plan
P_EXPECT='' P_NAME='' P_DIR='' P_NEEDS='' P_ALLOW='' C_NAME='' PINS_LINE='' LOG_HIT=''
P_CMD=()
PIN_FILE=visual/src/resolved.pinned.txt
# the candidate item: what the runner read at its start and holds (never read again), and the lane's own
CAND_ADDRESS='' CAND_SSH='' CAND_GH_TREE='' CAND_BAD='' CAND_TICK_S='' CAND_TRIES_N='' CAND_LIMIT_SECS=''
LANE_PID='' LANE_WORK='' V_EXTRA=''

refuse() {
  echo "== refused: $*"
  exit 2
}
usage_refuse() {
  echo "== refused: $*"
  echo "$USAGE" >&2
  exit 2
}

# ---------------------------------------------------------------- small helpers
git_safe() { git -c core.hooksPath=/dev/null -c core.fsmonitor=false "$@"; }
show() { printf '%s' "$1" | tr -c '[:print:]' '?' | cut -c1-80; }
has_ctl() {
  case $1 in *[[:cntrl:]]*) return 0 ;; esac
  return 1
}
hms() { date -d "@$1" +%H:%M:%S 2>/dev/null || date -r "$1" +%H:%M:%S; }
dur_s() { printf '%dm%02ds' $(($1 / 60)) $(($1 % 60)); }
phys() { (cd "$1" 2>/dev/null && pwd -P); }
sha_of() { if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d' ' -f1; else sha256sum "$1" | cut -d' ' -f1; fi; }
# the beat's age in seconds, or "none" when there is no alive file
beat_age() {
  local m
  m=$(file_mtime "$Q/alive" 2>/dev/null) || m=''
  if [ -z "$m" ]; then echo none; else echo $(($(date +%s) - m)); fi
}
beat_words() {
  local a
  a=$(beat_age)
  if [ "$a" = none ]; then
    echo "the runner is not beating (no beat file)"
  elif [ "$a" -gt "$STALE_S" ]; then
    echo "the runner is not beating (last beat $(dur_s "$a") ago)"
  else
    echo "the runner's last beat was ${a}s ago"
  fi
}
nap() {
  sleep "$1" >/dev/null 2>&1 3>&- &
  NAP_PID=$!
  wait "$NAP_PID" 2>/dev/null
  NAP_PID=''
}
# queue_files: the request files, oldest first, one a line
queue_files() {
  local f
  for f in "$Q"/requests/[0-9]*-[0-9]*-cmd-??????.req; do
    [ -f "$f" ] && echo "$f"
  done
}
id_of_file() { local b; b=$(basename "$1" .req); echo "${b#*-*-}"; }
# lane_item <item>: whether it reaches GitHub, so is the lane's to run
lane_item() { [ "$1" = candidate ] || [ "$1" = screens-review ]; }
# kind_of <request file>: candidate (the lane's) or local (every other, a broken one too)
kind_of() { if lane_item "$(sed -n 's/^check=//p' "$1" 2>/dev/null | head -n 1)"; then echo candidate; else echo local; fi; }
# queue_next <kind>: the oldest request of that kind, or nothing
queue_next() {
  local f
  for f in $(queue_files); do
    [ "$(kind_of "$f")" = "$1" ] || continue
    echo "$f"
    return 0
  done
}
queue_count() { queue_files | wc -l | tr -d ' '; }

# ---------------------------------------------------------------- the request's rules (the writer's and the runner's)
valid_id() {
  case $1 in cmd-[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]) return 0 ;; esac
  return 1
}
worktree_branch() {
  git_safe -C "$ROOT" worktree list --porcelain 2>/dev/null |
    awk -v p="$1" '$1 == "worktree" { cur = substr($0, 10) } cur == p && $1 == "branch" { sub("^refs/heads/", "", $2); print $2 }'
}
# item_uses <item>: the keys the item takes beside the common ones; fails for an item that is not on the menu
item_uses() {
  case $1 in
    gate) echo ' pkg ' ;;
    whole | pins | ops-test | candidate | screens-review) echo ' ' ;;
    go) echo ' service ' ;;
    walk-only) echo ' walk pass title ' ;;
    *) return 1 ;;
  esac
}
# validate_values: the R_* values; sets BAD and returns 1 on the first fault
validate_values() {
  local uses key used given
  BAD=''
  valid_id "$R_ID" || { BAD="the id '$(show "$R_ID")' is not cmd- and six hex characters"; return 1; }
  uses=$(item_uses "$R_CHECK") || { BAD="the check '$(show "$R_CHECK")' is not on the menu (gate whole pins ops-test go walk-only candidate screens-review)"; return 1; }
  for key in pkg service walk pass title; do
    case "$uses" in *" $key "*) used=yes ;; *) used=no ;; esac
    case "$R_SEEN" in *" $key "*) given=yes ;; *) given=no ;; esac
    if [ $used = no ] && [ $given = yes ]; then BAD="a key the $R_CHECK check does not use ($key) is set"; return 1; fi
    if [ $used = yes ] && [ $given = no ]; then BAD="the $R_CHECK check needs $key"; return 1; fi
  done
  case $R_CHECK in
    gate)
      case $R_PKG in
        bff | scripts | shared | site | ui | visual | walk) ;;
        *) BAD="the package '$(show "$R_PKG")' is not one of bff scripts shared site ui visual walk"; return 1 ;;
      esac
      ;;
    go)
      case $R_SERVICE in
        c-storage | audit-backbone) ;;
        *) BAD="the service '$(show "$R_SERVICE")' is not one of c-storage audit-backbone"; return 1 ;;
      esac
      ;;
    walk-only)
      case $R_WALK in
        '' | -* | *[!a-z0-9-]*) BAD="the walk '$(show "$R_WALK")' is not a plain word of lowercase letters, digits and dashes"; return 1 ;;
      esac
      [ "${#R_WALK}" -le 40 ] || { BAD="the walk's name is longer than 40 characters"; return 1; }
      case $R_PASS in
        fake | stack) ;;
        *) BAD="the pass '$(show "$R_PASS")' is not fake or stack"; return 1 ;;
      esac
      [ -n "$R_TITLE" ] || { BAD="the title is empty"; return 1; }
      if has_ctl "$R_TITLE"; then BAD="the title holds a control character"; return 1; fi
      [ "${#R_TITLE}" -le 200 ] || { BAD="the title is ${#R_TITLE} bytes, more than 200"; return 1; }
      case $R_TITLE in -*) BAD="the title starts with a dash"; return 1 ;; esac
      ;;
  esac
  case $R_COMMIT in
    '' | *[!0-9a-f]*) BAD="the commit '$(show "$R_COMMIT")' is not 7 to 40 lowercase hex characters"; return 1 ;;
  esac
  { [ "${#R_COMMIT}" -ge 7 ] && [ "${#R_COMMIT}" -le 40 ]; } || { BAD="the commit '$R_COMMIT' is not 7 to 40 hex characters"; return 1; }
  if has_ctl "$R_BY"; then BAD="--by holds a control character"; return 1; fi
  [ "${#R_BY}" -le 60 ] || { BAD="--by is longer than 60 characters"; return 1; }
  validate_worktree
}
# validate_worktree: R_WORKTREE is a place a check runs, on its branch; sets C_BRANCH, or BAD and returns 1
validate_worktree() {
  local slug want b
  case $R_WORKTREE in
    /*) ;;
    *) BAD="the worktree '$(show "$R_WORKTREE")' is not an absolute path"; return 1 ;;
  esac
  case $R_WORKTREE in
    *[!A-Za-z0-9._/-]*) BAD="the worktree '$(show "$R_WORKTREE")' holds a character outside letters, digits and . _ / -"; return 1 ;;
  esac
  case "$R_WORKTREE/" in
    */../* | */./* | *//*) BAD="the worktree '$R_WORKTREE' has a '.', '..' or empty part"; return 1 ;;
  esac
  case $R_WORKTREE in
    "$ROOT/pre-merge") want=pre-merge ;;
    "$ROOT/exp-pre-merge" | "$ROOT"/exp-wip-*)
      BAD="the worktree '$R_WORKTREE' is an old place: a check runs on $ROOT/pre-merge or $ROOT/wip-<slug> now"; return 1 ;;
    "$ROOT"/wip-*)
      slug=${R_WORKTREE#"$ROOT"/wip-}
      case $slug in
        '' | -* | *[!a-z0-9-]*) BAD="the worktree's slug '$(show "$slug")' is not lowercase letters, digits and dashes"; return 1 ;;
      esac
      want=$slug
      case $want in
        main | pre-merge | orchestrator | experiment) BAD="the worktree '$R_WORKTREE' would be branch $want, which is never run"; return 1 ;;
      esac
      ;;
    *) BAD="the worktree '$R_WORKTREE' is not <credo root>/pre-merge or <credo root>/wip-<slug> (the credo root is $ROOT)"; return 1 ;;
  esac
  b=$(worktree_branch "$R_WORKTREE")
  [ -n "$b" ] || { BAD="git does not list '$R_WORKTREE' as a worktree"; return 1; }
  [ "$b" = "$want" ] || { BAD="'$R_WORKTREE' is on branch '$b', not $want"; return 1; }
  C_BRANCH=$b
  return 0
}
# parse_request <file>: the file's keys into R_*; sets BAD and returns 1 on a fault. The file is data: read -r, never sourced.
parse_request() {
  local f=$1 line key val seen=' ' n=0 size fmt
  R_ID='' R_CHECK='' R_PKG='' R_SERVICE='' R_WALK='' R_PASS='' R_TITLE='' R_SEEN=' ' R_WORKTREE='' R_COMMIT='' R_BY='' R_ASKED=''
  BAD=''
  size=$(wc -c <"$f" | tr -d ' ')
  [ "$size" -le 4096 ] || { BAD="the request is $size bytes, more than 4096"; return 1; }
  fmt=$(sed -n 's/^format=//p' "$f" | head -n 1)
  [ "$fmt" = 1 ] || { BAD="its format '$(show "$fmt")' is not the runner's (1): restart the runner"; return 1; }
  while IFS= read -r line || [ -n "$line" ]; do
    n=$((n + 1))
    [ "$n" -le 40 ] || { BAD="more than 40 lines"; return 1; }
    has_ctl "$line" && { BAD="line $n holds a control character"; return 1; }
    case $line in *=*) ;; *) BAD="line $n has no '='"; return 1 ;; esac
    key=${line%%=*}
    val=${line#*=}
    case $key in
      format | id | check | pkg | service | walk | pass | title | worktree | commit | by | asked) ;;
      *) BAD="unknown key '$(show "$key")'"; return 1 ;;
    esac
    case $seen in *" $key "*) BAD="the key '$key' is repeated"; return 1 ;; esac
    seen="$seen$key "
    case $key in
      id) R_ID=$val ;;
      check) R_CHECK=$val ;;
      pkg) R_PKG=$val ;;
      worktree) R_WORKTREE=$val ;;
      commit) R_COMMIT=$val ;;
      by) R_BY=$val ;;
      asked) R_ASKED=$val ;;
      service) R_SERVICE=$val ;;
      walk) R_WALK=$val ;;
      pass) R_PASS=$val ;;
      title) R_TITLE=$val ;;
    esac
  done <"$f"
  R_SEEN=$seen
  case $R_ASKED in
    [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]" "[0-9][0-9]:[0-9][0-9]:[0-9][0-9]) ;;
    *) BAD="asked '$(show "$R_ASKED")' is not a date and a time"; return 1 ;;
  esac
  return 0
}
# gate_minutes <pkg>: a package's gate, its expected minutes
gate_minutes() {
  case $1 in
    shared | walk) echo 1 ;;
    ui | bff | site) echo 3 ;;
    visual) echo 5 ;;
    *) echo 8 ;;
  esac
}
# limit_s <expected minutes>: twice them, at least 15, in seconds; the one rule for every item
limit_s() {
  local l=$(($1 * 2))
  [ "$l" -ge 15 ] || l=15
  echo $((l * 60))
}
# item_plan: the menu's one table. From the checked R_* values: P_EXPECT (minutes), P_NAME (the log's stem), P_DIR (where it runs),
# P_NEEDS (a file of the worktree it needs), P_ALLOW (the one path the tree may differ in at the end) and P_CMD, an array.
item_plan() {
  P_DIR=$R_WORKTREE P_ALLOW='' P_CMD=()
  case $R_CHECK in
    gate)
      P_EXPECT=$(gate_minutes "$R_PKG") P_NAME="$R_ID-gate-$R_PKG" P_NEEDS=ops/gate.sh
      P_CMD=(bash "$R_WORKTREE/ops/gate.sh" "$R_PKG")
      ;;
    whole)
      P_EXPECT=12 P_NAME="$R_ID-whole" P_NEEDS=ops/gate.sh
      P_CMD=(bash "$R_WORKTREE/ops/gate.sh")
      ;;
    pins)
      # RESOLVED_WRITE is this item's own variable; the runner unsets it for every other
      P_EXPECT=3 P_NAME="$R_ID-pins" P_NEEDS=visual/src/resolved.test.ts P_ALLOW=$PIN_FILE
      P_CMD=(env RESOLVED_WRITE=1 pnpm --filter @credo/visual exec vitest run src/resolved.test.ts)
      ;;
    ops-test)
      P_EXPECT=13 P_NAME="$R_ID-ops-test" P_NEEDS=ops/test.sh
      P_CMD=(bash "$R_WORKTREE/ops/test.sh")
      ;;
    go)
      P_EXPECT=4 P_NAME="$R_ID-go-$R_SERVICE" P_NEEDS=services/$R_SERVICE/Makefile P_DIR=$R_WORKTREE/services/$R_SERVICE
      P_CMD=(make check)
      ;;
    candidate)
      # the script is the runner's own frozen copy, never the worktree's
      P_EXPECT=35 P_NAME="$R_ID-candidate" P_NEEDS=ops/lib.sh
      P_CMD=(bash "$COPY_DIR/ops/candidate.sh")
      ;;
    screens-review)
      P_EXPECT=15 P_NAME="$R_ID-screens-review" P_NEEDS=ops/lib.sh
      P_CMD=(bash "$COPY_DIR/ops/candidate.sh")
      ;;
    walk-only)
      P_NAME="$R_ID-walk-$R_WALK" P_NEEDS=walk/run.sh
      P_CMD=(bash "$R_WORKTREE/walk/run.sh" "$R_WALK")
      if [ "$R_PASS" = fake ]; then P_EXPECT=2 P_CMD+=(--fake-look); else P_EXPECT=5; fi
      P_CMD+=(--only "$R_TITLE")
      ;;
  esac
}
# item_label: what the verdict and the lines call the item, from the R_* values (shown safely)
item_label() {
  case $R_CHECK in
    gate) echo "gate $(show "${R_PKG:-?}")" ;;
    go) echo "go $(show "${R_SERVICE:-?}")" ;;
    walk-only) echo "walk-only $(show "${R_WALK:-?}") $(show "${R_PASS:-?}")" ;;
    whole | pins | ops-test | candidate | screens-review) echo "$R_CHECK" ;;
    *) echo "$(show "${R_CHECK:-?}") $(show "${R_PKG:-?}")" ;;
  esac
}
# req_label <file>: the same, from a request file as it lies in the queue
req_label() {
  local c
  c=$(req_field "$1" check)
  case $c in
    gate) echo "gate $(req_field "$1" pkg)" ;;
    go) echo "go $(req_field "$1" service)" ;;
    walk-only) echo "walk-only $(req_field "$1" walk) $(req_field "$1" pass)" ;;
    *) echo "$c" ;;
  esac
}

# ---------------------------------------------------------------- the modes that only read or write a file
mode_request() {
  local want_id='' check='' wt='' commit='' by='' pkg='' svc='' walk='' pass='' title='' n_ahead stamp asked tmp f key k given=' '
  while [ $# -gt 0 ]; do
    [ $# -ge 2 ] || usage_refuse "$1 needs a value"
    case $1 in
      --id | --check | --pkg | --service | --walk | --pass | --title | --worktree | --commit | --by)
        key=${1#--}
        case "$given" in *" $key "*) usage_refuse "$1 is given twice" ;; esac
        given="$given$key "
        case $key in
          id) want_id=$2 ;;
          check) check=$2 ;;
          pkg) pkg=$2 ;;
          service) svc=$2 ;;
          walk) walk=$2 ;;
          pass) pass=$2 ;;
          title) title=$2 ;;
          worktree) wt=$2 ;;
          commit) commit=$2 ;;
          by) by=$2 ;;
        esac
        ;;
      *) usage_refuse "unknown parameter: $(show "$1")" ;;
    esac
    shift 2
  done
  for k in id check worktree commit; do
    case "$given" in *" $k "*) ;; *) usage_refuse "--id, --check, --worktree and --commit are all required" ;; esac
  done
  R_ID=$want_id R_CHECK=$check R_PKG=$pkg R_SERVICE=$svc R_WALK=$walk R_PASS=$pass R_TITLE=$title R_SEEN=$given
  R_WORKTREE=$wt R_COMMIT=$commit R_BY=$by
  validate_values || refuse "$BAD"
  if [ -n "$(ls "$Q"/requests/*-"$R_ID".req "$Q/running/$R_ID.req" "$Q/done/$R_ID.req" "$Q/done/$R_ID.verdict" 2>/dev/null)" ]; then
    refuse "the id $R_ID is already in the queue or done"
  fi
  mkdir -p "$Q/requests" || refuse "cannot make $Q/requests"
  stamp=$(date +%Y%m%d-%H%M%S)
  asked=$(date '+%Y-%m-%d %H:%M:%S')
  tmp="$Q/requests/.tmp-$R_ID.$$"
  {
    printf 'format=1\nid=%s\ncheck=%s\n' "$R_ID" "$R_CHECK"
    case "$R_SEEN" in *" pkg "*) printf 'pkg=%s\n' "$R_PKG" ;; esac
    case "$R_SEEN" in *" service "*) printf 'service=%s\n' "$R_SERVICE" ;; esac
    case "$R_SEEN" in *" walk "*) printf 'walk=%s\n' "$R_WALK" ;; esac
    case "$R_SEEN" in *" pass "*) printf 'pass=%s\n' "$R_PASS" ;; esac
    case "$R_SEEN" in *" title "*) printf 'title=%s\n' "$R_TITLE" ;; esac
    printf 'worktree=%s\ncommit=%s\nby=%s\nasked=%s\n' "$R_WORKTREE" "$R_COMMIT" "${R_BY:-unknown}" "$asked"
  } >"$tmp" || refuse "cannot write $tmp"
  mv "$tmp" "$Q/requests/$stamp-$R_ID.req" || { rm -f "$tmp"; refuse "cannot move the request into $Q/requests"; }
  n_ahead=$(($(queue_count) - 1))
  for f in "$Q"/running/*.req; do
    [ -f "$f" ] && n_ahead=$((n_ahead + 1))
  done
  echo "== queued $R_ID: $(item_label) on $(basename "$R_WORKTREE") at ${R_COMMIT}, $n_ahead ahead; $(beat_words); the verdict will be $Q/done/$R_ID.verdict"
  if [ "$(beat_age)" = none ] || [ "$(beat_age)" -gt "$STALE_S" ]; then
    echo "== the runner is not up: this stays queued until the human starts it (cd $ROOT/pre-merge && bash $ROOT/pre-merge/ops/check-queue.sh)"
  fi
  echo "== done"
  exit 0
}

mode_wait() {
  local id=$1 bound_min=60 limit start until v age where
  shift
  while [ $# -gt 0 ]; do
    case $1 in
      --bound)
        [ $# -ge 2 ] || usage_refuse "--bound needs a value"
        bound_min=$2
        shift 2
        ;;
      *) usage_refuse "unknown parameter: $(show "$1")" ;;
    esac
  done
  valid_id "$id" || refuse "the id '$(show "$id")' is not cmd- and six hex characters"
  case $bound_min in '' | *[!0-9]* | 0) usage_refuse "--bound takes whole minutes" ;; esac
  where=$(wait_where "$id")
  [ -n "$where" ] || refuse "no request $id is queued, running or done in $Q"
  limit=${QUEUE_WAIT_S:-$((bound_min * 60))}
  start=$(date +%s)
  until=$(clock $((start + limit)))
  echo "== waiting for $id's verdict: at most $(span_min "$limit"), until $until"
  while :; do
    v="$Q/done/$id.verdict"
    if [ -f "$v" ]; then
      cat "$v"
      exit 0
    fi
    age=$(beat_age)
    if [ "$age" = none ] || [ "$age" -gt "$STALE_S" ]; then
      if [ "$age" = none ]; then
        echo "== the runner has not beaten at all (no beat file: stopped, killed or never started); $id is $(wait_where "$id")"
      else
        echo "== the runner has not beaten for ${age}s (stopped, killed or the Mac asleep); $id is $(wait_where "$id")"
      fi
      exit 3
    fi
    if [ $(($(date +%s) - start)) -ge "$limit" ]; then
      echo "== waited $(span_min "$limit") for $id's verdict; it is $(wait_where "$id"); the runner is beating: arm the wait again"
      exit 4
    fi
    nap "$POLL"
  done
}
# span_min <seconds>: "N minutes" when whole, else "Ns"
span_min() { if [ $(($1 % 60)) -eq 0 ]; then echo "$(($1 / 60)) minutes"; else echo "${1}s"; fi; }
# span_words <seconds>: "N minutes" when whole, else "Ns"
span_words() {
  if [ "$1" -ge 3600 ] && [ $(($1 % 3600)) -eq 0 ]; then echo "$(($1 / 3600)) hours"
  elif [ "$1" -ge 60 ] && [ $(($1 % 60)) -eq 0 ]; then echo "$(($1 / 60)) minutes"
  else echo "${1}s"; fi
}
# wait_where <id>: queued, running or done; empty when the queue has never heard of it
wait_where() {
  if [ -f "$Q/done/$1.verdict" ]; then echo "done"
  elif [ -f "$Q/running/$1.req" ]; then echo running
  elif [ -n "$(ls "$Q"/requests/*-"$1".req 2>/dev/null)" ]; then echo queued
  elif [ -f "$Q/done/$1.req" ]; then echo "done"
  fi
}

# mode_lands <id> --worktree <path>: may main move to the worktree's commit, by the verdict <id>?
lands_no() {
  echo "== lands: no: $*"
  exit 1
}
mode_lands() {
  local id=$1 v saved sums tree_now want_tree dirty head have want tracked
  shift
  R_WORKTREE=''
  while [ $# -gt 0 ]; do
    case $1 in
      --worktree)
        [ $# -ge 2 ] || usage_refuse "--worktree needs a value"
        R_WORKTREE=$2
        shift 2
        ;;
      *) usage_refuse "unknown parameter: $(show "$1")" ;;
    esac
  done
  valid_id "$id" || usage_refuse "the id '$(show "$id")' is not cmd- and six hex characters"
  [ -n "$R_WORKTREE" ] || usage_refuse "--lands needs --worktree"
  export GIT_NO_REPLACE_OBJECTS=1 GIT_GRAFT_FILE=/dev/null GIT_CONFIG_COUNT=2 GIT_CONFIG_KEY_0=core.commitGraph GIT_CONFIG_VALUE_0=false \
    GIT_CONFIG_KEY_1=advice.graftFileDeprecated GIT_CONFIG_VALUE_1=false
  v="$Q/done/$id.verdict"
  [ -f "$v" ] || lands_no "there is no verdict of $id in $Q/done"
  [ "$(sed -n 's/^check: //p' "$v" | head -n 1)" = candidate ] || lands_no "$id is not a candidate"
  [ "$(sed -n 's/^verdict: //p' "$v" | head -n 1)" = green ] || lands_no "$id is not green"
  [ "$(sed -n 's/^lands: //p' "$v" | head -n 1)" = yes ] || lands_no "$id says lands: no (a part, or not read whole)"
  want_tree=$(sed -n 's/^code-tree: //p' "$v" | head -n 1)
  saved=$(sed -n 's/^saved: //p' "$v" | head -n 1)
  validate_worktree || lands_no "$BAD"
  dirty=$(git_safe -C "$R_WORKTREE" status --porcelain 2>/dev/null) || lands_no "the tree of $R_WORKTREE could not be read"
  [ -z "$dirty" ] || lands_no "the tree of $R_WORKTREE is not clean"
  # the commit, resolved once: every read below and the line printed are of this one, whatever is committed meanwhile
  head=$(git_safe -C "$R_WORKTREE" rev-parse --verify --quiet 'HEAD^{commit}') || lands_no "the commit of $R_WORKTREE could not be read"
  git_safe -C "$R_WORKTREE" merge-base --is-ancestor refs/heads/main "$head" 2>/dev/null || lands_no "main is not in $R_WORKTREE's commit"
  tree_now=$(code_tree_id "$R_WORKTREE" "$head") || lands_no "the code tree of $R_WORKTREE could not be read"
  [ -n "$tree_now" ] && [ "$tree_now" = "$want_tree" ] || lands_no "the code is not what GitHub ran: more than the pictures' list differs from $id's commit"
  sums="$saved/walk-bases/bases.sha256"
  [ -s "$sums" ] || lands_no "the sums of GitHub's base pictures are not there ($sums)"
  mkwork
  trap 'rm -rf "$WORK"' EXIT
  git_safe -C "$R_WORKTREE" -c core.quotePath=false ls-tree -r "$head" -- walk/pictures.sha256 walk/specs >"$WORK/entries" 2>/dev/null ||
    lands_no "the pictures' list of $R_WORKTREE could not be read"
  # the code tree leaves the snapshot folders out, so a picture committed there is refused here
  tracked=$({ grep -- '-snapshots/' "$WORK/entries" || true; } | head -n 3 | cut -f2 | tr '\n' ' ')
  [ -z "$tracked" ] || lands_no "git holds pictures, which are kept out of it: $tracked"
  [ "$(grep -c '^100644 blob [0-9a-f]*'$'\t''walk/pictures\.sha256$' "$WORK/entries")" = 1 ] ||
    lands_no "walk/pictures.sha256 is not a plain file of $R_WORKTREE's commit"
  # the committed bytes, never the worktree's
  git_safe -C "$R_WORKTREE" cat-file blob "$head:walk/pictures.sha256" >"$WORK/list" 2>/dev/null ||
    lands_no "the pictures' list of $R_WORKTREE could not be read"
  if ! cmp -s "$WORK/list" "$sums"; then
    LC_ALL=C sort "$WORK/list" >"$WORK/have.sorted"
    LC_ALL=C sort "$sums" >"$WORK/want.sorted"
    have=$(comm -23 "$WORK/have.sorted" "$WORK/want.sorted" | wc -l | tr -d ' ')
    want=$(comm -13 "$WORK/have.sorted" "$WORK/want.sorted" | wc -l | tr -d ' ')
    lands_no "walk/pictures.sha256 is not GitHub's list: $have of its lines not GitHub's, $want of GitHub's not in it ($(comm -3 "$WORK/have.sorted" "$WORK/want.sorted" | head -n 3 | awk '{ print $2 }' | tr '\n' ' '))"
  fi
  echo "== lands: yes: main may move to $head ($(wc -l <"$sums" | tr -d ' ') base pictures as GitHub's)"
  exit 0
}

mode_status() {
  local f n=0 id
  echo "== check queue $Q"
  echo "== $(beat_words)$(sed -n 's/^commit=/; it runs commit /p;s/^until=/, until /p' "$Q/runner.info" 2>/dev/null | tr -d '\n')"
  for f in "$Q"/running/*.req; do
    [ -f "$f" ] || continue
    echo "== running: $(basename "$f" .req): $(req_label "$f") on $(basename "$(sed -n 's/^worktree=//p' "$f" | head -n 1)")"
  done
  for f in $(queue_files); do
    n=$((n + 1))
    echo "== queued $n: $(id_of_file "$f"): $(req_label "$f") on $(basename "$(sed -n 's/^worktree=//p' "$f" | head -n 1)")"
  done
  [ "$n" -gt 0 ] || echo "== queued: none"
  n=0
  # shellcheck disable=SC2012 # the names are cmd-<hex>.verdict, newest first
  for f in $(ls -t "$Q"/done/*.verdict 2>/dev/null | head -n 5); do
    id=$(basename "$f" .verdict)
    echo "== done: $id: $(sed -n 's/^verdict: //p' "$f" | head -n 1), $(sed -n 's/^check: //p' "$f" | head -n 1), exit $(sed -n 's/^exit: //p' "$f" | head -n 1)"
    n=$((n + 1))
  done
  [ "$n" -gt 0 ] || echo "== done: none yet"
  echo "== done"
  exit 0
}

mode_cancel() {
  local id=$1
  valid_id "$id" || refuse "the id '$(show "$id")' is not cmd- and six hex characters"
  case $(wait_where "$id") in
    queued | running) ;;
    *) refuse "$id is not queued or running" ;;
  esac
  mkdir -p "$Q/cancel" || refuse "cannot make $Q/cancel"
  date '+%Y-%m-%d %H:%M:%S' >"$Q/cancel/$id"
  echo "== cancel asked for $id ($(wait_where "$id")); $(beat_words)"
  echo "== done"
  exit 0
}

mode_stop() {
  mkdir -p "$Q" || refuse "cannot make $Q"
  date '+%Y-%m-%d %H:%M:%S' >"$Q/stop"
  echo "== stop asked: the runner ends after the check in hand; $(beat_words)"
  echo "== done"
  exit 0
}

# ---------------------------------------------------------------- the runner
# the copy's files: the four scripts, and the two unit files lib.sh reads when it is sourced (a missing one stops logged.sh)
COPY_FILES='check-queue.sh lib.sh logged.sh candidate.sh c-storage.service audit-backbone.service'
copy_sums() {
  local f out=''
  for f in $COPY_FILES; do out="$out${out:+ }$(sha_of "$COPY_DIR/ops/$f")"; done
  printf '%s' "$out"
}

# start_original: the refusals, the frozen copy, then exec of the copy (never returns)
start_original() {
  local branch dirty commit short copy d sums
  if [ "$(phys "$REPO_DIR")" != "$(phys "$ROOT/pre-merge")" ]; then
    if [ "$(phys "$REPO_DIR")" = "$(phys "$ROOT/exp-pre-merge")" ]; then refuse "the runner starts from $ROOT/pre-merge now, not the old $ROOT/exp-pre-merge; this file is in $REPO_DIR"; fi
    refuse "the runner starts from $ROOT/pre-merge only; this file is in $REPO_DIR"
  fi
  branch=$(git_safe -C "$REPO_DIR" symbolic-ref --short HEAD 2>/dev/null)
  [ "$branch" = pre-merge ] || refuse "$REPO_DIR is on '${branch:-no branch}', not pre-merge"
  dirty=$(git_safe -C "$REPO_DIR" status --porcelain -- ops 2>/dev/null | head -n 3 | tr '\n' ' ')
  [ -z "$dirty" ] || refuse "ops/ is not clean in $REPO_DIR (${dirty}): commit it first, the runner runs only committed code"
  if [ -d "$Q/runner.lock" ]; then
    if ! LOCK_MAX_AGE=61200 lock_orphan "$Q/runner.lock"; then
      refuse "another runner is live: $(cat "$Q/runner.lock/owner" 2>/dev/null | head -n 1); stop it first ($0 --stop)"
    fi
  fi
  commit=$(git_safe -C "$REPO_DIR" rev-parse HEAD 2>/dev/null)
  case $commit in '' | *[!0-9a-f]*) refuse "cannot read the tip of $REPO_DIR" ;; esac
  short=$(printf '%s' "$commit" | cut -c1-10)
  mkdir -p "$Q" || refuse "cannot make $Q"
  for d in "$Q"/runner-*; do
    [ -d "$d" ] && rm -rf "$d"
  done
  copy="$Q/runner-$short"
  mkdir -p "$copy" || refuse "cannot make $copy"
  git_safe -C "$REPO_DIR" archive --format=tar HEAD ops/check-queue.sh ops/lib.sh ops/logged.sh ops/candidate.sh ops/c-storage.service ops/audit-backbone.service | tar -x -C "$copy" || refuse "git archive of the runner's code failed"
  for d in $COPY_FILES; do
    [ -f "$copy/ops/$d" ] || refuse "ops/$d is not in the tip of $REPO_DIR"
  done
  COPY_DIR=$copy
  sums=$(copy_sums)
  printf '%s  %s (a record only, never read back)\n' "$sums" "$COPY_FILES" >"$copy/SUMS"
  chmod a-w "$copy"/ops/*
  exec env CQ_SUMS="$sums" CQ_COMMIT="$commit" bash "$copy/ops/check-queue.sh"
}

runner_lock_take() {
  local owner i
  RUNNER_ID="runner-$ONE_OFF_ID"
  for i in 1 2 3; do
    if mkdir "$Q/runner.lock" 2>/dev/null; then
      lock_owner_line "$RUNNER_ID" "$COPY_DIR/ops/check-queue.sh" "$LOG" >"$Q/runner.lock/owner"
      RUNNER_HELD=yes
      return 0
    fi
    owner=$(cat "$Q/runner.lock/owner" 2>/dev/null || true)
    if LOCK_MAX_AGE=61200 lock_orphan "$Q/runner.lock"; then
      echo "== old runner lock cleared: $ORPHAN_WHY; its owner was: ${owner:-no owner file}"
      lock_clear "$Q/runner.lock" "$owner" || true
      continue
    fi
    echo "== refused: another runner is live: ${owner:-owner unknown}"
    return 1
  done
  echo "== refused: the runner lock keeps changing hands"
  return 1
}
# shellcheck disable=SC2329 # cleanup_extra calls it
runner_lock_release() {
  [ "$RUNNER_HELD" = yes ] || return 0
  RUNNER_HELD=no
  if lock_release_mine "$Q/runner.lock" "$RUNNER_ID"; then
    echo "== runner lock released $(date '+%H:%M:%S')"
  else
    echo "== the runner lock is no longer this runner's (owner: ${LOCK_RELEASE_OWNER:-none}): left alone"
  fi
}
shared_release() {
  [ "$SHARED_HELD" = yes ] || return 0
  SHARED_HELD=no
  if lock_release_mine "$SHARED_LOCK" "$SHARED_ID"; then
    echo "== shared lock $SHARED_LOCK released $(date '+%H:%M:%S'): lock free at the end: $([ -d "$SHARED_LOCK" ] && echo NO || echo yes)"
  else
    echo "== the shared lock $SHARED_LOCK is no longer this runner's (owner: ${LOCK_RELEASE_OWNER:-none}): left alone"
  fi
}
# proc_cwd <pid>: the process's own folder: Linux's /proc/<pid>/cwd, else lsof (macOS; Ubuntu has no lsof by default); empty when neither tells
proc_cwd() {
  local d
  d=$(readlink "/proc/$1/cwd" 2>/dev/null) && [ -n "$d" ] && { printf '%s\n' "$d"; return 0; }
  lsof -a -p "$1" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | head -n 1
}
# demo_pause: the header's THE DEMO'S WATCHER, once the locks are held. DEMO_PAUSED holds "pid<TAB>command" lines.
DEMO_PAUSED=''
demo_pause() {
  local handle keeper kcmd pid cmd where path nwords
  local -a words
  handle=$ROOT/.local-env/handle.json
  if [ ! -f "$handle" ]; then
    echo "== demo: no handle in $ROOT/.local-env, so no demo is up: nothing paused"
    return 0
  fi
  keeper=$(sed -n 's/^  "keeper": *\([0-9][0-9]*\).*/\1/p' "$handle" 2>/dev/null | head -n 1)
  kcmd=''
  [ -z "$keeper" ] || kcmd=$(ps -ww -p "$keeper" -o command= 2>/dev/null || true)
  case $kcmd in
    *"local-main.ts keep $ROOT"*) ;;
    *)
      echo "== demo: the handle's keeper ${keeper:-?} is not a live keeper of $ROOT: nothing paused"
      return 0
      ;;
  esac
  while read -r pid cmd; do
    [ -n "$pid" ] || continue
    # the first word is node, the last three exactly `<path>local-main.ts up --watch`: not the sh -c of pnpm, not pnpm itself
    read -r -a words <<<"$cmd"
    nwords=${#words[@]}
    [ "$nwords" -ge 4 ] || continue
    case ${words[0]} in node | */node) ;; *) continue ;; esac
    path=${words[nwords - 3]}
    case $path in *local-main.ts) ;; *) continue ;; esac
    [ "${words[nwords - 2]} ${words[nwords - 1]}" = "up --watch" ] || continue
    case $path in
      /*) where=$path ;;
      *) where=$(proc_cwd "$pid") ;;
    esac
    case $where in "$ROOT"/*) ;; *) continue ;; esac
    if kill -STOP "$pid" 2>/dev/null; then
      DEMO_PAUSED="${DEMO_PAUSED}${pid}	${cmd}
"
      echo "== demo: the UI watcher (pid $pid) is paused for the check ($(printf '%s' "$cmd" | cut -c1-100)); its servers stay up; resumed when the check ends (by hand: kill -CONT $pid)"
    else
      echo "== demo: the UI watcher (pid $pid) could not be paused: left as it was"
    fi
  done < <(ps -axww -o pid=,command= 2>/dev/null)
  [ -n "$DEMO_PAUSED" ] || echo "== demo: the keeper $keeper is up but no UI watcher of $ROOT is running: nothing paused"
  return 0
}
# demo_resume: SIGCONT to each pid demo_pause stopped, while its command line is still the one recorded; idempotent
demo_resume() {
  local pid cmd now
  [ -n "$DEMO_PAUSED" ] || return 0
  while IFS="	" read -r pid cmd; do
    [ -n "$pid" ] || continue
    now=$(ps -ww -p "$pid" -o command= 2>/dev/null || true)
    if [ "$now" = "$cmd" ]; then
      kill -CONT "$pid" 2>/dev/null || true
      echo "== demo: the UI watcher (pid $pid) is resumed ($(date '+%H:%M:%S'))"
    else
      echo "== demo: the UI watcher (pid $pid) is gone or is another process now: nothing sent"
    fi
  done <<<"$DEMO_PAUSED"
  DEMO_PAUSED=''
}
locks_release() {
  demo_resume
  shared_release
  one_off_unlock
  unset GATE_HOLDER
}

# take_shared: waits for the machine's shared test lock free and the load under LOAD_MAX in one loop, then takes it.
# Returns 2 with REFUSE_WHY set after QUEUE_WAIT_S (1800): the holder is named, a live one is never cleared.
REFUSE_WHY=''
take_shared() {
  local limit=${WAIT_S:-1800} start now waited load owner busy first=yes
  start=$(date +%s)
  mkdir -p "$(dirname "$SHARED_LOCK")" || { REFUSE_WHY="cannot make $(dirname "$SHARED_LOCK")"; return 2; }
  while :; do
    load=$(load_now)
    case $load in
      '' | *[!0-9.]*) REFUSE_WHY="the Mac's load could not be read from uptime (got '$(show "$load")'): not taking the shared lock"; return 2 ;;
    esac
    busy=''
    if ! load_under "$load"; then
      busy="the one-minute load $load is not under $LOAD_MAX"
    elif mkdir "$SHARED_LOCK" 2>/dev/null; then
      lock_owner_line "$SHARED_ID" "$COPY_DIR/ops/check-queue.sh" "$LOG" >"$SHARED_LOCK/owner"
      SHARED_HELD=yes
      echo "== shared lock $SHARED_LOCK taken by $SHARED_ID at $(date '+%H:%M:%S') at load $load"
      return 0
    else
      owner=$(cat "$SHARED_LOCK/owner" 2>/dev/null || true)
      # only a dead owner pid clears this lock: other projects take it with a plain mkdir and no owner file, or an owner
      # line of their own form, so no no-owner, reuse or age rule applies to it (the gate lock's rule is not this one's)
      pid_state "$(lock_owner_pid "$owner")"
      if [ "$PID_KIND" = dead ]; then
        echo "== old shared lock cleared: the owner's $PID_SAY; its owner was: $owner"
        if ! lock_clear "$SHARED_LOCK" "$owner"; then echo "== the old shared lock changed hands while it was being cleared; looking again"; fi
        continue
      fi
      busy="the shared lock $SHARED_LOCK is held by: ${owner:-owner unknown} ($PID_SAY)"
    fi
    now=$(date +%s)
    waited=$((now - start))
    if [ "$waited" -ge "$limit" ]; then
      REFUSE_WHY="gave up after ${waited}s waiting: $busy. Nothing was run; a live holder is never cleared"
      return 2
    fi
    if [ "$first" = yes ]; then
      first=no
      echo "== waiting: $busy; it may wait up to ${limit}s, until $(clock $((start + limit))), a line every ${TICK}s"
    else
      echo "== waiting ${waited}s so far: $busy ($(date '+%H:%M:%S'))"
    fi
    nap "$TICK"
  done
}

# tree_problem <worktree> <commit> [<path>]: empty when the tip is the asked commit and the tree is clean (but for <path>,
# when given: the one file an item may write); else what is wrong
tree_problem() {
  local head dirty
  head=$(git_safe -C "$1" rev-parse HEAD 2>/dev/null)
  case $head in
    '') echo "the tip of $1 could not be read"; return 0 ;;
    "$2"*) ;;
    *) echo "the tip of $1 is $(printf '%s' "$head" | cut -c1-10), not the asked $2: ask again with the new commit"; return 0 ;;
  esac
  dirty=$(git_safe -C "$1" status --porcelain 2>/dev/null | cut -c4- | { if [ -n "${3:-}" ]; then grep -vxF -- "$3" || true; else cat; fi; } | head -n 5 | tr '\n' ' ')
  [ -z "$dirty" ] || echo "the tree of $1 is not clean (first paths: $dirty): commit or discard, then ask again"
  return 0
}

# verdict_write <verdict> <why>: done/<id>.verdict, whole, from a temporary name; then the request moves beside it
verdict_write() {
  local verdict=$1 why=$2 tmp now asked_t taken_t line logf=''
  mkdir -p "$Q/done"
  tmp="$Q/done/.tmp-$CUR_ID.$$"
  now=$(date +%s)
  asked_t=$(printf '%s' "$R_ASKED" | cut -c12-19)
  taken_t=$(hms "$C_TAKEN")
  {
    echo "id: $CUR_ID"
    echo "check: $(item_label)"
    echo "worktree: $(printf '%s' "${R_WORKTREE:-?}" | tr -c '[:print:]' '?') (${C_BRANCH:-unknown})"
    line="times: asked ${asked_t:-?}, taken $taken_t"
    if [ "$C_STARTED" -gt 0 ]; then
      line="$line, started $(hms "$C_STARTED") after $(dur_s $((C_STARTED - C_TAKEN))) (the locks and the load)"
      [ "$C_ENDED" -gt 0 ] || C_ENDED=$now
      line="$line, ended $(hms "$C_ENDED") after $(dur_s $((C_ENDED - C_STARTED)))"
    else
      line="$line, ended $(hms "$now") after $(dur_s $((now - C_TAKEN)))"
    fi
    echo "$line"
    if [ "$C_STARTED" -gt 0 ]; then
      echo "commit: $(printf '%s' "${R_COMMIT:-?}" | cut -c1-40)${COMMIT_NOTE:+ ($COMMIT_NOTE)}"
      echo "exit: ${C_EXIT:-none}"
      echo "verdict: $verdict"
      [ -z "$why" ] || echo "why: $why"
      logf=$(check_log)
      [ "$R_CHECK" != pins ] || echo "pins: ${PINS_LINE:-not read}"
      [ "$R_CHECK" != walk-only ] || echo "title: $(printf '%s' "$R_TITLE" | tr -c '[:print:]' '?' | cut -c1-200)"
      ! lane_item "$R_CHECK" || printf '%s' "$V_EXTRA"
      read_log "$logf"
      echo "steps: $STEPS_LINE"
      echo "read: $READ_LINE"
      echo "seen: $SEEN_LINE"
      echo "log: ${logf:-none}"
    else
      echo "commit: $(show "${R_COMMIT:-?}")"
      echo "verdict: $verdict"
      echo "why: $why"
    fi
  } >"$tmp"
  mv "$tmp" "$Q/done/$CUR_ID.verdict"
}
STEPS_LINE='' READ_LINE='' SEEN_LINE='' COMMIT_NOTE=''
# check_log: the check's own log, by its stem (a stem is <id>-<item>…)
check_log() {
  # shellcheck disable=SC2012 # the names are <stamp>-<stem>-logged.log, newest first
  [ -z "$C_NAME" ] || ls -t "$ROOT"/logs/*-"$C_NAME"-logged.log 2>/dev/null | head -n 1
}
# log_find <log> <regex>: sets LOG_HIT to the first matching line of the cleaned log (shown safely); fails when none
log_find() {
  local clean esc
  LOG_HIT=''
  [ -f "$1" ] || return 1
  clean="$WORK/log.find"
  esc=$(printf '\033')
  sed "s/${esc}\[[0-9;?]*[A-Za-z]//g" "$1" | tr -d '\r' >"$clean"
  LOG_HIT=$(grep -E -- "$2" "$clean" | head -n 1 | tr -c '[:print:]\n' '?' | cut -c1-200 || true)
  [ -n "$LOG_HIT" ]
}
# pins_line: how many lines the pins changed in the pin file
pins_line() {
  local n
  n=$(git_safe -C "$R_WORKTREE" diff --numstat -- "$PIN_FILE" 2>/dev/null | head -n 1)
  if [ -z "$n" ]; then echo "the pin file is unchanged"; else printf '%s' "$n" | awk -F'\t' '{ printf "%s lines added, %s removed in %s", $1, $2, $3 }'; fi
}
# read_log <log>: STEPS_LINE, READ_LINE and SEEN_LINE from the check's own log: an aid to reading, never the verdict
read_log() {
  local log=$1 clean esc names code name redstep='' first last a b region
  STEPS_LINE='none' READ_LINE='the log is not there' SEEN_LINE='none'
  [ -f "$log" ] || return 0
  clean="$WORK/log.clean"
  esc=$(printf '\033')
  sed "s/${esc}\[[0-9;?]*[A-Za-z]//g" "$log" | tr -d '\r' >"$clean"
  names=$(sed -n 's/^== steps: //p' "$clean" | tail -n 1)
  STEPS_LINE=${names:-none}
  # the first red step: name and code pairs; 0, skip and 0+<n>skipped are not red
  # shellcheck disable=SC2086 # the steps line is split on purpose
  set -- $names
  while [ $# -ge 2 ]; do
    name=$1 code=$2
    shift 2
    case $code in 0 | skip | 0+*skipped) ;; *) redstep=$name; break ;; esac
  done
  region="$WORK/log.region"
  cp "$clean" "$region"
  if [ -n "$redstep" ]; then
    first=$(grep -n "^\[[0-9]*/[0-9]*\] $redstep " "$clean" | head -n 1 | cut -d: -f1)
    if [ -n "$first" ]; then
      b=$(grep -n '^\[[0-9]*/[0-9]*\] \|^== steps: ' "$clean" | cut -d: -f1 | awk -v f="$first" '$1 > f { print $1; exit }')
      last=$(wc -l <"$clean" | tr -d ' ')
      [ -z "$b" ] || last=$((b - 1))
      READ_LINE="$redstep, lines $first to $last of the log"
      sed -n "${first},${last}p" "$clean" >"$region"
    else
      READ_LINE="$redstep, its lines could not be found in the log; read its end"
    fi
  elif [ -n "$names" ]; then
    READ_LINE="no step is red in the steps line; the verdict is the exit"
  else
    READ_LINE="no steps line in the log; read its last 40 lines"
  fi
  a=$(grep -E "$SEEN_PATTERN" "$region" | grep -v 'RECURSIVE_RUN' | sed 's/  */ /g' |
    awk '/ERROR: Coverage/ { if (c++) next } $0 ~ "^/[^ ]+$" { if (f++) next } { print substr($0, 1, 200) }' | head -n 10 |
    awk '{ printf "%s%s", sep, $0; sep = " · " } END { print "" }')
  [ -z "$a" ] || SEEN_LINE=$a
}

# finish_check <verdict> <why>: the verdict file, the request moved beside it, the three lines in the terminal
finish_check() {
  verdict_write "$1" "$2"
  mv "$Q/running/$CUR_ID.req" "$Q/done/$CUR_ID.req" 2>/dev/null || true
  rm -f "$Q/cancel/$CUR_ID"
  echo "== check $CUR_ID ended at $(date '+%H:%M:%S'): $1${2:+ ($2)}"
  sed -n '/^verdict: /p;/^exit: /p;/^log: /p' "$Q/done/$CUR_ID.verdict" | sed 's/^/   /'
  CUR_ID=''
  LOGGED_PID=''
}

# req_field <file> <key>: the first value of a key in a request, shown safely (the file is data)
req_field() { show "$(sed -n "s/^$2=//p" "$1" | head -n 1)"; }

# drop_cancelled <kind>: a queued request of that kind whose cancel/<id> is there gets its verdict at once (stopped), whatever
# the check in hand; each loop drops its own kind, so the two never meet on one file
drop_cancelled() {
  local c id n tmp asked
  for c in "$Q"/cancel/cmd-??????; do
    [ -f "$c" ] || continue
    id=$(basename "$c")
    valid_id "$id" || continue
    for n in $(queue_files); do
      [ "$(id_of_file "$n")" = "$id" ] && [ "$(kind_of "$n")" = "$1" ] || continue
      mkdir -p "$Q/done"
      tmp="$Q/done/.tmp-$id.$$"
      asked=$(req_field "$n" asked)
      {
        echo "id: $id"
        echo "check: $(req_label "$n")"
        echo "worktree: $(req_field "$n" worktree)"
        echo "times: asked $(printf '%s' "$asked" | cut -c12-19), ended $(date '+%H:%M:%S') (never started)"
        echo "commit: $(req_field "$n" commit)"
        echo "verdict: stopped"
        echo "why: cancelled before it started"
      } >"$tmp"
      mv "$tmp" "$Q/done/$id.verdict"
      mv "$n" "$Q/done/$id.req" 2>/dev/null || true
      rm -f "$c"
      echo "== request $id dropped at $(date '+%H:%M:%S'): cancelled before it started"
    done
  done
}

# run_check <request file>: one check, whole
run_check() {
  local f=$1 id id_ok problem start rc reason='' lim logf
  local -a cmd
  id=$(id_of_file "$f")
  valid_id "$id" || return 0
  mkdir -p "$Q/running" "$Q/done" "$Q/cancel"
  mv "$f" "$Q/running/$id.req" || return 0
  CUR_ID=$id C_TAKEN=$(date +%s) C_STARTED=0 C_ENDED=0 C_EXIT='' C_BRANCH='' COMMIT_NOTE='' C_NAME='' PINS_LINE='' V_EXTRA=''
  if parse_request "$Q/running/$id.req"; then id_ok=yes; else id_ok=no; fi
  echo "== check $id taken at $(date '+%H:%M:%S'): $(item_label) on $(show "${R_WORKTREE:-?}")"
  if [ -e "$Q/cancel/$id" ]; then finish_check stopped "cancelled before it started"; return 0; fi
  if [ "$id_ok" = no ]; then finish_check refused "$BAD"; return 0; fi
  if [ "$R_ID" != "$id" ]; then finish_check refused "the request's id '$(show "$R_ID")' is not its file's $id"; return 0; fi
  validate_values || { finish_check refused "$BAD"; return 0; }
  ! lane_item "$R_CHECK" || { finish_check refused "$R_CHECK is the lane's to run, not this loop's"; return 0; }
  command -v perl >/dev/null 2>&1 || { finish_check refused "perl is not here: the check cannot start with Ctrl-C's signal at its default"; return 0; }
  item_plan
  [ -f "$R_WORKTREE/$P_NEEDS" ] || { finish_check refused "$R_WORKTREE/$P_NEEDS is not there"; return 0; }
  problem=$(tree_problem "$R_WORKTREE" "$R_COMMIT")
  if [ -n "$problem" ]; then finish_check refused "$problem"; return 0; fi
  # the gate lock first (it stops the coders' new runs, so the load falls), then the shared lock and the load
  if ! ONE_OFF_LOCK_POLL=$TICK ONE_OFF_LOCK_WAIT=${WAIT_S:-1800} ONE_OFF_LOG=$LOG one_off_lock; then
    finish_check refused "the gate lock $ROOT/.gate-lock could not be taken: gave up waiting; held by: $(cat "$ROOT/.gate-lock/owner" "$ROOT/.full-run-lock/owner" 2>/dev/null | head -n 1)"
    locks_release
    return 0
  fi
  if ! take_shared; then
    locks_release
    finish_check refused "$REFUSE_WHY"
    return 0
  fi
  if [ -e "$Q/cancel/$id" ]; then locks_release; finish_check stopped "cancelled before it started"; return 0; fi
  problem=$(tree_problem "$R_WORKTREE" "$R_COMMIT")
  if [ -n "$problem" ]; then locks_release; finish_check refused "$problem (moved while the locks were waited for)"; return 0; fi
  # the copy is read last, after the lock waits of up to an hour: logged.sh and lib.sh are read again at the exec below
  if ! verify_copy; then
    locks_release
    STOP_WHY="the runner's own copy changed under it"; END_RC=1
    finish_check stopped "$STOP_WHY: restart the runner"
    return 0
  fi
  lim=${LIMIT_S:-$(limit_s "$P_EXPECT")}
  C_NAME=$P_NAME
  cmd=(bash "$LOGGED" --name "$P_NAME" --expect "$P_EXPECT" --dir "$P_DIR" --)
  if command -v caffeinate >/dev/null 2>&1; then
    cmd+=(caffeinate -i)
  else
    echo "== caffeinate is not here: the check runs plain (the Mac may sleep)"
  fi
  cmd+=("${P_CMD[@]}")
  case $R_CHECK in gate | whole) demo_pause ;; esac
  start=$(date +%s)
  echo "== check $id starts at $(date '+%H:%M:%S'): ${cmd[*]}; it ends at its limit of $(span_words "$lim") (about $(clock $((start + lim))))"
  C_STARTED=$start
  # a background job of a script has INT and QUIT ignored, and an exec keeps that: perl puts both back at their defaults
  # (as in a terminal), then execs the array as it is; stdin is /dev/null (a check never reads the human's terminal); the
  # process group stays the runner's, so stop_logged and logged.sh's group end work as before
  perl -e '$SIG{INT} = $SIG{QUIT} = "DEFAULT"; exec { $ARGV[0] } @ARGV or do { print STDERR "== could not exec $ARGV[0]: $!\n"; exit 127 }' -- "${cmd[@]}" </dev/null &
  LOGGED_PID=$!
  while kill -0 "$LOGGED_PID" 2>/dev/null; do
    nap "$POLL"
    drop_cancelled local
    if [ -e "$Q/cancel/$id" ]; then reason="cancelled by a request in $Q/cancel"; break; fi
    if [ $(($(date +%s) - start)) -ge "$lim" ]; then reason="past its limit of $(span_words "$lim")"; break; fi
  done
  if [ -n "$reason" ]; then
    echo "== stopping $id: $reason"
    stop_logged
  fi
  rc=0
  wait "$LOGGED_PID" 2>/dev/null || rc=$?
  LOGGED_PID=''
  C_ENDED=$(date +%s)
  C_EXIT=$rc
  locks_release
  if [ -n "$reason" ]; then
    finish_check stopped "$reason"
    return 0
  fi
  [ "$R_CHECK" != pins ] || PINS_LINE=$(pins_line)
  problem=$(tree_problem "$R_WORKTREE" "$R_COMMIT" "$P_ALLOW")
  if [ -n "$problem" ]; then
    COMMIT_NOTE="the tree moved under the check"
    finish_check void "the check ran, but $problem; its exit code is not a verdict on the asked commit"
    return 0
  fi
  COMMIT_NOTE="as asked; the tree clean at the start and at the end"
  [ -z "$P_ALLOW" ] || COMMIT_NOTE="as asked; the tree clean at the start, at the end only $P_ALLOW differs"
  logf=$(check_log)
  if [ "$rc" = 0 ]; then
    # each item's own green rule: exit 0 and, for two items, the line that says the run reached its end
    case $R_CHECK in
      ops-test)
        log_find "$logf" '^ops/test\.sh: all checks passed$' || { finish_check red "ended early: exit 0 without the line 'ops/test.sh: all checks passed'"; return 0; }
        ;;
      walk-only)
        log_find "$logf" '^== only: [0-9]+ of [0-9]+ tests green' || { finish_check red "ended early: exit 0 without the walk's '== only: n of m tests green' line"; return 0; }
        ;;
    esac
    finish_check green ''
  elif [ "$R_CHECK" = walk-only ] && [ "$rc" = 2 ] && log_find "$logf" '^== refused: '; then
    finish_check refused "the walk refused: $LOG_HIT"
  else
    finish_check red ''
  fi
  return 0
}

# stop_logged: TERM to the logged runner (which ends the command's whole group), then a bounded wait, then KILL
stop_logged() {
  local i
  [ -n "$LOGGED_PID" ] || return 0
  kill -TERM "$LOGGED_PID" 2>/dev/null || true
  for i in $(seq 1 150); do
    kill -0 "$LOGGED_PID" 2>/dev/null || return 0
    sleep 0.2
  done
  kill -KILL "$LOGGED_PID" 2>/dev/null || true
}

# end_child <pid> <seconds> <what>: TERM, then at most <seconds> by the clock (never a count of naps), then KILL, each said; its
# end is collected where it is this shell's child. Returns 1 when it had to be killed.
# shellcheck disable=SC2329 # cleanup_extra and lane_left call it
end_child() {
  local pid=$1 s=$2 what=$3 until killed=0
  echo "== ending: $what (pid $pid), at most $s s"
  kill -TERM "$pid" 2>/dev/null || true
  until=$(($(date +%s) + s))
  while kill -0 "$pid" 2>/dev/null; do
    if [ "$(date +%s)" -gt "$until" ]; then
      echo "== ending: $what (pid $pid) was still there after $s s: killed"
      kill -KILL "$pid" 2>/dev/null || true
      killed=1
      break
    fi
    sleep 0.1
  done
  { wait "$pid"; } 2>/dev/null || true
  return "$killed"
}

# verify_copy: the files of the copy against the sums held in memory (never against the record file)
verify_copy() { [ "$(copy_sums)" = "$SUMS_HELD" ]; }

# beater: touches alive every TICK while the runner's process lives; its own TERM ends it and its sleep
beater() {
  local runner=$1 s=''
  trap '[ -z "$s" ] || kill "$s" 2>/dev/null; exit 0' TERM
  while kill -0 "$runner" 2>/dev/null; do
    touch "$Q/alive"
    sleep "$TICK" &
    s=$!
    wait "$s" 2>/dev/null
  done
}

# ---------------------------------------------------------------- the candidate lane
# cand_hold: read once, as the runner starts, printed and held: the address, the ssh command and the workflow files of the
# runner's commit. The shared repository's configuration can be written from the sandbox, so neither is read again.
# shellcheck disable=SC2016 # no expansion meant
cand_hold() {
  local repo=$ROOT/pre-merge url n pushurl rewrite line scope names count
  CAND_ADDRESS='' CAND_SSH='' CAND_GH_TREE='' CAND_BAD=''
  url=$(git_safe -C "$repo" config --get-all remote.origin.url 2>/dev/null)
  pushurl=$(git_safe -C "$repo" config --get-all remote.origin.pushurl 2>/dev/null)
  rewrite=$(git_safe -C "$repo" config --name-only --get-regexp '^url\..*\.(insteadof|pushinsteadof)$' 2>/dev/null | head -n 1)
  n=$(printf '%s\n' "$url" | wc -l | tr -d ' ')
  if [ -n "$rewrite" ]; then
    CAND_BAD="a setting rewrites addresses ($(show "$rewrite")): remove it, then restart the runner"
  elif [ -z "$url" ]; then
    CAND_BAD="the repository has no origin address"
  elif [ "$n" != 1 ]; then
    CAND_BAD="origin has more than one address"
  elif [ -n "$pushurl" ]; then
    CAND_BAD="origin has a pushurl beside its address: remove it, then restart the runner"
  elif ! is_github_address "$url"; then
    CAND_BAD="origin's address does not read git@github.com:<owner>/<repository>.git"
  fi
  line=$(git_safe -C "$repo" config --show-scope --get core.sshCommand 2>/dev/null)
  scope=${line%%	*}
  if [ -z "$line" ]; then
    CAND_SSH=ssh
  elif [ "$scope" = local ] || [ "$scope" = worktree ]; then
    CAND_BAD=${CAND_BAD:-"core.sshCommand is set in the repository's own configuration, which the sandbox can write: set it in your own git config"}
  else
    CAND_SSH=${line#*	}
    if has_ctl "$CAND_SSH"; then CAND_BAD=${CAND_BAD:-"core.sshCommand holds a control character"}; fi
  fi
  CAND_GH_TREE=$(git_safe -C "$repo" rev-parse --verify --quiet "$COMMIT_RUN:.github" 2>/dev/null)
  [ -n "$CAND_GH_TREE" ] || CAND_BAD=${CAND_BAD:-"the runner's commit holds no .github"}
  [ -z "$CAND_BAD" ] || { echo "== candidate and screens-review: refused for this runner: $CAND_BAD"; return 0; }
  CAND_ADDRESS=$url
  echo "== candidate: may push to $CAND_ADDRESS, the branches candidate and screens/review and no other; ssh: $(show "$CAND_SSH")"
  names=$(git_safe -C "$repo" diff --name-only --no-renames refs/heads/main "$COMMIT_RUN" -- .github 2>/dev/null) || names='(main could not be compared)'
  if [ -z "$names" ]; then
    echo "== candidate: the workflow files are main's"
  else
    count=$(printf '%s\n' "$names" | wc -l | tr -d ' ')
    echo "== candidate: the workflow files differ from main's in $count files: $(printf '%s' "$names" | tr '\n' ' ')"
  fi
}
is_github_address() {
  local re='^git@github\.com:[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+\.git$'
  [[ $1 =~ $re ]]
}

# result_field <file> <key>: the first value the script wrote for a key
result_field() { sed -n "s/^$2=//p" "$1" 2>/dev/null | head -n 1; }

# run_candidate <request file>: the lane's one check, whole; no gate lock, no test lock, no load wait
run_candidate() {
  local f=$1 id id_ok start rc reason='' lim logf saved res full why tree='' lands=no published moved browser served asked
  local -a cmd
  id=$(id_of_file "$f")
  valid_id "$id" || return 0
  mkdir -p "$Q/running" "$Q/done" "$Q/cancel"
  mv "$f" "$Q/running/$id.req" || return 0
  CUR_ID=$id C_TAKEN=$(date +%s) C_STARTED=0 C_ENDED=0 C_EXIT='' C_BRANCH='' COMMIT_NOTE='' C_NAME='' PINS_LINE='' V_EXTRA=''
  # for the runner, should it have to kill this lane (lane_left): the request in hand, its times and its branch
  echo "$id $C_TAKEN 0" >"$LANE_WORK/hand"
  if parse_request "$Q/running/$id.req"; then id_ok=yes; else id_ok=no; fi
  echo "== check $id taken at $(date '+%H:%M:%S'): $(item_label) on $(show "${R_WORKTREE:-?}") (the candidate lane)"
  if [ -e "$Q/cancel/$id" ]; then finish_check stopped "cancelled before it started"; return 0; fi
  if [ "$id_ok" = no ]; then finish_check refused "$BAD"; return 0; fi
  if [ "$R_ID" != "$id" ]; then finish_check refused "the request's id '$(show "$R_ID")' is not its file's $id"; return 0; fi
  validate_values || { finish_check refused "$BAD"; return 0; }
  lane_item "$R_CHECK" || { finish_check refused "the lane runs candidate and screens-review alone"; return 0; }
  command -v perl >/dev/null 2>&1 || { finish_check refused "perl is not here"; return 0; }
  [ -z "$CAND_BAD" ] || { finish_check refused "$CAND_BAD"; return 0; }
  item_plan
  # the copy is read last before the exec: candidate.sh, logged.sh and lib.sh are what runs
  if ! verify_copy; then
    echo "the runner's own copy changed under it" >"$LANE_WORK/stopwhy"
    finish_check stopped "the runner's own copy changed under it: restart the runner"
    return 0
  fi
  lim=${LIMIT_S:-$(limit_s "$P_EXPECT")}
  saved="$ROOT/logs/$(date +%Y%m%d-%H%M%S)-$id-$R_CHECK"
  res="$LANE_WORK/result-$id"
  rm -f "$res"
  C_NAME=$P_NAME
  # the values go by the environment, so the log's "run:" line shows none
  cmd=(env "CAND_ITEM=$R_CHECK" "CAND_ROOT=$ROOT" "CAND_WORKTREE=$R_WORKTREE" "CAND_COMMIT=$R_COMMIT" "CAND_ADDRESS=$CAND_ADDRESS" "CAND_SSH=$CAND_SSH"
    "CAND_GITHUB_TREE=$CAND_GH_TREE" "CAND_OUT=$saved" "CAND_RESULT=$res")
  [ -z "$CAND_TICK_S" ] || cmd+=("CAND_TICK=$CAND_TICK_S")
  [ -z "$CAND_TRIES_N" ] || cmd+=("CAND_TRIES=$CAND_TRIES_N")
  [ -z "$CAND_LIMIT_SECS" ] || cmd+=("CAND_LIMIT_S=$CAND_LIMIT_SECS")
  cmd+=(bash "$LOGGED" --name "$P_NAME" --expect "$P_EXPECT" --quiet 5 --dir "$COPY_DIR" --)
  if command -v caffeinate >/dev/null 2>&1; then cmd+=(caffeinate -i); fi
  cmd+=("${P_CMD[@]}")
  start=$(date +%s)
  echo "== check $id starts at $(date '+%H:%M:%S'): $R_CHECK at $R_COMMIT, beside any other check; it ends at its limit of $(span_words "$lim") (about $(clock $((start + lim))))"
  C_STARTED=$start
  # INT stays ignored here, as a background job has it: the runner's Ctrl-C reaches this lane as a TERM, so a stopped run is
  # never read as a red one
  "${cmd[@]}" </dev/null >/dev/null 2>&1 &
  LOGGED_PID=$!
  echo "$id $C_TAKEN $C_STARTED $C_BRANCH" >"$LANE_WORK/hand"
  echo "$LOGGED_PID" >"$LANE_WORK/logged.pid"
  while kill -0 "$LOGGED_PID" 2>/dev/null; do
    nap "$POLL"
    drop_cancelled candidate
    if [ -e "$Q/cancel/$id" ]; then reason="cancelled by a request in $Q/cancel"; break; fi
    if [ $(($(date +%s) - start)) -ge "$lim" ]; then reason="past its limit of $(span_words "$lim")"; break; fi
    if ! kill -0 "$LANE_RUNNER" 2>/dev/null; then reason="the runner is gone"; break; fi
  done
  if [ -n "$reason" ]; then
    echo "== stopping $id: $reason"
    stop_logged
  fi
  rc=0
  wait "$LOGGED_PID" 2>/dev/null || rc=$?
  LOGGED_PID=''
  rm -f "$LANE_WORK/logged.pid"
  C_ENDED=$(date +%s)
  C_EXIT=$rc
  full=$(result_field "$res" commit)
  if [ -n "$full" ]; then
    COMMIT_NOTE="GitHub's $(printf '%s' "$full" | cut -c1-40)"
    [ "$R_CHECK" != candidate ] || tree=$(code_tree_id "$R_WORKTREE" "$full") || tree=''
  fi
  why=$(result_field "$res" why)
  if [ -z "$reason" ] && [ "$rc" = 0 ] && [ "$(result_field "$res" green)" = yes ] && [ "$(result_field "$res" whole)" = yes ] && [ -n "$tree" ]; then
    lands=yes
  fi
  if [ "$R_CHECK" = screens-review ]; then
    published=$(result_field "$res" published)
    browser=$(result_field "$res" browser)
    served=$(result_field "$res" server)
    asked=$(result_field "$res" asked)
    V_EXTRA="run: $(result_field "$res" run)
published: ${published:-not read}
browser: ${browser:-not read}
server: ${served:-not read}
asked: ${asked:-not read}
saved: $saved
"
  else
    moved=$(result_field "$res" moved)
    V_EXTRA="walk: $(result_field "$res" walk)
ci: $(result_field "$res" ci)
moved: ${moved:-not read}
saved: $saved
code-tree: ${tree:-none}
lands: $lands
"
  fi
  logf=$(check_log)
  if [ -n "$reason" ]; then
    finish_check stopped "$reason"
  elif [ "$rc" = 0 ] && [ "$(result_field "$res" green)" = yes ]; then
    finish_check green ''
  elif [ "$rc" = 2 ] && log_find "$logf" '^== refused: '; then
    finish_check refused "${LOG_HIT#== refused: }"
  elif [ "$(result_field "$res" replaced)" = yes ]; then
    finish_check replaced "$why"
  else
    finish_check red "${why:-the run ended without its result; read the log}"
  fi
  return 0
}

# lane_end: the runner's TERM: the run in hand is stopped and says so
# shellcheck disable=SC2329 # the lane's trap calls it
lane_end() {
  trap '' TERM
  if [ -n "$NAP_PID" ]; then kill "$NAP_PID" 2>/dev/null || true; fi
  if [ -n "$LOGGED_PID" ]; then
    stop_logged
    wait "$LOGGED_PID" 2>/dev/null || true
    C_EXIT=${C_EXIT:-143}
    C_ENDED=$(date +%s)
  fi
  if [ -n "$CUR_ID" ]; then lane_stopped; fi
  exit 143
}

# lane_stopped: the verdict of the lane's request in hand when the runner ends
# shellcheck disable=SC2329 # lane_end and lane_left call it
lane_stopped() {
  if [ "$R_CHECK" = screens-review ]; then V_EXTRA="published: not read
"; else V_EXTRA="lands: no
"; fi
  finish_check stopped "the runner ended (Ctrl-C or a signal) while the check was in hand"
}

# lane_left: the lane was killed (end_child), so it ended nothing: its logged run is ended and its request, still in running/
# with no verdict, gets the one lane_end writes. Called in a subshell: it reads the request into the runner's own variables.
# shellcheck disable=SC2329 # cleanup_extra calls it
lane_left() {
  local pid='' id='' taken='' started='' branch=''
  [ ! -f "$LANE_WORK/logged.pid" ] || read -r pid <"$LANE_WORK/logged.pid"
  case $pid in
    '' | *[!0-9]*) ;;
    *) ! kill -0 "$pid" 2>/dev/null || end_child "$pid" 10 "the lane's run" || true ;;
  esac
  [ ! -f "$LANE_WORK/hand" ] || read -r id taken started branch <"$LANE_WORK/hand"
  [ -n "$id" ] && [ -f "$Q/running/$id.req" ] || return 0
  if [ -f "$Q/done/$id.verdict" ]; then
    mv "$Q/running/$id.req" "$Q/done/$id.req" 2>/dev/null || true
    rm -f "$Q/cancel/$id"
    return 0
  fi
  parse_request "$Q/running/$id.req" || true
  CUR_ID=$id C_TAKEN=$taken C_STARTED=$started C_ENDED=0 C_EXIT='' C_BRANCH=$branch COMMIT_NOTE='' C_NAME="$id-$R_CHECK"
  lane_stopped
}

# lane <runner pid>: a subshell of the runner's, so it shares no variable with the check in hand; its own scratch folder
lane() {
  local n
  LANE_RUNNER=$1
  trap - EXIT
  # the terminal's Ctrl-C and its closing reach the runner, which ends this lane by TERM
  trap '' INT HUP
  trap lane_end TERM
  WORK=$LANE_WORK CUR_ID='' LOGGED_PID='' NAP_PID=''
  while kill -0 "$LANE_RUNNER" 2>/dev/null; do
    drop_cancelled candidate
    # a stop asked: the one in hand is done, no other is taken
    if [ -e "$LANE_WORK/stop" ] || [ -e "$Q/stop" ]; then break; fi
    n=$(queue_next candidate)
    if [ -n "$n" ]; then
      : >"$LANE_WORK/busy"
      run_candidate "$n"
      rm -f "$LANE_WORK/busy"
      continue
    fi
    nap "$POLL"
  done
  exit 0
}
LANE_RUNNER=''

# lane_close: the main loop's end: no new item of the lane's, the one in hand waited for
lane_close() {
  [ -n "$LANE_PID" ] || return 0
  : >"$LANE_WORK/stop"
  if [ -e "$LANE_WORK/busy" ]; then
    echo "== waiting for the lane's item in hand (candidate or screens-review) to end (at most its limit); --cancel <id> stops it"
  fi
  while kill -0 "$LANE_PID" 2>/dev/null; do nap "$POLL"; done
  wait "$LANE_PID" 2>/dev/null || true
  LANE_PID=''
}

# cleanup_extra: lib.sh's on_exit calls it on every way out
# shellcheck disable=SC2329 # lib.sh's on_exit calls it
cleanup_extra() {
  EXIT_NOTE="after $(elapsed)"
  if [ -n "$NAP_PID" ]; then kill "$NAP_PID" 2>/dev/null || true; fi
  if [ -n "$LANE_PID" ]; then
    end_child "$LANE_PID" "${END_S:-35}" "the candidate lane" || (lane_left)
    LANE_PID=''
  fi
  if [ -n "$LOGGED_PID" ]; then
    stop_logged
    wait "$LOGGED_PID" 2>/dev/null || true
    C_EXIT=${C_EXIT:-143}
    C_ENDED=$(date +%s)
  fi
  if [ -n "$CUR_ID" ]; then
    echo "== the runner ended while $CUR_ID was in hand"
    locks_release
    finish_check stopped "the runner ended (Ctrl-C or a signal) while the check was in hand"
  else
    locks_release
  fi
  if [ -n "$BEAT_PID" ]; then
    end_child "$BEAT_PID" "${END_S:-5}" "the beat's helper" || true
    BEAT_PID=''
  fi
  if [ "$RUNNER_HELD" = yes ]; then rm -f "$Q/alive" "$Q/runner.info"; fi
  runner_lock_release
}

# start_copy: the runner proper, in the frozen copy
start_copy() {
  local life idle now last_work beat_next n tool end_why=''
  COPY_DIR=$REPO_DIR
  [ -n "${CQ_SUMS:-}" ] && [ -n "${CQ_COMMIT:-}" ] || refuse "this copy starts only from the runner's start in $ROOT/pre-merge"
  SUMS_HELD=$CQ_SUMS
  verify_copy || refuse "the copy's files do not match the checksums taken at the start"
  COMMIT_RUN=$CQ_COMMIT
  life=${QUEUE_LIFE_S:-57600}
  idle=${QUEUE_IDLE_S:-$life}
  CAND_TICK_S=${QUEUE_CAND_TICK:-}
  CAND_TRIES_N=${QUEUE_CAND_TRIES:-}
  CAND_LIMIT_SECS=${QUEUE_CAND_LIMIT_S:-}
  LIMIT_S=${QUEUE_LIMIT_S:-}
  WAIT_S=${QUEUE_WAIT_S:-}
  END_S=${QUEUE_END_S:-}
  SHARED_LOCK=${QUEUE_SHARED_LOCK:-/tmp/claude-$(id -u)/test-run.lock}
  # a switch left in the terminal must not change what a check means: gone, with the queue's own
  for tool in $(compgen -e | grep -E '^(GATE_|LOGGED_|QUEUE_|ONE_OFF_LOCK_|LOCK_|OPS_LOG_DIR$|OPS_TESTS_RUNNING$|RESOLVED_WRITE$|CI$|WALK_OS$|CQ_|CAND_|GIT_[A-Z_]*$)' || true); do
    case $tool in GIT_OPTIONAL_LOCKS) ;; *) unset "$tool" ;; esac
  done
  ONE_OFF_ID=$(random_hex | cut -c1-8)
  export ONE_OFF_ID
  SHARED_ID="queue-$ONE_OFF_ID"
  log_start check-queue runner
  mkdir -p "$Q/requests" "$Q/running" "$Q/done" "$Q/cancel"
  runner_lock_take || exit 2
  now=$(date +%s)
  rm -f "$Q/stop"
  find "$Q/done" -type f -mtime +7 -exec rm -f {} + 2>/dev/null || true
  echo "== runner $(printf '%s' "$COMMIT_RUN" | cut -c1-10), run from the copy $COPY_DIR; its checksums are held in memory (the record beside it is never read back)"
  for tool in "node --version" "pnpm --version" "go version"; do
    # shellcheck disable=SC2086 # the tool and its flag, split on purpose
    if command -v ${tool%% *} >/dev/null 2>&1; then echo "== ${tool%% *}: $(${tool} 2>&1 | head -n 1)"; else echo "== ${tool%% *}: not found on this PATH"; fi
  done
  echo "== queue: $Q; the gate lock $ROOT/.gate-lock, then the shared lock $SHARED_LOCK and a load under $LOAD_MAX, one check at a time"
  echo "== life: ends at $(clock $((now + life))) at the latest, after $(span_words "$idle") with no request, or when $Q/stop is written; Ctrl-C ends it too"
  cand_hold
  printf 'commit=%s\nuntil=%s\n' "$(printf '%s' "$COMMIT_RUN" | cut -c1-10)" "$(clock $((now + life)))" >"$Q/runner.info"
  touch "$Q/alive"
  beater "$$" >/dev/null 2>&1 3>&- &
  BEAT_PID=$!
  echo "== the beat's helper is pid $BEAT_PID"
  mkwork
  LANE_WORK=$WORK/lane
  mkdir -p "$LANE_WORK"
  lane "$$" 3>&- &
  LANE_PID=$!
  echo "== the candidate lane is pid $LANE_PID"
  last_work=$now
  beat_next=$now
  while :; do
    now=$(date +%s)
    if [ -e "$Q/stop" ]; then : >"$LANE_WORK/stop"; rm -f "$Q/stop"; end_why="a stop was asked"; break; fi
    if [ -s "$LANE_WORK/stopwhy" ]; then STOP_WHY=$(head -n 1 "$LANE_WORK/stopwhy") END_RC=1; fi
    if [ -n "$STOP_WHY" ]; then end_why=$STOP_WHY; break; fi
    # the lane leaves by itself only for a stop: gone otherwise, its requests would wait for ever
    if ! kill -0 "$LANE_PID" 2>/dev/null && [ ! -e "$Q/stop" ]; then
      end_why="the candidate lane is gone (its request in hand, if any, has no verdict): start the runner again"
      END_RC=1 LANE_PID=''
      break
    fi
    if [ $((now - START)) -ge "$life" ]; then end_why="its life of $(span_words "$life") is over"; break; fi
    drop_cancelled local
    n=$(queue_next local)
    if [ -n "$n" ]; then
      run_check "$n"
      last_work=$(date +%s)
      continue
    fi
    # a candidate queued or in hand is work too
    if [ -e "$LANE_WORK/busy" ] || [ -n "$(queue_next candidate)" ]; then last_work=$now; fi
    if [ $((now - last_work)) -ge "$idle" ]; then end_why="no request for $(span_words "$idle")"; break; fi
    if [ "$now" -ge "$beat_next" ]; then
      echo "== idle, $(queue_count) queued ($(date '+%H:%M:%S'))"
      touch "$Q/alive"
      beat_next=$((now + TICK))
    fi
    nap "$POLL"
  done
  lane_close
  echo "== verdict: the runner ended: $end_why; no check in hand, every lock released"
  echo "== done"
  exit "$END_RC"
}

main() {
  [ -n "$ROOT" ] && [ "$ROOT" != . ] || refuse "cannot find the credo root from $REPO_DIR"
  if [ $# -eq 0 ]; then
    case $(phys "$REPO_DIR") in
      "$(phys "$Q" 2>/dev/null || echo /nonexistent)"/runner-*) start_copy ;;
      *) start_original ;;
    esac
    return
  fi
  case $1 in
    --request) shift; mode_request "$@" ;;
    --lands)
      [ $# -ge 2 ] || usage_refuse "--lands needs an id"
      shift
      mode_lands "$@"
      ;;
    --wait)
      [ $# -ge 2 ] || usage_refuse "--wait needs an id"
      shift
      mode_wait "$@"
      ;;
    --status) [ $# -eq 1 ] || usage_refuse "--status takes nothing"; mode_status ;;
    --cancel) [ $# -eq 2 ] || usage_refuse "--cancel takes one id"; mode_cancel "$2" ;;
    --stop) [ $# -eq 1 ] || usage_refuse "--stop takes nothing"; mode_stop ;;
    *) usage_refuse "unknown parameter: $(show "$1")" ;;
  esac
}
main "$@"; exit $?
