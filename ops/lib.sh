# shellcheck shell=bash
# Shared by ops/*.sh: the log, the steps, the stack reads, the tunnel to the box. It does nothing
# when sourced; each script calls what it needs. Written for bash 3.2 (macOS) and Ubuntu's.
# Why the scripts are shaped so: docs/plans/2026-10-28-ridge.md.

OPS_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
REPO_DIR=$(dirname "$OPS_DIR")
START=$(date +%s)

# The Region of the account's stacks (the plan's step 1): CREDO_REGION when the shell names one, else ap-southeast-5, where
# GitHub's sign-in stack credo-github lives, so that stack and a network take it. Every aws call below uses it. An environment listed in ENV_REGIONS (below) takes its own Region instead, settled by the stance call
# (refuse_real, real_ok); CREDO_REGION_ASKED is what the shell named, so a listed environment can refuse a different one.
CREDO_REGION_ASKED=${CREDO_REGION:-}
CREDO_REGION=${CREDO_REGION:-ap-southeast-5}
export AWS_REGION=$CREDO_REGION AWS_DEFAULT_REGION=$CREDO_REGION

BOX_USER=ec2-user
# A release stops below these amounts on the box (MiB): free disk, available memory, total swap
# (the box is made with 2 GiB of swap, which a t4g.nano needs).
FLOOR_DISK_MB=1024
FLOOR_MEM_MB=96
FLOOR_SWAP_MB=1024
# The check reds below this much free on the records disk (MiB), and when the newest copy lags the last
# write by more than COPY_LAG_S, or the last write is newer than the newest copy by more than COPY_SLACK_S and itself
# older than COPY_LAG_S (a write the copy has had five minutes to take and has not: a copy that stopped), or the newest
# full copy is older than COPY_FULL_MAX_S (six days: Litestream makes no full copy on an idle file, so this is the only
# guard on one). COPY_SLACK_S is S3's own: its times are whole seconds and the copy follows a write by about one. The
# activity log's copy is held to the same limits (its newest copy against its newest entry, its newest full copy against
# COPY_FULL_MAX_S): one home.
FLOOR_RECORDS_MB=1024
COPY_LAG_S=300
COPY_SLACK_S=10
COPY_FULL_MAX_S=518400
# The box's path in the copy's bucket (the one home: the release builds COPY_URL, with the region, from it and
# passes it to the box's records step, and the check lists it), and where Litestream's S3 client keeps full
# copies under it: <path>/<level as four hex digits>/<min TXID>-<max TXID>.ltx, level 9 being the full copy
# (the pinned release's s3/replica_client.go, lines 698 and 1571). The ltx/<level>/ layout is the file replica's, not S3's.
COPY_PATH=Box/records
COPY_FULL_PREFIX=$COPY_PATH/0009/
# The activity log's copy, beside the records': the box's own path again, <box>/activity, with the same layout under it.
# The release builds the log's COPY_URL from it, its refusal on an empty folder lists it, the check and the restore read it.
LOG_COPY_PATH=Box/activity
LOG_COPY_FULL_PREFIX=$LOG_COPY_PATH/0009/
# Where the log's file lives on the box: the folder its unit's state directory resolves to (a dynamic user's
# /var/lib/audit-backbone is a link to it), root's and 0700.
LOG_DB_DIR=/var/lib/private/audit-backbone

LOG=''
WORK=''
STEP=0
STEPS=0
REDS=''
SECRETS=''
SECRET_LABELS=''
EXIT_NOTE=''

die() {
  echo "error: $*" >&2
  exit 1
}

elapsed() {
  local s
  s=$(($(date +%s) - START))
  printf '%dm%02ds' $((s / 60)) $((s % 60))
}

# step <text>: the n/N line, with the time elapsed
step() {
  STEP=$((STEP + 1))
  printf '[%s/%s] %s (%s)\n' "$STEP" "$STEPS" "$1" "$(elapsed)"
}

ok() { echo "ok   $*"; }

red() {
  echo "RED  $*"
  REDS="${REDS}$*"$'\n'
}

# expect <what> <wanted> <got>
expect() {
  if [ "$2" = "$3" ]; then ok "$1: $3"; else red "$1: wanted '$2', got '$3'"; fi
}

# secrets_problem <comma-joined names>: what is wrong with the secrets an environment holds, empty when none.
# The role is wanted; WALKS_URL and DOCS_URL may stand beside it, in any order, set or not; any other name is a
# secret nobody named.
secrets_problem() {
  local n have_role='' extra='' old_ifs=$IFS
  IFS=,
  # shellcheck disable=SC2086 # split on the commas set above
  set -- $1
  IFS=$old_ifs
  for n in "$@"; do
    case "$n" in
      AWS_ROLE_ARN) have_role=1 ;;
      WALKS_URL | DOCS_URL) : ;;
      *) extra="${extra:+$extra, }$n" ;;
    esac
  done
  [ -n "$have_role" ] || printf 'AWS_ROLE_ARN is missing; '
  [ -z "$extra" ] || printf 'a secret nobody named: %s' "$extra"
}

# verdict: ends the run on == green, or on each red; non-zero for a red
verdict() {
  if [ -z "$REDS" ]; then
    echo "== green"
  else
    echo "== red"
    printf '%s' "$REDS" | sed 's/^/   - /'
    return 1
  fi
}

# log_start <script> <env>: all output goes to the terminal and to logs/<date>-<time>-<script>-<env>.log
# in the credo root, the folder that holds .bare, derived from git (OPS_LOG_DIR names another
# folder, for the test). The log ends on == exit <n>: 130 after Ctrl-C, 143 after SIGTERM, 129 after
# SIGHUP, since a signal's trap must exit for on_exit to see a code.
# A named pipe feeds tee, since the sandbox the machine works in refuses process substitution.
TEE_PID=''
log_start() {
  local root dir=${OPS_LOG_DIR:-}
  if [ -z "$dir" ]; then
    root=$(dirname "$(git -C "$REPO_DIR" rev-parse --path-format=absolute --git-common-dir)")
    dir=$root/logs
  fi
  mkdir -p "$dir"
  LOG="$dir/$(date +%Y-%m-%d-%H%M%S)-$1-${2:-all}.log"
  mkwork
  mkfifo "$WORK/log.fifo"
  exec 3>&1
  tee -a "$LOG" <"$WORK/log.fifo" &
  TEE_PID=$!
  exec >"$WORK/log.fifo" 2>&1
  trap on_exit EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  trap 'exit 129' HUP
  echo "== $1 ${2:-} started $(date '+%Y-%m-%d %H:%M:%S %z')"
}

# final <text>: a line after the pipe is closed, to the terminal and the log
final() { echo "$*" | tee -a "$LOG"; }

# on_exit (EXIT_NOTE, when a script's cleanup_extra sets it, follows the code: "== exit 0 after 12m04s"): removes the Bruno environment this run wrote, closes the tunnel, lets the log catch up,
# searches it for the keys, removes the scratch folder, then ends the log. A second Ctrl-C, or
# another signal, while it waits does not cut it short: the signals are ignored from here on.
on_exit() {
  local rc=$?
  trap - EXIT
  trap '' INT TERM HUP
  if declare -F cleanup_extra >/dev/null; then cleanup_extra || true; fi
  bruno_env_remove
  box_close
  if [ -n "$TEE_PID" ]; then
    exec >&3 2>&3
    # tee ends when the pipe's last writer is gone; a stray writer must not hang the run
    for _ in $(seq 1 30); do
      kill -0 "$TEE_PID" 2>/dev/null || break
      sleep 0.1
    done
  fi
  if declare -F search_extra >/dev/null; then search_extra || rc=1; fi
  if [ -n "$SECRETS" ] && [ -n "$LOG" ]; then
    local s leaked_key=0 leaked_what=''
    local i=1 label
    while IFS= read -r s; do
      # the pattern reaches grep on a pipe from the builtin printf, never as its argument
      if [ -n "$s" ] && printf '%s\n' "$s" | grep -qF -f /dev/stdin -- "$LOG"; then
        label=$(printf '%s\n' "$SECRET_LABELS" | sed -n "${i}p")
        if [ -n "$label" ]; then leaked_what=$label; else leaked_key=1; fi
      fi
      i=$((i + 1))
    done < <(printf '%s\n' "$SECRETS")
    if [ "$leaked_key" = 1 ]; then
      final "RED  a key is in this log: delete it and replace the key (docs/plans/2026-10-28-ridge.md#deploys-from-github-actions)"
      rc=1
    fi
    if [ -n "$leaked_what" ]; then
      final "RED  $leaked_what is in this log: redact it in this log; nothing to replace"
      rc=1
    fi
    if [ -z "$leaked_what" ] && [ "$leaked_key" = 0 ]; then
      final "ok   no key in this log"
    fi
  fi
  if [ -n "$WORK" ]; then rm -rf "$WORK"; fi
  final "== exit $rc${EXIT_NOTE:+ $EXIT_NOTE}"
  exit "$rc"
}

mkwork() {
  if [ -z "$WORK" ]; then WORK=$(mktemp -d "${TMPDIR:-/tmp}/credo-ops.XXXXXX"); fi
}

# mask <value> [<what it is>]: GitHub's log mask, written past the log file so the log never holds the value.
# Remembers the value for the end-of-run search. fd 3 is the terminal and tee writes the same pipe
# from another process, so the command opens with a newline: it can then never land mid-line, where
# GitHub would not read it and the value would print. The label, when given (not a key), is what the
# end-of-run search names if the value is found in the log. GitHub masks and the search matches one
# line at a time, so a value of several lines is taken as one secret per line, each with the label.
mask() {
  local line
  if [ -z "$1" ]; then return 0; fi
  while IFS= read -r line; do
    if [ -z "$line" ]; then continue; fi
    if [ "${GITHUB_ACTIONS:-}" = true ]; then
      { printf '\n::add-mask::%s\n' "$line" >&3; } 2>/dev/null || die "mask: fd 3 is closed; log_start opens it"
    fi
    SECRETS="${SECRETS}${line}"$'\n'
    SECRET_LABELS="${SECRET_LABELS}${2:-}"$'\n'
  done < <(printf '%s\n' "$1")
}

# repository → owner/name, from the origin remote; never written in a committed file
repository() {
  git -C "$REPO_DIR" remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##'
}

# main_synced: fetches origin/main, then refuses unless every path ci.yml checks is as reviewed (ops_match_main), so
# a script that acts under the human's AWS session is always a reviewed one.
main_synced() {
  git -C "$REPO_DIR" fetch --quiet origin main || die "cannot fetch origin main: the scripts here cannot be compared with main's"
  ops_match_main
}

# INVENTED_ENVS: the environments that hold invented data alone, space-separated, this list's one home.
# Every other name may hold a real company's records and is treated as production
# (docs/plans/2026-11-12-safe-scripts.md, "What production means to a script"). A production stack must
# never be named like one of these.
INVENTED_ENVS="fjord"
# ENV_REGIONS: each environment's Region as name=Region pairs, space-separated, this list's one home (the deploy job's
# aws-region is this list's, given by ops/deploy-gate.sh). A name not listed (the network and GitHub stacks, the tests'
# names) takes CREDO_REGION.
ENV_REGIONS="fjord=ap-southeast-7 production=ap-southeast-1"
# DEPLOY_ENVS: the environments GitHub deploys, each from its own branch deploy/<name> (.github/workflows/deploy.yml),
# space-separated, this list's one home. A name here has a Region in ENV_REGIONS and a GitHub environment of the same name.
# ENV_REGIONS cannot be this list: it names production, which is released by hand.
DEPLOY_ENVS="fjord"
# DESTROY_BY_HAND: the logical ids in env.yml that a stack delete keeps (a Retain or Snapshot policy) or
# cannot empty (a bucket), this list's one home. ops/destroy.sh deletes each by hand, and stops before its
# prompt on an id none of its steps deletes; ops/test.sh row 14 compares the list with env.yml.
# shellcheck disable=SC2034 # read by destroy.sh and test.sh
DESTROY_BY_HAND="Box CopyBucket OriginsBucket RecordsVolume UiBucket"
# WANT_BRUNO: the Bruno CLI version ops/check.sh runs and ops/remake.sh refuses to start without, one home; the
# GitHub jobs' lock (ops/bruno) names it too, held by test.sh.
# shellcheck disable=SC2034 # read by check.sh, remake.sh and test.sh
WANT_BRUNO=4.2.0
# REAL: 1 once real_ok has run on an unlisted environment. Set to 0 here, before any environment is read
# by a script, so a stray REAL=1 in a shell or a workflow's env cannot narrow fjord's check.
REAL=0

# is_invented <env>: succeeds when the environment is listed in INVENTED_ENVS.
is_invented() {
  case " $INVENTED_ENVS " in
    *" $1 "*) return 0 ;;
  esac
  return 1
}

# body_encoding_of <env> → on or off: whether the app's calls are one sealed POST each (docs/memo/bff.md, "The tunnel").
# Every deployed environment is on, fjord as production, so the stage before production runs the sealed path (the
# hops only AWS has) and the check reads the app as production will be read. Nothing is remembered at a deploy. An
# explicit BODY_ENCODING in the caller's own environment wins, to try one deploy off (readable calls in devtools) or
# on; a value other than on or off is refused, and an empty one counts as none. The page's meta (app.sh) and the
# function's BODY_ENCODING (bff_settings_set) both come from this one answer.
body_encoding_of() {
  case "${BODY_ENCODING:-}" in
    on | off) printf '%s\n' "$BODY_ENCODING" ;;
    '') echo on ;;
    *) die "BODY_ENCODING must be on or off, not '$BODY_ENCODING'" ;;
  esac
}

# other_deploy_envs <env>: the names DEPLOY_ENVS lists beside <env>, joined by "and"; empty when <env> is the only one
# or the list holds none. While there is one, ops/destroy.sh leaves deploy.yml on: it deploys them too.
other_deploy_envs() {
  local name out=''
  for name in $DEPLOY_ENVS; do
    [ "$name" = "$1" ] || out="${out:+$out and }$name"
  done
  printf '%s' "$out"
}

# env_region_of <env>: the Region ENV_REGIONS gives the environment; fails, printing nothing, when it is not listed.
env_region_of() {
  local pair
  for pair in $ENV_REGIONS; do
    if [ "${pair%%=*}" = "$1" ]; then
      printf '%s\n' "${pair#*=}"
      return 0
    fi
  done
  return 1
}

