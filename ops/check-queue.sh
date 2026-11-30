#!/usr/bin/env bash
# ops/check-queue.sh (no mode: serve) | --request --id <cmd-id> --check gate --pkg <pkg> --worktree <path> --commit <sha> [--by <who>] | --wait <id> [--bound <minutes>] | --status | --cancel <id> | --stop
# The check queue: the human starts the runner once in a terminal of their own; a session then queues one package's gate
# on a named commit and reads its verdict from one Monitor, so no command is handed for it.
#   serve    (no mode) the runner, started from <credo root>/exp-pre-merge on branch exp-pre-merge with ops/ clean. It copies
#            ops/check-queue.sh, ops/lib.sh and ops/logged.sh out of git at that tip into <queue>/runner-<commit>/ and runs
#            from the copy (exec; no lock is held yet); the copy's checksums are held in the runner's memory and checked
#            before each check, the file beside the copy is only a record and is never read back. It takes one request at a
#            time, oldest first: re-checks every value, the copy, the tip and a clean tree, takes the gate lock
#            (<credo root>/.gate-lock) and then the machine's shared test lock (/tmp/claude-<uid>/test-run.lock) with the
#            one-minute load under 8, runs `caffeinate -i bash <worktree>/ops/gate.sh <pkg>` through ops/logged.sh, and writes
#            <queue>/done/<id>.verdict. Each check ends at twice its expected minutes (at least 15), at cancel/<id> or at
#            Ctrl-C. The runner ends by itself after 16 hours, after 4 hours with no request, at <queue>/stop or at Ctrl-C,
#            every lock released. The menu holds the gate of bff, scripts, shared, site, ui, visual and walk.
#   --request  checks every value as the runner will, writes requests/<stamp>-<id>.req, prints one line. Exit 0 queued, 2 refused.
#   --wait     reads files only: prints how long it may wait and until what clock time, then the verdict whole (exit 0), or
#              exit 3 when the runner has not beaten for 90 seconds, exit 4 at its bound (60 minutes), exit 2 for an unknown id.
#   --status   the runner's beat and commit, the check in hand, the queue, the last five verdicts.
#   --cancel   writes cancel/<id>: a queued request is dropped, a running check is stopped.   --stop  writes stop: the runner
#              ends after the check in hand.
# A request is data, never a command: one key=value a line from a fixed set, read with `read -r`, never sourced and never
# eval'd; every command is an array built from checked values, and the runner checks every value again.
# WHAT IT CHANGES: <credo root>/.check-queue/ (requests, running, done, cancel, alive, runner.lock, runner-<commit>/, stop),
# the runner's log <credo root>/logs/<stamp>-check-queue-runner.log, each check's own logs, and the two locks while a check runs.
# TIME: the modes other than serve end in seconds (--wait waits at most its bound); the runner lives at most 16 hours.
# Hidden, for the tests only: QUEUE_DIR, QUEUE_SHARED_LOCK, QUEUE_TICK (30), QUEUE_POLL (2), QUEUE_LIFE_S, QUEUE_IDLE_S,
# QUEUE_LIMIT_S, QUEUE_WAIT_S, QUEUE_STALE_S. The runner reads them once and unsets them, with the gate's and the logged
# runner's switches, so a check never sees one.
# Written for bash 3.2 and Ubuntu's; the whole file is parsed before main runs (its last line), so an edit under a running
# runner cannot change it.
set -uo pipefail
LC_ALL=C
export LC_ALL GIT_OPTIONAL_LOCKS=0

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

