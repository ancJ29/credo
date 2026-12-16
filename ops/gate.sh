#!/usr/bin/env bash
# One package's gate: the five steps, each run whatever the one before it did, one log, one exit line.
# USAGE: bash ops/gate.sh <pkg>      (shared, or @credo/shared)
# WHAT IT RUNS: typecheck and test of the package (its own scripts, so the coverage flags and the
#   100 % thresholds are the package's); eslint, prettier and knip over the whole tree, because their
#   configs are repo-wide (knip.json is one workspace map).
# LOG: <credo root>/logs/<date>-<time>-gate-<pkg>.log, ending == exit <code> from ops/lib.sh.
# Exit: 0 green, 1 any step red. Not covered: each Go service's own gate, `make check` in services/<name>/.
# THE LOCK: one whole run at a time on this machine, <credo root>/.gate-lock (GATE_LOCK names another, for a
#   test), taken once the one-minute load is under GATE_LOAD_MAX (8) in one wait loop that logs each wait with the
#   owner; gives up with exit 1 after GATE_WAIT_MAX seconds (1800), never taking a lock a live holder made. An
#   orphan (lib.sh's lock_orphan: no owner file for a minute, a dead pid, a reused pid, a holder past 3 hours) is
#   cleared with one logged line naming its owner, then taken. The owner line is lib.sh's lock_owner_line, its id gate-<pid>.
#   The refusal names the owner, says whether its pid is alive and, when it is not or cannot be checked, prints the one rm -rf. It also waits while a full run (ops/full-run.sh) holds <credo root>/.full-run-lock (GATE_RUN_LOCK names
#   another), because walk/run.sh stops its lanes and ends red when the gate lock appears mid-run. A bare
#   walk/run.sh takes no lock of its own, so the gate cannot wait for one. An unreadable load refuses. Released from the EXIT hook, logged with its time. Under CI there is none, and the
#   log says so. A call made by a gate that holds the lock (GATE_HOLDER is its pid) does not take it again.
# THE SECOND LOAD WAIT: the `scripts` package's tests build and start whole stacks, each test ending at 120 seconds, so
#   they are the step a loaded Mac fails (a gate beside the local demo, a load of 12 to 14). Before that package's `test`
#   starts, the one-minute load is waited under GATE_LOAD_MAX again, one logged line a poll (GATE_POLL), for at most
#   GATE_SCRIPTS_WAIT_MAX seconds (300); past that the gate goes on and the log says so, so a busy Mac slows the gate
#   and never refuses it after bff's tests have run. Under CI, and for an unreadable load, it goes on with one line.
# THE RECORD: a whole gate (no package named) that ends green, on a tree that was clean at its start and at its end,
#   appends one line "<code tree id> <commit> <time>" to <credo root>/logs/gated-trees.txt (OPS_LOG_DIR names another
#   folder), under the lock it holds. The code tree is the commit's files without the walks' base pictures (lib.sh's
#   code_tree_id). ops/full-run.sh reads it to skip the walk and visual package checks. A red run, a package's gate, a
#   dirty tree and a run under CI write nothing, and the log says which.
set -uo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