# deploy_env_of <ref>: the environment a deploy from this ref reaches, printed; dies unless the ref is the branch
# deploy/<name>, one plain name that DEPLOY_ENVS lists and ENV_REGIONS gives a Region.
deploy_env_of() {
  local name
  case $1 in
    refs/heads/deploy/*) name=${1#refs/heads/deploy/} ;;
    *) die "a deploy runs from a branch deploy/<environment>, not from '$1'" ;;
  esac
  [[ $name =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "'$1' names no environment: after deploy/ comes one plain name"
  case " $DEPLOY_ENVS " in
    *" $name "*) ;;
    *) die "'$name' is not deployed from GitHub: ops/lib.sh's DEPLOY_ENVS lists $DEPLOY_ENVS" ;;
  esac
  env_region_of "$name" >/dev/null || die "'$name' has no Region in ops/lib.sh's ENV_REGIONS"
  printf '%s\n' "$name"
}

# settle_region <env>: a listed environment takes its Region (CREDO_REGION and the two AWS variables), so no later run of a
# script on it can land elsewhere by a forgotten variable; a CREDO_REGION in the shell that differs is refused. An unlisted
# name changes nothing. The stance call (refuse_real, real_ok) makes it, before any AWS call.
settle_region() {
  local want
  want=$(env_region_of "$1") || return 0
  if [ -n "$CREDO_REGION_ASKED" ] && [ "$CREDO_REGION_ASKED" != "$want" ]; then
    die "CREDO_REGION is $CREDO_REGION_ASKED, and $1 lives in $want (ops/lib.sh's ENV_REGIONS): unset CREDO_REGION"
  fi
  # printf -v, so the variable keeps its one declaration (above), which the runbook cites
  printf -v CREDO_REGION '%s' "$want"
  export AWS_REGION=$want AWS_DEFAULT_REGION=$want
}

# refuse_real <env> <why>: dies with <why> (the script's own words) unless the environment is listed as
# invented. A script that must never act on a real company's records calls it after log_start, so the
# refusal lands in the log, and before main_synced, so it comes before any AWS call.
refuse_real() {
  settle_region "$1"
  is_invented "$1" || die "$2"
}

# real_ok <env> <why>: for a script that is safe on an environment that may hold real data. On an unlisted
# environment it prints one ok line saying why, sets REAL=1 for a script that branches on it, and refuses
# the two switches the tests set in the environment (RIDGE_SCRIPTS_DIR, OPS_TEST_NO_TTY) unless the tests'
# own marker OPS_TESTS_RUNNING is set beside them, so the code that runs there is the reviewed tree's.
# On a listed environment it prints and refuses nothing. Called after log_start and before main_synced.
real_ok() {
  settle_region "$1"
  is_invented "$1" && return 0
  if [ -z "${OPS_TESTS_RUNNING:-}" ]; then
    [ -z "${RIDGE_SCRIPTS_DIR:-}" ] || die "RIDGE_SCRIPTS_DIR is set, and $1 may hold real data: that switch is the tests' alone, so the code run there is the reviewed tree's"
    [ -z "${OPS_TEST_NO_TTY:-}" ] || die "OPS_TEST_NO_TTY is set, and $1 may hold real data: that switch is the tests' alone"
  fi
  # shellcheck disable=SC2034 # read by the script that sources this file
  REAL=1
  echo "ok   $1 may hold real data; this script is safe there: $2"
}

# invented_env_running <sha>: prints the first environment of INVENTED_ENVS whose function runs this commit (its description,
# which app.sh writes and ops/check.sh reads), each asked in its own Region, its stack having its name. Fails, printing
# nothing, when none does or none can be read: a name with no Region, a missing stack or an unreadable function is passed over.
invented_env_running() {
  local env region name desc
  for env in $INVENTED_ENVS; do
    region=$(env_region_of "$env") || continue
    name=$(aws cloudformation describe-stacks --stack-name "$env" --region "$region" --query "Stacks[0].Outputs[?OutputKey=='BffName'].OutputValue" --output text) || continue
    [ -n "$name" ] && [ "$name" != None ] || continue
    desc=$(aws lambda get-function-configuration --function-name "$name" --region "$region" --query Description --output text) || continue
    if [ -n "$desc" ] && [ "$desc" = "$1" ]; then
      printf '%s\n' "$env"
      return 0
    fi
  done
  return 1
}

# real_release_guard <sha>: on an environment that may hold real data (REAL=1 from real_ok), a release or a deploy takes a
# commit that an environment of INVENTED_ENVS already runs, each of them a shared stage before production, and no
# hand-made binary, bundle or UI folder unless it is the GitHub job's own (RELEASE_BINARY, RELEASE_AUDIT_BINARY,
# APP_BUNDLE and APP_UI_DIR are the job's hand-offs between its steps). An invented environment is not asked. The tests'
# marker (OPS_TESTS_RUNNING) skips it: their stand-ins for aws cannot say what an environment runs, and the rows that hold
# the guard call it with the marker cleared.
real_release_guard() {
  local v runs
  [ "${REAL:-0}" = 1 ] || return 0
  [ -z "${OPS_TESTS_RUNNING:-}" ] || return 0
  for v in RELEASE_BINARY RELEASE_AUDIT_BINARY APP_BUNDLE APP_UI_DIR; do
    if [ -n "${!v:-}" ] && [ "${GITHUB_ACTIONS:-}" != true ]; then
      die "$v is set, and ${ENVNAME:-this environment} may hold real data: a binary or a bundle made by hand is never shipped there; release from main's own commit"
    fi
  done
  runs=$(invented_env_running "$1") || die "no environment that keeps invented data alone ($INVENTED_ENVS) runs $1, or none that does could be read: a commit reaches ${ENVNAME:-this environment} only after one of them runs it (the deploy there first, then this)"
  ok "$runs runs $1, so ${ENVNAME:-this environment} may take it"
}

# ops_match_main: dies unless the tracked and untracked files git does not ignore, under every path
#   ci.yml's push trigger checks, and the root .gitignore (one local line there would hide a new
#   file under any of them), are as reviewed. Ignored files (node_modules, dist) are not compared.
#   Those paths are what the scripts here execute or a deploy ships (ridge_cli runs scripts/ and the
#   packages it imports), and the list is read from the base's own ci.yml through push_paths: one
#   home, and a working copy cannot shorten it.
#   By hand: equal to origin/main's.
#   In the deploy job (GITHUB_ACTIONS=true): equal to the commit checked out, which must be a commit
#   of origin/main. A push that lands during the run moves origin/main on, and the job still runs
#   what it checked out; comparing with the moved ref would turn a sound deploy red.
ops_match_main() {
  local base=origin/main whose="origin/main's" ci paths path rc
  local deployed=()
  git -C "$REPO_DIR" rev-parse --verify -q origin/main >/dev/null || die "origin/main is unknown here: git fetch origin main"
  if [ "${GITHUB_ACTIONS:-}" = true ]; then
    git -C "$REPO_DIR" merge-base --is-ancestor HEAD origin/main || die "the commit checked out is not a commit of main: only main is released"
    base=HEAD
    whose="this commit's"
  fi
  # push_paths reads a real file, as a script gives it: the base's ci.yml, removed on every way out.
  ci=$(mktemp "${TMPDIR:-/tmp}/ci-base.XXXXXX")
  git -C "$REPO_DIR" show "$base:.github/workflows/ci.yml" >"$ci" || {
    rm -f "$ci"
    die "$whose .github/workflows/ci.yml cannot be read, so the paths a push checks are not known: nothing was written"
  }
  rc=0
  paths=$(push_paths "$ci") || rc=$?
  rm -f "$ci"
  [ "$rc" = 0 ] || exit 1
  while IFS= read -r path; do deployed+=("$path"); done <<<"$paths"
  deployed+=(.gitignore)
  if ! git -C "$REPO_DIR" diff --quiet "$base" -- "${deployed[@]}" ||
    [ -n "$(git -C "$REPO_DIR" ls-files --others --exclude-standard -- "${deployed[@]}")" ]; then
    die "the code here (tracked and unignored files under every path ci.yml checks, and .gitignore) differs from $whose: run the scripts from a worktree at main, never unreviewed ones"
  fi
  ok "the code here (tracked and unignored files under every path ci.yml checks, and .gitignore) is $whose"
}

# release_min_of <night-stop.sh>: the minutes the night stop honours a release's marker, read from that file's own line, the one
# place it is written; empty when the line has another shape (ops/release.sh refuses then, ops/test.sh holds the real file to it)
release_min_of() {
  # shellcheck disable=SC2016 # the pattern is sed's, and its ${...} is text
  sed -n 's/^RELEASE_MIN=\${NIGHT_RELEASE_MIN:-\([0-9][0-9]*\)}$/\1/p' "$1"
}

region_enabled() {
  local s
  s=$(aws account get-region-opt-status --region-name "$CREDO_REGION" --query RegionOptStatus --output text)
  case "$s" in
    ENABLED | ENABLED_BY_DEFAULT) ok "$CREDO_REGION is $s" ;;
    *) die "$CREDO_REGION is '$s' in this account: enable it first" ;;
  esac
}

# stack_load <name>: STACK_JSON is its description; a missing stack leaves it empty
STACK_JSON=''
stack_load() {
  local err
  mkwork
  err="$WORK/describe.err"
  if STACK_JSON=$(aws cloudformation describe-stacks --stack-name "$1" --output json 2>"$err"); then
    return 0
  fi
  if grep -q 'does not exist' "$err"; then
    STACK_JSON=''
    return 0
  fi
  cat "$err" >&2
  die "describe-stacks $1 failed"
}

# OUTPUTS_PRINTED: the outputs that carry no secret and are read in the human's log. Any other
# output (a new one included) prints "(not printed)" until it is named here.
OUTPUTS_PRINTED='["Env","Repository","BoxId","BoxGroupId","SubnetId","SubnetCidr","Zone","VpcId","VpcCidr","RoutesId","EndpointId","EndpointGroupId","ProviderArn","BffName","BffGroupId","UiBucketName","OriginsBucketName","AppAddress","Domain","DistributionName"]'

# outputs_print: the stack's outputs from STACK_JSON, one line each. An output prints its value only
# when it is named in OUTPUTS_PRINTED and holds no masked line (SECRETS); the secrets go to jq in its
# environment, never on its command line.
outputs_print() {
  OPS_SECRETS="$SECRETS" jq -r --argjson printed "$OUTPUTS_PRINTED" '
    ((env.OPS_SECRETS // "") | split("\n") | map(select(. != ""))) as $s
    | .Stacks[0].Outputs[]?
    | .OutputValue as $v
    | "  \(.OutputKey) = " + (
        if (.OutputKey | IN($printed[])) and (any($s[]; . as $x | $v | contains($x)) | not) then $v
        elif .OutputKey == "DeployRoleArn" then "(not printed: the account id)"
        elif .OutputKey == "ApiAddress" then "(not printed: the API is reached through the app)"
        elif .OutputKey == "BoxAddress" then "(not printed: an address)"
        else "(not printed)" end)' <<<"$STACK_JSON"
}

# outputs_show: the read-back's one way to show a stack's outputs (stack.sh). The deploy role's ARN
# holds the account's id, the API's own address answers anyone and is reached through CloudFront, and
# the box's private address is no log's: all three are searched for in the log, never printed. The
# app's address is printed, in the human's local log, and in no committed file or public log.
outputs_show() {
  mask "$(out DeployRoleArn)"
  mask "$(out ApiAddress)"
  mask "$(out BoxAddress)" "the box's private address"
  outputs_print
}

# stack_param <ParameterKey> → the stack's value of it in STACK_JSON, empty if none
stack_param() {
  jq -r --arg k "$1" '.Stacks[0].Parameters // [] | map(select(.ParameterKey == $k))[0].ParameterValue // empty' <<<"$STACK_JSON"
}

# stack_has_param <key>: the stack holds a parameter of that name, whatever its value (a blank one included)
stack_has_param() {
  jq -e --arg k "$1" '.Stacks[0].Parameters // [] | map(select(.ParameterKey == $k)) | length > 0' <<<"$STACK_JSON" >/dev/null
}

# boxes_list_refusal <list>: prints why a list of box names is refused and returns 1, nothing for a good one. A name is
# the shape shared/src/records.ts accepts (a lowercase letter, then lowercase letters and digits, 16 at most) and not
# home, the first box's name; no name twice; blank is no box. Each name is a path in the copy's bucket and part of
# four logical ids.
boxes_list_refusal() {
  local list=$1 name seen=','
  [ -n "$list" ] || return 0
  [[ "$list" != *, && "$list" != ,* && "$list" != *,,* ]] || { echo "--more-boxes: '$list' holds a blank name" >&2; return 1; }
  while IFS= read -r name; do
    [[ "$name" =~ ^[a-z][a-z0-9]{0,15}$ ]] || { echo "--more-boxes: '$name' is not a box name (a lowercase letter, then lowercase letters and digits, 16 at most)" >&2; return 1; }
    [ "$name" != home ] || { echo "--more-boxes: home is the first box's name, which the stack already holds" >&2; return 1; }
    if [ "$name" = none ] && [ "$list" != none ]; then echo "--more-boxes: none is the word for no box, never one box's name" >&2; return 1; fi
    case "$seen" in *",$name,"*) echo "--more-boxes: '$name' is named twice" >&2; return 1 ;; esac
    seen="$seen$name,"
  done < <(tr ',' '\n' <<<"$list")
  return 0
}

# rolled_back_refusal: dies on a stack in ROLLBACK_COMPLETE, whatever kind of stack it is. That status
# exists only after a failed (or cancelled) stack creation, and only a delete is allowed on such a stack: the creation's
# rollback deleted what it had made, Box included (its DeletionPolicy is RetainExceptOnCreate, which retains
# on every operation but the one that created it), so no box, disk or record can be in it. Delete the stack,
# then run again. It never reads Env: network and github stacks carry none, and a missing Env says "not an
# environment stack", not "holds records".
# Source of both claims: https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/view-stack-events.html,
# "Stack status codes", the ROLLBACK_COMPLETE row ("exists only after a failed stack creation", "only a delete
# operation can be performed"; the row also covers an explicitly canceled creation).
rolled_back_refusal() {
  die "the stack is in ROLLBACK_COMPLETE: its creation did not complete and was rolled back, and it holds nothing a delete could lose, so delete the stack (console or aws cloudformation delete-stack), then run this again"
}

# choose_change_type: sets CS_TYPE from STACK_JSON. No stack, or one that only holds a change set
# (REVIEW_IN_PROGRESS, left by a planned, failed or interrupted creation), is a CREATE with fresh
# parameters; any other is an UPDATE; a stack that rolled back is deleted by hand first.
CS_TYPE=''
# shellcheck disable=SC2034 # stack.sh reads CS_TYPE
choose_change_type() {
  local status
  if [ -z "$STACK_JSON" ]; then
    CS_TYPE=CREATE
    return 0
  fi
  status=$(jq -r '.Stacks[0].StackStatus // empty' <<<"$STACK_JSON")
  case "$status" in
    REVIEW_IN_PROGRESS) CS_TYPE=CREATE ;;
    ROLLBACK_COMPLETE) rolled_back_refusal ;;
    '') die "the stack's description names no StackStatus" ;;
    *) CS_TYPE=UPDATE ;;
  esac
}

# repository_matches_stack <owner/name>: an update never moves the deploy role's trust to another
# repository, such as a fork's clone; a stack with no Repository yet passes
repository_matches_stack() {
  local have
  have=$(stack_param Repository)
  if [ -n "$have" ] && [ "$have" != "$1" ]; then
    die "this clone's origin is $1, but the stack's Repository is $have: run from a clone of $have"
  fi
}

# The shape env.yml's SubjectPrefix accepts (its AllowedPattern, which ops/test.sh compares)
SUBJECT_PREFIX_RE='^repo:[A-Za-z0-9_.-]+(@[0-9]+)?/[A-Za-z0-9_.-]+(@[0-9]+)?$'

# subject_prefix_of <owner/name> <GitHub's answer> → the start of the subject GitHub puts in this
# repository's tokens, read from repos/<owner/name>/actions/oidc/customization/sub. GitHub may issue
# the immutable subject (owner@id/name@id), which no name alone predicts. Refused: an answer that
# cannot be read, custom claim keys (use_default false: the subject's whole shape changes), the
# immutable subject without its prefix, a prefix of another shape than the role's trust takes, and a prefix naming another repository.
subject_prefix_of() {
  local repo=$1 body=$2 use_default immutable prefix
  use_default=$(jq -r 'if type == "object" then (.use_default | if . == null then empty else tostring end) else empty end' <<<"$body" 2>/dev/null) ||
    die "GitHub's OIDC subject settings for $repo cannot be read (the answer is not JSON)"
  [ -n "$use_default" ] || die "GitHub's OIDC subject settings for $repo cannot be read (no use_default in the answer)"
  [ "$use_default" = true ] ||
    die "the OIDC subject of $repo uses custom claim keys (use_default is $use_default): its whole shape changes, and the role's trust is not made for it"
  immutable=$(jq -r '.use_immutable_subject // false' <<<"$body")
  prefix=$(jq -r '.sub_claim_prefix // empty' <<<"$body")
  if [ -z "$prefix" ]; then
    [ "$immutable" != true ] ||
      die "the OIDC subject of $repo is the immutable one, but GitHub gave no sub_claim_prefix: the ids cannot be known"
    prefix=repo:$repo
  fi
  [[ $prefix =~ $SUBJECT_PREFIX_RE ]] ||
    die "the OIDC subject prefix GitHub gave for $repo is not of the shape repo:owner[@id]/name[@id]"
  # it names this repository: the ids dropped, the name equal to repo:<owner/name>, case aside
  local bare want
  bare=$(sed -E 's/@[0-9]+//g' <<<"$prefix" | tr '[:upper:]' '[:lower:]')
  want=$(tr '[:upper:]' '[:lower:]' <<<"repo:$repo")
  [ "$bare" = "$want" ] ||
    die "the OIDC subject prefix GitHub gave for $repo ($prefix) names another repository"
  echo "$prefix"
}

# github_subject_prefix <owner/name> → subject_prefix_of, asked of GitHub with the human's gh
github_subject_prefix() {
  local body
  body=$(gh api "repos/$1/actions/oidc/customization/sub" 2>/dev/null) ||
    die "gh api repos/$1/actions/oidc/customization/sub failed: is gh logged in with rights on $1?"
  subject_prefix_of "$1" "$body"
}

# subject_matches_stack <prefix>: an update never moves the deploy role's trust to another subject,
# such as a fork's clone, whose ids differ; a stack with no SubjectPrefix yet passes
subject_matches_stack() {
  local have
  have=$(stack_param SubjectPrefix)
  if [ -n "$have" ] && [ "$have" != "$1" ]; then
    die "GitHub's subject prefix for this repository is $1, but the stack's SubjectPrefix is $have: either this is a fork's clone (run from a clone of the stack's repository), or the repository's OIDC subject setting changed on GitHub (see the plan, 'Deploys from GitHub Actions', and the runbook's 'The first deploy was refused at the role')"
  fi
}

# subject_param_plan <prefix> → "previous" when the stack already holds a SubjectPrefix (kept, after
# subject_matches_stack), "set" when it holds none (ridge before this parameter existed: the
# trust alone changes, to GitHub's prefix)
subject_param_plan() {
  subject_matches_stack "$1"
  if [ -n "$(stack_param SubjectPrefix)" ]; then echo previous; else echo set; fi
}

# add_param <key> <value>, or <key> alone to keep its previous value: appends to PARAMS, the
# template's parameters as a JSON array. A new stack gets the values read now; an updated one
# keeps those it must not move.
add_param() { # <key> <value> | <key> (previous)
  if [ $# -eq 2 ]; then
    PARAMS=$(jq -c --arg k "$1" --arg v "$2" '. + [{ParameterKey: $k, ParameterValue: $v}]' <<<"$PARAMS")
  else
    PARAMS=$(jq -c --arg k "$1" '. + [{ParameterKey: $k, UsePreviousValue: true}]' <<<"$PARAMS")
  fi
}

# add_subject_param <prefix>: on an update, appends SubjectPrefix to PARAMS: the stack's own value
# kept (after subject_matches_stack), or GitHub's prefix once on a stack that holds none
add_subject_param() {
  local plan
  plan=$(subject_param_plan "$1") || exit 1
  if [ "$plan" = previous ]; then
    add_param SubjectPrefix
  else
    add_param SubjectPrefix "$1"
  fi
}

# out <OutputKey> → its value in STACK_JSON, empty if none
out() {
  jq -r --arg k "$1" '.Stacks[0].Outputs // [] | map(select(.OutputKey == $k))[0].OutputValue // empty' <<<"$STACK_JSON"
}

# night_action → enable or disable: what the release does to the box's stop timer (ops/night-stop.timer), read from the stack's
# NightStop output in STACK_JSON. Only the word on enables it: a stack made before the parameter, or with it off, has the timer
# switched off, so no box stops with nothing to start it (docs/plans/2026-11-18-ridge-night-stop.md, "Scope").
night_action() {
  if [ "$(out NightStop)" = on ]; then echo enable; else echo disable; fi
}

# unit_port <unit file> → the port the unit sets, the one home of c-storage's port on the box
unit_port() {
  sed -n 's/^Environment=PORT=//p' "$1"
}

# --- the box, over one ssh connection through the Instance Connect Endpoint ---

BOX_ID=''
BOX_PORT=$(unit_port "$OPS_DIR/c-storage.service")
# The activity log's writing port, from its unit, the one home: the template takes it as AuditPort
# shellcheck disable=SC2034 # read by stack.sh, which sources this file
AUDIT_PORT=$(unit_port "$OPS_DIR/audit-backbone.service")
# and its reading port, on the box's loopback alone, which the check reads an entry through, on the box
# shellcheck disable=SC2034 # read by check.sh
AUDIT_OPEN_PORT=$(sed -n 's/^Environment=OPEN_PORT=//p' "$OPS_DIR/audit-backbone.service")
# The address on the box that c-storage listens on, and that a forward and every read of /health
# reach it at: the stack's BoxAddress, set by box_open and read by check.sh, tunnel.sh, release.sh
# and drill.sh. release.sh writes it into /etc/c-storage/listen.env, which the unit reads.
BOX_LISTEN_ADDR=''
box_ready=0
# The box in hand: home, or the name of one the stack holds beyond it (its MoreBox<name>Id output). box_open sets it.
BOX_NAME=home

# stack_boxes: the names of the boxes added to the home box, one a line, sorted, read from the stack's outputs
# (MoreBox<name>Id: a name is lowercase letters and digits, so BoxId, BoxGroupId and the like are not one).
stack_boxes() {
  jq -r '.Stacks[0].Outputs // [] | map(.OutputKey | select(test("^MoreBox[a-z0-9]+Id$")) | sub("^MoreBox"; "") | sub("Id$"; "")) | sort | .[]' <<<"$STACK_JSON"
}

# copy_paths <name>: the two paths a box added keeps in the copy bucket, one a line, each with its slash (so b2 never reaches b20):
# <name>/records/ and <name>/activity/, their last words taken from COPY_PATH's and LOG_COPY_PATH's own homes above
# (a name is a box added: lower case, never the home box's Box)
copy_paths() {
  [[ "$1" =~ ^[a-z][a-z0-9]{0,15}$ ]] || die "'$1' is not a box name: nothing is read under it"
  echo "$1/${COPY_PATH##*/}/"
  echo "$1/${LOG_COPY_PATH##*/}/"
}