USAGE='usage: ops/check-queue.sh | --request --id <cmd-id> --check gate --pkg <pkg> --worktree <path> --commit <sha> [--by <who>] | --wait <id> [--bound <minutes>] | --status | --cancel <id> | --stop'
ROOT=$(dirname "$(git -C "$REPO_DIR" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)")
Q=${QUEUE_DIR:-$ROOT/.check-queue}
TICK=${QUEUE_TICK:-30}
POLL=${QUEUE_POLL:-2}
STALE_S=${QUEUE_STALE_S:-90}
LOAD_MAX=8
LOGGED=$OPS_DIR/logged.sh
SEEN_PATTERN='^RED |^ *(FAIL|×) |ERROR: Coverage|^ *[^|]+\|( *[0-9.]+ *\|){4} *[0-9]|^\[warn\] |^✖ [0-9]+ problems?|^/[^ ]+\.(ts|tsx|js|jsx|mjs|cjs)$|^Unused |^Unlisted '
# the keys a request may hold, and the values the state below keeps
R_ID='' R_CHECK='' R_PKG='' R_WORKTREE='' R_COMMIT='' R_BY='' R_ASKED='' R_EXTRA='' BAD=''
# the runner's own state, read by its cleanup
SHARED_LOCK='' SHARED_HELD=no SHARED_ID='' RUNNER_HELD=no RUNNER_ID='' LOGGED_PID='' NAP_PID='' BEAT_PID=''
CUR_ID='' C_TAKEN=0 C_STARTED=0 C_ENDED=0 C_EXIT='' C_BRANCH='' SUMS_HELD='' COPY_DIR='' STOP_WHY='' END_RC=0
LIMIT_S='' WAIT_S='' COMMIT_RUN=''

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
# validate_values: R_ID R_CHECK R_PKG R_WORKTREE R_COMMIT R_BY R_EXTRA; sets BAD and returns 1 on the first fault
validate_values() {
  local slug want b
  BAD=''
  valid_id "$R_ID" || { BAD="the id '$(show "$R_ID")' is not cmd- and six hex characters"; return 1; }
  case $R_CHECK in
    gate) ;;
    *) BAD="the check '$(show "$R_CHECK")' is not on the menu (only gate is)"; return 1 ;;
  esac
  case $R_PKG in
    bff | scripts | shared | site | ui | visual | walk) ;;
    *) BAD="the package '$(show "$R_PKG")' is not one of bff scripts shared site ui visual walk"; return 1 ;;
  esac
  [ -z "$R_EXTRA" ] || { BAD="a key the gate check does not use (service, walk, pass or title) is set"; return 1; }
  case $R_COMMIT in
    '' | *[!0-9a-f]*) BAD="the commit '$(show "$R_COMMIT")' is not 7 to 40 lowercase hex characters"; return 1 ;;
  esac
  { [ "${#R_COMMIT}" -ge 7 ] && [ "${#R_COMMIT}" -le 40 ]; } || { BAD="the commit '$R_COMMIT' is not 7 to 40 hex characters"; return 1; }
  if has_ctl "$R_BY"; then BAD="--by holds a control character"; return 1; fi
  [ "${#R_BY}" -le 60 ] || { BAD="--by is longer than 60 characters"; return 1; }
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
    "$ROOT/exp-pre-merge") want=exp-pre-merge ;;
    "$ROOT"/exp-wip-*)
      slug=${R_WORKTREE#"$ROOT"/exp-wip-}
      case $slug in
        '' | -* | *[!a-z0-9-]*) BAD="the worktree's slug '$(show "$slug")' is not lowercase letters, digits and dashes"; return 1 ;;
      esac
      want=exp-$slug
      case $want in
        exp-orch | exp-main | exp-pre-merge) BAD="the worktree '$R_WORKTREE' would be branch $want, which is never run"; return 1 ;;
      esac
      ;;
    *) BAD="the worktree '$R_WORKTREE' is not <credo root>/exp-pre-merge or <credo root>/exp-wip-<slug> (the credo root is $ROOT)"; return 1 ;;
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
  R_ID='' R_CHECK='' R_PKG='' R_WORKTREE='' R_COMMIT='' R_BY='' R_ASKED='' R_EXTRA=''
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
      service | walk | pass | title) R_EXTRA="$R_EXTRA$val" ;;
    esac
  done <"$f"
  case $R_ASKED in
    [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]" "[0-9][0-9]:[0-9][0-9]:[0-9][0-9]) ;;
    *) BAD="asked '$(show "$R_ASKED")' is not a date and a time"; return 1 ;;
  esac
  return 0
}
expect_minutes() {
  case $1 in
    shared | walk) echo 1 ;;
    ui | bff | site) echo 3 ;;
    visual) echo 5 ;;
    scripts) echo 8 ;;
    *) echo 8 ;;
  esac
}
# limit_s <pkg>: twice the expected minutes, at least 15, in seconds
limit_s() {
  local m l
  m=$(expect_minutes "$1")
  l=$((m * 2))
  [ "$l" -ge 15 ] || l=15
  echo $((l * 60))
}