if [ $# -gt 1 ]; then
  echo "usage: bash ops/gate.sh [<pkg>]   (no package: every package)" >&2
  exit 2
fi

# The packages: the one named, or every one pnpm-workspace.yaml lists.
if [ $# -eq 1 ]; then
  [ -n "$1" ] || die "usage: bash ops/gate.sh [<pkg>]"
  dirs=${1#@credo/}
  label=$dirs
else
  WORKSPACE=${GATE_WORKSPACE:-$REPO_DIR/pnpm-workspace.yaml}
  dirs=$(sed -n 's/^  - //p' "$WORKSPACE" 2>/dev/null)
  label=all
fi

STEPS=5
root=$(dirname "$(git -C "$REPO_DIR" rev-parse --path-format=absolute --git-common-dir)")
LOCK=${GATE_LOCK:-$root/.gate-lock}
RUN_LOCK=${GATE_RUN_LOCK:-$root/.full-run-lock}
WAIT_MAX=${GATE_WAIT_MAX:-1800}
POLL=${GATE_POLL:-10}
HELD=no

# cleanup_extra: lib.sh's on_exit calls it on every way out. Removes the lock only if this run made it.
cleanup_extra() {
  if [ "$HELD" = yes ]; then
    # a stop between the folder and its owner line leaves a folder with no owner: that one is this run's, so it goes too
    if ! lock_release_mine "$LOCK" "gate-$$" && [ -z "$LOCK_RELEASE_OWNER" ]; then
      rm -f "$LOCK/owner"
      rmdir "$LOCK" 2>/dev/null || true
    fi
    HELD=no
    if [ -d "$LOCK" ]; then
      echo "lock $LOCK released $(date '+%H:%M:%S') but still present: lock free at the end: NO"
    else
      echo "lock $LOCK released $(date '+%H:%M:%S'): lock free at the end: yes"
    fi
  fi
}

# give_up <lock held at the last look, or empty>: the refusal after GATE_WAIT_MAX. It clears nothing here. With one in
# the way it names the owner and says whether the owner is alive. The clearing rm -rf is printed only when the owner
# is not alive or cannot be checked: a live owner (a full run takes 6 to 35 minutes, longer than the wait) is waited
# for, since clearing its lock would let a second run start beside it.
give_up() {
  local held=$1 owner pid
  if [ -z "$held" ]; then
    die "gave up after ${WAIT_MAX}s: the last look found the one-minute load not under $LOAD_MAX; no lock was taken"
  fi
  owner=$(cat "$held/owner" 2>/dev/null)
  pid=$(lock_owner_pid "$owner")
  pid_state "$pid"
  if [ "$PID_KIND" = alive ]; then
    die "gave up after ${WAIT_MAX}s waiting for the lock $held (owner: ${owner:-unknown}; $PID_SAY). Nothing was run. That run is still going: wait for it and run the gate again, and clear nothing -- removing a live run's lock would let a second one start beside it"
  fi
  die "gave up after ${WAIT_MAX}s waiting for the lock $held (owner: ${owner:-unknown}; $PID_SAY). Nothing was run. If that run is over (a run killed hard leaves its lock behind), clear it with: rm -rf '$held' -- this script clears only a gate lock it can show is an orphan, and this one it could not"
}

# take_lock: waits for the load under the ceiling, no full run's lock and the gate lock free, in one loop, and takes it.
take_lock() {
  local start load owner held=''
  start=$(date +%s)
  while :; do
    load=$(load_now)
    [[ $load =~ ^[0-9]+(\.[0-9]+)?$ ]] || die "the Mac's load could not be read from uptime (got '${load}'): not taking the lock"
    held=''
    if ! load_under "$load"; then
      echo "waiting: one-minute load $load is not under $LOAD_MAX ($(date '+%H:%M:%S'))"
    elif [ -e "$RUN_LOCK" ]; then
      held=$RUN_LOCK
      owner=$(cat "$RUN_LOCK/owner" 2>/dev/null)
      echo "waiting: a full run holds $RUN_LOCK: ${owner:-owner unknown} (the gate lock would stop its walks) ($(date '+%H:%M:%S'))"
    elif mkdir "$LOCK" 2>/dev/null; then
      HELD=yes
      # a hidden test switch: stops right after the folder is made, before its owner line (ops/test.sh reads the lock then)
      [ -z "${GATE_TEST_STOP_AFTER_MKDIR:-}" ] || exit 9
      lock_owner_line "gate-$$" "$(cd "$(dirname "$0")" && pwd)/$(basename "$0")" "$LOG" >"$LOCK/owner"
      export GATE_HOLDER=$$
      echo "lock $LOCK taken $(date '+%H:%M:%S') at load $load"
      return 0
    else
      held=$LOCK
      owner=$(cat "$LOCK/owner" 2>/dev/null)
      if lock_orphan "$LOCK"; then
        echo "old lock $LOCK cleared: $ORPHAN_WHY; its owner was: ${owner:-no owner file} ($(date '+%H:%M:%S'))"
        lock_clear "$LOCK" "$owner" || echo "the old lock changed hands while it was being cleared; looking again"
        continue
      fi
      echo "waiting: lock $LOCK is held by: ${owner:-owner unknown} ($(date '+%H:%M:%S'))"
    fi
    if [ $(($(date +%s) - start)) -ge "$WAIT_MAX" ]; then
      give_up "$held"
    fi
    sleep "$POLL"
  done
}

log_start gate "$label"
cd "$REPO_DIR" || die "cannot enter $REPO_DIR"
if [ "$label" = all ] && [ -z "$dirs" ]; then
  die "no package could be read from ${WORKSPACE} (missing, unreadable, or no '  - <dir>' lines): refusing, since a gate over no packages would run no typecheck and no test and still say green"
fi

if [ -n "${CI:-}" ]; then
  echo "lock: skipped, CI is set (the runner is its own machine); load wait: skipped"
elif [ -n "${GATE_HOLDER:-}" ] && grep -q "^pid=$GATE_HOLDER " "$LOCK/owner" 2>/dev/null; then
  echo "lock: not taken, held by the calling gate (pid $GATE_HOLDER)"
else
  take_lock
fi

# The code tree the whole gate reads, taken before any step: the record is written only if it is the same, and the
# tree clean, at the end.
START_TREE=''
if [ "$label" = all ] && [ -z "${CI:-}" ]; then
  if [ -n "$(git -C "$REPO_DIR" status --porcelain 2>/dev/null)" ]; then
    echo "record: not kept for this run, the tree is not clean at its start"
  else
    START_TREE=$(code_tree_id "$REPO_DIR") || START_TREE=''
    [ -n "$START_TREE" ] || echo "record: not kept for this run, the code tree could not be read"
  fi
fi

# record_gate: appends the line when the run is a whole green one on the tree it started on
record_gate() {
  local now_tree file
  [ "$label" = all ] || return 0
  [ -z "${CI:-}" ] || {
    echo "record: none, CI is set"
    return 0
  }
  [ -n "$START_TREE" ] || return 0
  [ -z "$REDS" ] || {
    echo "record: none, the run is red"
    return 0
  }
  now_tree=$(code_tree_id "$REPO_DIR") || now_tree=''
  if [ "$now_tree" != "$START_TREE" ] || [ -n "$(git -C "$REPO_DIR" status --porcelain 2>/dev/null)" ]; then
    echo "record: none, the tree changed or was not clean at the end"
    return 0
  fi
  file=$(gated_trees_file "$root")
  mkdir -p "$(dirname "$file")"
  printf '%s %s %s\n' "$START_TREE" "$(git -C "$REPO_DIR" rev-parse --short HEAD)" "$(date '+%Y-%m-%d %H:%M:%S %z')" >>"$file" || {
    echo "record: could not write $file"
    return 0
  }
  echo "record: kept in $file: $START_TREE at $(git -C "$REPO_DIR" rev-parse --short HEAD)"
}

results=''
# has_script <dir> <script>: whether that package's package.json defines it. Exit 0: it does. Exit 64: it does not, a
# plain "no". Anything else (an unparseable package.json 2, node missing from PATH 127, node dying) is a failure to
# ask, never a "no": run_each turns it into a red, not a skip.
has_script() {
  node -e 'try { const s = require(process.argv[1]).scripts; process.exit(s && s[process.argv[2]] ? 0 : 64) } catch (e) { console.error(String(e)); process.exit(2) }' "$REPO_DIR/$1/package.json" "$2"
}

# note <label> <rc>: keeps a step's status and names it
note() {
  results="${results}${results:+ }$1 $2"
  if [ "$2" = 0 ]; then ok "$1 exit 0"; else red "$1 exit $2"; fi
}

# run_step <label> <command...>: a repo-wide step; runs it, saves its status at once (no pipe)
run_step() {
  local label=$1 rc
  shift
  step "$label"
  "$@"
  rc=$?
  note "$label" "$rc"
}

# run_each <script>: that script of each selected package that has one, each run whatever the one
# before did (the loop is --no-bail and names every package); a package without it is a named skip,
# never a silent one and never a red. A package whose scripts cannot be asked (an unparseable package.json, no node) is a
# red, never a skip (see has_script). The summary shows a step that ran nowhere as "skip" and one that skipped some
# packages as "<code>+<n>skipped", so a skip never reads as a pass.
run_each() {
  local script=$1 d rc hs worst=0 ran=0 skipped=0 mark
  step "$script"
  for d in $dirs; do
    [ -f "$REPO_DIR/$d/package.json" ] || die "no package $d"
    has_script "$d" "$script"
    hs=$?
    if [ "$hs" != 0 ] && [ "$hs" != 64 ]; then
      ran=$((ran + 1))
      red "$script @credo/$d: could not read its scripts from package.json (node exit $hs), so it was not run"
      worst=1
    elif [ "$hs" = 0 ]; then
      ran=$((ran + 1))
      if [ "$script" = test ] && [ "$d" = scripts ]; then quiet_before_scripts; fi
      pnpm --filter "@credo/$d" run "$script"
      rc=$?
      if [ "$rc" = 0 ]; then ok "$script @credo/$d exit 0"; else red "$script @credo/$d exit $rc"; worst=$rc; fi
    else
      skipped=$((skipped + 1))
      echo "skipped: @credo/$d has no $script script"
    fi
  done
  mark=$worst
  if [ "$ran" = 0 ]; then
    mark=skip
  elif [ "$skipped" != 0 ]; then
    mark="${worst}+${skipped}skipped"
  fi
  results="${results}${results:+ }${script} ${mark}"
}

# quiet_before_scripts: the second load wait (header), before the scripts package's tests
quiet_before_scripts() {
  local max=${GATE_SCRIPTS_WAIT_MAX:-300} start now load
  if [ -n "${CI:-}" ]; then
    echo "load wait before the scripts tests: skipped, CI is set"
    return 0
  fi
  start=$(date +%s)
  while :; do
    load=$(load_now)
    if ! [[ $load =~ ^[0-9]+(\.[0-9]+)?$ ]]; then
      echo "load wait before the scripts tests: the load could not be read from uptime (got '${load}'): going on"
      return 0
    fi
    now=$(date +%s)
    if load_under "$load"; then
      echo "load wait before the scripts tests: one-minute load $load is under $LOAD_MAX, waited $((now - start))s ($(date '+%H:%M:%S'))"
      return 0
    fi
    if [ $((now - start)) -ge "$max" ]; then
      echo "load wait before the scripts tests: one-minute load $load is still not under $LOAD_MAX after ${max}s: going on ($(date '+%H:%M:%S'))"
      return 0
    fi
    echo "waiting before the scripts tests: one-minute load $load is not under $LOAD_MAX, up to ${max}s ($(date '+%H:%M:%S'))"
    sleep "$POLL"
  done
}

run_each typecheck
# eslint alone gets 6144 MB: the tree outgrew Node's default (4192 MB here; batch 64 ran out of heap at exit 134). Any NODE_OPTIONS already set stays.
run_step eslint env NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--max-old-space-size=6144" pnpm exec eslint .
run_step prettier pnpm exec prettier --check .
run_each test
run_step knip pnpm exec knip

record_gate
echo "== steps: $results"
echo "not covered: each Go service's own gate, make check in services/<name>/"
verdict