# copy_where <bucket> <name>: the two paths as addresses, for what a script prints
copy_where() {
  local p out="" paths
  paths=$(copy_paths "$2") || return 1
  while IFS= read -r p; do out="${out:+$out and }s3://$1/$p"; done <<<"$paths"
  echo "$out"
}

# shellcheck disable=SC2016 # the backticks are JMESPath literals for aws --query, not shell
# copy_count_at <bucket> <prefix>: the number of objects under one prefix (as copy_paths gives it) in the copy bucket
copy_count_at() {
  local n
  # --output json: the CLI pages a listing at 1000 keys, and its text output runs --query on each page (one number a page),
  # where json merges the pages first (awscli/formatter.py), so a prefix of any size reads one number
  n=$(aws s3api list-objects-v2 --bucket "$1" --prefix "$2" --query 'length(Contents || `[]`)' --output json | jq -r '. // 0') ||
    die "could not count the files under s3://$1/$2"
  [[ "$n" =~ ^[0-9]+$ ]] || die "the count of the files under s3://$1/$2 read '$n', not one number"
  echo "$n"
}

# copy_count <bucket> <name>: the number of objects under <name>/records/ and <name>/activity/ in the copy bucket, the two together
copy_count() {
  local p n paths total=0
  paths=$(copy_paths "$2") || return 1
  while IFS= read -r p; do
    n=$(copy_count_at "$1" "$p") || return 1 # copy_count_at has said why
    total=$((total + n))
  done <<<"$paths"
  echo "$total"
}

# shellcheck disable=SC2016 # the same
# copy_newest <bucket> <name>: the time of the newest object under <name>/records/ or <name>/activity/, or the word none
copy_newest() {
  local t p paths newest=none
  paths=$(copy_paths "$2") || return 1
  while IFS= read -r p; do
    t=$(aws s3api list-objects-v2 --bucket "$1" --prefix "$p" --query 'max(Contents[].LastModified || `[]`)' --output json | jq -r '. // "none"') ||
      die "could not read the newest file under s3://$1/$p"
    [ "$(wc -l <<<"$t" | tr -d ' ')" = 1 ] || die "the newest file under s3://$1/$p read as more than one time"
    # both times come in the CLI's one format, so the later one sorts last
    if [ "$t" != none ] && { [ "$newest" = none ] || [[ "$t" > "$newest" ]]; }; then newest=$t; fi
  done <<<"$paths"
  echo "$newest"
}

# copy_clear <bucket> <name>: deletes every object under <name>/records/ and <name>/activity/ (the slash included, so b2 never
# reaches b20) and reads each path back empty; the deletes AWS reports for a path must equal its count. The copy of the box taken
# out goes with it, its records' and its log's. A copy of the pattern of ops/destroy.sh's copy bucket step.
copy_clear() {
  local n out deleted left vers p paths where total
  where=$(copy_where "$1" "$2") || return 1
  paths=$(copy_paths "$2") || return 1
  [ -n "$1" ] || die "no copy bucket named: nothing is deleted under $where"
  # the template has no versioning; with it a delete would leave old versions behind (a copy of ops/destroy.sh's refusal)
  vers=$(aws s3api get-bucket-versioning --bucket "$1" --query Status --output text 2>/dev/null || true)
  case "$vers" in "" | None) ;; *) die "bucket $1 has versioning '$vers'; the template has none, so a delete would leave old versions behind: nothing is deleted under $where" ;; esac
  total=$(copy_count "$1" "$2") || return 1
  if [ "$total" = 0 ]; then
    ok "the copy under $where holds nothing"
    return 0
  fi
  while IFS= read -r p; do
    n=$(copy_count_at "$1" "$p") || return 1
    [ "$n" != 0 ] || continue
    out=$(aws s3 rm "s3://$1/$p" --recursive 2>&1) || die "deleting s3://$1/$p failed; AWS said: $out"
    deleted=$(grep -c '^delete: ' <<<"$out" || true)
    [ "$deleted" = "$n" ] || die "s3://$1/$p: $deleted delete(s) reported against $n file(s) counted before"
    left=$(copy_count_at "$1" "$p") || return 1
    [ "$left" = 0 ] || die "s3://$1/$p still holds $left file(s) after the delete"
  done <<<"$paths"
  ok "the copy under $where is deleted: $total file(s), 0 left"
}

# require_box <env> <name>: dies unless the stack in STACK_JSON holds a box added of that name, naming those it does
require_box() {
  [[ "$2" =~ ^[a-z][a-z0-9]{0,15}$ ]] || die "'$2' is not a box name"
  grep -qx -- "$2" <<<"$(stack_boxes)" ||
    die "stack $1 holds no box '$2' (the boxes added: $(stack_boxes | tr '\n' ' ')): ops/stack.sh env $1 --more-boxes names them"
}

# box_out <the home box's output key>: that output for the box in hand. The home box's are BoxId, BoxAddress and
# RecordsVolumeId; a box added has the stem More and its name before the last word (MoreBoxb2Id, MoreBoxb2Address, MoreRecordsVolumeb2Id).
box_out() {
  if [ "$BOX_NAME" = home ]; then out "$1"; else out "$(sed -E "s/^/More/; s/(Id|Address)\$/$BOX_NAME\\1/" <<<"$1")"; fi
}

# box_open <env> [<local port> [<box>]]: mints a key for this run, pushes it through Instance Connect (it
# holds 60 s), and opens one connection through the endpoint that every box call then rides. With
# a local port, that port forwards to c-storage's port on the box's private address. Returns non-zero when
# the box does not answer, so a reboot's wait can try again. With a box's name (home when none), the connection is to
# that box of the stack, and the box's path in the copy's bucket is its name (COPY_PATH, COPY_FULL_PREFIX): a name the
# stack does not hold is refused, naming the ones it does.
box_open() {
  local zone want=${3:-home}
  mkwork
  stack_load "$1"
  [ -n "$STACK_JSON" ] || die "stack $1 does not exist: ops/stack.sh env $1"
  BOX_NAME=$want
  if [ "$want" != home ]; then
    require_box "$1" "$want"
    COPY_PATH=$want/records
    COPY_FULL_PREFIX=$COPY_PATH/0009/
    LOG_COPY_PATH=$want/activity
    LOG_COPY_FULL_PREFIX=$LOG_COPY_PATH/0009/
  fi
  BOX_ID=$(box_out BoxId)
  zone=$(out Zone)
  [ -n "$BOX_ID" ] || die "stack $1 names no box"
  BOX_LISTEN_ADDR=$(box_out BoxAddress)
  [[ "$BOX_LISTEN_ADDR" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || die "stack $1 names no private address for its box (BoxAddress)"
  # No log holds the box's private address (the plan's "no key, address or password"), and GitHub masks it.
  mask "$BOX_LISTEN_ADDR" "the box's private address"
  rm -f "$WORK/key" "$WORK/key.pub"
  ssh-keygen -q -t ed25519 -N '' -C credo-ops -f "$WORK/key"
  aws ec2-instance-connect send-ssh-public-key --instance-id "$BOX_ID" --availability-zone "$zone" \
    --instance-os-user "$BOX_USER" --ssh-public-key "file://$WORK/key.pub" --query Success --output text >/dev/null ||
    return 1
  # A forward that cannot bind (the port taken since it was checked) fails the open: ssh would
  # otherwise stay up without it, and the caller would read whatever else answers on that port.
  local fwd=()
  if [ -n "${2:-}" ]; then fwd=(-o ExitOnForwardFailure=yes -L "127.0.0.1:$2:$BOX_LISTEN_ADDR:$BOX_PORT"); fi
  # No host key is kept: the key is new each run and the tunnel is AWS's, to this instance id.
  ssh -f -N -M -S "$WORK/cm" -i "$WORK/key" -o IdentitiesOnly=yes -o BatchMode=yes \
    -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR \
    -o ConnectTimeout=30 -o ServerAliveInterval=15 \
    -o ProxyCommand="aws ec2-instance-connect open-tunnel --instance-id %h" \
    ${fwd[@]+"${fwd[@]}"} "$BOX_USER@$BOX_ID" || return 1
  box_ready=1
}

# box <command...>: runs on the box over the open connection
box() {
  ssh -S "$WORK/cm" -o LogLevel=ERROR "$BOX_USER@$BOX_ID" "$@"
}

box_close() {
  if [ "$box_ready" = 1 ]; then
    ssh -S "$WORK/cm" -O exit -o LogLevel=ERROR "$BOX_USER@$BOX_ID" >/dev/null 2>&1 || true
    box_ready=0
  fi
}

# clock <epoch seconds> → HH:MM local time (GNU date, then BSD's)
clock() { date -d "@$1" +%H:%M 2>/dev/null || date -r "$1" +%H:%M; }

# load_now: the one-minute load, from uptime (macOS "load averages: 1.88 ...", Ubuntu "load average: 1.88, ..."); the gate
# and the check queue's runner read it by this one line
load_now() { uptime | sed -n 's/.*load averages*: *\([0-9][0-9.,]*\).*/\1/p' | tr ',' '.'; }

# LOAD_MAX: the one-minute load a check waits to be under before it takes a lock; the gate and the queue's runner share it.
LOAD_MAX=${GATE_LOAD_MAX:-8}
# load_under <load>: succeeds while the load is under LOAD_MAX.
load_under() { awk -v l="$1" -v m="$LOAD_MAX" 'BEGIN { exit !(l < m) }'; }

# lock_release_mine <lock dir> <id>: removes a mkdir lock only while its owner line names id=<id>. The owner it found is
# left in LOCK_RELEASE_OWNER; returns 1, the lock left alone, when the lock is another's (or gone).
LOCK_RELEASE_OWNER=''
lock_release_mine() {
  LOCK_RELEASE_OWNER=$(cat "$1/owner" 2>/dev/null || true)
  case " $LOCK_RELEASE_OWNER " in
    *" id=$2 "*)
      rm -f "$1/owner"
      rmdir "$1" 2>/dev/null || true
      return 0
      ;;
  esac
  return 1
}

# ---- The record of a green whole gate (the walk-speed campaign, piece 1). ops/gate.sh with no package appends
# "<code tree id> <commit> <time>" to <credo root>/logs/gated-trees.txt (OPS_LOG_DIR names another folder);
# ops/full-run.sh skips the walk and visual package checks when the tree it runs on is there. The code tree is the
# commit's files without the walks' base pictures (walk/specs/**/*-snapshots/**) and their list (walk/pictures.sha256):
# the bases branch differs from the gated tree only there, and the gate reads neither. git holds the list alone: the folders are
# ignored, and --lands refuses a commit that holds a file in one.
CODE_TREE_SKIP=$'\twalk/specs/([^\t]*/)?[^/\t]*-snapshots/|\twalk/pictures\\.sha256$'

# code_tree_id <worktree> [<commit>]: the id of the commit's (HEAD's) code tree (git's hash of the listing without the bases);
# exit 1 when git cannot list it
code_tree_id() {
  local listing
  listing=$(git -C "$1" ls-tree -r "${2:-HEAD}" 2>/dev/null) || return 1
  [ -n "$listing" ] || return 1
  printf '%s\n' "$listing" | { grep -v -E "$CODE_TREE_SKIP" || true; } | git -C "$1" hash-object --stdin
}

# gated_trees_file <credo root>: where the record is kept
gated_trees_file() { printf '%s/gated-trees.txt' "${OPS_LOG_DIR:-$1/logs}"; }

# gate_recorded <worktree> <credo root>: whether HEAD's code tree is in the record. Sets GATED_NOTE to one line saying
# which commit and time recorded it, or why not. Exit 0 recorded, 1 not recorded, missing or unreadable (never trusted).
GATED_NOTE=''
# shellcheck disable=SC2034  # GATED_NOTE is read by ops/full-run.sh, which sources this file
gate_recorded() {
  local id file line dirty
  file=$(gated_trees_file "$2")
  if ! dirty=$(git -C "$1" status --porcelain 2>/dev/null) || [ -n "$dirty" ]; then
    GATED_NOTE="the tree is not clean, so no record applies"
    return 1
  fi
  if ! id=$(code_tree_id "$1") || [ -z "$id" ]; then
    GATED_NOTE="the code tree of $1 could not be read"
    return 1
  fi
  if [ ! -r "$file" ]; then
    GATED_NOTE="no record of a green whole gate ($file is missing or unreadable)"
    return 1
  fi
  line=$(grep -m 1 "^$id " "$file" 2>/dev/null) || {
    GATED_NOTE="this code tree is not in the record of green whole gates"
    return 1
  }
  GATED_NOTE="the whole gate was green on this code tree: $(printf '%s' "$line" | cut -d ' ' -f 2-)"
  return 0
}

# ---- The one machine lock (docs/conventions/qa.md "The gate lock"): <credo root>/.gate-lock, a folder made with mkdir,
# its owner file one line: pid=<pid> id=<id> started=<date time> epoch=<seconds> script=<path> log=<path>. The gate
# (ops/gate.sh, id gate-<pid>) and every one-off the human runs (id ONE_OFF_ID) take it through the functions below.
# A one-off sources this file, calls one_off_lock before anything that tests or writes, and never `exec`s while it
# holds the lock (the EXIT trap that releases it would be lost). Written for bash 3.2.
# ONE_OFF_NOW=yes, set by a quick one-off AFTER it sources this file (its --now), makes one_off_lock and one_off_test_lock
# take nothing and wait for nothing. Sourcing drops the variable, so one left in a shell's environment never skips a
# lock, and the gate, the full run, the walk and the check queue never set it.
unset ONE_OFF_NOW

# lock_owner_pid <owner text>: the pid in a lock's owner file ("pid=123 ..." the gate's and a one-off's, "pid 123 started ..." the full run's)
lock_owner_pid() { printf '%s' "$1" | sed -n 's/^pid[= ]\([0-9][0-9]*\).*/\1/p'; }

# lock_owner_field <owner text> <key>: the value of key=value in an owner line (empty when absent or in the old forms)
lock_owner_field() { printf '%s' "$1" | sed -n "s/.* $2=\([^ ]*\).*/\1/p"; }

# lock_owner_line <id> <script> <log>: the owner line for this process
lock_owner_line() {
  local now
  now=$(date +%s)
  printf 'pid=%s id=%s started=%s epoch=%s script=%s log=%s\n' "$$" "$1" "$(date '+%Y-%m-%d %H:%M:%S')" "$now" "$2" "$3"
}

# file_mtime <path>: the modification time in seconds (GNU stat, then BSD's: BSD's -c is an error, GNU's -f is not)
file_mtime() { stat -c %Y "$1" 2>/dev/null || stat -f %m "$1" 2>/dev/null; }

# pid_state <pid>: whether that process is alive. Sets PID_KIND (alive, dead or unknown) and PID_SAY, in words
# (ps lists nothing in the sandbox, so kill -0 is asked). Called directly, never in $(...), so the variables survive.
pid_state() {
  local err
  if [ -z "$1" ]; then
    PID_KIND=unknown PID_SAY="its pid could not be read"
  elif err=$(kill -0 "$1" 2>&1); then
    PID_KIND=alive PID_SAY="pid $1 is still alive"
  elif printf '%s' "$err" | grep -q 'No such process'; then
    PID_KIND=dead PID_SAY="pid $1 is not alive"
  else
    PID_KIND=unknown PID_SAY="pid $1 could not be checked (${err:-kill -0 failed})"
  fi
}

# lock_orphan <lock folder>: whether the lock's holder is gone. Returns 0 and sets ORPHAN_WHY (in words) for an orphan,
# 1 for a live holder or one that cannot be told. The four orphans: no owner file in a folder older than
# LOCK_NO_OWNER_AGE seconds (60: a run killed while taking it); the owner's pid is not alive; the pid is alive but its
# command line does not name the owner's script (the pid was reused); the owner started more than LOCK_MAX_AGE
# seconds ago (10800: every run is bounded at 90 minutes, so a holder older than that is hung; it is not killed).
# A one-line owner of an older form (no epoch, no script) has only the pid test. Called directly, never in $(...).
lock_orphan() {
  local lock=$1 owner pid epoch script cmd now age
  ORPHAN_WHY=''
  [ -d "$lock" ] || return 1
  now=$(date +%s)
  owner=$(cat "$lock/owner" 2>/dev/null)
  if [ -z "$owner" ]; then
    age=$((now - $(file_mtime "$lock" || echo "$now")))
    if [ "$age" -gt "${LOCK_NO_OWNER_AGE:-60}" ]; then
      ORPHAN_WHY="the lock folder has no owner file and is ${age}s old (a run killed while taking it)"
      return 0
    fi
    return 1
  fi
  pid=$(lock_owner_pid "$owner")
  pid_state "$pid"
  case $PID_KIND in
    dead)
      ORPHAN_WHY="the owner's $PID_SAY"
      return 0
      ;;
    alive) ;;
    *) return 1 ;;
  esac
  script=$(lock_owner_field "$owner" script)
  if [ -n "$script" ]; then
    cmd=$(ps -ww -p "$pid" -o command= 2>/dev/null || true)
    if [ -n "$cmd" ] && ! printf '%s' "$cmd" | grep -qF -- "$(basename "$script")"; then
      ORPHAN_WHY="pid $pid is alive but its command line ($cmd) does not name $(basename "$script"): the pid was reused"
      return 0
    fi
  fi
  epoch=$(lock_owner_field "$owner" epoch)
  if [ -n "$epoch" ] && [ $((now - epoch)) -gt "${LOCK_MAX_AGE:-10800}" ]; then
    ORPHAN_WHY="the owner started more than $(( ${LOCK_MAX_AGE:-10800} / 3600 )) hours ago and pid $pid is still alive, so it is hung: it is not stopped here, stop it yourself"
    return 0
  fi
  return 1
}

# lock_clear <lock folder> <owner text judged an orphan>: removes it, by renaming it aside first (atomic: of two waiters
# only one wins). Returns 1, leaving the lock as it was, when what was renamed is not the owner judged.
lock_clear() {
  local lock=$1 judged=$2 aside seen
  aside="$lock.orphan.$$"
  mv "$lock" "$aside" 2>/dev/null || return 1
  seen=$(cat "$aside/owner" 2>/dev/null || true)
  if [ "$seen" != "$judged" ]; then
    if ! mv "$aside" "$lock" 2>/dev/null; then
      rm -f "$aside/owner"
      rmdir "$aside" 2>/dev/null || true
    fi
    return 1
  fi
  rm -f "$aside/owner"
  rmdir "$aside" 2>/dev/null || true
  return 0
}