# ---------------------------------------------------------------- the modes that only read or write a file
mode_request() {
  local want_id='' check='' pkg='' wt='' commit='' by='' n_ahead stamp asked tmp f
  local seen_id=no seen_check=no seen_pkg=no seen_wt=no seen_commit=no seen_by=no
  while [ $# -gt 0 ]; do
    [ $# -ge 2 ] || usage_refuse "$1 needs a value"
    case $1 in
      --id) [ $seen_id = no ] || usage_refuse "--id is given twice"; seen_id=yes; want_id=$2 ;;
      --check) [ $seen_check = no ] || usage_refuse "--check is given twice"; seen_check=yes; check=$2 ;;
      --pkg) [ $seen_pkg = no ] || usage_refuse "--pkg is given twice"; seen_pkg=yes; pkg=$2 ;;
      --worktree) [ $seen_wt = no ] || usage_refuse "--worktree is given twice"; seen_wt=yes; wt=$2 ;;
      --commit) [ $seen_commit = no ] || usage_refuse "--commit is given twice"; seen_commit=yes; commit=$2 ;;
      --by) [ $seen_by = no ] || usage_refuse "--by is given twice"; seen_by=yes; by=$2 ;;
      *) usage_refuse "unknown parameter: $(show "$1")" ;;
    esac
    shift 2
  done
  [ "$seen_id$seen_check$seen_pkg$seen_wt$seen_commit" = yesyesyesyesyes ] || usage_refuse "--id, --check, --pkg, --worktree and --commit are all required"
  R_ID=$want_id R_CHECK=$check R_PKG=$pkg R_WORKTREE=$wt R_COMMIT=$commit R_BY=$by R_EXTRA=''
  validate_values || refuse "$BAD"
  if [ -n "$(ls "$Q"/requests/*-"$R_ID".req "$Q/running/$R_ID.req" "$Q/done/$R_ID.req" "$Q/done/$R_ID.verdict" 2>/dev/null)" ]; then
    refuse "the id $R_ID is already in the queue or done"
  fi
  mkdir -p "$Q/requests" || refuse "cannot make $Q/requests"
  stamp=$(date +%Y%m%d-%H%M%S)
  asked=$(date '+%Y-%m-%d %H:%M:%S')
  tmp="$Q/requests/.tmp-$R_ID.$$"
  printf 'format=1\nid=%s\ncheck=%s\npkg=%s\nworktree=%s\ncommit=%s\nby=%s\nasked=%s\n' \
    "$R_ID" "$R_CHECK" "$R_PKG" "$R_WORKTREE" "$R_COMMIT" "${R_BY:-unknown}" "$asked" >"$tmp" || refuse "cannot write $tmp"
  mv "$tmp" "$Q/requests/$stamp-$R_ID.req" || { rm -f "$tmp"; refuse "cannot move the request into $Q/requests"; }
  n_ahead=$(($(queue_count) - 1))
  for f in "$Q"/running/*.req; do
    [ -f "$f" ] && n_ahead=$((n_ahead + 1))
  done
  echo "== queued $R_ID: gate $R_PKG on $(basename "$R_WORKTREE") at ${R_COMMIT}, $n_ahead ahead; $(beat_words); the verdict will be $Q/done/$R_ID.verdict"
  if [ "$(beat_age)" = none ] || [ "$(beat_age)" -gt "$STALE_S" ]; then
    echo "== the runner is not up: this stays queued until the human starts it (cd $ROOT/exp-pre-merge && bash $ROOT/exp-pre-merge/ops/check-queue.sh)"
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

mode_status() {
  local f n=0 id
  echo "== check queue $Q"
  echo "== $(beat_words)$(sed -n 's/^commit=/; it runs commit /p;s/^until=/, until /p' "$Q/runner.info" 2>/dev/null | tr -d '\n')"
  for f in "$Q"/running/*.req; do
    [ -f "$f" ] || continue
    echo "== running: $(basename "$f" .req): $(sed -n 's/^check=//p' "$f" | head -n 1) $(sed -n 's/^pkg=//p' "$f" | head -n 1) on $(basename "$(sed -n 's/^worktree=//p' "$f" | head -n 1)")"
  done
  for f in $(queue_files); do
    n=$((n + 1))
    echo "== queued $n: $(id_of_file "$f"): $(sed -n 's/^check=//p' "$f" | head -n 1) $(sed -n 's/^pkg=//p' "$f" | head -n 1) on $(basename "$(sed -n 's/^worktree=//p' "$f" | head -n 1)")"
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
# the copy's files: the three scripts, and the two unit files lib.sh reads when it is sourced (a missing one stops logged.sh)
COPY_FILES='check-queue.sh lib.sh logged.sh c-storage.service audit-backbone.service'
copy_sums() {
  local f out=''
  for f in $COPY_FILES; do out="$out${out:+ }$(sha_of "$COPY_DIR/ops/$f")"; done
  printf '%s' "$out"
}

# start_original: the refusals, the frozen copy, then exec of the copy (never returns)
start_original() {
  local branch dirty commit short copy d sums
  [ "$(phys "$REPO_DIR")" = "$(phys "$ROOT/exp-pre-merge")" ] || refuse "the runner starts from $ROOT/exp-pre-merge only; this file is in $REPO_DIR"
  branch=$(git_safe -C "$REPO_DIR" symbolic-ref --short HEAD 2>/dev/null)
  [ "$branch" = exp-pre-merge ] || refuse "$REPO_DIR is on '${branch:-no branch}', not exp-pre-merge"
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
  git_safe -C "$REPO_DIR" archive --format=tar HEAD ops/check-queue.sh ops/lib.sh ops/logged.sh ops/c-storage.service ops/audit-backbone.service | tar -x -C "$copy" || refuse "git archive of the runner's code failed"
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
  local owner
  [ "$RUNNER_HELD" = yes ] || return 0
  RUNNER_HELD=no
  owner=$(cat "$Q/runner.lock/owner" 2>/dev/null || true)
  case " $owner " in
    *" id=$RUNNER_ID "*)
      rm -f "$Q/runner.lock/owner"
      rmdir "$Q/runner.lock" 2>/dev/null || true
      echo "== runner lock released $(date '+%H:%M:%S')"
      ;;
    *) echo "== the runner lock is no longer this runner's (owner: ${owner:-none}): left alone" ;;
  esac
}
shared_release() {
  local owner
  [ "$SHARED_HELD" = yes ] || return 0
  SHARED_HELD=no
  owner=$(cat "$SHARED_LOCK/owner" 2>/dev/null || true)
  case " $owner " in
    *" id=$SHARED_ID "*)
      rm -f "$SHARED_LOCK/owner"
      rmdir "$SHARED_LOCK" 2>/dev/null || true
      echo "== shared lock $SHARED_LOCK released $(date '+%H:%M:%S'): lock free at the end: $([ -d "$SHARED_LOCK" ] && echo NO || echo yes)"
      ;;
    *) echo "== the shared lock $SHARED_LOCK is no longer this runner's (owner: ${owner:-none}): left alone" ;;
  esac
}
locks_release() {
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
    if ! awk -v l="$load" -v m="$LOAD_MAX" 'BEGIN { exit !(l < m) }'; then
      busy="the one-minute load $load is not under $LOAD_MAX"
    elif mkdir "$SHARED_LOCK" 2>/dev/null; then
      lock_owner_line "$SHARED_ID" "$COPY_DIR/ops/check-queue.sh" "$LOG" >"$SHARED_LOCK/owner"
      SHARED_HELD=yes
      echo "== shared lock $SHARED_LOCK taken by $SHARED_ID at $(date '+%H:%M:%S') at load $load"
      return 0
    else
      owner=$(cat "$SHARED_LOCK/owner" 2>/dev/null || true)
      pid_state "$(lock_owner_pid "$owner")"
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

# tree_problem <worktree> <commit>: empty when the tip is the asked commit and the tree is clean; else what is wrong
tree_problem() {
  local head dirty
  head=$(git_safe -C "$1" rev-parse HEAD 2>/dev/null)
  case $head in
    '') echo "the tip of $1 could not be read"; return 0 ;;
    "$2"*) ;;
    *) echo "the tip of $1 is $(printf '%s' "$head" | cut -c1-10), not the asked $2: ask again with the new commit"; return 0 ;;
  esac
  dirty=$(git_safe -C "$1" status --porcelain 2>/dev/null | head -n 5 | cut -c4- | tr '\n' ' ')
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
    echo "check: ${R_CHECK:-?} ${R_PKG:-?}"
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
      # shellcheck disable=SC2012 # the names are <stamp>-<id>-gate-<pkg>-logged.log, newest first
      logf=$(ls -t "$ROOT"/logs/*-"$CUR_ID-gate-$R_PKG"-logged.log 2>/dev/null | head -n 1)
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

# drop_cancelled: a queued request whose cancel/<id> is there gets its verdict at once (stopped), whatever the check in hand
drop_cancelled() {
  local c id n tmp asked
  for c in "$Q"/cancel/cmd-??????; do
    [ -f "$c" ] || continue
    id=$(basename "$c")
    valid_id "$id" || continue
    for n in $(queue_files); do
      [ "$(id_of_file "$n")" = "$id" ] || continue
      mkdir -p "$Q/done"
      tmp="$Q/done/.tmp-$id.$$"
      asked=$(req_field "$n" asked)
      {
        echo "id: $id"
        echo "check: $(req_field "$n" check) $(req_field "$n" pkg)"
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
  local f=$1 id id_ok problem start rc reason='' lim expect_m
  local -a cmd
  id=$(id_of_file "$f")
  valid_id "$id" || return 0
  mkdir -p "$Q/running" "$Q/done" "$Q/cancel"
  mv "$f" "$Q/running/$id.req" || return 0
  CUR_ID=$id C_TAKEN=$(date +%s) C_STARTED=0 C_ENDED=0 C_EXIT='' C_BRANCH='' COMMIT_NOTE=''
  R_ID='' R_CHECK='' R_PKG='' R_WORKTREE='' R_COMMIT='' R_ASKED=''
  if parse_request "$Q/running/$id.req"; then id_ok=yes; else id_ok=no; fi
  echo "== check $id taken at $(date '+%H:%M:%S'): ${R_CHECK:-?} ${R_PKG:-?} on $(show "${R_WORKTREE:-?}")"
  if [ -e "$Q/cancel/$id" ]; then finish_check stopped "cancelled before it started"; return 0; fi
  if [ "$id_ok" = no ]; then finish_check refused "$BAD"; return 0; fi
  if [ "$R_ID" != "$id" ]; then finish_check refused "the request's id '$(show "$R_ID")' is not its file's $id"; return 0; fi
  validate_values || { finish_check refused "$BAD"; return 0; }
  verify_copy || { STOP_WHY="the runner's own copy changed under it"; END_RC=1; finish_check stopped "$STOP_WHY: restart the runner"; return 0; }
  [ -f "$R_WORKTREE/ops/gate.sh" ] || { finish_check refused "$R_WORKTREE/ops/gate.sh is not there"; return 0; }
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
  expect_m=$(expect_minutes "$R_PKG")
  lim=${LIMIT_S:-$(limit_s "$R_PKG")}
  cmd=(bash "$LOGGED" --name "$id-gate-$R_PKG" --expect "$expect_m" --dir "$R_WORKTREE" --)
  if command -v caffeinate >/dev/null 2>&1; then
    cmd+=(caffeinate -i)
  else
    echo "== caffeinate is not here: the check runs plain (the Mac may sleep)"
  fi
  cmd+=(bash "$R_WORKTREE/ops/gate.sh" "$R_PKG")
  start=$(date +%s)
  echo "== check $id starts at $(date '+%H:%M:%S'): ${cmd[*]}; it ends at its limit of $(span_words "$lim") (about $(clock $((start + lim))))"
  C_STARTED=$start
  "${cmd[@]}" &
  LOGGED_PID=$!
  while kill -0 "$LOGGED_PID" 2>/dev/null; do
    nap "$POLL"
    drop_cancelled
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
  problem=$(tree_problem "$R_WORKTREE" "$R_COMMIT")
  if [ -n "$problem" ]; then
    COMMIT_NOTE="the tree moved under the check"
    finish_check void "the check ran, but $problem; its exit code is not a verdict on the asked commit"
    return 0
  fi
  COMMIT_NOTE="as asked; the tree clean at the start and at the end"
  if [ "$rc" = 0 ]; then finish_check green ''; else finish_check red ''; fi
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

# verify_copy: the three files of the copy against the sums held in memory (never against the record file)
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

# cleanup_extra: lib.sh's on_exit calls it on every way out
# shellcheck disable=SC2329 # lib.sh's on_exit calls it
cleanup_extra() {
  EXIT_NOTE="after $(elapsed)"
  if [ -n "$NAP_PID" ]; then kill "$NAP_PID" 2>/dev/null || true; fi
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
    { kill -TERM "$BEAT_PID" 2>/dev/null; wait "$BEAT_PID"; } 2>/dev/null || true
    BEAT_PID=''
  fi
  if [ "$RUNNER_HELD" = yes ]; then rm -f "$Q/alive" "$Q/runner.info"; fi
  runner_lock_release
}

# start_copy: the runner proper, in the frozen copy
start_copy() {
  local life idle now last_work beat_next n tool end_why=''
  COPY_DIR=$REPO_DIR
  [ -n "${CQ_SUMS:-}" ] && [ -n "${CQ_COMMIT:-}" ] || refuse "this copy starts only from the runner's start in $ROOT/exp-pre-merge"
  SUMS_HELD=$CQ_SUMS
  verify_copy || refuse "the copy's files do not match the checksums taken at the start"
  COMMIT_RUN=$CQ_COMMIT
  life=${QUEUE_LIFE_S:-57600}
  idle=${QUEUE_IDLE_S:-14400}
  LIMIT_S=${QUEUE_LIMIT_S:-}
  WAIT_S=${QUEUE_WAIT_S:-}
  SHARED_LOCK=${QUEUE_SHARED_LOCK:-/tmp/claude-$(id -u)/test-run.lock}
  # a switch left in the terminal must not change what a check means: gone, with the queue's own
  for tool in $(compgen -e | grep -E '^(GATE_|LOGGED_|QUEUE_|ONE_OFF_LOCK_|LOCK_|OPS_LOG_DIR$|OPS_TESTS_RUNNING$|RESOLVED_WRITE$|CI$|WALK_OS$|CQ_|GIT_[A-Z_]*$)' || true); do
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
  printf 'commit=%s\nuntil=%s\n' "$(printf '%s' "$COMMIT_RUN" | cut -c1-10)" "$(clock $((now + life)))" >"$Q/runner.info"
  touch "$Q/alive"
  beater "$$" >/dev/null 2>&1 3>&- &
  BEAT_PID=$!
  last_work=$now
  beat_next=$now
  while :; do
    now=$(date +%s)
    if [ -e "$Q/stop" ]; then rm -f "$Q/stop"; end_why="a stop was asked"; break; fi
    if [ -n "$STOP_WHY" ]; then end_why=$STOP_WHY; break; fi
    if [ $((now - START)) -ge "$life" ]; then end_why="its life of $(span_words "$life") is over"; break; fi
    drop_cancelled
    n=$(queue_files | head -n 1)
    if [ -n "$n" ]; then
      run_check "$n"
      last_work=$(date +%s)
      continue
    fi
    if [ $((now - last_work)) -ge "$idle" ]; then end_why="no request for $(span_words "$idle")"; break; fi
    if [ "$now" -ge "$beat_next" ]; then
      echo "== idle, $(queue_count) queued ($(date '+%H:%M:%S'))"
      touch "$Q/alive"
      beat_next=$((now + TICK))
    fi
    nap "$POLL"
  done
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
