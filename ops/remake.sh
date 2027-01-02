#!/usr/bin/env bash
# ops/remake.sh <env>
# Brings an environment that keeps invented data alone (ops/lib.sh's INVENTED_ENVS) back from main after
# ops/destroy.sh <env>: the stack, the release, the app and the check, each the script that already exists, in the
# order of the 11-11 remake; then it turns on each workflow that reaches it and is off, and reads them all back active. Any other
# environment is refused before any call. It is then empty: no operator and no demo copy. The closing gives the next
# command, ops/operator.sh <env>, which stays its own command (its link works once and is shown on a terminal).
# Each child writes its own log and prints to the terminal; this log holds this script's lines only:
# each step's start, its exit, and the name of its log. A red at a step stops the run there and no
# workflow is turned on. Every step can be run again, so after a stop the remedy is to run this again.
# One case: when the box never answered (ops/stack.sh dies with "the box never answered through the
# endpoint"), the run again is an update, and it reaches the step that writes GitHub's secret.
# Another: a check red because the function lacks the photo store's settings (a new box has no file for them) stays red
# until ops/photo-store.sh <env> has written it; the stop says so.
# The stack's settings (CREDO_DOMAIN, CREDO_CERTIFICATE_ARN) are read by ops/stack.sh from your environment and
# passed through unchanged. No --plan: on a creation there is nothing to remove, and stack.sh's own guard still
# refuses any removal or replacement.
# Needs the three things it checks first: gh logged in, the Bruno CLI (check.sh's version), and
# pnpm install done. Run from a worktree whose ops/ is origin/main's, in a terminal holding an AWS
# session. Expected length: about 15 minutes (the stack about 5, the release and the app 3 to 7,
# the check about 3).
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

[ $# -eq 1 ] || {
  echo "usage: ops/remake.sh <env>" >&2
  echo "       in front of it, when the stack has them: CREDO_DOMAIN, CREDO_CERTIFICATE_ARN" >&2
  exit 2
}
ENVNAME=$1

log_start remake "$ENVNAME"
refuse_real "$ENVNAME" "remake.sh remakes only the environments that keep invented data alone ($INVENTED_ENVS): any other may hold a real company's records"
main_synced

command -v gh >/dev/null 2>&1 || die "gh is not installed"
gh auth status >/dev/null 2>&1 || die "gh is not logged in: gh auth login"
have=$(bru_clean --version 2>/dev/null) || have=none
[ "$have" = "$WANT_BRUNO" ] || die "needs Bruno CLI $WANT_BRUNO, found $have: npm install -g --ignore-scripts @usebruno/cli@$WANT_BRUNO"
[ -d "$REPO_DIR/scripts/node_modules" ] || [ -n "${RIDGE_SCRIPTS_DIR:-}" ] || die "needs pnpm install done, for the check's client"
WF_FILES=$(workflows_of "$ENVNAME")
[ -n "$WF_FILES" ] || die "no workflow file in $REPO_DIR/.github/workflows names environment: $ENVNAME"
REPO=$(repository)
[ -n "$REPO" ] || die "the origin remote names no repository"
LOG_DIR=$(dirname "$LOG")
# what a stop says of the workflows: destroy.sh leaves deploy.yml on while another name is deployed
OTHERS=$(other_deploy_envs "$ENVNAME")
if [ -n "$OTHERS" ]; then WF_SAYS="no workflow was changed (deploy.yml stays on for $OTHERS)"; else WF_SAYS="the workflows stay off"; fi
N_STEPS=5
N=0

# child_log <script>: the newest log that script wrote for this environment
child_log() {
  # shellcheck disable=SC2012 # the names are ours: date, script, environment
  ls -t "$LOG_DIR"/*-"$1"-"$ENVNAME".log 2>/dev/null | head -n 1 || true
}

# run_step <script> <args...>: the child, its output on the terminal (fd 3), its exit read, its log named
run_step() {
  local script=$1 rc=0 clog
  shift
  N=$((N + 1))
  echo "-- step $N/$N_STEPS: ops/$script $* starts $(date '+%H:%M:%S')"
  bash "$OPS_DIR/$script" "$@" >&3 2>&3 </dev/null || rc=$?
  clog=$(child_log "${script%.sh}")
  echo "-- step $N/$N_STEPS: ops/$script ended with exit $rc; its log: $(basename "${clog:-none}")"
  if [ "$rc" != 0 ]; then
    local next="Read its log, then run ops/remake.sh $ENVNAME again."
    # the one red that running this again cannot mend: a new box lacks the photo store's file, which only a person can write
    if [ "$script" = check.sh ] && grep -q "^RED  the function holds the photo store's three settings" "${clog:-/dev/null}"; then
      next="Its log says the function lacks the photo store's settings: the box's /etc/c-storage/photo-store.env is missing or incomplete, and no run of this makes it. First write it, with the bucket's key at hand or a new one, by ops/photo-store.sh $ENVNAME; then run ops/remake.sh $ENVNAME again."
    fi
    echo "== stopped at step $N/$N_STEPS, ops/$script (exit $rc). No later step ran and $WF_SAYS. $next"
    exit 1
  fi
}

run_step stack.sh env "$ENVNAME"
run_step release.sh "$ENVNAME"
run_step app.sh "$ENVNAME"
run_step check.sh "$ENVNAME"

N=$((N + 1))
echo "-- step $N/$N_STEPS: the workflows that reach $ENVNAME go on"
wf_states() { gh workflow list --all --repo "$REPO" --limit 100 --json path,state; }
wf_state() { # <file name>: its state in STATES
  jq -r --arg p ".github/workflows/$1" '.[] | select(.path == $p) | .state' <<<"$STATES"
}
# read first: destroy.sh leaves a workflow on while another environment is deployed, and only an off one is enabled
STATES=$(wf_states)
for base in $WF_FILES; do
  if [ "$(wf_state "$base")" = active ]; then
    echo "$base is already on"
  else
    gh workflow enable "$base" --repo "$REPO" || red "$base: gh could not enable it"
  fi
done
STATES=$(wf_states)
for base in $WF_FILES; do
  st=$(wf_state "$base")
  if [ "$st" = active ]; then ok "$base reads back active"; else red "$base reads back '${st:-not listed}', not active"; fi
done
if [ -n "$REDS" ]; then
  echo "== stopped at step $N/$N_STEPS, the workflows: $(printf '%s' "$REDS" | tr '\n' ' ')"
  exit 1
fi

echo "== $ENVNAME is remade from main and checked. It is empty: it holds no operator and no demo copy."
echo "   Your next step, the operator's one-time link, which you open at the new address to make your passkey:"
echo "        cd $REPO_DIR && bash $OPS_DIR/operator.sh $ENVNAME"
echo "   The app's address may be a new one: anything that holds the old address (links, Bruno environment files, bookmarks, a DNS record) is repointed by hand."
verdict