# one_off_lock [lock folder]: the one-off's lock, held until its EXIT. Needs ONE_OFF_ID (eight hex characters) in the
# script; the folder is the parameter, else GATE_LOCK, else <credo root>/.gate-lock. A lock whose owner's pid is
# GATE_HOLDER is the caller's: not taken again, nothing to release. An orphan is cleared with one logged line naming
# its owner. A live holder (and a full run's .full-run-lock, GATE_RUN_LOCK) is waited for: before waiting the bound
# and the clock time it ends, then a line every ONE_OFF_LOCK_POLL seconds (30); after ONE_OFF_LOCK_WAIT seconds
# (1800) it returns 2, taking nothing. On success it exports GATE_HOLDER=<pid> and sets the EXIT trap (and the
# signal traps that reach it) to one_off_unlock, unless log_start's on_exit is already the EXIT trap (then the script's
# cleanup_extra calls one_off_unlock). With ONE_OFF_NOW=yes it says in one line what is held, takes, waits for and
# clears nothing, exports no GATE_HOLDER and returns 0. Use: one_off_lock || exit $?
ONE_OFF_HELD=no ONE_OFF_LOCK_PATH=''
ONE_OFF_TEST_HELD=no ONE_OFF_TEST_PATH='' ONE_OFF_TEST_INODE=''

# one_off_traps: the EXIT trap (and the signals that reach it) for a one-off; a script that called log_start has lib.sh's
# on_exit as its EXIT trap, which calls cleanup_extra: it defines cleanup_extra() { one_off_unlock; } and the traps stay
one_off_traps() {
  if [ -z "$(trap -p EXIT)" ]; then
    trap one_off_unlock EXIT
    trap 'exit 130' INT
    trap 'exit 143' TERM
    trap 'exit 129' HUP
  fi
}

one_off_lock() {
  local root lock runlock owner start now waited limit poll say='' held announced=no
  root=$(dirname "$(git -C "$REPO_DIR" rev-parse --path-format=absolute --git-common-dir)")
  lock=${1:-${GATE_LOCK:-$root/.gate-lock}}
  runlock=${GATE_RUN_LOCK:-$root/.full-run-lock}
  limit=${ONE_OFF_LOCK_WAIT:-1800}
  poll=${ONE_OFF_LOCK_POLL:-30}
  case ${ONE_OFF_ID:-} in
    [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]) ;;
    *)
      echo "== refused: ONE_OFF_ID is not set to eight hex characters"
      return 2
      ;;
  esac
  export ONE_OFF_ID # the runners it starts (ops/logged.sh) name it on their beats
  echo "== one-off $ONE_OFF_ID started $(date '+%Y-%m-%d %H:%M:%S')"
  owner=$(cat "$lock/owner" 2>/dev/null || true)
  if [ -n "${GATE_HOLDER:-}" ] && [ "$(lock_owner_pid "$owner")" = "$GATE_HOLDER" ]; then
    echo "== lock $lock: not taken, held by the calling run (pid $GATE_HOLDER)"
    return 0
  fi
  if [ "${ONE_OFF_NOW:-}" = yes ]; then
    if [ -e "$lock" ]; then
      owner=$(cat "$lock/owner" 2>/dev/null || true)
      say="lock $lock is held by: ${owner:-owner unknown}"
    fi
    if [ -e "$runlock" ]; then
      owner=$(cat "$runlock/owner" 2>/dev/null || true)
      say="${say:+$say; }a full run holds $runlock: ${owner:-owner unknown}"
    fi
    echo "== not waiting (--now): ${say:-nothing holds $lock or $runlock}; another run may be going on beside this one"
    one_off_traps
    return 0
  fi
  start=$(date +%s)
  while :; do
    if [ ! -e "$runlock" ] && mkdir "$lock" 2>/dev/null; then
      lock_owner_line "$ONE_OFF_ID" "$(cd "$(dirname "$0")" && pwd)/$(basename "$0")" "${ONE_OFF_LOG:-none}" >"$lock/owner"
      ONE_OFF_HELD=yes ONE_OFF_LOCK_PATH=$lock
      export GATE_HOLDER=$$
      one_off_traps
      echo "== lock $lock taken by $ONE_OFF_ID (pid $$) at $(date '+%H:%M:%S')"
      return 0
    fi
    if [ -e "$runlock" ]; then
      held=$runlock
      owner=$(cat "$runlock/owner" 2>/dev/null || true)
      say="a full run holds $runlock: ${owner:-owner unknown}"
    else
      held=$lock
      owner=$(cat "$lock/owner" 2>/dev/null || true)
      if lock_orphan "$lock"; then
        echo "== old lock cleared: $ORPHAN_WHY; its owner was: ${owner:-no owner file}"
        if lock_clear "$lock" "$owner"; then continue; fi
        echo "== the old lock changed hands while it was being cleared; looking again"
        continue
      fi
      say="lock $lock is held by: ${owner:-owner unknown}"
    fi
    now=$(date +%s)
    waited=$((now - start))
    if [ "$waited" -ge "$limit" ]; then
      echo "== refused: gave up after ${waited}s waiting for $held ($say). Nothing was run. A live holder is never cleared: wait for it, then run this again"
      return 2
    fi
    if [ "$announced" = no ]; then
      announced=yes
      echo "== waiting: $say; it may wait up to ${limit}s, until $(clock $((start + limit))), a line every ${poll}s"
    else
      echo "== waiting ${waited}s so far: $say ($(date '+%H:%M:%S'))"
    fi
    sleep "$poll"
  done
}

# lock_age <folder>: how long ago it was made, in words
lock_age() {
  local made s
  made=$(file_mtime "$1") || made=''
  if [ -z "$made" ]; then
    echo "an unknown time"
    return 0
  fi
  s=$(($(date +%s) - made))
  printf '%dm%02ds\n' $((s / 60)) $((s % 60))
}

# file_inode <path>: GNU stat, then BSD's, as file_mtime
file_inode() { stat -c %i "$1" 2>/dev/null || stat -f %i "$1" 2>/dev/null; }

# one_off_test_lock [lock folder]: the lock of long test runs that every project on this Mac shares, a bare folder made
# with mkdir (the parameter, else ONE_OFF_TEST_LOCK, else /tmp/claude-<uid>/test-run.lock), held until the one-off's EXIT
# (one_off_unlock). Other projects' runs write no owner in it, so none is read or written and no orphan is cleared: a
# held folder is waited for, the bound and the clock time it ends said first, then a line every ONE_OFF_LOCK_POLL seconds
# (30); after ONE_OFF_LOCK_WAIT seconds (1800) it returns 2, naming the folder and its age. Only the folder it made is
# removed. ONE_OFF_NOW=yes: one line, nothing taken. A script that takes both locks takes one_off_lock first.
# Use: one_off_test_lock || exit $?
one_off_test_lock() {
  local lock start now waited limit poll announced=no
  lock=${1:-${ONE_OFF_TEST_LOCK:-/tmp/claude-$(id -u)/test-run.lock}}
  limit=${ONE_OFF_LOCK_WAIT:-1800}
  poll=${ONE_OFF_LOCK_POLL:-30}
  [ "$ONE_OFF_TEST_HELD" = no ] || return 0
  one_off_traps
  if [ "${ONE_OFF_NOW:-}" = yes ]; then
    if [ -e "$lock" ]; then
      echo "== not waiting (--now): the test lock $lock is held (made $(lock_age "$lock") ago); another run may be going on beside this one"
    else
      echo "== not waiting (--now): nothing holds the test lock $lock; another run may be going on beside this one"
    fi
    return 0
  fi
  if ! mkdir -p "$(dirname "$lock")"; then
    echo "== refused: cannot make $(dirname "$lock"). Nothing was run"
    return 2
  fi
  start=$(date +%s)
  while :; do
    if mkdir "$lock" 2>/dev/null; then
      ONE_OFF_TEST_HELD=yes ONE_OFF_TEST_PATH=$lock ONE_OFF_TEST_INODE=$(file_inode "$lock")
      echo "== test lock $lock taken (pid $$) at $(date '+%H:%M:%S')"
      return 0
    fi
    now=$(date +%s)
    waited=$((now - start))
    if [ "$waited" -ge "$limit" ]; then
      echo "== refused: gave up after ${waited}s waiting for the test lock $lock, made $(lock_age "$lock") ago. Nothing was run. It names no owner and is never cleared here: wait for its run, or if none is going, remove it: rmdir $lock"
      return 2
    fi
    if [ "$announced" = no ]; then
      announced=yes
      echo "== waiting: the test lock $lock is held (made $(lock_age "$lock") ago); it may wait up to ${limit}s, until $(clock $((start + limit))), a line every ${poll}s"
    else
      echo "== waiting ${waited}s so far: the test lock $lock is held ($(date '+%H:%M:%S'))"
    fi
    sleep "$poll"
  done
}

# one_off_test_unlock: removes the test lock only while it is the folder this one-off made
one_off_test_unlock() {
  [ "$ONE_OFF_TEST_HELD" = yes ] || return 0
  ONE_OFF_TEST_HELD=no
  if [ "$(file_inode "$ONE_OFF_TEST_PATH")" != "$ONE_OFF_TEST_INODE" ]; then
    echo "== the test lock $ONE_OFF_TEST_PATH is no longer the folder this one-off made: left alone"
  elif rmdir "$ONE_OFF_TEST_PATH" 2>/dev/null; then
    echo "== test lock $ONE_OFF_TEST_PATH released $(date '+%H:%M:%S'): lock free at the end: yes"
  else
    echo "== test lock $ONE_OFF_TEST_PATH could not be removed: lock free at the end: NO"
  fi
}

# one_off_unlock: the EXIT trap, for both locks. Removes the one-off lock only while its owner is this one-off's id;
# another's is left alone and said. A script's own last cleanup goes in a function one_off_cleanup, which this calls first.
one_off_unlock() {
  if declare -F one_off_cleanup >/dev/null; then one_off_cleanup || true; fi
  one_off_test_unlock
  [ "$ONE_OFF_HELD" = yes ] || return 0
  ONE_OFF_HELD=no
  if lock_release_mine "$ONE_OFF_LOCK_PATH" "$ONE_OFF_ID"; then
    if [ -d "$ONE_OFF_LOCK_PATH" ]; then
      echo "== lock $ONE_OFF_LOCK_PATH released $(date '+%H:%M:%S') but still present: lock free at the end: NO"
    else
      echo "== lock $ONE_OFF_LOCK_PATH released $(date '+%H:%M:%S'): lock free at the end: yes"
    fi
  else
    echo "== lock $ONE_OFF_LOCK_PATH is no longer this one-off's (owner: ${LOCK_RELEASE_OWNER:-none}): left alone"
  fi
}

# tunnel_hold <seconds>: asks the open connection every <seconds> whether it is still up, and dies
# naming the drop when it is not. The sleep runs apart from the log's pipe and is waited on, so a
# signal ends the wait at once and on_exit runs.
tunnel_hold() {
  while ssh -S "$WORK/cm" -O check -o LogLevel=ERROR "$BOX_USER@$BOX_ID" >/dev/null 2>&1; do
    sleep "$1" >/dev/null 2>&1 &
    wait $!
  done
  die "the tunnel dropped (the endpoint's hour, a reboot of the box, or the network): run it again"
}

# The records disk's mount on the box: the path c-storage's state directory resolves to (a dynamic
# user's /var/lib/c-storage is a link to it), where ops/c-storage.service waits for the mount.
RECORDS_MOUNT=/var/lib/private/c-storage

# box_resources → MEM_MB (available), SWAP_MB (total) and DISK_MB (free on /), and RECORDS_MB (free on
# the records disk beside it, -1 when that disk is not mounted), logged
MEM_MB=0
SWAP_MB=0
DISK_MB=0
RECORDS_MB=-1
box_resources() {
  local r
  r=$(
    box sudo bash -s "$RECORDS_MOUNT" <<'REMOTE'
awk '/^MemAvailable:/{m=int($2/1024)} /^SwapTotal:/{s=int($2/1024)} END{printf "%d %d ", m, s}' /proc/meminfo
df -Pm / | awk 'NR==2{printf "%s ", $4}'
if mountpoint -q "$1"; then df -Pm "$1" | awk 'NR==2{print $4}'; else echo -1; fi
REMOTE
  )
  read -r MEM_MB SWAP_MB DISK_MB RECORDS_MB <<<"$r"
  RECORDS_MB=${RECORDS_MB:--1}
  if [ "$RECORDS_MB" = -1 ]; then
    echo "box: memory $MEM_MB MiB available, swap $SWAP_MB MiB, disk $DISK_MB MiB free, no records disk mounted"
  else
    echo "box: memory $MEM_MB MiB available, swap $SWAP_MB MiB, disk $DISK_MB MiB free, records disk $RECORDS_MB MiB free"
  fi
}

# litestream_pin → LITESTREAM_VERSION and LITESTREAM_ARM64_SHA256, from the pin's one home (the tests point
# LITESTREAM_PIN at a pin of their own)
litestream_pin() {
  # shellcheck source=litestream.pin
  . "${LITESTREAM_PIN:-$OPS_DIR/litestream.pin}"
  [[ "${LITESTREAM_VERSION:-}" =~ ^[0-9]+[.][0-9]+[.][0-9]+$ ]] || die "ops/litestream.pin names no version"
  [[ "${LITESTREAM_ARM64_SHA256:-}" =~ ^[0-9a-f]{64}$ ]] || die "ops/litestream.pin holds no SHA-256 for the arm64 archive (a FILL marker is not a sum)"
}

# litestream_binary <out file> → Litestream's arm64 binary at <out file>, taken from the pinned archive
# alone. LITESTREAM_ARCHIVE names an archive already fetched (the deploy job's); otherwise it is fetched
# from the release. Either way its SHA-256 must be the pin's, or nothing is unpacked.
litestream_binary() {
  local archive=${LITESTREAM_ARCHIVE:-} got
  litestream_pin
  if [ -z "$archive" ]; then
    archive=$WORK/litestream.tar.gz
    curl -fsSL -o "$archive" "https://github.com/benbjohnson/litestream/releases/download/v$LITESTREAM_VERSION/litestream-$LITESTREAM_VERSION-linux-arm64.tar.gz" ||
      die "Litestream $LITESTREAM_VERSION could not be fetched"
  fi
  [ -f "$archive" ] || die "LITESTREAM_ARCHIVE $archive does not exist"
  got=$(shasum -a 256 "$archive" | cut -d' ' -f1)
  [ "$got" = "$LITESTREAM_ARM64_SHA256" ] || die "the Litestream archive is $got, the pin says $LITESTREAM_ARM64_SHA256: nothing unpacked"
  mkdir -p "$WORK/litestream"
  tar -xzf "$archive" -C "$WORK/litestream" litestream
  [ -f "$WORK/litestream/litestream" ] || die "the pinned archive holds no litestream binary"
  cp "$WORK/litestream/litestream" "$1"
}

# copy_status → c-storage's GET /api/status, read on the box: the internal key goes from its file into curl's
# config on stdin and never leaves the box. The first word tells the stand-ins apart.
copy_status() {
  box sudo bash -s -- status "$BOX_PORT" "$BOX_LISTEN_ADDR" <<'REMOTE'
set -euo pipefail
. /etc/c-storage/keys.env
printf 'header = "X-Internal-Access-Key: %s"\n' "$INTERNAL_ACCESS_KEY" |
  curl -fsS -m 5 -K - "http://$3:$2/api/status"
REMOTE
}

# store_holdings → what the box's records hold of companies, read on the box through the BFF's own service (its code and key
# from /etc/c-storage/bff.env and the internal key from keys.env, which go into curl's config on stdin and never leave the box; no key or record is printed).
# Prints `none` (no company, none being deleted and no waiting sign-up; also a box whose BFF service was never made) or
# `holds: <what>`; a read that fails exits non-zero, which a caller counts as holding. The index keys are shared/src/records.ts's:
# `client.`, `client-deletion.` and `sign-up.`.
store_holdings() {
  box sudo bash -s -- "$BOX_PORT" "$BOX_LISTEN_ADDR" <<'REMOTE'
set -euo pipefail
f=/etc/c-storage/bff.env
if [ ! -e "$f" ]; then
  echo "none"
  exit 0
fi
. "$f"
. /etc/c-storage/keys.env
held=''
for pair in "client.:a company" "client-deletion.:a company being deleted" "sign-up.:a waiting sign-up"; do
  body=$(printf 'header = "X-Internal-Access-Key: %s"\nheader = "x-access-key: %s"\n' "$INTERNAL_ACCESS_KEY" "$SERVICE_ACCESS_KEY" |
    curl -fsS -m 10 -K - --get --data-urlencode "prefix=${pair%%:*}" "http://$2:$1/api/records/$SERVICE_CODE")
  case $body in
    *'"key"'*) held="${held:+$held, }${pair#*:}" ;;
  esac
done
if [ -n "$held" ]; then echo "holds: $held"; else echo "none"; fi
REMOTE
}

# copy_problems <status json> <listing json: [{Key, LastModified}] or null> <now, epoch seconds> → one line for
# each fault of the copy, nothing when it is sound: the records disk below its floor, no copy at all, the newest
# copy behind the last write by over COPY_LAG_S, or not holding a write older than COPY_LAG_S by $now (newer than the
# newest copy by over COPY_SLACK_S: one line for either, never two), no full copy, the newest full copy older than COPY_FULL_MAX_S. The newest full copy is the one with the largest
# key (the largest <min>-<max> name, which is TXID order, as Litestream's own restore picks); its age is that object's
# LastModified, S3's time of the upload of that snapshot, which is when the full copy was made. The listing goes to jq on
# stdin: it grows with the bucket and one argument may not pass 128 KiB on Linux.
copy_problems() {
  printf '%s' "$2" | jq -nr --argjson st "$1" --argjson now "$3" --argjson lag "$COPY_LAG_S" \
    --argjson slack "$COPY_SLACK_S" --argjson fullmax "$COPY_FULL_MAX_S" --argjson floor "$((FLOOR_RECORDS_MB * 1048576))" --arg full "$COPY_FULL_PREFIX" '
    def epoch: sub("\\.[0-9]+"; "") | sub("\\+00:00$"; "Z") | fromdateiso8601;
    (input // []) as $objs
    | ($objs | map(.LastModified | epoch) | max) as $newest
    | ($objs | map(select(.Key | startswith($full))) | sort_by(.Key) | last | if . == null then null else .LastModified | epoch end) as $fullest
    | ($st.lastWriteAt | if . == null then null else epoch end) as $write
    | (if $st.freeBytes < $floor then "the records disk has \($st.freeBytes / 1048576 | floor) MiB free, below the floor of \($floor / 1048576) MiB" else empty end),
      (if $newest == null then "the bucket holds no copy of the records" else empty end),
      (if $write != null and $newest != null and ($write - $newest) > $lag then "the newest copy lags the last write by \($write - $newest) s, over \($lag) s"
       elif $write != null and $newest != null and ($write - $newest) > $slack and ($now - $write) > $lag then "the last write, \($now - $write) s ago, is not in the copy"
       else empty end),
      (if $fullest == null then "the bucket holds no full copy" else empty end),
      (if $fullest != null and ($now - $fullest) > $fullmax then "the newest full copy is \(($now - $fullest) / 86400 | floor) days old, over \($fullmax / 86400) days" else empty end)
  '
}

# copy_lag_read <status json> → yes when the status holds a time of the last write (so copy_problems can read the
# lag), no when it is null: c-storage keeps that time in memory only, so after any restart there is none until
# the next save, and the lag test then has nothing to compare. The check says so rather than call the copy current.
copy_lag_read() {
  jq -nr --argjson st "$1" 'if $st.lastWriteAt == null then "no" else "yes" end'
}

# audit_copy_problems <the first ten characters of the log's newest row's id, or none (no entry yet), or empty (not read)> <listing json:
# [{Key, LastModified}] or null> <now, epoch seconds> → one line for each fault of the activity log's copy, nothing when it
# is sound: the newest entry not read on the box, no copy at all, the newest copy behind the newest entry by over
# COPY_LAG_S, or not holding an entry older than COPY_LAG_S by $now (newer than the newest copy by over COPY_SLACK_S: one
# line for either, never two), no full copy, the newest full copy older than COPY_FULL_MAX_S. The log has no status route,
# so its newest entry's time stands for the last write: the first ten characters of the last row's id, which check.sh reads
# on the box (a ULID's time part, Crockford base 32, milliseconds, minted at the insert; created_at is the caller's own
# action time and may be late or backdated). A restart changes the file and its journal with no entry written and
# Litestream copies nothing until one, so the file's own change would read a lag that is not one. `none` is no lag and no
# fault; an entry older than the newest copy is no lag; anything else that is not ten such characters (the first at most 7,
# the time being 48 bits) is the first fault, never a silent green. The records' reading is copy_problems; the limits are the same two,
# and the newest full copy is read as it is there (the largest key under LOG_COPY_FULL_PREFIX). The listing goes to jq on stdin.
audit_copy_problems() {
  printf '%s' "$2" | jq -nr --arg entry "$1" --argjson now "$3" --argjson lag "$COPY_LAG_S" \
    --argjson slack "$COPY_SLACK_S" --argjson fullmax "$COPY_FULL_MAX_S" --arg full "$LOG_COPY_FULL_PREFIX" '
    def epoch: sub("\\.[0-9]+"; "") | sub("\\+00:00$"; "Z") | fromdateiso8601;
    (input // []) as $objs
    | ($objs | map(.LastModified | epoch) | max) as $newest
    | ($objs | map(select(.Key | startswith($full))) | sort_by(.Key) | last | if . == null then null else .LastModified | epoch end) as $fullest
    | ($entry | if . == "none" then "none" elif test("^[0-7][0-9A-HJKMNP-TV-Z]{9}$") then (reduce split("")[] as $c (0; . * 32 + ("0123456789ABCDEFGHJKMNPQRSTVWXYZ" | index($c))) / 1000 | floor) else null end) as $write
    | (if $write == null then "the activity log'"'"'s newest entry could not be read on the box" else empty end),
      (if $newest == null then "the bucket holds no copy of the activity log" else empty end),
      (if ($write | type) == "number" and $newest != null and ($write - $newest) > $lag then "the newest copy of the activity log lags its newest entry by \($write - $newest) s, over \($lag) s"
       elif ($write | type) == "number" and $newest != null and ($write - $newest) > $slack and ($now - $write) > $lag then "the activity log'"'"'s last entry, \($now - $write) s ago, is not in the copy"
       else empty end),
      (if $fullest == null then "the bucket holds no full copy of the activity log" else empty end),
      (if $fullest != null and ($now - $fullest) > $fullmax then "the newest full copy of the activity log is \(($now - $fullest) / 86400 | floor) days old, over \($fullmax / 86400) days" else empty end)
  '
}

# box_restore_log <time or -> <stamp> <new|blank> → the activity log's file restored from its copy, on the box, with the
# box's own role, by the log's own Litestream and address (the unit's files; on a box no release has finished on, the
# release's .new files, which it sends before it stops). `new` writes restored-<stamp>.db beside the live file and
# touches nothing live; `blank` is the way back after a lost box, before the log's first start: it refuses a running log
# and a folder that already holds the file, and restores onto audit-backbone.db itself, owned as its folder is (the
# unit's user's where the folder is kept, which systemd would not re-own at the start). Either way the restored file is
# then read, read-only, for its count of entries and its newest entry's time, with the box's python3 or sqlite3.
# Prints restored=<file>, entries=<n> and newest=<time>; the count reads "not read" where the box has neither tool.
box_restore_log() {
  box sudo bash -s -- log "$LOG_DB_DIR" "$1" "$2" "$3" <<'REMOTE'
set -euo pipefail
dir=$2 at=$3 stamp=$4 where=$5
db=$dir/audit-backbone.db
envf=/etc/audit-backbone/copy.env
bin=/opt/audit-backbone/litestream
if [ ! -e "$envf" ]; then envf=/opt/audit-backbone/copy.env.new; fi
if [ ! -x "$bin" ]; then bin=/opt/audit-backbone/litestream.new; fi
[ -e "$envf" ] && [ -e "$bin" ] || { echo "no copy address or Litestream for the log on this box, installed or sent: run a release first (it sends them before it stops at an empty log folder)" >&2; exit 1; }
if [ ! -x "$bin" ]; then chmod 0755 "$bin"; fi
if [ "$where" = blank ]; then
  if systemctl is-active --quiet audit-backbone; then echo "the activity log is running: a restore onto an empty folder runs before its first start" >&2; exit 1; fi
  [ ! -e "$db" ] && [ ! -e "$db-wal" ] && [ ! -e "$db-shm" ] || { echo "the log's folder already holds audit-backbone.db (or its -wal or -shm): this restore is for a folder without one" >&2; exit 1; }
  install -d -m 0700 "$dir"
  target=$db
else
  [ -d "$dir" ] || { echo "the log's folder $dir is not there: restore onto an empty folder (--onto-blank) instead" >&2; exit 1; }
  # The restore writes a second whole file onto the disk the live log writes to: it must leave room, or the live
  # writes fail. Under twice the live file (and its journal) free, nothing is written.
  used=0
  for f in "$db" "$db-wal"; do
    if [ -e "$f" ]; then used=$((used + $(du -sk "$f" | cut -f1))); fi
  done
  free=$(df -Pk "$dir" | awk 'NR==2{print $4}')
  if [ "$free" -lt $((used * 2)) ]; then
    echo "the disk has $((free / 1024)) MiB free, under twice the live log's $((used / 1024)) MiB: nothing was written" >&2
    exit 1
  fi
  target=$dir/restored-$stamp.db
fi
set -a
. "$envf"
set +a
args=(-o "$target")
if [ "$at" != - ]; then args+=(-timestamp "$at"); fi
"$bin" restore "${args[@]}" "$COPY_URL"
[ -s "$target" ] || { echo "the restore wrote no file" >&2; exit 1; }
chmod 600 "$target"
if [ "$where" = blank ]; then
  # The restore runs as root. The unit's user is dynamic and its state folder is the user's once a first start has made
  # it: systemd re-owns a state folder's contents at a start only when the folder's own owner is not the user's, so a
  # root-owned file inside a kept folder stays root's and the unit cannot open it. The file (and any companion) takes
  # its folder's owner: root's in a folder just made (systemd then re-owns it), the user's in a kept one.
  for f in "$target" "$target-wal" "$target-shm"; do
    if [ -e "$f" ]; then chown -h --reference="$dir" "$f"; fi
  done
elif [ -e "$db" ]; then
  chown --reference="$db" "$target"
fi
echo "restored=$target"
counted=''
if command -v python3 >/dev/null 2>&1; then
  counted=$(python3 -I -c '
import sqlite3, sys
c = sqlite3.connect("file:" + sys.argv[1] + "?immutable=1", uri=True)
n, t = c.execute("select count(*), max(created_at) from activities").fetchone()
print(n, t if t else "none")
' "$target" 2>/dev/null) || counted=''
elif command -v sqlite3 >/dev/null 2>&1; then
  counted=$(sqlite3 -readonly "$target" 'select count(*) || " " || coalesce(max(created_at), "none") from activities' 2>/dev/null) || counted=''
fi
if [ -n "$counted" ]; then
  echo "entries=${counted%% *}"
  echo "newest=${counted#* }"
else
  echo "entries=not read"
  echo "newest=not read"
fi
REMOTE
}

# box_restore_blank <time or -> <records disk id> → the one path onto a records disk that holds no c-storage.db:
# on the box, a disk with no filesystem is formatted, the disk is mounted at the records path, and the newest
# copy (or the copy as of <time>) is restored onto c-storage.db there, before c-storage ever starts. It refuses
# when c-storage is running, when the disk holds a filesystem other than XFS, and when it already holds a
# c-storage.db. Prints restored=<the file>.
box_restore_blank() {
  box sudo bash -s -- blank "$RECORDS_MOUNT" "$1" "$2" <<'REMOTE'
set -euo pipefail
mount=$2 at=$3 vol=${4//-/}
dev=/dev/disk/by-id/nvme-Amazon_Elastic_Block_Store_$vol
[ -e "$dev" ] || { echo "the records disk $vol is not attached to this box" >&2; exit 3; }
if systemctl is-active --quiet c-storage; then echo "c-storage is running: a blank-disk restore runs before it starts" >&2; exit 1; fi
install -d -m 0700 /var/lib/private "$mount"
if ! mountpoint -q "$mount"; then
  type=$(blkid -o value -s TYPE "$dev" || true)
  [ -z "$type" ] || [ "$type" = xfs ] || { echo "the records disk holds a $type filesystem, not the XFS this restore makes or mounts" >&2; exit 1; }
  if [ -z "$type" ]; then mkfs.xfs -q "$dev"; echo "records disk: formatted"; fi
  uuid=$(blkid -o value -s UUID "$dev")
  grep -q "^UUID=$uuid $mount " /etc/fstab || { { grep -v " $mount " /etc/fstab || true; echo "UUID=$uuid $mount xfs defaults,nofail 0 2"; } >/etc/fstab.new && mv /etc/fstab.new /etc/fstab; }
  systemctl daemon-reload
  mount "$mount"
fi
mountpoint -q "$mount" || { echo "the records disk is not mounted at $mount" >&2; exit 1; }
[ ! -e "$mount/c-storage.db" ] && [ ! -e "$mount/c-storage.db-wal" ] && [ ! -e "$mount/c-storage.db-shm" ] || { echo "the records disk already holds c-storage.db (or its -wal or -shm): this restore is for a disk without one" >&2; exit 1; }
# On a replacement box no release has finished, so the address and the binary are still the release's .new files
# (it sends them, then stops at the records step that refuses): fall back to them.
envf=/etc/c-storage/copy.env
bin=/opt/c-storage/litestream
if [ ! -e "$envf" ]; then envf=/opt/c-storage/copy.env.new; fi
if [ ! -x "$bin" ]; then bin=/opt/c-storage/litestream.new; chmod 0755 "$bin"; fi
[ -e "$envf" ] && [ -x "$bin" ] || { echo "no copy address or Litestream on this box, installed or sent: run a release first (it stops at the records disk, after sending them)" >&2; exit 1; }
set -a
. "$envf"
set +a
args=(-o "$mount/c-storage.db")
if [ "$at" != - ]; then args+=(-timestamp "$at"); fi
"$bin" restore "${args[@]}" "$COPY_URL"
[ -s "$mount/c-storage.db" ] || { echo "the restore wrote no file" >&2; exit 1; }
chmod 600 "$mount/c-storage.db"
# as the log's restore: the file and its companions take the owner of the records folder (the disk's root), so a kept
# folder that is the unit's user's does not leave a root-owned file that systemd's start would not re-own
for f in "$mount/c-storage.db" "$mount/c-storage.db-wal" "$mount/c-storage.db-shm"; do
  if [ -e "$f" ]; then chown -h --reference="$mount" "$f"; fi
done
echo "restored=$mount/c-storage.db"
REMOTE
}

# box_restore <time or -> <1 to put it onto the live file, else 0> <stamp> → restores the records from the copy
# on the box, with its role's credentials. By default to a new file beside the live one and nothing live touched;
# onto the live file, c-storage is stopped, the live file and its companions are moved aside (never deleted) and
# the restored one takes the live path. Prints restored=<the new file> or, onto the live file, aside=<stamp>.
box_restore() {
  box sudo bash -s -- "$RECORDS_MOUNT" "$1" "$2" "$3" "$BOX_LISTEN_ADDR" "$BOX_PORT" <<'REMOTE'
set -euo pipefail
mount=$1 at=$2 live=$3 stamp=$4 addr=$5 port=$6
db=$mount/c-storage.db
new=$mount/restored-$stamp.db
mountpoint -q "$mount" || { echo "the records disk is not mounted at $mount" >&2; exit 1; }
# The restore writes a second whole file onto the disk the live c-storage writes to: it must leave room, or the
# live saves fail. Under twice the live file (and its companions) free, nothing is written.
used=0
for f in "$db" "$db-wal"; do
  if [ -e "$f" ]; then used=$((used + $(du -sk "$f" | cut -f1))); fi
done
free=$(df -Pk "$mount" | awk 'NR==2{print $4}')
if [ "$free" -lt $((used * 2)) ]; then
  echo "the records disk has $((free / 1024)) MiB free, under twice the live file's $((used / 1024)) MiB: nothing was written" >&2
  exit 1
fi
set -a
. /etc/c-storage/copy.env
set +a
args=(-o "$new")
if [ "$at" != - ]; then args+=(-timestamp "$at"); fi
/opt/c-storage/litestream restore "${args[@]}" "$COPY_URL"
[ -s "$new" ] || { echo "the restore wrote no file" >&2; exit 1; }
chmod 600 "$new"
if [ -e "$db" ]; then chown --reference="$db" "$new"; fi
if [ "$live" = 1 ]; then
  systemctl stop c-storage
  for f in "$db" "$db-wal" "$db-shm" "$mount/.c-storage.db-litestream"; do
    if [ -e "$f" ]; then mv "$f" "$f.aside-$stamp"; fi
  done
  mv "$new" "$db"
  systemctl start c-storage
  for _ in $(seq 1 30); do
    if curl -fsS -m 2 -o /dev/null "http://$addr:$port/health"; then echo "answering=yes"; break; fi
    sleep 1
  done
  echo "aside=$stamp"
else
  echo "restored=$new"
fi
REMOTE
}

# box_serve_restored <the restored file> <port> <seconds> → serves a restored file (box_restore's restored-*.db)
# with a second c-storage on the box's loopback at <port>, with the keys the live one reads, and ends it by
# itself after <seconds> (timeout, in its own arguments); box_stop_restored ends it sooner. The live c-storage,
# its file and its port are not touched. Prints serving=<port>.
box_serve_restored() {
  box sudo bash -s -- "$RECORDS_MOUNT" "$1" "$2" "$3" <<'REMOTE'
set -euo pipefail
mount=$1 file=$2 port=$3 secs=$4
case $file in "$mount"/restored-*.db) ;; *) echo "not a restored file: $file" >&2; exit 1 ;; esac
# A case pattern's * also matches a /: the name after the folder holds none, or a name that climbs out of it passes.
case ${file#"$mount"/} in */*) echo "not a restored file: $file" >&2; exit 1 ;; esac
[ -s "$file" ] || { echo "no restored file: $file" >&2; exit 1; }
if [ -e /run/c-storage-restored.pid ] && kill -0 "$(cat /run/c-storage-restored.pid)" 2>/dev/null; then
  echo "a second c-storage is already serving a restored file" >&2
  exit 1
fi
set -a
. /etc/c-storage/keys.env
set +a
PORT=$port LISTEN_ADDR=127.0.0.1 DB_PATH=$file setsid timeout "$secs" /opt/c-storage/c-storage </dev/null >/dev/null 2>&1 &
echo $! >/run/c-storage-restored.pid
for _ in $(seq 1 30); do
  if curl -fsS -m 2 -o /dev/null "http://127.0.0.1:$port/health"; then echo "serving=$port"; exit 0; fi
  sleep 1
done
echo "the second c-storage did not answer" >&2
exit 1
REMOTE
}

# box_stop_restored <the restored file>: ends the second c-storage and removes the restored file it served
# with its companions, whatever state they are in (a stop that finds nothing is quiet).
box_stop_restored() {
  box sudo bash -s -- "$RECORDS_MOUNT" "$1" <<'REMOTE'
mount=$1 file=$2
if [ -e /run/c-storage-restored.pid ]; then
  kill "$(cat /run/c-storage-restored.pid)" 2>/dev/null || true
  rm -f /run/c-storage-restored.pid
fi
# A case pattern's * also matches a /: a name that climbs out of the folder (restored-x/../ and then a live name) removes nothing.
case $file in "$mount"/restored-*.db) case ${file#"$mount"/} in */*) ;; *) rm -f "$file" "$file-wal" "$file-shm" ;; esac ;; esac
REMOTE
}

# box_forward <local port> <box loopback port>: a second forward over the open connection, to the box's loopback
box_forward() {
  ssh -S "$WORK/cm" -O forward -L "127.0.0.1:$1:127.0.0.1:$2" -o LogLevel=ERROR "$BOX_USER@$BOX_ID"
}

# floor_verdict: dies below the free disk, available memory or total swap the box needs to take a release
floor_verdict() {
  [ "$DISK_MB" -ge "$FLOOR_DISK_MB" ] || die "disk: $DISK_MB MiB free, below the floor of $FLOOR_DISK_MB"
  [ "$MEM_MB" -ge "$FLOOR_MEM_MB" ] || die "memory: $MEM_MB MiB available, below the floor of $FLOOR_MEM_MB"
  [ "$SWAP_MB" -ge "$FLOOR_SWAP_MB" ] || die "swap: $SWAP_MB MiB, below the floor of $FLOOR_SWAP_MB"
}

# FLOOR_WAIT_TRIES readings, FLOOR_WAIT_PAUSE seconds apart (3 minutes in all): how long memory below its floor is
# given to settle, as a box that has just woken is still busy. The tests shorten both. Disk and swap never wait.
FLOOR_WAIT_TRIES=${FLOOR_WAIT_TRIES:-12}
FLOOR_WAIT_PAUSE=${FLOOR_WAIT_PAUSE:-15}

# programs_lines: from "<resident KiB> <name>" lines on stdin, the eight largest as "<name> <MiB> MiB", one a line
programs_lines() {
  sort -rn | head -8 | awk '{m = int($1 / 1024); $1 = ""; sub(/^ /, ""); printf "  %s %d MiB\n", $0, m}'
}

# box_programs: the box's eight largest programs by resident memory, names and MiB alone. Only the name is asked of
# the box, never what a program was started with: that can hold a key, and the log is public.
box_programs() {
  box sudo bash -s <<'REMOTE' | programs_lines
ps -eo rss=,comm=
REMOTE
}

# seconds_text <seconds> → 3m00s
seconds_text() {
  printf '%dm%02ds' $(($1 / 60)) $(($1 % 60))
}

# box_floor: reads the box, then stops below the floor. Memory below its floor is read again every
# FLOOR_WAIT_PAUSE seconds, FLOOR_WAIT_TRIES times at most (a box just woken may still be settling) and the release
# goes on as soon as it is enough; never enough, the box's largest programs are named and it stops. Disk and swap
# below their floors stop at once: waiting does not mend them.
box_floor() {
  local waited=0 tries=0 until_epoch until_text
  box_resources
  if [ "$MEM_MB" -lt "$FLOOR_MEM_MB" ] && [ "$DISK_MB" -ge "$FLOOR_DISK_MB" ] && [ "$SWAP_MB" -ge "$FLOOR_SWAP_MB" ]; then
    until_epoch=$(($(date +%s) + FLOOR_WAIT_TRIES * FLOOR_WAIT_PAUSE))
    until_text=$(date -d "@$until_epoch" +%H:%M:%S 2>/dev/null || date -r "$until_epoch" +%H:%M:%S)
    echo "memory: $MEM_MB MiB available, below the floor of $FLOOR_MEM_MB: waiting for it, a reading every ${FLOOR_WAIT_PAUSE}s, up to $(seconds_text $((FLOOR_WAIT_TRIES * FLOOR_WAIT_PAUSE))) (until $until_text)"
    while [ "$MEM_MB" -lt "$FLOOR_MEM_MB" ] && [ "$DISK_MB" -ge "$FLOOR_DISK_MB" ] && [ "$SWAP_MB" -ge "$FLOOR_SWAP_MB" ] &&
      [ "$tries" -lt "$FLOOR_WAIT_TRIES" ]; do
      sleep "$FLOOR_WAIT_PAUSE"
      tries=$((tries + 1))
      waited=$((tries * FLOOR_WAIT_PAUSE))
      box_resources
    done
    if [ "$MEM_MB" -ge "$FLOOR_MEM_MB" ]; then
      echo "memory: $MEM_MB MiB available after $(seconds_text "$waited"), the floor of $FLOOR_MEM_MB is met"
    elif [ "$DISK_MB" -ge "$FLOOR_DISK_MB" ] && [ "$SWAP_MB" -ge "$FLOOR_SWAP_MB" ]; then
      echo "the box's largest programs by resident memory:"
      box_programs || echo "  (the box could not be asked)"
      die "memory: $MEM_MB MiB available, below the floor of $FLOOR_MEM_MB, after waiting $(seconds_text "$waited")"
    fi
  fi
  floor_verdict
}

# keys_sum → the sha256 of the box's keys file, empty if it does not exist yet
keys_sum() {
  box 'sudo sha256sum /etc/c-storage/keys.env 2>/dev/null || true' | cut -d' ' -f1
}

# keys_unchanged <sum before> <sum after>: no release rewrites the keys. The first release makes
# them (nothing before, something after); any later one leaves the file as it was.
keys_unchanged() {
  if [ -z "$1" ] && [ -n "$2" ]; then return 0; fi
  [ -n "$2" ] && [ "$1" = "$2" ] || die "the keys file changed during the release (before: ${1:-none}, after: ${2:-none}): a release never rewrites it"
}

# read_keys: INTERNAL_KEY and ADMIN_KEY from the box's file, masked before anything is printed
INTERNAL_KEY=''
ADMIN_KEY=''
read_keys() {
  local kv
  kv=$(box sudo cat /etc/c-storage/keys.env)
  INTERNAL_KEY=$(printf '%s\n' "$kv" | sed -n 's/^INTERNAL_ACCESS_KEY=//p')
  ADMIN_KEY=$(printf '%s\n' "$kv" | sed -n 's/^X_SUPER_ADMIN_KEY=//p')
  [ -n "$INTERNAL_KEY" ] && [ -n "$ADMIN_KEY" ] || die "the box's keys file holds no keys"
  mask "$INTERNAL_KEY"
  mask "$ADMIN_KEY"
}

# random_hex → 32 random hex characters
random_hex() { head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# port_taken <port>: succeeds when anything listens on 127.0.0.1:<port>. A TCP connect, so a
# listener that speaks no HTTP counts too.
port_taken() {
  (exec 9<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

# refuse_taken_port <port> <what to do>: dies when the port is taken, before anything is opened
refuse_taken_port() {
  if port_taken "$1"; then die "something already answers on 127.0.0.1:$1: $2"; fi
}

# require_ignored <path>: dies unless git ignores the path, since it will hold keys
require_ignored() {
  git -C "$REPO_DIR" check-ignore -q "$1" || die "git does not ignore ${1#"$REPO_DIR"/}: it would hold the keys"
}

# bruno_env_write <file> <local port> <service code> <access key>: the Bruno environment that points
# at the tunnel, with INTERNAL_KEY and ADMIN_KEY from read_keys. Refused unless git ignores the file.
# Written 0600 as a new file, and remembered in BRUNO_ENV_FILE once the ignore check has
# passed, so on_exit removes what this run wrote and a refused write removes nothing. (check.sh also clears its own
# file at the end, whatever wrote it, since each check rewrites it.)
BRUNO_ENV_FILE=''
bruno_env_write() {
  require_ignored "$1"
  BRUNO_ENV_FILE=$1
  rm -f "$1"
  (
    umask 077
    cat >"$1" <<YAML
variables:
  - name: baseUrl
    value: http://127.0.0.1:$2
  - name: internalAccessKey
    value: $INTERNAL_KEY
  - name: superAdminKey
    value: $ADMIN_KEY
  - name: serviceCode
    value: $3
  - name: accessKey
    value: $4
  - name: recordKey
    value: sample-record
YAML
  )
}

bruno_env_remove() {
  if [ -n "$BRUNO_ENV_FILE" ]; then rm -f "$BRUNO_ENV_FILE"; fi
  BRUNO_ENV_FILE=''
}

# health_main_read <local port>: reads /health through the port. HEALTH_BUILD is the commit it names;
# HEALTH_PROBLEM is empty only when that is a commit of origin/main. What runs, not what this run
# shipped: after a superseded release it is the newer commit, still one of main.
HEALTH_BUILD=''
HEALTH_PROBLEM=''
# shellcheck disable=SC2034 # check.sh and tunnel.sh read HEALTH_PROBLEM
health_main_read() {
  local body
  body=$(curl -fsS -m 5 "http://127.0.0.1:$1/health" || true)
  HEALTH_BUILD=$(build_of "$body")
  HEALTH_PROBLEM=''
  if [ -z "$HEALTH_BUILD" ] || [ "$HEALTH_BUILD" = dev ]; then
    HEALTH_PROBLEM="/health names no commit (answered: ${body:-nothing})"
  elif ! git -C "$REPO_DIR" merge-base --is-ancestor "$HEALTH_BUILD" origin/main 2>/dev/null; then
    HEALTH_PROBLEM="/health names $HEALTH_BUILD, which origin/main does not hold"
  fi
}

# superseded <env> <sha> <command that prints /health's body...>: succeeds, saying so, when the build
# <env> runs has <sha> as a strict ancestor: a release never moves an environment backwards. No
# answer, an unstamped build, the same commit, a commit this clone lacks and a commit that does not
# descend from <sha> all fail, and the release goes on.
superseded() {
  local env=$1 sha=$2 running
  shift 2
  running=$(build_of "$("$@" 2>/dev/null || true)")
  [ -n "$running" ] && [ "$running" != "$sha" ] || return 1
  git -C "$REPO_DIR" merge-base --is-ancestor "$sha" "$running" 2>/dev/null || return 1
  echo "superseded: $env runs $running"
}

# BRU_UNSET: the job's credentials, which bru must never hold: Bruno CLI runs third-party code (its
# npm dependencies). The OIDC variables are present in every step of a job that may mint a token.
BRU_UNSET=(-u AWS_ACCESS_KEY_ID -u AWS_SECRET_ACCESS_KEY -u AWS_SESSION_TOKEN -u ACTIONS_ID_TOKEN_REQUEST_TOKEN -u ACTIONS_ID_TOKEN_REQUEST_URL -u ACTIONS_RUNTIME_TOKEN)

# clean <command...>: the command without the job's credentials. Bruno CLI, pnpm's installs and
# builds and the scripts under scripts/ run third-party code (their npm dependencies) beside the role.
clean() {
  env "${BRU_UNSET[@]}" "$@"
}

# build_app <source folder> <commit>: the BFF's bundle and the UI's files, built in the folder, each
# stamped with the commit (CREDO_BUILD), which the Services status page reads back. The install is
# not stamped: it builds nothing of ours.
build_app() {
  (cd "$1" && clean pnpm install --frozen-lockfile && CREDO_BUILD=$2 clean pnpm --filter @credo/bff bundle && CREDO_BUILD=$2 clean pnpm --filter @credo/ui build)
}

# bru_clean <bru arguments...>: bru, without the job's credentials
bru_clean() {
  clean bru "$@"
}

# ridge_cli <arguments...>: scripts/src/ridge-main.ts, the product's own functions (register the BFF's
# service, make the operator, make a client) run against the c-storage the open tunnel reaches. The
# connection comes in the environment the caller sets for this command alone. RIDGE_SCRIPTS_DIR is
# the test's, which has no workspace of its own.
ridge_cli() {
  (cd "${RIDGE_SCRIPTS_DIR:-$REPO_DIR/scripts}" && clean node --import tsx src/ridge-main.ts "$@")
}

# build_of <body> → /health's buildVersion, empty if the body names none
build_of() {
  jq -r '.buildVersion // empty' <<<"$1" 2>/dev/null || true
}

# push_paths <ci.yml>: the paths ci.yml's push trigger checks, one a line, a trailing /** dropped.
#   A negated plain path (`      - "!<plain path>"`, no glob) that follows an entry holding it, as
#   GitHub reads a negative pattern in order, comes out as the git pathspec `:(exclude)<path>`, so a
#   change to that one file is no change a push checks. A negation with no earlier entry
#   holding it, or with a glob, stops the read.
#   Fails closed: under `paths:`, any line that is not `      - "<plain path>"` or
#   `      - "<plain path>/**"` (a blank line apart) dies naming the line, since a line read as
#   nothing would leave a path out of the comparison and let a guarded script run on a tree that differs from `main` (`ops_match_main` reads this list).
push_paths() {
  local out
  out=$(awk '
    /^  push:$/ { on = 1; next }
    on && /^  [a-z_]+:$/ { exit }
    on && /^    paths:$/ { listed = 1; next }
    on && /^    paths/ { print "!" $0; bad = 1; exit }
    on && /^    [a-z_-]+:/ { listed = 0; next }
    on && listed && /^$/ { next }
    on && listed && /^      - "![A-Za-z0-9._\/-]+"$/ {
      orig = $0; gsub(/^      - "!|"$/, ""); ok = 0
      for (i = 1; i <= n; i++) if ($0 == seen[i] || index($0, seen[i] "/") == 1) ok = 1
      if (!ok) { print "!" orig; bad = 1; exit }
      print ":(exclude)" $0; next
    }
    on && listed && /^      - "[A-Za-z0-9._\/-]+(\/\*\*)?"$/ { gsub(/^      - "|"$/, ""); sub(/\/\*\*$/, ""); seen[++n] = $0; print; next }
    on && listed { print "!" $0; bad = 1; exit }
    END { exit bad }
  ' "$1") || die "ci.yml's push trigger holds a line this script cannot read, so the paths a push checks are not known: nothing was written. The line: $(grep -m1 '^!' <<<"$out" | cut -c2-)"
  [ -n "$out" ] || die "found no paths under ci.yml's push trigger: nothing was written"
  printf '%s\n' "$out"
}

# wait_build <sha> <seconds> <command that prints /health's body...>: until /health names the
# commit, or the seconds run out (returns 1, saying what it answered)
wait_build() {
  local want=$1 secs=$2 t=0 body='' got=''
  shift 2
  while :; do
    body=$("$@" 2>/dev/null) || body=''
    got=$(build_of "$body")
    if [ "$got" = "$want" ]; then
      echo "/health names $want"
      return 0
    fi
    if [ "$t" -ge "$secs" ]; then break; fi
    sleep 1
    t=$((t + 1))
  done
  echo "/health answered ${body:-nothing}, wanted buildVersion $want"
  return 1
}

# --- layer four: the BFF, the UI's bucket and the distribution (docs/plans/2026-10-28-ridge-app.md) ---

BFF_NAME=''
BFF_GROUP=''
SUBNET_ID=''
UI_BUCKET=''
# The bucket of the origins list, empty on a stack made before it: the function is then told of none.
ORIGINS_BUCKET=''
# The list's one object in it (bff/src/origins.ts reads it, env.yml lets the function read it).
# shellcheck disable=SC2034 # read by origins.sh and test.sh
ORIGINS_KEY=origins
APP_ADDRESS=''
API_ADDRESS=''
DISTRIBUTION_ID=''

# app_load: the layer-four outputs of STACK_JSON, masked before anything can print them. Fails when
# the stack does not hold layer four yet (the change set of the plan's step 15 is the human's), which
# makes app.sh and the check's new reads skip.
app_load() {
  BFF_NAME=$(out BffName)
  BFF_GROUP=$(out BffGroupId)
  SUBNET_ID=$(out SubnetId)
  UI_BUCKET=$(out UiBucketName)
  ORIGINS_BUCKET=$(out OriginsBucketName)
  APP_ADDRESS=$(out AppAddress)
  API_ADDRESS=$(out ApiAddress)
  # The domain (an output only where the stack names one) and CloudFront's own name: neither is printed
  # in a public log. The app's address above holds the domain whole already; this masks the bare name.
  mask "$(out Domain)" "the domain"
  mask "$(out DistributionName)" "CloudFront's own name"
  # shellcheck disable=SC2034 # app.sh reads it
  DISTRIBUTION_ID=$(out DistributionId)
  [ -n "$BFF_NAME" ] || return 1
  # Both addresses are public in nothing but the human's local log, and in no committed file: the
  # whole address and its host are masked, as well as the bare host the tools print.
  mask "$APP_ADDRESS"
  mask "$(sed -E 's#^https?://##; s#/.*$##' <<<"$APP_ADDRESS")"
  mask "$API_ADDRESS"
  mask "$(sed -E 's#^https?://##; s#/.*$##' <<<"$API_ADDRESS")"
  [ -n "$APP_ADDRESS" ] && [ -n "$UI_BUCKET" ] && [ -n "$SUBNET_ID" ] && [ -n "$BFF_GROUP" ] ||
    die "the stack names the BFF but not the rest of layer four (AppAddress, UiBucketName, SubnetId, BffGroupId)"
}

# bff_env_make: the box's bff.env, made once (the BFF's service code, and a key for it, root's alone), left as it is
# when present
bff_env_make() {
  box sudo bash -s <<'REMOTE'
set -euo pipefail
f=/etc/c-storage/bff.env
if [ -e "$f" ]; then
  echo "bff.env: present, left as it is"
else
  umask 077
  tmp=$(mktemp /etc/c-storage/.bff.XXXXXX)
  printf 'SERVICE_CODE=bff\nSERVICE_ACCESS_KEY=%s\n' "$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')" >"$tmp"
  chown root:root "$tmp"
  chmod 0600 "$tmp"
  mv "$tmp" "$f"
  echo "bff.env: made"
fi
stat -c 'bff.env: mode %a, owner %U' "$f"
REMOTE
}

# bff_env_read: SERVICE_CODE and SERVICE_ACCESS_KEY from the box's bff.env, masked before anything
# is printed
SERVICE_CODE=''
SERVICE_ACCESS_KEY=''
bff_env_read() {
  local kv
  kv=$(box sudo cat /etc/c-storage/bff.env)
  SERVICE_CODE=$(printf '%s\n' "$kv" | sed -n 's/^SERVICE_CODE=//p')
  SERVICE_ACCESS_KEY=$(printf '%s\n' "$kv" | sed -n 's/^SERVICE_ACCESS_KEY=//p')
  [ -n "$SERVICE_CODE" ] && [ -n "$SERVICE_ACCESS_KEY" ] || die "the box's bff.env holds no service"
  mask "$SERVICE_ACCESS_KEY"
}

# STORAGE_BOXES_JSON: the boxes added, as the back end is handed them in STORAGE_BOXES: each name with its address, its
# internal key and the BFF's service key on it. Empty when the stack holds none.
STORAGE_BOXES_JSON=''

# other_boxes_read <env> <local port>: for each box the stack holds beyond the home box, opens it (the home box's
# connection is closed first), makes its bff.env if it has none, reads its keys, makes sure of the BFF's service in its
# c-storage, and adds it to STORAGE_BOXES_JSON; then puts back what the run held of the home box. A box that does not
# answer dies naming it, before anything of the function's is set.
other_boxes_read() {
  local env=$1 port=$2 name registered none='{}'
  local home_id=$BOX_ID home_addr=$BOX_LISTEN_ADDR home_ik=$INTERNAL_KEY home_ak=$ADMIN_KEY home_sc=$SERVICE_CODE home_sk=$SERVICE_ACCESS_KEY
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    box_close
    echo "box $name: opening"
    box_open "$env" "$port" "$name" ||
      die "the box $name does not answer through the endpoint, or 127.0.0.1:$port could not be bound: nothing of the function's was set"
    read_keys
    bff_env_make
    bff_env_read
    registered=$(INTERNAL_ACCESS_KEY=$INTERNAL_KEY X_SUPER_ADMIN_KEY=$ADMIN_KEY SERVICE_CODE=$SERVICE_CODE SERVICE_ACCESS_KEY=$SERVICE_ACCESS_KEY \
      C_STORAGE_URL=http://127.0.0.1:$port ridge_cli register) || die "the BFF's service could not be made sure of on box $name"
    echo "box $name: $registered"
    STORAGE_BOXES_JSON=$(NAME=$name URL=http://$BOX_LISTEN_ADDR:$BOX_PORT IK=$INTERNAL_KEY SK=$SERVICE_ACCESS_KEY \
      jq -c '. + {(env.NAME): {url: env.URL, internalKey: env.IK, serviceKey: env.SK}}' < <(printf '%s\n' "${STORAGE_BOXES_JSON:-$none}"))
  done <<<"$(stack_boxes)"
  box_close
  BOX_NAME=home
  BOX_ID=$home_id BOX_LISTEN_ADDR=$home_addr INTERNAL_KEY=$home_ik ADMIN_KEY=$home_ak SERVICE_CODE=$home_sc SERVICE_ACCESS_KEY=$home_sk
}

# front_door_key_read <the distribution's id>: FRONT_DOOR_KEY from the header the distribution's API origin adds
# (x-front-door-key), masked before anything is printed. The key reaches this shell through a pipe, never a
# command line or a temp file; a stack or a distribution without it is refused by name, never by value.
FRONT_DOOR_KEY=''
front_door_key_read() {
  [ -n "${1:-}" ] || die "the stack names no distribution (its DistributionId output is missing): ops/stack.sh makes it"
  FRONT_DOOR_KEY=$(aws cloudfront get-distribution-config --id "$1" --output json |
    jq -r '[.DistributionConfig.Origins.Items[]? | select(.Id == "api") | .CustomHeaders.Items[]? | select(.HeaderName == "x-front-door-key") | .HeaderValue] | first // empty') ||
    die "the distribution's configuration could not be read"
  [[ $FRONT_DOOR_KEY =~ ^[0-9a-f]{64}$ ]] || {
    FRONT_DOOR_KEY=''
    die "the distribution's API origin carries no x-front-door-key of 64 hex characters: ops/stack.sh makes it"
  }
  mask "$FRONT_DOOR_KEY"
}

# audit_read: AUDIT_URL and AUDIT_KEY, the activity log's address and write key, from the box's own files: the release made
# the key (once) and started the log. A box without the key file is refused by name, before anything is sent; the key is
# masked the moment it is read and reaches the function's settings only through a 0600 file.
AUDIT_URL=''
AUDIT_KEY=''
audit_read() {
  local audit_kv
  AUDIT_URL=http://$BOX_LISTEN_ADDR:$AUDIT_PORT
  audit_kv=$(box sudo cat /etc/audit-backbone/keys.env) || die "the box holds no /etc/audit-backbone/keys.env: ops/release.sh $ENVNAME ships the activity log and makes its key; run it first"
  AUDIT_KEY=$(printf '%s\n' "$audit_kv" | sed -n 's/^ACTIVITY_WRITE_KEY=//p')
  [ -n "$AUDIT_KEY" ] || die "the box's /etc/audit-backbone/keys.env holds no ACTIVITY_WRITE_KEY: ops/release.sh $ENVNAME makes it"
  mask "$AUDIT_KEY"
}

# photo_store_read: PHOTO_STORE_URL, PHOTO_STORE_KEY_ID and PHOTO_STORE_KEY_SECRET, the delivery photos' bucket and its key,
# from the box's photo-store.env (ops/photo-store.sh writes it). All three or none: with no file the function gets none
# and prints that photos are off; a file holding some but not all is refused by name. Each value is masked the moment it is
# read and reaches the function's settings only through a 0600 file.
PHOTO_STORE_URL=''
PHOTO_STORE_KEY_ID=''
PHOTO_STORE_KEY_SECRET=''
PHOTO_STORE_READ=''
photo_store_read() {
  local kv rc=0
  PHOTO_STORE_URL=''
  PHOTO_STORE_KEY_ID=''
  PHOTO_STORE_KEY_SECRET=''
  PHOTO_STORE_READ=1
  # test -e ends 0 when the file is there and 1 when it is not; anything else (ssh's 255, sudo's refusal) is a read that
  # failed, and a deploy that went on would send the function none of the three and wipe them.
  box sudo test -e /etc/c-storage/photo-store.env || rc=$?
  if [ "$rc" = 1 ]; then
    echo "photo-store.env: absent, photos off: no driver can deliver until the file is written (bash ops/photo-store.sh ${ENVNAME:-<env>})"
    return 0
  fi
  [ "$rc" = 0 ] || die "the box could not be asked whether photo-store.env is there (exit $rc): nothing was changed, so the function keeps its three settings"
  kv=$(box sudo cat /etc/c-storage/photo-store.env) || die "the box's photo-store.env could not be read"
  PHOTO_STORE_URL=$(printf '%s\n' "$kv" | sed -n 's/^PHOTO_STORE_URL=//p')
  PHOTO_STORE_KEY_ID=$(printf '%s\n' "$kv" | sed -n 's/^PHOTO_STORE_KEY_ID=//p')
  PHOTO_STORE_KEY_SECRET=$(printf '%s\n' "$kv" | sed -n 's/^PHOTO_STORE_KEY_SECRET=//p')
  [ -n "$PHOTO_STORE_URL" ] && [ -n "$PHOTO_STORE_KEY_ID" ] && [ -n "$PHOTO_STORE_KEY_SECRET" ] ||
    die "the box's photo-store.env holds not all three of PHOTO_STORE_URL, PHOTO_STORE_KEY_ID and PHOTO_STORE_KEY_SECRET: ops/photo-store.sh writes all three"
  mask "$PHOTO_STORE_URL"
  mask "$PHOTO_STORE_KEY_ID"
  mask "$PHOTO_STORE_KEY_SECRET"
  echo "photo-store.env: read, photos on"
}

# bff_vpc → the function's VPC settings, sent with every settings call: the deploy role may change settings
# only when it names the subnet and group. BFF_WAIT: the seconds each of the function's updates may take.
BFF_WAIT=120
bff_vpc() {
  printf 'SubnetIds=%s,SecurityGroupIds=%s' "$SUBNET_ID" "$BFF_GROUP"
}

# bff_settings_set <the door's key or keys, comma-separated>: the function's environment, set from the keys
# this run holds (INTERNAL_KEY, SERVICE_CODE, SERVICE_ACCESS_KEY, read from the box) and the one it is given,
# BODY_ENCODING, which body_encoding_of answers for ENVNAME (the Lambda refuses to start without it named), and
# ENV_NAME, the environment's own name (fjord), the first part of every photo's key (the Lambda refuses to start without it).
# The deploy and a key run write it alike. The environment goes in from a 0600 file, never a command line;
# the file is deleted at once, then the update is waited for. APP_ORIGIN is the app's own address, which every
# passkey is checked against: CloudFront's name, kept for good.
bff_settings_set() {
  # a settings call replaces the whole environment, so the log's address and key go in each time: the caller read them first
  [ -n "$AUDIT_KEY" ] || die "bff_settings_set: audit_read first"
  # and the photo store's three, or a call that never read them would wipe them
  [ -n "$PHOTO_STORE_READ" ] || die "bff_settings_set: photo_store_read first"
  local encoding
  encoding=$(body_encoding_of "${ENVNAME:?bff_settings_set needs ENVNAME}") || exit 1
  # the name goes into every photo's key as it is, so it is the BFF's own form: a lowercase word, hyphens inside it
  [[ $ENVNAME =~ ^[a-z][a-z0-9-]{0,30}$ ]] || die "ENV_NAME must be a lowercase word of at most 31 letters, digits and hyphens, not '$ENVNAME'"
  (
    umask 077
    # STORAGE_BOXES goes in only when the stack holds boxes beyond the home box (other_boxes_read made it), and
    # ORIGINS_BUCKET only when the stack holds the list's bucket (app_load); without them the environment is the ten
    # variables it always was.
    ORIGINS_BUCKET=${ORIGINS_BUCKET:-} STORAGE_BOXES=${STORAGE_BOXES_JSON:-} INTERNAL_ACCESS_KEY=$INTERNAL_KEY SERVICE_CODE=$SERVICE_CODE SERVICE_ACCESS_KEY=$SERVICE_ACCESS_KEY C_STORAGE_URL=http://$BOX_LISTEN_ADDR:$BOX_PORT APP_ORIGIN=${APP_ADDRESS%/} FRONT_DOOR_KEYS=$1 AUDIT_URL=$AUDIT_URL AUDIT_KEY=$AUDIT_KEY BODY_ENCODING=$encoding ENV_NAME=$ENVNAME \
      PHOTO_STORE_URL=${PHOTO_STORE_URL:-} PHOTO_STORE_KEY_ID=${PHOTO_STORE_KEY_ID:-} PHOTO_STORE_KEY_SECRET=${PHOTO_STORE_KEY_SECRET:-} \
      jq -n '{Variables: ({C_STORAGE_URL: env.C_STORAGE_URL, INTERNAL_ACCESS_KEY: env.INTERNAL_ACCESS_KEY, SERVICE_CODE: env.SERVICE_CODE, SERVICE_ACCESS_KEY: env.SERVICE_ACCESS_KEY, APP_ORIGIN: env.APP_ORIGIN, FRONT_DOOR_KEYS: env.FRONT_DOOR_KEYS, AUDIT_URL: env.AUDIT_URL, AUDIT_KEY: env.AUDIT_KEY, BODY_ENCODING: env.BODY_ENCODING, ENV_NAME: env.ENV_NAME} + (if env.ORIGINS_BUCKET != "" then {ORIGINS_BUCKET: env.ORIGINS_BUCKET} else {} end) + (if env.STORAGE_BOXES != "" then {STORAGE_BOXES: env.STORAGE_BOXES} else {} end) + (if env.PHOTO_STORE_URL != "" then {PHOTO_STORE_URL: env.PHOTO_STORE_URL, PHOTO_STORE_KEY_ID: env.PHOTO_STORE_KEY_ID, PHOTO_STORE_KEY_SECRET: env.PHOTO_STORE_KEY_SECRET} else {} end))}' \
      >"$WORK/bff-env.json"
  )
  aws lambda update-function-configuration --function-name "$BFF_NAME" \
    --vpc-config "$(bff_vpc)" --environment "file://$WORK/bff-env.json" \
    --query LastUpdateStatus --output text >/dev/null
  rm -f "$WORK/bff-env.json"
  lambda_wait "$BFF_NAME" "$BFF_WAIT"
  # what the function now holds is what edge's calls are read in (keys.sh's last read, the check's)
  if [ "$encoding" = on ]; then EDGE_SEALED=1; else EDGE_SEALED=0; fi
}

# new_key → 64 hex characters from 32 random bytes of the kernel, as the release makes the store's keys
new_key() { head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# box_secret_write <path on the box>: the standard input becomes the file, root's, 0600, by a temporary file
# beside it that is renamed over it. The content travels on the pipe: no command line, here or there, holds it.
box_secret_write() {
  box "sudo sh -c 'umask 077 && cat >\"\$0.tmp\" && chown root:root \"\$0.tmp\" && chmod 0600 \"\$0.tmp\" && mv -f \"\$0.tmp\" \"\$0\"' $1"
}

# store_status <local port> <method> <path> <body or -> [<header line>...]: the status the store answers a call
# through the open tunnel, 000 when it answers none. The header lines (they carry keys) go in a 0600 file for
# curl to read, never on its command line; the body is no secret.
store_status() {
  local port=$1 method=$2 path=$3 body=$4 hdr h
  shift 4
  mkwork
  hdr=$WORK/store.headers
  (
    umask 077
    : >"$hdr"
    for h in "$@"; do printf '%s\n' "$h" >>"$hdr"; done
  )
  if [ "$body" = - ]; then
    curl -sS -m 10 -X "$method" -H "@$hdr" -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port$path" 2>/dev/null || true
  else
    curl -sS -m 10 -X "$method" -H "@$hdr" -H 'content-type: application/json' -d "$body" -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port$path" 2>/dev/null || true
  fi
  rm -f "$hdr"
}

# box_rules_verdict <the box group's IpPermissions> <the endpoint's group ids, JSON> <BffGroup's id, or
# empty before layer four> <c-storage's port> <the activity log's writing port> → yes, or no. Ssh from a
# group of the endpoint, and with layer four c-storage's port and the activity log's writing port from
# BffGroup, each a single tcp port from one group: no address range, list or other group, no other port
# and no further rule. A stack without the log's rule reads red: the stack run that adds it comes before
# the code that uses it, and a stack that never had it, or lost it, must not read green. The port is
# required: without it nothing but ssh before layer four is accepted.
box_rules_verdict() {
  jq -r --argjson eg "$2" --arg bff "$3" --argjson port "$4" --argjson audit "${5:-null}" '
    if all(.[]; .IpProtocol == "tcp" and .FromPort == .ToPort and (.IpRanges | length) == 0
        and (.Ipv6Ranges | length) == 0 and (.PrefixListIds | length) == 0 and (.UserIdGroupPairs | length) == 1)
    then
      [.[] | {port: .FromPort, group: .UserIdGroupPairs[0].GroupId}] as $r
      | ($r | map(select(.port == 22))) as $ssh
      | ($r | map(select(.port != 22)) | sort_by(.port)) as $app
      | (if $bff == "" then [[]]
         elif $audit == null then []
         else [[{port: $port, group: $bff}, {port: $audit, group: $bff}] | sort_by(.port)] end) as $ok
      | if ($ssh | length) == 1 and ($eg | index($ssh[0].group) != null) and any($ok[]; . == $app)
        then "yes" else "no" end
    else "no" end' <<<"$1"
}

# bff_rules_verdict <BffGroup's IpPermissionsEgress> <its IpPermissions> <the box group's id> <port> <the activity
# log's writing port> [<the list's bucket>] → yes, or no: it sends to c-storage's port and to the activity log's
# port on the box's group, each a single rule to the box's group alone, and, only where the stack holds the list's
# bucket, https out (tcp 443 to 0.0.0.0/0, the way to S3); nothing else, and admits nothing. A group with the
# store's rule alone reads red, and so does a call that names no log port.
bff_rules_verdict() {
  jq -r --argjson ingress "$2" --arg box "$3" --argjson port "$4" --argjson audit "${5:-null}" --arg list "${6:-}" '
    def one($p): .IpProtocol == "tcp" and .FromPort == $p and .ToPort == $p
       and (.IpRanges | length) == 0 and (.Ipv6Ranges | length) == 0 and (.PrefixListIds | length) == 0
       and (.UserIdGroupPairs | length) == 1 and .UserIdGroupPairs[0].GroupId == $box;
    def https: .IpProtocol == "tcp" and .FromPort == 443 and .ToPort == 443
       and [.IpRanges[].CidrIp] == ["0.0.0.0/0"] and (.Ipv6Ranges | length) == 0 and (.PrefixListIds | length) == 0
       and (.UserIdGroupPairs | length) == 0;
    map(select(https)) as $out
    | (map(select(https | not)) | sort_by(.FromPort)) as $r
    | if $ingress == [] and $audit != null and ($out | length) == (if $list == "" then 0 else 1 end)
         and ($r | length) == 2 and ($r[0] | one([$port, $audit] | min)) and ($r[1] | one([$port, $audit] | max))
      then "yes" else "no" end' <<<"$1"
}

# audit_fact <facts> <name> → the value a line "name=value" of the box's facts holds
audit_fact() { sed -n "s/^$2=//p" <<<"$1"; }

# audit_problems <the log's facts, read on the box> <the box's private address> <the log's writing port> <its reading
# port> <the commit /health must name> → one problem a line, none when the log is sound: the unit active, the writing
# listener on the box's private address alone, the reading one on loopback alone, the key file 600 root, the data
# folder 700 and its files 600, and /health naming the commit. No address is printed, and no key is on the box's lines.
audit_problems() {
  local f=$1 addr=$2 w=$3 r=$4 want=$5 got
  [ "$(audit_fact "$f" unit)" = active ] || echo "the activity log's unit is '$(audit_fact "$f" unit)', not active"
  [ "$(audit_fact "$f" listen_w)" = "$addr:$w " ] || echo "the activity log's writing listener is not the box's private address alone"
  [ "$(audit_fact "$f" listen_r)" = "127.0.0.1:$r " ] || echo "the activity log's reading listener is not loopback alone"
  [ "$(audit_fact "$f" keys)" = "600 root" ] || echo "the activity log's key file is '$(audit_fact "$f" keys)', not '600 root'"
  [ "$(audit_fact "$f" dir)" = 700 ] || echo "the activity log's data folder is mode '$(audit_fact "$f" dir)', not 700"
  [ "$(audit_fact "$f" files)" = "600 " ] || echo "the activity log's database files are mode '$(audit_fact "$f" files)', not '600 '"
  got=$(build_of "$(audit_fact "$f" health)")
  [ "$got" = "$want" ] || echo "the activity log's /health names '${got:-nothing}', not $want"
}

# audit_memory_line <facts> → each program's resident memory beside the box's, in MiB; a figure the box did not give
# (systemd's accounting off) is said as not read, never as zero
audit_memory_line() {
  local one name v out=''
  for name in c-storage audit-backbone; do
    v=$(audit_fact "$1" "mem_$name")
    case $v in
      '' | *[!0-9]*) one="$name not read" ;;
      *) one="$name $((v / 1048576)) MiB" ;;
    esac
    out="$out$one; "
  done
  printf '%s' "${out%; }"
}

# audit_entry_problems <the box's lines from its read of one record's entries> → one problem a line, none when the
# record holds exactly one customer.create entry, read with a token minted on the box, and no entry holds the write key;
# when no token was minted nothing was read, and that is the one problem named
audit_entry_problems() {
  local f=$1
  # no token, no read: the box prints minted=no alone, and a count or a leak claimed from nothing would be false
  if [ "$(audit_fact "$f" minted)" != yes ]; then
    echo "the box could not mint a read token for the check's client"
    return 0
  fi
  [ "$(audit_fact "$f" created)" = 1 ] || echo "the customer's record holds '$(audit_fact "$f" created)' customer.create entries in the activity log, not 1"
  [ "$(audit_fact "$f" leak)" = 0 ] || echo "an entry read from the activity log holds the write key ('$(audit_fact "$f" leak)')"
}

# BFF_FN_QUERY: the only fields of the function's configuration the check reads, as --query. The
# configuration's Environment.Variables hold the BFF's two access keys, so no read takes it whole: the
# names come as a list and the two values the check compares are the non-secret ones (APP_ORIGIN,
# C_STORAGE_URL) and the body encoding, which is `on` or `off`. No key value reaches the shell, the here-strings below, or a temp file, on any environment.
# shellcheck disable=SC2034,SC2016 # check.sh reads it; the backticks are JMESPath's literal, not a substitution
BFF_FN_QUERY='{VpcConfig: VpcConfig, Description: Description, Names: keys(Environment.Variables || `{}`), AppOrigin: Environment.Variables.APP_ORIGIN, Url: Environment.Variables.C_STORAGE_URL, BodyEncoding: Environment.Variables.BODY_ENCODING}'

# function_network_verdict <the function, read by BFF_FN_QUERY> <subnet> <group> → yes, or no: in the stack's
# subnet, under the BFF's group alone
function_network_verdict() {
  jq -r --arg s "$2" --arg g "$3" \
    'if .VpcConfig.SubnetIds == [$s] and .VpcConfig.SecurityGroupIds == [$g] then "yes" else "no" end' <<<"$1"
}

# BFF_ENV_NAMES: the ten variables the function holds, sorted, and no other (never the super-admin key)
# shellcheck disable=SC2034 # check.sh reads it
BFF_ENV_NAMES=APP_ORIGIN,AUDIT_KEY,AUDIT_URL,BODY_ENCODING,C_STORAGE_URL,ENV_NAME,FRONT_DOOR_KEYS,INTERNAL_ACCESS_KEY,SERVICE_ACCESS_KEY,SERVICE_CODE
# BFF_ENV_NAMES_PHOTOS: the same ten and the photo store's three, which check.sh wants: the photo is mandatory (with no store
# no driver can deliver), so the ten alone are red
# shellcheck disable=SC2034 # check.sh reads it
BFF_ENV_NAMES_PHOTOS=APP_ORIGIN,AUDIT_KEY,AUDIT_URL,BODY_ENCODING,C_STORAGE_URL,ENV_NAME,FRONT_DOOR_KEYS,INTERNAL_ACCESS_KEY,PHOTO_STORE_KEY_ID,PHOTO_STORE_KEY_SECRET,PHOTO_STORE_URL,SERVICE_ACCESS_KEY,SERVICE_CODE
# function_env_wanted <the boxes added, as stack_boxes names them, one a line or none> [<the origins list's bucket>] → the
# names the function should hold: BFF_ENV_NAMES_PHOTOS, ORIGINS_BUCKET where the stack holds the bucket, and STORAGE_BOXES exactly when the stack names a box beyond the home one (app.sh writes it
# then, and only then), so a STORAGE_BOXES left behind after a box's removal is not what is wanted. Sorted, as function_env_names is.
function_env_wanted() {
  local names=$BFF_ENV_NAMES_PHOTOS
  [ -z "${2:-}" ] || names=$names,ORIGINS_BUCKET
  [ -z "$1" ] || names=$names,STORAGE_BOXES
  tr ',' '\n' <<<"$names" | LC_ALL=C sort | paste -sd, -
}
# function_env_names <the function, read by BFF_FN_QUERY> → the names of its variables, sorted and
# comma-joined; no value is in what it reads
function_env_names() {
  jq -r '(.Names // []) | sort | join(",")' <<<"$1"
}

# function_origin_verdict <the function, read by BFF_FN_QUERY> <the app's address> → yes, or no: the
# function's APP_ORIGIN is the app's address with no trailing slash, the name its passkeys are bound to
function_origin_verdict() {
  jq -r --arg a "${2%/}" 'if (.AppOrigin // "") == $a and $a != "" then "yes" else "no" end' <<<"$1"
}

# function_body_encoding <the function, read by BFF_FN_QUERY> → its BODY_ENCODING, empty when it holds none
function_body_encoding() {
  jq -r '.BodyEncoding // empty' <<<"$1"
}

# function_url <the function, read by BFF_FN_QUERY> → its C_STORAGE_URL, empty when it holds none
function_url() {
  jq -r '.Url // empty' <<<"$1"
}

# bucket_verdict <get-public-access-block's body> <get-bucket-policy's body> → yes, or no: all four
# blocks on, and one statement, an allow of s3:GetObject to CloudFront's service under a condition on
# the distribution's source ARN (the id is not readable by the deploy role, whose one CloudFront right reads the
# distribution's configuration)
bucket_verdict() {
  local policy
  policy=$(jq -r '.Policy // empty' <<<"$2" 2>/dev/null) || policy=''
  [ -n "$policy" ] || { echo no; return 0; }
  jq -rn --argjson b "$1" --argjson p "$policy" '
    if ($b.PublicAccessBlockConfiguration == {BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true})
       and ($p.Statement | length) == 1
       and ($p.Statement[0] | .Effect == "Allow" and .Principal == {Service: "cloudfront.amazonaws.com"} and .Action == "s3:GetObject"
            and ((.Condition // {}) | keys == ["StringEquals"]) and (.Condition.StringEquals | keys == ["AWS:SourceArn"])
            and (.Condition.StringEquals["AWS:SourceArn"] | test("^arn:aws[a-z-]*:cloudfront::[0-9]+:distribution/[A-Z0-9]+$")))
    then "yes" else "no" end'
}

# commits_agree <health's commit> <the function's description> <index.html's commit> → yes, or no: one
# commit, in all three places
commits_agree() {
  if [ -n "$1" ] && [ "$1" = "$2" ] && [ "$1" = "$3" ]; then echo yes; else echo no; fi
}

# meta_commit <response headers, lower-cased> → the commit index.html's metadata names: CloudFront passes
# S3's x-amz-meta-* headers on, and app.sh puts the commit in `commit`
meta_commit() {
  sed -n 's/^x-amz-meta-commit: //p' <<<"$1"
}

# lambda_wait <function> <seconds>: until the last update of the function is Successful. Polls
# GetFunctionConfiguration, which the deploy role holds; `aws lambda wait` reads GetFunction, which it does not.
lambda_wait() {
  local t=0 status reason
  while :; do
    status=$(aws lambda get-function-configuration --function-name "$1" --query LastUpdateStatus --output text)
    case "$status" in
      Successful) return 0 ;;
      Failed)
        reason=$(aws lambda get-function-configuration --function-name "$1" --query LastUpdateStatusReason --output text)
        die "the function's update failed: $reason"
        ;;
    esac
    [ "$t" -lt "$2" ] || die "the function's update is still '$status' after $2 s"
    sleep 2
    t=$((t + 2))
  done
}

# --- through CloudFront, as a browser reaches it ---

EDGE_BASE=''
EDGE_STATUS=''
EDGE_BODY=''
EDGE_HEADERS=''
# EDGE_SEALED=1: a call to /api/ goes through `ridge_cli seal`, as a page sends it when the function holds the body
# encoding on: the product seals it, or leaves it plain where shared names the route plain (the pictures, the
# manifest). check.sh sets it from the function's own BODY_ENCODING, keys.sh from what bff_settings_set wrote; unset
# or 0 is the plain call.
EDGE_SEALED=${EDGE_SEALED:-0}

# edge_sealed <method> <path> [<curl argument>...]: edge's call made by `ridge_cli seal` on shared's own list and codec.
# Of curl's arguments it takes the two edge's callers use: -H 'name: value' (`ridge_cli seal` puts the call headers inside
# the seal and any other, the door's key, outside; -H @file is a file of header lines, sorted the same way) and --data-binary (@- is the
# standard input, which carries a password, never a command line). The status is the call's own, or the outer
# answer's where that is not the tunnel's 200; the three EDGE_* come out as plain edge leaves them.
edge_sealed() {
  local method=$1 path=$2 name value hvalue body_from=none body_text='' arg
  local -a opts=()
  shift 2
  while [ $# -gt 0 ]; do
    arg=$1
    case "$arg" in
      -H)
        value=$2
        shift 2
        case "$value" in
          @*) opts+=(--header-file "${value#@}") ;;
          *)
            name=$(printf '%s' "${value%%:*}" | tr '[:upper:]' '[:lower:]')
            hvalue=${value#*:}
            hvalue=${hvalue#"${hvalue%%[![:space:]]*}"}
            opts+=(--header "$name=$hvalue")
            ;;
        esac
        ;;
      --data-binary)
        if [ "$2" = '@-' ]; then body_from=stdin; else
          body_from=text
          body_text=$2
        fi
        shift 2
        ;;
      *) die "edge_sealed: no way to seal curl's '$arg'" ;;
    esac
  done
  case "$body_from" in
    stdin) EDGE_STATUS=$(ridge_cli seal "$method" "$path" "$EDGE_BASE" "$WORK/edge.headers" "$WORK/edge.body" ${opts[@]+"${opts[@]}"}) || EDGE_STATUS=000 ;;
    text) EDGE_STATUS=$(printf '%s' "$body_text" | ridge_cli seal "$method" "$path" "$EDGE_BASE" "$WORK/edge.headers" "$WORK/edge.body" ${opts[@]+"${opts[@]}"}) || EDGE_STATUS=000 ;;
    *) EDGE_STATUS=$(ridge_cli seal "$method" "$path" "$EDGE_BASE" "$WORK/edge.headers" "$WORK/edge.body" ${opts[@]+"${opts[@]}"} </dev/null) || EDGE_STATUS=000 ;;
  esac
}

# edge <method> <path> [<curl argument>...]: one call through the app's address. The status, the
# body and the headers are kept in EDGE_*; curl's own words (which name the address) are never printed.
# Every -H line (the session handle, the door's key) goes into a 0600 file for curl, or `ridge_cli seal`, to read,
# never onto a command line; the file is removed after the call. A -H @file of the caller's is copied into it.
edge() {
  local method=$1 path=$2 hdr
  local -a rest=()
  mkwork
  rm -f "$WORK/edge.headers" "$WORK/edge.body"
  shift 2
  hdr=$WORK/edge.request-headers
  (
    umask 077
    : >"$hdr"
    while [ $# -gt 0 ]; do
      if [ "$1" = -H ]; then
        case "$2" in
          @*) cat "${2#@}" >>"$hdr" ;;
          *) printf '%s\n' "$2" >>"$hdr" ;;
        esac
        shift 2
      else
        shift
      fi
    done
  )
  while [ $# -gt 0 ]; do
    if [ "$1" = -H ]; then shift 2; else rest+=("$1"); shift; fi
  done
  set -- ${rest[@]+"${rest[@]}"}
  if [ "$EDGE_SEALED" = 1 ] && [[ $path == /api/* ]]; then
    edge_sealed "$method" "$path" -H "@$hdr" "$@"
  else
    EDGE_STATUS=$(curl -sS -m 30 -X "$method" -D "$WORK/edge.headers" -o "$WORK/edge.body" -w '%{http_code}' \
      -H "@$hdr" "$@" "$EDGE_BASE$path" 2>/dev/null) || EDGE_STATUS=000
  fi
  rm -f "$hdr"
  EDGE_BODY=$(cat "$WORK/edge.body" 2>/dev/null || true)
  EDGE_HEADERS=$(tr -d '\r' <"$WORK/edge.headers" 2>/dev/null | tr '[:upper:]' '[:lower:]' || true)
}

# edge_reads_open <base address>: the six reads through the app's address that need no client and write
# nothing, each a red when it fails: /health is the app's page, an unknown code and a missing one, the
# operator's door without a session, the sign-in options' relying party and /api/health. None writes: the
# options' challenge is signed, not stored. The BFF answers the five behind /api/*; a cache would answer
# them from CloudFront.
edge_reads_open() {
  EDGE_BASE=$1
  edge GET /health
  expect "/health is the app's page, never c-storage's body" "200 no" "$EDGE_STATUS $(grep -q buildVersion <<<"$EDGE_BODY" && echo yes || echo no)"
  edge GET /api/config -H 'x-client-code: check-no-such-client'
  expect "a code we do not know is the BFF's 404 (not the app's page)" 404 "$EDGE_STATUS"
  edge GET /api/config
  expect "a missing code is a 400" 400 "$EDGE_STATUS"
  edge GET /api/operator/me
  expect "the operator's door without a session is a 401" 401 "$EDGE_STATUS"
  edge POST /api/operator/passkey/options
  # yes or no, so the log never holds the app's host, which the deploy masks like a key
  expect "the sign-in options' relying party is the app's host, never the request's" "200 yes" \
    "$EDGE_STATUS $([ "$(jq -r '.options.rpId // empty' <<<"$EDGE_BODY" 2>/dev/null)" = "$(sed -E 's#^https?://##; s#[:/].*$##' <<<"$1")" ] && echo yes || echo no)"
  edge GET /api/health
  expect "/api/health is the BFF's 404 and carries no build" "404 no" "$EDGE_STATUS $(grep -q buildVersion <<<"$EDGE_BODY" && echo yes || echo no)"
}

# edge_reads_client <base address> <a client code> <its root's password> <the company's name>: the reads that
# need a client of the check's own, which write (a sign-in is a session): the app's page at its link,
# /api/config with no cache in front, the root signing in, being known, a second session's handle known from its own device and
# then refused from another, signing out and refused after. Every call with a handle sends the device it was issued under. The
# password goes to the BFF on curl's stdin, never on a command line.
edge_reads_client() {
  local base=$1 code=$2 pass=$3 name=$4 device auth copied timed
  EDGE_BASE=$base
  device=check-$(random_hex)
  edge GET "/login?client-code=$code"
  expect "the app's page at the client's link" "200 yes" "$EDGE_STATUS $(grep -q '<div id="root">' <<<"$EDGE_BODY" && echo yes || echo no)"
  edge GET /api/config -H "x-client-code: $code"
  expect "/api/config reaches the BFF, which reads c-storage for the client's name" "200 $name" "$EDGE_STATUS $(jq -r '.config.name // empty' <<<"$EDGE_BODY" 2>/dev/null)"
  # Sealed, every call is the one outer POST /api/request, which the edge never caches, so these two reads could not
  # be red: they are made on a plain call only.
  if [ "$EDGE_SEALED" = 1 ]; then
    echo "  skipped: sealed, every call is the outer POST, never cached"
  else
    expect "  with no cache in front of /api/*" "no" "$(grep -qE '^(age:|x-cache: hit)' <<<"$EDGE_HEADERS" && echo yes || echo no)"
    edge GET /api/config -H "x-client-code: $code"
    expect "  a second read, too" "no" "$(grep -qE '^(age:|x-cache: hit)' <<<"$EDGE_HEADERS" && echo yes || echo no)"
  fi
  timed=$(date +%s)
  edge POST /api/auth/sign-in -H "x-client-code: $code" -H "x-device-id: $device" -H 'content-type: application/json' --data-binary @- < <(P=$pass jq -nc '{name: "root", password: env.P}')
  expect "the root signs in through the edge" 200 "$EDGE_STATUS"
  echo "sign-in took $(($(date +%s) - timed)) s"
  auth=$(jq -r '.authId // empty' <<<"$EDGE_BODY" 2>/dev/null)
  mask "$auth"
  edge GET /api/auth/me -H "x-client-code: $code" -H "x-device-id: $device" -H "x-auth-id: $auth"
  expect "  and is known by its handle" "200 root" "$EDGE_STATUS $(jq -r '.user.name // empty' <<<"$EDGE_BODY" 2>/dev/null)"
  # With EDGE_ADD_CUSTOMER set (check.sh, never the stand-in cases of the reads), the root adds one customer, a change
  # the back end enters in the activity log; its id is EDGE_RECORD for the box's read of that entry.
  EDGE_RECORD=''
  if [ -n "${EDGE_ADD_CUSTOMER:-}" ]; then
    edge POST /api/customers -H "x-client-code: $code" -H "x-device-id: $device" -H "x-auth-id: $auth" -H 'content-type: application/json' \
      --data-binary '{"code":"CHK-1","name":"Check customer","extra":{}}'
    EDGE_RECORD=$(jq -r '.record.id // empty' <<<"$EDGE_BODY" 2>/dev/null || true)
    expect "  adds one customer through the edge" "200 yes" "$EDGE_STATUS $([ -n "$EDGE_RECORD" ] && echo yes || echo no)"
  fi
  # A handle is the device's alone: a second session, used from another device, is refused, and that ends it, so its own
  # device is refused after too. The first session is left as it was, for the sign-out below.
  edge POST /api/auth/sign-in -H "x-client-code: $code" -H "x-device-id: $device" -H 'content-type: application/json' --data-binary @- < <(P=$pass jq -nc '{name: "root", password: env.P}')
  expect "  a second session signs in" "200 yes" "$EDGE_STATUS $([ -n "$(jq -r '.authId // empty' <<<"$EDGE_BODY" 2>/dev/null)" ] && echo yes || echo no)"
  copied=$(jq -r '.authId // empty' <<<"$EDGE_BODY" 2>/dev/null)
  mask "$copied"
  # its own device reads it live first, so the refusal below is the device's and not a handle that was never there
  edge GET /api/auth/me -H "x-client-code: $code" -H "x-device-id: $device" -H "x-auth-id: $copied"
  expect "  and is known from its own device" "200 root" "$EDGE_STATUS $(jq -r '.user.name // empty' <<<"$EDGE_BODY" 2>/dev/null)"
  edge GET /api/auth/me -H "x-client-code: $code" -H "x-device-id: $device-other" -H "x-auth-id: $copied"
  expect "  a handle used from another device is refused" 401 "$EDGE_STATUS"
  edge GET /api/auth/me -H "x-client-code: $code" -H "x-device-id: $device" -H "x-auth-id: $copied"
  expect "  and its session is ended: its own device is refused too" 401 "$EDGE_STATUS"
  edge POST /api/auth/sign-out -H "x-client-code: $code" -H "x-device-id: $device" -H "x-auth-id: $auth"
  expect "  signs out" 204 "$EDGE_STATUS"
  edge GET /api/auth/me -H "x-client-code: $code" -H "x-device-id: $device" -H "x-auth-id: $auth"
  expect "  and the handle is refused after" 401 "$EDGE_STATUS"
}

# edge_reads <base address> <a client code> <its root's password> <the company's name>: the environment as a
# partner reaches it: the reads that need the check's client, then the six that need none.
edge_reads() {
  edge_reads_client "$@"
  edge_reads_open "$1"
}

# door_reads <app address> <API address>: the front door's two sides, each a read that writes nothing: the API's
# own address refuses a call that did not come through the door, and the app's address answers a call that
# carries a door key of the caller's own (the door replaces it with its key), here the BFF's 404 for a code it
# does not know. The wrong key is made for the call and is no key of ours.
door_reads() {
  EDGE_BASE=$2
  edge GET /api/config -H 'x-client-code: check-no-such-client'
  expect "the API's own address refuses a call that did not come through the front door" 403 "$EDGE_STATUS"
  EDGE_BASE=$1
  edge GET /api/config -H 'x-client-code: check-no-such-client' -H "x-front-door-key: wrong-$(random_hex)"
  expect "the app's address answers a call sent with a wrong door key of its own" 404 "$EDGE_STATUS"
}

# workflows_of <env>: the workflow files (basenames, sorted) in .github/workflows whose jobs name
# `environment: <env>`, the only ones that reach that environment, and deploy.yml for every name of DEPLOY_ENVS, since its
# job takes the environment the gate gives. Read from the files here.
workflows_of() {
  local dir=$REPO_DIR/.github/workflows f base odd gated
  [ -d "$dir" ] || return 0
  # Fails closed, as push_paths does: only the plain line `environment: <name>` is read, and in deploy.yml alone the one
  # line naming the gate's output. GitHub also takes a mapping (`environment:` then `name:`), a quoted name, a trailing
  # comment and any other expression, and a workflow in one of those shapes would be missed and stay on through a
  # destroy, so any other `environment:` line stops here.
  gated='^[0-9]+:[[:space:]]*environment:[[:space:]]+\$\{\{ needs\.gate\.outputs\.env \}\}[[:space:]]*$'
  for f in "$dir"/*.yml "$dir"/*.yaml; do
    [ -f "$f" ] || continue
    base=$(basename "$f")
    odd=$(grep -nE '^[[:space:]]*environment:' "$f" | grep -vE '^[0-9]+:[[:space:]]*environment:[[:space:]]+[A-Za-z0-9_-]+[[:space:]]*$' |
      { if [ "$base" = deploy.yml ]; then grep -vE "$gated"; else cat; fi; } | head -n 1 || true)
    [ -z "$odd" ] || die "$base has an environment: line that is not the plain form 'environment: <name>' (line $odd), so which environment the workflow reaches is not known and it might stay on through a destroy: nothing was changed"
  done
  for f in "$dir"/*.yml "$dir"/*.yaml; do
    [ -f "$f" ] || continue
    base=$(basename "$f")
    if grep -qE "^[[:space:]]*environment:[[:space:]]*$1[[:space:]]*\$" "$f"; then
      echo "$base"
    elif [ "$base" = deploy.yml ] && [[ " $DEPLOY_ENVS " == *" $1 "* ]] && grep -n '' "$f" | grep -qE "$gated"; then
      echo "$base"
    fi
  done | sort
}
