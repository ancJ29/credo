#!/usr/bin/env bash
# The ops job's guards, run with no AWS, each on hand-written input: the change-set filter, the
# choice between creating and updating a stack, an update's refusal to move the repository, the
# deploy role's trust and the subject GitHub issues, the check that the code a push checks is main's (by hand, and in
# the deploy job), the box's floor, the keys' checksum, wait_build's retry, the proof of a Bruno run,
# the credentials bru never holds, the log's exit code after a signal, the workflow's deploy job,
# layer four's template (env.yml read as JSON through Ruby: rows 22, 25, 26, 29, 30 and 32 of
# docs/plans/2026-10-28-ridge-app.md, each with the template broken one way, and the CloudFront
# Function run under Node) and its change set, the shared helpers (the port, the forward that
# cannot bind, /health naming a commit of main, the keys file's mode), ops/tunnel.sh and check.sh's port refusal run whole on stand-ins for aws and
# ssh (every way the tunnel ends), and the release's checks of /health against the real c-storage
# binary, built here with several stamps and without one (it needs Go): the build it waits for, and
# the newer build it must never overwrite; and the walks page's two guards (walks-digest.sh,
# walks-served.sh), which the walks workflow runs.
# Expected length: 7 to 12.5 minutes, as measured on 2026-11-27 (run it through ops/logged.sh with --expect 13);
# ops/logged-test.sh (the runner's and the watcher's own tests) is about 30 seconds of it, ops/lock-test.sh (the one-off lock's) about 40, ops/check-queue-test.sh (the check queue's) says its own length in its head.
set -euo pipefail
# The tests' own marker: lib.sh's real_ok refuses the tests' two switches on an environment that may hold
# real data unless this is set beside them.
export OPS_TESTS_RUNNING=1
# a BODY_ENCODING left in the human's shell must not move the body-encoding cases below
unset BODY_ENCODING

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

fail=0
BASE_PATH=$PATH # before the stand-ins below put their folders in front: the gate cases want the real tools
check() { # name wanted got
  if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1: wanted '$2', got '$3'"; fail=1; fi
}
# refuses <name> <text the refusal names> <command...>: the command, in a subshell, dies naming the text
refuses() {
  local name=$1 text=$2 out rc=0
  shift 2
  out=$( ("$@") 2>&1 ) || rc=$?
  if [ "$rc" = 1 ] && grep -qF -- "$text" <<<"$out"; then
    echo "  ok   $name"
  else
    echo "  FAIL $name: wanted a refusal naming '$text', got exit $rc: $out"
    fail=1
  fi
}
# passes <name> <command...>: the command, in a subshell, succeeds
passes() {
  local name=$1 out rc=0
  shift
  out=$( ("$@") 2>&1 ) || rc=$?
  if [ "$rc" = 0 ]; then echo "  ok   $name"; else echo "  FAIL $name: exit $rc: $out"; fail=1; fi
}

WORK=$(mktemp -d "${TMPDIR:-/tmp}/credo-ops-test.XXXXXX")
PID=''

# Everything this run starts in the background is on one list ($WORK/live.list), each start put there by `live`
# right after it (`live "$!"`, and `live "$!" g` for a start that is a process group's leader); the exit, however it
# comes (the end, a failed line under set -e, Ctrl-C, TERM, HUP), ends what is still alive on the list, by its own
# pid and never by a name or a port, and then removes the folder. A pid that ended and was reused is not killed: a
# line holds the process's start time as ps prints it, and a pid whose start time differs is another process; where ps
# is refused (a sandbox), only a child this shell still holds (`jobs -p`) is ended. A stand-in that is not this
# shell's child (the ssh stand-in's servers) puts itself on the list through the same file, $LIVE_LIST.
# Each bound below ends a stand-in by itself when the exit never runs (a `kill -9` of this file; an alarm, or for a Go
# server a watcher forked before the exec): each is longer than
# the section it serves under load, the whole file running 7 to 12.5 minutes.
LIFE_CASE=${OPS_TEST_LIFE:-300}     # a helper one case starts and ends: a server, a held port, a launched run's helper
LIFE_SECTION=${OPS_TEST_LIFE:-1200} # a stand-in a whole section serves from: the check's edge and API, the keys' door
LIFE_RUN=${OPS_TEST_LIFE:-1800}     # a script launched whole as a group, and each c-storage a stand-in ssh starts for it
export FAKE_EDGE_LIFE=$LIFE_CASE FAKE_API_LIFE=$LIFE_CASE FAKE_DOOR_LIFE=$LIFE_SECTION FAKE_LIFE=$LIFE_RUN
# the bound of a process that is not a stand-in script of ours (a Go server catches SIGALRM and goes on, so no alarm):
# the python line forks a watcher, then execs the command, so the pid the shell holds (`$!`) is the command's. The
# watcher has stdin, stdout and stderr on /dev/null and no other file open (a pipe or a $(...) that waits for the
# command's end does not wait for it), looks once a second whether its parent is still the same process, sends it
# KILL past the bound, and ends by itself within a second of the command's end. In BOUNDED_SETSID_PY the command
# first leads a session of its own, so a group kill reaches the watcher too.
BOUNDED_WATCH='n = int(sys.argv[1]); p = os.getpid()
if os.fork() == 0:
    fd = os.open(os.devnull, os.O_RDWR)
    for i in (0, 1, 2):
        os.dup2(fd, i)
    os.closerange(3, 4096)
    t = time.monotonic() + n
    while os.getppid() == p:
        if time.monotonic() >= t:
            os.kill(p, signal.SIGKILL)
            break
        time.sleep(1)
    os._exit(0)
os.execvp(sys.argv[2], sys.argv[2:])'
BOUNDED_PY="import os,signal,sys,time
$BOUNDED_WATCH"
BOUNDED_SETSID_PY="import os,signal,sys,time
os.setsid()
$BOUNDED_WATCH"
export BOUNDED_PY BOUNDED_SETSID_PY
LIVE_LIST=$WORK/live.list
: >"$LIVE_LIST"
HAVE_PS=0
if [ -n "$(ps -o lstart= -p $$ 2>/dev/null)" ]; then HAVE_PS=1; fi
export LIVE_LIST HAVE_PS
live() { # <pid> [g]: put a start on the list (g: the start leads a process group of its own, ended as a group)
  local t=-
  if [ "$HAVE_PS" = 1 ]; then
    t=$(ps -o lstart= -p "$1" 2>/dev/null | tr -s ' ' || true)
    [ -n "$t" ] || t=gone
  fi
  printf '%s|%s|%s\n' "$1" "$t" "${2:-}" >>"$LIVE_LIST"
}
live_alive() { # <pid> <start time as listed>: still the process that was listed
  # (the two start times are compared as exact text: where ps -o lstart= reads a second apart for one process, as it may on Linux, a stand-in is left to its own bound, never killed by mistake)
  [ "$2" != gone ] || return 1
  kill -0 "$1" 2>/dev/null || return 1
  if [ "$2" = - ]; then
    case " $(jobs -p | tr '\n' ' ') " in *" $1 "*) return 0 ;; esac
    return 1
  fi
  [ "$(ps -o lstart= -p "$1" 2>/dev/null | tr -s ' ')" = "$2" ]
}
live_end() { # <signal>: that signal to everything still alive on the list; LIVE_N is how many it found (no command substitution: `jobs` must see this shell's own children)
  local pid t g
  LIVE_N=0
  [ -s "$LIVE_LIST" ] || return 0
  while IFS='|' read -r pid t g; do
    live_alive "$pid" "$t" || continue
    LIVE_N=$((LIVE_N + 1))
    kill -s "$1" "$pid" 2>/dev/null || true
    if [ "$g" = g ]; then kill -s "$1" -- "-$pid" 2>/dev/null || true; fi
  done <"$LIVE_LIST"
}
# TESTS_ENDED is set just before the line that says all checks passed. On macOS's bash 3.2 an unset variable (set -u)
# stops the file part way and leaves $? at 0 in this trap: a 0 without the mark is a file cut short, and is read as 1.
TESTS_ENDED=0
tests_exit() {
  local rc=$? i
  trap - EXIT INT TERM HUP
  if [ "$rc" = 0 ] && [ "$TESTS_ENDED" != 1 ]; then
    echo "ops/test.sh: the file stopped before its end" >&2
    rc=1
  fi
  {
    live_end TERM
    if [ "$LIVE_N" != 0 ]; then
      for i in 1 2 3; do
        sleep 0.5
        live_end 0
        [ "$LIVE_N" != 0 ] || break
      done
      live_end KILL
    fi
    rm -rf "$WORK"
  } 2>/dev/null || true
  exit "$rc"
}
trap tests_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

echo "== the change-set filter (stack.sh refuses what it names)"
filter() { # change set, then the ids taken on purpose as JSON
  jq -r --argjson take "$2" -f "$OPS_DIR/unsafe-changes.jq" "$OPS_DIR/testdata/$1"
}
check "a change set that adds and modifies in place passes" "" "$(filter changeset-adds.json '[]')"
check "a replaced box and a removed group are both named" \
  "Box (AWS::EC2::Instance): Modify, replacement True
OldGroup (AWS::EC2::SecurityGroup): Remove, replacement none" \
  "$(filter changeset-replaces.json '[]')"
check "a replacement named on purpose is taken, the removal still refused" \
  "OldGroup (AWS::EC2::SecurityGroup): Remove, replacement none" \
  "$(filter changeset-replaces.json '["Box"]')"
check "a replacement that may happen (Conditional) is named" \
  "Box (AWS::EC2::Instance): Modify, replacement Conditional" \
  "$(filter changeset-conditional.json '[]')"
check "a change CloudFormation cannot foresee (Dynamic) is named" \
  "Hook (AWS::CloudFormation::CustomResource): Dynamic, replacement none" \
  "$(filter changeset-dynamic.json '[]')"

echo "== create or update (stack.sh, from the stack's status)"
change_type() { # a describe-stacks body, or nothing
  STACK_JSON=$1
  choose_change_type
  echo "$CS_TYPE"
}
described() { # <status> [<Repository>] [<Env>]
  jq -nc --arg s "$1" --arg r "${2:-}" --arg e "${3:-}" \
    '{Stacks: [{StackName: "ridge", StackStatus: $s, Parameters: ((if $r == "" then [] else [{ParameterKey: "Repository", ParameterValue: $r}] end) + (if $e == "" then [] else [{ParameterKey: "Env", ParameterValue: $e}] end))}]}'
}
check "no stack is a creation" CREATE "$(change_type '')"
check "a stack that holds only a change set (REVIEW_IN_PROGRESS) is a creation" CREATE "$(change_type "$(described REVIEW_IN_PROGRESS)")"
check "a made stack (CREATE_COMPLETE) is an update" UPDATE "$(change_type "$(described CREATE_COMPLETE)")"
check "an updated stack (UPDATE_COMPLETE) is an update" UPDATE "$(change_type "$(described UPDATE_COMPLETE)")"
# a stack in ROLLBACK_COMPLETE is one whose creation failed and was rolled back: it holds nothing, whatever its kind.
# Its refusal never reads Env (network has no Env parameter, github no Parameters block at all) and says delete it.
net_rolled=$(jq -nc '{Stacks: [{StackName: "network", StackStatus: "ROLLBACK_COMPLETE", Parameters: [{ParameterKey: "Cidr", ParameterValue: "10.0.0.0/16"}]}]}')
gh_rolled=$(jq -nc '{Stacks: [{StackName: "github", StackStatus: "ROLLBACK_COMPLETE"}]}')
rolled_back_text() { # <a describe-stacks body>: the refusal's text for it
  ( change_type "$1" ) 2>&1 || true
}
for kind_body in "ridge:$(described ROLLBACK_COMPLETE '' ridge)" "acme:$(described ROLLBACK_COMPLETE '' acme)" "no-Env:$(described ROLLBACK_COMPLETE)" "network:$net_rolled" "github:$gh_rolled"; do
  kind=${kind_body%%:*}
  body=${kind_body#*:}
  text=$(rolled_back_text "$body")
  refuses "a rolled-back stack ($kind) is not touched: delete the stack, then run again" "delete the stack" change_type "$body"
  check "  ($kind) it says the creation did not complete and the delete loses nothing" yes "$(grep -qF 'creation did not complete and was rolled back, and it holds nothing a delete could lose' <<<"$text" && echo yes || echo no)"
  check "  ($kind) it does not call the stack precious or send anyone to the README" no "$(grep -qE 'records|Stop and ask|README|retained' <<<"$text" && echo yes || echo no)"
done

echo "== an update never moves the deploy role's repository"
STACK_JSON=$(described UPDATE_COMPLETE owner/name)
check "the stack's Repository is read" owner/name "$(stack_param Repository)"
passes "the same repository passes" repository_matches_stack owner/name
refuses "a fork's clone is refused" "stack's Repository is owner/name" repository_matches_stack fork/name
STACK_JSON=$(described UPDATE_COMPLETE)
passes "a stack with no Repository yet passes" repository_matches_stack fork/name
STACK_JSON=''

echo "== the deploy role's trust reads the subject GitHub issues (the immutable one, owner@id/name@id, or the plain one)"
# subject_for <repo> <gh api's answer> → the prefix, or a refusal
immutable='{"use_default":true,"use_immutable_subject":true,"sub_claim_prefix":"repo:alice@111/demo@222"}'
plain='{"use_default":true,"use_immutable_subject":false}'
plain_prefixed='{"use_default":true,"use_immutable_subject":false,"sub_claim_prefix":"repo:alice/demo"}'
check "the immutable subject's prefix is taken" "repo:alice@111/demo@222" "$(subject_prefix_of alice/demo "$immutable")"
check "with no immutable subject and no prefix, the prefix is repo:<Repository>" "repo:alice/demo" "$(subject_prefix_of alice/demo "$plain")"
check "a prefix given without the immutable subject is taken" "repo:alice/demo" "$(subject_prefix_of alice/demo "$plain_prefixed")"
check "the repository's name is compared with the ids dropped and the case aside" "repo:alice@111/demo@222" "$(subject_prefix_of Alice/Demo "$immutable")"
refuses "a prefix naming another repository is refused" "names another repository" subject_prefix_of other/else "$plain_prefixed"
refuses "  and so is an immutable one" "names another repository" subject_prefix_of other/else "$immutable"
refuses "the immutable subject without its prefix is refused" "the immutable one" \
  subject_prefix_of alice/demo '{"use_default":true,"use_immutable_subject":true}'
refuses "custom claim keys (use_default false) are refused" "custom claim keys" \
  subject_prefix_of alice/demo '{"use_default":false,"include_claim_keys":["repo"]}'
refuses "an answer that is not JSON is refused" "is not JSON" subject_prefix_of alice/demo 'Not Found'
refuses "an empty answer is refused" "cannot be read" subject_prefix_of alice/demo ''
refuses "an answer with no use_default is refused" "no use_default" subject_prefix_of alice/demo '{"message":"Not Found"}'
refuses "a prefix of another shape is refused" "not of the shape" \
  subject_prefix_of alice/demo '{"use_default":true,"sub_claim_prefix":"repo:alice/demo:ref:x"}'
refuses "a prefix of two lines, the first of the right shape, is refused" "not of the shape" \
  subject_prefix_of alice/demo "$(jq -nc '{use_default: true, sub_claim_prefix: "repo:alice/demo\nrepo:alice/demo"}')"
check "lib.sh's pattern is the template's AllowedPattern for SubjectPrefix" \
  "$SUBJECT_PREFIX_RE" "$(awk '/^  SubjectPrefix:$/ {f = 1} f && /AllowedPattern:/ {gsub(/^[^'"'"']*'"'"'|'"'"'$/, ""); print; exit}' "$OPS_DIR/env.yml")"

check "release.sh's read of the night stop's RELEASE_MIN finds a number in the real ops/night-stop.sh" \
  "number" "$(case "$(release_min_of "$OPS_DIR/night-stop.sh")" in ('' | *[!0-9]*) echo "no number" ;; (*) echo number ;; esac)"

echo "== an update never moves the deploy role's subject"
described_sub() { # <SubjectPrefix>, or none
  jq -nc --arg p "${1:-}" '{Stacks: [{StackName: "ridge", StackStatus: "UPDATE_COMPLETE", Parameters: ([{ParameterKey: "Repository", ParameterValue: "alice/demo"}] + (if $p == "" then [] else [{ParameterKey: "SubjectPrefix", ParameterValue: $p}] end))}]}'
}
STACK_JSON=$(described_sub repo:alice@111/demo@222)
check "the stack's SubjectPrefix is read" "repo:alice@111/demo@222" "$(stack_param SubjectPrefix)"
passes "the same prefix passes" subject_matches_stack repo:alice@111/demo@222
check "  and is passed as the previous value" previous "$(subject_param_plan repo:alice@111/demo@222)"
refuses "a fork's clone (other ids) is refused" "stack's SubjectPrefix is repo:alice@111/demo@222" subject_matches_stack repo:bob@333/demo@444
refuses "  and the plan refuses it too" "stack's SubjectPrefix" subject_param_plan repo:bob@333/demo@444
refuses "the plain prefix against a stack holding the immutable one is refused" "stack's SubjectPrefix" subject_matches_stack repo:alice/demo
STACK_JSON=$(described_sub)
check "ridge today (no SubjectPrefix yet) reads empty" "" "$(stack_param SubjectPrefix)"
check "  and takes GitHub's prefix, set once" set "$(subject_param_plan repo:alice@111/demo@222)"
# add_subject_param is stack.sh's choice, on its PARAMS: the stack's value kept, or GitHub's set once
STACK_JSON=$(described_sub repo:alice@111/demo@222)
PARAMS='[]'
add_subject_param repo:alice@111/demo@222
check "an update on a stack that holds a SubjectPrefix keeps it (previous value)" \
  '[{"ParameterKey":"SubjectPrefix","UsePreviousValue":true}]' "$PARAMS"
STACK_JSON=$(described_sub)
PARAMS='[]'
add_subject_param repo:alice@111/demo@222
check "an update on a stack that holds none sets GitHub's prefix" \
  '[{"ParameterKey":"SubjectPrefix","ParameterValue":"repo:alice@111/demo@222"}]' "$PARAMS"
STACK_JSON=$(described_sub repo:alice@111/demo@222)
refuses "an update on a stack holding another prefix is refused, and appends nothing" "stack's SubjectPrefix" \
  add_subject_param repo:bob@333/demo@444
STACK_JSON=''

echo "== the Slack alarm's two IDs go together, and an update keeps the stack's"
described_slack() { # <workspace> <channel>, or nothing
  jq -nc --arg w "${1:-}" --arg c "${2:-}" '{Stacks: [{StackName: "ridge", Parameters: (if $w == "" then [] else [{ParameterKey: "SlackWorkspaceId", ParameterValue: $w}, {ParameterKey: "SlackChannelId", ParameterValue: $c}] end)}]}'
}
slack_plan() { CREDO_SLACK_WORKSPACE_ID="$1" CREDO_SLACK_CHANNEL_ID="$2" slack_param_plan; }
slack_add() { PARAMS='[]'; CREDO_SLACK_WORKSPACE_ID="$1" CREDO_SLACK_CHANNEL_ID="$2" add_slack_params; echo "$PARAMS"; }
STACK_JSON=$(described_slack)
refuses "a workspace ID without a channel ID is refused" "go together" slack_plan T01ABCDEF ''
refuses "a channel ID without a workspace ID is refused" "go together" slack_plan '' C01ABCDEF
check "neither ID on a stack that holds none adds nothing (the template's none)" default "$(slack_plan '' '')"
check "  and appends no parameter" '[]' "$(slack_add '' '')"
check "both IDs are set" set "$(slack_plan T01ABCDEF C01ABCDEF)"
check "  and appended as given" '[{"ParameterKey":"SlackWorkspaceId","ParameterValue":"T01ABCDEF"},{"ParameterKey":"SlackChannelId","ParameterValue":"C01ABCDEF"}]' "$(slack_add T01ABCDEF C01ABCDEF)"
check "none and none on a stack that holds none is set" '[{"ParameterKey":"SlackWorkspaceId","ParameterValue":"none"},{"ParameterKey":"SlackChannelId","ParameterValue":"none"}]' "$(slack_add none none)"
STACK_JSON=$(described_slack T09OLDOLD C09OLDOLD)
check "an update with no IDs keeps the stack's" previous "$(slack_plan '' '')"
check "  as previous values" '[{"ParameterKey":"SlackWorkspaceId","UsePreviousValue":true},{"ParameterKey":"SlackChannelId","UsePreviousValue":true}]' "$(slack_add '' '')"
check "an update with both IDs takes the new ones" '[{"ParameterKey":"SlackWorkspaceId","ParameterValue":"T01ABCDEF"},{"ParameterKey":"SlackChannelId","ParameterValue":"C01ABCDEF"}]' "$(slack_add T01ABCDEF C01ABCDEF)"
refuses "an update with one ID is refused too" "go together" slack_add T01ABCDEF ''
refuses "none for the workspace and a real channel ID is refused (no channel, silently)" "is none and the other is an ID" slack_plan none C01ABCDEF
refuses "a real workspace ID and none for the channel is refused" "is none and the other is an ID" slack_plan T01ABCDEF none
refuses "  and on an update, through the function that appends" "is none and the other is an ID" slack_add none C01ABCDEF
check "none and none on a stack that holds a channel is set (the removal, which the guard then asks to take)" set "$(slack_plan none none)"
slack_plan_creation() { CS_TYPE=CREATE slack_plan "$1" "$2"; }
check "a creation takes no previous value, though a REVIEW_IN_PROGRESS stack lists the IDs" default "$(slack_plan_creation '' '')"
check "  and an update does" previous "$(CS_TYPE=UPDATE slack_plan '' '')"
STACK_JSON=''

# trust_guard <template>: dies unless the deploy role's trust reads SubjectPrefix, not the repository
# shellcheck disable=SC2016 # the template's literal text
trust_guard() {
  grep -qxF -- '                token.actions.githubusercontent.com:sub: !Sub ${SubjectPrefix}:environment:${Env}' "$1" ||
    die "the trust's sub is not \${SubjectPrefix}:environment:\${Env}"
  # every role's trust document (the lines under each AssumeRolePolicyDocument: key), whatever the resources are
  # named: a role's own policy may use StringLike (BoxRole's list is held to its box's path), a trust may not
  # shellcheck disable=SC2016 # awk's program, in single quotes
  [ "$(awk '/^ *AssumeRolePolicyDocument:/ {match($0, /^ */); ind = RLENGTH; f = 1; next} f {match($0, /^ */); if (length($0) > 0 && RLENGTH <= ind) f = 0; else print}' "$1" | grep -cF 'StringLike' || true)" = 0 ] ||
    die "the trust uses StringLike, which takes wildcards"
  ! grep -qF 'repo:${Repository}' "$1" || die "the trust still builds the subject from Repository"
  grep -qxF -- '                token.actions.githubusercontent.com:aud: sts.amazonaws.com' "$1" || die "the trust lost its audience condition"
}
# modifies_role_in_place <change set>: dies unless the one change is a Modify of DeployRole with no replacement
modifies_role_in_place() {
  local seen
  seen=$(jq -r '[.Changes[].ResourceChange | "\(.Action) \(.LogicalResourceId) \(.Replacement // "none")"] | join(",")' "$1")
  [ "$seen" = "Modify DeployRole False" ] || die "the change set is not a Modify of DeployRole in place: $seen"
  [ -z "$(jq -r --argjson take '[]' -f "$OPS_DIR/unsafe-changes.jq" "$1")" ] || die "the guard names a change in it"
}
passes "the template's trust uses the prefix, and keeps its audience" trust_guard "$OPS_DIR/env.yml"
# shellcheck disable=SC2016 # the template's literal text
sed 's/!Sub ${SubjectPrefix}:environment/!Sub repo:${Repository}:environment/' "$OPS_DIR/env.yml" >"$WORK/env-old-trust.yml"
refuses "a trust built from Repository again is refused" "sub is not" trust_guard "$WORK/env-old-trust.yml"
# the first StringEquals under an AssumeRolePolicyDocument: a trust (the file's first StringEquals is a bucket policy's)
awk '/^ *AssumeRolePolicyDocument:/ {match($0, /^ */); ind = RLENGTH; f = 1; print; next} f {match($0, /^ */); if (length($0) > 0 && RLENGTH <= ind) f = 0} f && !done && /^ *StringEquals:$/ {sub(/StringEquals/, "StringLike"); done = 1} {print}' "$OPS_DIR/env.yml" >"$WORK/env-like.yml"
refuses "a trust that matches with StringLike is refused" "StringLike" trust_guard "$WORK/env-like.yml"
# the box's profile renamed leaves the role's cut with no end in the old guard: a StringLike in the deploy role's trust must still be seen
sed 's/BoxProfile/BoxProfileRenamed/g' "$OPS_DIR/env.yml" | awk '/^  DeployRole:/ {d = 1} d && !done && /^ *StringEquals:$/ {sub(/StringEquals/, "StringLike"); done = 1} {print}' >"$WORK/env-like-renamed.yml"
refuses "  and so is one in the deploy role's trust with the box's profile renamed" "StringLike" trust_guard "$WORK/env-like-renamed.yml"
# shellcheck disable=SC2016 # the template's literal text
sed 's/^\( *\)\(token.actions.githubusercontent.com:sub: !Sub \${SubjectPrefix}:environment:\${Env}\)$/\1\2\
\1token.actions.githubusercontent.com:sub: !Sub repo:${Repository}:environment:${Env}/' "$OPS_DIR/env.yml" >"$WORK/env-both.yml"
refuses "a trust that keeps the prefix and adds the repository's name is refused" "still builds the subject from Repository" trust_guard "$WORK/env-both.yml"
sed 's/aud: sts.amazonaws.com/aud: other/' "$OPS_DIR/env.yml" >"$WORK/env-aud.yml"
refuses "a trust that lost its audience is refused" "audience" trust_guard "$WORK/env-aud.yml"
passes "ridge's update, hand-written as CloudFormation shows it, is a Modify of DeployRole in place and the guard passes" \
  modifies_role_in_place "$OPS_DIR/testdata/changeset-trust.json"
refuses "a replacement of DeployRole is not that update" "not a Modify of DeployRole in place" \
  modifies_role_in_place "$OPS_DIR/testdata/changeset-replaces.json"

echo "== layer four's template (env.yml read as JSON: rows 22, 25, 26, 29, 30, 32 of docs/plans/2026-10-28-ridge-app.md)"
# tojson <template> → CloudFormation's long form as JSON ("!Ref x" is {"Ref": "x"}), read with Ruby
# (on the runner and the Mac): jq has no YAML, and a plain loader drops the tags.
tojson() {
  ruby -ryaml -rjson -e '
    def plain(node)
      return node.value if node.quoted || node.style != Psych::Nodes::Scalar::PLAIN
      begin
        value = YAML.safe_load(node.value)
        value.is_a?(String) || value.is_a?(Numeric) || value == true || value == false || value.nil? ? value : node.value
      rescue StandardError
        node.value
      end
    end
    def conv(node)
      value =
        case node
        when Psych::Nodes::Scalar then node.tag ? node.value : plain(node)
        when Psych::Nodes::Sequence then node.children.map { |c| conv(c) }
        when Psych::Nodes::Mapping then node.children.each_slice(2).map { |k, v| [k.value, conv(v)] }.to_h
        end
      return value unless node.tag
      name = node.tag.sub(/\A!/, "")
      return { "Ref" => value } if name == "Ref"
      return { "Fn::GetAtt" => value.split(".", 2) } if name == "GetAtt" && value.is_a?(String)
      { "Fn::#{name}" => value }
    end
    puts JSON.generate(conv(YAML.parse(File.read(ARGV[0])).root))
  ' "$1"
}
tojson "$OPS_DIR/env.yml" >"$WORK/env-full.json"
# env.json is the home box's template: the loop that adds boxes (Fn::ForEach, a key of Resources and one of Outputs whose
# value is a list, not a resource) is taken out, so every guard below reads what it read before; the loop has its own
# section (cases 12 and 13 of docs/plans/2026-11-11-pooled-shape.md), which reads env-full.json.
jq 'del(.Resources["Fn::ForEach::Boxes"], .Outputs["Fn::ForEach::BoxOutputs"])' "$WORK/env-full.json" >"$WORK/env.json"
check "the template reads as JSON, its tags in long form" '{"Ref":"Subnet"} {"Fn::GetAtt":["Box","PrivateIp"]}' \
  "$(jq -c '.Resources.Box.Properties.NetworkInterfaces[0].SubnetId, .Outputs.BoxAddress.Value' "$WORK/env.json" | tr '\n' ' ' | sed 's/ $//')"
# the API stage's access log (plan 2026-11-08-access-log, step 1): the stage sends one JSON line a call to this
# environment's own group, and the group is the API's own, kept 14 days
# shellcheck disable=SC2016 # the format's $context names, in single quotes
api_log_wanted='{"DestinationArn":{"Fn::GetAtt":["ApiLogs","Arn"]},"Format":"{\"requestId\":\"$context.requestId\",\"time\":\"$context.requestTime\",\"ip\":\"$context.identity.sourceIp\",\"method\":\"$context.httpMethod\",\"path\":\"$context.path\",\"route\":\"$context.routeKey\",\"status\":\"$context.status\",\"latencyMs\":\"$context.responseLatency\",\"userAgent\":\"$context.identity.userAgent\",\"integrationError\":\"$context.integration.error\"}"}'
check "the API stage sends its access log to ApiLogs, in one JSON line of when, who, what path, route and answer" \
  "$api_log_wanted" "$(jq -c '.Resources.ApiStage.Properties.AccessLogSettings' "$WORK/env.json")"
# shellcheck disable=SC2016 # the template's ${Env}, in single quotes
check "ApiLogs is the API's own group, kept 14 days" '{"LogGroupName":{"Fn::Sub":"/aws/apigateway/credo-${Env}"},"RetentionInDays":14}' \
  "$(jq -c '.Resources.ApiLogs.Properties' "$WORK/env.json")"
# mut <jq program> → the path of a copy of the template's JSON with the program applied: a template broken one way
mut() {
  jq -c "$1" "$WORK/env.json" >"$WORK/env-mut.json"
  echo "$WORK/env-mut.json"
}

# must <json> <what the template must hold> <jq test>: dies naming what is wrong
must() { jq -e "$3" "$1" >/dev/null || die "$2"; }

# row 22: the BFF's group sends to c-storage's port and the activity log's writing port on the box's group
# alone; the function sits in ridge's subnet under that group alone; the box admits the BFF's group on those
# two ports, one rule each, and nothing but ssh from the endpoint's group besides.
bff_network_guard() {
  must "$1" "BffGroup does not send to c-storage's port and the activity log's writing port on the box's group alone, and https out for S3" \
    '.Resources.BffGroup.Properties.SecurityGroupEgress == [{"IpProtocol":"tcp","FromPort":{"Ref":"BoxPort"},"ToPort":{"Ref":"BoxPort"},"DestinationSecurityGroupId":{"Fn::GetAtt":["BoxGroup","GroupId"]}},{"IpProtocol":"tcp","FromPort":{"Ref":"AuditPort"},"ToPort":{"Ref":"AuditPort"},"DestinationSecurityGroupId":{"Fn::GetAtt":["BoxGroup","GroupId"]}},{"IpProtocol":"tcp","FromPort":443,"ToPort":443,"CidrIp":"0.0.0.0/0","Description":"https to S3, the only route out"}]'
  must "$1" "BffGroup admits traffic in" '.Resources.BffGroup.Properties.SecurityGroupIngress == null'
  must "$1" "the function is not in ridge's subnet under BffGroup alone" \
    '.Resources.Bff.Properties.VpcConfig == {"SubnetIds":[{"Ref":"Subnet"}],"SecurityGroupIds":[{"Fn::GetAtt":["BffGroup","GroupId"]}]}'
  must "$1" "the box's second rule is not c-storage's port from BffGroup alone" \
    '.Resources.BoxFromBff.Properties | . == {"GroupId":{"Fn::GetAtt":["BoxGroup","GroupId"]},"IpProtocol":"tcp","FromPort":{"Ref":"BoxPort"},"ToPort":{"Ref":"BoxPort"},"SourceSecurityGroupId":{"Fn::GetAtt":["BffGroup","GroupId"]}, "Description": .Description}'
  must "$1" "the box's third rule is not the activity log's writing port from BffGroup alone" \
    '.Resources.BoxFromBffActivity.Properties | . == {"GroupId":{"Fn::GetAtt":["BoxGroup","GroupId"]},"IpProtocol":"tcp","FromPort":{"Ref":"AuditPort"},"ToPort":{"Ref":"AuditPort"},"SourceSecurityGroupId":{"Fn::GetAtt":["BffGroup","GroupId"]}, "Description": .Description}'
  must "$1" "a rule other than BoxFromBff and BoxFromBffActivity opens the box" \
    '[.Resources | to_entries[] | select(.value.Type == "AWS::EC2::SecurityGroupIngress" or .value.Type == "AWS::EC2::SecurityGroupEgress") | .key] == ["BoxFromBff","BoxFromBffActivity"]'
  must "$1" "the box's own rules are not ssh from the endpoint's group alone" \
    '.Resources.BoxGroup.Properties.SecurityGroupIngress | length == 1 and .[0].FromPort == 22 and .[0].ToPort == 22 and (.[0] | keys == ["FromPort","IpProtocol","SourceSecurityGroupId","ToPort"])'
  must "$1" "BoxPort has a default, so a stack.sh that forgets it would not be refused" \
    '.Parameters.BoxPort.Type == "Number" and (.Parameters.BoxPort | has("Default") | not)'
  must "$1" "AuditPort has a default, so a stack.sh that forgets it would not be refused" \
    '.Parameters.AuditPort.Type == "Number" and (.Parameters.AuditPort | has("Default") | not)'
}
# row 25: the rewrite, the behaviours, no error pages
rewrite_guard() {
  must "$1" "the rewrite is not a cloudfront-js-2.0 function" '.Resources.UiRewrite.Properties.FunctionConfig.Runtime == "cloudfront-js-2.0" and .Resources.UiRewrite.Properties.AutoPublish == true'
  must "$1" "the default behaviour does not carry the rewrite on viewer-request alone" \
    '.Resources.Distribution.Properties.DistributionConfig.DefaultCacheBehavior.FunctionAssociations == [{"EventType":"viewer-request","FunctionARN":{"Fn::GetAtt":["UiRewrite","FunctionMetadata.FunctionARN"]}}]'
  must "$1" "/api/* is not the one extra behaviour, uncached, to the API, every method" \
    '.Resources.Distribution.Properties.DistributionConfig.CacheBehaviors | length == 1 and .[0].PathPattern == "/api/*" and .[0].TargetOriginId == "api" and .[0].CachePolicyId == "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" and .[0].OriginRequestPolicyId == "b689b0a8-53d0-40ab-baf2-68738e2966ac" and (.[0].AllowedMethods | sort) == ["DELETE","GET","HEAD","OPTIONS","PATCH","POST","PUT"] and (.[0] | has("FunctionAssociations") | not)'
  must "$1" "the distribution turns an error answer into the app's page (CustomErrorResponses)" \
    '.Resources.Distribution.Properties.DistributionConfig | has("CustomErrorResponses") | not'
  must "$1" "a behaviour admits plain HTTP" \
    '.Resources.Distribution.Properties.DistributionConfig | [.DefaultCacheBehavior, .CacheBehaviors[]] | all(.ViewerProtocolPolicy == "redirect-to-https" or .ViewerProtocolPolicy == "https-only")'
}
# rewrite_run <json> [host] [paths]: the CloudFront Function's own code, run under Node on paths (a space-separated
# list, the app's own by default) with the request's host header when one is given; prints "<path> <uri>"
rewrite_run() {
  jq -r '.Resources.UiRewrite.Properties.FunctionCode' "$1" >"$WORK/rewrite.js"
  REWRITE_HOST="${2:-}" REWRITE_PATHS="${3:-/ /login /operator /settings/brand /assets/app-3fa9.js /favicon.svg /index.html /a.b/login}" node -e '
    const vm = require("vm"), fs = require("fs");
    const ctx = {};
    vm.runInNewContext(fs.readFileSync(process.argv[1], "utf8"), ctx);
    const headers = process.env.REWRITE_HOST ? { host: { value: process.env.REWRITE_HOST } } : {};
    for (const uri of process.env.REWRITE_PATHS.split(" ")) {
      const query = { "client-code": { value: "acme" } };
      const out = ctx.handler({ request: { uri, querystring: query, headers: { ...headers } } });
      console.log(uri + " " + out.uri + (JSON.stringify(out.querystring) === JSON.stringify(query) ? "" : " QUERY-LOST"));
    }
  ' "$WORK/rewrite.js" 2>&1 | tr '\n' ';'
}
rewrite_wanted='/ /index.html;/login /index.html;/operator /index.html;/settings/brand /index.html;/assets/app-3fa9.js /assets/app-3fa9.js;/favicon.svg /favicon.svg;/index.html /index.html;/a.b/login /index.html;'
# the landing's host (first label app): / and /en are its pages, everything else as for any host
rewrite_landing_paths='/ /en /en/ /sign-up /login /assets/app-3fa9.js /favicon.svg /landing/index.vi.html /en/pricing'
rewrite_landing_wanted='/ /landing/index.vi.html;/en /landing/index.en.html;/en/ /landing/index.en.html;/sign-up /index.html;/login /index.html;/assets/app-3fa9.js /assets/app-3fa9.js;/favicon.svg /favicon.svg;/landing/index.vi.html /landing/index.vi.html;/en/pricing /index.html;'
rewrite_other_paths='/ /en /en/'
rewrite_other_wanted='/ /index.html;/en /index.html;/en/ /index.html;'
# row 26: the UI's bucket is private and read by the distribution alone
# shellcheck disable=SC2016 # jq programs and the template's text, in single quotes
bucket_guard() {
  must "$1" "the UI's bucket does not block all public access" \
    '.Resources.UiBucket.Properties.PublicAccessBlockConfiguration == {"BlockPublicAcls":true,"BlockPublicPolicy":true,"IgnorePublicAcls":true,"RestrictPublicBuckets":true}'
  must "$1" "the UI's bucket is a website, or not owned by the bucket owner alone" \
    '.Resources.UiBucket.Properties | has("WebsiteConfiguration") == false and has("AccessControl") == false and .OwnershipControls.Rules[0].ObjectOwnership == "BucketOwnerEnforced"'
  must "$1" "the UI's bucket is not encrypted" '.Resources.UiBucket.Properties.BucketEncryption.ServerSideEncryptionConfiguration | length == 1'
  must "$1" "the bucket policy is not one statement reading objects for the distribution alone" \
    '.Resources.UiBucketPolicy.Properties | .Bucket == {"Ref":"UiBucket"} and (.PolicyDocument.Statement | length == 1) and (.PolicyDocument.Statement[0] | .Effect == "Allow" and .Principal == {"Service":"cloudfront.amazonaws.com"} and .Action == "s3:GetObject" and .Resource == {"Fn::Sub":"${UiBucket.Arn}/*"} and (.Condition | keys == ["StringEquals"]) and (.Condition.StringEquals | keys == ["AWS:SourceArn"]) and (.Condition.StringEquals["AWS:SourceArn"]["Fn::Sub"] | contains("distribution/${Distribution}")))'
  must "$1" "the distribution reaches the bucket other than through origin access control" \
    '.Resources.Distribution.Properties.DistributionConfig.Origins | map(select(.Id == "ui")) | length == 1 and .[0].OriginAccessControlId == {"Fn::GetAtt":["UiAccess","Id"]} and .[0].S3OriginConfig == {"OriginAccessIdentity":""} and (.[0] | has("CustomOriginConfig") | not)'
  must "$1" "origin access control does not always sign" \
    '.Resources.UiAccess.Properties.OriginAccessControlConfig | .OriginAccessControlOriginType == "s3" and .SigningBehavior == "always" and .SigningProtocol == "sigv4"'
}
# row 29: the deploy role holds exactly its actions, the function's code and settings held to
# ridge's subnet and group, the bucket's put; no list, stack or IAM right, and on CloudFront the read of its own distribution alone
deploy_role_guard() {
  local got want
  got=$(jq -r '.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | .Action | if type == "array" then .[] else . end' "$1" | sort | tr '\n' ' ')
  want='cloudformation:DescribeStacks cloudfront:GetDistributionConfig ec2-instance-connect:OpenTunnel ec2-instance-connect:SendSSHPublicKey ec2:DescribeInstanceConnectEndpoints ec2:DescribeInstances ec2:DescribeInternetGateways ec2:DescribeSecurityGroups ec2:DescribeSubnets ec2:DescribeVpcs ec2:GetSecurityGroupsForVpc ec2:StartInstances lambda:GetFunctionConfiguration lambda:UpdateFunctionCode lambda:UpdateFunctionConfiguration s3:GetBucketPolicy s3:GetBucketPublicAccessBlock s3:ListBucket s3:PutObject '
  [ "$got" = "$want" ] || die "the deploy role's actions are not the wanted ones: $got"
  must "$1" "a lambda action reaches a function other than Bff" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action | tostring | contains("lambda:")) | .Resource] | all(. == {"Fn::GetAtt":["Bff","Arn"]})'
  must "$1" "an s3 action reaches a bucket other than UiBucket" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action | tostring | contains("s3:")) | select(.Action != "s3:ListBucket") | .Resource | tostring] | all(contains("UiBucket"))'
  must "$1" "the deploy role's list reaches a bucket other than CopyBucket, or lists more than it" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action == "s3:ListBucket")] | length == 1 and .[0].Resource == {"Fn::GetAtt":["CopyBucket","Arn"]} and .[0].Effect == "Allow" and (.[0] | has("Condition") | not)'
  must "$1" "UpdateFunctionConfiguration is not held to ridge's subnet and the BFF's group" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action | tostring | contains("UpdateFunctionConfiguration"))] | length == 1 and (.[0].Action == "lambda:UpdateFunctionConfiguration") and (.[0].Condition | has("ForAllValues:StringEquals")) and .[0].Condition["ForAllValues:StringEquals"] == {"lambda:SubnetIds":[{"Ref":"Subnet"}],"lambda:SecurityGroupIds":[{"Fn::GetAtt":["BffGroup","GroupId"]}]}'
  must "$1" "UpdateFunctionConfiguration passes a request whose subnet and group lists are absent or empty (no Null condition requiring both keys)" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action == "lambda:UpdateFunctionConfiguration")] | .[0].Condition.Null == {"lambda:SubnetIds":"false","lambda:SecurityGroupIds":"false"}'
  must "$1" "a statement of the deploy role allows every resource for a write" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Resource == "*") | .Action | if type == "array" then .[] else . end] | all(startswith("ec2:Describe") or . == "ec2:GetSecurityGroupsForVpc")'
}
# row 30: the function's keys arrive from the box at each deploy; the template holds none, and
# gives the function no Environment (an update of it would clear what the deploy set)
bff_keys_guard() {
  must "$1" "Bff holds an Environment" '.Resources.Bff.Properties | has("Environment") | not'
  must "$1" "Bff is not the stub that answers 503 until the first deploy" \
    '.Resources.Bff.Properties.Code | keys == ["ZipFile"] and (.ZipFile | contains("503"))'
  ! grep -qE 'SERVICE_ACCESS_KEY|INTERNAL_ACCESS_KEY|SERVICE_CODE' "$2" || die "the template names one of the BFF's keys"
}
# row 32: the API refuses calls past 25 a second, bursts of 100, on the $default stage
# shellcheck disable=SC2016 # jq programs and the template's text, in single quotes
throttle_guard() {
  must "$1" "the stage is not \$default, throttled to 25 a second with bursts of 100" \
    '.Resources.ApiStage.Properties | .StageName == "$default" and .DefaultRouteSettings.ThrottlingRateLimit == 25 and .DefaultRouteSettings.ThrottlingBurstLimit == 100 and .ApiId == {"Ref":"Api"}'
  must "$1" "the route is not \$default to the BFF's integration" \
    '.Resources.ApiRoute.Properties | .RouteKey == "$default" and (.Target["Fn::Sub"] == "integrations/${ApiIntegration}")'
  must "$1" "the API's invoke permission is not for this API alone (an execute-api ARN of its own: the API has no ExecuteApiArn attribute)" \
    '.Resources.ApiInvoke.Properties | .Principal == "apigateway.amazonaws.com" and .FunctionName == {"Ref":"Bff"} and (.SourceArn["Fn::Sub"] | test("^arn:[$][{]AWS::Partition[}]:execute-api:[$][{]AWS::Region[}]:[$][{]AWS::AccountId[}]:[$][{]Api[}]/"))'
}

# the API stage's access log (plan 2026-11-08-access-log, step 2): the stage sends its log to ApiLogs, in a format holding
# the time, the caller, the path, the route and the answer. Read from the parsed template, never grepped.
# shellcheck disable=SC2016 # jq programs and the template's text, in single quotes
api_log_guard() {
  must "$1" "the stage has no AccessLogSettings" '.Resources.ApiStage.Properties.AccessLogSettings | type == "object"'
  must "$1" "the stage's access log does not go to ApiLogs" \
    '.Resources.ApiStage.Properties.AccessLogSettings.DestinationArn == {"Fn::GetAtt":["ApiLogs","Arn"]}'
  must "$1" "the stage's access log format is not JSON" \
    '.Resources.ApiStage.Properties.AccessLogSettings.Format | type == "string" and (try (fromjson | type == "object") catch false)'
  local what field
  for what in 'the time:$context.requestTime' 'the caller:$context.identity.sourceIp' 'the path:$context.path' 'the route:$context.routeKey' 'the answer:$context.status'; do
    field=${what#*:}
    must "$1" "the stage's access log format drops ${what%%:*} ($field)" \
      ".Resources.ApiStage.Properties.AccessLogSettings.Format | fromjson | [.[]] | index(\"$field\") != null"
  done
}

passes "the BFF's network: its group, the function in ridge's subnet, the box's rule (row 22)" bff_network_guard "$WORK/env.json"
refuses "  a BFF group that also sends anywhere (a third egress rule) is refused" "writing port on the box's group alone" \
  bff_network_guard "$(mut '.Resources.BffGroup.Properties.SecurityGroupEgress += [{"IpProtocol":"-1","CidrIp":"0.0.0.0/0"}]')"
refuses "  a BFF group that also sends to a third port on the box (the log's reading port) is refused" "writing port on the box's group alone" \
  bff_network_guard "$(mut '.Resources.BffGroup.Properties.SecurityGroupEgress += [{"IpProtocol":"tcp","FromPort":3185,"ToPort":3185,"DestinationSecurityGroupId":{"Fn::GetAtt":["BoxGroup","GroupId"]}}]')"
refuses "  a BFF group that sends the log's port to an address range is refused" "writing port on the box's group alone" \
  bff_network_guard "$(mut '.Resources.BffGroup.Properties.SecurityGroupEgress[1] |= (del(.DestinationSecurityGroupId) | .CidrIp = "10.0.0.0/16")')"
refuses "  a BFF group that lost the log's rule is refused" "writing port on the box's group alone" \
  bff_network_guard "$(mut '.Resources.BffGroup.Properties.SecurityGroupEgress |= .[0:1]')"
refuses "  a BFF group that lost its https out to S3 is refused (the watch could not list the copy's bucket)" "https out for S3" \
  bff_network_guard "$(mut '.Resources.BffGroup.Properties.SecurityGroupEgress |= .[0:2]')"
refuses "  a log rule on the box for the whole VPC is refused" "box's third rule" \
  bff_network_guard "$(mut '.Resources.BoxFromBffActivity.Properties |= (del(.SourceSecurityGroupId) | .CidrIp = "10.0.0.0/16")')"
refuses "  a log rule on the box from another group is refused" "box's third rule" \
  bff_network_guard "$(mut '.Resources.BoxFromBffActivity.Properties.SourceSecurityGroupId = {"Fn::GetAtt":["BoxGroup","GroupId"]}')"
refuses "  a log rule on the box for c-storage's port is refused" "box's third rule" \
  bff_network_guard "$(mut '.Resources.BoxFromBffActivity.Properties.FromPort = {"Ref":"BoxPort"}')"
refuses "  a box rule for the whole VPC is refused" "box's second rule" \
  bff_network_guard "$(mut '.Resources.BoxFromBff.Properties |= (del(.SourceSecurityGroupId) | .CidrIp = "10.0.0.0/16")')"
refuses "  a fourth rule on the box is refused" "other than BoxFromBff and BoxFromBffActivity opens the box" \
  bff_network_guard "$(mut '.Resources.BoxFromAny = {"Type":"AWS::EC2::SecurityGroupIngress","Properties":{"GroupId":{"Fn::GetAtt":["BoxGroup","GroupId"]},"IpProtocol":"tcp","FromPort":3181,"ToPort":3181,"CidrIp":"0.0.0.0/0"}}')"
refuses "  a function in another group is refused" "ridge's subnet under BffGroup alone" \
  bff_network_guard "$(mut '.Resources.Bff.Properties.VpcConfig.SecurityGroupIds = [{"Fn::GetAtt":["BoxGroup","GroupId"]}]')"
refuses "  a function out of the subnet is refused" "ridge's subnet under BffGroup alone" \
  bff_network_guard "$(mut 'del(.Resources.Bff.Properties.VpcConfig)')"
refuses "  a port with a default is refused" "BoxPort has a default" \
  bff_network_guard "$(mut '.Parameters.BoxPort.Default = 3181')"
refuses "  the log's port with a default is refused" "AuditPort has a default" \
  bff_network_guard "$(mut '.Parameters.AuditPort.Default = 3184')"

passes "the page rewrite, the behaviours and no error pages (row 25)" rewrite_guard "$WORK/env.json"
check "  a path with no extension is the app's page, a file is itself, the query is kept" "$rewrite_wanted" "$(rewrite_run "$WORK/env.json")"
check "  on app.<domain> and www.<domain> alone, / and /en (and /en/) are the landing's pages; /sign-up, a sign-in link, a file and an unlisted slug are as for any host, the query kept" "$rewrite_landing_wanted" "$(rewrite_run "$WORK/env.json" app.ridge.cr3do.dev "$rewrite_landing_paths")"
check "  and on www.<domain>, its twin, the same" "$rewrite_landing_wanted" "$(rewrite_run "$WORK/env.json" www.ridge.cr3do.dev "$rewrite_landing_paths")"
check "  the host is read without its case or a port" "$rewrite_landing_wanted" "$(rewrite_run "$WORK/env.json" APP.Ridge.cr3do.dev:443 "$rewrite_landing_paths")"
check "  likewise for www" "$rewrite_landing_wanted" "$(rewrite_run "$WORK/env.json" WWW.Ridge.cr3do.dev:443 "$rewrite_landing_paths")"
for other_host in acme.ridge.cr3do.dev operator.ridge.cr3do.dev ridge.cr3do.dev d111111abcdef8.cloudfront.net xapp.ridge.cr3do.dev wwwx.ridge.cr3do.dev acme.app.ridge.cr3do.dev acme.www.ridge.cr3do.dev; do
  check "  on $other_host every path is the app's, as before" "$rewrite_other_wanted" "$(rewrite_run "$WORK/env.json" "$other_host" "$rewrite_other_paths")"
done
check "  and on any host the app's table of paths is as before" "$rewrite_wanted" "$(rewrite_run "$WORK/env.json" acme.ridge.cr3do.dev)"
check "  a request with no host header is the app's" "$rewrite_other_wanted" "$(rewrite_run "$WORK/env.json" '' "$rewrite_other_paths")"
refuses "  an error page turned into the app's page is refused" "CustomErrorResponses" \
  rewrite_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.CustomErrorResponses = [{"ErrorCode":404,"ResponseCode":200,"ResponsePagePath":"/index.html"}]')"
refuses "  the rewrite on the /api/* behaviour is refused" "/api/* is not the one extra behaviour" \
  rewrite_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.CacheBehaviors[0].FunctionAssociations = [{"EventType":"viewer-request","FunctionARN":"x"}]')"
refuses "  a cached /api/* is refused" "/api/* is not the one extra behaviour" \
  rewrite_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.CacheBehaviors[0].CachePolicyId = "658327ea-f89d-4fab-a63d-7e88639e58f6"')"
refuses "  plain HTTP is refused" "admits plain HTTP" \
  rewrite_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.DefaultCacheBehavior.ViewerProtocolPolicy = "allow-all"')"
# a rewrite that sends every path to the page (files too) is not the wanted one
jq -c '.Resources.UiRewrite.Properties.FunctionCode = "function handler(event) { event.request.uri = \"/index.html\"; return event.request; }"' "$WORK/env.json" >"$WORK/env-rewrite-all.json"
check "  a rewrite that also takes the files is told apart" no "$([ "$(rewrite_run "$WORK/env-rewrite-all.json")" = "$rewrite_wanted" ] && echo yes || echo no)"
jq -c '.Resources.UiRewrite.Properties.FunctionCode |= gsub("return request;"; "request.querystring = {}; return request;")' "$WORK/env.json" >"$WORK/env-rewrite-query.json"
check "  and one that drops the query (the client's code)" no "$([ "$(rewrite_run "$WORK/env-rewrite-query.json")" = "$rewrite_wanted" ] && echo yes || echo no)"
jq -c '.Resources.UiRewrite.Properties.FunctionCode |= sub("label === .app. [|][|] label === .www."; "true")' "$WORK/env.json" >"$WORK/env-rewrite-anyhost.json"
check "  a rewrite that serves the landing on every host is told apart" no "$([ "$(rewrite_run "$WORK/env-rewrite-anyhost.json" acme.ridge.cr3do.dev "$rewrite_other_paths")" = "$rewrite_other_wanted" ] && echo yes || echo no)"
jq -c '.Resources.UiRewrite.Properties.FunctionCode |= sub("request.uri = ./landing/index.vi.html.;"; "request.uri = \"/landing/index.vi.html\"; request.querystring = {};")' "$WORK/env.json" >"$WORK/env-rewrite-landq.json"
check "  and one that drops the query on the landing's page" no "$([ "$(rewrite_run "$WORK/env-rewrite-landq.json" app.ridge.cr3do.dev "$rewrite_landing_paths")" = "$rewrite_landing_wanted" ] && echo yes || echo no)"

passes "the UI's bucket is private and read by the distribution alone (row 26)" bucket_guard "$WORK/env.json"
refuses "  a bucket that allows public policy is refused" "block all public access" \
  bucket_guard "$(mut '.Resources.UiBucket.Properties.PublicAccessBlockConfiguration.BlockPublicPolicy = false')"
# shellcheck disable=SC2016 # jq's program, in single quotes
refuses "  a policy that also admits everyone is refused" "distribution alone" \
  bucket_guard "$(mut '.Resources.UiBucketPolicy.Properties.PolicyDocument.Statement += [{"Effect":"Allow","Principal":"*","Action":"s3:GetObject","Resource":{"Fn::Sub":"${UiBucket.Arn}/*"}}]')"
refuses "  a policy that drops the distribution condition is refused" "distribution alone" \
  bucket_guard "$(mut 'del(.Resources.UiBucketPolicy.Properties.PolicyDocument.Statement[0].Condition)')"
refuses "  a website bucket is refused" "is a website" \
  bucket_guard "$(mut '.Resources.UiBucket.Properties.WebsiteConfiguration = {"IndexDocument":"index.html"}')"

# A plain Null key reads as YAML's null in cfn-lint ("E0000 Null key 'Null' not supported"), while the
# reader above takes every scalar as text and cannot see it: the condition operator is quoted.
check "no key of env.yml is a plain null word (the IAM condition operator Null is quoted)" 0 \
  "$(grep -cE '^[[:space:]]*(Null|null|NULL|~):' "$OPS_DIR/env.yml" || true)"
# CloudFormation refuses a template body over 51,200 bytes (ValidationError at the change set; env.yml was 51,510 on
# 2026-12-05, the night stop having grown it): each template stack.sh sends is held under it here, so CI's ops job is red first.
template_size_guard() { # <template...>: dies naming the first one over the limit
  local f n
  for f in "$@"; do
    n=$(wc -c <"$f" | tr -d ' ')
    [ "$n" -le 51200 ] || die "$(basename "$f") is $n bytes, over CloudFormation's 51,200-byte limit for a template body"
  done
}
passes "each template stack.sh sends is at most 51,200 bytes" template_size_guard "$OPS_DIR/env.yml" "$OPS_DIR/network.yml" "$OPS_DIR/github.yml"
{ cat "$OPS_DIR/env.yml"; head -c 600 /dev/zero | tr '\0' 'x' | sed 's/^/# /'; for i in 1 2 3 4 5 6 7 8 9 10 11 12; do head -c 600 /dev/zero | tr '\0' 'x' | sed 's/^/# /'; done; } >"$WORK/env-over.yml"
refuses "  a template over the limit is refused, naming its size" "env-over.yml is 5" template_size_guard "$WORK/env-over.yml"
passes "the deploy role holds exactly its actions (row 29)" deploy_role_guard "$WORK/env.json"
refuses "  one more action (cloudformation:UpdateStack) is refused" "actions are not the wanted ones" \
  deploy_role_guard "$(mut '.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[0].Action = ["cloudformation:DescribeStacks","cloudformation:UpdateStack"]')"
refuses "  a delete on the bucket is refused" "actions are not the wanted ones" \
  deploy_role_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action == "s3:PutObject") | .Action) = ["s3:PutObject","s3:DeleteObject"]')"
refuses "  a function setting free of the subnet and group is refused" "held to ridge's subnet" \
  deploy_role_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action == "lambda:UpdateFunctionConfiguration")) |= del(.Condition)')"
refuses "  a function setting that needs no subnet or group key (an empty list passes ForAllValues) is refused" "absent or empty" \
  deploy_role_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action == "lambda:UpdateFunctionConfiguration") | .Condition) |= del(.Null)')"
refuses "  and one that requires only the subnet key" "absent or empty" \
  deploy_role_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action == "lambda:UpdateFunctionConfiguration") | .Condition.Null) |= del(.["lambda:SecurityGroupIds"])')"
refuses "  a code right on every function is refused" "other than Bff" \
  deploy_role_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action == "lambda:UpdateFunctionCode") | .Resource) = "*"')"

passes "the function holds no key and no Environment, and is the 503 stub (row 30)" bff_keys_guard "$WORK/env.json" "$OPS_DIR/env.yml"
refuses "  an Environment on the function is refused" "holds an Environment" \
  bff_keys_guard "$(mut '.Resources.Bff.Properties.Environment = {"Variables":{"X":"y"}}')" "$OPS_DIR/env.yml"
refuses "  code that is not the stub is refused" "503 until the first deploy" \
  bff_keys_guard "$(mut '.Resources.Bff.Properties.Code = {"S3Bucket":"b","S3Key":"k"}')" "$OPS_DIR/env.yml"
echo 'SERVICE_ACCESS_KEY: x' >"$WORK/env-keyed.yml"
refuses "  a key's name in the template is refused" "names one of the BFF's keys" bff_keys_guard "$WORK/env.json" "$WORK/env-keyed.yml"

passes "the API is throttled to 25 a second, bursts of 100 (row 32)" throttle_guard "$WORK/env.json"
refuses "  a looser throttle is refused" "throttled to 25 a second" \
  throttle_guard "$(mut '.Resources.ApiStage.Properties.DefaultRouteSettings.ThrottlingRateLimit = 100')"
refuses "  no throttle is refused" "throttled to 25 a second" \
  throttle_guard "$(mut 'del(.Resources.ApiStage.Properties.DefaultRouteSettings)')"
refuses "  an invoke permission for every API is refused" "this API alone" \
  throttle_guard "$(mut '.Resources.ApiInvoke.Properties.SourceArn = "*"')"

# the function's memory is the 512 MB the load plan measured the 25 a second and the burst of 100 against: the stage's
# throttle says what the API lets in, this says what the function has to serve it. Read from the parsed template.
# shellcheck disable=SC2016 # jq programs and the template's text, in single quotes
memory_guard() {
  must "$1" "the function's memory is not 512 MB, the size the throttle of 25 a second and bursts of 100 was measured against" \
    '.Resources.Bff.Properties.MemorySize == 512'
}

passes "the function holds 512 MB, the memory the API's throttle was measured against" memory_guard "$WORK/env.json"
refuses "  a smaller function is refused" "memory is not 512 MB" \
  memory_guard "$(mut '.Resources.Bff.Properties.MemorySize = 256')"
refuses "  a larger function is refused" "memory is not 512 MB" \
  memory_guard "$(mut '.Resources.Bff.Properties.MemorySize = 1024')"
refuses "  a function with no memory size, left to the default of 128, is refused" "memory is not 512 MB" \
  memory_guard "$(mut 'del(.Resources.Bff.Properties.MemorySize)')"

passes "the API stage logs every call to ApiLogs, in a format of time, caller, path, route and answer" api_log_guard "$WORK/env.json"
refuses "  a stage with no access log settings is refused" "has no AccessLogSettings" \
  api_log_guard "$(mut 'del(.Resources.ApiStage.Properties.AccessLogSettings)')"
refuses "  an access log sent to the function's group is refused" "does not go to ApiLogs" \
  api_log_guard "$(mut '.Resources.ApiStage.Properties.AccessLogSettings.DestinationArn = {"Fn::GetAtt":["BffLogs","Arn"]}')"
refuses "  a format with the caller cut is refused" "drops the caller" \
  api_log_guard "$(mut '.Resources.ApiStage.Properties.AccessLogSettings.Format |= (fromjson | del(.ip) | tojson)')"

# the box's disk is the only copy of a deployment's records (plan 2026-11-08-backup-policy, step 1). Read from the
# parsed template, never grepped: a comment naming the setting is not the setting. Retain alone is legal on an
# instance - Snapshot is not, and the UpdateReplacePolicy page documents CloudFormation reverting it to Delete, so it would read as protection and not be.
volume_guard() {
  local inst='.Resources | to_entries[] | select(.value.Type == "AWS::EC2::Instance") | .value'
  # DeletionPolicy may be Retain or RetainExceptOnCreate (retain on every act but the creation's own rollback, which
  # deletes a box that never served); UpdateReplacePolicy takes Retain alone, RetainExceptOnCreate being a
  # DeletionPolicy value only.
  must "$1" "Box has a DeletionPolicy of Snapshot, which an instance cannot take: the UpdateReplacePolicy page documents CloudFormation reverting it to Delete" \
    '.Resources.Box.DeletionPolicy != "Snapshot"'
  must "$1" "Box has an UpdateReplacePolicy of Snapshot, which an instance cannot take: CloudFormation reverts it to Delete" \
    '.Resources.Box.UpdateReplacePolicy != "Snapshot"'
  must "$1" "Box has no DeletionPolicy of Retain or RetainExceptOnCreate" \
    '.Resources.Box.DeletionPolicy == "Retain" or .Resources.Box.DeletionPolicy == "RetainExceptOnCreate"'
  must "$1" "Box has no UpdateReplacePolicy of Retain" '.Resources.Box.UpdateReplacePolicy == "Retain"'
  must "$1" "an instance resource has no DeletionPolicy of Retain or RetainExceptOnCreate" \
    "[$inst | .DeletionPolicy] | all(. == \"Retain\" or . == \"RetainExceptOnCreate\")"
  must "$1" "an instance resource has no UpdateReplacePolicy of Retain" \
    "[$inst | .UpdateReplacePolicy] | all(. == \"Retain\")"
  must "$1" "Box's root device does not keep its disk on termination (DeleteOnTermination is not false)" \
    '.Resources.Box.Properties.BlockDeviceMappings | length == 1 and .[0].DeviceName == "/dev/xvda" and .[0].Ebs.DeleteOnTermination == false'
  must "$1" "an instance resource has a disk that does not keep itself on termination (DeleteOnTermination is not false)" \
    "[$inst | (.Properties.BlockDeviceMappings // []) as \$m | (\$m | length > 0) and all(\$m[]; .Ebs.DeleteOnTermination == false)] | all"
  must "$1" "Box's root device is not gp3, encrypted, at VolumeSize" \
    '.Resources.Box.Properties.BlockDeviceMappings[0].Ebs | .VolumeType == "gp3" and .Encrypted == true and .VolumeSize == {"Ref":"VolumeSize"}'
  # Any volume resource carries both policies (a volume can snapshot; Retain is legal too), so one added with none is refused.
  must "$1" "a volume resource has no DeletionPolicy and UpdateReplacePolicy of Retain or Snapshot" \
    '[.Resources | to_entries[] | select(.value.Type == "AWS::EC2::Volume") | .value | (.DeletionPolicy == "Retain" or .DeletionPolicy == "Snapshot") and (.UpdateReplacePolicy == "Retain" or .UpdateReplacePolicy == "Snapshot")] | all'
  must "$1" "RecordsVolume is not gp3, encrypted, in the box's zone, at RecordsVolumeSize" \
    '.Resources.RecordsVolume.Properties | .VolumeType == "gp3" and .Encrypted == true and .Size == {"Ref":"RecordsVolumeSize"} and .AvailabilityZone == {"Fn::GetAtt":["Subnet","AvailabilityZone"]}'
  must "$1" "RecordsVolume is not kept on a stack delete and a replacement" \
    '.Resources.RecordsVolume | (.DeletionPolicy == "Retain" or .DeletionPolicy == "Snapshot") and (.UpdateReplacePolicy == "Retain" or .UpdateReplacePolicy == "Snapshot")'
  must "$1" "RecordsAttachment does not attach RecordsVolume to Box" \
    '.Resources.RecordsAttachment.Properties | .InstanceId == {"Ref":"Box"} and .VolumeId == {"Ref":"RecordsVolume"}'
}

passes "the box keeps its disk: Retain on a stack delete and a replacement, and DeleteOnTermination false" volume_guard "$WORK/env.json"
refuses "  a box with no DeletionPolicy is refused" "Box has no DeletionPolicy of Retain or RetainExceptOnCreate" \
  volume_guard "$(mut 'del(.Resources.Box.DeletionPolicy)')"
refuses "  a box with no UpdateReplacePolicy is refused" "Box has no UpdateReplacePolicy of Retain" \
  volume_guard "$(mut 'del(.Resources.Box.UpdateReplacePolicy)')"
refuses "  a DeletionPolicy of Snapshot, which an instance reverts to Delete, is refused" "DeletionPolicy of Snapshot" \
  volume_guard "$(mut '.Resources.Box.DeletionPolicy = "Snapshot"')"
refuses "  an UpdateReplacePolicy of Snapshot is refused" "UpdateReplacePolicy of Snapshot" \
  volume_guard "$(mut '.Resources.Box.UpdateReplacePolicy = "Snapshot"')"
refuses "  a root device deleted on termination is refused" "DeleteOnTermination is not false" \
  volume_guard "$(mut '.Resources.Box.Properties.BlockDeviceMappings[0].Ebs.DeleteOnTermination = true')"
refuses "  a root device with no DeleteOnTermination (the default is true) is refused" "DeleteOnTermination is not false" \
  volume_guard "$(mut 'del(.Resources.Box.Properties.BlockDeviceMappings[0].Ebs.DeleteOnTermination)')"
refuses "  a second instance without both attributes is refused" "an instance resource has no DeletionPolicy" \
  volume_guard "$(mut '.Resources.Box2 = {"Type":"AWS::EC2::Instance","Properties":{}}')"
passes "  a DeletionPolicy of plain Retain is accepted too" volume_guard "$(mut '.Resources.Box.DeletionPolicy = "Retain"')"
refuses "  a Delete DeletionPolicy is refused" "Box has no DeletionPolicy of Retain or RetainExceptOnCreate" \
  volume_guard "$(mut '.Resources.Box.DeletionPolicy = "Delete"')"
refuses "  an UpdateReplacePolicy of RetainExceptOnCreate (a DeletionPolicy value only) is refused" "Box has no UpdateReplacePolicy of Retain" \
  volume_guard "$(mut '.Resources.Box.UpdateReplacePolicy = "RetainExceptOnCreate"')"
refuses "  a volume added with no policy is refused (row 5)" "a volume resource has no DeletionPolicy" \
  volume_guard "$(mut '.Resources.Volume2 = {"Type":"AWS::EC2::Volume","Properties":{}}')"
refuses "  a records disk with its policies removed is refused" "a volume resource has no DeletionPolicy" \
  volume_guard "$(mut 'del(.Resources.RecordsVolume.DeletionPolicy)')"
refuses "  a records disk that is not encrypted is refused (row 4)" "RecordsVolume is not gp3, encrypted" \
  volume_guard "$(mut '.Resources.RecordsVolume.Properties.Encrypted = false')"
refuses "  a records disk of another type is refused" "RecordsVolume is not gp3, encrypted" \
  volume_guard "$(mut '.Resources.RecordsVolume.Properties.VolumeType = "gp2"')"
refuses "  a records disk at a fixed size, not its parameter, is refused" "RecordsVolume is not gp3, encrypted" \
  volume_guard "$(mut '.Resources.RecordsVolume.Properties.Size = 8')"
refuses "  a records disk deleted with its stack is refused" "a volume resource has no DeletionPolicy" \
  volume_guard "$(mut '.Resources.RecordsVolume.DeletionPolicy = "Delete"')"
refuses "  a second instance with both attributes but a disk deleted on termination is refused" "an instance resource has a disk that does not keep itself" \
  volume_guard "$(mut '.Resources.Box2 = {"Type":"AWS::EC2::Instance","DeletionPolicy":"Retain","UpdateReplacePolicy":"Retain","Properties":{"BlockDeviceMappings":[{"DeviceName":"/dev/xvda","Ebs":{"DeleteOnTermination":true}}]}}')"

# box_port_guard <stack.sh>: dies unless the stack's parameters take BoxPort, for a creation and an update, from the unit's port
# shellcheck disable=SC2016 # jq programs and the template's text, in single quotes
box_port_guard() {
  [ "$(grep -c '^ *add_param BoxPort "\$BOX_PORT"$' "$1" || true)" = 1 ] || die "stack.sh does not pass BoxPort from the unit's port"
  grep -B2 '^ *add_param BoxPort' "$1" | grep -q '^ *add_param Env ' || die "BoxPort is not passed beside Env, on both paths"
}
passes "stack.sh passes BoxPort from the unit's port, on a creation and on an update" box_port_guard "$OPS_DIR/stack.sh"
# slack_params_guard <stack.sh>: dies unless the env branch calls add_slack_params once, beside the BoxPort line and before the creation/update split
# shellcheck disable=SC2016 # grep patterns, in single quotes
slack_params_guard() {
  [ "$(grep -c '^ *add_slack_params$' "$1" || true)" = 1 ] || die "stack.sh does not call add_slack_params once"
  grep -B3 '^ *add_slack_params$' "$1" | grep -q '^ *add_param BoxPort ' || die "add_slack_params is not called beside BoxPort, before the creation and update paths split"
}
passes "stack.sh appends the Slack IDs once, before the creation and update paths split" slack_params_guard "$OPS_DIR/stack.sh"
grep -v '^ *add_slack_params$' "$OPS_DIR/stack.sh" >"$WORK/stack-noslack.sh"
refuses "  a stack.sh that forgets the Slack IDs is refused" "does not call add_slack_params once" slack_params_guard "$WORK/stack-noslack.sh"
grep -v 'add_param BoxPort' "$OPS_DIR/stack.sh" >"$WORK/stack-noport.sh"
refuses "  a stack.sh that forgets the port is refused" "does not pass BoxPort" box_port_guard "$WORK/stack-noport.sh"
# audit_port_guard <stack.sh>: dies unless the env branch passes AuditPort once, from the log's unit's port, beside BoxPort
# shellcheck disable=SC2016 # grep patterns, in single quotes
audit_port_guard() {
  [ "$(grep -c '^ *add_param AuditPort "\$AUDIT_PORT"$' "$1" || true)" = 1 ] || die "stack.sh does not pass AuditPort from the log's unit's port"
  grep -B1 '^ *add_param AuditPort' "$1" | grep -q '^ *add_param BoxPort ' || die "AuditPort is not passed beside BoxPort, on both paths"
}
passes "stack.sh passes AuditPort from the log's unit's port, on a creation and on an update" audit_port_guard "$OPS_DIR/stack.sh"
grep -v 'add_param AuditPort' "$OPS_DIR/stack.sh" >"$WORK/stack-noaudit.sh"
refuses "  a stack.sh that forgets the log's port is refused" "does not pass AuditPort" audit_port_guard "$WORK/stack-noaudit.sh"
check "the log's port is read from its unit, and is not the store's" "3184 3181" "$AUDIT_PORT $BOX_PORT"

echo "== the watch (plan 2026-11-11-slack-alarm, step 2, and the lost-entry watch): five alarms to one topic, the channel behind two IDs and a deny-all guardrail"
# watch_guard <template json>: dies naming what is wrong. Read from the parsed template, never grepped.
# Each case below names the one mutation that must turn it red.
# shellcheck disable=SC2016 # jq programs and the template's ${Env}, in single quotes
watch_guard() {
  local alarm
  # row 1: each alarm sends its alarm and its return to normal to Alerts, and nowhere else
  for alarm in AlarmCalls AlarmErrors AlarmRefusals AlarmBox AlarmLostEntry AlarmGate AlarmWatch AlarmWatchSilent; do
    must "$1" "$alarm does not send its alarm to Alerts alone" \
      ".Resources.$alarm.Properties.AlarmActions == [{\"Ref\":\"Alerts\"}]"
    must "$1" "$alarm does not send its return to normal to Alerts alone" \
      ".Resources.$alarm.Properties.OKActions == [{\"Ref\":\"Alerts\"}]"
    must "$1" "$alarm sends something on missing data besides its own rule" \
      ".Resources.$alarm.Properties.InsufficientDataActions == null"
    must "$1" "$alarm is not an alarm on the watch's own topic and a condition-free resource" \
      ".Resources.$alarm | .Type == \"AWS::CloudWatch::Alarm\" and .Condition == null"
  done
  # every alarm's whole rule, pinned: operator, threshold, period, evaluation periods, statistic, switched on, every datapoint counted
  must "$1" "AlarmCalls, AlarmErrors, AlarmRefusals, AlarmLostEntry or AlarmGate is not Sum, 300 s, one period, threshold 1, at or above, switched on, every datapoint counted" \
    '[.Resources.AlarmCalls, .Resources.AlarmErrors, .Resources.AlarmRefusals, .Resources.AlarmLostEntry, .Resources.AlarmGate] | all(.Properties | .Statistic == "Sum" and .Period == 300 and .EvaluationPeriods == 1 and .Threshold == 1 and .ComparisonOperator == "GreaterThanOrEqualToThreshold" and (.ActionsEnabled | . == null or . == true) and (.DatapointsToAlarm // .EvaluationPeriods) == .EvaluationPeriods)'
  must "$1" "AlarmBox is not Maximum, 60 s, three periods, threshold 1, at or above, switched on, every datapoint counted" \
    '.Resources.AlarmBox.Properties | .Statistic == "Maximum" and .Period == 60 and .EvaluationPeriods == 3 and .Threshold == 1 and .ComparisonOperator == "GreaterThanOrEqualToThreshold" and (.ActionsEnabled | . == null or . == true) and (.DatapointsToAlarm // .EvaluationPeriods) == .EvaluationPeriods'
  must "$1" "a resource other than the seven alarms, the sign-up alarm, the start alarm and the channel acts on Alerts" \
    '[.Resources | to_entries[] | select(.value.Properties | tostring | test("\"Ref\":\"Alerts\"")) | .key] | sort == ["AlarmBox","AlarmCalls","AlarmErrors","AlarmGate","AlarmLostEntry","AlarmRefusals","AlarmSignUp","AlarmStart","AlarmWatch","AlarmWatchSilent","AlertsChannel"]'
  # row 2: the calls alarm reads the count of the back end's own "request completed" lines at 500 or above, in this stack's namespace;
  # the gate alarm reads the count of the access log's 429s; a stack with no calls is no failure (the words the filters hold
  # against what is written: call_words_guard)
  must "$1" "BffCallErrorsFilter is not a filter on BffLogs that counts one for each \"request completed\" line answered at 500 or above, in this stack's own namespace" \
    '.Resources.BffCallErrorsFilter | .Type == "AWS::Logs::MetricFilter" and .Condition == null and .Properties.LogGroupName == {"Ref":"BffLogs"} and .Properties.FilterPattern == "{ $.msg = \"request completed\" && $.res.statusCode >= 500 }" and .Properties.MetricTransformations == [{"MetricNamespace":{"Fn::Sub":"credo-${Env}"},"MetricName":"CallsFailed","MetricValue":"1"}]'
  must "$1" "AlarmCalls does not read the count BffCallErrorsFilter makes (Sum, 300 s, one period, threshold 1, at or above, no call failing counting as no failure)" \
    '.Resources | .AlarmCalls.Properties as $a | .BffCallErrorsFilter.Properties.MetricTransformations[0] as $m | $a.Namespace == $m.MetricNamespace and $a.MetricName == $m.MetricName and $a.Dimensions == null and $a.Statistic == "Sum" and $a.Period == 300 and $a.EvaluationPeriods == 1 and $a.Threshold == 1 and $a.ComparisonOperator == "GreaterThanOrEqualToThreshold" and $a.TreatMissingData == "notBreaching"'
  must "$1" "ApiGateFilter is not a filter on ApiLogs that counts one for each access-log line whose status is 429, in this stack's own namespace" \
    '.Resources.ApiGateFilter | .Type == "AWS::Logs::MetricFilter" and .Condition == null and .Properties.LogGroupName == {"Ref":"ApiLogs"} and .Properties.FilterPattern == "{ $.status = \"429\" }" and .Properties.MetricTransformations == [{"MetricNamespace":{"Fn::Sub":"credo-${Env}"},"MetricName":"CallsRefusedAtGate","MetricValue":"1"}]'
  must "$1" "AlarmGate does not read the count ApiGateFilter makes (Sum, 300 s, one period, threshold 1, at or above, no refusal counting as no failure)" \
    '.Resources | .AlarmGate.Properties as $a | .ApiGateFilter.Properties.MetricTransformations[0] as $m | $a.Namespace == $m.MetricNamespace and $a.MetricName == $m.MetricName and $a.Dimensions == null and $a.Statistic == "Sum" and $a.Period == 300 and $a.EvaluationPeriods == 1 and $a.Threshold == 1 and $a.ComparisonOperator == "GreaterThanOrEqualToThreshold" and $a.TreatMissingData == "notBreaching"'
  # row 3: the errors and the refusals alarms read this stack's own function
  must "$1" "AlarmErrors does not read this stack's function Errors" \
    '.Resources.AlarmErrors.Properties | .Namespace == "AWS/Lambda" and .MetricName == "Errors" and .Dimensions == [{"Name":"FunctionName","Value":{"Ref":"Bff"}}] and .Statistic == "Sum" and .TreatMissingData == "notBreaching"'
  must "$1" "AlarmRefusals does not read this stack's function Throttles" \
    '.Resources.AlarmRefusals.Properties | .Namespace == "AWS/Lambda" and .MetricName == "Throttles" and .Dimensions == [{"Name":"FunctionName","Value":{"Ref":"Bff"}}] and .Statistic == "Sum" and .TreatMissingData == "notBreaching"'
  # row 4: the box alarm reads this stack's own box, and a box reporting nothing for three minutes is down
  must "$1" "AlarmBox does not read this stack's box StatusCheckFailed" \
    '.Resources.AlarmBox.Properties | .Namespace == "AWS/EC2" and .MetricName == "StatusCheckFailed" and .Dimensions == [{"Name":"InstanceId","Value":{"Ref":"Box"}}]'
  # case 19 of docs/plans/2026-11-18-ridge-night-stop.md: a stopped box reports nothing, and the alarm keeps its state through it
  must "$1" "AlarmBox does not count three minutes of failed reports as down, or does not keep its state through missing data with the night on, and read it as down with the night off (a stopped box reports none)" \
    '.Resources.AlarmBox.Properties | .Period == 60 and .EvaluationPeriods == 3 and .Threshold == 1 and .TreatMissingData == {"Fn::If":["HasNight","ignore","breaching"]}'
  # row 5: with no Slack IDs the topic and the five alarms stay, the channel and its role go
  must "$1" "HasSlack is not both IDs given" \
    '.Conditions.HasSlack == {"Fn::And":[{"Fn::Not":[{"Fn::Equals":[{"Ref":"SlackWorkspaceId"},"none"]}]},{"Fn::Not":[{"Fn::Equals":[{"Ref":"SlackChannelId"},"none"]}]}]}'
  must "$1" "the topic is not made with no Slack IDs" '.Resources.Alerts | .Type == "AWS::SNS::Topic" and .Condition == null'
  must "$1" "the channel and its role are not both held to HasSlack" \
    '.Resources | (.AlertsChannel.Condition == "HasSlack") and (.AlertsChannelRole.Condition == "HasSlack") and ([.[] | select(.Condition == "HasSlack")] | length) == 2'
  # row 6: the channel's role grants nothing, and the guardrail is the managed deny-all, not AWS's default
  must "$1" "the channel's role holds a policy" \
    '.Resources.AlertsChannelRole.Properties | .Policies == null and .ManagedPolicyArns == null'
  must "$1" "the channel's guardrail is not AWS's deny-all alone (unset is AdministratorAccess)" \
    '.Resources.AlertsChannel.Properties.GuardrailPolicies == [{"Fn::Sub":"arn:${AWS::Partition}:iam::aws:policy/AWSDenyAll"}]'
  must "$1" "the channel logs errors" '.Resources.AlertsChannel.Properties.LoggingLevel == "ERROR"'
  must "$1" "the channel's role is not the channel's own, or the channel does not read the topic" \
    '.Resources.AlertsChannel.Properties | .IamRoleArn == {"Fn::GetAtt":["AlertsChannelRole","Arn"]} and .SnsTopicArns == [{"Ref":"Alerts"}]'
  # row 7: both IDs are parameters defaulting to none; the channel reads them by Ref; a typed name fails the pattern
  must "$1" "a Slack ID does not default to none" \
    '.Parameters | .SlackWorkspaceId.Default == "none" and .SlackChannelId.Default == "none"'
  must "$1" "the channel does not read both IDs from the parameters" \
    '.Resources.AlertsChannel.Properties | .SlackWorkspaceId == {"Ref":"SlackWorkspaceId"} and .SlackChannelId == {"Ref":"SlackChannelId"}'
  must "$1" "an ID's pattern admits a channel's typed name, or refuses an ID or none" \
    '.Parameters as $p | ($p.SlackChannelId.AllowedPattern as $c | ($p.SlackWorkspaceId.AllowedPattern) as $w | ("alerts-ridge" | test($c) | not) and ("C01ABCDEF" | test($c)) and ("none" | test($c)) and ("my-workspace" | test($w) | not) and ("T01ABCDEF" | test($w)) and ("none" | test($w)))'
  # the lost-entry watch: the filter counts the function's own log lines that say an entry was lost, by the line's msg; the
  # alarm reads that count (the words the filter holds against the back end's: lost_entry_words_guard)
  must "$1" "BffLostEntryFilter is not a filter on BffLogs that counts one for each line whose msg is one of the two lost-entry messages, in this stack's own namespace" \
    '.Resources.BffLostEntryFilter | .Type == "AWS::Logs::MetricFilter" and .Condition == null and .Properties.LogGroupName == {"Ref":"BffLogs"} and .Properties.FilterPattern == "{ $.msg = \"audit entry lost\" || $.msg = \"audit entry lost: the log is not configured\" }" and .Properties.MetricTransformations == [{"MetricNamespace":{"Fn::Sub":"credo-${Env}"},"MetricName":"AuditEntriesLost","MetricValue":"1"}]'
  must "$1" "AlarmLostEntry does not read the count BffLostEntryFilter makes (Sum, 300 s, one period, threshold 1, at or above, no entry lost counting as no failure)" \
    '.Resources | .AlarmLostEntry.Properties as $a | .BffLostEntryFilter.Properties.MetricTransformations[0] as $m | $a.Namespace == $m.MetricNamespace and $a.MetricName == $m.MetricName and $a.Dimensions == null and $a.Statistic == "Sum" and $a.Period == 300 and $a.EvaluationPeriods == 1 and $a.Threshold == 1 and $a.ComparisonOperator == "GreaterThanOrEqualToThreshold" and $a.TreatMissingData == "notBreaching"'
  # the sign-up watch: the filter counts the one fixed line the sign-up route logs, by its msg; the alarm reads that count over
  # one minute and sends its alarm alone (no return to normal), its text holding nothing of the company (the words the filter
  # holds against the back end's: sign_up_words_guard)
  must "$1" "BffSignUpFilter is not a filter on BffLogs that counts one for each line whose msg is the sign-up line, in this stack's own namespace" \
    '.Resources.BffSignUpFilter | .Type == "AWS::Logs::MetricFilter" and .Condition == null and .Properties.LogGroupName == {"Ref":"BffLogs"} and .Properties.FilterPattern == "{ $.msg = \"company asks to start\" }" and .Properties.MetricTransformations == [{"MetricNamespace":{"Fn::Sub":"credo-${Env}"},"MetricName":"SignUpsSent","MetricValue":"1"}]'
  must "$1" "AlarmSignUp does not read the count BffSignUpFilter makes (Sum, 60 s, one period, threshold 1, at or above, no sign-up counting as no failure)" \
    '.Resources | .AlarmSignUp.Properties as $a | .BffSignUpFilter.Properties.MetricTransformations[0] as $m | $a.Namespace == $m.MetricNamespace and $a.MetricName == $m.MetricName and $a.Dimensions == null and $a.Statistic == "Sum" and $a.Period == 60 and $a.EvaluationPeriods == 1 and $a.Threshold == 1 and $a.ComparisonOperator == "GreaterThanOrEqualToThreshold" and $a.TreatMissingData == "notBreaching" and (.AlarmSignUp | .Type == "AWS::CloudWatch::Alarm" and .Condition == null) and ($a.DatapointsToAlarm // $a.EvaluationPeriods) == 1 and ($a.ActionsEnabled | . == null or . == true)'
  must "$1" "AlarmSignUp does not send its alarm to Alerts alone, with no return to normal and nothing on missing data" \
    '.Resources.AlarmSignUp.Properties | .AlarmActions == [{"Ref":"Alerts"}] and .OKActions == null and .InsufficientDataActions == null'
  must "$1" "AlarmSignUp's text holds more than the fixed words (a name, a code or a phone cannot reach it: it is a template string with the environment's name alone)" \
    '.Resources.AlarmSignUp.Properties.AlarmDescription["Fn::Sub"] | test("\\$\\{[^E]") | not'
  # the watch of the copy and the two disks (piece watch-copy; bff/src/watch.ts): the back end's own function is handed a `watch` event
  # every 10 minutes by the scheduler, writes `watch` once a run and `watch fault` once a fault; the first is read for a silence, the
  # second for a fault (the words the filters hold against the back end's: watch_words_guard)
  must "$1" "WatchFaultFilter is not a filter on BffLogs that counts one for each line whose msg is watch fault, in this stack's own namespace" \
    '.Resources.WatchFaultFilter | .Type == "AWS::Logs::MetricFilter" and .Condition == null and .Properties.LogGroupName == {"Ref":"BffLogs"} and .Properties.FilterPattern == "{ $.msg = \"watch fault\" }" and .Properties.MetricTransformations == [{"MetricNamespace":{"Fn::Sub":"credo-${Env}"},"MetricName":"WatchFaults","MetricValue":"1"}]'
  must "$1" "AlarmWatch does not read the count WatchFaultFilter makes (Sum, 600 s, one period, threshold 1, at or above, no fault counting as no failure)" \
    '.Resources | .AlarmWatch.Properties as $a | .WatchFaultFilter.Properties.MetricTransformations[0] as $m | $a.Namespace == $m.MetricNamespace and $a.MetricName == $m.MetricName and $a.Dimensions == null and $a.Statistic == "Sum" and $a.Period == 600 and $a.EvaluationPeriods == 1 and $a.Threshold == 1 and $a.ComparisonOperator == "GreaterThanOrEqualToThreshold" and $a.TreatMissingData == "notBreaching" and (.AlarmWatch.Properties.DatapointsToAlarm // 1) == 1'
  must "$1" "WatchRanFilter is not a filter on BffLogs that counts one for each line whose msg is watch, in this stack's own namespace" \
    '.Resources.WatchRanFilter | .Type == "AWS::Logs::MetricFilter" and .Condition == null and .Properties.LogGroupName == {"Ref":"BffLogs"} and .Properties.FilterPattern == "{ $.msg = \"watch\" }" and .Properties.MetricTransformations == [{"MetricNamespace":{"Fn::Sub":"credo-${Env}"},"MetricName":"WatchRan","MetricValue":"1"}]'
  must "$1" "AlarmWatchSilent does not read the count WatchRanFilter makes (Sum over 30 minutes, below 1, a silence breaching, and ignored with the night on)" \
    '.Resources | .AlarmWatchSilent.Properties as $a | .WatchRanFilter.Properties.MetricTransformations[0] as $m | $a.Namespace == $m.MetricNamespace and $a.MetricName == $m.MetricName and $a.Dimensions == null and $a.Statistic == "Sum" and $a.Period == 1800 and $a.EvaluationPeriods == 1 and $a.Threshold == 1 and $a.ComparisonOperator == "LessThanThreshold" and $a.TreatMissingData == {"Fn::If":["HasNight","ignore","breaching"]}'
  must "$1" "AlarmWatch's text does not send the human to ops/check.sh, or AlarmWatchSilent's does not say the watch is silent" \
    '.Resources | (.AlarmWatch.Properties.AlarmDescription["Fn::Sub"] | contains("the watch found a fault: run ops/check.sh ${Env}")) and (.AlarmWatchSilent.Properties.AlarmDescription["Fn::Sub"] | contains("the watch has gone silent"))'
  must "$1" "the watch's schedule is not every 10 minutes (9:00 to 21:50 +07 with the night on), in UTC, at the minute, once, with no retry, calling this stack's function with the copy's bucket and the two full-copy folders" \
    '.Resources.WatchSchedule | .Type == "AWS::Scheduler::Schedule" and .Condition == null and .Properties.ScheduleExpression == {"Fn::If":["HasNight","cron(*/10 2-14 * * ? *)","rate(10 minutes)"]} and .Properties.ScheduleExpressionTimezone == "UTC" and .Properties.FlexibleTimeWindow == {"Mode":"OFF"} and .Properties.State == "ENABLED" and .Properties.Target == {"Arn":{"Fn::GetAtt":["Bff","Arn"]},"RoleArn":{"Fn::GetAtt":["WatchRole","Arn"]},"RetryPolicy":{"MaximumRetryAttempts":0},"Input":{"Fn::Sub":"{\"watch\":{\"bucket\":\"${CopyBucket}\",\"prefixes\":[\"Box/records/0009/\",\"Box/activity/0009/\"]}}"}}'
  must "$1" "the watch's role does not hold the one action, lambda:InvokeFunction, on this stack's function alone, for the scheduler of this account alone" \
    '.Resources.WatchRole.Properties | (.Policies | length) == 1 and .Policies[0].PolicyDocument.Statement == [{"Sid":"InvokeTheBackEndAlone","Effect":"Allow","Action":"lambda:InvokeFunction","Resource":{"Fn::GetAtt":["Bff","Arn"]}}] and .AssumeRolePolicyDocument.Statement[0].Principal == {"Service":"scheduler.amazonaws.com"} and .AssumeRolePolicyDocument.Statement[0].Condition == {"StringEquals":{"aws:SourceAccount":{"Ref":"AWS::AccountId"}}}'
  must "$1" "the back end's role does not hold s3:ListBucket on the copy's bucket alone, limited to the two folders of full copies (no read of an object)" \
    '[.Resources.BffRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "ListFullCopies")] == [{"Sid":"ListFullCopies","Effect":"Allow","Action":"s3:ListBucket","Resource":{"Fn::GetAtt":["CopyBucket","Arn"]},"Condition":{"StringEquals":{"s3:prefix":["Box/records/0009/","Box/activity/0009/"]}}}] and ([.Resources.BffRole.Properties.Policies[0].PolicyDocument.Statement[] | .Action | tostring | select(test("s3:"))] | length) == 1'
  # row 10: each alarm's description says in plain words which environment and what failed
  must "$1" "an alarm's description does not name the environment and what failed" \
    '[.Resources | to_entries[] | select(.key | startswith("Alarm")) | {k: .key, d: (.value.Properties.AlarmDescription["Fn::Sub"] // "")}] | map(select(.d | contains("${Env}"))) | map({(.k): .d}) | add | (.AlarmCalls | contains("calls are failing inside")) and (.AlarmGate | contains("front gate refused calls")) and (.AlarmErrors | contains("back end is failing")) and (.AlarmRefusals | contains("refusing work")) and (.AlarmBox | contains("box is down")) and (.AlarmLostEntry | contains("an entry was lost")) and (.AlarmSignUp | contains("a company asks to start"))'
}
passes "the watch: the alarms to one topic, the channel behind two IDs, nothing granted" watch_guard "$WORK/env.json"
refuses "  an alarm that sends to a second topic is refused (row 1)" "AlarmErrors does not send its alarm to Alerts alone" \
  watch_guard "$(mut '.Resources.AlarmErrors.Properties.AlarmActions += [{"Ref":"Other"}]')"
refuses "  an alarm with no return to normal is refused (row 1)" "AlarmBox does not send its return to normal" \
  watch_guard "$(mut 'del(.Resources.AlarmBox.Properties.OKActions)')"
refuses "  a resource beyond the seven alarms, the start alarm and the channel acting on the topic is refused (row 1)" "a resource other than the seven alarms, the sign-up alarm, the start alarm and the channel acts on Alerts" \
  watch_guard "$(mut '.Resources.Extra = {"Type":"AWS::CloudWatch::Alarm","Properties":{"AlarmActions":[{"Ref":"Alerts"}]}}')"
refuses "  a calls alarm on another metric than the filter's is refused (row 2)" "AlarmCalls does not read the count" \
  watch_guard "$(mut '.Resources.AlarmCalls.Properties.MetricName = "5xx"')"
refuses "  a calls alarm that reads the door's own 5xx again is refused (row 2)" "AlarmCalls does not read the count" \
  watch_guard "$(mut '.Resources.AlarmCalls.Properties.Dimensions = [{"Name":"ApiId","Value":{"Ref":"Api"}}]')"
refuses "  a calls alarm that counts no calls as a failure is refused (row 2)" "AlarmCalls does not read the count" \
  watch_guard "$(mut '.Resources.AlarmCalls.Properties.TreatMissingData = "breaching"')"
refuses "  a calls filter on another group is refused (row 2)" "BffCallErrorsFilter is not a filter on BffLogs" \
  watch_guard "$(mut '.Resources.BffCallErrorsFilter.Properties.LogGroupName = {"Ref":"ApiLogs"}')"
refuses "  a calls filter that counts a status under 500 is refused (row 2)" "BffCallErrorsFilter is not a filter on BffLogs" \
  watch_guard "$(mut '.Resources.BffCallErrorsFilter.Properties.FilterPattern = "{ $.msg = \"request completed\" && $.res.statusCode >= 400 }"')"
refuses "  a gate filter on the function's group is refused (row 2)" "ApiGateFilter is not a filter on ApiLogs" \
  watch_guard "$(mut '.Resources.ApiGateFilter.Properties.LogGroupName = {"Ref":"BffLogs"}')"
refuses "  a gate filter that counts a 500 is refused (row 2)" "ApiGateFilter is not a filter on ApiLogs" \
  watch_guard "$(mut '.Resources.ApiGateFilter.Properties.FilterPattern = "{ $.status = \"500\" }"')"
refuses "  a gate alarm on another metric than the filter's is refused (row 2)" "AlarmGate does not read the count" \
  watch_guard "$(mut '.Resources.AlarmGate.Properties.MetricName = "Other"')"
refuses "  a gate alarm that counts no refusal as a failure is refused (row 2)" "AlarmGate does not read the count" \
  watch_guard "$(mut '.Resources.AlarmGate.Properties.TreatMissingData = "breaching"')"
refuses "  a gate alarm that sends to a second topic is refused (row 2)" "AlarmGate does not send its alarm to Alerts alone" \
  watch_guard "$(mut '.Resources.AlarmGate.Properties.AlarmActions += [{"Ref":"Other"}]')"
refuses "  an errors alarm on another function is refused (row 3)" "AlarmErrors does not read this stack's function" \
  watch_guard "$(mut '.Resources.AlarmErrors.Properties.Dimensions[0].Value = "other-function"')"
refuses "  a refusals alarm on the wrong metric is refused (row 3)" "AlarmRefusals does not read this stack's function" \
  watch_guard "$(mut '.Resources.AlarmRefusals.Properties.MetricName = "Errors"')"
refuses "  a box alarm on another instance is refused (row 4)" "AlarmBox does not read this stack's box" \
  watch_guard "$(mut '.Resources.AlarmBox.Properties.Dimensions[0].Value = "i-0123456789abcdef0"')"
refuses "  a box alarm that reads missing data as normal is refused (row 4)" "AlarmBox does not count three minutes" \
  watch_guard "$(mut '.Resources.AlarmBox.Properties.TreatMissingData = "notBreaching"')"
refuses "  a box alarm that reads missing data as down even with the night on, so each night's stop sends a message, is refused (case 19)" "keep its state through missing data" \
  watch_guard "$(mut '.Resources.AlarmBox.Properties.TreatMissingData = "breaching"')"
refuses "  a box alarm that ignores missing data even with the night off, so a box stopped or gone raises nothing, is refused (case 19)" "keep its state through missing data" \
  watch_guard "$(mut '.Resources.AlarmBox.Properties.TreatMissingData = {"Fn::If":["HasNight","ignore","ignore"]}')"
refuses "  a box alarm that reads missing data as down with the night on and off both, is refused (case 19)" "keep its state through missing data" \
  watch_guard "$(mut '.Resources.AlarmBox.Properties.TreatMissingData = {"Fn::If":["HasNight","breaching","breaching"]}')"
refuses "  an extra resource beside the start alarm acting on the topic is refused" "the start alarm and the channel acts on Alerts" \
  watch_guard "$(mut '.Resources.AlarmNight2 = {"Type":"AWS::CloudWatch::Alarm","Properties":{"AlarmActions":[{"Ref":"Alerts"}]}}')"
refuses "  a channel made with no Slack IDs is refused (row 5)" "the channel and its role are not both held to HasSlack" \
  watch_guard "$(mut 'del(.Resources.AlertsChannel.Condition)')"
refuses "  a topic that waits for the IDs is refused (row 5)" "the topic is not made with no Slack IDs" \
  watch_guard "$(mut '.Resources.Alerts.Condition = "HasSlack"')"
refuses "  a condition that wants one ID only is refused (row 5)" "HasSlack is not both IDs given" \
  watch_guard "$(mut '.Conditions.HasSlack = {"Fn::Not":[{"Fn::Equals":[{"Ref":"SlackChannelId"},"none"]}]}')"
refuses "  a channel role with a policy is refused (row 6)" "the channel's role holds a policy" \
  watch_guard "$(mut '.Resources.AlertsChannelRole.Properties.ManagedPolicyArns = ["arn:aws:iam::aws:policy/ReadOnlyAccess"]')"
refuses "  a channel with no guardrail (AWS then applies AdministratorAccess) is refused (row 6)" "the channel's guardrail is not AWS's deny-all" \
  watch_guard "$(mut 'del(.Resources.AlertsChannel.Properties.GuardrailPolicies)')"
refuses "  AdministratorAccess as the guardrail is refused (row 6)" "the channel's guardrail is not AWS's deny-all" \
  watch_guard "$(mut '.Resources.AlertsChannel.Properties.GuardrailPolicies = ["arn:aws:iam::aws:policy/AdministratorAccess"]')"
refuses "  a Slack ID with a real-looking default is refused (row 7)" "a Slack ID does not default to none" \
  watch_guard "$(mut '.Parameters.SlackChannelId.Default = "C01ABCDEF"')"
refuses "  a channel with its ID written in is refused (row 7)" "the channel does not read both IDs from the parameters" \
  watch_guard "$(mut '.Resources.AlertsChannel.Properties.SlackChannelId = "C01ABCDEF"')"
refuses "  a channel ID pattern that admits a typed name is refused (row 7)" "admits a channel's typed name" \
  watch_guard "$(mut '.Parameters.SlackChannelId.AllowedPattern = "^(none|[A-Za-z0-9-]+)$"')"
refuses "  an alarm description that names no environment is refused (row 10)" "an alarm's description does not name the environment" \
  watch_guard "$(mut '.Resources.AlarmCalls.Properties.AlarmDescription = {"Fn::Sub":"the app'"'"'s calls are failing."}')"
# shellcheck disable=SC2016 # the template's ${Env}, in single quotes
refuses "  an alarm description that says nothing of what failed is refused (row 10)" "an alarm's description does not name the environment" \
  watch_guard "$(mut '.Resources.AlarmBox.Properties.AlarmDescription = {"Fn::Sub":"${Env}: an alarm."}')"

refuses "  a lost-entry filter on another group is refused" "BffLostEntryFilter is not a filter on BffLogs" \
  watch_guard "$(mut '.Resources.BffLostEntryFilter.Properties.LogGroupName = {"Ref":"ApiLogs"}')"
refuses "  a lost-entry filter that counts a loose word is refused" "BffLostEntryFilter is not a filter on BffLogs" \
  watch_guard "$(mut '.Resources.BffLostEntryFilter.Properties.FilterPattern = "lost"')"
refuses "  a lost-entry filter that drops the unconfigured line is refused" "BffLostEntryFilter is not a filter on BffLogs" \
  watch_guard "$(mut '.Resources.BffLostEntryFilter.Properties.FilterPattern = "{ $.msg = \"audit entry lost\" }"')"
refuses "  a lost-entry alarm on another metric than the filter's is refused" "AlarmLostEntry does not read the count" \
  watch_guard "$(mut '.Resources.AlarmLostEntry.Properties.MetricName = "Other"')"
refuses "  a lost-entry alarm that counts no lost entry as a failure is refused" "AlarmLostEntry does not read the count" \
  watch_guard "$(mut '.Resources.AlarmLostEntry.Properties.TreatMissingData = "breaching"')"
refuses "  a lost-entry alarm that sends to a second topic is refused" "AlarmLostEntry does not send its alarm to Alerts alone" \
  watch_guard "$(mut '.Resources.AlarmLostEntry.Properties.AlarmActions += [{"Ref":"Other"}]')"
refuses "  a sign-up filter on another group is refused" "BffSignUpFilter is not a filter on BffLogs" \
  watch_guard "$(mut '.Resources.BffSignUpFilter.Properties.LogGroupName = {"Ref":"ApiLogs"}')"
refuses "  a sign-up filter that counts a loose word is refused" "BffSignUpFilter is not a filter on BffLogs" \
  watch_guard "$(mut '.Resources.BffSignUpFilter.Properties.FilterPattern = "company"')"
refuses "  a sign-up alarm on another metric than the filter's is refused" "AlarmSignUp does not read the count" \
  watch_guard "$(mut '.Resources.AlarmSignUp.Properties.MetricName = "Other"')"
refuses "  a sign-up alarm that counts no sign-up as a failure is refused" "AlarmSignUp does not read the count" \
  watch_guard "$(mut '.Resources.AlarmSignUp.Properties.TreatMissingData = "breaching"')"
refuses "  a sign-up alarm over five minutes, which would wait longer to tell, is refused" "AlarmSignUp does not read the count" \
  watch_guard "$(mut '.Resources.AlarmSignUp.Properties.Period = 300')"
refuses "  a sign-up alarm that also sends its return to normal is refused" "AlarmSignUp does not send its alarm to Alerts alone" \
  watch_guard "$(mut '.Resources.AlarmSignUp.Properties.OKActions = [{"Ref":"Alerts"}]')"
refuses "  a sign-up alarm that sends to a second topic is refused" "AlarmSignUp does not send its alarm to Alerts alone" \
  watch_guard "$(mut '.Resources.AlarmSignUp.Properties.AlarmActions += [{"Ref":"Other"}]')"
# shellcheck disable=SC2016 # the template's ${Env}, in single quotes
refuses "  a sign-up alarm whose text takes in another substitution is refused" "AlarmSignUp's text holds more than the fixed words" \
  watch_guard "$(mut '.Resources.AlarmSignUp.Properties.AlarmDescription = {"Fn::Sub":"${Env}: ${Name} asks to start."}')"
refuses "  an alarm with its actions switched off is refused (the four Sum alarms)" "is not Sum, 300 s" \
  watch_guard "$(mut '.Resources.AlarmCalls.Properties.ActionsEnabled = false')"
refuses "  a box alarm that a failed check never fires (above, not at or above, 1) is refused" "AlarmBox is not Maximum, 60 s" \
  watch_guard "$(mut '.Resources.AlarmBox.Properties.ComparisonOperator = "GreaterThanThreshold"')"
refuses "  an errors alarm with a threshold of 1000 is refused" "is not Sum, 300 s" \
  watch_guard "$(mut '.Resources.AlarmErrors.Properties.Threshold = 1000')"
refuses "  an errors alarm over a day is refused" "is not Sum, 300 s" \
  watch_guard "$(mut '.Resources.AlarmErrors.Properties.Period = 86400')"
refuses "  a refusals alarm that fires below its threshold is refused" "is not Sum, 300 s" \
  watch_guard "$(mut '.Resources.AlarmRefusals.Properties.ComparisonOperator = "LessThanThreshold"')"
refuses "  a calls alarm that wants five datapoints is refused" "is not Sum, 300 s" \
  watch_guard "$(mut '.Resources.AlarmCalls.Properties.DatapointsToAlarm = 5')"
refuses "  a box alarm with its actions switched off is refused" "AlarmBox is not Maximum, 60 s" \
  watch_guard "$(mut '.Resources.AlarmBox.Properties.ActionsEnabled = false')"
refuses "  a watch fault filter that counts a loose word is refused" "WatchFaultFilter is not a filter on BffLogs" \
  watch_guard "$(mut '.Resources.WatchFaultFilter.Properties.FilterPattern = "fault"')"
refuses "  a watch alarm that counts no fault as a failure is refused" "AlarmWatch does not read the count" \
  watch_guard "$(mut '.Resources.AlarmWatch.Properties.TreatMissingData = "breaching"')"
refuses "  a watch alarm over an hour, which would wait longer to tell, is refused" "AlarmWatch does not read the count" \
  watch_guard "$(mut '.Resources.AlarmWatch.Properties.Period = 3600')"
refuses "  a silence alarm that does not breach on a silence is refused" "AlarmWatchSilent does not read the count" \
  watch_guard "$(mut '.Resources.AlarmWatchSilent.Properties.TreatMissingData = "notBreaching"')"
refuses "  a silence alarm that fires above its threshold is refused" "AlarmWatchSilent does not read the count" \
  watch_guard "$(mut '.Resources.AlarmWatchSilent.Properties.ComparisonOperator = "GreaterThanOrEqualToThreshold"')"
refuses "  a silence filter that counts the fault lines too is refused" "WatchRanFilter is not a filter on BffLogs" \
  watch_guard "$(mut '.Resources.WatchRanFilter.Properties.FilterPattern = "{ $.msg = \"watch*\" }"')"
refuses "  a watch alarm that sends to a second topic is refused" "AlarmWatchSilent does not send its alarm to Alerts alone" \
  watch_guard "$(mut '.Resources.AlarmWatchSilent.Properties.AlarmActions += [{"Ref":"Other"}]')"
refuses "  a schedule every minute, which would read the copy's listing 10 times as often, is refused" "the watch's schedule is not every 10 minutes" \
  watch_guard "$(mut '.Resources.WatchSchedule.Properties.ScheduleExpression = "rate(1 minute)"')"
refuses "  a schedule that retries a watch that failed is refused" "the watch's schedule is not every 10 minutes" \
  watch_guard "$(mut 'del(.Resources.WatchSchedule.Properties.Target.RetryPolicy)')"
refuses "  a watch role that may invoke any function is refused" "the watch's role does not hold the one action" \
  watch_guard "$(mut '.Resources.WatchRole.Properties.Policies[0].PolicyDocument.Statement[0].Resource = "*"')"
refuses "  a back end's role that may list the whole bucket is refused" "the back end's role does not hold s3:ListBucket" \
  watch_guard "$(mut 'del(.Resources.BffRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "ListFullCopies") | .Condition)')"
refuses "  a back end's role that may also read the copy's objects is refused" "the back end's role does not hold s3:ListBucket" \
  watch_guard "$(mut '.Resources.BffRole.Properties.Policies[0].PolicyDocument.Statement += [{"Sid":"Read","Effect":"Allow","Action":"s3:GetObject","Resource":"*"}]')"
# the words the filter counts are the words the back end logs: the product is asked for its lost-entry messages (node, as
# the demo's mapping is), each one a message the filter's pattern holds, and each message the pattern holds one the
# product logs. lost_entry_words_guard <template json> <the product's messages, one a line>
lost_entry_words_guard() {
  local logged held
  logged=$(printf '%s\n' "$2" | grep '^audit entry lost' | sort | tr '\n' '|' || true)
  held=$(jq -r '.Resources.BffLostEntryFilter.Properties.FilterPattern' "$1" | grep -o '"[^"]*"' | tr -d '"' | sort | tr '\n' '|')
  [ -n "$logged" ] || die "the back end logs no 'audit entry lost' message (the filter's words have nothing to be held to)"
  [ "$logged" = "$held" ] || die "the lost-entry filter's words ($held) are not the words the back end logs ($logged)"
}
lost_words=$(cd "$REPO_DIR/bff" && node --import tsx -e "import('./src/audit.ts').then((m) => console.log(Object.values(m.LOST_ENTRY_MESSAGES).join('\n')))")
passes "the lost-entry filter counts the words the back end logs, and no others" lost_entry_words_guard "$WORK/env.json" "$lost_words"
refuses "  a back end that logs another word for a lost entry is refused" "are not the words the back end logs" \
  lost_entry_words_guard "$WORK/env.json" "${lost_words%$'\n'*}"$'\n'"audit entry missed"
refuses "  a back end that logs no lost entry at all is refused" "logs no 'audit entry lost' message" \
  lost_entry_words_guard "$WORK/env.json" "nothing is lost"
refuses "  a filter that counts a word the back end does not log is refused" "are not the words the back end logs" \
  lost_entry_words_guard "$(mut '.Resources.BffLostEntryFilter.Properties.FilterPattern = "{ $.msg = \"audit entry lost\" || $.msg = \"audit entry lost: the log is not configured\" || $.msg = \"audit entry gone\" }"')" "$lost_words"

# the sign-up line has two homes as the lost entry's has: the back end's one fixed message (bff/src/sign-up-log.ts) and the
# stack's filter. sign_up_words_guard <template json> <the product's message>
sign_up_words_guard() {
  local held
  held=$(jq -r '.Resources.BffSignUpFilter.Properties.FilterPattern' "$1" | grep -o '"[^"]*"' | tr -d '"' | tr '\n' '|')
  [ -n "$2" ] || die "the back end logs no sign-up message (the filter's word has nothing to be held to)"
  [ "$2|" = "$held" ] || die "the sign-up filter's words ($held) are not the words the back end logs ($2|)"
}
sign_up_words=$(cd "$REPO_DIR/bff" && node --import tsx -e "import('./src/sign-up-log.ts').then((m) => console.log(m.SIGN_UP_LOG_MESSAGE))")
passes "the sign-up filter counts the words the back end logs, and no others" sign_up_words_guard "$WORK/env.json" "$sign_up_words"
refuses "  a back end that logs another word for a sign-up is refused" "are not the words the back end logs" \
  sign_up_words_guard "$WORK/env.json" "company wants to start"
refuses "  a back end that logs no sign-up message at all is refused" "logs no sign-up message" \
  sign_up_words_guard "$WORK/env.json" ""
refuses "  a sign-up filter that counts a word the back end does not log is refused" "are not the words the back end logs" \
  sign_up_words_guard "$(mut '.Resources.BffSignUpFilter.Properties.FilterPattern = "{ $.msg = \"company asks to start\" || $.msg = \"company left\" }"')" "$sign_up_words"

# the calls' two filters read words two other places write: the back end's "request completed" line (Fastify's own, with its
# status in res.statusCode and the message `request completed`) and the access log's format (ApiStage: status a string). The
# back end is run for one call and its line read; the stage's format is read from the template. call_words_guard <template
# json> <the line the back end wrote for one call>
call_words_guard() {
  local msg status fmt
  msg=$(printf '%s' "$2" | jq -r '.msg // empty') || die "the back end's line is not JSON"
  status=$(printf '%s' "$2" | jq -r '.res.statusCode // empty')
  [ "$msg" = "request completed" ] || die "the back end's call line says '$msg', not the words the calls filter counts (request completed)"
  [ -n "$status" ] || die "the back end's call line holds no res.statusCode (the calls filter reads it)"
  jq -e '.Resources.BffCallErrorsFilter.Properties.FilterPattern | contains("$.msg = \"request completed\"") and contains("$.res.statusCode >= 500")' "$1" >/dev/null ||
    die "the calls filter does not read msg and res.statusCode of the back end's line"
  fmt=$(jq -r '.Resources.ApiStage.Properties.AccessLogSettings.Format' "$1")
  printf '%s' "$fmt" | jq -e '.status == "$context.status"' >/dev/null || die "the access log's format does not write status as a string of its own (the gate filter reads $.status)"
}
call_line=$(cd "$REPO_DIR/bff" && node --import tsx -e "
import('./src/app.ts').then(async (m) => {
  const lines = [];
  const app = m.buildApp({ storage: { getRecord: async () => null }, now: () => 0, origin: 'http://localhost', serviceKey: 'k', logger: { level: 'info', stream: { write: (l) => lines.push(l) } } });
  await app.inject({ method: 'GET', url: '/nothing-here' });
  console.log(lines.find((l) => JSON.parse(l).msg === 'request completed'));
})")
passes "the calls filters count the words the back end and the access log write, and no others" call_words_guard "$WORK/env.json" "$call_line"
refuses "  a back end that words its finished call another way is refused" "not the words the calls filter counts" \
  call_words_guard "$WORK/env.json" '{"msg":"call finished","res":{"statusCode":200}}'
refuses "  a back end that leaves the status out of its call line is refused" "holds no res.statusCode" \
  call_words_guard "$WORK/env.json" '{"msg":"request completed"}'
refuses "  a calls filter that reads another field than the back end's is refused" "does not read msg and res.statusCode" \
  call_words_guard "$(mut '.Resources.BffCallErrorsFilter.Properties.FilterPattern = "{ $.msg = \"request completed\" && $.status >= 500 }"')" "$call_line"
# shellcheck disable=SC2016 # the template's $context, in single quotes
refuses "  an access log that writes no status of its own is refused" "does not write status" \
  call_words_guard "$(mut '.Resources.ApiStage.Properties.AccessLogSettings.Format = "{\"code\":\"$context.status\"}"')" "$call_line"

# the watch's two lines have two homes as the lost entry's have: the back end's `msg` of each line a run writes (bff/src/watch.ts) and
# the stack's two filters. watch_words_guard <template json> <the messages the product wrote for one run with a fault, one a line>
watch_words_guard() {
  local logged held
  logged=$(printf '%s\n' "$2" | sort -u | tr '\n' '|')
  held=$(jq -r '.Resources.WatchRanFilter.Properties.FilterPattern, .Resources.WatchFaultFilter.Properties.FilterPattern' "$1" | grep -o '"[^"]*"' | tr -d '"' | sort | tr '\n' '|')
  [ "$logged" != "|" ] || die "the back end's watch logs nothing (the filters' words have nothing to be held to)"
  [ "$logged" = "$held" ] || die "the watch filters' words ($held) are not the words the back end logs ($logged)"
}
watch_words=$(cd "$REPO_DIR/bff" && node --import tsx -e "
import('./src/watch.ts').then(async (m) => {
  const msgs = [];
  await m.runWatch({ watch: { bucket: 'b', prefixes: ['x/y/'] } }, { status: async () => { throw new Error('down'); }, keys: null, fetch, now: () => 0, log: (l) => msgs.push(l.msg) });
  console.log(msgs.join('\n'));
})")
passes "the watch filters count the words the back end logs, and no others" watch_words_guard "$WORK/env.json" "$watch_words"
refuses "  a back end that logs another word for a watch fault is refused" "are not the words the back end logs" \
  watch_words_guard "$WORK/env.json" "watch"$'\n'"watch trouble"
refuses "  a back end that logs nothing is refused" "logs nothing" \
  watch_words_guard "$WORK/env.json" ""
refuses "  a fault filter that counts a word the back end does not log is refused" "are not the words the back end logs" \
  watch_words_guard "$(mut '.Resources.WatchFaultFilter.Properties.FilterPattern = "{ $.msg = \"watch fault\" || $.msg = \"watch bad\" }"')" "$watch_words"

# the function's limit has two homes, shared's FUNCTION_LIMIT_MS (the back end's budget and the app's wait are cut from it)
# and the stack's Timeout in seconds: the product is asked for the first, the template read for the second.
# function_limit_guard <template json> <the product's limit in ms>
function_limit_guard() {
  local held
  held=$(jq -r '.Resources.Bff.Properties.Timeout' "$1")
  [ "$(($2 % 1000))" = 0 ] || die "the product's function limit ($2 ms) is not whole seconds"
  [ "$held" = "$(($2 / 1000))" ] || die "the function's Timeout ($held s) is not the product's limit ($(($2 / 1000)) s)"
}
limit_ms=$(cd "$REPO_DIR/bff" && node --import tsx -e "import('@credo/shared').then((m) => console.log(m.FUNCTION_LIMIT_MS))")
passes "the function's Timeout is the limit the product budgets from" function_limit_guard "$WORK/env.json" "$limit_ms"
refuses "  a function that times out at another second than the product's limit is refused" "is not the product's limit" \
  function_limit_guard "$(mut '.Resources.Bff.Properties.Timeout = 30')" "$limit_ms"
refuses "  a product limit in fractions of a second is refused" "is not whole seconds" \
  function_limit_guard "$WORK/env.json" 10500

echo "== each company's own address: the distribution's names and certificate, under a Domain (cases 1 to 3 of docs/plans/2026-11-12-company-address.md)"
# resolved <json> <true|false> → the template with every Fn::If on HasDomain taken one way: what CloudFormation makes of it
resolved() {
  jq -c --argjson has "$2" 'walk(if type == "object" and has("Fn::If") then (if $has then .["Fn::If"][1] else .["Fn::If"][2] end) else . end)' "$1"
}
# domain_guard <json>: dies unless the Domain and the certificate are two settings empty by default, set together, and the
# distribution's names and certificate and the app's address follow from them as the plan says
# shellcheck disable=SC2016 # jq programs and the template's text, in single quotes
domain_guard() {
  local off on
  off=$(resolved "$1" false)
  on=$(resolved "$1" true)
  must "$1" "Domain and CertificateArn are not two strings, empty by default" \
    '.Parameters | (.Domain.Type == "String" and .Domain.Default == "" and .CertificateArn.Type == "String" and .CertificateArn.Default == "")'
  must "$1" "a certificate outside us-east-1 is not refused by the template" \
    '.Parameters.CertificateArn.AllowedPattern | contains("arn:aws:acm:us-east-1:")'
  must "$1" "HasDomain is not 'Domain is not empty'" '.Conditions.HasDomain == {"Fn::Not":[{"Fn::Equals":[{"Ref":"Domain"},""]}]}'
  must "$1" "a Domain without its certificate, or a certificate without its Domain, is not refused by a rule" \
    '.Rules | length == 1 and ([.. | strings] | contains(["Domain", "CertificateArn"]))'
  jq -e '.Resources.Distribution.Properties.DistributionConfig | .ViewerCertificate == {"CloudFrontDefaultCertificate":true} and .Aliases == {"Ref":"AWS::NoValue"}' <<<"$off" >/dev/null ||
    die "with no domain the distribution does not keep CloudFront's own name and certificate alone"
  jq -e '.Resources.Distribution.Properties.DistributionConfig | .Aliases == [{"Fn::Sub":"*.${Domain}"}] and .ViewerCertificate == {"AcmCertificateArn":{"Ref":"CertificateArn"},"SslSupportMethod":"sni-only","MinimumProtocolVersion":"TLSv1.2_2021"}' <<<"$on" >/dev/null ||
    die "with a domain the distribution does not answer *.<Domain> under the given certificate, SNI only, at TLS 1.2 of 2021"
  jq -e '.Outputs.AppAddress.Value == {"Fn::Sub":"https://${Distribution.DomainName}"}' <<<"$off" >/dev/null ||
    die "with no domain the app's address is not CloudFront's name"
  jq -e '.Outputs.AppAddress.Value == {"Fn::Sub":"https://operator.${Domain}"}' <<<"$on" >/dev/null ||
    die "with a domain the app's address is not https://operator.<Domain>"
  must "$1" "the outputs do not give the domain (only where one is set) and CloudFront's own name" \
    '.Outputs | (.Domain == {"Condition":"HasDomain","Value":{"Ref":"Domain"}}) and .DistributionName.Value == {"Fn::GetAtt":["Distribution","DomainName"]}'
  grep -q '^  APP_ADDRESS=\$(out AppAddress)$' "$OPS_DIR/lib.sh" || die "app_load does not read the template's AppAddress"
}
passes "the distribution answers *.<Domain> under the certificate with a domain, and keeps CloudFront's name without (cases 1 to 3)" domain_guard "$WORK/env.json"
refuses "  a distribution with a domain and no names is refused" "does not answer" \
  domain_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.Aliases["Fn::If"][1] = []')"
refuses "  a certificate by IP address (vip) is refused" "SNI only" \
  domain_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.ViewerCertificate["Fn::If"][1].SslSupportMethod = "vip"')"
refuses "  a looser TLS floor is refused" "TLS 1.2 of 2021" \
  domain_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.ViewerCertificate["Fn::If"][1].MinimumProtocolVersion = "TLSv1"')"
refuses "  CloudFront's own certificate under a domain is refused" "does not answer" \
  domain_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.ViewerCertificate = {"CloudFrontDefaultCertificate":true}')"
refuses "  a certificate kept under no domain is refused" "keep CloudFront's own name" \
  domain_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.ViewerCertificate["Fn::If"][2] = {"AcmCertificateArn":{"Ref":"CertificateArn"},"SslSupportMethod":"sni-only"}')"
# shellcheck disable=SC2016 # jq programs and the template's text, in single quotes
refuses "  a name kept under no domain is refused" "keep CloudFront's own name" \
  domain_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.Aliases["Fn::If"][2] = [{"Fn::Sub":"*.${Domain}"}]')"
# shellcheck disable=SC2016 # jq programs and the template's text, in single quotes
refuses "  an app address that stays CloudFront's under a domain is refused" "operator.<Domain>" \
  domain_guard "$(mut '.Outputs.AppAddress.Value["Fn::If"][1] = {"Fn::Sub":"https://${Distribution.DomainName}"}')"
# shellcheck disable=SC2016 # jq programs and the template's text, in single quotes
refuses "  an app address that is not CloudFront's name without a domain is refused" "not CloudFront's name" \
  domain_guard "$(mut '.Outputs.AppAddress.Value["Fn::If"][2] = {"Fn::Sub":"https://operator.${Domain}"}')"
refuses "  a domain that has a default is refused" "empty by default" \
  domain_guard "$(mut '.Parameters.Domain.Default = "x.example.test"')"
refuses "  a certificate parameter that takes any Region is refused" "us-east-1" \
  domain_guard "$(mut '.Parameters.CertificateArn.AllowedPattern = "^.*$"')"
refuses "  the rule that sets the two together, removed, is refused" "by a rule" \
  domain_guard "$(mut 'del(.Rules)')"

echo "== the update on ridge adds layer four and modifies the deploy role in place (a change set as describe-change-set shows it)"
# adds_and_one_modify <change set> <template json>: dies unless the recorded change set adds exactly layer
# four's own resources (pinned below by name, so a later piece's resources in the template leave it alone),
# the template holds each of them, the one Modify is DeployRole, in place, and the guard names nothing
adds_and_one_modify() {
  local seen lost layer4='Api ApiIntegration ApiInvoke ApiLogs ApiRoute ApiStage Bff BffGroup BffLogs BffRole BoxFromBff Distribution UiAccess UiBucket UiBucketPolicy UiRewrite'
  seen=$(jq -r '[.Changes[].ResourceChange | select(.Action == "Add") | .LogicalResourceId] | sort | join(" ")' "$1")
  [ "$seen" = "$layer4" ] || die "the change set adds '$seen', not layer four's own '$layer4'"
  lost=$(jq -r --arg l "$layer4" '.Resources as $r | [($l | split(" "))[] | select($r[.] == null)] | join(" ")' "$2")
  [ -z "$lost" ] || die "the template lacks layer four's '$lost'"
  seen=$(jq -r '[.Changes[].ResourceChange | select(.Action != "Add") | "\(.Action) \(.LogicalResourceId) \(.Replacement // "none")"] | join(",")' "$1")
  [ "$seen" = "Modify DeployRole False" ] || die "the change set's other changes are not a Modify of DeployRole in place: $seen"
  [ -z "$(jq -r --argjson take '[]' -f "$OPS_DIR/unsafe-changes.jq" "$1")" ] || die "the guard names a change in it"
}
passes "layer four's change set is adds and a Modify of DeployRole in place, and the guard passes" \
  adds_and_one_modify "$OPS_DIR/testdata/changeset-app.json" "$WORK/env.json"
passes "  a later piece's resource in the template leaves it alone (the watch's topic, any other)" \
  adds_and_one_modify "$OPS_DIR/testdata/changeset-app.json" "$(mut '.Resources.Extra = {"Type":"AWS::SNS::Topic"}')"
refuses "  a layer-four resource the template lost is refused" "the template lacks layer four's 'UiRewrite'" \
  adds_and_one_modify "$OPS_DIR/testdata/changeset-app.json" "$(mut 'del(.Resources.UiRewrite)')"
refuses "  a change set that adds a resource beyond layer four's is refused" "not layer four's own" \
  adds_and_one_modify "$(jq -c '.Changes += [{"Type":"Resource","ResourceChange":{"Action":"Add","LogicalResourceId":"Alerts","ResourceType":"AWS::SNS::Topic","Scope":[],"Details":[]}}]' "$OPS_DIR/testdata/changeset-app.json" >"$WORK/cs-alerts.json"; echo "$WORK/cs-alerts.json")" "$WORK/env.json"
refuses "  a box that would be replaced is not that update" "not a Modify of DeployRole in place" \
  adds_and_one_modify "$(jq -c '.Changes += [{"Type":"Resource","ResourceChange":{"Action":"Modify","LogicalResourceId":"Box","ResourceType":"AWS::EC2::Instance","Replacement":"True","Scope":["Properties"],"Details":[]}}]' "$OPS_DIR/testdata/changeset-app.json" >"$WORK/cs-box.json"; echo "$WORK/cs-box.json")" "$WORK/env.json"

echo "== the records' copy: the S3 door, the bucket, the box's role, and the box kept in place (rows 1 to 4 of docs/plans/2026-11-11-continuous-copy.md)"
tojson "$OPS_DIR/network.yml" >"$WORK/network.json"
# nmut <jq program> → a copy of the network's JSON with the program applied
nmut() {
  jq -c "$1" "$WORK/network.json" >"$WORK/network-mut.json"
  echo "$WORK/network-mut.json"
}
# row 1: S3's gateway door on the one route table; still no internet gateway, no NAT, no address to put on one
# shellcheck disable=SC2016 # jq programs, in single quotes
network_guard() {
  must "$1" "the network has no S3 gateway door on its route table" \
    '.Resources.S3Door | .Type == "AWS::EC2::VPCEndpoint" and .Properties.VpcEndpointType == "Gateway" and .Properties.ServiceName == {"Fn::Sub":"com.amazonaws.${AWS::Region}.s3"} and .Properties.RouteTableIds == [{"Ref":"Routes"}] and .Properties.VpcId == {"Ref":"Vpc"}'
  must "$1" "the network has a way out other than the door (an internet gateway, a NAT, an elastic address, a route, or an interface endpoint)" \
    '([.Resources[] | .Type] | all(. != "AWS::EC2::InternetGateway" and . != "AWS::EC2::NatGateway" and . != "AWS::EC2::EIP" and . != "AWS::EC2::Route" and . != "AWS::EC2::VPCGatewayAttachment")) and ([.Resources[] | select(.Type == "AWS::EC2::VPCEndpoint") | .Properties.VpcEndpointType] | all(. == "Gateway"))'
}
passes "the network gains an S3 gateway door on its route table, and has no internet gateway and no NAT (row 1)" network_guard "$WORK/network.json"
refuses "  a network with no door is refused" "no S3 gateway door" network_guard "$(nmut 'del(.Resources.S3Door)')"
refuses "  an interface endpoint in place of the gateway is refused" "no S3 gateway door" \
  network_guard "$(nmut '.Resources.S3Door.Properties.VpcEndpointType = "Interface"')"
refuses "  an internet gateway is refused" "a way out other than the door" \
  network_guard "$(nmut '.Resources.Igw = {"Type":"AWS::EC2::InternetGateway"}')"
refuses "  a NAT is refused" "a way out other than the door" \
  network_guard "$(nmut '.Resources.Nat = {"Type":"AWS::EC2::NatGateway","Properties":{}}')"

# row 2: the copy's bucket
copy_bucket_guard() {
  must "$1" "CopyBucket does not block all public access" \
    '.Resources.CopyBucket.Properties.PublicAccessBlockConfiguration == {"BlockPublicAcls":true,"BlockPublicPolicy":true,"IgnorePublicAcls":true,"RestrictPublicBuckets":true}'
  must "$1" "CopyBucket is not encrypted" '.Resources.CopyBucket.Properties.BucketEncryption.ServerSideEncryptionConfiguration | length == 1'
  must "$1" "CopyBucket is not kept on a stack delete and a replacement" \
    '.Resources.CopyBucket | .DeletionPolicy == "Retain" and .UpdateReplacePolicy == "Retain"'
  must "$1" "CopyBucket does not expire copies after thirty days" \
    '.Resources.CopyBucket.Properties.LifecycleConfiguration.Rules | length == 1 and .[0].Status == "Enabled" and .[0].ExpirationInDays == 30 and .[0].NoncurrentVersionExpiration.NoncurrentDays == 30'
  must "$1" "CopyBucket declares versioning (the delete of a box's copy would leave old versions behind)" \
    '.Resources.CopyBucket.Properties | has("VersioningConfiguration") | not'
  must "$1" "CopyBucket is a website, or has a policy of its own" \
    '([.Resources | to_entries[] | select(.value.Type == "AWS::S3::BucketPolicy" and (.value.Properties.Bucket | tostring | contains("CopyBucket")))] | length == 0) and (.Resources.CopyBucket.Properties | has("WebsiteConfiguration") | not)'
}
# row 3: the box's role
# shellcheck disable=SC2016 # jq programs, in single quotes
box_role_guard() {
  must "$1" "the box's role holds an action other than put and get under its own path, and list" \
    '[.Resources.BoxRole.Properties.Policies[].PolicyDocument.Statement[] | .Action | if type == "array" then .[] else . end] | sort == ["s3:GetObject","s3:ListBucket","s3:PutObject"]'
  must "$1" "the box's role reaches a resource other than CopyBucket, or put and get beyond its own box path" \
    '[.Resources.BoxRole.Properties.Policies[].PolicyDocument.Statement[] | select(.Action != "s3:ListBucket") | .Resource] == [{"Fn::Sub":"${CopyBucket.Arn}/Box/*"}] and ([.Resources.BoxRole.Properties.Policies[].PolicyDocument.Statement[] | select(.Action == "s3:ListBucket") | .Resource] == [{"Fn::GetAtt":["CopyBucket","Arn"]}])'
  must "$1" "the box's role has a statement that is not an Allow, or a managed policy" \
    '([.Resources.BoxRole.Properties.Policies[].PolicyDocument.Statement[] | .Effect] | all(. == "Allow")) and (.Resources.BoxRole.Properties | has("ManagedPolicyArns") | not)'
  must "$1" "the box's role lists beyond its own box path (the list's prefix condition is gone or wider)" \
    '[.Resources.BoxRole.Properties.Policies[].PolicyDocument.Statement[] | select(.Action == "s3:ListBucket") | .Condition] == [{"StringLike":{"s3:prefix":["Box/*"]}}]'
  must "$1" "the box's role is assumed by something other than EC2" \
    '.Resources.BoxRole.Properties.AssumeRolePolicyDocument.Statement | length == 1 and .[0].Principal == {"Service":"ec2.amazonaws.com"}'
  must "$1" "the box does not take BoxProfile, or BoxProfile does not hold BoxRole alone" \
    '.Resources.Box.Properties.IamInstanceProfile == {"Ref":"BoxProfile"} and .Resources.BoxProfile.Properties.Roles == [{"Ref":"BoxRole"}]'
}
# The hazard: an update that changes a create-only property of the box replaces it, and the records stay on the old one.
# The box gains IamInstanceProfile (in place) and nothing else: its property names are pinned, no inline Volumes, and the
# first-boot script is pinned by its hash (UserData is create-only in effect). A deliberate change here moves the pin.
box_in_place_guard() {
  must "$1" "the box's properties are not the pinned set (a new property may replace the box)" \
    '.Resources.Box.Properties | keys == ["BlockDeviceMappings","CreditSpecification","IamInstanceProfile","ImageId","InstanceType","MetadataOptions","NetworkInterfaces","Tags","UserData"]'
  [ "$(jq -j '.Resources.Box.Properties.UserData["Fn::Base64"]' "$1" | shasum -a 256 | cut -d' ' -f1)" = 9c594c9c06ed30a3c6204546fc8195e13eb9d72ab207b52bf30ca595e53f50fc ] ||
    die "the box's first-boot script changed: UserData replaces the box (mount the records disk in the release, not here)"
}
passes "the copy's bucket blocks public access, is encrypted, is kept, and expires copies after thirty days (row 2)" copy_bucket_guard "$WORK/env.json"
refuses "  a bucket that allows public policy is refused" "block all public access" \
  copy_bucket_guard "$(mut '.Resources.CopyBucket.Properties.PublicAccessBlockConfiguration.BlockPublicPolicy = false')"
refuses "  a bucket with no encryption is refused" "not encrypted" copy_bucket_guard "$(mut 'del(.Resources.CopyBucket.Properties.BucketEncryption)')"
refuses "  a bucket deleted with its stack is refused" "not kept" copy_bucket_guard "$(mut 'del(.Resources.CopyBucket.DeletionPolicy)')"
refuses "  a bucket deleted on a replacement is refused" "not kept" copy_bucket_guard "$(mut 'del(.Resources.CopyBucket.UpdateReplacePolicy)')"
refuses "  a bucket that expires copies after a day is refused" "thirty days" \
  copy_bucket_guard "$(mut '.Resources.CopyBucket.Properties.LifecycleConfiguration.Rules[0].ExpirationInDays = 1')"
refuses "  a bucket given versioning is refused" "declares versioning" \
  copy_bucket_guard "$(mut '.Resources.CopyBucket.Properties.VersioningConfiguration = {"Status":"Enabled"}')"
passes "the box's role may put, get and list its own path in its own bucket, and holds no delete (row 3)" box_role_guard "$WORK/env.json"
refuses "  a role that may delete is refused" "an action other than" \
  box_role_guard "$(mut '.Resources.BoxRole.Properties.Policies[0].PolicyDocument.Statement[0].Action += ["s3:DeleteObject"]')"
refuses "  a role over every bucket is refused" "a resource other than CopyBucket" \
  box_role_guard "$(mut '.Resources.BoxRole.Properties.Policies[0].PolicyDocument.Statement[0].Resource = "*"')"
# shellcheck disable=SC2016 # jq's program, in single quotes
refuses "  a role over the whole bucket, not its box path, is refused" "a resource other than CopyBucket" \
  box_role_guard "$(mut '.Resources.BoxRole.Properties.Policies[0].PolicyDocument.Statement[0].Resource = {"Fn::Sub":"${CopyBucket.Arn}/*"}')"
refuses "  a role that lists the whole bucket, its prefix condition gone, is refused" "lists beyond its own box path" \
  box_role_guard "$(mut 'del(.Resources.BoxRole.Properties.Policies[0].PolicyDocument.Statement[1].Condition)')"
refuses "  a role with a managed policy is refused" "managed policy" \
  box_role_guard "$(mut '.Resources.BoxRole.Properties.ManagedPolicyArns = ["arn:aws:iam::aws:policy/AdministratorAccess"]')"
refuses "  a box with no profile is refused" "does not take BoxProfile" box_role_guard "$(mut 'del(.Resources.Box.Properties.IamInstanceProfile)')"
passes "the box gains its profile and keeps every create-only property: its names and first-boot script are pinned" box_in_place_guard "$WORK/env.json"
refuses "  a property added to the box is refused" "not the pinned set" \
  box_in_place_guard "$(mut '.Resources.Box.Properties.Volumes = [{"Device":"/dev/sdf","VolumeId":"vol-1"}]')"
refuses "  a changed first-boot script is refused" "first-boot script changed" \
  box_in_place_guard "$(mut '.Resources.Box.Properties.UserData["Fn::Base64"] += "echo mount\n"')"

# copy_update <change set>: dies unless the update is the copy's five additions and a Modify of the box and of the
# deploy role, both in place, and the guard names nothing
copy_update() {
  local seen
  seen=$(jq -r '[.Changes[].ResourceChange | select(.Action == "Add") | .LogicalResourceId] | sort | join(" ")' "$1")
  [ "$seen" = "BoxProfile BoxRole CopyBucket RecordsAttachment RecordsVolume" ] || die "the change set adds '$seen'"
  seen=$(jq -r '[.Changes[].ResourceChange | select(.Action != "Add") | "\(.Action) \(.LogicalResourceId) \(.Replacement // "none")"] | sort | join(",")' "$1")
  [ "$seen" = "Modify Box False,Modify DeployRole False" ] || die "the change set's other changes are not a Modify of Box and DeployRole in place: $seen"
  [ -z "$(jq -r --argjson take '[]' -f "$OPS_DIR/unsafe-changes.jq" "$1")" ] || die "the guard names a change in it"
}
passes "the update on ridge, as CloudFormation shows it, adds the copy's five and modifies Box in place; the guard passes" \
  copy_update "$OPS_DIR/testdata/changeset-copy.json"
refuses "  a box shown as replaced is not that update, and the guard names it" "not a Modify of Box and DeployRole in place" \
  copy_update "$(jq -c '(.Changes[] | select(.ResourceChange.LogicalResourceId == "Box") | .ResourceChange.Replacement) = "True"' "$OPS_DIR/testdata/changeset-copy.json" >"$WORK/cs-copy-replaced.json"; echo "$WORK/cs-copy-replaced.json")"
check "  and stack.sh's guard refuses that box, naming it" "Box (AWS::EC2::Instance): Modify, replacement True" \
  "$(jq -c '(.Changes[] | select(.ResourceChange.LogicalResourceId == "Box") | .ResourceChange.Replacement) = "True"' "$OPS_DIR/testdata/changeset-copy.json" >"$WORK/cs-copy-replaced2.json"; jq -r --argjson take '[]' -f "$OPS_DIR/unsafe-changes.jq" "$WORK/cs-copy-replaced2.json")"
refuses "  a box shown as Conditional is not that update either" "not a Modify of Box" \
  copy_update "$(jq -c '(.Changes[] | select(.ResourceChange.LogicalResourceId == "Box") | .ResourceChange.Replacement) = "Conditional"' "$OPS_DIR/testdata/changeset-copy.json" >"$WORK/cs-copy-cond.json"; echo "$WORK/cs-copy-cond.json")"

# activity_update <change set>: dies unless the update is the log's one rule on the box added and the BFF's group
# modified in place (its second egress rule), nothing else, and the guard names nothing. It checks the author's
# expected change set, a hand-written file made to match the expectation, and not the change set CloudFormation
# makes: ops/stack.sh does not call it, since a real change set holds other pieces' changes too. The only guard on
# the owner's run is unsafe-changes.jq; the lines the owner's --plan must print are in the plan's step 2.
activity_update() {
  local seen
  seen=$(jq -r '[.Changes[].ResourceChange | select(.Action == "Add") | .LogicalResourceId] | sort | join(" ")' "$1")
  [ "$seen" = "BoxFromBffActivity" ] || die "the change set adds '$seen', not the log's one rule BoxFromBffActivity"
  seen=$(jq -r '[.Changes[].ResourceChange | select(.Action != "Add") | "\(.Action) \(.LogicalResourceId) \(.Replacement // "none")"] | sort | join(",")' "$1")
  [ "$seen" = "Modify BffGroup False" ] || die "the change set's other changes are not a Modify of BffGroup in place: $seen"
  [ -z "$(jq -r --argjson take '[]' -f "$OPS_DIR/unsafe-changes.jq" "$1")" ] || die "the guard names a change in it"
}
passes "the update for the log's port, as its author expects CloudFormation to show it, adds the rule and modifies BffGroup in place; the guard passes" \
  activity_update "$OPS_DIR/testdata/changeset-activity.json"
refuses "  a BFF group shown as replaced is not that update, and the guard names it" "not a Modify of BffGroup in place" \
  activity_update "$(jq -c '(.Changes[] | select(.ResourceChange.LogicalResourceId == "BffGroup") | .ResourceChange.Replacement) = "True"' "$OPS_DIR/testdata/changeset-activity.json" >"$WORK/cs-act-replaced.json"; echo "$WORK/cs-act-replaced.json")"
check "  and stack.sh's guard refuses that group, naming it" "BffGroup (AWS::EC2::SecurityGroup): Modify, replacement True" \
  "$(jq -c '(.Changes[] | select(.ResourceChange.LogicalResourceId == "BffGroup") | .ResourceChange.Replacement) = "True"' "$OPS_DIR/testdata/changeset-activity.json" >"$WORK/cs-act-replaced2.json"; jq -r --argjson take '[]' -f "$OPS_DIR/unsafe-changes.jq" "$WORK/cs-act-replaced2.json")"
refuses "  a change set that also adds a second rule is refused" "not the log's one rule" \
  activity_update "$(jq -c '.Changes += [{"Type":"Resource","ResourceChange":{"Action":"Add","LogicalResourceId":"BoxFromAny","ResourceType":"AWS::EC2::SecurityGroupIngress","Scope":[],"Details":[]}}]' "$OPS_DIR/testdata/changeset-activity.json" >"$WORK/cs-act-extra.json"; echo "$WORK/cs-act-extra.json")"
refuses "  a change set that also modifies the box's group is refused" "not a Modify of BffGroup in place" \
  activity_update "$(jq -c '.Changes += [{"Type":"Resource","ResourceChange":{"Action":"Modify","LogicalResourceId":"BoxGroup","ResourceType":"AWS::EC2::SecurityGroup","Replacement":"False","Scope":["Properties"],"Details":[]}}]' "$OPS_DIR/testdata/changeset-activity.json" >"$WORK/cs-act-box.json"; echo "$WORK/cs-act-box.json")"

echo "== a box added by command: the loop is the home box's block but for its names (case 12 of docs/plans/2026-11-11-pooled-shape.md)"
# The loop's body, with "${Name}" taken out of every name and the loop's way of naming a neighbour (Ref and GetAtt through
# Fn::Sub) read as the plain name, is what the home box's block says: so a change to the home box that the loop lacks, or
# to the loop that the home box lacks, is red. The names that differ on purpose are the resource ids, the tag and the
# records disk's name, and the box's path in the copy's bucket (Box/ for the home box, <name>/ for each box added).
# An Fn::Sub left with no variable once the name is out (the list condition's !Sub ${Name}/*) is read as the plain string.
# shellcheck disable=SC2016 # jq programs, in single quotes
UNNAME='def unname: walk(
    if type == "object" then
      (if has("Ref") and (.Ref | type) == "object" and (.Ref | has("Fn::Sub")) then {Ref: (.Ref["Fn::Sub"] | sub("^More"; "") | sub("\\$\\{Name\\}$"; ""))}
       elif has("Fn::GetAtt") and (.["Fn::GetAtt"][0] | type) == "object" then {"Fn::GetAtt": [(.["Fn::GetAtt"][0]["Fn::Sub"] | sub("^More"; "") | sub("\\$\\{Name\\}$"; "")), .["Fn::GetAtt"][1:][]]}
       elif has("Fn::Sub") and (.["Fn::Sub"] | type) == "string" and (.["Fn::Sub"] | test("\\$\\{") | not) then .["Fn::Sub"]
       else . end)
    elif type == "string" then gsub("-\\$\\{Name\\}"; "") | gsub("/\\$\\{Name\\}/"; "/Box/") | sub("^\\$\\{Name\\}/"; "Box/")
    else . end);
def loopbody($section; $loop): .[$section][$loop][2] | with_entries(.key |= (gsub("\\$\\{Name\\}"; "") | sub("^More"; ""))) | map_values(del(.Condition) | unname);
# expand($names): the loop as CloudFormation expands it for a list of names, or nothing when the list is the word none,
# which HasMoreBoxes reads as no box. AWS was measured (the processed template of a plan-only change set of ridge with b2,
# 2026-11-16) to replace ${Name} in a name (a key) and in an Fn::Sub, and in no plain string: the list condition of the role,
# written plain, came out as the literal ${Name}/*, which matches no prefix, so the expansion does no more than that.
def named($n): walk(if type == "object" then with_entries(.key |= gsub("\\$\\{Name\\}"; $n)) | (if (.["Fn::Sub"] | type) == "string" then .["Fn::Sub"] |= gsub("\\$\\{Name\\}"; $n) else . end) else . end);
def expand($names): .Resources["Fn::ForEach::Boxes"][2] as $r | .Outputs["Fn::ForEach::BoxOutputs"][2] as $o | if ($names | join("")) == "none" then {r: {}, o: {}} else {r: ($names | map(. as $n | $r | named($n)) | add // {}), o: ($names | map(. as $n | $o | named($n)) | add // {})} end;
def home: {r: [.Resources | keys[] | select(startswith("Fn::") | not)], o: [.Outputs | keys[] | select(startswith("Fn::") | not)]};'
# shellcheck disable=SC2016 # jq programs, in single quotes
boxes_loop_guard() {
  must "$1" "the template does not declare the transform AWS::LanguageExtensions, so the loop is not read" '.Transform == "AWS::LanguageExtensions"'
  must "$1" "MoreBoxes is not a CommaDelimitedList that defaults to the word none (a blank is one empty name on AWS)" '.Parameters.MoreBoxes | .Type == "CommaDelimitedList" and .Default == "none"'
  must "$1" "Resources does not hold the one loop, over MoreBoxes, with Name as its identifier" \
    '[.Resources | keys[] | select(startswith("Fn::ForEach::"))] == ["Fn::ForEach::Boxes"] and .Resources["Fn::ForEach::Boxes"][0] == "Name" and .Resources["Fn::ForEach::Boxes"][1] == {"Ref":"MoreBoxes"}'
  must "$1" "a box in the list is more or less than the home box's instance, records disk, attachment, role, profile and start schedule" \
    "$UNNAME"'loopbody("Resources"; "Fn::ForEach::Boxes") | keys == ["Box","BoxProfile","BoxRole","BoxStart","RecordsAttachment","RecordsVolume"]'
  local id what
  for id in "Box:instance" "RecordsVolume:records disk" "RecordsAttachment:attachment" "BoxRole:role (its path in the copy's bucket included)" "BoxProfile:profile" "BoxStart:start schedule (case 14 of docs/plans/2026-11-18-ridge-night-stop.md)"; do
    what=${id#*:}
    id=${id%%:*}
    must "$1" "a box in the list is not the home box's $what but for its names" \
      "$UNNAME"'(. | loopbody("Resources"; "Fn::ForEach::Boxes")) as $l | (.Resources.'"$id"' | if . == null then null else del(.Condition) end) as $h | $h != null and $l.'"$id"' == $h'
  done
  # The unnamed reading cannot tell a reference to the box's own neighbour from one to the home box's, so the body
  # holds no plain name of the home box's five, and no path that starts in Box/: a neighbour is reached through Fn::Sub.
  must "$1" "a box in the list reaches the home box by its own name (a plain Box, BoxRole, BoxProfile, RecordsVolume or RecordsAttachment, or the path Box/), not its neighbour through Fn::Sub" \
    '[(.Resources["Fn::ForEach::Boxes"][2], .Outputs["Fn::ForEach::BoxOutputs"][2]) | .. | strings | select(IN("Box","BoxRole","BoxProfile","RecordsVolume","RecordsAttachment") or test("(^|/)Box/"))] == []'
  must "$1" "Outputs does not hold the one loop, over MoreBoxes, with Name as its identifier" \
    '[.Outputs | keys[] | select(startswith("Fn::ForEach::"))] == ["Fn::ForEach::BoxOutputs"] and .Outputs["Fn::ForEach::BoxOutputs"][0] == "Name" and .Outputs["Fn::ForEach::BoxOutputs"][1] == {"Ref":"MoreBoxes"}'
  must "$1" "a box in the list does not output its id, its address and its records disk, as the home box does but for the names" \
    "$UNNAME"'(. | loopbody("Outputs"; "Fn::ForEach::BoxOutputs")) as $l | $l == {BoxId: .Outputs.BoxId, BoxAddress: .Outputs.BoxAddress, RecordsVolumeId: .Outputs.RecordsVolumeId}'
  must "$1" "HasMoreBoxes is not true for any list but the word none, or a resource or an output of the loop lacks it" \
    '.Conditions.HasMoreBoxes == {"Fn::Not":[{"Fn::Equals":[{"Fn::Join":["",{"Ref":"MoreBoxes"}]},"none"]}]} and ([.Resources["Fn::ForEach::Boxes"][2][], .Outputs["Fn::ForEach::BoxOutputs"][2][]] | length == 9 and all(if .Type == "AWS::Scheduler::Schedule" then .Condition == "HasMoreNight" else .Condition == "HasMoreBoxes" end)) and .Conditions.HasMoreNight == {"Fn::And":[{"Fn::Equals":[{"Ref":"NightStop"},"on"]},{"Fn::Not":[{"Fn::Equals":[{"Fn::Join":["",{"Ref":"MoreBoxes"}]},"none"]}]}]}'
  # case 12's second half: the loop expanded, as AWS reads a list. A blank list is one empty name there, so the empty name, the
  # default and one name are each expanded and set beside the template's own ids.
  must "$1" "the loop expanded for the default (the word none) makes a resource or an output" \
    "$UNNAME"'expand(["none"]) | .r == {} and .o == {}'
  must "$1" "the loop expanded for an empty name makes an id the template already has, or none at all (a blank list would write over the home box)" \
    "$UNNAME"'home as $h | expand([""]) as $e | ($e.r | keys) as $rk | ($e.o | keys) as $ok | ($rk | length) == 6 and ($ok | length) == 3 and ($rk - $h.r) == $rk and ($ok - $h.o) == $ok'
  must "$1" "the loop expanded for one name leaves a \${Name} in a string or a name (AWS replaces it only in a name and in an Fn::Sub, so a plain one reaches the stack as written, a role's list condition that matches no prefix)" \
    "$UNNAME"'expand(["b2"]) | [.r, .o | .. | (strings, (objects | keys[])) | select(test("\\$\\{Name\\}"))] == []'
  must "$1" "the loop expanded for one name makes other than six resources and three outputs, or an id the template already has" \
    "$UNNAME"'home as $h | expand(["b2"]) as $e | ($e.r | keys) as $rk | ($e.o | keys) as $ok | ($rk | length) == 6 and ($ok | length) == 3 and ($rk - $h.r) == $rk and ($ok - $h.o) == $ok and ($rk | all(endswith("b2")))'
}
# lmut <jq program> → a copy of the whole template's JSON, the loop in it, with the program applied
lmut() {
  jq -c "$1" "$WORK/env-full.json" >"$WORK/env-lmut.json"
  echo "$WORK/env-lmut.json"
}
passes "a box in the list is the home box's instance, disk, attachment, role (its path in the bucket) and profile but for its names, and its outputs are the home box's (case 12)" \
  boxes_loop_guard "$WORK/env-full.json"
# The runbook's way to take a box out finds the box added by its own tag, and no command in it can match the home box's
# (Name = credo-<env> alone), which is running in the stack; it says the records disk is snapshotted, and never a blank list.
removal_guard() { # <README.md>
  local sec
  sec=$(awk '/^## Adding a box/ {on = 1; next} on && /^## / {exit} on' "$1")
  grep -qF -- 'Values=credo-<env>-<name>' <<<"$sec" || die "the removal does not look the box up by its own tag credo-<env>-<name>"
  ! grep -qE -- 'Values=credo-<env>([^-]|$)' <<<"$sec" || die "a command in the removal can match the home box's tag credo-<env>"
  grep -qF -- 'snapshotted and then deleted' <<<"$sec" || die "the removal does not say the records disk is snapshotted and deleted"
  grep -qF -- '--more-boxes none' <<<"$sec" || die "the removal does not name the list as the word none"
  ! grep -qE -- "--more-boxes ''" <<<"$sec" || die "the removal passes a blank list"
}
passes "the runbook's removal looks the box added up by its own tag, says what the Snapshot policy leaves, and passes the word none (the review of the second landing)" \
  removal_guard "$OPS_DIR/README.md"
refuses "  a removal that looks up the home box's tag is refused" "can match the home box's tag" \
  removal_guard "$(sed 's/Values=credo-<env>-<name>/Values=credo-<env>-<name> Values=credo-<env>/' "$OPS_DIR/README.md" >"$WORK/README-home.md"; echo "$WORK/README-home.md")"
refuses "  and one with no tag of its own" "its own tag" \
  removal_guard "$(sed 's/Values=credo-<env>-<name>/Values=credo-x/' "$OPS_DIR/README.md" >"$WORK/README-notag.md"; echo "$WORK/README-notag.md")"
refuses "  and one that calls the records disk kept" "snapshotted" \
  removal_guard "$(sed 's/snapshotted and then deleted/kept/' "$OPS_DIR/README.md" >"$WORK/README-kept.md"; echo "$WORK/README-kept.md")"

# shellcheck disable=SC2016 # jq programs, in single quotes
loop_refusals() {
refuses "  a template with no loop is refused" "the one loop" boxes_loop_guard "$(lmut 'del(.Resources["Fn::ForEach::Boxes"])')"
refuses "  a box in the list of another instance type is refused, naming the instance" "not the home box's instance" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2]["MoreBox${Name}"].Properties.InstanceType = "t4g.large"')"
refuses "  a box in the list whose records disk is not encrypted is refused, naming the disk" "not the home box's records disk" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2]["MoreRecordsVolume${Name}"].Properties.Encrypted = false')"
refuses "  a box in the list whose disk loses its keeping on a delete is refused" "not the home box's records disk" \
  boxes_loop_guard "$(lmut 'del(.Resources["Fn::ForEach::Boxes"][2]["MoreRecordsVolume${Name}"].DeletionPolicy)')"
refuses "  a box in the list attached to the home box's disk is refused" "reaches the home box by its own name" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2]["MoreRecordsAttachment${Name}"].Properties.VolumeId = {"Ref":"RecordsVolume"}')"
refuses "  a box in the list whose role reaches the home box's path in the bucket is refused" "reaches the home box by its own name" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2]["MoreBoxRole${Name}"].Properties.Policies[0].PolicyDocument.Statement[0].Resource = {"Fn::Sub":"${CopyBucket.Arn}/Box/*"}')"
refuses "  a box in the list whose list of the bucket is wider is refused, naming the role" "not the home box's role" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2]["MoreBoxRole${Name}"].Properties.Policies[0].PolicyDocument.Statement[1].Condition.StringLike["s3:prefix"] = ["*"]')"
refuses "  a box in the list whose start schedule fires at another hour than the home box's is refused (case 14)" "not the home box's start schedule" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2]["MoreBoxStart${Name}"].Properties.ScheduleExpression = "cron(0 3 * * ? *)"')"
refuses "  a box in the list whose start schedule starts the home box is refused (case 14)" "reaches the home box by its own name" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2]["MoreBoxStart${Name}"].Properties.Target.Input = {"Fn::Join":["",["{\"InstanceIds\":[\"",{"Ref":"Box"},"\"]}"]]}')"
refuses "  a box in the list with no start schedule is refused (case 14)" "more or less than" \
  boxes_loop_guard "$(lmut 'del(.Resources["Fn::ForEach::Boxes"][2]["MoreBoxStart${Name}"])')"
refuses "  a start schedule of the loop that waits on the list alone, so a stack with the night off adds one, is refused" "lacks it" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2]["MoreBoxStart${Name}"].Condition = "HasMoreBoxes"')"
refuses "  a box in the list with a resource beyond the six is refused" "more or less than" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2]["Extra${Name}"] = {"Type":"AWS::SNS::Topic"}')"
refuses "  a box in the list that outputs no address is refused, naming the outputs" "does not output its id, its address" \
  boxes_loop_guard "$(lmut 'del(.Outputs["Fn::ForEach::BoxOutputs"][2]["MoreBox${Name}Address"])')"
refuses "  and one whose output reads the home box is refused" "reaches the home box by its own name" \
  boxes_loop_guard "$(lmut '.Outputs["Fn::ForEach::BoxOutputs"][2]["MoreBox${Name}Id"].Value = {"Ref":"Box"}')"
refuses "  a loop whose ids have no stem of their own (an empty name makes the home box's) is refused" "an id the template already has" \
  boxes_loop_guard "$(lmut '.Resources["Fn::ForEach::Boxes"][2] |= with_entries(.key |= sub("^More"; "")) | .Outputs["Fn::ForEach::BoxOutputs"][2] |= with_entries(.key |= sub("^More"; ""))')"
refuses "  a default of blank (one empty name) is refused" "defaults to the word none" boxes_loop_guard "$(lmut '.Parameters.MoreBoxes.Default = ""')"
refuses "  a resource of the loop without its condition is refused" "lacks it" \
  boxes_loop_guard "$(lmut 'del(.Resources["Fn::ForEach::Boxes"][2]["MoreBox${Name}"].Condition)')"
refuses "  an output of the loop without its condition is refused" "lacks it" \
  boxes_loop_guard "$(lmut 'del(.Outputs["Fn::ForEach::BoxOutputs"][2]["MoreBox${Name}Id"].Condition)')"
refuses "  a condition that is true for the word none is refused" "lacks it" \
  boxes_loop_guard "$(lmut '.Conditions.HasMoreBoxes = {"Fn::Equals":[{"Fn::Join":["",{"Ref":"MoreBoxes"}]},"none"]}')"
refuses "  and a template without the transform is refused" "LanguageExtensions" boxes_loop_guard "$(lmut 'del(.Transform)')"
}
loop_refusals

echo "== the deploy role reaches this environment's boxes by tag and subnet, and no other (case 14 of docs/plans/2026-11-11-pooled-shape.md)"
# The role's two box statements name no box: a box added is one more instance with the environment's Env tag in the
# environment's subnet, and the role reaches it unchanged. The key push is held by the tag (the service reference gives
# the key push no subnet condition); the tunnel by the subnet's range, on port 22 alone.
# shellcheck disable=SC2016 # jq programs, in single quotes
deploy_boxes_guard() {
  must "$1" "the key push is not held to this environment's boxes by the Env tag and the ec2-user" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "PushKeyToOwnBox")] | length == 1 and .[0] == {"Sid":"PushKeyToOwnBox","Effect":"Allow","Action":"ec2-instance-connect:SendSSHPublicKey","Resource":{"Fn::Sub":"arn:${AWS::Partition}:ec2:${AWS::Region}:${AWS::AccountId}:instance/*"},"Condition":{"StringEquals":{"ec2:osuser":"ec2-user","ec2:ResourceTag/Env":{"Ref":"Env"}}}}'
  must "$1" "the tunnel is not held to the environment's subnet, port 22 and the shared endpoint" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "TunnelToOwnBox")] | length == 1 and .[0] == {"Sid":"TunnelToOwnBox","Effect":"Allow","Action":"ec2-instance-connect:OpenTunnel","Resource":{"Fn::Sub":["arn:${AWS::Partition}:ec2:${AWS::Region}:${AWS::AccountId}:instance-connect-endpoint/${EndpointId}",{"EndpointId":{"Fn::ImportValue":{"Fn::Sub":"${Network}-EndpointId"}}}]},"Condition":{"IpAddress":{"ec2-instance-connect:privateIpAddress":{"Ref":"SubnetCidr"}},"NumericEquals":{"ec2-instance-connect:remotePort":22}}}'
  must "$1" "the deploy role names a box of its own (a Box id or address), so a box added is not reached" \
    '[.Resources.DeployRole | .. | strings | select(test("\\$\\{Box[.}]"))] == [] and ([.Resources.DeployRole | .. | objects | select(has("Ref") and (.Ref | startswith("Box")))] == []) and ([.Resources.DeployRole | .. | objects | select(has("Fn::GetAtt") and (.["Fn::GetAtt"][0] | startswith("Box")))] == [])'
  must "$1" "the deploy role holds an Instance Connect action beyond the two" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | .Action | if type == "array" then .[] else . end | select(startswith("ec2-instance-connect:"))] | sort == ["ec2-instance-connect:OpenTunnel","ec2-instance-connect:SendSSHPublicKey"]'
}
passes "the deploy role pushes a key to any instance tagged for this environment and opens the tunnel to its subnet's range, and names no box of its own (case 14)" \
  deploy_boxes_guard "$WORK/env.json"
# shellcheck disable=SC2016 # jq programs, in single quotes
deploy_refusals() {
refuses "  a key push with no Env tag condition (any instance of the account) is refused" "is not held to this environment's boxes" \
  deploy_boxes_guard "$(mut 'del(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "PushKeyToOwnBox") | .Condition.StringEquals["ec2:ResourceTag/Env"])')"
refuses "  a key push held to another tag is refused" "is not held to this environment's boxes" \
  deploy_boxes_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "PushKeyToOwnBox") | .Condition.StringEquals) |= (del(.["ec2:ResourceTag/Env"]) | .["ec2:ResourceTag/Name"] = {"Ref":"Env"})')"
refuses "  a key push to the home box alone (the old statement) is refused" "is not held to this environment's boxes" \
  deploy_boxes_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "PushKeyToOwnBox")) |= (.Resource = {"Fn::Sub":"arn:${AWS::Partition}:ec2:${AWS::Region}:${AWS::AccountId}:instance/${Box}"} | del(.Condition.StringEquals["ec2:ResourceTag/Env"]))')"
refuses "  a tunnel to any address is refused" "is not held to the environment's subnet" \
  deploy_boxes_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "TunnelToOwnBox") | .Condition.IpAddress["ec2-instance-connect:privateIpAddress"]) = "0.0.0.0/0"')"
refuses "  a tunnel to the home box's address alone (the old statement) is refused" "is not held to the environment's subnet" \
  deploy_boxes_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "TunnelToOwnBox") | .Condition.IpAddress["ec2-instance-connect:privateIpAddress"]) = {"Fn::Sub":"${Box.PrivateIp}/32"}')"
refuses "  a tunnel on a port other than 22 is refused" "is not held to the environment's subnet" \
  deploy_boxes_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "TunnelToOwnBox") | .Condition.NumericEquals["ec2-instance-connect:remotePort"]) = 2222')"
refuses "  a third Instance Connect action is refused" "beyond the two" \
  deploy_boxes_guard "$(mut '.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement += [{"Sid":"X","Effect":"Allow","Action":"ec2-instance-connect:SendSerialConsoleSSHPublicKey","Resource":"*"}]')"
refuses "  a role that names a box of its own beside the two is refused" "names a box of its own" \
  deploy_boxes_guard "$(mut '.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement += [{"Sid":"X","Effect":"Allow","Action":"ec2:DescribeInstances","Resource":{"Fn::Sub":"arn:aws:ec2:*:*:instance/${Box}"}}]')"
}
deploy_refusals

echo "== the night stop in the template (cases 13 to 16 and 20 of docs/plans/2026-11-18-ridge-night-stop.md: the start schedule, its group and role, the switch, the alarm)"
# shellcheck disable=SC2016 # jq programs, in single quotes
night_guard() {
  must "$1" "NightStop is not a parameter of on and off that defaults to off" \
    '.Parameters.NightStop | .Type == "String" and .Default == "off" and .AllowedValues == ["on","off"]'
  must "$1" "HasNight is not NightStop equal to on" '.Conditions.HasNight == {"Fn::Equals":[{"Ref":"NightStop"},"on"]}'
  # case 15: a stack with NightStop off holds no schedule, group, start role or start alarm, and these four are all the switch holds
  must "$1" "a night resource (the group, the start role, the start schedule, the start alarm) is made with NightStop off, or another resource waits on it" \
    '[.Resources | to_entries[] | select(.value.Condition == "HasNight") | .key] | sort == ["AlarmStart","BoxStart","NightGroup","NightStartRole"]'
  must "$1" "the night resources are not of the types the plan names" \
    '.Resources | (.NightGroup.Type == "AWS::Scheduler::ScheduleGroup") and (.NightStartRole.Type == "AWS::IAM::Role") and (.BoxStart.Type == "AWS::Scheduler::Schedule") and (.AlarmStart.Type == "AWS::CloudWatch::Alarm")'
  must "$1" "the stack does not output NightStop, which the release reads to switch the box's timer" '.Outputs.NightStop.Value == {"Ref":"NightStop"}'
  # case 13: the schedule fires at 02:00 UTC, 9:00 +07, by EC2's start through the universal target, on this box, at the minute
  must "$1" "the start schedule does not fire at 02:00 UTC every day, at the minute" \
    '.Resources.BoxStart.Properties | .ScheduleExpression == "cron(0 2 * * ? *)" and .ScheduleExpressionTimezone == "UTC" and .FlexibleTimeWindow == {"Mode":"OFF"} and .State == "ENABLED"'
  must "$1" "the start schedule does not call EC2's startInstances on this stack's box, through the night role" \
    '.Resources.BoxStart.Properties.Target == {"Arn":"arn:aws:scheduler:::aws-sdk:ec2:startInstances","RoleArn":{"Fn::GetAtt":["NightStartRole","Arn"]},"Input":{"Fn::Join":["",["{\"InstanceIds\":[\"",{"Ref":"Box"},"\"]}"]]}}'
  must "$1" "the start schedule is not in the night group, which it names and waits for" \
    '.Resources | .BoxStart.Properties.GroupName == .NightGroup.Properties.Name and .BoxStart.DependsOn == "NightGroup"'
  # case 16: the start role can start this environment's boxes and do nothing else
  must "$1" "the start role is trusted by anything but EventBridge Scheduler, or not held to this account" \
    '.Resources.NightStartRole.Properties.AssumeRolePolicyDocument.Statement == [{"Effect":"Allow","Principal":{"Service":"scheduler.amazonaws.com"},"Action":"sts:AssumeRole","Condition":{"StringEquals":{"aws:SourceAccount":{"Ref":"AWS::AccountId"}}}}]'
  must "$1" "the start role can do more than start this environment's boxes by their Env tag" \
    '.Resources.NightStartRole.Properties | .ManagedPolicyArns == null and (.Policies | length == 1) and .Policies[0].PolicyDocument.Statement == [{"Sid":"StartOwnBoxes","Effect":"Allow","Action":"ec2:StartInstances","Resource":{"Fn::Sub":"arn:${AWS::Partition}:ec2:${AWS::Region}:${AWS::AccountId}:instance/*"},"Condition":{"StringEquals":{"ec2:ResourceTag/Env":{"Ref":"Env"}}}}]'
  must "$1" "the deploy role's start right is not ec2:StartInstances on this environment's boxes by tag alone" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "StartOwnBoxes")] == [{"Sid":"StartOwnBoxes","Effect":"Allow","Action":"ec2:StartInstances","Resource":{"Fn::Sub":"arn:${AWS::Partition}:ec2:${AWS::Region}:${AWS::AccountId}:instance/*"},"Condition":{"StringEquals":{"ec2:ResourceTag/Env":{"Ref":"Env"}}}}]'
  # case 20: a failed start sends one message to the alarms' topic
  must "$1" "AlarmStart does not read this stack's night group for a failed start (TargetErrorCount, Sum, one period, threshold 1)" \
    '.Resources.AlarmStart.Properties | .Namespace == "AWS/Scheduler" and .MetricName == "TargetErrorCount" and .Dimensions == [{"Name":"ScheduleGroup","Value":{"Fn::Sub":"credo-${Env}-night"}}] and .Statistic == "Sum" and .Period == 300 and .EvaluationPeriods == 1 and .Threshold == 1 and .ComparisonOperator == "GreaterThanOrEqualToThreshold" and .TreatMissingData == "notBreaching" and (.ActionsEnabled | . == null or . == true)'
  must "$1" "AlarmStart does not send its alarm and its return to normal to Alerts alone" \
    '.Resources.AlarmStart.Properties | .AlarmActions == [{"Ref":"Alerts"}] and .OKActions == [{"Ref":"Alerts"}] and .InsufficientDataActions == null'
  must "$1" "AlarmStart's group is not the one the schedule is in" \
    '.Resources | .NightGroup.Properties.Name == {"Fn::Sub":"credo-${Env}-night"} and .AlarmStart.Properties.Dimensions[0].Value == .NightGroup.Properties.Name'
}
passes "the night stop: the 02:00 UTC start of this stack's boxes, its group, its role and its alarm, all behind NightStop (cases 13, 15, 16, 20)" night_guard "$WORK/env.json"
refuses "  a start at another hour is refused (case 13)" "does not fire at 02:00 UTC" night_guard "$(mut '.Resources.BoxStart.Properties.ScheduleExpression = "cron(0 3 * * ? *)"')"
refuses "  a start on a flexible window, which may fire late, is refused (case 13)" "does not fire at 02:00 UTC" night_guard "$(mut '.Resources.BoxStart.Properties.FlexibleTimeWindow = {"Mode":"FLEXIBLE","MaximumWindowInMinutes":60}')"
refuses "  a start that calls stopInstances is refused (case 13)" "does not call EC2's startInstances" night_guard "$(mut '.Resources.BoxStart.Properties.Target.Arn = "arn:aws:scheduler:::aws-sdk:ec2:stopInstances"')"
refuses "  a start of an instance of no stack box is refused (case 13)" "does not call EC2's startInstances" night_guard "$(mut '.Resources.BoxStart.Properties.Target.Input = "{\"InstanceIds\":[\"i-0123456789abcdef0\"]}"')"
refuses "  a start schedule outside the night group is refused (case 13)" "not in the night group" night_guard "$(mut '.Resources.BoxStart.Properties.GroupName = "default"')"
refuses "  a schedule made with NightStop off is refused (case 15)" "is made with NightStop off" night_guard "$(mut 'del(.Resources.BoxStart.Condition)')"
refuses "  a group made with NightStop off is refused (case 15)" "is made with NightStop off" night_guard "$(mut 'del(.Resources.NightGroup.Condition)')"
refuses "  a start role made with NightStop off is refused (case 15)" "is made with NightStop off" night_guard "$(mut 'del(.Resources.NightStartRole.Condition)')"
refuses "  a start alarm made with NightStop off is refused (case 15)" "is made with NightStop off" night_guard "$(mut 'del(.Resources.AlarmStart.Condition)')"
refuses "  a night switch that defaults to on is refused (case 15)" "defaults to off" night_guard "$(mut '.Parameters.NightStop.Default = "on"')"
refuses "  a start role that can also stop is refused (case 16)" "can do more than start" night_guard "$(mut '.Resources.NightStartRole.Properties.Policies[0].PolicyDocument.Statement[0].Action = ["ec2:StartInstances","ec2:StopInstances"]')"
refuses "  a start role over every instance, not by tag, is refused (case 16)" "can do more than start" night_guard "$(mut 'del(.Resources.NightStartRole.Properties.Policies[0].PolicyDocument.Statement[0].Condition)')"
refuses "  a start role trusted by another service is refused (case 16)" "trusted by anything but EventBridge Scheduler" night_guard "$(mut '.Resources.NightStartRole.Properties.AssumeRolePolicyDocument.Statement[0].Principal.Service = "ec2.amazonaws.com"')"
refuses "  a start role with a managed policy is refused (case 16)" "can do more than start" night_guard "$(mut '.Resources.NightStartRole.Properties.ManagedPolicyArns = ["arn:aws:iam::aws:policy/AdministratorAccess"]')"
refuses "  a deploy role that may also stop is refused (case 16)" "deploy role's start right" night_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "StartOwnBoxes") | .Action) = ["ec2:StartInstances","ec2:StopInstances"]')"
refuses "  a deploy role that starts any instance is refused (case 16)" "deploy role's start right" night_guard "$(mut 'del(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Sid == "StartOwnBoxes") | .Condition)')"
refuses "  a start alarm on another metric is refused (case 20)" "does not read this stack's night group" night_guard "$(mut '.Resources.AlarmStart.Properties.MetricName = "InvocationAttemptCount"')"
refuses "  a start alarm that counts no start as a failure is refused (case 20)" "does not read this stack's night group" night_guard "$(mut '.Resources.AlarmStart.Properties.TreatMissingData = "breaching"')"
refuses "  a start alarm that sends to a second topic is refused (case 20)" "to Alerts alone" night_guard "$(mut '.Resources.AlarmStart.Properties.AlarmActions += [{"Ref":"Other"}]')"
# shellcheck disable=SC2016 # jq program, in single quotes
refuses "  a start alarm on another group than the schedule's is refused (case 20)" "does not read this stack's night group" night_guard "$(mut '.Resources.AlarmStart.Properties.Dimensions[0].Value = {"Fn::Sub":"credo-${Env}-other"}')"

# later 2 of the 2026-12-05 evening review: switching the night off removes what HasNight holds, and the fence refuses each id unless it
# is named; the runbook and stack.sh's header name each as `--take <id>`, read here from the template's own logical ids (the four
# of the home box, and the loop's start schedule as MoreBoxStart<name>), so a resource added to the switch is red until they say it.
# night_flags → the ids the switch holds, one a line (MoreBoxStart<name> for the loop's)
night_flags() {
  jq -r '(.Resources | to_entries[] | select(.value | type == "object" and .Condition == "HasNight") | .key),
    (.Resources["Fn::ForEach::Boxes"][2] | to_entries[] | select(.value.Condition == "HasMoreNight") | .key | sub("\\$\\{Name\\}$"; "<name>"))' "$WORK/env-full.json"
}
check "the switch holds the four of the home box and the start schedule of a box added" \
  "AlarmStart BoxStart MoreBoxStart<name> NightGroup NightStartRole" "$(night_flags | sort | tr '\n' ' ' | sed 's/ $//')"
# night_flags_named <file>: dies naming an id the file does not give as --take <id>
night_flags_named() {
  local id
  while IFS= read -r id; do
    grep -qF -- "--take $id" "$1" || die "$1 does not name --take $id, which switching the night off makes the fence refuse"
  done <<<"$(night_flags)"
}
passes "the runbook names each removal switching the night off makes the fence refuse (later 2)" night_flags_named "$OPS_DIR/README.md"
passes "stack.sh's header names each removal switching the night off makes the fence refuse (later 2)" night_flags_named "$OPS_DIR/stack.sh"
sed 's/--take NightGroup/--take NoGroup/g' "$OPS_DIR/README.md" >"$WORK/README-noflag.md"
refuses "  a runbook that lacks one of the flags is refused (later 2)" "does not name --take NightGroup" night_flags_named "$WORK/README-noflag.md"
sed 's/MoreBoxStart<name>/MoreBoxStartb2/g' "$OPS_DIR/stack.sh" >"$WORK/stack-noflag.sh"
refuses "  a stack.sh header that lacks the added box's start schedule is refused (later 2)" "does not name --take MoreBoxStart<name>" night_flags_named "$WORK/stack-noflag.sh"

echo "== the box's side of the copy: Litestream's pin, its configuration, the unit, the mount and the move (rows 7 to 12 of docs/plans/2026-11-11-continuous-copy.md)"
# need <file> <ERE> <what is missing>: dies unless a line of the file matches
CI_YML=$REPO_DIR/.github/workflows/ci.yml
DEPLOY_YML=$REPO_DIR/.github/workflows/deploy.yml
# mutated <name> <sed expression> <file> → the path of a copy of the file with the expression applied
mutated() {
  sed "$2" "$3" >"$WORK/$1"
  echo "$WORK/$1"
}
need() { grep -qE -- "$2" "$1" || die "$3"; }
# audit_unit_guard <unit>: the log's unit runs as a user of its own, its directory 0700 under umask 0077, its two ports set once
# and apart, its key read from a root-only file and written nowhere in the unit
audit_unit_guard() {
  need "$1" '^DynamicUser=yes$' "the log's unit does not run as a user of its own"
  need "$1" '^StateDirectoryMode=0700$' "the log's state directory is not 0700"
  need "$1" '^UMask=0077$' "the log's files are not made at umask 0077"
  need "$1" '^EnvironmentFile=/etc/audit-backbone/keys[.]env$' "the log's key is not read from /etc/audit-backbone/keys.env"
  [ "$(grep -c '^Environment=PORT=[0-9]*$' "$1" || true)" = 1 ] || die "the log's unit does not set PORT once"
  [ "$(grep -c '^Environment=OPEN_PORT=[0-9]*$' "$1" || true)" = 1 ] || die "the log's unit does not set OPEN_PORT once"
  [ "$(unit_port "$1")" != "$(sed -n 's/^Environment=OPEN_PORT=//p' "$1")" ] || die "the log's unit sets one port for writing and reading"
  ! grep -q 'ACTIVITY_WRITE_KEY\|^User=root' "$1" || die "the log's unit holds its key or runs as root"
}
passes "the log's unit runs as a user of its own, 0700 under umask 0077, with its ports set once and its key from a root-only file (row 3)" \
  audit_unit_guard "$OPS_DIR/audit-backbone.service"
refuses "  a unit that is not a user of its own is refused" "does not run as a user of its own" \
  audit_unit_guard "$(mutated aud-nouser.service 's#^DynamicUser=yes#DynamicUser=no#' "$OPS_DIR/audit-backbone.service")"
refuses "  a unit whose directory is not 0700 is refused" "state directory is not 0700" \
  audit_unit_guard "$(mutated aud-mode.service 's#^StateDirectoryMode=0700#StateDirectoryMode=0755#' "$OPS_DIR/audit-backbone.service")"
refuses "  a unit without the umask is refused" "umask 0077" \
  audit_unit_guard "$(mutated aud-umask.service '/^UMask=0077/d' "$OPS_DIR/audit-backbone.service")"
refuses "  a unit that reads its key from elsewhere is refused" "keys.env" \
  audit_unit_guard "$(mutated aud-keyfile.service 's#/etc/audit-backbone/keys.env#/etc/audit-backbone/other.env#' "$OPS_DIR/audit-backbone.service")"
refuses "  a unit that holds the key itself is refused" "holds its key or runs as root" \
  audit_unit_guard "$(mutated aud-key.service 's#^ExecStart=.*#& ACTIVITY_WRITE_KEY=abc#' "$OPS_DIR/audit-backbone.service")"
refuses "  a unit with one port for writing and reading is refused" "one port for writing and reading" \
  audit_unit_guard "$(mutated aud-ports.service 's#^Environment=OPEN_PORT=3185#Environment=OPEN_PORT=3184#' "$OPS_DIR/audit-backbone.service")"
# first_before <file> <ERE first> <ERE second> <what is wrong>: dies unless the first match comes before the second, both present
first_before() {
  FB_A=$2 FB_B=$3 awk '$0 ~ ENVIRON["FB_A"] && !x {x=NR} $0 ~ ENVIRON["FB_B"] && !y {y=NR} END{exit !(x && y && x < y)}' "$1" || die "$4"
}
# records_block <release.sh> → the script the release runs on the box to mount the records disk
records_block() { sed -n "/<<'REMOTE' || RECORDS_RC/,/^REMOTE\$/p" "$1"; }
# row 7: the version and the sum have one home (the pin); the job and the release both compare the archive's sum before
# unpacking it, and nothing else holds the sum or the version
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
pin_guard() { # <pin> <release.sh> <lib.sh> <ci.yml>
  need "$1" '^LITESTREAM_VERSION=[0-9]+[.][0-9]+[.][0-9]+$' "the pin holds no version"
  need "$1" '^LITESTREAM_ARM64_SHA256=[0-9a-f]{64}$' "the pin holds no SHA-256 for the arm64 archive"
  local ver sum other
  ver=$(sed -n 's/^LITESTREAM_VERSION=//p' "$1")
  sum=$(sed -n 's/^LITESTREAM_ARM64_SHA256=//p' "$1")
  other=$(grep -cF -e "$sum" -e "$ver" "$2" "$3" "$4" | tr '\n' ' ')
  case $other in *:[1-9]*) die "the version or the sum is written outside the pin ($other)" ;; esac
  local step=$WORK/ci-litestream-step.txt
  sed -n '/name: Litestream, the pinned archive/,/^      # No stored key/p' "$4" >"$step"
  [ -s "$step" ] || die "the deploy job has no Litestream step"
  need "$step" 'sha256sum -c -$' "the deploy job does not check the Litestream archive's sum"
  first_before "$step" 'curl -fsSL' 'sha256sum -c -$' "the job checks the sum before it fetches"
  first_before "$4" 'name: Litestream, the pinned archive' 'run: bash ops/release.sh "\$DEPLOY_ENV"' "the job releases before it fetches the archive"
  need "$4" 'LITESTREAM_ARCHIVE: ' "the job does not hand the archive to the release"
  first_before "$3" 'LITESTREAM_ARM64_SHA256" ]' 'tar -xzf' "the release unpacks the archive before comparing its sum"
  need "$3" 'die "the Litestream archive is' "the release has no refusal for an archive that is not the pin's"
}
# unpack_with <pin dir> <archive>: litestream_binary on a pin and an archive of the test's own, 
unpack_with() {
  local WORK=$1/work
  mkdir -p "$WORK"
  LITESTREAM_PIN=$1/litestream.pin LITESTREAM_ARCHIVE=$2 litestream_binary "$1/out"
}
lpin=$WORK/lpin
mkdir -p "$lpin"
printf 'a binary' >"$lpin/litestream"
tar -czf "$lpin/real.tar.gz" -C "$lpin" litestream
printf 'another' >"$lpin/litestream"
tar -czf "$lpin/other.tar.gz" -C "$lpin" litestream
printf 'LITESTREAM_VERSION=0.0.1\nLITESTREAM_ARM64_SHA256=%s\n' "$(shasum -a 256 "$lpin/real.tar.gz" | cut -d' ' -f1)" >"$lpin/litestream.pin"
printf 'LITESTREAM_VERSION=0.0.1\nLITESTREAM_ARM64_SHA256=FILL\n' >"$WORK/fill.pin"
passes "the pin, the job and the release: one home for the version and the sum, each checking the archive before it is unpacked (row 7)" \
  pin_guard "$OPS_DIR/litestream.pin" "$OPS_DIR/release.sh" "$OPS_DIR/lib.sh" "$DEPLOY_YML"
refuses "  a sum written in the release too is refused" "outside the pin" \
  pin_guard "$OPS_DIR/litestream.pin" "$(mutated release-sum.sh "s#^set -euo pipefail#LS_SUM=$(sed -n 's/^LITESTREAM_ARM64_SHA256=//p' "$OPS_DIR/litestream.pin")#" "$OPS_DIR/release.sh")" "$OPS_DIR/lib.sh" "$DEPLOY_YML"
refuses "  a pin that is a FILL marker is refused" "holds no SHA-256" \
  pin_guard "$WORK/fill.pin" "$OPS_DIR/release.sh" "$OPS_DIR/lib.sh" "$DEPLOY_YML"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a deploy job that does not compare the archive's sum is refused" "does not check the Litestream archive's sum" \
  pin_guard "$OPS_DIR/litestream.pin" "$OPS_DIR/release.sh" "$OPS_DIR/lib.sh" "$(mutated wf-nosum.yml '/LITESTREAM_ARM64_SHA256  \$archive/d' "$DEPLOY_YML")"
passes "  the release unpacks an archive whose sum is the pin's" unpack_with "$lpin" "$lpin/real.tar.gz"
refuses "  and refuses one whose sum is not, unpacking nothing" "the pin says" unpack_with "$lpin" "$lpin/other.tar.gz"
fill_pin() { LITESTREAM_PIN=$WORK/fill.pin litestream_pin; }
refuses "  a pin with a FILL marker stops the release before anything is fetched" "holds no SHA-256" fill_pin
# row 8: the copy's configuration
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
copy_config_guard() { # <litestream.yml> <release.sh>
  need "$1" '^  enabled: false$' "the copy's own deleting is not off"
  need "$1" '^  - path: /var/lib/c-storage/c-storage[.]db$' "the configuration does not name the records' file"
  need "$1" '^      url: \$\{COPY_URL\}$' "the copy's address is not the box's path"
  need "$1" '^      sync-interval: 1s$' "the copy does not sync every second"
  need "$1" '^  interval: 24h$' "the copy does not take a full copy a day"
  need "$2" "COPY_URL=s3://%s/%s[?]region=%s" "the release writes an address with no region (Litestream then asks us-east-1 where the bucket is, which the box cannot reach)"
  need "$2" '"[$]COPY_BUCKET" "[$]COPY_PATH" "[$]CREDO_REGION"' "the release builds the address from something other than the bucket, COPY_PATH and the region"
  [ "$(grep -v '^ *#' "$2" | grep -cF 'Box/records' || true)" = 0 ] || die "the release writes the box's path in the bucket as a literal, not from COPY_PATH"
}
passes "the copy's configuration names the records' file, the box's path, a sync a second, a full copy a day and its own deleting off (row 8)" \
  copy_config_guard "$OPS_DIR/litestream.yml" "$OPS_DIR/release.sh"
refuses "  a configuration that deletes in the bucket is refused" "own deleting is not off" \
  copy_config_guard "$(mutated ls-del.yml 's#^  enabled: false#  enabled: true#' "$OPS_DIR/litestream.yml")" "$OPS_DIR/release.sh"
refuses "  an address with no region is refused" "writes an address with no region" \
  copy_config_guard "$OPS_DIR/litestream.yml" "$(mutated release-noregion.sh 's#COPY_URL=s3://%s/%s?region=%s#COPY_URL=s3://%s/%s#' "$OPS_DIR/release.sh")"
refuses "  and one whose path is written out in the release again" "as a literal" \
  copy_config_guard "$OPS_DIR/litestream.yml" "$(mutated release-literal.sh 's#^RECORDS_VOLUME=#BOX_PATH=Box/records; RECORDS_VOLUME=#' "$OPS_DIR/release.sh")"
# row 9: the unit
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
unit_guard() { # <c-storage.service> <lib.sh>
  need "$1" '^ExecStart=/opt/c-storage/litestream replicate .*-exec /opt/c-storage/c-storage$' "the unit does not start Litestream with c-storage as its child"
  need "$1" '^RequiresMountsFor=/var/lib/private/c-storage$' "the unit does not wait on the records disk's mount"
  need "$1" '^EnvironmentFile=/etc/c-storage/copy.env$' "the unit does not read the copy's address"
  need "$2" '^RECORDS_MOUNT=/var/lib/private/c-storage$' "the scripts and the unit name different mounts"
}
passes "c-storage's unit starts Litestream with c-storage as its child, and waits on the records disk's mount (row 9)" \
  unit_guard "$OPS_DIR/c-storage.service" "$OPS_DIR/lib.sh"
refuses "  a unit that starts c-storage alone is refused" "c-storage as its child" \
  unit_guard "$(mutated unit-plain.service 's#^ExecStart=.*#ExecStart=/opt/c-storage/c-storage#' "$OPS_DIR/c-storage.service")" "$OPS_DIR/lib.sh"
refuses "  a unit that does not wait on the mount is refused" "wait on the records disk" \
  unit_guard "$(mutated unit-nomount.service '/^RequiresMountsFor=/d' "$OPS_DIR/c-storage.service")" "$OPS_DIR/lib.sh"
# row 10: the release stops before the restart when the disk is not mounted
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
mount_refusal_guard() { # <release.sh>
  need "$1" 'mountpoint -q \$RECORDS_MOUNT" \|\| die "the records disk is not mounted' "the release does not refuse a records disk that is not mounted"
  first_before "$1" 'mountpoint -q \$RECORDS_MOUNT" \|\| die' 'systemctl restart c-storage' "the release restarts c-storage before it reads the mount"
}
passes "a release refuses to start c-storage when the records disk is not mounted (row 10)" mount_refusal_guard "$OPS_DIR/release.sh"
# the records path sits under /var/lib/private, mode 0700 root: a box command that names it runs under sudo
# (the fake box has no such folder, so this guards the text; the unprivileged check once read "not mounted" of a mount that was there)
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
mount_root_guard() { # <release.sh> <lib.sh>
  need "$1" 'box "sudo mountpoint -q \$RECORDS_MOUNT" \|\| die' "the release reads the records mount without root"
  [ "$(grep -hE '(^|[^a-z_])box [^|]*RECORDS_MOUNT' "$1" "$2" | grep -vc 'sudo' || true)" = 0 ] || die "a box command names the records path without sudo"
}
passes "a box command that names the records path runs as root (the path is 0700)" mount_root_guard "$OPS_DIR/release.sh" "$OPS_DIR/lib.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release whose mount check drops sudo is refused" "without root" \
  mount_root_guard "$(mutated release-nosudo.sh 's/box "sudo mountpoint/box "mountpoint/' "$OPS_DIR/release.sh")" "$OPS_DIR/lib.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a resources read that drops sudo is refused" "without sudo" \
  mount_root_guard "$OPS_DIR/release.sh" "$(mutated lib-nosudo.sh 's/box sudo bash -s "\$RECORDS_MOUNT"/box bash -s "$RECORDS_MOUNT"/' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release with no such refusal is refused" "does not refuse a records disk" \
  mount_refusal_guard "$(mutated release-nomount.sh '/mountpoint -q \$RECORDS_MOUNT" || die/d' "$OPS_DIR/release.sh")"
# row 11: a file on the system disk moves once, c-storage stopped, and the old one is kept
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
move_guard() { # <release.sh>
  local b=$WORK/records-block.sh
  records_block "$1" >"$b"
  [ -s "$b" ] || die "the release has no records disk step"
  first_before "$b" 'systemctl stop c-storage' 'cp -p "\$old" ' "the file is copied before c-storage is stopped"
  first_before "$b" 'cp -p "\$old" ' 'mv "\$old" "\$old[.]moved"' "the old file is set aside before it is copied"
  first_before "$b" '\[ -e "\$tmp/c-storage.db" \]' 'cp -p "\$old" ' "the file is moved without asking whether the disk holds one already"
  [ "$(grep -cE '(^|[ ;])(rm|shred|unlink) ' "$b")" = 0 ] || die "the records disk step deletes a file"
}
passes "a file on the system disk is moved once onto a blank records disk with c-storage stopped, and the old one is kept (row 11)" move_guard "$OPS_DIR/release.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release that deletes the old file is refused" "deletes a file" \
  move_guard "$(mutated release-rm.sh 's#mv "\$old" "\$old.moved"#rm -f "$old"; mv "$old" "$old.moved"#' "$OPS_DIR/release.sh")"
# row 12: a records disk with no c-storage.db and a copy waiting is a restore, never a fresh start: blank, hand-formatted
# or hand-mounted alike, refused before anything is formatted or started, naming the one scripted path
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
blank_guard() { # <release.sh>
  local b=$WORK/records-block.sh
  records_block "$1" >"$b"
  need "$b" 'list-objects-v2 --bucket "\$bucket" --prefix "\$cpath/"' "the release does not list the box's path in the bucket"
  first_before "$b" '^  if copy_held; then refuse_held; fi' 'mkfs[.]xfs' "the disk is formatted before the bucket is read"
  need "$b" '^  exit 4$' "a copy in the bucket does not end the step with exit 4"
  [ "$(grep -c '^ *if \[ ! -e "\$mnt/c-storage.db" \] && copy_held; then refuse_held; fi' "$b")" = 2 ] ||
    die "a disk with no c-storage.db, formatted or mounted by hand, is not refused when the bucket holds a copy (both the mounted case and the check after the mount)"
  need "$1" '4\) die "the records disk holds no c-storage.db and the bucket holds a copy' "the release does not name the refusal"
  need "$1" 'ops/restore.sh \$ENVNAME\$RESTORE_BOX --onto-blank' "the release does not name the one scripted restore"
  # the box's name goes into that command on a box added, and nothing extra on the home box
  local def want got w
  def=$(grep -E '^RESTORE_BOX=.*BOX_WANTED' "$1" || true)
  [ -n "$def" ] || die "the release does not work out the restore's --box from the box wanted"
  for w in home b2; do
    want=''
    if [ "$w" = b2 ]; then want=' --box b2'; fi
    got=$(BOX_WANTED=$w bash -c "$def; printf '%s' \"\$RESTORE_BOX\"") || die "the restore's --box line does not run"
    [ "$got" = "$want" ] || die "the release names '$got' for the restore on box $w, not '$want'"
  done
}
passes "a records disk with no c-storage.db whose box path in the bucket holds a copy refuses a fresh start, blank or mounted by hand, and names ops/restore.sh --onto-blank (row 12)" blank_guard "$OPS_DIR/release.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release whose refusal drops the box from the restore it names is refused" "does not name the one scripted restore" \
  blank_guard "$(mutated release-nobox.sh 's#ops/restore.sh $ENVNAME$RESTORE_BOX --onto-blank#ops/restore.sh $ENVNAME --onto-blank#' "$OPS_DIR/release.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release that names --box on the home box too is refused" "names ' --box home'" \
  blank_guard "$(mutated release-homebox.sh 's#^RESTORE_BOX=.*#RESTORE_BOX=" --box $BOX_WANTED"#' "$OPS_DIR/release.sh")"
refuses "  a release that formats first is refused" "formatted before the bucket" \
  blank_guard "$(awk '/^  if copy_held; then refuse_held; fi/ && !d {print "  mkfs.xfs -q \"$dev\""; d=1} {print}' "$OPS_DIR/release.sh" >"$WORK/release-mkfs.sh"; echo "$WORK/release-mkfs.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release whose refusal never stops it is refused" "does not end the step with exit 4" \
  blank_guard "$(mutated release-nostop.sh 's#^  exit 4$#  exit 0#' "$OPS_DIR/release.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release that lets a hand-formatted disk through to c-storage is refused" "formatted or mounted by hand" \
  blank_guard "$(mutated release-nohand.sh '/^mount "$mnt"$/,/records disk: mounted at/{/copy_held; then refuse_held/d;}' "$OPS_DIR/release.sh")"
echo "== the release's second half: the activity log's binary, key and unit (cases 7 and 8 of docs/plans/2026-11-12-activity-log.md)"
# The order is the safety: c-storage's half is installed, restarted and named by its /health before the log's half
# starts, and a failure in the log's half dies through audit_die alone, so it names itself and c-storage stays as it is.
# shellcheck disable=SC2016 # the script's source text is searched, not expanded
audit_half_guard() { # <release.sh>
  local fb=$1
  first_before "$fb" '^keys_unchanged "[$]keys_before"' '^[^#]*audit-backbone' "the log's half starts before c-storage's is done"
  first_before "$fb" 'wait_build "[$]sha" 30 box curl .*BOX_PORT/health' '^audit_die\(\)' "the log's half is defined before c-storage's /health names the commit"
  first_before "$fb" 'restart c-storage.$' '^[^#]*audit-backbone' "the log's half starts before c-storage's restart"
  ! awk '/^keys_unchanged "[$]keys_before"/ {on = 1; next} on && !/^audit_die\(\)/ && !/^night_die\(\)/ && !/^step "the night stop/ && /^[^#]*(^|[^_a-z])die / {bad = 1} END {exit !bad}' "$fb" || die "a bare die in the log's half (it must end through audit_die, which names the half)"
  need "$fb" '^\[ "[$]got_audit_sum" = "[$]want_audit_sum" \] \|\| audit_die "the log.s binary arrived as' "a log binary whose checksum differs is not refused"
  need "$fb" 'elif \[ -n "[$][{]RELEASE_BINARY:-[}]" \]; then$' "the job's missing RELEASE_AUDIT_BINARY is not a case of its own"
  grep -A1 'elif \[ -n "[$][{]RELEASE_BINARY:-[}]" \]; then$' "$fb" | grep -q 'audit_die "the job names no RELEASE_AUDIT_BINARY' || die "a job that names no log binary is not refused by name"
  local inst
  inst=$(sed -n "/^box 'sudo chmod 0755 \/opt\/audit-backbone/,/audit_die \"the log could not be installed/p" "$fb")
  if [ -z "$inst" ] || grep -q 'c-storage' <<<"$inst"; then die "the log's install is missing or touches c-storage"; fi
  awk <<<"$inst" '/listen.env.new/ && !a {a = NR} /credo-audit-backbone.new \/opt/ && !b {b = NR} /service.new/ && !c {c = NR} END {exit !(a && b && c && a < b && b < c)}' || die "the log's unit is not renamed last, after its address and binary"
}
passes "the log's half starts after c-storage's is installed and named by its /health, dies only through audit_die, refuses a differing checksum and a job with no log binary" \
  audit_half_guard "$OPS_DIR/release.sh"
refuses "  a log's half that starts before c-storage's restart is refused" "starts before c-storage's is done" \
  audit_half_guard "$(mutated release-audit-early.sh 's#^step "the keys, made once"#audit-backbone() { :; }; &#' "$OPS_DIR/release.sh")"
refuses "  a log's half that dies bare is refused" "a bare die in the log's half" \
  audit_half_guard "$(mutated release-audit-die.sh 's#audit_die "the log is not active"#die "the log is not active"#' "$OPS_DIR/release.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release that no longer compares the log binary's checksum is refused" "checksum differs is not refused" \
  audit_half_guard "$(mutated release-audit-sum.sh '/^\[ "\$got_audit_sum" = /d' "$OPS_DIR/release.sh")"
refuses "  a job with no named log binary that goes on is refused" "names no log binary is not refused by name" \
  audit_half_guard "$(mutated release-audit-job.sh 's#audit_die "the job names no RELEASE_AUDIT_BINARY#echo "the job names no RELEASE_AUDIT_BINARY#' "$OPS_DIR/release.sh")"
refuses "  an install that renames the unit before the binary is refused" "not renamed last" \
  audit_half_guard "$(mutated release-audit-order.sh 's#credo-audit-backbone.new /opt/audit-backbone/credo-audit-backbone \&\&#audit-backbone.service.new /etc/systemd/system/audit-backbone.service \&\& sudo mv -f /opt/audit-backbone/credo-audit-backbone.new /opt/audit-backbone/credo-audit-backbone \&\&#' "$OPS_DIR/release.sh")"
# row 8: the key is made by the first release and never rewritten by a later one: the script the release runs on the box,
# extracted and run twice on a folder of the test's own (chown and stat are the box's; the folder stands for /etc/audit-backbone)
audit_key_script() { # <release.sh> <folder> → the script, pointed at the folder
  sed -n "/<<'REMOTE' || audit_die \"the log's key/,/^REMOTE\$/p" "$1" | sed '1d;$d' | sed -e "s#/etc/audit-backbone#$2#g" -e '/chown root:root/d' -e '/^stat -c/d'
}
audit_key_run() { # <release.sh> <folder> → "<first line>|<mode>|<same after a second run>"
  local rel=$1 dir=$2 first mode keep second
  mkdir -p "$dir"
  rm -f "$dir/keys.env"
  audit_key_script "$rel" "$dir" >"$dir/script.sh"
  first=$(bash "$dir/script.sh")
  mode=$(find "$dir/keys.env" -perm 600 | wc -l | tr -d ' ')
  keep=$(cat "$dir/keys.env")
  second=$(bash "$dir/script.sh")
  [ "$keep" = "$(cat "$dir/keys.env")" ] && keep=same || keep=rewritten
  echo "$first|$mode|$second|$keep|$(grep -c '^ACTIVITY_WRITE_KEY=[0-9a-f]\{64\}$' "$dir/keys.env" | tr -d ' ')"
}
check "the log's key is made once, root-only, 64 hex characters, and a second release leaves it and says so" \
  "activity log key: made|1|activity log key: present, left as it is|same|1" "$(audit_key_run "$OPS_DIR/release.sh" "$WORK/audit-key")"
# shellcheck disable=SC2016 # sed programs, in single quotes
check "  and a release that always writes it is seen: the second run rewrites" \
  "activity log key: made|1|activity log key: made|rewritten|1" \
  "$(audit_key_run "$(mutated release-audit-key.sh 's#^if \[ -e "\$f" \]; then$#if false; then#' "$OPS_DIR/release.sh")" "$WORK/audit-key2")"
echo "== (the release's second half ends here)"
echo "== the box's timer rides the release (cases 12, 17 and 22 of docs/plans/2026-11-18-ridge-night-stop.md)"
# case 12 and 13: the timer's hour, from the unit, against the start schedule's hour, from the template: 22:00 and 9:00 +07 in UTC
night_timer_guard() { # <timer> <service> <env json>
  local timer=$1 service=$2 tpl=$3 cal hour start_hour
  cal=$(sed -n 's/^OnCalendar=//p' "$timer")
  [ "$cal" = '*-*-* 15:00:00 UTC' ] || die "the timer does not fire daily at 15:00:00 UTC (22:00 +07): '$cal'"
  grep -qx 'Persistent=false' "$timer" || die "the timer is not marked Persistent=false (a box started at night would be stopped for a time it missed)"
  [ "$(grep -c '^Persistent=' "$timer")" = 1 ] || die "the timer names Persistent twice"
  grep -qx 'WantedBy=timers.target' "$timer" || die "the timer is not wanted by timers.target"
  grep -qx 'Unit=night-stop.service' "$timer" || die "the timer starts no night-stop.service"
  grep -qx 'Type=oneshot' "$service" || die "the service is not a oneshot"
  grep -qx 'ExecStart=/opt/c-storage/night-stop.sh' "$service" || die "the service does not run the installed script"
  hour=${cal#*-*-* }
  hour=${hour%%:*}
  start_hour=$(jq -r '.Resources.BoxStart.Properties.ScheduleExpression | split(" ")[1]' "$tpl")
  [ $(((start_hour + 24 - 10#$hour) % 24)) = 11 ] || die "the start schedule (hour $start_hour UTC) is not eleven hours after the timer (hour $hour UTC)"
}
passes "the timer fires at 15:00 UTC every day, not persistent, and the start schedule's 02:00 UTC is eleven hours after it (cases 12 and 13)" \
  night_timer_guard "$OPS_DIR/night-stop.timer" "$OPS_DIR/night-stop.service" "$WORK/env.json"
refuses "  a timer at another hour is refused (case 12)" "does not fire daily at 15:00:00 UTC" \
  night_timer_guard "$(mutated night-timer-hour.timer 's/^OnCalendar=.*/OnCalendar=*-*-* 16:00:00 UTC/' "$OPS_DIR/night-stop.timer")" "$OPS_DIR/night-stop.service" "$WORK/env.json"
refuses "  a timer in local time, not UTC, is refused (case 12)" "does not fire daily at 15:00:00 UTC" \
  night_timer_guard "$(mutated night-timer-local.timer 's/ UTC$//' "$OPS_DIR/night-stop.timer")" "$OPS_DIR/night-stop.service" "$WORK/env.json"
refuses "  a persistent timer is refused (case 12)" "Persistent=false" \
  night_timer_guard "$(mutated night-timer-persist.timer 's/^Persistent=false/Persistent=true/' "$OPS_DIR/night-stop.timer")" "$OPS_DIR/night-stop.service" "$WORK/env.json"
refuses "  a start schedule that is not eleven hours after the timer is refused (case 13)" "not eleven hours after the timer" \
  night_timer_guard "$OPS_DIR/night-stop.timer" "$OPS_DIR/night-stop.service" "$(mut '.Resources.BoxStart.Properties.ScheduleExpression = "cron(0 3 * * ? *)"')"
refuses "  a service that runs another script is refused" "does not run the installed script" \
  night_timer_guard "$OPS_DIR/night-stop.timer" "$(mutated night-service.service 's#^ExecStart=.*#ExecStart=/sbin/poweroff#' "$OPS_DIR/night-stop.service")" "$WORK/env.json"

# case 17: the release switches the timer by the stack's NightStop: the decision, and the box's own script run on a scratch folder
night_stack() { # <NightStop output or none> → a stack body
  if [ "$1" = none ]; then echo '{"Stacks":[{"Outputs":[{"OutputKey":"BoxId","OutputValue":"i-test"}]}]}'; else jq -nc --arg v "$1" '{Stacks:[{Outputs:[{OutputKey:"NightStop",OutputValue:$v}]}]}'; fi
}
STACK_JSON=$(night_stack on)
check "17: a stack whose NightStop output reads on enables the timer" enable "$(night_action)"
STACK_JSON=$(night_stack off)
check "  a stack with NightStop off disables it" disable "$(night_action)"
STACK_JSON=$(night_stack none)
check "  a stack made before the parameter, with no such output, disables it (a push before the stack run ships the timer off)" disable "$(night_action)"
STACK_JSON=''
night_remote() { # <release.sh> <enable|disable> <folder> → the box's script of the night half, run on a folder, systemctl's calls
  local rel=$1 dir=$3
  rm -rf "${dir:?}"
  mkdir -p "$dir/opt" "$dir/units" "$dir/bin"
  for f in night-stop.sh night-stop.service night-stop.timer; do cp "$OPS_DIR/$f" "$dir/opt/$f.new"; done
  printf '#!/bin/sh\necho "$*" >>%s/systemctl.calls\ncase "$*" in "is-enabled night-stop.timer") cat %s/state 2>/dev/null || echo disabled ;; esac\n' "$dir" "$dir" >"$dir/bin/systemctl"
  chmod +x "$dir/bin/systemctl"
  sed -n "/^box sudo bash -s -- \"[$]night\" <<'REMOTE'/,/^REMOTE\$/p" "$rel" | sed '1d;$d' |
    sed -e "s#/opt/c-storage#$dir/opt#g" -e "s#/etc/systemd/system#$dir/units#g" >"$dir/script.sh"
  [ -s "$dir/script.sh" ] || { echo "no script"; return 0; }
  [ "$2" != enable ] || echo enabled >"$dir/state"
  PATH="$dir/bin:$PATH" bash "$dir/script.sh" "$2" | tr '\n' ' '
  echo "|$(tr '\n' ',' <"$dir/systemctl.calls")|$(find "$dir/units" -type f | sed 's#.*/##' | sort | tr '\n' ' ')|$(find "$dir/opt" -name 'night-stop.sh' -perm -755 | wc -l | tr -d ' ')"
}
check "17: the release's night half, run for enable, installs the three files, runs the script's mode 755, reloads and enables the timer now" \
  "night-stop.timer: enabled |daemon-reload,enable --now night-stop.timer,is-enabled night-stop.timer,|night-stop.service night-stop.timer |1" \
  "$(night_remote "$OPS_DIR/release.sh" enable "$WORK/night-rel1")"
check "  run for disable, it installs the same and disables the timer now, never enables it" \
  "night-stop.timer: disabled |daemon-reload,disable --now night-stop.timer,is-enabled night-stop.timer,|night-stop.service night-stop.timer |1" \
  "$(night_remote "$OPS_DIR/release.sh" disable "$WORK/night-rel2")"
night_release_guard() { # <release.sh>: the half starts after both others and dies only through its own function
  local fb=$1
  first_before "$fb" 'wait_build "[$]sha" 30 box curl .*AUDIT_PORT/health' '^night_die\(\)' "the night half is defined before the activity log's /health names the commit"
  first_before "$fb" 'wait_build "[$]sha" 30 box curl .*AUDIT_PORT/health' '^step "the night stop' "the night half starts before the activity log's /health names the commit"
  ! awk '/^night_die\(\)/ {on = 1; next} on && /^echo "released/ {exit} on && /^[^#]*(^|[^_a-z])die / {bad = 1} END {exit !bad}' "$fb" || die "a bare die in the night half (it must end through night_die)"
  need "$fb" '^night=[$]\(night_action\)$' "the timer is not switched by night_action"
}
passes "the night half starts after the log's half is named by its /health, and ends only through night_die" night_release_guard "$OPS_DIR/release.sh"
refuses "  a night half that starts before the activity log's half is done is refused" "starts before the activity log" \
  night_release_guard "$(mutated release-night-early.sh 's#^step "the keys, made once"#step "the night stop: early"\n&#' "$OPS_DIR/release.sh")"
# shellcheck disable=SC2016 # a sed program, in single quotes
refuses "  a night half that decides by anything but night_action is refused" "not switched by night_action" \
  night_release_guard "$(mutated release-night-always.sh 's#^night=\$(night_action)$#night=enable#' "$OPS_DIR/release.sh")"
refuses "  a bare die in the night half is refused" "a bare die in the night half" \
  night_release_guard "$(mutated release-night-die.sh 's#night_die "the timer reads#die "the timer reads#' "$OPS_DIR/release.sh")"

# case 22: a full copy lands at least daily though the box sleeps from 22:00 to 9:00. Litestream's boundaries sit at multiples of
# the interval since the epoch (00:00 UTC for 24h, which is 7:00 +07: asleep), and its own start makes the full copy that is due
# (store.go's monitorCompactionLevel and CompactDB, read at 0.5.18), so the interval must be at most a day and the pin the one read.
snapshot_guard() { # <litestream.yml> <litestream.pin>
  local hours
  hours=$(sed -n 's/^  interval: \([0-9][0-9]*\)h$/\1/p' "$1")
  [ -n "$hours" ] && [ "$hours" -le 24 ] || die "the snapshot interval is not a whole number of hours of at most 24 (a longer one could pass the box's sleep unfilled): '$hours'"
  grep -qx "LITESTREAM_VERSION=0.5.18" "$2" || die "Litestream's pin moved past 0.5.18: re-read store.go's monitorCompactionLevel and CompactDB (a start makes the full copy that is due) before moving the night stop's reading"
}
passes "the full copy's interval is at most a day, on the Litestream the start-up catch-up was read in (case 22)" snapshot_guard "$OPS_DIR/litestream.yml" "$OPS_DIR/litestream.pin"
refuses "  an interval of 48 hours is refused (case 22)" "at most 24" snapshot_guard "$(mutated ls-48.yml 's/interval: 24h/interval: 48h/' "$OPS_DIR/litestream.yml")" "$OPS_DIR/litestream.pin"
refuses "  a pin that moved is refused until the read is repeated (case 22)" "pin moved past 0.5.18" snapshot_guard "$OPS_DIR/litestream.yml" "$(mutated ls-pin 's/^LITESTREAM_VERSION=.*/LITESTREAM_VERSION=0.5.19/' "$OPS_DIR/litestream.pin")"
echo "== the activity log's gate in CI, and the deploy's build of it (case 14 of docs/plans/2026-11-12-activity-log.md)"
# audit_ci_guard <ci.yml>: a push or pull request that changes the service runs the pipeline, and the audit job is the service's make
# check. A deploy waits for it by the gate, which wants the whole of ci green on the commit (ops/deploy-gate.sh).
audit_ci_guard() {
  [ "$(grep -cF -- '      - "services/audit-backbone/**"' "$1")" = 2 ] || die "the push and pull_request path lists do not both name services/audit-backbone/**"
  local job
  job=$(awk '/^  audit:$/ {f = 1; next} f && /^  [a-z0-9-]+:$/ {exit} f' "$1")
  if ! grep -qxF -- '        working-directory: services/audit-backbone' <<<"$job" || ! grep -qxF -- '        run: make check' <<<"$job"; then die "the audit job is not make check in services/audit-backbone"; fi
  grep -qF -- 'go-version-file: services/audit-backbone/go.mod' <<<"$job" || die "the audit job does not set up Go from the service's own go.mod"
}
# audit_deploy_guard <deploy.yml>: the deploy builds the binary of its commit before the role is taken, and hands its name to
# the release (without which the release's second half would end red after c-storage is released)
# shellcheck disable=SC2016 # the workflow's literal text
audit_deploy_guard() {
  first_before "$1" 'name: Build the activity log.s binary' 'uses: aws-actions/configure-aws-credentials' "the activity log's binary is not built before the role is taken"
  awk '/name: Build the activity log.s binary/ {f = 1} f' "$1" | grep -qF -- 'BUILD_COMMIT: ${{ github.sha }}' || die "the activity log's binary is not stamped with the commit"
  awk '/^      - name: Release$/ {f = 1; next} f && /^      - / {exit} f' "$1" | grep -qF -- 'RELEASE_AUDIT_BINARY: ${{ github.workspace }}/services/audit-backbone/dist/credo-audit-backbone' ||
    die "the release step does not name RELEASE_AUDIT_BINARY, so the release's second half would end red"
}
passes "a push that changes the service runs the pipeline, and its make check is a job" audit_ci_guard "$CI_YML"
passes "  the deploy builds its binary and names it to the release" audit_deploy_guard "$DEPLOY_YML"
refuses "  a path list that lacks the service is refused" "do not both name services/audit-backbone" \
  audit_ci_guard "$(awk '/services\/audit-backbone\/\*\*/ && !d {d = 1; next} 1' "$CI_YML" >"$WORK/ci-nopath.yml"; echo "$WORK/ci-nopath.yml")"
refuses "  an audit job that runs something other than make check is refused" "not make check in services/audit-backbone" \
  audit_ci_guard "$(mutated ci-auditrun.yml '/^  audit:$/,/^  e2e:$/s#run: make check#run: true#' "$CI_YML")"
refuses "  a release step that names no log binary is refused" "does not name RELEASE_AUDIT_BINARY" \
  audit_deploy_guard "$(mutated dp-norelbin.yml '/RELEASE_AUDIT_BINARY:/d' "$DEPLOY_YML")"
refuses "  a log binary build that is gone before the role is taken is refused" "not built before the role is taken" \
  audit_deploy_guard "$(mutated dp-lateb.yml "s#name: Build the activity log's binary#name: Build something else#" "$DEPLOY_YML")"

# the restore reads the address from the same file the unit does (the region is in it), onto a new file, the live path, or a blank disk
# (three paths of the records' restore and the log's one: box_restore, box_restore_blank, box_restore_log, whose own file is read below)
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
restore_address_guard() { # <lib.sh>
  [ "$(grep -cE '^("[$]bin"|/opt/c-storage/litestream) restore .* "[$]COPY_URL"$' "$1")" = 3 ] || die "a restore does not read the address the release wrote"
  [ "$(grep -cE '^(\. |envf=)/etc/c-storage/copy.env$' "$1")" = 2 ] || die "a restore does not read the unit's copy.env"
}
passes "  and the restore, onto a new file, the live path or a blank disk, restores from the address the release wrote (the unit's file)" restore_address_guard "$OPS_DIR/lib.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore from an address of its own is refused" "does not read the address" \
  restore_address_guard "$(mutated lib-addr.sh '/litestream restore/s#"$COPY_URL"$#"s3://elsewhere/Box/records"#' "$OPS_DIR/lib.sh")"

echo "== the check reads the copy (row 15) and the restore writes a new file and moves nothing live aside for good (row 16) (docs/plans/2026-11-11-continuous-copy.md)"
# row 15: copy_problems on written input. Now is 10:10:00 on the 12th.
cp_now=$(jq -n '"2026-11-12T10:10:00Z" | fromdateiso8601')
cp_status() { printf '{"freeBytes": %s, "lastWriteAt": %s}' "$1" "$2"; } # <free bytes> <quoted time or null>
cp_listing() { # <newest copy's time> <newest full copy's time>
  # the S3 client's own layout, written out here and not read from the constant: <path>/<four hex digits of the level>/<name>
  printf '[{"Key":"Box/records/0000/0000000000000001-0000000000000002.ltx","LastModified":"%s"},{"Key":"Box/records/0009/0000000000000001-0000000000000001.ltx","LastModified":"%s"}]' "$1" "$2"
}
# copy_eval <lib.sh> <status> <listing>: the faults that file's own copy_problems names (the constants stay this tree's)
copy_eval() {
  ( eval "$(sed -n '/^copy_problems() {/,/^}/p' "$1")"; copy_problems "$2" "$3" "$cp_now" )
}
cp_ok_status=$(cp_status 5000000000 '"2026-11-12T10:00:00.123456789Z"')
cp_ok_list=$(cp_listing 2026-11-12T10:00:00+00:00 2026-11-12T00:00:00+00:00)
check "row 15: the limits are five minutes, six days and 1 GiB, and the slack ten seconds" "300 518400 1024 10" "$COPY_LAG_S $COPY_FULL_MAX_S $FLOOR_RECORDS_MB $COPY_SLACK_S"
check "row 15: a copy as new as the last write, a full copy of today and a roomy disk are sound" "" "$(copy_eval "$OPS_DIR/lib.sh" "$cp_ok_status" "$cp_ok_list")"
check "  a copy exactly five minutes behind a write three minutes old is still sound" "" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$(cp_status 5000000000 '"2026-11-12T10:07:00Z"')" "$(cp_listing 2026-11-12T10:02:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  a write two minutes old, not yet copied, is judged by the lag line alone: sound" "" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$(cp_status 5000000000 '"2026-11-12T10:08:00Z"')" "$(cp_listing 2026-11-12T10:04:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  a write six minutes old that the copy, dead since 09:59, lacks is red for it, and only that (the review's case)" "the last write, 360 s ago, is not in the copy" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$(cp_status 5000000000 '"2026-11-12T10:04:00Z"')" "$(cp_listing 2026-11-12T09:59:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  the same, hours later, is red with the hours said in seconds" "the last write, 29100 s ago, is not in the copy" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$(cp_status 5000000000 '"2026-11-12T02:05:00Z"')" "$(cp_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  a write three seconds newer than the copy and hours old is sound (S3's whole seconds)" "" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$(cp_status 5000000000 '"2026-11-12T02:00:03Z"')" "$(cp_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  the slack is ten seconds: a write ten seconds newer than the copy is sound, eleven is red" "|the last write, 29389 s ago, is not in the copy" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$(cp_status 5000000000 '"2026-11-12T02:00:10Z"')" "$(cp_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")|$(copy_eval "$OPS_DIR/lib.sh" "$(cp_status 5000000000 '"2026-11-12T02:00:11Z"')" "$(cp_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  a lagging copy over five minutes is one line even where the write is old: the lag line, never two" "the newest copy lags the last write by 600 s, over 300 s" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$(cp_status 5000000000 '"2026-11-12T02:10:00Z"')" "$(cp_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")"
cp_lag=$(cp_listing 2026-11-12T09:50:00+00:00 2026-11-12T00:00:00+00:00)
cp_old=$(cp_listing 2026-11-12T10:00:00+00:00 2026-11-05T00:00:00+00:00)
cp_low=$(cp_status 1000000 '"2026-11-12T10:00:00Z"')
check "  a copy over five minutes behind the last write is red, and only that" "the newest copy lags the last write by 600 s, over 300 s" "$(copy_eval "$OPS_DIR/lib.sh" "$cp_ok_status" "$cp_lag")"
check "  a newest full copy over six days old is red, and only that" "the newest full copy is 7 days old, over 6 days" "$(copy_eval "$OPS_DIR/lib.sh" "$cp_ok_status" "$cp_old")"
check "  a records disk below its floor is red, and only that" "the records disk has 0 MiB free, below the floor of 1024 MiB" "$(copy_eval "$OPS_DIR/lib.sh" "$cp_low" "$cp_ok_list")"
check "  an empty bucket is red for no copy and no full copy; a file not yet written is not a lag" "the bucket holds no copy of the records|the bucket holds no full copy" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$(cp_status 5000000000 null)" null | paste -sd'|' -)"
check "  a copy with no full copy is red, and a write time in S3's own form (+00:00) is read" "the bucket holds no full copy" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$cp_ok_status" "$(cp_listing 2026-11-12T10:00:00+00:00 2026-11-12T00:00:00+00:00 | jq -c --arg p "$COPY_FULL_PREFIX" 'map(select(.Key | startswith($p) | not))')")"
check "  the full copies' prefix is the S3 client's <path>/0009/, declared once" "Box/records/0009/" "$COPY_FULL_PREFIX"
check "  a bucket laid out as the file replica's ltx/9/ holds no full copy for the check (the layout is S3's, not a folder's)" "the bucket holds no full copy" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$cp_ok_status" "$(cp_listing 2026-11-12T10:00:00+00:00 2026-11-12T00:00:00+00:00 | sed 's#Box/records/0009/#Box/records/ltx/9/#; s#Box/records/0000/#Box/records/ltx/0/#')")"
# the newest full copy is the largest key, not the latest LastModified: the older name is the one touched today
cp_keyorder='[{"Key":"Box/records/0009/0000000000000001-0000000000000001.ltx","LastModified":"2026-11-12T00:00:00+00:00"},{"Key":"Box/records/0009/0000000000000001-0000000000000009.ltx","LastModified":"2026-11-05T00:00:00+00:00"},{"Key":"Box/records/0000/0000000000000009-0000000000000009.ltx","LastModified":"2026-11-12T10:00:00+00:00"}]'
check "  the newest full copy is the one with the largest name, not the latest LastModified" "the newest full copy is 7 days old, over 6 days" \
  "$(copy_eval "$OPS_DIR/lib.sh" "$cp_ok_status" "$cp_keyorder")"
# a listing past one argument's cap (128 KiB on Linux) is read as well as a small one: it reaches jq on stdin, not in its arguments
cp_big=$(jq -nc '[range(0; 12000) | {Key: "Box/records/0000/\(. + 10 | tostring | ("0000000000000000" + .)[-16:])-\(. + 10 | tostring | ("0000000000000000" + .)[-16:]).ltx", LastModified: "2026-11-12T10:00:00+00:00"}] + [{"Key":"Box/records/0009/0000000000000001-0000000000000001.ltx","LastModified":"2026-11-12T00:00:00+00:00"}]')
check "  the listing is past 1 MiB, over Linux's one-argument cap and macOS's whole-list cap" "yes" "$([ "${#cp_big}" -gt 1048576 ] && echo yes || echo no)"
check "  a listing past 1 MiB is read, not refused for its length, and sound" "" "$(copy_eval "$OPS_DIR/lib.sh" "$cp_ok_status" "$cp_big" 2>&1)"
# row 16: the restore's box script and the script that calls it, read as text
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
restore_guard() { # <lib.sh> <restore.sh>
  local b=$WORK/restore-block.sh
  sed -n '/^box_restore() {/,/^REMOTE$/p' "$1" >"$b"
  [ -s "$b" ] || die "lib.sh has no box_restore"
  need "$b" '^new=\$mount/restored-\$stamp[.]db$' "the restore does not name a new file by default"
  need "$b" '^args=\(-o "\$new"\)$' "the restore does not write to the new file"
  [ "$(grep -c -- '-o "\$db"' "$b")" = 0 ] || die "the restore writes to the live path"
  first_before "$b" '^if \[ "\$live" = 1 \]; then$' 'systemctl stop c-storage' "c-storage is stopped outside the live branch"
  first_before "$b" 'systemctl stop c-storage' 'mv "\$f" "\$f[.]aside-\$stamp"' "the live file is moved aside before c-storage is stopped"
  first_before "$b" 'mv "\$f" "\$f[.]aside-\$stamp"' 'mv "\$new" "\$db"' "the restored file takes the live path before the live file is set aside"
  [ "$(grep -cE '(^|[ ;])(rm|shred|unlink) ' "$b")" = 0 ] || die "the restore deletes a file"
  need "$b" '^if \[ "\$free" -lt \$\(\(used \* 2\)\) \]; then$' "the restore does not look at the records disk's free space before it writes"
  first_before "$b" '^if \[ "\$free" -lt ' '^/opt/c-storage/litestream restore' "the restore looks at the free space after it has written"
  need "$2" '^ONTO_LIVE=0$' "the restore does not default to a new file"
  need "$2" 'box_restore "\$AT" "\$ONTO_LIVE"' "the restore script does not pass the flag on"
  need "$2" '"\$REAL" = 1 \] && \[ "\$ONTO_LIVE" = 1 \]' "the restore does not refuse the live path on an environment that may hold real data"
}
passes "the restore writes a new file by default, writes the live path only when named, and moves the live file aside, never deleting it (row 16)" \
  restore_guard "$OPS_DIR/lib.sh" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore that writes to the live path is refused" "does not write to the new file" \
  restore_guard "$(mutated lib-live.sh 's#^args=(-o "\$new")$#args=(-o "$db")#' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore that deletes the live file instead of moving it aside is refused" "deletes a file" \
  restore_guard "$(mutated lib-rm.sh 's#mv "\$f" "\$f.aside-\$stamp"#rm -f "$f"; mv "$f" "$f.aside-$stamp"#' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore that fills the live disk (no look at the free space first) is refused" "free space before it writes" \
  restore_guard "$(mutated lib-nofree.sh 's#^if \[ "$free" -lt .*#if false; then#' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore script that puts the live path first is refused" "does not default to a new file" \
  restore_guard "$OPS_DIR/lib.sh" "$(mutated restore-live.sh 's#^ONTO_LIVE=0$#ONTO_LIVE=1#' "$OPS_DIR/restore.sh")"
# the box's script, read as text: it formats only a disk with no filesystem, mounts, then restores onto the records path, refusing a running c-storage or a disk that holds a file
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
blank_restore_guard() { # <lib.sh>
  local b=$WORK/blank-block.sh
  sed -n '/^box_restore_blank() {/,/^REMOTE$/p' "$1" >"$b"
  [ -s "$b" ] || die "lib.sh has no box_restore_blank"
  need "$b" 'systemctl is-active --quiet c-storage' "the blank-disk restore does not refuse a running c-storage"
  need "$b" '^\[ ! -e "\$mount/c-storage.db" \] ' "the blank-disk restore does not refuse a disk that holds a c-storage.db"
  need "$b" '\[ ! -e "\$mount/c-storage.db-wal" \] && \[ ! -e "\$mount/c-storage.db-shm" \] \|\| \{ echo "the records disk already holds' "the blank-disk restore does not refuse a disk that holds a -wal or -shm journal no restore wrote"
  first_before "$b" 'mkfs[.]xfs' '^"\$bin" restore' "the disk is not formatted before the restore"
  first_before "$b" '^ *mount "\$mount"$' '^"\$bin" restore' "the restore runs before the disk is mounted"
  first_before "$b" 'systemctl is-active --quiet c-storage' 'mkfs[.]xfs' "a running c-storage is looked for after the disk is formatted"
  need "$b" '^args=\(-o "\$mount/c-storage.db"\)$' "the blank-disk restore does not write onto the records path"
  need "$b" '\[ -z "\$type" \] \|\| \[ "\$type" = xfs \]' "the blank-disk restore formats or mounts a filesystem that is not XFS"
  need "$b" '^if \[ ! -e "\$envf" \]; then envf=/opt/c-storage/copy.env.new; fi$' "the blank-disk restore does not fall back to the release's copy.env.new on a box no release has finished on"
  need "$b" '^if \[ ! -x "\$bin" \]; then bin=/opt/c-storage/litestream.new; chmod 0755 "\$bin"; fi$' "the blank-disk restore does not fall back to the release's litestream.new on a box no release has finished on"
  need "$b" '^for f in "\$mount/c-storage.db" "\$mount/c-storage.db-wal" "\$mount/c-storage.db-shm"; do$' "the blank-disk restore does not go over the database file and its -wal and -shm files"
  need "$b" '^  if \[ -e "\$f" \]; then chown -h --reference="\$mount" "\$f"; fi$' "the blank-disk restore leaves the restored file as root made it, not owned as the records folder is, or follows a link"
  [ "$(grep -cE '(^|[ ;])(rm|shred|unlink) ' "$b")" = 0 ] || die "the blank-disk restore deletes a file"
}
passes "the blank-disk restore looks for a running c-storage first, formats only a disk with no filesystem, mounts, and restores onto the records path, refusing a disk that holds a c-storage.db" \
  blank_restore_guard "$OPS_DIR/lib.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a blank-disk restore that leaves the file root's, whatever owns the folder, is refused" "owned as the records folder is" \
  blank_restore_guard "$(mutated lib-blank-own.sh '/chown -h --reference="$mount"/d' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore that needs the installed copy.env on a replacement box (only the .new files are there) is refused" "copy.env.new" \
  blank_restore_guard "$(mutated lib-blank-new.sh '/^if \[ ! -e "$envf" \]; then envf=/d' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  and one that needs the installed binary is refused" "litestream.new" \
  blank_restore_guard "$(mutated lib-blank-bin.sh '/^if \[ ! -x "$bin" \]; then bin=/d' "$OPS_DIR/lib.sh")"
# The fstab line, run on a copy of fstab: a disk whose UUID is not the one fstab holds for the mount (a new disk on
# the same box) gets its own line in place of the old, other lines kept, and a repeat changes nothing
fstab_probe() { # <script holding the line> → dies unless the line leaves exactly the new disk's line for the mount
  local line f=$WORK/fstab-probe
  line=$(grep -m1 'etc/fstab' "$1" | sed "s#/etc/fstab#$f#g")
  printf 'UUID=oldold /var/lib/private/c-storage xfs defaults,nofail 0 2\nUUID=keep / xfs defaults 0 0\n' >"$f"
  uuid=newnew mount=/var/lib/private/c-storage mnt=/var/lib/private/c-storage bash -c "$line" || die "the fstab line failed"
  uuid=newnew mount=/var/lib/private/c-storage mnt=/var/lib/private/c-storage bash -c "$line" || die "the fstab line failed on a repeat"
  if [ "$(grep -c 'c-storage' "$f")" != 1 ] || ! grep -q '^UUID=newnew /var/lib/private/c-storage ' "$f" || ! grep -q '^UUID=keep ' "$f"; then
    die "a new disk is mounted by the old disk's fstab line: $(tr '\n' '|' <"$f")"
  fi
}
fstab_both() { fstab_probe "$OPS_DIR/lib.sh" && fstab_probe "$OPS_DIR/release.sh"; }
passes "a new disk on the same box replaces the old disk's fstab line, keeps the others, and a repeat adds none (records step and blank restore)" \
  fstab_both
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a fstab line that keeps the old disk's UUID is refused" "old disk's fstab line" \
  fstab_probe "$(mutated lib-fstab.sh 's#^  grep -q "^UUID=$uuid $mount " /etc/fstab .*#  grep -q " $mount " /etc/fstab || echo "UUID=$uuid $mount xfs defaults,nofail 0 2" >>/etc/fstab#' "$OPS_DIR/lib.sh")"
# the free-space sum with c-storage stopped (no -wal beside the file), under the box script's own options
used_probe() { # <lib.sh> → dies unless the sum is the file's size when there is no -wal
  local d=$WORK/used-probe snippet
  mkdir -p "$d"
  head -c 4096 /dev/zero >"$d/c-storage.db"
  rm -f "$d/c-storage.db-wal"
  snippet=$(sed -n '/^box_restore() {/,/^REMOTE$/p' "$1" | awk '/^used=/ {f = 1} /^free=/ {f = 0} f')
  [ -n "$snippet" ] || die "lib.sh has no free-space sum"
  [ "$(bash -c "set -euo pipefail; db=$d/c-storage.db; $snippet; echo \$used")" = 4 ] || die "the free-space sum stops the restore when c-storage is stopped (no -wal beside the file)"
}
passes "the default restore's free-space sum does not stop the script when c-storage is stopped and there is no -wal" used_probe "$OPS_DIR/lib.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  the one-line sum over both names (the first build) is refused" "no -wal beside" \
  used_probe "$(awk '/^used=0$/ {print "used=$(du -sk \"$db\" \"$db-wal\" 2>/dev/null | awk '"'"'{s+=$1} END{print s+0}'"'"')"; skip = 3; next} skip > 0 {skip--; next} {print}' "$OPS_DIR/lib.sh" >"$WORK/lib-du.sh"; echo "$WORK/lib-du.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore that does not look for a running c-storage is refused" "running c-storage" \
  blank_restore_guard "$(mutated lib-blank-run.sh 's#systemctl is-active --quiet c-storage#false#' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore that formats any disk is refused" "not XFS" \
  blank_restore_guard "$(mutated lib-blank-fs.sh 's#\[ -z "$type" \] || \[ "$type" = xfs \] || ##' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore that goes ahead over a c-storage.db on the disk is refused" "holds a c-storage.db" \
  blank_restore_guard "$(mutated lib-blank-file.sh '/^\[ ! -e "$mount\/c-storage.db" \] && /d' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore that leaves out the -wal and -shm journals of its refusal is refused" "-wal or -shm journal" \
  blank_restore_guard "$(mutated lib-blank-wal.sh 's# \&\& \[ ! -e "$mount/c-storage.db-wal" \] \&\& \[ ! -e "$mount/c-storage.db-shm" \]##' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  an ownership loop that follows a link (chown without -h) is refused" "follows a link" \
  blank_restore_guard "$(mutated lib-blank-link.sh 's#chown -h --reference="$mount"#chown --reference="$mount"#' "$OPS_DIR/lib.sh")"

echo "== the activity log's copy: its settings, its unit, the release's refusal on an empty folder, the check's limits and its restore (campaign hardening, piece log-copy)"
# the settings file: one database, the log's file, the records' rules, the box's own path beside the records'
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
log_copy_config_guard() { # <litestream-log.yml> <release.sh> <audit-backbone.service> <lib.sh>
  need "$1" '^  enabled: false$' "the log's copy's own deleting is not off"
  need "$1" '^  - path: /var/lib/audit-backbone/audit-backbone[.]db$' "the log's settings do not name the log's file"
  need "$1" '^      url: \$\{COPY_URL\}$' "the log's copy's address is not the box's path"
  need "$1" '^      sync-interval: 1s$' "the log's copy does not sync every second"
  need "$1" '^  interval: 24h$' "the log's copy does not take a full copy a day"
  [ "$(grep -c '^  - path: ' "$1")" = 1 ] || die "the log's settings name more than one database"
  [ "$(sed -n 's#^  - path: ##p' "$1")" = "$(sed -n 's#^Environment=DB_PATH=##p' "$3")" ] || die "the log's settings and its unit name different files"
  [ "$(grep -c 'COPY_URL=s3://%s/%s[?]region=%s' "$2")" = 2 ] || die "the log's address is written with no region (Litestream then asks us-east-1 where the bucket is, which the box cannot reach)"
  need "$2" '"[$]COPY_BUCKET" "[$]LOG_COPY_PATH" "[$]CREDO_REGION"' "the release builds the log's address from something other than the bucket, LOG_COPY_PATH and the region"
  [ "$(grep -v '^ *#' "$2" | grep -cF 'Box/activity' || true)" = 0 ] || die "the release writes the log's path in the bucket as a literal, not from LOG_COPY_PATH"
  need "$4" '^LOG_COPY_PATH=Box/activity$' "the log's path in the bucket is not the box's own beside the records'"
  need "$4" '^    LOG_COPY_PATH=[$]want/activity$' "a box added does not copy its log to its own path"
}
passes "the log's copy settings name the log's file alone, a sync a second, a full copy a day and its own deleting off; the release builds the address from the box's path and the region" \
  log_copy_config_guard "$OPS_DIR/litestream-log.yml" "$OPS_DIR/release.sh" "$OPS_DIR/audit-backbone.service" "$OPS_DIR/lib.sh"
refuses "  settings that delete in the bucket are refused" "own deleting is not off" \
  log_copy_config_guard "$(mutated lls-del.yml 's#^  enabled: false#  enabled: true#' "$OPS_DIR/litestream-log.yml")" "$OPS_DIR/release.sh" "$OPS_DIR/audit-backbone.service" "$OPS_DIR/lib.sh"
refuses "  settings that copy the records' file are refused" "do not name the log's file" \
  log_copy_config_guard "$(mutated lls-file.yml 's#/var/lib/audit-backbone/audit-backbone.db#/var/lib/c-storage/c-storage.db#' "$OPS_DIR/litestream-log.yml")" "$OPS_DIR/release.sh" "$OPS_DIR/audit-backbone.service" "$OPS_DIR/lib.sh"
refuses "  settings that name two databases are refused" "more than one database" \
  log_copy_config_guard "$(mutated lls-two.yml 's#^  - path: .*#&\n  - path: /var/lib/c-storage/c-storage.db#' "$OPS_DIR/litestream-log.yml")" "$OPS_DIR/release.sh" "$OPS_DIR/audit-backbone.service" "$OPS_DIR/lib.sh"
refuses "  settings and a unit that name different files are refused" "different files" \
  log_copy_config_guard "$OPS_DIR/litestream-log.yml" "$OPS_DIR/release.sh" "$(mutated aud-dbpath.service 's#^Environment=DB_PATH=.*#Environment=DB_PATH=/var/lib/audit-backbone/other.db#' "$OPS_DIR/audit-backbone.service")" "$OPS_DIR/lib.sh"
refuses "  a sync every minute is refused" "does not sync every second" \
  log_copy_config_guard "$(mutated lls-sync.yml 's#sync-interval: 1s#sync-interval: 1m#' "$OPS_DIR/litestream-log.yml")" "$OPS_DIR/release.sh" "$OPS_DIR/audit-backbone.service" "$OPS_DIR/lib.sh"
refuses "  a log address with no region is refused" "no region" \
  log_copy_config_guard "$OPS_DIR/litestream-log.yml" "$(mutated release-lognoregion.sh '/LOG_COPY_PATH/s#COPY_URL=s3://%s/%s?region=%s#COPY_URL=s3://%s/%s#' "$OPS_DIR/release.sh")" "$OPS_DIR/audit-backbone.service" "$OPS_DIR/lib.sh"
refuses "  and one whose path is written out in the release is refused" "as a literal" \
  log_copy_config_guard "$OPS_DIR/litestream-log.yml" "$(mutated release-logliteral.sh 's#^audit_litestream_yml=#BOX_PATH=Box/activity; audit_litestream_yml=#' "$OPS_DIR/release.sh")" "$OPS_DIR/audit-backbone.service" "$OPS_DIR/lib.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a box added that copies its log to another path than its own is refused" "box added does not copy its log" \
  log_copy_config_guard "$OPS_DIR/litestream-log.yml" "$OPS_DIR/release.sh" "$OPS_DIR/audit-backbone.service" "$(mutated lib-logpath.sh '/^    LOG_COPY_PATH=\$want\/activity$/d' "$OPS_DIR/lib.sh")"
passes "  and the two copies of a box sit side by side: the log's path is the records' with its own last word" \
  test "${LOG_COPY_PATH%/activity}" = "${COPY_PATH%/records}"
check "  the log's full copies' prefix is the S3 client's <path>/0009/, declared once" "Box/activity/0009/" "$LOG_COPY_FULL_PREFIX"
# the unit: Litestream first, the log as its child, the copy's address read
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
log_unit_guard() { # <audit-backbone.service>
  [ "$(grep -c '^ExecStart=' "$1")" = 1 ] || die "the log's unit does not start one program"
  need "$1" '^ExecStart=/opt/audit-backbone/litestream replicate .*-config /opt/audit-backbone/litestream[.]yml .*-exec /opt/audit-backbone/credo-audit-backbone$' "the log's unit does not start Litestream with the log as its child"
  need "$1" '^EnvironmentFile=/etc/audit-backbone/copy[.]env$' "the log's unit does not read the copy's address"
}
passes "the log's unit starts its own Litestream with the log as its child and reads the copy's address, and still runs as a user of its own (row 3)" \
  log_unit_guard "$OPS_DIR/audit-backbone.service"
refuses "  a unit that starts the log alone is refused" "log as its child" \
  log_unit_guard "$(mutated aud-plain.service 's#^ExecStart=.*#ExecStart=/opt/audit-backbone/credo-audit-backbone#' "$OPS_DIR/audit-backbone.service")"
refuses "  a unit that does not read the copy's address is refused" "copy's address" \
  log_unit_guard "$(mutated aud-nocopy.service '/^EnvironmentFile=\/etc\/audit-backbone\/copy.env$/d' "$OPS_DIR/audit-backbone.service")"
# the full copy's interval, for the log's settings too (case 22's reading holds for both)
passes "the log's full copy's interval is at most a day, on the Litestream the start-up catch-up was read in (case 22)" snapshot_guard "$OPS_DIR/litestream-log.yml" "$OPS_DIR/litestream.pin"
refuses "  an interval of 48 hours in the log's settings is refused (case 22)" "at most 24" snapshot_guard "$(mutated lls-48.yml 's/interval: 24h/interval: 48h/' "$OPS_DIR/litestream-log.yml")" "$OPS_DIR/litestream.pin"
# the release: what the log's half sends, and the refusal on an empty folder with a copy in the bucket (exit 4), before anything is installed
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
log_release_guard() { # <release.sh>
  local b=$WORK/log-folder-block.sh inst=$WORK/log-install-block.sh
  sed -n "/<<'REMOTE' || LOG_RC=/,/^REMOTE\$/p" "$1" >"$b"
  [ -s "$b" ] || die "the release does not read the log's folder against the bucket"
  need "$b" 'list-objects-v2 --bucket "\$bucket" --prefix "\$cpath/"' "the release does not list the log's path in the bucket"
  first_before "$b" '\[ -e "\$dir/audit-backbone[.]db" \]' 'list-objects-v2' "the bucket is read before the log's folder is asked for its file"
  need "$b" '^  exit 4$' "a copy in the bucket does not end the log's step with exit 4"
  need "$1" '^box sudo bash -s -- "[$]COPY_BUCKET" "[$]LOG_COPY_PATH" "[$]CREDO_REGION" "[$]LOG_DB_DIR" <<' "the release does not hand the box the log's bucket, path, region and folder"
  need "$1" '4\) audit_die "the log.s folder holds no audit-backbone.db and the bucket holds a copy' "the release does not name the refusal"
  need "$1" 'ops/restore.sh \$ENVNAME --log --onto-blank' "the release does not name the one scripted restore of the log"
  first_before "$1" "<<'REMOTE' \\|\\| LOG_RC=" 'mv -f /opt/audit-backbone/' "the log's files are installed before its folder is read against the bucket"
  first_before "$1" "<<'REMOTE' \\|\\| LOG_RC=" 'systemctl restart audit-backbone' "the log is started before its folder is read against the bucket"
  need "$1" '^  [*]\) audit_die "the log.s folder could not be read against the bucket' "a listing that fails is not a refusal of its own"
  # what is sent: the settings file, the Litestream of the pin read back against its checksum, the address
  need "$1" 'litestream.yml.new >/dev/null. <"[$]audit_litestream_yml"' "the release does not send the log's settings file"
  need "$1" '^\[ "[$]got_log_ls_sum" = "[$]litestream_sum" \] \|\| audit_die' "the log's Litestream is not read back against the pin's checksum"
  need "$1" 'copy.env.new >/dev/null. \|\| audit_die' "the log's copy address is not sent"
  sed -n "/^box 'sudo chmod 0755 \/opt\/audit-backbone/,/audit_die \"the log could not be installed/p" "$1" >"$inst"
  need "$inst" 'chmod 0755 /opt/audit-backbone/litestream.new /opt/audit-backbone/credo-audit-backbone.new' "the log's Litestream is not made executable with the log"
  first_before "$inst" 'mv -f /opt/audit-backbone/copy.env.new /etc/audit-backbone/copy.env' 'audit-backbone.service.new /etc' "the unit is renamed before the copy's address"
  first_before "$inst" 'mv -f /opt/audit-backbone/litestream.yml.new /opt/audit-backbone/litestream.yml' 'audit-backbone.service.new /etc' "the unit is renamed before the log's settings"
  first_before "$inst" 'mv -f /opt/audit-backbone/litestream.new /opt/audit-backbone/litestream ' 'audit-backbone.service.new /etc' "the unit is renamed before the log's Litestream"
}
passes "the log's half sends its settings, Litestream and address, refuses to start the log on a folder with no file while the bucket holds its copy (exit 4), and installs the unit last" \
  log_release_guard "$OPS_DIR/release.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release whose refusal never stops it is refused" "does not end the log's step with exit 4" \
  log_release_guard "$(mutated release-lognostop.sh '/^bucket=\$1 cpath=/,/^REMOTE$/s#^  exit 4$#  exit 0#' "$OPS_DIR/release.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release that never lists the log's path is refused" "does not list the log's path" \
  log_release_guard "$(mutated release-lognolist.sh '/^bucket=\$1 cpath=/,/^REMOTE$/s#--prefix "\$cpath/"#--prefix "$cpath"#' "$OPS_DIR/release.sh")"
refuses "  a release that starts the log before it reads the folder is refused" "installed before its folder is read" \
  log_release_guard "$(mutated release-logearly.sh 's#^LOG_RC=0$#sudo mv -f /opt/audit-backbone/x.new /opt/audit-backbone/x\nLOG_RC=0#' "$OPS_DIR/release.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release that does not name the log's restore is refused" "one scripted restore of the log" \
  log_release_guard "$(mutated release-lognorestore.sh 's#ops/restore.sh $ENVNAME --log --onto-blank#ops/restore.sh $ENVNAME --onto-blank#' "$OPS_DIR/release.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release that does not read Litestream back against the pin is refused" "against the pin's checksum" \
  log_release_guard "$(mutated release-lognosum.sh '/^\[ "\$got_log_ls_sum" = /d' "$OPS_DIR/release.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a release that sends no settings file is refused" "does not send the log's settings file" \
  log_release_guard "$(mutated release-lognoyml.sh 's#litestream.yml.new >/dev/null. <"$audit_litestream_yml"#litestream.yml.new >/dev/null" </dev/null#' "$OPS_DIR/release.sh")"
refuses "  an install that renames the unit before the copy's address is refused" "unit is renamed before the copy's address" \
  log_release_guard "$(mutated release-logorder.sh 's#^  sudo mv -f /opt/audit-backbone/copy.env.new /etc/audit-backbone/copy.env \&\&$#  sudo mv -f /opt/audit-backbone/audit-backbone.service.new /etc/systemd/system/audit-backbone.service \&\& sudo mv -f /opt/audit-backbone/copy.env.new /etc/audit-backbone/copy.env \&\&#' "$OPS_DIR/release.sh")"
# the check's limits: the records' own two, from their one home, applied to the log's file (written input, as row 15)
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
log_limits_guard() { # <lib.sh>
  local b=$WORK/audit-copy-fn.sh
  sed -n '/^audit_copy_problems() {/,/^}/p' "$1" >"$b"
  [ -s "$b" ] || die "lib.sh has no audit_copy_problems"
  ! grep -qE '(^|[^0-9])(300|518400)([^0-9]|$)' "$b" || die "the log's reading writes a limit out again"
  need "$b" '--argjson lag "\$COPY_LAG_S"' "the log's copy is not held to the records' lag limit"
  need "$b" '--argjson slack "\$COPY_SLACK_S"' "the log's copy is not held to the records' slack limit"
  need "$b" '--argjson fullmax "\$COPY_FULL_MAX_S"' "the log's copy is not held to the records' full-copy limit"
  need "$b" '--arg full "\$LOG_COPY_FULL_PREFIX"' "the log's full copies are read under another prefix than the log's"
}
passes "the log's copy is held to the records' two limits, from their one home, and reads its own path's full copies" log_limits_guard "$OPS_DIR/lib.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a lag written out again in the log's reading is refused" "writes a limit out again" \
  log_limits_guard "$(mutated lib-loglag.sh '/^audit_copy_problems() {/,/^}/s#--argjson lag "\$COPY_LAG_S"#--argjson lag 300#' "$OPS_DIR/lib.sh")"
refuses "  a log's reading of the records' full copies is refused" "another prefix" \
  log_limits_guard "$(mutated lib-logfull.sh '/^audit_copy_problems() {/,/^}/s#LOG_COPY_FULL_PREFIX#COPY_FULL_PREFIX#' "$OPS_DIR/lib.sh")"
# audit_copy_eval <lib.sh> <the newest entry's time, none or empty> <listing>: the faults that file's own audit_copy_problems names
audit_copy_eval() {
  ( eval "$(sed -n '/^audit_copy_problems() {/,/^}/p' "$1")"; audit_copy_problems "$2" "$3" "$cp_now" )
}
al_listing() { cp_listing "$1" "$2" | sed 's#Box/records/#Box/activity/#g'; } # <newest copy's time> <newest full copy's time>
al_ok_list=$(al_listing 2026-11-12T10:00:00+00:00 2026-11-12T00:00:00+00:00)
# the log's newest entry as the box prints it: the first ten characters of a ULID, its time in milliseconds in Crockford base 32, written
# out here by shell arithmetic and not by the code under test
al_ulid() { # <epoch seconds> [<milliseconds, 123>]
  local ms=$(($1 * 1000 + ${2:-123})) out='' i a=0123456789ABCDEFGHJKMNPQRSTVWXYZ
  for i in 1 2 3 4 5 6 7 8 9 10; do out=${a:$((ms % 32)):1}$out; ms=$((ms / 32)); done
  printf '%s' "$out"
}
al_at() { al_ulid "$(jq -nr --arg t "$1" '$t | fromdateiso8601')" "${2:-123}"; } # <ISO time in Z> [<milliseconds>]
al_ago="the activity log's last entry"
check "the log's copy: a copy as new as the newest entry (its time read from the first ten characters of its id) and a full copy of today are sound" "" "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:00:00Z)" "$al_ok_list")"
check "  a copy exactly five minutes behind an entry three minutes old is still sound" "" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:07:00Z 0)" "$(al_listing 2026-11-12T10:02:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  a copy over five minutes behind the newest entry is red, and only that" "the newest copy of the activity log lags its newest entry by 600 s, over 300 s" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:00:00Z 0)" "$(al_listing 2026-11-12T09:50:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  a newest entry older than the newest copy is no lag: a log restarted with no entry since (12-11's deploy) is sound" "" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-11T09:00:00Z)" "$al_ok_list")"
check "  a log that holds no entry (none) is no lag and no fault" "" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" none "$al_ok_list")"
check "  an entry six minutes old that the copy, dead since 09:59, lacks is red for it, and only that (the review's case)" "$al_ago, 420 s ago, is not in the copy" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:03:00Z)" "$(al_listing 2026-11-12T09:59:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  the same entry hours later is red with the hours said in seconds" "$al_ago, 29100 s ago, is not in the copy" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T02:05:00Z)" "$(al_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  an entry two minutes old, not yet copied, on an idle log is judged by the lag line alone: sound" "" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:08:00Z)" "$(al_listing 2026-11-12T10:04:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  an entry three seconds newer than the copy and hours old is sound (S3's whole seconds)" "" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T02:00:03Z)" "$(al_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  the slack is ten seconds: an entry ten seconds newer than the copy is sound, eleven is red" "|$al_ago, 29389 s ago, is not in the copy" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T02:00:10Z 0)" "$(al_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")|$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T02:00:11Z)" "$(al_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  a lagging copy over five minutes is one line even where the entry is old: the lag line, never two" "the newest copy of the activity log lags its newest entry by 600 s, over 300 s" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T02:10:00Z 0)" "$(al_listing 2026-11-12T02:00:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  a newest full copy over six days old is red, and only that" "the newest full copy of the activity log is 7 days old, over 6 days" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:00:00Z)" "$(al_listing 2026-11-12T10:00:00+00:00 2026-11-05T00:00:00+00:00)")"
check "  an empty bucket is red for no copy and no full copy; an entry that was read is not itself a fault" "the bucket holds no copy of the activity log|the bucket holds no full copy of the activity log" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:00:00Z)" null | paste -sd'|' -)"
check "  a newest entry the box did not give is red, naming it" "the activity log's newest entry could not be read on the box" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "" "$al_ok_list")"
check "  a newest entry that is no id's time part (a time as text, a word, lower case, a letter Crockford leaves out, nine or eleven characters, a first character past 7) is red the same way, never a silent green" "7" \
  "$(for bad in 2026-11-12T10:00:00.000Z garbage 01hzxxxxxx 01HZXXXXXU 01HZXXXXX 01HZXXXXXXX 8ZZZZZZZZZ; do audit_copy_eval "$OPS_DIR/lib.sh" "$bad" "$al_ok_list"; done | grep -c "newest entry could not be read on the box")"
check "  a copy with no full copy is red, and a time in S3's own form (+00:00) is read" "the bucket holds no full copy of the activity log" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:00:00Z)" "$(al_listing 2026-11-12T10:00:00+00:00 2026-11-12T00:00:00+00:00 | jq -c --arg p "$LOG_COPY_FULL_PREFIX" 'map(select(.Key | startswith($p) | not))')")"
check "  the records' copy under Box/records/ is not the log's: it holds no full copy of the log" "the bucket holds no full copy of the activity log" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:00:00Z)" "$(cp_listing 2026-11-12T10:00:00+00:00 2026-11-12T00:00:00+00:00)")"
check "  a bucket laid out as the file replica's ltx/9/ holds no full copy for the check" "the bucket holds no full copy of the activity log" \
  "$(audit_copy_eval "$OPS_DIR/lib.sh" "$(al_at 2026-11-12T10:00:00Z)" "$(al_listing 2026-11-12T10:00:00+00:00 2026-11-12T00:00:00+00:00 | sed 's#Box/activity/0009/#Box/activity/ltx/9/#; s#Box/activity/0000/#Box/activity/ltx/0/#')")"
# the check script: the home box alone, the newest entry read from the live file read-only (never immutable=1, which skips the journal), the log's own path listed
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
log_check_guard() { # <check.sh>
  need "$1" '^step "the activity log.s copy' "the check has no step for the log's copy"
  need "$1" 'if \[ "[$]BOX_WANTED" != home \]; then$' "the check does not keep the log's copy to the home box"
  need "$1" 'select substr[(]id, 1, 10[)] from activities order by id desc limit 1' "the check does not read the log's newest entry from the activities table"
  need "$1" '[?]mode=ro' "the check does not open the log's live file read-only"
  ! grep -q 'immutable=1' "$1" || die "the check reads the live log with immutable=1, which skips its journal"
  need "$1" '--prefix "[$]LOG_COPY_PATH/"' "the check does not list the log's own path in the bucket"
  need "$1" 'audit_copy_problems "[$]log_newest"' "the check does not read the log's copy against its newest entry"
}
passes "the check reads the log's copy on the home box alone: the newest entry from the live file, read-only, the bucket's listing under the log's own path" log_check_guard "$OPS_DIR/check.sh"
refuses "  a check with no step for the log's copy is refused" "no step for the log's copy" \
  log_check_guard "$(mutated check-nologstep.sh 's#^step "the activity log.s copy#step "something else#' "$OPS_DIR/check.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a check that reads the log's copy on every box is refused" "home box" \
  log_check_guard "$(mutated check-logall.sh 's#^if \[ "$BOX_WANTED" != home \]; then$#if false; then#' "$OPS_DIR/check.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a check that lists the records' path for the log is refused" "log's own path" \
  log_check_guard "$(mutated check-logpath.sh 's#--prefix "$LOG_COPY_PATH/"#--prefix "$COPY_PATH/"#' "$OPS_DIR/check.sh")"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a check that reads the live file with immutable=1, skipping its journal, is refused" "immutable=1, which skips its journal" \
  log_check_guard "$(mutated check-immutable.sh 's#[?]mode=ro#?mode=ro\&immutable=1#' "$OPS_DIR/check.sh")"
refuses "  a check that does not open the live file read-only is refused" "read-only" \
  log_check_guard "$(mutated check-notro.sh 's#[?]mode=ro#?mode=rw#' "$OPS_DIR/check.sh")"
refuses "  a check that reads no entry from the activities table is refused" "newest entry from the activities table" \
  log_check_guard "$(mutated check-noentry.sh 's#select substr(id, 1, 10) from activities order by id desc limit 1#select 1#' "$OPS_DIR/check.sh")"
# the restore of the log: by the log's own Litestream and address, to a new file by default, onto an empty folder before the first start
# shellcheck disable=SC2016 # the file's source text is searched, not expanded
log_restore_guard() { # <lib.sh> <restore.sh>
  local b=$WORK/log-restore-block.sh
  sed -n '/^box_restore_log() {/,/^REMOTE$/p' "$1" >"$b"
  [ -s "$b" ] || die "lib.sh has no box_restore_log"
  need "$b" '^envf=/etc/audit-backbone/copy[.]env$' "the log's restore does not read the unit's copy.env"
  need "$b" '^bin=/opt/audit-backbone/litestream$' "the log's restore does not use the log's own Litestream"
  need "$b" '^if \[ ! -e "\$envf" \]; then envf=/opt/audit-backbone/copy[.]env[.]new; fi$' "the log's restore does not fall back to the release's copy.env.new on a box no release has finished on"
  need "$b" '^if \[ ! -x "\$bin" \]; then bin=/opt/audit-backbone/litestream[.]new; fi$' "the log's restore does not fall back to the release's litestream.new on a box no release has finished on"
  need "$b" '^"\$bin" restore "\$\{args\[@\]\}" "\$COPY_URL"$' "the log's restore does not restore from the address the release wrote"
  need "$b" '^  target=\$dir/restored-\$stamp[.]db$' "the log's restore does not name a new file beside the live one by default"
  need "$b" '^  target=\$db$' "the log's restore has no way onto an empty folder"
  need "$b" '^args=\(-o "\$target"\)$' "the log's restore does not write to its target"
  [ "$(grep -c -- '-o "\$db"' "$b")" = 0 ] || die "the log's restore writes to the live path"
  need "$b" 'systemctl is-active --quiet audit-backbone' "the log's restore onto an empty folder does not refuse a running log"
  need "$b" '^  \[ ! -e "\$db" \] ' "the log's restore onto an empty folder does not refuse a folder that holds the file"
  need "$b" '\[ ! -e "\$db-wal" \] && \[ ! -e "\$db-shm" \] \|\| \{ echo "the log.s folder already holds audit-backbone.db' "the log's restore onto an empty folder does not refuse a folder that holds a -wal or -shm journal no restore wrote"
  first_before "$b" 'systemctl is-active --quiet audit-backbone' '^"\$bin" restore' "the log is looked for after the restore has written"
  need "$b" '^  if \[ "\$free" -lt \$\(\(used \* 2\)\) \]; then$' "the log's restore does not look at the free space before it writes"
  first_before "$b" '^  if \[ "\$free" -lt ' '^"\$bin" restore' "the log's restore looks at the free space after it has written"
  need "$b" '^ *echo "entries=' "the log's restore does not print its count of entries"
  need "$b" '^ *echo "newest=' "the log's restore does not print its newest entry's time"
  [ "$(grep -cE '(^|[ ;])(rm|shred|unlink) ' "$b")" = 0 ] || die "the log's restore deletes a file"
  need "$2" 'box_restore_log "\$AT" "\$stamp"' "the restore script does not call the log's restore"
  need "$2" '^\[ "\$LOG_FILE\$ONTO_LIVE" != 11 \] \|\| usage$' "the restore script does not refuse --log with --onto-live"
}
passes "the log's restore uses the log's own Litestream and the address the release wrote, writes a new file by default and the live path never, looks at the free space first and deletes nothing" \
  log_restore_guard "$OPS_DIR/lib.sh" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a log restore that writes to the live path is refused" "does not write to its target" \
  log_restore_guard "$(mutated lib-logrlive.sh '/^box_restore_log() {/,/^REMOTE$/s#^args=(-o "\$target")$#args=(-o "$db")#' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a log restore that leaves the -wal and -shm journals out of its refusal is refused" "-wal or -shm journal" \
  log_restore_guard "$(mutated lib-logrwal.sh '/^box_restore_log() {/,/^REMOTE$/s# \&\& \[ ! -e "$db-wal" \] \&\& \[ ! -e "$db-shm" \]##' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a log restore from an address of its own is refused" "address the release wrote" \
  log_restore_guard "$(mutated lib-lograddr.sh '/^box_restore_log() {/,/^REMOTE$/s#"$COPY_URL"$#"s3://elsewhere/Box/activity"#' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a log restore that deletes a file is refused" "deletes a file" \
  log_restore_guard "$(mutated lib-logrrm.sh '/^box_restore_log() {/,/^REMOTE$/s#^set -a$#rm -f "$dir/old"\nset -a#' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a log restore with no look at the free space is refused" "free space before it writes" \
  log_restore_guard "$(mutated lib-logrfree.sh '/^box_restore_log() {/,/^REMOTE$/s#^  if \[ "$free" -lt .*#  if false; then#' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
refuses "  a log restore onto an empty folder that does not refuse a running log is refused" "does not refuse a running log" \
  log_restore_guard "$(mutated lib-logrrun.sh '/^box_restore_log() {/,/^REMOTE$/s#systemctl is-active --quiet audit-backbone#false#' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a log restore that needs the installed copy.env on a replacement box is refused" "copy.env.new" \
  log_restore_guard "$(mutated lib-logrenv.sh '/^if \[ ! -e "$envf" \]; then envf=\/opt\/audit-backbone/d' "$OPS_DIR/lib.sh")" "$OPS_DIR/restore.sh"
# shellcheck disable=SC2016 # sed programs, in single quotes
refuses "  a restore script that lets --log run onto the live file is refused" "refuse --log with --onto-live" \
  log_restore_guard "$OPS_DIR/lib.sh" "$(mutated restore-loglive.sh '/^\[ "$LOG_FILE$ONTO_LIVE" != 11 \] || usage$/d' "$OPS_DIR/restore.sh")"
# the box's script, run on a folder of the test's own with a Litestream that copies a file of the test's own: what it writes, prints and refuses
# (systemctl and chown are the box's; the folders stand for /etc/audit-backbone, /opt/audit-backbone and /var/lib/private/audit-backbone)
log_restore_run() { # <lib.sh> <folder> <at or -> <stamp> <new|blank> [live|none|running|noenv|wal|shm] → "<exit>|<its lines, joined>"
  local lib=$1 dir=$2 at=$3 stamp=$4 where=$5 mode=${6:-live} rc=0 out
  rm -rf "${dir:?}"
  mkdir -p "$dir/bin" "$dir/etc" "$dir/opt" "$dir/data"
  sed -n '/^box_restore_log() {/,/^REMOTE$/p' "$lib" | sed '1,2d;$d' |
    sed -e "s#/etc/audit-backbone#$dir/etc#g" -e "s#/opt/audit-backbone#$dir/opt#g" >"$dir/script.sh"
  python3 -I -c '
import sqlite3, sys
c = sqlite3.connect(sys.argv[1])
c.execute("create table activities (id text, created_at text)")
c.executemany("insert into activities values (?, ?)", [("1", "2026-11-12T09:00:00Z"), ("2", "2026-11-12T09:30:00Z"), ("3", "2026-11-12T09:59:00Z")])
c.commit()
' "$dir/source.db"
# shellcheck disable=SC2016 # sed programs, in single quotes
  printf '#!/bin/sh\necho "$*" >>%s/litestream.calls\nout=\nwhile [ $# -gt 0 ]; do case $1 in -o) out=$2; shift 2 ;; -timestamp) shift 2 ;; *) shift ;; esac; done\ncp %s/source.db "$out"\n' "$dir" "$dir" >"$dir/opt/litestream"
  chmod +x "$dir/opt/litestream"
  printf '#!/bin/sh\ncase "$*" in "is-active --quiet audit-backbone") [ -e %s/running ] ;; esac\n' "$dir" >"$dir/bin/systemctl"
  printf '#!/bin/sh\necho "$*" >>%s/chown.calls\n' "$dir" >"$dir/bin/chown"
  chmod +x "$dir/bin/systemctl" "$dir/bin/chown"
  printf 'COPY_URL=s3://test-bucket/Box/activity?region=test-region\nAWS_REGION=test-region\n' >"$dir/etc/copy.env"
  case $mode in
    live) printf 'the live log' >"$dir/data/audit-backbone.db" ;;
    running) : >"$dir/running" ;;
    wal | shm) printf 'a leftover journal' >"$dir/data/audit-backbone.db-$mode" ;;
    noenv)
      mv "$dir/etc/copy.env" "$dir/opt/copy.env.new"
      mv "$dir/opt/litestream" "$dir/opt/litestream.new"
      chmod 0644 "$dir/opt/litestream.new"
      ;;
  esac
  if [ "$where" = blank ] && [ "$mode" != wal ] && [ "$mode" != shm ]; then rm -rf "$dir/data"; fi
  if [ "$where" = blank ] && [ "$mode" = live ]; then
    mkdir -p "$dir/data"
    printf 'the live log' >"$dir/data/audit-backbone.db"
  fi
  out=$(PATH="$dir/bin:$PATH" bash "$dir/script.sh" log "$dir/data" "$at" "$stamp" "$where" 2>&1) || rc=$?
  echo "$rc|$(tr '\n' ' ' <<<"$out" | sed "s#$dir#DIR#g; s/ $//")"
}
lr_calls() { sed "s#$1#DIR#g" "$1/litestream.calls"; }
lr1=$(log_restore_run "$OPS_DIR/lib.sh" "$WORK/lr1" - S1 new live)
check "the log's restore, to a new file: the file stands beside the live one, its entries are counted and its newest time named" \
  "0|restored=DIR/data/restored-S1.db entries=3 newest=2026-11-12T09:59:00Z" "$lr1"
check "  the live file is untouched, the restored one is mode 600, and Litestream was asked for the log's address alone, no moment" \
  "the live log 1 restore -o DIR/data/restored-S1.db s3://test-bucket/Box/activity?region=test-region" \
  "$(cat "$WORK/lr1/data/audit-backbone.db") $(find "$WORK/lr1/data/restored-S1.db" -perm 600 | wc -l | tr -d ' ') $(lr_calls "$WORK/lr1")"
log_restore_run "$OPS_DIR/lib.sh" "$WORK/lr2" 2026-11-12T10:00:00Z S2 new live >/dev/null
check "  a moment is passed on whole" "restore -o DIR/data/restored-S2.db -timestamp 2026-11-12T10:00:00Z s3://test-bucket/Box/activity?region=test-region" "$(lr_calls "$WORK/lr2")"
lr3=$(log_restore_run "$OPS_DIR/lib.sh" "$WORK/lr3" - S3 blank none)
check "the log's restore onto an empty folder: the file stands as audit-backbone.db, counted, mode 600, before the log ever starts" \
  "0|restored=DIR/data/audit-backbone.db entries=3 newest=2026-11-12T09:59:00Z 1" \
  "$lr3 $(find "$WORK/lr3/data/audit-backbone.db" -perm 600 | wc -l | tr -d ' ')"
# the restored file takes its folder's owner (a kept folder is the unit's user's, and systemd re-owns a folder's contents only when the folder's own owner is not the user's)
lr_owner() { # <lib.sh> <folder> → the chown the blank restore made, "none" where it made none
  log_restore_run "$1" "$2" - SO blank none >/dev/null
  if [ -e "$2/chown.calls" ]; then sed "s#$2#DIR#g" "$2/chown.calls" | tr '\n' ' '; else echo none; fi
}
check "  the file takes its folder's owner, so a kept folder of the unit's user does not leave a file of root's it cannot open" \
  "-h --reference=DIR/data DIR/data/audit-backbone.db " "$(lr_owner "$OPS_DIR/lib.sh" "$WORK/lro1")"
# shellcheck disable=SC2016 # sed programs, in single quotes
check "  and a restore that leaves the file as root made it is caught" \
  "none" "$(lr_owner "$(mutated lib-logrown.sh '/^box_restore_log() {/,/^REMOTE$/s#chown -h --reference="$dir" "$f"#true#' "$OPS_DIR/lib.sh")" "$WORK/lro2")"
lr4=$(log_restore_run "$OPS_DIR/lib.sh" "$WORK/lr4" - S4 blank live)
check "  a folder that already holds audit-backbone.db is refused, and the file is left as it was" \
  "1|the log's folder already holds audit-backbone.db (or its -wal or -shm): this restore is for a folder without one the live log" \
  "$lr4 $(cat "$WORK/lr4/data/audit-backbone.db")"
for journal in wal shm; do
  lrj=$(log_restore_run "$OPS_DIR/lib.sh" "$WORK/lr-$journal" - S7 blank "$journal")
  check "  a folder that holds a leftover -$journal alone is refused, nothing restored and the journal left as it was" \
    "1|the log's folder already holds audit-backbone.db (or its -wal or -shm): this restore is for a folder without one gone a leftover journal" \
    "$lrj $([ -e "$WORK/lr-$journal/data/audit-backbone.db" ] && echo there || echo gone) $(cat "$WORK/lr-$journal/data/audit-backbone.db-$journal")"
done
lr5=$(log_restore_run "$OPS_DIR/lib.sh" "$WORK/lr5" - S5 blank running)
check "  a log that is running is refused, and nothing is restored" \
  "1|the activity log is running: a restore onto an empty folder runs before its first start gone" \
  "$lr5 $([ -e "$WORK/lr5/data/audit-backbone.db" ] && echo there || echo gone)"
lr6=$(log_restore_run "$OPS_DIR/lib.sh" "$WORK/lr6" - S6 blank noenv)
check "  on a box no release has finished on, the release's .new files are used (the address and the binary it sent before it stopped)" \
  "0|restored=DIR/data/audit-backbone.db entries=3 newest=2026-11-12T09:59:00Z restore -o DIR/data/audit-backbone.db s3://test-bucket/Box/activity?region=test-region" \
  "$lr6 $(lr_calls "$WORK/lr6")"


echo "== the code here is origin/main's (every path ci.yml's push trigger checks; release, check, drill and stack run only reviewed code); in the deploy job, the checked-out commit's"
git_repo() { git -C "$WORK/repo" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false "$@"; }
# A scratch repository of the paths a script can run or deploy, and one (docs/) it cannot. Its ci.yml
# is the reviewed base's list: ops_match_main reads it from there.
scratch_ci() { # <the extra push paths, one a line, each already '      - "x"'>
  printf 'name: CI\n\non:\n  push:\n    paths:\n      - "ops/**"\n      - "scripts/**"\n      - "bff/**"\n      - "shared/**"\n      - "ui/**"\n      - "package.json"\n      - ".github/workflows/ci.yml"\n%s  pull_request:\n    paths:\n      - "ops/**"\n\njobs:\n' "$1"
}
mkdir -p "$WORK/repo/ops" "$WORK/repo/scripts" "$WORK/repo/bff" "$WORK/repo/shared" "$WORK/repo/ui" "$WORK/repo/docs" "$WORK/repo/.github/workflows"
git -C "$WORK/repo" init -q
echo 'echo reviewed' >"$WORK/repo/ops/a.sh"
echo 'reviewed' >"$WORK/repo/scripts/s.ts"
echo 'reviewed' >"$WORK/repo/bff/b.ts"
echo 'reviewed' >"$WORK/repo/shared/h.ts"
echo 'reviewed' >"$WORK/repo/ui/u.ts"
echo 'reviewed' >"$WORK/repo/docs/d.md"
scratch_ci '' >"$WORK/repo/.github/workflows/ci.yml"
# The repository's own ignores for what the deploy job installs and builds (the real .gitignore's lines).
printf 'dist\nnode_modules/\ncoverage\nplaywright-report/\ntest-results/\n' >"$WORK/repo/.gitignore"
git_repo add -A
git_repo commit -q -m main
old_sha=$(git_repo rev-parse HEAD)
git_repo update-ref refs/remotes/origin/main HEAD
# What the deploy job's installs and builds leave in the deployed paths, all ignored: it stays in the
# tree for every case below, so each pass is a pass with the outputs present.
mkdir -p "$WORK/repo/scripts/node_modules/x" "$WORK/repo/bff/dist" "$WORK/repo/ui/dist" "$WORK/repo/shared/coverage" "$WORK/repo/ui/test-results" "$WORK/repo/ui/playwright-report"
echo 'built' >"$WORK/repo/scripts/node_modules/x/index.js"
echo 'built' >"$WORK/repo/bff/dist/server.js"
echo 'built' >"$WORK/repo/ui/dist/index.html"
echo 'built' >"$WORK/repo/shared/coverage/c.json"
echo 'built' >"$WORK/repo/ui/test-results/r.txt"
echo 'built' >"$WORK/repo/ui/playwright-report/index.html"
# GITHUB_ACTIONS is set to nothing in the by-hand case: this suite runs in GitHub's own job too.
at_repo() { GITHUB_ACTIONS='' REPO_DIR=$WORK/repo ops_match_main; }
at_repo_job() { GITHUB_ACTIONS=true REPO_DIR=$WORK/repo ops_match_main; }
passes "a clean tree passes, with the ignored build outputs present" at_repo
passes "in the deploy job, the checked-out commit's tree passes with ignored build outputs present" at_repo_job
# The ignores carry that pass: a base commit without the .gitignore, the same outputs untracked.
git_repo rm -q .gitignore
git_repo commit -q -m 'no ignores'
git_repo update-ref refs/remotes/origin/main HEAD
refuses "  and with a base that lacks the .gitignore the same tree is refused, so the ignores are what carry it" "differs from this commit's" at_repo_job
git_repo reset -q --hard "$old_sha"
git_repo update-ref refs/remotes/origin/main "$old_sha"
echo '# one local line' >>"$WORK/repo/.gitignore"
refuses "a clean tree with one line appended to .gitignore is refused, which would hide any new file" "differs from origin/main's" at_repo
git_repo checkout -q -- .gitignore
check "the line names the code, not the folder" "1 0" \
  "$(at_repo 2>&1 | grep -c 'the code here (tracked and unignored files under every path ci.yml checks, and .gitignore) is origin/main') $(at_repo 2>&1 | grep -c 'ops/ is')"
echo 'echo edited' >"$WORK/repo/ops/a.sh"
refuses "an edited script is refused" "the code here (tracked and unignored files under every path ci.yml checks, and .gitignore) differs from origin/main's" at_repo
refuses "  and in the job, against its own commit" "the code here (tracked and unignored files under every path ci.yml checks, and .gitignore) differs from this commit's" at_repo_job
git_repo checkout -q -- ops/a.sh
echo 'echo new' >"$WORK/repo/ops/b.sh"
refuses "a new script is refused" "differs from origin/main's" at_repo
refuses "  and in the job" "differs from this commit's" at_repo_job
rm "$WORK/repo/ops/b.sh"
echo 'edited' >"$WORK/repo/scripts/s.ts"
refuses "an edited file under scripts/ is refused by hand" "differs from origin/main's" at_repo
refuses "  and in the job" "differs from this commit's" at_repo_job
git_repo checkout -q -- scripts/s.ts
echo 'new' >"$WORK/repo/scripts/n.ts"
refuses "an untracked file under scripts/ is refused by hand" "differs from origin/main's" at_repo
refuses "  and in the job" "differs from this commit's" at_repo_job
rm "$WORK/repo/scripts/n.ts"
for f in bff/b.ts shared/h.ts ui/u.ts; do
  echo 'edited' >"$WORK/repo/$f"
  refuses "an edited file, $f, is refused by hand" "differs from origin/main's" at_repo
  git_repo checkout -q -- "$f"
done
echo 'edited' >"$WORK/repo/docs/d.md"
echo 'new' >"$WORK/repo/docs/n.md"
passes "an edit and a new file outside the deployed paths (docs/) do not refuse a by-hand run" at_repo
git_repo checkout -q -- docs/d.md
rm "$WORK/repo/docs/n.md"
git_repo update-ref -d refs/remotes/origin/main
refuses "an unknown origin/main is refused" "origin/main is unknown" at_repo
# A branch main does not hold, its edit committed: the tree is clean against HEAD, which a diff
# against HEAD passes, and the base is origin/main.
git_repo update-ref refs/remotes/origin/main "$old_sha"
git_repo checkout -q -b branch-edit "$old_sha"
echo 'committed edit' >"$WORK/repo/scripts/s.ts"
git_repo commit -q -am 'edit scripts on a branch'
check "the branch's tree is clean against its own HEAD" 0 "$(git_repo diff --quiet HEAD && echo 0 || echo 1)"
refuses "a worktree on a branch main does not hold is refused, though its tree is clean against HEAD" "differs from origin/main's" at_repo
git_repo checkout -q --detach "$old_sha"
# main moves on twice: a commit that changes scripts/ alone, then one that changes ops/ as well.
echo 'moved on' >"$WORK/repo/scripts/s.ts"
git_repo commit -q -am mid
mid_sha=$(git_repo rev-parse HEAD)
git_repo update-ref refs/remotes/origin/main "$mid_sha"
git_repo checkout -q --detach "$old_sha"
refuses "by hand, a clone at an earlier commit of main that differs in scripts/ alone is refused" "differs from origin/main's" at_repo
git_repo checkout -q --detach "$mid_sha"
# A push lands during the deploy: origin/main moves on to a commit that changes ops/, and the job
# still holds the commit it checked out.
echo 'echo pushed meanwhile' >"$WORK/repo/ops/a.sh"
git_repo commit -q -am newer
new_sha=$(git_repo rev-parse HEAD)
git_repo update-ref refs/remotes/origin/main "$new_sha"
git_repo checkout -q --detach "$old_sha"
refuses "by hand, a clone behind main's ops/ is refused" "differs from origin/main's" at_repo
passes "in the job, a push that landed meanwhile does not turn a sound deploy red" at_repo_job
git_repo checkout -q -b side "$old_sha"
git_repo commit -q --allow-empty -m side
side_sha=$(git_repo rev-parse HEAD)
refuses "in the job, a commit that main does not hold is refused" "not a commit of main" at_repo_job
git_repo checkout -q --detach "$new_sha"
# The path set is ci.yml's, nothing in lib.sh: a path added to the push trigger is compared at once.
mk_scratch() { # <dir> <the extra push paths for its ci.yml>
  mkdir -p "$1/ops" "$1/extra" "$1/.github/workflows"
  echo 'echo reviewed' >"$1/ops/a.sh"
  echo 'reviewed' >"$1/extra/e.txt"
  scratch_ci "$2" >"$1/.github/workflows/ci.yml"
  git -C "$1" init -q
  git -C "$1" add -A
  git -C "$1" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m main
  git -C "$1" update-ref refs/remotes/origin/main HEAD
}
at_dir() { GITHUB_ACTIONS='' REPO_DIR=$1 ops_match_main; }
mk_scratch "$WORK/repo-plain" ''
mk_scratch "$WORK/repo-added" '      - "extra/**"
'
echo 'edited' >"$WORK/repo-plain/extra/e.txt"
echo 'edited' >"$WORK/repo-added/extra/e.txt"
passes "a path no push trigger names is not compared" at_dir "$WORK/repo-plain"
refuses "a path added to the push trigger is compared, with no edit to lib.sh" "differs from origin/main's" at_dir "$WORK/repo-added"
mk_scratch "$WORK/repo-bad" '      - extra/**
'
refuses "a push trigger the reader cannot parse stops the guard, naming the line" "      - extra/**" at_dir "$WORK/repo-bad"
check "  and it never reaches the comparison: no ok line is printed" 0 "$(at_dir "$WORK/repo-bad" 2>&1 | grep -c '^ok' || true)"

echo "== mask writes its line whole (tee writes the same pipe, so it opens with a newline)"
(GITHUB_ACTIONS=true mask thekey 3>"$WORK/fd3")
check "the mask line opens with a newline" 1 "$(head -n 1 "$WORK/fd3" | wc -c | tr -d ' ')"
check "  and the next line is the mask" "::add-mask::thekey" "$(sed -n 2p "$WORK/fd3")"
(GITHUB_ACTIONS='' mask thekey 3>"$WORK/fd3")
check "by hand it writes nothing" 0 "$(wc -c <"$WORK/fd3" | tr -d ' ')"

echo "== bru gets none of the job's credentials (Bruno CLI's npm dependencies run beside the role)"
mkdir "$WORK/fakebin"
printf '#!/bin/sh\nenv\n' >"$WORK/fakebin/bru"
chmod +x "$WORK/fakebin/bru"
seen=$(AWS_ACCESS_KEY_ID=a AWS_SECRET_ACCESS_KEY=b AWS_SESSION_TOKEN=c ACTIONS_ID_TOKEN_REQUEST_TOKEN=d \
  ACTIONS_ID_TOKEN_REQUEST_URL=e ACTIONS_RUNTIME_TOKEN=f KEEP=yes PATH="$WORK/fakebin:$PATH" bru_clean --version)
check "none of the job's credentials reaches bru" 0 "$(grep -cE '^(AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN|ACTIONS_ID_TOKEN_REQUEST_TOKEN|ACTIONS_ID_TOKEN_REQUEST_URL|ACTIONS_RUNTIME_TOKEN)=' <<<"$seen" || true)"
check "  and the rest of the environment does" 1 "$(grep -c '^KEEP=yes$' <<<"$seen" || true)"
check "check.sh runs bru only through bru_clean" 0 "$(grep -cE '(&& |\$\()bru ' "$OPS_DIR/check.sh" || true)"

echo "== the box's floor (a release stops below it)"
floor() { # disk memory swap
  DISK_MB=$1 MEM_MB=$2 SWAP_MB=$3
  floor_verdict
}
passes "a box at the floors passes" floor "$FLOOR_DISK_MB" "$FLOOR_MEM_MB" "$FLOOR_SWAP_MB"
refuses "too little disk stops the release" "disk:" floor "$((FLOOR_DISK_MB - 1))" "$FLOOR_MEM_MB" "$FLOOR_SWAP_MB"
refuses "too little memory stops the release" "memory:" floor "$FLOOR_DISK_MB" "$((FLOOR_MEM_MB - 1))" "$FLOOR_SWAP_MB"
refuses "too little swap stops the release" "swap:" floor "$FLOOR_DISK_MB" "$FLOOR_MEM_MB" "$((FLOOR_SWAP_MB - 1))"

# box_floor on a stand-in box: box_resources reads the next line of $WORK/readings ("disk memory swap"; the last one
# stays), box and box_programs' ps lines come from $WORK/ps, and no sleep takes any time. Run in a subshell by passes/refuses.
floor_wait() { # <readings, one "disk memory swap" per line>
  printf '%s\n' "$1" >"$WORK/readings"
  : >"$WORK/reads"
  FLOOR_WAIT_TRIES=3 FLOOR_WAIT_PAUSE=1
  sleep() { echo "sleep $1" >>"$WORK/reads"; }
  box_resources() {
    local n line
    n=$(($(grep -c '^read$' "$WORK/reads") + 1))
    echo read >>"$WORK/reads"
    line=$(sed -n "${n}p" "$WORK/readings")
    [ -n "$line" ] || line=$(tail -n 1 "$WORK/readings")
    read -r DISK_MB MEM_MB SWAP_MB <<<"$line"
  }
  box() { cat >/dev/null; cat "$WORK/ps"; }
  box_floor
}
printf '%s\n' '812344 c-storage' '95000 litestream' '30000 sshd' '1024 tiny' >"$WORK/ps"
low="$FLOOR_DISK_MB $((FLOOR_MEM_MB - 5)) $FLOOR_SWAP_MB"
ok_="$FLOOR_DISK_MB $FLOOR_MEM_MB $FLOOR_SWAP_MB"
passes "memory low, then enough, goes on" floor_wait "$low
$low
$ok_"
out=$( (floor_wait "$low
$ok_") 2>&1 ) || true
check "  after one pause for each low reading" 2 "$( (floor_wait "$low
$low
$ok_" >/dev/null 2>&1; grep -c '^sleep 1$' "$WORK/reads") || true)"
check "  and says the wait and, after it, the time it took" 2 "$(grep -cE 'waiting for it|is met' <<<"$out" || true)"
refuses "memory low to the end refuses, with the time waited" "memory: $((FLOOR_MEM_MB - 5)) MiB available, below the floor of $FLOOR_MEM_MB, after waiting 0m03s" floor_wait "$low"
refuses "  and names the largest program by name and MiB" "  c-storage 793 MiB" floor_wait "$low"
refuses "disk low waits for nothing" "disk:" floor_wait "$((FLOOR_DISK_MB - 1)) $((FLOOR_MEM_MB - 5)) $FLOOR_SWAP_MB"
refuses "swap low waits for nothing" "swap:" floor_wait "$FLOOR_DISK_MB $FLOOR_MEM_MB $((FLOOR_SWAP_MB - 1))"
(floor_wait "$((FLOOR_DISK_MB - 1)) $((FLOOR_MEM_MB - 5)) $FLOOR_SWAP_MB") >/dev/null 2>&1 || true
check "  disk and memory low: one reading, no sleep" 1 "$(wc -l <"$WORK/reads" | tr -d ' ')"
(floor_wait "$FLOOR_DISK_MB $((FLOOR_MEM_MB - 5)) $((FLOOR_SWAP_MB - 1))") >/dev/null 2>&1 || true
check "  swap and memory low: one reading, no sleep" 1 "$(wc -l <"$WORK/reads" | tr -d ' ')"
refuses "disk falling during the wait stops it at once" "disk:" floor_wait "$low
$((FLOOR_DISK_MB - 1)) $((FLOOR_MEM_MB - 5)) $FLOOR_SWAP_MB"
passes "a box at the floors reads once and waits for nothing" floor_wait "$ok_"
check "  (one reading, no sleep)" 1 "$(wc -l <"$WORK/reads" | tr -d ' ')"
check "the programs' list is made of names and MiB alone, never a program's arguments" 0 \
  "$(sed -n '/^box_programs()/,/^}/p' "$OPS_DIR/lib.sh" | grep -ciE 'args|cmd|cmdline|command' || true)"
check "  ps is asked for rss and comm only" 1 "$(sed -n '/^box_programs()/,/^}/p' "$OPS_DIR/lib.sh" | grep -c 'ps -eo rss=,comm=$' || true)"

echo "== the keys (no release rewrites them)"
passes "the first release makes them" keys_unchanged '' abc
passes "a later release leaves them" keys_unchanged abc abc
refuses "a rewritten file is named" "the keys file changed" keys_unchanged abc def
refuses "a deleted file is named" "the keys file changed" keys_unchanged abc ''
refuses "no file at all is named" "the keys file changed" keys_unchanged '' ''

echo "== wait_build retries until /health names the commit"
want=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
other=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
: >"$WORK/calls"
# answers(): a /health that does not answer twice, then names the old build once, then the new one
answers() {
  echo x >>"$WORK/calls"
  case $(wc -l <"$WORK/calls" | tr -d ' ') in
    1 | 2) return 1 ;;
    3) echo "{\"status\":\"OK\",\"buildVersion\":\"$other\"}" ;;
    *) echo "{\"status\":\"OK\",\"buildVersion\":\"$want\"}" ;;
  esac
}
rc=0
wait_build "$want" 10 answers >"$WORK/out" || rc=$?
check "a server that answers late, and first with the old build, still passes" 0 "$rc"
check "  after four tries" 4 "$(wc -l <"$WORK/calls" | tr -d ' ')"

echo "== the proof of a Bruno run (e2e.sh and check.sh both ask it)"
PROOF=$REPO_DIR/services/c-storage/scripts/bruno-proof.cjs
mkdir -p "$WORK/coll/01-things" "$WORK/coll/environments"
for f in 01-things/a.yml 01-things/b.yml folder.yml opencollection.yml environments/x.yml; do echo 'info: {}' >"$WORK/coll/$f"; done
report() { # <passedRequests in the summary> <results as a JSON array>
  jq -nc --argjson p "$1" --argjson r "$2" '[{summary: {passedRequests: $p, skippedRequests: 0}, results: $r}]' >"$WORK/report.json"
}
good='{"path":"a","status":"pass","testResults":[{}],"assertionResults":[]}'
no_tests='{"path":"b","status":"pass","testResults":[],"assertionResults":[]}'
errored='{"path":"b","status":"error","testResults":[{}],"assertionResults":[]}'
skipped='{"path":"b","status":"skipped","testResults":[],"assertionResults":[],"error":"unparseable"}'
proof() { node "$PROOF" "$WORK/report.json" "$WORK/coll" test; }
report 2 "[$good,$good]"
passes "every request file passed, each with a test" proof
check "  and the count is of the request files, not of folder, collection or environment files" 2 "$(proof 2>/dev/null)"
report 1 "[$good,$skipped]"
refuses "an unparseable request file (skipped) is refused" "status skipped" proof
report 0 '[]'
refuses "a run that reaches no request is refused" "0 results" proof
report 2 "[$good,$no_tests]"
refuses "a request with no test is refused" "0 tests" proof
report 2 "[$good,$errored]"
refuses "a request whose status is not pass is refused" "status error" proof
report 2 "[$good]"
refuses "results fewer than the request files are refused" "1 results" proof
report 1 "[$good,$good]"
refuses "a summary that passed fewer than the request files is refused" "1 passed" proof
rm "$WORK/report.json"
refuses "no report at all is refused" "no readable report" proof

# a scratch checkout for what writes into the Bruno collection's folder: the real ignore rule, copied
KR=$WORK/kr
mkdir -p "$KR/services/c-storage/bruno/environments"
git -C "$KR" init -q
cp "$REPO_DIR/services/c-storage/bruno/environments/.gitignore" "$KR/services/c-storage/bruno/environments/.gitignore"
ENVS=$KR/services/c-storage/bruno/environments
KENV=$ENVS/ridge-tunnel.yml
kr() { REPO_DIR=$KR "$@"; }
free_port() { python3 -I -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'; }
not_taken() { ! port_taken "$1"; }

echo "== the log ends on the signal's exit code, and the exit still closes the tunnel and cleans up"
cat >"$WORK/child.sh" <<'CHILD'
set -euo pipefail
. "$OPS_DIR/lib.sh"
log_start sigtest x
ssh() { echo "ssh $*" >>"$MARK"; }
box_ready=1
BOX_ID=i-test
REPO_DIR=$KR
INTERNAL_KEY=internalkey0
ADMIN_KEY=adminkey0
mask "$INTERNAL_KEY"
mask "$ADMIN_KEY"
bruno_env_write "$KENV" 3192 tunnel-x accesskey0
if [ -n "${LEAK:-}" ]; then echo "oops $ADMIN_KEY"; fi
kill -s "$1" $$
sleep 5
echo "not reached"
CHILD
for sig in TERM:143 INT:130 HUP:129; do
  name=${sig%%:*} code=${sig##*:}
  rm -rf "$WORK/logs" "$WORK/tmp" "$WORK/ssh.calls" "$KENV"
  mkdir -p "$WORK/tmp"
  rc=0
  OPS_DIR=$OPS_DIR OPS_LOG_DIR=$WORK/logs TMPDIR=$WORK/tmp MARK=$WORK/ssh.calls KR=$KR KENV=$KENV bash "$WORK/child.sh" "$name" >/dev/null 2>&1 || rc=$?
  check "$name: the script exits $code" "$code" "$rc"
  check "$name: the log ends on its exit code" "== exit $code" "$(tail -n 1 "$WORK"/logs/*.log)"
  check "$name: the tunnel is closed" 1 "$(grep -c -e '-O exit' "$WORK/ssh.calls" || true)"
  check "$name: the scratch folder is removed" 0 "$(find "$WORK/tmp" -mindepth 1 | wc -l | tr -d ' ')"
  check "$name: the keys file is removed" gone "$(if [ -e "$KENV" ]; then echo there; else echo gone; fi)"
  check "$name: the log was searched for the keys and held none" "ok   no key in this log" "$(tail -n 2 "$WORK"/logs/*.log | head -n 1)"
done
# A key that reaches the log is named, the run fails, and the file still goes.
rm -rf "$WORK/logs" "$WORK/tmp" "$WORK/ssh.calls" "$KENV"
mkdir -p "$WORK/tmp"
rc=0
LEAK=1 OPS_DIR=$OPS_DIR OPS_LOG_DIR=$WORK/logs TMPDIR=$WORK/tmp MARK=$WORK/ssh.calls KR=$KR KENV=$KENV bash "$WORK/child.sh" INT >/dev/null 2>&1 || rc=$?
check "a key in the log: the run fails" 1 "$rc"
check "  the log names it" "RED  a key is in this log" "$(tail -n 2 "$WORK"/logs/*.log | head -n 1 | cut -c1-25)"
check "  and the keys file is removed all the same" gone "$(if [ -e "$KENV" ]; then echo there; else echo gone; fi)"

echo "== ops/logged.sh and ops/watch-log.sh, run whole on stand-in commands (the beat shortened to a second; its own file, which also runs alone)"
if [ "${OPS_TEST_OWN_FILES:-}" = apart ]; then
  echo "skipped here: ops/logged-test.sh runs as the CI step \"The runner's own tests\""
else
  rc=0
  LT_OUT=$(bash "$OPS_DIR/logged-test.sh" 2>&1) || rc=$?
  [ "$rc" = 0 ] || printf '%s\n' "$LT_OUT" | grep -E 'FAIL' | sed 's/^/  | /' || true
  check "the runner's and the watcher's own tests pass" 0 "$rc"
fi

echo "== the one-off lock (lib.sh's one_off_lock, lock_orphan, lock_clear: its own file, which also runs alone)"
if [ "${OPS_TEST_OWN_FILES:-}" = apart ]; then
  echo "skipped here: ops/lock-test.sh runs as the CI step \"The one-off lock's own tests\""
else
  rc=0
  LK_OUT=$(bash "$OPS_DIR/lock-test.sh" 2>&1) || rc=$?
  [ "$rc" = 0 ] || printf '%s\n' "$LK_OUT" | grep -E 'FAIL' | sed 's/^/  | /' || true
  check "the one-off lock's own tests pass" 0 "$rc"
fi

echo "== the check queue (ops/check-queue.sh: the request's rules, the runner's frozen copy, the locks, the verdict, --wait; its own file, which also runs alone)"
if [ "${OPS_TEST_OWN_FILES:-}" = apart ]; then
  echo "skipped here: ops/check-queue-test.sh runs as the CI step \"The check queue's own tests\""
else
  rc=0
  CQ_OUT=$(bash "$OPS_DIR/check-queue-test.sh" 2>&1) || rc=$?
  [ "$rc" = 0 ] || printf '%s\n' "$CQ_OUT" | grep -E 'FAIL' | sed 's/^/  | /' || true
  check "the check queue's own tests pass" 0 "$rc"
fi

echo "== the deploy's gate (ops/deploy-gate.sh: the branch, the table, main's hold, ci green on the commit; its own file, which also runs alone)"
rc=0
DG_OUT=$(bash "$OPS_DIR/deploy-gate-test.sh" 2>&1) || rc=$?
[ "$rc" = 0 ] || printf '%s\n' "$DG_OUT" | grep -E 'FAIL' | sed 's/^/  | /' || true
check "the deploy gate's own tests pass" 0 "$rc"

echo "== the workflows' deploy (deploy.yml on a branch deploy/<environment> only, behind its gate, never under act, one at a time, the account id masked; the app's gate and ship: rows 28 and 34)"
WORKFLOW=$REPO_DIR/.github/workflows/ci.yml
DEPLOY_WF=$REPO_DIR/.github/workflows/deploy.yml
# The eslint heap is one fact, the gate's: the workflow's value is held to it, and no case here spells the number.
HEAP_RE='--max-old-space-size=[0-9][0-9]*'
GATE_HEAP=$(sed -n "s/^run_step eslint env NODE_OPTIONS=.*\(--max-old-space-size=[0-9][0-9]*\).*/\1/p" "$OPS_DIR/gate.sh")
[ -n "$GATE_HEAP" ] || die "ops/gate.sh gives eslint no heap"
deploy_block() { # <workflow>: the lines of the job deploy, up to the next job
  awk '/^  deploy:$/ {f = 1; next} f && /^  [A-Za-z_-]+:/ {exit} f' "$1"
}
# deploy_guards <deploy.yml>: dies naming each condition of the plan's "Deploys from GitHub Actions"
# that the deploy lacks. A job's own `if` cannot read env, so under act (which sets ACT,
# and has no AWS) every step carries `if: ${{ !env.ACT }}`.
# shellcheck disable=SC2016 # literal workflow expressions
deploy_guards() {
  local block gate missing='' steps guarded want
  block=$(deploy_block "$1")
  [ -n "$block" ] || die "no deploy job"
  need() { grep -qxF -- "$1" <<<"$block" || missing="${missing}[$1] "; }
  need "    if: needs.gate.outputs.env != ''"
  need '    needs: [gate]'
  need "    runs-on: ubuntu-24.04"
  need '    environment: ${{ needs.gate.outputs.env }}'
  need '      group: ${{ needs.gate.outputs.env }}'
  need "      cancel-in-progress: false"
  need "      id-token: write"
  need "      contents: read"
  need '      DEPLOY_ENV: ${{ needs.gate.outputs.env }}'
  need '          aws-region: ${{ needs.gate.outputs.region }}'
  need "          mask-aws-account-id: true"
  # The gate: no environment, no role, no secret, two read permissions, the two outputs, each step off under act; nothing
  # but it and the deploy; started by a push of deploy/** or a press, and by nothing else; no expression inside a script.
  tojson "$1" >"$WORK/deploy-wf.json"
  have() { jq -e "$1" "$WORK/deploy-wf.json" >/dev/null || missing="${missing}[$2] "; }
  have '.on == {"push":{"branches":["deploy/**"]},"workflow_dispatch":null}' "on is exactly a push of deploy/** and a press"
  have '.permissions == {"contents":"read"}' "the workflow asks contents: read alone"
  have '(.jobs | keys) == ["deploy","gate"]' "the two jobs gate and deploy alone"
  have '.jobs.gate.permissions == {"contents":"read","actions":"read"}' "the gate asks contents: read and actions: read alone"
  have '.jobs.gate | (has("environment") or has("if") or has("needs") or has("env") or has("continue-on-error")) | not' "the gate has no environment, if, needs, env or continue-on-error"
  have '.jobs.gate.outputs == {"env":"${{ steps.gate.outputs.env }}","region":"${{ steps.gate.outputs.region }}"}' "the gate's outputs are its step's env and region"
  have '[.jobs.gate.steps[] | .if == "${{ !env.ACT }}" and (has("continue-on-error") | not)] | all' "if: \${{ !env.ACT }} on each step of the gate"
  have '[.jobs.gate.steps[] | select(.run != null)] == [{"name":"The gate","id":"gate","if":"${{ !env.ACT }}","env":{"GH_TOKEN":"${{ github.token }}"},"run":"bash ops/deploy-gate.sh"}]' "the gate's one script is bash ops/deploy-gate.sh, given the job's own token"
  have '[.jobs[].steps[] | .run // "" | tostring | contains("${{")] | any | not' "no expression inside a run block"
  gate=$(awk '/^  gate:$/ {f = 1; next} f && /^  [A-Za-z_-]+:/ {exit} f' "$1")
  grep -qE '^    timeout-minutes: [0-9]+$' <<<"$gate" || missing="${missing}[a timeout on the gate] "
  grep -qE '^    timeout-minutes: [0-9]+$' <<<"$block" || missing="${missing}[a job timeout] "
  grep -qE '^        uses: aws-actions/configure-aws-credentials@[0-9a-f]{40} # v[0-9.]+$' <<<"$block" ||
    missing="${missing}[credentials step pinned by sha] "
  steps=$(grep -c '^      - ' <<<"$block" || true)
  # shellcheck disable=SC2016 # a literal workflow expression
  guarded=$(grep -cxF -- '        if: ${{ !env.ACT }}' <<<"$block" || true)
  # shellcheck disable=SC2016 # a literal workflow expression
  after=$(grep -cxF -- "        if: \${{ !env.ACT && steps.release.outputs.superseded != 'true' }}" <<<"$block" || true)
  [ "$steps" -gt 0 ] && [ "$steps" = "$((guarded + after))" ] || missing="${missing}[if: \${{ !env.ACT }} on each of the $steps steps, found $guarded and $after after the release] "
  # Row 28: the release comes first and says when it was superseded; the app's ship and the check
  # follow it, in that order, and only they skip when it was; nothing is shipped before the release.
  table=$(awk '/^      - /{ if (n != "") print n "|" c; n=$0; sub(/^      - (name: )?/, "", n); c="plain" } /^        if: .*steps\.release\.outputs\.superseded != .true./ {c="after"} END { print n "|" c }' <<<"$block" | tail -n 3)
  [ "$table" = "Release|plain
Ship the BFF and the UI|after
Check|after" ] || missing="${missing}[the steps end Release, then the ship and the check, which skip after a superseded release; found: $(tr '\n' ',' <<<"$table")] "
  grep -qxF -- '        id: release' <<<"$block" || missing="${missing}[id: release on the release step] "
  rel=$(grep -nF 'run: bash ops/release.sh "$DEPLOY_ENV"' <<<"$block" | head -n 1 | cut -d: -f1)
  app=$(grep -nF 'run: bash ops/app.sh "$DEPLOY_ENV"' <<<"$block" | head -n 1 | cut -d: -f1)
  chk=$(grep -nF 'run: bash ops/check.sh "$DEPLOY_ENV"' <<<"$block" | head -n 1 | cut -d: -f1)
  # Case 10: the deploy's check is the full one, which saves; only a by-hand run narrows it.
  grep -qxF -- '        run: bash ops/check.sh "$DEPLOY_ENV"' <<<"$block" || missing="${missing}[the check step runs bash ops/check.sh with no flag] "
  [ -n "$rel" ] && [ -n "$app" ] && [ -n "$chk" ] && [ "$rel" -lt "$app" ] && [ "$app" -lt "$chk" ] || missing="${missing}[release.sh, then app.sh, then check.sh] "
  # The night stop's start (case 18): the first act on the box, after the role is taken and before the release.
  nst=$(grep -nF 'run: bash ops/night.sh "$DEPLOY_ENV" start' <<<"$block" | head -n 1 | cut -d: -f1)
  rolenow=$(grep -nF 'uses: aws-actions/configure-aws-credentials' <<<"$block" | head -n 1 | cut -d: -f1)
  [ -n "$nst" ] && [ -n "$rel" ] && [ -n "$rolenow" ] && [ "$rolenow" -lt "$nst" ] && [ "$nst" -lt "$rel" ] || missing="${missing}[ops/night.sh <env> start, after the role is taken and before the release] "
  # The builds (third-party code) run before the role is taken.
  role=$(grep -nF 'uses: aws-actions/configure-aws-credentials' <<<"$block" | head -n 1 | cut -d: -f1)
  bld=$(grep -nF 'pnpm --filter @credo/bff bundle' <<<"$block" | head -n 1 | cut -d: -f1)
  [ -n "$role" ] && [ -n "$bld" ] && [ "$bld" -lt "$role" ] || missing="${missing}[the app's build before the role is taken] "
  # The build step stamps the commit on that step alone (a job-level env would turn the bundle's own
  # test of 'dev' red): the step's own text, up to the next step, holds an env with CREDO_BUILD.
  stamp_step=$(awk '/^      - name: Build the BFF.s bundle and the UI$/ {f = 1; next} f && /^      - / {exit} f' <<<"$block" | tr '\n' ' ')
  # shellcheck disable=SC2016 # the workflow's literal text
  grep -qE 'env: +CREDO_BUILD: \$\{\{ github\.sha \}\} ' <<<"$stamp_step" || missing="${missing}[CREDO_BUILD: github.sha in the env of the build step] "
  # No other cancel-in-progress than false, in any group of the file, and no step that may fail and go on.
  if [ "$(grep 'cancel-in-progress:' "$1" | grep -vc 'cancel-in-progress: false$' || true)" != 0 ]; then
    missing="${missing}[cancel-in-progress: false everywhere in the file] "
  fi
  if grep -q 'continue-on-error' <<<"$block"; then missing="${missing}[no continue-on-error in the deploy job] "; fi
  [ "$(grep -c 'id-token:' "$1" || true)" = 1 ] || missing="${missing}[id-token in the deploy job alone] "
  # Three secrets are read in the file, all in the deploy job: the role, and the two sites' addresses the build step
  # gives the UI for the console's links (WALKS_URL, DOCS_URL; unset, they are empty and no link is drawn).
  [ "$(grep -c 'secrets\.' "$1" || true)" = 3 ] && [ "$(grep -c 'secrets\.' <<<"$block" || true)" = 3 ] || missing="${missing}[three secrets read, all in the deploy job: the role, WALKS_URL and DOCS_URL] "
  # The names are read, not counted: the role, and the two addresses (WALKS_URL, DOCS_URL).
  for want in AWS_ROLE_ARN WALKS_URL DOCS_URL; do
    grep -qE "\\\$\{\{ secrets\.$want \}\}" <<<"$block" || missing="${missing}[secrets.$want read in the deploy job] "
  done
  [ -z "$missing" ] || die "the deploy lacks: $missing"
}
check "the workflow caps vitest's workers, so parallel jobs (act's four on one Mac) do not starve each test" 1 \
  "$(grep -cE '^  VITEST_MAX_WORKERS: 2$' "$WORKFLOW" || true)"
passes "the deploy holds every condition" deploy_guards "$DEPLOY_WF"
# shellcheck disable=SC2016 # literal workflow expressions, in the sed and awk programs below
{
  sed 's#^    branches: \["deploy/\*\*"\]$#    branches: ["deploy/**", "main"]#' "$DEPLOY_WF" >"$WORK/dp-branch.yml"
  refuses "a deploy that also starts on main is refused" "a push of deploy/** and a press" deploy_guards "$WORK/dp-branch.yml"
  awk '$0 == "on:" {print; print "  pull_request:"; next} 1' "$DEPLOY_WF" >"$WORK/dp-pr.yml"
  refuses "a deploy that a pull request starts is refused" "a push of deploy/** and a press" deploy_guards "$WORK/dp-pr.yml"
  sed '/^  workflow_dispatch:$/d' "$DEPLOY_WF" >"$WORK/dp-nopress.yml"
  refuses "a deploy that lets no press through is refused" "a push of deploy/** and a press" deploy_guards "$WORK/dp-nopress.yml"
  awk '$0 == "        if: ${{ !env.ACT }}" && !d {d = 1; next} 1' "$DEPLOY_WF" >"$WORK/dp-act-gate.yml"
  refuses "a gate step that would run under act is refused" "on each step of the gate" deploy_guards "$WORK/dp-act-gate.yml"
  awk '$0 == "  deploy:" {f = 1} f && $0 == "        if: ${{ !env.ACT }}" && !d {d = 1; next} 1' "$DEPLOY_WF" >"$WORK/dp-act.yml"
  refuses "a deploy step that would run under act is refused" "on each of the" deploy_guards "$WORK/dp-act.yml"
  sed 's/mask-aws-account-id: true/mask-aws-account-id: false/' "$DEPLOY_WF" >"$WORK/dp-mask.yml"
  refuses "a deploy that leaves the account id unmasked is refused" "mask-aws-account-id" deploy_guards "$WORK/dp-mask.yml"
  sed 's/cancel-in-progress: false/cancel-in-progress: true/' "$DEPLOY_WF" >"$WORK/dp-cancel.yml"
  refuses "a deploy that may cancel a running deploy is refused" "cancel-in-progress" deploy_guards "$WORK/dp-cancel.yml"
  awk '/^permissions:$/ && !d {print "concurrency:"; print "  group: all"; print "  cancel-in-progress: true"; d = 1} 1' "$DEPLOY_WF" >"$WORK/dp-cancel-all.yml"
  refuses "a cancel-in-progress: true at the workflow's level is refused" "cancel-in-progress: false everywhere" deploy_guards "$WORK/dp-cancel-all.yml"
  for sec in AWS_ROLE_ARN WALKS_URL DOCS_URL; do
    sed "s/secrets\\.$sec }}/secrets.OTHER }}/" "$DEPLOY_WF" >"$WORK/dp-sec-$sec.yml"
    refuses "a deploy that no longer reads secrets.$sec is refused (the names are read)" "secrets.$sec read in the deploy job" deploy_guards "$WORK/dp-sec-$sec.yml"
  done
  awk '/^    environment: / {print; print "    continue-on-error: true"; next} 1' "$DEPLOY_WF" >"$WORK/dp-continue-job.yml"
  refuses "a deploy job that may fail and go on is refused" "continue-on-error" deploy_guards "$WORK/dp-continue-job.yml"
  awk '/^        run: make box$/ {print "        continue-on-error: true"} 1' "$DEPLOY_WF" >"$WORK/dp-continue-step.yml"
  refuses "a deploy step that may fail and go on is refused" "continue-on-error" deploy_guards "$WORK/dp-continue-step.yml"
  sed 's/^    needs: \[gate\]$/    needs: []/' "$DEPLOY_WF" >"$WORK/dp-needs.yml"
  refuses "a deploy that does not wait for the gate is refused (row 34)" "needs: [gate]" deploy_guards "$WORK/dp-needs.yml"
  sed "s/^    if: needs.gate.outputs.env != ''\$/    if: always()/" "$DEPLOY_WF" >"$WORK/dp-if.yml"
  refuses "a deploy that runs whatever the gate said is refused" "if: needs.gate.outputs.env != ''" deploy_guards "$WORK/dp-if.yml"
  sed 's/^      group: .*$/      group: ridge-per-run/' "$DEPLOY_WF" >"$WORK/dp-group.yml"
  refuses "a deploy whose concurrency group is not its environment's is refused" 'group: ${{ needs.gate.outputs.env }}' deploy_guards "$WORK/dp-group.yml"
  sed '/^    environment: /d' "$DEPLOY_WF" >"$WORK/dp-env.yml"
  refuses "a deploy outside the gate's environment is refused" 'environment: ${{ needs.gate.outputs.env }}' deploy_guards "$WORK/dp-env.yml"
  sed '/^        run: bash ops\/night.sh "\$DEPLOY_ENV" start$/d' "$DEPLOY_WF" >"$WORK/dp-nonight.yml"
  refuses "  a deploy that never starts a sleeping box before the release is refused (case 18)" "ops/night.sh <env> start" deploy_guards "$WORK/dp-nonight.yml"
  sed -e 's#run: bash ops/night.sh "\$DEPLOY_ENV" start#run: bash ops/TMP.sh#' -e 's#run: bash ops/release.sh "\$DEPLOY_ENV"#run: bash ops/night.sh "$DEPLOY_ENV" start#' -e 's#run: bash ops/TMP.sh#run: bash ops/release.sh "$DEPLOY_ENV"#' "$DEPLOY_WF" >"$WORK/dp-nightlate.yml"
  refuses "  a deploy that starts the box after the release is refused (case 18)" "ops/night.sh <env> start" deploy_guards "$WORK/dp-nightlate.yml"
  sed 's/aws-region: \${{ needs.gate.outputs.region }}/aws-region: eu-west-1/' "$DEPLOY_WF" >"$WORK/dp-region.yml"
  refuses "a deploy whose Region is not the gate's is refused" "aws-region: \${{ needs.gate.outputs.region }}" deploy_guards "$WORK/dp-region.yml"
  sed "s/^        if: \${{ !env.ACT && steps.release.outputs.superseded != 'true' }}\$/        if: \${{ !env.ACT }}/" "$DEPLOY_WF" >"$WORK/dp-after.yml"
  refuses "  a ship and a check that go on after a superseded release are refused (row 28)" "skip after a superseded release" deploy_guards "$WORK/dp-after.yml"
  # the ship's step moved before the release: swap the two run lines
  sed -e 's#run: bash ops/release.sh "\$DEPLOY_ENV"#run: bash ops/TMP.sh#' -e 's#run: bash ops/app.sh "\$DEPLOY_ENV"#run: bash ops/release.sh "$DEPLOY_ENV"#' -e 's#run: bash ops/TMP.sh#run: bash ops/app.sh "$DEPLOY_ENV"#' "$DEPLOY_WF" >"$WORK/dp-order.yml"
  refuses "  an app.sh that runs before the release is refused (row 28)" "release.sh, then app.sh, then check.sh" deploy_guards "$WORK/dp-order.yml"
  sed 's#^        run: bash ops/check.sh "\$DEPLOY_ENV"$#        run: bash ops/check.sh "$DEPLOY_ENV" --reads-only#' "$DEPLOY_WF" >"$WORK/dp-readsonly.yml"
  refuses "  a deploy whose check passes --reads-only, so no save is proved, is refused (case 10)" "with no flag" deploy_guards "$WORK/dp-readsonly.yml"
  sed 's#^        id: release$#        id: released#' "$DEPLOY_WF" >"$WORK/dp-id.yml"
  refuses "  a release step the later steps cannot read is refused" "id: release" deploy_guards "$WORK/dp-id.yml"
  awk '/Build the BFF.s bundle and the UI/ {skip = 1} skip && /^      # The arm64 binary/ {skip = 0} !skip' "$DEPLOY_WF" >"$WORK/dp-nobuild.yml"
  refuses "  an app that is not built before the role is taken is refused" "the app's build before the role" deploy_guards "$WORK/dp-nobuild.yml"
  sed '/^          CREDO_BUILD: \${{ github.sha }}$/d' "$DEPLOY_WF" >"$WORK/dp-nostamp.yml"
  refuses "  a build step that does not stamp the commit is refused (row 39)" "CREDO_BUILD: github.sha in the env of the build step" deploy_guards "$WORK/dp-nostamp.yml"
  sed 's/^      actions: read$/      actions: write/' "$DEPLOY_WF" >"$WORK/dp-gate-write.yml"
  refuses "  a gate that writes is refused" "actions: read alone" deploy_guards "$WORK/dp-gate-write.yml"
  awk '$0 == "  gate:" {print; print "    environment: ridge"; next} 1' "$DEPLOY_WF" >"$WORK/dp-gate-env.yml"
  refuses "  a gate in an environment is refused" "no environment" deploy_guards "$WORK/dp-gate-env.yml"
  awk '$0 == "  gate:" {print; print "    env:"; print "      X: ${{ secrets.AWS_ROLE_ARN }}"; next} 1' "$DEPLOY_WF" >"$WORK/dp-gate-secret.yml"
  refuses "  a gate that reads a secret is refused" "three secrets read, all in the deploy job" deploy_guards "$WORK/dp-gate-secret.yml"
  sed 's#^        run: bash ops/deploy-gate.sh$#        run: bash ops/deploy-gate.sh ${{ github.ref }}#' "$DEPLOY_WF" >"$WORK/dp-gate-expr.yml"
  refuses "  a ref written into a script is refused" "no expression inside a run block" deploy_guards "$WORK/dp-gate-expr.yml"
  { cat "$DEPLOY_WF"; printf '  other:\n    runs-on: ubuntu-24.04\n    steps:\n      - run: "true"\n'; } >"$WORK/dp-third.yml"
  refuses "  a third job is refused" "gate and deploy alone" deploy_guards "$WORK/dp-third.yml"
}

# ci_deploys_nothing <ci.yml>: the checks alone. No job deploy, no environment, role or secret; and no job or step that a run
# ends green without, since the gate takes ci's green for every check of the commit.
ci_deploys_nothing() {
  tojson "$1" >"$WORK/ci-nodeploy.json"
  must "$WORK/ci-nodeploy.json" "ci.yml holds a job deploy" '.jobs | has("deploy") | not'
  must "$WORK/ci-nodeploy.json" "a ci.yml job names an environment" '[.jobs[] | has("environment")] | any | not'
  [ "$(grep -v '^ *#' "$1" | grep -c 'id-token' || true)" = 0 ] || die "ci.yml asks for an id-token"
  [ "$(grep -v '^ *#' "$1" | grep -c 'secrets\.' || true)" = 0 ] || die "ci.yml reads a secret"
  must "$WORK/ci-nodeploy.json" "a ci.yml job has an if or a continue-on-error of its own" '[.jobs[] | has("if") or has("continue-on-error")] | any | not'
  must "$WORK/ci-nodeploy.json" "a ci.yml step may fail and go on" '[.jobs[].steps[] | has("continue-on-error")] | any | not'
}
passes "ci.yml deploys nothing: no job deploy, environment, id-token or secret, and every job of it runs" ci_deploys_nothing "$WORKFLOW"
{ cat "$WORKFLOW"; printf '  deploy:\n    runs-on: ubuntu-24.04\n    steps:\n      - run: "true"\n'; } >"$WORK/ci-deployjob.yml"
refuses "  a deploy job put back is refused" "holds a job deploy" ci_deploys_nothing "$WORK/ci-deployjob.yml"
awk '$0 == "  ops:" {print; print "    environment: ridge"; next} 1' "$WORKFLOW" >"$WORK/ci-envput.yml"
refuses "  an environment put back is refused" "names an environment" ci_deploys_nothing "$WORK/ci-envput.yml"
awk '$0 == "permissions:" {print; print "  id-token: write"; next} 1' "$WORKFLOW" >"$WORK/ci-oidc.yml"
refuses "  an id-token put back is refused" "asks for an id-token" ci_deploys_nothing "$WORK/ci-oidc.yml"
# shellcheck disable=SC2016 # literal workflow expression
awk '$0 == "env:" {print; print "  ROLE: ${{ secrets.AWS_ROLE_ARN }}"; next} 1' "$WORKFLOW" >"$WORK/ci-secret.yml"
refuses "  a secret put back is refused" "reads a secret" ci_deploys_nothing "$WORK/ci-secret.yml"
awk '$0 == "  audit:" {print; print "    if: false"; next} 1' "$WORKFLOW" >"$WORK/ci-jobif.yml"
refuses "  a job that a green run can skip is refused" "an if or a continue-on-error" ci_deploys_nothing "$WORK/ci-jobif.yml"
awk '/^        run: make check$/ {print "        continue-on-error: true"} 1' "$WORKFLOW" >"$WORK/ci-stepcont.yml"
refuses "  a step that may fail and go on is refused" "may fail and go on" ci_deploys_nothing "$WORK/ci-stepcont.yml"

# app_guards <workflow>: row 34, the app's gate in CI, and row 24's half: the bundle under Node 24. One job a package
# (every package pnpm-workspace.yaml lists, so none is dropped), each running that package's own check under a
# 15-minute cap, 28 for `app-visual` alone (it ran to 14.8 minutes and was stopped at 15 on a loaded runner; the scripts' and
# ui's tests run in their shards, under 28, and `app-scripts` and `app-ui` only merge them), and the job `app`, which the
# deploy waits on, needing every one of them with no `if` of its own.
job_block() { awk -v j="$2" '$0 == "  " j ":" {f = 1; next} f && /^  [A-Za-z0-9_-]+:/ {exit} f' "$1"; }
app_guards() {
  local pkgs p block missing='' want_needs='' n24 n26 chk have
  pkgs=$(sed -n 's/^  - //p' "$REPO_DIR/pnpm-workspace.yaml")
  [ -n "$pkgs" ] || die "no package could be read from pnpm-workspace.yaml"
  for p in $pkgs; do
    want_needs="${want_needs}${want_needs:+, }app-$p"
    block=$(job_block "$1" "app-$p")
    if [ -z "$block" ]; then missing="${missing}[no job app-$p] "; continue; fi
    need() { grep -qxF -- "$1" <<<"$block" || missing="${missing}[app-$p: $1] "; }
    # The scripts' and ui's gates are split (split_guards below): app-scripts and app-ui are the jobs that merge the shards' coverage.
    if [ "$p" = scripts ] || [ "$p" = ui ]; then
      need "        run: pnpm exec vitest --merge-reports --coverage"
    else
      need "        run: pnpm --filter @credo/$p --fail-if-no-match check"
    fi
    case "$p" in visual) need "    timeout-minutes: 28" ;; *) need "    timeout-minutes: 15" ;; esac
    need "          node-version-file: .node-version"
    need "    runs-on: ubuntu-24.04"
    need "        run: pnpm install --frozen-lockfile"
    grep -q '^    if:' <<<"$block" && missing="${missing}[app-$p: no if of its own] "
    # A step-level if or shell could skip the gate step or change how its exit is read, and the job would still be green;
    # the key may sit after the name (eight spaces) or be the step's first (`- if:`, six spaces and a dash).
    grep -qE '^      (- |  )(if|shell):' <<<"$block" && missing="${missing}[app-$p: no step-level if or shell] "
    # Go only where a test builds the real service (bff/tests/build.ts, reached by the BFF's route tests and the scripts' stack
    # tests, which run in scripts-shard, not in app-scripts, where the shards are only merged; ui's shards build none).
    if [ "$p" = bff ]; then
      grep -qxF -- "          go-version-file: services/c-storage/go.mod" <<<"$block" || missing="${missing}[app-$p: Go, since its tests build c-storage] "
    else
      grep -q 'setup-go' <<<"$block" && missing="${missing}[app-$p: no Go, none of its tests builds a service] "
    fi
    grep -q 'continue-on-error' <<<"$block" && missing="${missing}[app-$p: no continue-on-error] "
    if [ "$p" = bff ]; then
      need "          node-version: 24"
      # shellcheck disable=SC2016 # the workflow's literal text
      grep -qF 'BUNDLE_NODE=$(command -v node)' <<<"$block" || missing="${missing}[the runtime's Node named in BUNDLE_NODE] "
      # Node 24 is named before Node 26 is set up, so the check runs under 26 and the bundle under 24.
      n24=$(grep -n 'node-version: 24' <<<"$block" | head -n 1 | cut -d: -f1)
      n26=$(grep -n 'node-version-file: .node-version' <<<"$block" | head -n 1 | cut -d: -f1)
      chk=$(grep -n 'run: pnpm --filter @credo/bff --fail-if-no-match check' <<<"$block" | head -n 1 | cut -d: -f1)
      [ -n "$n24" ] && [ -n "$n26" ] && [ -n "$chk" ] && [ "$n24" -lt "$n26" ] && [ "$n26" -lt "$chk" ] || missing="${missing}[Node 24, then Node 26, then the BFF's check] "
    fi
  done
  have=$(grep -cE '^  app-[A-Za-z0-9_-]+:$' "$1" || true)
  [ "$have" = "$(wc -w <<<"$pkgs" | tr -d ' ')" ] || missing="${missing}[$have app-* jobs, one a package expected] "
  block=$(job_block "$1" app)
  [ -n "$block" ] || die "no app job"
  grep -qxF -- "    needs: [$want_needs]" <<<"$block" || missing="${missing}[app: needs: [$want_needs]] "
  grep -q '^    if:' <<<"$block" && missing="${missing}[app: no if of its own, so a failed or skipped need leaves it skipped] "
  grep -q 'continue-on-error' <<<"$block" && missing="${missing}[app: no continue-on-error] "
  [ -z "$missing" ] || die "the app jobs lack: $missing"
}
passes "the app gate is one job a package, each with its own check and a 15-minute cap, 28 for visual, which ran to 14.8 minutes (the scripts' and ui's tests in shards under 28, their jobs here only merging), and the job app waits on all (rows 34 and 24)" app_guards "$WORKFLOW"
sed 's#^        run: pnpm --filter @credo/bff --fail-if-no-match check$#        run: pnpm --filter @credo/bff lint#' "$WORKFLOW" >"$WORK/wf-nocheck.yml"
refuses "  a package job that does not run its package's check is refused" "app-bff: " app_guards "$WORK/wf-nocheck.yml"
sed 's#^        run: pnpm exec vitest --merge-reports --coverage$#        run: pnpm exec vitest --merge-reports#' "$WORKFLOW" >"$WORK/wf-nomergecov.yml"
refuses "  an app-scripts job that merges the shards without their coverage is refused" "app-scripts: " app_guards "$WORK/wf-nomergecov.yml"
refuses "  an app-ui job that merges the shards without their coverage is refused" "app-ui: " app_guards "$WORK/wf-nomergecov.yml"
sed 's#^          node-version: 24$#          node-version: 26#' "$WORKFLOW" >"$WORK/wf-no24.yml"
refuses "  an app-bff job that never names Node 24 is refused" "node-version: 24" app_guards "$WORK/wf-no24.yml"
# shellcheck disable=SC2016 # the workflow's literal text
sed 's#BUNDLE_NODE=\$(command -v node)#BUNDLE=\$(command -v node)#' "$WORKFLOW" >"$WORK/wf-nobn.yml"
refuses "  and one that does not hand it to the bundle's test" "BUNDLE_NODE" app_guards "$WORK/wf-nobn.yml"
sed '/^  app:$/,/^    needs:/s#^\(    needs: \[.*\), app-walk\]$#\1]#' "$WORKFLOW" >"$WORK/wf-appneeds.yml"
refuses "  an app job that does not wait on every package job is refused" "app: needs: [app-bff" app_guards "$WORK/wf-appneeds.yml"
awk '$0 == "  app:" {print; print "    if: always()"; next} 1' "$WORKFLOW" >"$WORK/wf-appalways.yml"
refuses "  an app job with an if of its own (always() would let the deploy start over a red package) is refused" "app: no if of its own" app_guards "$WORK/wf-appalways.yml"
awk '$0 == "  app-ui:" {skip = 1; next} skip && /^  [A-Za-z_-]+:/ {skip = 0} !skip' "$WORKFLOW" >"$WORK/wf-nopkg.yml"
refuses "  a package with no job (a dropped package) is refused" "no job app-ui" app_guards "$WORK/wf-nopkg.yml"
awk '$0 == "  app-visual:" {f = 1} f && $0 == "    timeout-minutes: 28" {print "    timeout-minutes: 90"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-cap.yml"
refuses "  a package job with another cap than its own is refused (app-visual's 28 raised to 90)" "app-visual:     timeout-minutes: 28" app_guards "$WORK/wf-cap.yml"
awk '$0 == "  app-ui:" {f = 1} f && $0 == "    timeout-minutes: 15" {print "    timeout-minutes: 28"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-uicap.yml"
refuses "  the ui merge job given the 28 minutes it no longer needs is refused (the tests run in the shards)" "app-ui:     timeout-minutes: 15" app_guards "$WORK/wf-uicap.yml"
awk '$0 == "  app-shared:" {f = 1} f && $0 == "    timeout-minutes: 15" {print "    timeout-minutes: 28"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-cap15.yml"
refuses "  a package job that keeps 15 minutes, given 28, is refused (app-shared)" "app-shared:     timeout-minutes: 15" app_guards "$WORK/wf-cap15.yml"
awk '$0 == "  app-walk:" {f = 1} f && $0 == "    runs-on: ubuntu-24.04" {print; print "    continue-on-error: true"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-cont.yml"
refuses "  a package job that may fail and go on is refused" "app-walk: no continue-on-error" app_guards "$WORK/wf-cont.yml"
awk '$0 == "  app-visual:" {f = 1} f && /^      - name: Gate visual$/ {print; print "        if: always()"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-stepif.yml"
refuses "  a gate step with an if of its own is refused" "app-visual: no step-level if or shell" app_guards "$WORK/wf-stepif.yml"
awk '$0 == "  app-shared:" {f = 1} f && /^      - name: Gate shared$/ {print; print "        shell: bash {0}"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-shell.yml"
refuses "  a gate step with a shell of its own is refused" "app-shared: no step-level if or shell" app_guards "$WORK/wf-shell.yml"
awk '$0 == "  app-walk:" {f = 1} f && /^      - name: Gate walk$/ {print "      - if: always()"; print "        name: Gate walk"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-stepif1.yml"
refuses "  a gate step whose first key is an if is refused" "app-walk: no step-level if or shell" app_guards "$WORK/wf-stepif1.yml"
awk '$0 == "  app-shared:" {f = 1} f && /^      - name: Gate shared$/ {print "      - shell: bash {0}"; print "        name: Gate shared"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-shell1.yml"
refuses "  a gate step whose first key is a shell is refused" "app-shared: no step-level if or shell" app_guards "$WORK/wf-shell1.yml"
awk '$0 == "  app-ui:" {f = 1} f && /^      - uses: actions\/setup-node/ && !d {print "      - uses: actions/setup-go@b7ad1dad31e06c5925ef5d2fc7ad053ef454303e # v7.0.0"; print "        with:"; print "          go-version-file: services/c-storage/go.mod"; d = 1} 1' "$WORKFLOW" >"$WORK/wf-ugo.yml"
refuses "  a job that does not build a service but sets up Go is refused" "app-ui: no Go" app_guards "$WORK/wf-ugo.yml"
# split_guards <workflow> <package>: a package's gate in three kinds of job (piece 140 for scripts, ui-shard for ui; shard-reporter). Every
# stage of ops/gate.sh runs somewhere in CI: the tests in three shards, each its own runner, keeping a blob; typecheck, eslint,
# prettier and knip once; and app-<package>, which waits on both, merges the blobs with coverage (the package's 100 %
# thresholds, switched off in a shard by SCRIPTS_SHARD or UI_SHARD, are checked there). Go sits in the scripts' shards, where
# the stack tests build c-storage; ui's tests build no service, so no job of ui's has Go. A shard names three reporters (default, blob, github-actions) and its own cap: scripts 28, ui 25. The ops job's 20-minute cap is read once, with scripts.
split_guards() {
  local missing='' b pkg="$2" flag jb cap
  flag="$(tr '[:lower:]' '[:upper:]' <<<"$pkg")_SHARD"
  b=$(job_block "$1" "$pkg-shard")
  [ -n "$b" ] || die "no job $pkg-shard"
  # shellcheck disable=SC2016 # the workflow's literal text
  grep -qxF -- "        shard: [1, 2, 3]" <<<"$b" || missing="${missing}[three shards] "
  # shellcheck disable=SC2016 # the workflow's literal text
  grep -qxF -- '        run: pnpm exec vitest run --coverage --reporter=default --reporter=blob --reporter=github-actions --shard=${{ matrix.shard }}/3' <<<"$b" || missing="${missing}[the shard's run] "
  # a named reporter list replaces vitest's own, which adds github-actions on GitHub: without it a red shard's summary names no test (run 50720081189)
  grep -qF -- ' --reporter=github-actions ' <<<"$b" || missing="${missing}[a shard's github-actions reporter] "
  # shellcheck disable=SC2016 # the workflow's literal text
  grep -qxF -- "          $flag: \${{ matrix.shard }}" <<<"$b" || missing="${missing}[$flag in a shard] "
  if [ "$pkg" = scripts ]; then
    grep -qxF -- "          go-version-file: services/c-storage/go.mod" <<<"$b" || missing="${missing}[Go in a shard] "
  fi
  grep -qxF -- "          include-hidden-files: true" <<<"$b" || missing="${missing}[the blob's hidden folder kept] "
  # each shard's own cap: three times its longest run, the scripts' 28 and ui's 25
  cap=28; [ "$pkg" = ui ] && cap=25
  grep -qxF -- "    timeout-minutes: $cap" <<<"$b" || missing="${missing}[a shard's $cap-minute cap] "
  b=$(job_block "$1" "$pkg-stages")
  [ -n "$b" ] || die "no job $pkg-stages"
  grep -qxF -- "        run: pnpm --filter @credo/$pkg run typecheck" <<<"$b" || missing="${missing}[stages: typecheck] "
  grep -qxF -- "        run: pnpm exec eslint ." <<<"$b" || missing="${missing}[stages: eslint] "
  # the Eslint step alone has the larger heap, as ops/gate.sh gives it: the tree outgrew Node's default
  [ "$(awk -v heap="$GATE_HEAP" '/^      - name: /{s=$0} $0 == "          NODE_OPTIONS: " heap {print s}' <<<"$b")" = "      - name: Eslint" ] || missing="${missing}[stages: eslint's heap, the gate's] "
  [ "$(grep -c 'NODE_OPTIONS' <<<"$b")" = 1 ] || missing="${missing}[stages: NODE_OPTIONS on eslint alone] "
  grep -qxF -- "        run: pnpm exec prettier --check ." <<<"$b" || missing="${missing}[stages: prettier] "
  grep -qxF -- "        run: pnpm exec knip" <<<"$b" || missing="${missing}[stages: knip] "
  b=$(job_block "$1" "app-$pkg")
  grep -qxF -- "    needs: [$pkg-shard, $pkg-stages]" <<<"$b" || missing="${missing}[app-$pkg: needs both] "
  grep -qxF -- "          merge-multiple: true" <<<"$b" || missing="${missing}[app-$pkg: the blobs together] "
  grep -q "$flag" <<<"$b" && missing="${missing}[app-$pkg: no $flag, it holds the thresholds] "
  # The flag switches the thresholds off, so it stands once in the whole file: the shard's env line (a copy in the workflow's
  # env or any other job reaches the merge, or a stage, and the thresholds are lost). Comment lines do not count.
  [ "$(grep -v '^ *#' "$1" | grep -c "$flag")" = 1 ] || missing="${missing}[$flag anywhere but the shard's env line] "
  # What the old single job's guard refused (app_guards): a job or step that can lose a red. The shard's steps carry no if;
  # the stages' carry exactly the three `!cancelled()` lines; neither job has a step-level shell, a job-level if or continue-on-error.
  for jb in "$pkg-shard" "$pkg-stages"; do
    b=$(job_block "$1" "$jb")
    grep -q 'continue-on-error' <<<"$b" && missing="${missing}[$jb: no continue-on-error] "
    grep -qE '^    if:' <<<"$b" && missing="${missing}[$jb: no if of its own] "
    grep -qE '^      - shell:|^        shell:' <<<"$b" && missing="${missing}[$jb: no step-level shell] "
    # ui's jobs build no service: no Go in any of the three.
    if [ "$pkg" = ui ]; then grep -q 'setup-go' <<<"$b" && missing="${missing}[$jb: no Go, none of ui's tests builds a service] "; fi
  done
  b=$(job_block "$1" "$pkg-shard")
  grep -qE '^      - if:|^        if:' <<<"$b" && missing="${missing}[$pkg-shard: no step-level if] "
  b=$(job_block "$1" "$pkg-stages")
  # shellcheck disable=SC2016 # the workflow's literal text
  [ "$(grep -cxF -- '        if: ${{ !cancelled() }}' <<<"$b")" = 3 ] || missing="${missing}[$pkg-stages: exactly three !cancelled() ifs] "
  [ "$(grep -cE '^      - if:|^        if:' <<<"$b")" = 3 ] || missing="${missing}[$pkg-stages: no other step-level if] "
  grep -qxF -- "    timeout-minutes: 15" <<<"$b" || missing="${missing}[$pkg-stages: a 15-minute cap] "
  if [ "$pkg" = ui ]; then b=$(job_block "$1" "app-ui"); grep -q 'setup-go' <<<"$b" && missing="${missing}[app-ui: no Go, none of ui's tests builds a service] "; fi
  if [ "$pkg" = scripts ]; then
    b=$(job_block "$1" ops)
    grep -qxF -- "    timeout-minutes: 20" <<<"$b" || missing="${missing}[ops: a 20-minute cap] "
  fi
  [ -z "$missing" ] || die "the $pkg gate lacks: $missing"
}
passes "the scripts' gate is three shards (three reporters, a 28-minute cap), the four other stages once, and the merge that holds the thresholds (piece 140)" split_guards "$WORKFLOW" scripts
passes "ui's gate is three shards without Go (three reporters, a 25-minute cap), the four other stages once, and the merge that holds the thresholds (ui-shard)" split_guards "$WORKFLOW" ui
sed 's#shard: \[1, 2, 3\]#shard: [1, 2]#' "$WORKFLOW" >"$WORK/wf-2shards.yml"
refuses "  a scripts gate with two shards, the third third of the files run nowhere, is refused" "three shards" split_guards "$WORK/wf-2shards.yml" scripts
sed "/^          NODE_OPTIONS: $HEAP_RE\$/d" "$WORKFLOW" >"$WORK/wf-noheap.yml"
refuses "  a scripts gate whose eslint step lacks the gate's heap is refused" "eslint's heap, the gate's" split_guards "$WORK/wf-noheap.yml" scripts
sed "s/^\(          NODE_OPTIONS: --max-old-space-size=\)[0-9]*\$/\1$(( ${GATE_HEAP#*=} + 1 ))/" "$WORKFLOW" >"$WORK/wf-otherheap.yml"
refuses "  and one whose heap is not the gate's is refused" "eslint's heap, the gate's" split_guards "$WORK/wf-otherheap.yml" scripts
sed 's#^        run: pnpm exec knip$#        run: true#' "$WORKFLOW" >"$WORK/wf-noknip.yml"
refuses "  a scripts gate whose stages job drops knip is refused" "stages: knip" split_guards "$WORK/wf-noknip.yml" scripts
sed 's#^    needs: \[scripts-shard, scripts-stages\]$#    needs: [scripts-shard]#' "$WORKFLOW" >"$WORK/wf-oneneed.yml"
refuses "  a merge job that does not wait on the stages job is refused" "app-scripts: needs both" split_guards "$WORK/wf-oneneed.yml" scripts
awk '$0 == "  scripts-shard:" {f = 1} f && /uses: actions\/setup-go/ {skip = 4} skip > 0 {skip--; next} 1' "$WORKFLOW" >"$WORK/wf-nogo.yml"
refuses "  the scripts' shards without Go are refused" "Go in a shard" split_guards "$WORK/wf-nogo.yml" scripts
awk '/^  VITEST_MAX_WORKERS: 2$/ {print; print "  SCRIPTS_SHARD: 1"; next} 1' "$WORKFLOW" >"$WORK/wf-envflag.yml"
refuses "  the shard flag in the workflow's env, where the merge would turn its thresholds off, is refused" "SCRIPTS_SHARD anywhere but" split_guards "$WORK/wf-envflag.yml" scripts
awk '$0 == "  app-scripts:" {f = 1} f && /^    timeout-minutes: 15$/ {print; print "    env:"; print "      SCRIPTS_SHARD: 1"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-mergeflag.yml"
refuses "  the shard flag in the merge job is refused" "app-scripts: no SCRIPTS_SHARD" split_guards "$WORK/wf-mergeflag.yml" scripts
awk '$0 == "  scripts-stages:" {f = 1} f && /^      - name: Typecheck$/ {print; print "        continue-on-error: true"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-stcont.yml"
refuses "  a typecheck step that may fail and go on is refused" "scripts-stages: no continue-on-error" split_guards "$WORK/wf-stcont.yml" scripts
# shellcheck disable=SC2016 # the workflow's literal text
sed 's#^        if: ${{ !cancelled() }}$#        if: false#' "$WORKFLOW" >"$WORK/wf-stif.yml"
refuses "  a stage whose if is false is refused" "exactly three !cancelled() ifs" split_guards "$WORK/wf-stif.yml" scripts
awk '$0 == "  scripts-stages:" {f = 1} f && /^    runs-on: ubuntu-24.04$/ {print; print "    continue-on-error: true"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-stjob.yml"
refuses "  a stages job that may fail and go on is refused" "scripts-stages: no continue-on-error" split_guards "$WORK/wf-stjob.yml" scripts
awk '$0 == "  scripts-shard:" {f = 1} f && /^      - name: Test shard$/ {print; print "        if: always()"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-shif.yml"
refuses "  a shard's test step with an if of its own is refused" "scripts-shard: no step-level if" split_guards "$WORK/wf-shif.yml" scripts
awk '$0 == "  scripts-shard:" {f = 1} f && /^      - name: Test shard$/ {print "      - shell: bash {0}"; print "        name: Test shard"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-shsh.yml"
refuses "  a shard step whose first key is a shell is refused" "scripts-shard: no step-level shell" split_guards "$WORK/wf-shsh.yml" scripts
awk '$0 == "  scripts-shard:" {f = 1} f && $0 == "    timeout-minutes: 28" {print "    timeout-minutes: 40"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-shcap.yml"
refuses "  a scripts shard with another cap than 28 minutes is refused" "a shard's 28-minute cap" split_guards "$WORK/wf-shcap.yml" scripts
sed 's# --reporter=github-actions --shard=# --shard=#' "$WORKFLOW" >"$WORK/wf-noreporter.yml"
refuses "  a scripts shard run without the github-actions reporter, whose red shard names no test, is refused" "a shard's github-actions reporter" split_guards "$WORK/wf-noreporter.yml" scripts
awk '$0 == "  scripts-stages:" {f = 1} f && $0 == "    timeout-minutes: 15" {print "    timeout-minutes: 40"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-stcap.yml"
refuses "  a stages job with another cap than 15 minutes is refused" "scripts-stages: a 15-minute cap" split_guards "$WORK/wf-stcap.yml" scripts
awk '$0 == "  ops:" {f = 1} f && $0 == "    timeout-minutes: 20" {print "    timeout-minutes: 10"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-opscap.yml"
refuses "  an ops job with another cap than 20 minutes is refused" "ops: a 20-minute cap" split_guards "$WORK/wf-opscap.yml" scripts
sed 's#shard: \[1, 2, 3\]#shard: [1, 2]#' "$WORKFLOW" >"$WORK/wf-ui-2shards.yml"
refuses "  a ui gate with two shards, the third third of the files run nowhere, is refused" "three shards" split_guards "$WORK/wf-ui-2shards.yml" ui
sed "/^          NODE_OPTIONS: $HEAP_RE\$/d" "$WORKFLOW" >"$WORK/wf-ui-noheap.yml"
refuses "  a ui gate whose eslint step lacks the gate's heap is refused" "eslint's heap, the gate's" split_guards "$WORK/wf-ui-noheap.yml" ui
sed "s/^\(          NODE_OPTIONS: --max-old-space-size=\)[0-9]*\$/\1$(( ${GATE_HEAP#*=} + 1 ))/" "$WORKFLOW" >"$WORK/wf-ui-otherheap.yml"
refuses "  and one whose heap is not the gate's is refused" "eslint's heap, the gate's" split_guards "$WORK/wf-ui-otherheap.yml" ui
sed 's#^        run: pnpm exec knip$#        run: true#' "$WORKFLOW" >"$WORK/wf-ui-noknip.yml"
refuses "  a ui gate whose stages job drops knip is refused" "stages: knip" split_guards "$WORK/wf-ui-noknip.yml" ui
sed 's#^    needs: \[ui-shard, ui-stages\]$#    needs: [ui-shard]#' "$WORKFLOW" >"$WORK/wf-ui-oneneed.yml"
refuses "  a merge job that does not wait on the stages job is refused" "app-ui: needs both" split_guards "$WORK/wf-ui-oneneed.yml" ui
awk '/^  VITEST_MAX_WORKERS: 2$/ {print; print "  UI_SHARD: 1"; next} 1' "$WORKFLOW" >"$WORK/wf-ui-envflag.yml"
refuses "  the shard flag in the workflow's env, where the merge would turn its thresholds off, is refused" "UI_SHARD anywhere but" split_guards "$WORK/wf-ui-envflag.yml" ui
awk '$0 == "  app-ui:" {f = 1} f && /^    timeout-minutes: 15$/ {print; print "    env:"; print "      UI_SHARD: 1"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-ui-mergeflag.yml"
refuses "  the shard flag in the merge job is refused" "app-ui: no UI_SHARD" split_guards "$WORK/wf-ui-mergeflag.yml" ui
awk '$0 == "  ui-stages:" {f = 1} f && /^      - name: Typecheck$/ {print; print "        continue-on-error: true"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-ui-stcont.yml"
refuses "  a typecheck step that may fail and go on is refused" "ui-stages: no continue-on-error" split_guards "$WORK/wf-ui-stcont.yml" ui
# shellcheck disable=SC2016 # the workflow's literal text
sed 's#^        if: ${{ !cancelled() }}$#        if: false#' "$WORKFLOW" >"$WORK/wf-ui-stif.yml"
refuses "  a stage whose if is false is refused" "exactly three !cancelled() ifs" split_guards "$WORK/wf-ui-stif.yml" ui
awk '$0 == "  ui-stages:" {f = 1} f && /^    runs-on: ubuntu-24.04$/ {print; print "    continue-on-error: true"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-ui-stjob.yml"
refuses "  a stages job that may fail and go on is refused" "ui-stages: no continue-on-error" split_guards "$WORK/wf-ui-stjob.yml" ui
awk '$0 == "  ui-shard:" {f = 1} f && /^      - name: Test shard$/ {print; print "        if: always()"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-ui-shif.yml"
refuses "  a shard's test step with an if of its own is refused" "ui-shard: no step-level if" split_guards "$WORK/wf-ui-shif.yml" ui
awk '$0 == "  ui-shard:" {f = 1} f && /^      - name: Test shard$/ {print "      - shell: bash {0}"; print "        name: Test shard"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-ui-shsh.yml"
refuses "  a shard step whose first key is a shell is refused" "ui-shard: no step-level shell" split_guards "$WORK/wf-ui-shsh.yml" ui
awk '$0 == "  ui-shard:" {f = 1} f && $0 == "    timeout-minutes: 25" {print "    timeout-minutes: 40"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-ui-shcap.yml"
refuses "  a ui shard with another cap than 25 minutes is refused" "a shard's 25-minute cap" split_guards "$WORK/wf-ui-shcap.yml" ui
awk '$0 == "  ui-shard:" {f = 1} f && $0 == "    timeout-minutes: 25" {print "    timeout-minutes: 28"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-ui-shcap28.yml"
refuses "  a ui shard left at the scripts' 28 minutes is refused" "a shard's 25-minute cap" split_guards "$WORK/wf-ui-shcap28.yml" ui
sed 's# --reporter=github-actions --shard=# --shard=#' "$WORKFLOW" >"$WORK/wf-ui-noreporter.yml"
refuses "  a ui shard run without the github-actions reporter, whose red shard names no test, is refused" "a shard's github-actions reporter" split_guards "$WORK/wf-ui-noreporter.yml" ui
awk '$0 == "  ui-stages:" {f = 1} f && $0 == "    timeout-minutes: 15" {print "    timeout-minutes: 40"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-ui-stcap.yml"
refuses "  a stages job with another cap than 15 minutes is refused" "ui-stages: a 15-minute cap" split_guards "$WORK/wf-ui-stcap.yml" ui
awk '$0 == "  ui-shard:" {f = 1} f && /^      - uses: actions\/setup-node/ && !d {print "      - uses: actions/setup-go@b7ad1dad31e06c5925ef5d2fc7ad053ef454303e # v7.0.0"; print "        with:"; print "          go-version-file: services/c-storage/go.mod"; d = 1} 1' "$WORKFLOW" >"$WORK/wf-ui-shgo.yml"
refuses "  a ui shard that sets up Go is refused" "ui-shard: no Go" split_guards "$WORK/wf-ui-shgo.yml" ui
awk '$0 == "  ui-stages:" {f = 1} f && /^      - uses: actions\/setup-node/ && !d {print "      - uses: actions/setup-go@b7ad1dad31e06c5925ef5d2fc7ad053ef454303e # v7.0.0"; print "        with:"; print "          go-version-file: services/c-storage/go.mod"; d = 1} 1' "$WORKFLOW" >"$WORK/wf-ui-stgo.yml"
refuses "  a ui stages job that sets up Go is refused" "ui-stages: no Go" split_guards "$WORK/wf-ui-stgo.yml" ui
sed 's# --fail-if-no-match check$# check#' "$WORKFLOW" >"$WORK/wf-nofail.yml"
refuses "  a package job without --fail-if-no-match is refused" "--fail-if-no-match check" app_guards "$WORK/wf-nofail.yml"
check "no DEBUG timing step is left in the workflow" 0 "$(grep -c 'DEBUG' "$WORKFLOW" || true)"

# cache_guards <workflow>: the human's rule that a download a run fetches again is cached and restored. In every job: the
# toolchain cache (Node from .node-version, Go from go.mod, the npm cache) comes before the setup actions it serves; a job
# that installs pnpm restores the store, keyed on the lock file with the older stores as fallback, between pnpm's install and the
# workspace's; every actions/cache is pinned by sha; none fails a job on a miss; no job names Node 26 but through .node-version.
# A job that holds a credential (an environment, an OIDC token or a secret) restores nothing: a cache entry is written by
# gate jobs on main, so what it restores would run beside the credential; its downloads stay as they were, and its setup-go
# keeps no cache of its own (`cache: false`).
want_pnpm=$(sed -n 's/^  "packageManager": "pnpm@\(.*\)",$/\1/p' "$REPO_DIR/package.json")
[ -n "$want_pnpm" ] || die "no packageManager read from package.json"
cache_guards() {
  local f=$1 js j block missing='' tl sn sg ni st ws cred bk bi
  js=$(awk '/^jobs:$/ {f = 1; next} f && /^  [A-Za-z0-9_-]+:$/ {sub(/:$/, "", $1); print $1}' "$f")
  for j in $js; do
    block=$(job_block "$f" "$j")
    grep -E '^ +node-version: ' <<<"$block" | grep -vxE ' +node-version: 24' >/dev/null && missing="${missing}[$j: Node named by number, not by .node-version] "
    grep -E 'uses: actions/cache' <<<"$block" | grep -vE 'uses: actions/cache@[0-9a-f]{40} # v[0-9.]+$' >/dev/null && missing="${missing}[$j: actions/cache not pinned by its full sha] "
    grep -qE '^ +(fail-on-cache-miss|lookup-only): ' <<<"$block" && missing="${missing}[$j: a cache miss must install, not fail] "
    cred=''
    grep -qE '^    environment:|^      id-token: write|secrets\.' <<<"$block" && cred=1
    if [ -n "$cred" ]; then
      grep -qE 'uses: actions/cache' <<<"$block" && missing="${missing}[$j: holds a credential, so no actions/cache] "
      grep -qE 'uses: actions/setup-go' <<<"$block" && { grep -qxF '          cache: false' <<<"$block" || missing="${missing}[$j: holds a credential, so setup-go needs cache: false] "; }
    fi
    sn=$(grep -nE 'uses: actions/setup-node' <<<"$block" | head -n 1 | cut -d: -f1)
    sg=$(grep -nE 'uses: actions/setup-go' <<<"$block" | head -n 1 | cut -d: -f1)
    tl=$(grep -nE '^          key: tools-' <<<"$block" | head -n 1 | cut -d: -f1)
    if [ -z "$cred" ] && { [ -n "$sn" ] || [ -n "$sg" ]; }; then
      [ -n "$tl" ] || { missing="${missing}[$j: no toolchain cache] "; continue; }
      [ -z "$sn" ] || [ "$tl" -lt "$sn" ] || missing="${missing}[$j: the toolchain cache comes after setup-node] "
      [ -z "$sg" ] || [ "$tl" -lt "$sg" ] || missing="${missing}[$j: the toolchain cache comes after setup-go] "
      # shellcheck disable=SC2016 # the workflow's literal text
      [ -z "$sn" ] || grep -qF 'node-${{ steps.pins.outputs.node }}' <<<"$(grep -E '^          key: tools-' <<<"$block")" || missing="${missing}[$j: the toolchain key lacks the Node version] "
      # shellcheck disable=SC2016 # the workflow's literal text
      [ -z "$sg" ] || grep -qF 'go-${{ steps.pins.outputs.go }}' <<<"$(grep -E '^          key: tools-' <<<"$block")" || missing="${missing}[$j: the toolchain key lacks the Go version] "
      # The Bruno CLI's version is in the key and on the install line: the key's copy is the install line's, or the entry names a version nobody installs.
      bk=$(grep -E '^          key: tools-' <<<"$block" | sed -n 's/.*-bruno-\([0-9.]*\)$/\1/p')
      bi=$(sed -n 's/.*npm install -g.* @usebruno\/cli@\([0-9.]*\)$/\1/p' <<<"$block")
      [ "$bk" = "$bi" ] || missing="${missing}[$j: the toolchain key's Bruno version '$bk' is not the install line's '$bi'] "
    fi
    if grep -q 'npm install -g --ignore-scripts pnpm@' <<<"$block"; then
      grep -q "npm install -g --ignore-scripts pnpm@$want_pnpm\$" <<<"$block" || missing="${missing}[$j: pnpm other than package.json's $want_pnpm] "
      [ -n "$cred" ] || { ! grep -qF "tools-" <<<"$block" || grep -E '^          key: tools-' <<<"$block" | grep -qF -- "pnpm-$want_pnpm" || missing="${missing}[$j: the toolchain key lacks pnpm $want_pnpm] "; }
      ni=$(grep -n 'npm install -g --ignore-scripts pnpm@' <<<"$block" | head -n 1 | cut -d: -f1)
      st=$(grep -nE '^          key: pnpm-store-' <<<"$block" | head -n 1 | cut -d: -f1)
      ws=$(grep -n 'run: pnpm install --frozen-lockfile' <<<"$block" | head -n 1 | cut -d: -f1)
      if [ -n "$cred" ]; then :
      elif [ -z "$st" ]; then missing="${missing}[$j: no pnpm store cache] "
      else
        { [ "$ni" -lt "$st" ] && [ "$st" -lt "$ws" ]; } || missing="${missing}[$j: the store cache must sit between pnpm's install and the workspace's] "
        grep -E '^          key: pnpm-store-' <<<"$block" | grep -qF "hashFiles('pnpm-lock.yaml')" || missing="${missing}[$j: the store's key is not the lock file's hash] "
        grep -E '^          key: pnpm-store-' <<<"$block" | grep -qF -- "-$want_pnpm-" || missing="${missing}[$j: the store's key lacks pnpm $want_pnpm] "
        # shellcheck disable=SC2016 # the workflow's literal text
        { grep -qxF '          path: ${{ steps.store.outputs.path }}' <<<"$block" && grep -qxE '^( {8}|  )id: store$' <<<"$block"; } || missing="${missing}[$j: the store's path is not the one pnpm names] "
        grep -qxF "            pnpm-store-\${{ runner.os }}-\${{ runner.arch }}-$want_pnpm-" <<<"$block" || missing="${missing}[$j: the store's restore-keys] "
      fi
    fi
  done
  [ -z "$missing" ] || die "the caches lack: $missing"
}
# node_pin_guard <file>: .node-version is one exact Node 26 release, the version the toolchain cache is keyed on.
node_pin_guard() { grep -qxE '26\.[0-9]+\.[0-9]+' "$1" || die ".node-version is not one exact 26.x.y release"; }
passes "every job restores what it downloads: toolchains by version, the pnpm store by the lock file, in ci.yml" cache_guards "$WORKFLOW"
passes "  and in the walks workflow" cache_guards "$REPO_DIR/.github/workflows/walks.yml"
passes "  and in the docs workflow" cache_guards "$REPO_DIR/.github/workflows/docs.yml"
passes "  and in the walk workflow" cache_guards "$REPO_DIR/.github/workflows/walk.yml"
passes "  and in the deploy workflow" cache_guards "$DEPLOY_WF"
passes ".node-version is one exact Node 26 release" node_pin_guard "$REPO_DIR/.node-version"
echo "== the branch candidate: walk.yml starts on it alone, reads and nothing more; ci.yml and docs.yml ignore its pushes (ops/candidate.sh starts ci there) and deploy/**'s"
# candidate_walk_guard <walk.yml>: its pushes and permissions, and no secret or environment, comment lines aside
candidate_walk_guard() {
  tojson "$1" >"$WORK/cand-walk.json"
  must "$WORK/cand-walk.json" "walk.yml does not start on a push of candidate alone" '.on == {"push":{"branches":["candidate"]}}'
  must "$WORK/cand-walk.json" "walk.yml asks more than contents: read" \
    '.permissions == {"contents":"read"} and ([.jobs[] | .permissions // {"contents":"read"}] | all(. == {"contents":"read"}))'
  must "$WORK/cand-walk.json" "a walk.yml job names an environment" '[.jobs[] | has("environment")] | any | not'
  [ "$(grep -v '^ *#' "$1" | grep -cw 'secrets' || true)" = 0 ] || die "walk.yml names a secret"
}
# candidate_ci_guard <ci.yml>: candidate's and deploy/**'s pushes are ignored, and the press stays
candidate_ci_guard() {
  tojson "$1" >"$WORK/cand-ci.json"
  must "$WORK/cand-ci.json" "ci.yml does not ignore pushes of candidate and deploy/** alone" '.on.push."branches-ignore" == ["candidate","deploy/**"]'
  must "$WORK/cand-ci.json" "ci.yml lost its press (workflow_dispatch)" '.on | has("workflow_dispatch")'
}
candidate_docs_guard() { # <docs.yml>
  tojson "$1" >"$WORK/cand-docs.json"
  must "$WORK/cand-docs.json" "docs.yml does not ignore pushes of candidate and deploy/** alone" '.on.push."branches-ignore" == ["candidate","deploy/**"]'
}
CAND_WALK=$REPO_DIR/.github/workflows/walk.yml
CAND_CI=$REPO_DIR/.github/workflows/ci.yml
CAND_DOCS=$REPO_DIR/.github/workflows/docs.yml
passes "walk.yml starts on candidate alone, asks contents: read, names no secret or environment" candidate_walk_guard "$CAND_WALK"
passes "ci.yml ignores candidate and deploy/**, and keeps its press" candidate_ci_guard "$CAND_CI"
passes "docs.yml ignores candidate and deploy/**" candidate_docs_guard "$CAND_DOCS"
sed 's/^      - candidate$/      - candidate\n      - main/' "$CAND_WALK" >"$WORK/walk-twobranches.yml"
refuses "  a walk that also starts on main is refused" "a push of candidate alone" candidate_walk_guard "$WORK/walk-twobranches.yml"
awk '/^on:$/ {print; print "  workflow_dispatch:"; next} 1' "$CAND_WALK" >"$WORK/walk-press.yml"
refuses "  and one with a press beside it" "a push of candidate alone" candidate_walk_guard "$WORK/walk-press.yml"
sed 's/^  contents: read$/  contents: write/' "$CAND_WALK" >"$WORK/walk-write.yml"
refuses "  a walk that writes the repository is refused" "more than contents: read" candidate_walk_guard "$WORK/walk-write.yml"
awk '$0 == "  shard:" {print; print "    environment: walks"; next} 1' "$CAND_WALK" >"$WORK/walk-env.yml"
refuses "  a walk job in an environment is refused" "names an environment" candidate_walk_guard "$WORK/walk-env.yml"
awk '$0 == "  shard:" {print; print "    secrets: inherit"; next} 1' "$CAND_WALK" >"$WORK/walk-secret.yml"
refuses "  a walk that names a secret is refused" "names a secret" candidate_walk_guard "$WORK/walk-secret.yml"
sed 's#branches-ignore: \["candidate", "deploy/\*\*"\]#branches-ignore: ["other", "deploy/**"]#' "$CAND_CI" >"$WORK/ci-nocand.yml"
refuses "  a ci.yml that does not ignore candidate is refused" "does not ignore pushes of candidate" candidate_ci_guard "$WORK/ci-nocand.yml"
sed 's#branches-ignore: \["candidate", "deploy/\*\*"\]#branches-ignore: ["candidate"]#' "$CAND_CI" >"$WORK/ci-nodeploy-ignore.yml"
refuses "  and one that forgets deploy/** is refused" "candidate and deploy/** alone" candidate_ci_guard "$WORK/ci-nodeploy-ignore.yml"
sed '/^  workflow_dispatch:$/d' "$CAND_CI" >"$WORK/ci-cand-nopress.yml"
refuses "  and one with no press" "lost its press" candidate_ci_guard "$WORK/ci-cand-nopress.yml"
sed 's#branches-ignore: \["candidate", "deploy/\*\*"\]#branches-ignore: []#' "$CAND_DOCS" >"$WORK/docs-nocand.yml"
refuses "  a docs.yml that does not ignore candidate is refused" "does not ignore pushes of candidate" candidate_docs_guard "$WORK/docs-nocand.yml"
sed 's#branches-ignore: \["candidate", "deploy/\*\*"\]#branches-ignore: ["candidate"]#' "$CAND_DOCS" >"$WORK/docs-nodeploy-ignore.yml"
refuses "  and one that forgets deploy/** is refused" "candidate and deploy/** alone" candidate_docs_guard "$WORK/docs-nodeploy-ignore.yml"
printf '26\n' >"$WORK/node-version-loose"
refuses "  a loose .node-version, whose cache key would never change with the release, is refused" "exact 26.x.y" node_pin_guard "$WORK/node-version-loose"
awk '$0 == "  app-ui:" {f = 1} f && !d && /^      - name: Restore the pnpm store$/ {skip = 7; d = 1} skip > 0 {skip--; next} 1' "$WORKFLOW" >"$WORK/wf-nostore.yml"
refuses "  a package job with no store cache is refused" "app-ui: no pnpm store cache" cache_guards "$WORK/wf-nostore.yml"
sed "s/-12.10.1-\${{ hashFiles('pnpm-lock.yaml') }}\$/-12.10.1-v1/" "$WORKFLOW" >"$WORK/wf-fixedkey.yml"
refuses "  a store key that does not follow the lock file is refused" "the store's key is not the lock file's hash" cache_guards "$WORK/wf-fixedkey.yml"
sed 's/^          key: pnpm-store-\(.*\)-12.10.1-/          key: pnpm-store-\1-12.10.0-/' "$WORKFLOW" >"$WORK/wf-oldpnpm.yml"
refuses "  a store key that names another pnpm than the installed one is refused" "the store's key lacks pnpm 12.10.1" cache_guards "$WORK/wf-oldpnpm.yml"
awk '/^            pnpm-store-/ && !d {d = 1; next} /^          restore-keys: \|$/ && !e {e = 1; next} 1' "$WORKFLOW" >"$WORK/wf-norestore.yml"
refuses "  a store with no older store to start from is refused" "the store's restore-keys" cache_guards "$WORK/wf-norestore.yml"
awk '$0 == "  app-shared:" {f = 1} f && /^          restore-keys: \|$/ {print "          fail-on-cache-miss: true"} 1' "$WORKFLOW" >"$WORK/wf-failmiss.yml"
refuses "  a cache whose miss fails the job is refused" "a cache miss must install, not fail" cache_guards "$WORK/wf-failmiss.yml"
sed 's#uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9 \# v6.1.0#uses: actions/cache@v6#' "$WORKFLOW" >"$WORK/wf-cachetag.yml"
refuses "  an actions/cache pinned by a tag is refused" "not pinned by its full sha" cache_guards "$WORK/wf-cachetag.yml"
awk '$0 == "  app-ui:" {f = 1} f && /^          node-version-file: .node-version$/ {print "          node-version: 26"; f = 0; next} 1' "$WORKFLOW" >"$WORK/wf-node26.yml"
refuses "  a job that names Node 26 by number, where the cache's key cannot follow it, is refused" "Node named by number" cache_guards "$WORK/wf-node26.yml"
awk '$0 == "  app-visual:" {f = 1} f && !d && /^      - name: Restore the toolchains$/ {skip = 7; d = 1} skip > 0 {skip--; next} 1' "$WORKFLOW" >"$WORK/wf-notools.yml"
refuses "  a job that downloads Node with no toolchain cache is refused" "app-visual: no toolchain cache" cache_guards "$WORK/wf-notools.yml"
sed 's#^          key: tools-\(.*\)-node-\${{ steps.pins.outputs.node }}-pnpm-12.10.1$#          key: tools-\1-node-26-pnpm-12.10.1#' "$WORKFLOW" >"$WORK/wf-fixednode.yml"
refuses "  a toolchain key that does not follow the Node version is refused" "the toolchain key lacks the Node version" cache_guards "$WORK/wf-fixednode.yml"
sed 's#-go-\${{ steps.pins.outputs.go }}$#-go-1.26#' "$WORKFLOW" >"$WORK/wf-fixedgo.yml"
refuses "  a toolchain key that does not follow the Go version is refused" "the toolchain key lacks the Go version" cache_guards "$WORK/wf-fixedgo.yml"
# A credentialed job restores nothing: the same step put into the deploy job and the walks deploy is refused, and
# so is a job that holds the credential by its OIDC token or a secret alone (the environment line gone), and a deploy's
# setup-go that keeps its own cache.
WALKS_YML=$REPO_DIR/.github/workflows/walks.yml
# with_cache <file> <the line the step goes before> <out>: the file with one actions/cache step in front of that line, first match
with_cache() {
  awk -v at="$2" '$0 == at && !d {d = 1; print "      - name: Restore"; print "        uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9 # v6.1.0"; print "        with:"; print "          path: ~/.npm"; print "          key: npm-x"} 1' "$1" >"$3"
}
with_cache "$DEPLOY_WF" "      - name: Set up Go" "$WORK/wf-depcache.yml"
# the deploy's Set up Go is the only one of that name
refuses "  a cache step in the deploy job, which holds the role, is refused" "deploy: holds a credential, so no actions/cache" cache_guards "$WORK/wf-depcache.yml"
with_cache "$WALKS_YML" "      - name: Node for wrangler" "$WORK/walks-depcache.yml"
refuses "  a cache step in the walks deploy, which holds the Cloudflare token, is refused" "deploy: holds a credential, so no actions/cache" cache_guards "$WORK/walks-depcache.yml"
sed -e '/^    environment: /d' -e 's/secrets\./vars./g' "$WORK/wf-depcache.yml" >"$WORK/wf-depcache-noenv.yml"
refuses "  and one whose environment line is gone, its OIDC token still there, is refused" "deploy: holds a credential" cache_guards "$WORK/wf-depcache-noenv.yml"
sed -e '/^    environment: /d' -e '/^      id-token: write$/d' "$WORK/wf-depcache.yml" >"$WORK/wf-depcache-secret.yml"
refuses "  and one holding only a secret is refused" "deploy: holds a credential" cache_guards "$WORK/wf-depcache-secret.yml"
awk '$0 == "          cache: false" {next} 1' "$DEPLOY_WF" >"$WORK/wf-depgocache.yml"
refuses "  a deploy's setup-go that keeps its own module and build cache is refused" "deploy: holds a credential, so setup-go needs cache: false" cache_guards "$WORK/wf-depgocache.yml"
# The Bruno CLI's version sits in the e2e job's key and on its install line: a key that names another is refused.
sed 's/-bruno-4\.2\.0$/-bruno-4.1.0/' "$WORKFLOW" >"$WORK/wf-brunokey.yml"
refuses "  a toolchain key that names another Bruno than the install line is refused" "the toolchain key's Bruno version '4.1.0' is not the install line's '4.2.0'" cache_guards "$WORK/wf-brunokey.yml"
sed 's/-bruno-4\.2\.0$//' "$WORKFLOW" >"$WORK/wf-nobrunokey.yml"
refuses "  and one that leaves Bruno out of the key is refused" "the toolchain key's Bruno version '' is not the install line's '4.2.0'" cache_guards "$WORK/wf-nobrunokey.yml"

echo "== the paths a push checks, read from ci.yml (every guarded script's tree check compares them through main_synced; a line it cannot read stops it, nothing written)"
CI_YML=$REPO_DIR/.github/workflows/ci.yml
check "the real ci.yml's push trigger reads as its 19 lines, a trailing /** dropped, the password file's negation an exclusion" "19 services/c-storage :(exclude)ops/site-password.sha256 walk .github/workflows/ci.yml .github/workflows/deploy.yml" \
  "$(push_paths "$CI_YML" | wc -l | tr -d ' ') $(push_paths "$CI_YML" | sed -n '1p;10p;18p;19p;4p' | tr '\n' ' ' | sed 's/ $//')"
# The press: ci.yml holds one workflow_dispatch trigger, beside push and pull_request and outside
# the push's paths.
check "the real ci.yml holds a workflow_dispatch trigger, once, at the top level of on:" 1 \
  "$(awk '/^on:$/ {o = 1; next} /^[a-z]/ {o = 0} o && $0 == "  workflow_dispatch:"' "$CI_YML" | wc -l | tr -d ' ')"
sed '/^  workflow_dispatch:$/d' "$CI_YML" >"$WORK/ci-nopress.yml"
check "a ci.yml without the trigger reads as none" 0 \
  "$(awk '/^on:$/ {o = 1; next} /^[a-z]/ {o = 0} o && $0 == "  workflow_dispatch:"' "$WORK/ci-nopress.yml" | wc -l | tr -d ' ')"
# push_variant <name> <the push line to replace: 'ui/**'> <what stands in its place>: ci.yml with that entry changed
push_variant() {
  awk -v from="$2" -v to="$3" '/^  push:$/ {p = 1} /^  pull_request:$/ {p = 0} p && $0 == "      - \"" from "\"" && !d {d = 1; print to; next} 1' "$CI_YML" >"$WORK/ci-$1.yml"
}
push_variant unquoted 'ui/**' '      - ui/**'
refuses "an unquoted entry stops the read, naming the line" "      - ui/**" push_paths "$WORK/ci-unquoted.yml"
push_variant single 'ui/**' "      - 'ui/**'"
refuses "a single-quoted entry stops the read, naming the line" "      - 'ui/**'" push_paths "$WORK/ci-single.yml"
push_variant comment 'ui/**' '      # - "ui/**"'
refuses "a commented entry stops the read, naming the line" '      # - "ui/**"' push_paths "$WORK/ci-comment.yml"
push_variant deep 'ui/**' '      - "ui/**/*.ts"'
refuses "a deeper glob stops the read, naming the line" '      - "ui/**/*.ts"' push_paths "$WORK/ci-deep.yml"
push_variant trailing 'ui/**' '      - "ui/**" # the app'
refuses "an entry with a trailing comment stops the read, naming the line" '# the app' push_paths "$WORK/ci-trailing.yml"
push_variant negated 'ui/**' '      - "!ui/**"'
refuses "a negated entry stops the read, naming the line" '      - "!ui/**"' push_paths "$WORK/ci-negated.yml"
# The password file's negation: read as a pathspec exclusion, in order, as GitHub reads it.
printf 'on:\n  push:\n    paths:\n      - "ops/**"\n      - "!ops/site-password.sha256"\n      - "ui/**"\n' >"$WORK/ci-excl.yml"
check "a negated plain path after its holder reads as an exclusion pathspec" ":(exclude)ops/site-password.sha256" "$(push_paths "$WORK/ci-excl.yml" | sed -n 2p)"
printf 'on:\n  push:\n    paths:\n      - "!ops/site-password.sha256"\n      - "ops/**"\n' >"$WORK/ci-excl-early.yml"
refuses "a negation placed before the entry holding it stops the read, naming the line" '      - "!ops/site-password.sha256"' push_paths "$WORK/ci-excl-early.yml"
printf 'on:\n  push:\n    paths:\n      - "ops/**"\n      - "!ui/x.ts"\n' >"$WORK/ci-excl-unheld.yml"
refuses "a negation of a path no earlier entry holds stops the read, naming the line" '      - "!ui/x.ts"' push_paths "$WORK/ci-excl-unheld.yml"
# What the exclusion means to the guard: a change to the one file is no change a push checks; any other under ops/ is.
git init -q "$WORK/excl-repo"
mkdir -p "$WORK/excl-repo/ops"
echo a >"$WORK/excl-repo/ops/site-password.sha256"
echo a >"$WORK/excl-repo/ops/x.sh"
git -C "$WORK/excl-repo" add ops
git -C "$WORK/excl-repo" -c user.name=t -c user.email=t@t commit -q -m base
echo b >"$WORK/excl-repo/ops/site-password.sha256"
excl_paths=()
while IFS= read -r p; do excl_paths+=("$p"); done < <(push_paths "$WORK/ci-excl.yml")
check "a change to the excluded file alone is no change under the paths a push checks" 0 "$(git -C "$WORK/excl-repo" diff --quiet HEAD -- "${excl_paths[@]}"; echo $?)"
echo b >"$WORK/excl-repo/ops/x.sh"
check "a change to another file under ops/ still is" 1 "$(git -C "$WORK/excl-repo" diff --quiet HEAD -- "${excl_paths[@]}"; echo $?)"
push_variant indent 'ui/**' '        - "ui/**"'
refuses "an entry indented deeper stops the read, naming the line" '        - "ui/**"' push_paths "$WORK/ci-indent.yml"
sed 's/^    paths:$/    paths: [ "ui\/**" ]/' "$CI_YML" >"$WORK/ci-flow.yml"
refuses "a flow-style list stops the read, naming the line" 'paths: [ "ui/**" ]' push_paths "$WORK/ci-flow.yml"
sed 's/$/\r/' "$CI_YML" >"$WORK/ci-crlf.yml"
refuses "a file with Windows line ends stops the read" "nothing was written" push_paths "$WORK/ci-crlf.yml"
printf 'on:\n  push:\n    branches: [main]\n' >"$WORK/ci-nopaths.yml"
refuses "a push trigger with no paths stops the read" "found no paths" push_paths "$WORK/ci-nopaths.yml"

echo "== the checks of /health, against the real c-storage (release.sh and drill.sh wait on it; check.sh reads it once)"
command -v go >/dev/null || { echo "ops/test.sh: needs go on PATH, to build c-storage" >&2; exit 2; }
STAMP_VAR=$(sed -n 's/^STAMP_VAR[[:space:]]*:=[[:space:]]*//p' "$REPO_DIR/services/c-storage/Makefile")
[ -n "$STAMP_VAR" ] || { echo "ops/test.sh: services/c-storage/Makefile names no STAMP_VAR" >&2; exit 2; }
# The first build compiles c-storage; the others only relink it.
build() { # <output> [<stamp>]
  if [ -n "${2:-}" ]; then
    (cd "$REPO_DIR/services/c-storage" && go build -ldflags "-X $STAMP_VAR=$2" -o "$1" ./cmd/server)
  else
    (cd "$REPO_DIR/services/c-storage" && go build -o "$1" ./cmd/server)
  fi
}
build "$WORK/server-want" "$want"
build "$WORK/server-other" "$other"
build "$WORK/server-dev"
build "$WORK/server-new" "$new_sha"
build "$WORK/server-old" "$old_sha"

# start_server <binary>: starts it on a free loopback port with throwaway keys and its own database.
# UP is 1 once /health answers (the stop is stop_server's), and URL is /health's address.
UP=0
URL=''
start_server() {
  local port
  port=$(python3 -I -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')
  URL="http://127.0.0.1:$port/health"
  env -i PATH="$PATH" PORT="$port" DB_PATH="$WORK/db-$port/c-storage.db" \
    INTERNAL_ACCESS_KEY="$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')" \
    X_SUPER_ADMIN_KEY="$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')" \
    python3 -I -c "$BOUNDED_PY" "$LIFE_CASE" "$1" >"$WORK/server.log" 2>&1 &
  PID=$!; live "$PID"
  UP=0
  for _ in $(seq 1 50); do
    curl -fsS -m 2 "$URL" >/dev/null 2>&1 && { UP=1; break; }
    sleep 0.2
  done
}
stop_server() {
  kill "$PID" 2>/dev/null || true
  wait "$PID" 2>/dev/null || true
  PID=''
}

# the bound ends a Go server (a SIGALRM would not: Go catches it): one started with a bound of 2 is gone, killed (137),
# and its watcher with it; the pid the shell holds is the server's. Each wait is for the thing itself, in a loop with an
# upper limit (BOUND_WAIT seconds), never a count of seconds the machine's load could outrun.
echo "== a bound ends a Go server and its watcher"
BOUND_WAIT=30
bound_rc=0
bound_kids=''
bound_n=0
BOUND_PORT=$(python3 -I -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')
env -i PATH="$PATH" PORT="$BOUND_PORT" DB_PATH="$WORK/db-bound/c-storage.db" INTERNAL_ACCESS_KEY=bound X_SUPER_ADMIN_KEY=bound \
  python3 -I -c "$BOUNDED_PY" 2 "$WORK/server-dev" >/dev/null 2>&1 &
PID=$!; live "$PID"
if [ "$HAVE_PS" = 1 ]; then # exactly one child of the server, the watcher: looked for up to 10 seconds
  for _ in $(seq 1 100); do
    bound_kids=$(ps -ax -o pid= -o ppid= | awk -v p="$PID" '$2 == p { print $1 }')
    bound_n=$(echo "$bound_kids" | wc -w | tr -d ' ')
    [ "$bound_n" != 1 ] || break
    sleep 0.1
  done
fi
for _ in $(seq 1 $((BOUND_WAIT * 5))); do
  kill -0 "$PID" 2>/dev/null || break
  sleep 0.2
done
bound_alive=$(kill -0 "$PID" 2>/dev/null && echo yes || echo no)
if [ "$bound_alive" = yes ]; then kill -s KILL "$PID" 2>/dev/null || true; fi
wait "$PID" 2>/dev/null || bound_rc=$?
PID=''
check "a c-storage started with a bound of 2 is gone by itself within $BOUND_WAIT seconds at most, killed (137)" "no 137" "$bound_alive $bound_rc"
if [ "$HAVE_PS" = 1 ]; then
  for _ in $(seq 1 100); do
    bound_left=no
    for w in $bound_kids; do if kill -0 "$w" 2>/dev/null; then bound_left=yes; fi; done
    [ "$bound_left" = yes ] || break
    sleep 0.1
  done
  check "  one watcher was found, a child of the server" 1 "$bound_n"
  check "  and it is gone within 10 seconds of the server's end" no "$bound_left"
else
  echo "  (ps is refused here: the watcher is not looked for, the server alone is checked)"
fi

# probe <binary>: starts it, asks wait_build for $want, and stops it, all in this one call. The
# result is in $PROBE_RC, the answer in $WORK/out.
PROBE_RC=0
probe() {
  start_server "$1"
  PROBE_RC=0
  if [ "$UP" = 1 ]; then
    wait_build "$want" 2 curl -fsS -m 2 "$URL" >"$WORK/out" || PROBE_RC=$?
  else
    PROBE_RC=99
    cat "$WORK/server.log" >"$WORK/out"
  fi
  stop_server
}

probe "$WORK/server-other"
check "a c-storage stamped with another commit fails the check" 1 "$PROBE_RC"
check "  and the answer names what it read" 1 "$(grep -c "$other" "$WORK/out")"
probe "$WORK/server-dev"
check "an unstamped c-storage (dev) fails the check" 1 "$PROBE_RC"
probe "$WORK/server-want"
check "a c-storage stamped with the commit passes" 0 "$PROBE_RC"

# supersedes <sha> → the exit status of superseded, asked of the server now running (its answer is
# in $WORK/out). The clone is the scratch repository, where $old_sha is behind $new_sha and $side_sha
# is on another line.
supersedes() {
  local rc=0
  REPO_DIR=$WORK/repo superseded ridge "$1" curl -fsS -m 2 "$URL" >"$WORK/out" 2>&1 || rc=$?
  echo "$rc"
}
echo "== ridge never moves backwards (release.sh ends 'superseded' and changes nothing)"
start_server "$WORK/server-new"
check "a commit behind what ridge runs is superseded" 0 "$(supersedes "$old_sha")"
check "  and the answer names what ridge runs" "superseded: ridge runs $new_sha" "$(cat "$WORK/out")"
check "the commit ridge already runs is released again, not superseded" 1 "$(supersedes "$new_sha")"
check "a commit on another line than ridge's is released" 1 "$(supersedes "$side_sha")"
stop_server
start_server "$WORK/server-old"
check "a commit newer than what ridge runs is released" 1 "$(supersedes "$new_sha")"
stop_server
start_server "$WORK/server-dev"
check "an unstamped ridge is released over" 1 "$(supersedes "$old_sha")"
stop_server
start_server "$WORK/server-other"
check "a ridge running a commit this clone lacks is released over" 1 "$(supersedes "$old_sha")"
stop_server
check "a ridge that does not answer is released over (its first release)" 1 "$(supersedes "$old_sha")"

echo "== the port (check.sh and tunnel.sh refuse a taken one before opening anything)"
start_server "$WORK/server-new"
port=${URL#http://127.0.0.1:}
port=${port%/health}
passes "a port with the real c-storage on it is taken" port_taken "$port"
refuses "  and is refused, naming the port and what to do" "something already answers on 127.0.0.1:$port: free it" refuse_taken_port "$port" "free it"
stop_server
free=$(free_port)
passes "a port nothing listens on is not taken" not_taken "$free"
python3 -I -c 'import socket, time
s = socket.socket(); s.bind(("127.0.0.1", 0)); s.listen(1)
print(s.getsockname()[1], flush=True); time.sleep(30)' >"$WORK/silent.port" &
PID=$!; live "$PID"
for _ in $(seq 1 25); do if [ -s "$WORK/silent.port" ]; then break; fi; sleep 0.2; done
passes "a listener that speaks no HTTP is taken too" port_taken "$(cat "$WORK/silent.port")"
stop_server

echo "== a forward that cannot bind fails the open (box_open, for check.sh and tunnel.sh)"
# box_open_stub <local port>: box_open with aws and ssh stood in for. The stand-in ssh reads its
# arguments as the real one acts on them: with ExitOnForwardFailure=yes, a forward onto a taken port
# fails; without it, ssh stays up and serves nothing there.
box_open_stub() {
  (
    aws() { if [[ "$*" == *describe-stacks* ]]; then echo '{"Stacks":[{"Outputs":[{"OutputKey":"BoxId","OutputValue":"i-test"},{"OutputKey":"BoxAddress","OutputValue":"10.20.30.40"},{"OutputKey":"Zone","OutputValue":"ap-southeast-5a"}]}]}'; fi; }
    ssh() {
      local a prev='' bind='' strict=0
      echo "$*" >>"$WORK/ssh.args"
      for a in "$@"; do
        if [ "$a" = ExitOnForwardFailure=yes ]; then strict=1; fi
        if [ "$prev" = -L ]; then bind=${a#127.0.0.1:}; bind=${bind%%:*}; fi
        prev=$a
      done
      if [ -n "$bind" ] && [ "$strict" = 1 ] && port_taken "$bind"; then return 255; fi
      return 0
    }
    # fd 3 is the terminal in a real run (log_start keeps it); the mask line goes there in GitHub's job
    box_open ridge "$1" 3>>"$WORK/fd3"
  )
}
rm -f "$WORK/ssh.args"
start_server "$WORK/server-new"
port=${URL#http://127.0.0.1:}
port=${port%/health}
rc=0
box_open_stub "$port" || rc=$?
check "a forward onto a taken port fails the open" 1 "$rc"
stop_server
rc=0
box_open_stub "$free" || rc=$?
check "a forward onto a free port opens" 0 "$rc"
check "  with ExitOnForwardFailure=yes among the arguments" 2 "$(grep -c 'ExitOnForwardFailure=yes' "$WORK/ssh.args" || true)"
check "  forwarding to c-storage's port on the stack's BoxAddress, never on loopback" 2 \
  "$(grep -c -e "-L 127.0.0.1:[0-9]*:10.20.30.40:$BOX_PORT" "$WORK/ssh.args" || true)"
check "  and, in GitHub's job (the mask line goes to the terminal, fd 3), nothing is written to stderr" "" \
  "$(GITHUB_ACTIONS=true box_open_stub "$free" 2>&1 >/dev/null)"
box_open_without() { # <outputs as JSON>: box_open on a stack with those outputs alone
  (
    OUTPUTS=$1
    aws() { if [[ "$*" == *describe-stacks* ]]; then echo "{\"Stacks\":[{\"Outputs\":$OUTPUTS}]}"; fi; }
    ssh() { return 0; }
    box_open ridge "$free"
  )
}
refuses "a stack with no BoxAddress is refused before a key is sent" "names no private address" \
  box_open_without '[{"OutputKey":"BoxId","OutputValue":"i-test"},{"OutputKey":"Zone","OutputValue":"z"}]'
refuses "a BoxAddress that is no IPv4 address is refused" "names no private address" \
  box_open_without '[{"OutputKey":"BoxId","OutputValue":"i-test"},{"OutputKey":"BoxAddress","OutputValue":"0.0.0.0/0"},{"OutputKey":"Zone","OutputValue":"z"}]'

echo "== the outputs print without a secret's value (outputs_show: the three masked, then outputs_print)"
# printed_outputs <describe-stacks body>: the read-back's call, as stack.sh makes it, in GitHub's job
# (where mask writes to fd 3, open here as log_start opens it)
printed_outputs() {
  (
    STACK_JSON=$1
    GITHUB_ACTIONS=true outputs_show
  ) 3>>"$WORK/fd3"
}
outs_body='{"Stacks":[{"Outputs":[{"OutputKey":"BoxAddress","OutputValue":"10.9.8.7"},{"OutputKey":"AppAddress","OutputValue":"https://app.example.test"},{"OutputKey":"ApiAddress","OutputValue":"https://api.example.test"},{"OutputKey":"DeployRoleArn","OutputValue":"arn:aws:iam::000000000000:role/x"},{"OutputKey":"Zone","OutputValue":"z"},{"OutputKey":"NewThing","OutputValue":"some-value"}]}]}'
: >"$WORK/fd3"
printed=$(printed_outputs "$outs_body" 2>&1 || true)
check "the box's private address is never printed" 0 "$(grep -cF '10.9.8.7' <<<"$printed" || true)"
check "  the app's address still is, and a zone" "1 1" "$(grep -cF '  AppAddress = https://app.example.test' <<<"$printed" || true) $(grep -cF '  Zone = z' <<<"$printed" || true)"
check "  the deploy role's ARN and the API's address are not, each saying why" "1 1 0" \
  "$(grep -cF '  DeployRoleArn = (not printed: the account id)' <<<"$printed" || true) $(grep -cF '  ApiAddress = (not printed: the API is reached through the app)' <<<"$printed" || true) $(grep -cF -e 000000000000 -e api.example.test <<<"$printed" || true)"
check "  an output no one named as printable is not printed" "1 0" "$(grep -cF '  NewThing = (not printed)' <<<"$printed" || true) $(grep -cF some-value <<<"$printed" || true)"
check "  and each of the three is given to GitHub's mask, once, on fd 3" 3 "$(grep -c '^::add-mask::' "$WORK/fd3" || true)"
multi='{"Stacks":[{"Outputs":[{"OutputKey":"AppAddress","OutputValue":"line-one\nline-two"},{"OutputKey":"Zone","OutputValue":"z"}]}]}'
multi_printed=$(STACK_JSON=$multi SECRETS=$'line-two\n' outputs_print)
check "  a value holding any masked line is not printed" "1 0" "$(grep -cF '  AppAddress = (not printed)' <<<"$multi_printed" || true) $(grep -cF line-one <<<"$multi_printed" || true)"
check "outputs_print gives jq the secrets in its environment, never on its command line" 0 "$(grep -c -e '--arg secrets' -e 'argjson secrets' "$OPS_DIR/lib.sh" || true)"
mask_closed() { GITHUB_ACTIONS=true mask thekey 3>&-; }
refuses "mask with fd 3 closed in GitHub's job dies, saying so (never a quiet miss)" "fd 3 is closed" mask_closed
mask_lines() { (GITHUB_ACTIONS=true mask $'first\nsecond' lbl 3>"$WORK/fd3"; printf '%s|%s' "$(grep -c '^::add-mask::' "$WORK/fd3")" "$(printf '%s' "$SECRETS" | wc -l | tr -d ' ')$(printf '%s' "$SECRET_LABELS" | wc -l | tr -d ' ')"); }
check "a masked value of two lines is two masks and two secrets, each with its label" "2|22" "$(mask_lines)"

# outputs_guard <stack.sh>: dies unless stack.sh shows the outputs through outputs_show and prints none of its own
# shellcheck disable=SC2016 # the script's text, in single quotes
outputs_guard() {
  [ "$(grep -c '^outputs_show$' "$1" || true)" = 1 ] || die "stack.sh does not call outputs_show once"
  ! grep -qF '\(.OutputKey)' "$1" || die "stack.sh prints the outputs another way than outputs_show"
}
passes "stack.sh shows the outputs through outputs_show (the whole run below holds that no value printed)" outputs_guard "$OPS_DIR/stack.sh"
grep -v '^outputs_show$' "$OPS_DIR/stack.sh" >"$WORK/stack-noshow.sh"
refuses "  a stack.sh that does not call it is refused" "does not call outputs_show" outputs_guard "$WORK/stack-noshow.sh"
{ cat "$OPS_DIR/stack.sh"; echo "jq -r '.Stacks[0].Outputs[]? | \\(.OutputKey)' <<<\"\$STACK_JSON\""; } >"$WORK/stack-jq.sh"
refuses "  a second printer of the outputs is refused" "another way" outputs_guard "$WORK/stack-jq.sh"

# The RED line names what matched: an address is redacted, a key is replaced.
# red_lines <leaked text> <value> <label> [<value> <label>]: a log in which the values are masked and
# the text is written; its RED lines, and the ok line, on one line
red_lines() {
  local dir=$WORK/logs-red tmp=$WORK
  rm -rf "$dir"
  OPS_LOG_DIR=$dir TMPDIR=$tmp WORK='' OPS_DIR=$OPS_DIR LEAK=$1 M1=$2 L1=$3 M2=${4:-} L2=${5:-} bash -c '
    . "$OPS_DIR/lib.sh"
    log_start red x
    mask "$M1" "$L1"
    mask "$M2" "$L2"
    echo "oops $LEAK"
  ' >/dev/null 2>&1 || true
  grep -h -e '^RED' -e '^ok   no key' "$dir"/*.log | sed 's/ (docs[^)]*)//' | tr '\n' '|'
}
ADDR_RED="RED  the box's private address is in this log: redact it in this log; nothing to replace"
KEY_RED="RED  a key is in this log: delete it and replace the key"
check "a masked address found in the log is named an address, to redact" "$ADDR_RED|" "$(red_lines 10.9.8.7 10.9.8.7 "the box's private address")"
check "  a masked key found in the log is still a key, to replace" "$KEY_RED|" "$(red_lines thekey0 thekey0 '')"
check "  a key and the address together: both are named, the key's first, and no ok line" "$KEY_RED|$ADDR_RED|" \
  "$(red_lines 'thekey0 10.9.8.7' thekey0 '' 10.9.8.7 "the box's private address")"
check "  a key of two lines, its second line leaked, is a key still (the labels stay in step)" "$KEY_RED|" \
  "$(red_lines secondline $'firstline\nsecondline' '' 10.9.8.7 "the box's private address")"

echo "== c-storage listens on the box's private address (the unit reads it; each release writes it from BoxAddress)"
unit=$OPS_DIR/c-storage.service
check "the unit reads LISTEN_ADDR from /etc/c-storage/listen.env" 1 "$(grep -c '^EnvironmentFile=/etc/c-storage/listen.env$' "$unit" || true)"
check "  and starts once the network is online" "1 1" "$(grep -c '^After=network-online.target$' "$unit" || true) $(grep -c '^Wants=network-online.target$' "$unit" || true)"
check "  and sets no LISTEN_ADDR of its own, which would shadow the file" 0 "$(grep -c '^Environment=LISTEN_ADDR' "$unit" || true)"
check "release.sh writes LISTEN_ADDR from BOX_LISTEN_ADDR, beside the unit, and installs it before the restart" "1 1 1" \
  "$(grep -cF "\"\$BOX_LISTEN_ADDR\" | box 'sudo tee /opt/c-storage/listen.env.new" "$OPS_DIR/release.sh" || true) $(grep -c 'mv -f /opt/c-storage/listen.env.new /etc/c-storage/listen.env' "$OPS_DIR/release.sh" || true) $(awk '/listen.env.new \/etc/ && !a{a=NR} /systemctl restart/ && !b{b=NR} END{print (a>0 && a<b)}' "$OPS_DIR/release.sh")"
check "no script reads /health or forwards at 127.0.0.1 on the box" 0 \
  "$(cd "$OPS_DIR" && grep -hE '127[.]0[.]0[.]1:[$][{]?BOX_PORT' lib.sh check.sh drill.sh release.sh tunnel.sh | grep -c . || true)"

echo "== /health names a commit of main (the check, and the tunnel before it writes anything)"
# probe_health <binary>: starts it, reads /health through its port as health_main_read does, stops it
probe_health() {
  start_server "$1"
  port=${URL#http://127.0.0.1:}
  port=${port%/health}
  REPO_DIR=$WORK/repo health_main_read "$port"
  stop_server
}
probe_health "$WORK/server-new"
check "a c-storage stamped with a commit of main passes" "" "$HEALTH_PROBLEM"
check "  and the commit it names is read" "$new_sha" "$HEALTH_BUILD"
probe_health "$WORK/server-old"
check "a commit behind main's tip, still on main, passes" "" "$HEALTH_PROBLEM"
probe_health "$WORK/server-dev"
check "an unstamped c-storage (dev) is refused" "/health names no commit (answered:" "$(cut -c1-34 <<<"$HEALTH_PROBLEM")"
probe_health "$WORK/server-other"
check "a commit main does not hold is refused" "/health names $other, which origin/main does not hold" "$HEALTH_PROBLEM"
REPO_DIR=$WORK/repo health_main_read "$free" 2>/dev/null
check "no answer is refused, saying so" "/health names no commit (answered: nothing)" "$HEALTH_PROBLEM"

echo "== the Bruno environment (the one writer: 0600, git-ignored, removed only by the run that wrote it)"
INTERNAL_KEY=internalkey0
ADMIN_KEY=adminkey0
kenv=$KENV
printf 'an old file\n' >"$kenv"
chmod 644 "$kenv"
passes "a path git ignores is written" kr bruno_env_write "$kenv" 3192 tunnel-x accesskey0
check "the file is 0600, though an older one was 0644" "$kenv" "$(find "$kenv" -perm 600)"
check "  and it holds the variables the collection's local.yml names, in order" \
  "$(sed -n 's/^  - name: //p' "$REPO_DIR/services/c-storage/bruno/environments/local.yml")" "$(sed -n 's/^  - name: //p' "$kenv")"
check "  with this run's port, keys, service code and access key" \
  "http://127.0.0.1:3192 internalkey0 adminkey0 tunnel-x accesskey0" \
  "$(awk '$1 == "value:" {printf "%s%s", sep, $2; sep = " "} END {print ""}' "$kenv" | sed 's/ sample-record$//')"
rm -f "$kenv"
printf 'the committed one\n' >"$ENVS/local.yml"
refuses "a path git does not ignore (the committed local.yml) is refused" "git does not ignore services/c-storage/bruno/environments/local.yml" \
  kr bruno_env_write "$ENVS/local.yml" 3192 tunnel-x accesskey0
check "  and the file it would have replaced is untouched" "the committed one" "$(cat "$ENVS/local.yml")"
rm -f "$ENVS/local.yml"
# Under act the worktree is copied into a container, and its .git file names a folder of the machine
# it came from: git reads nothing there, and every path would read as kept.
if git -C "$REPO_DIR" rev-parse --git-dir >/dev/null 2>&1; then
  check "the real repository ignores ridge-tunnel.yml and ridge.yml, not local.yml" "ignored ignored kept" \
    "$(for n in ridge-tunnel ridge local; do if git -C "$REPO_DIR" check-ignore -q "services/c-storage/bruno/environments/$n.yml"; then printf 'ignored '; else printf 'kept '; fi; done | sed 's/ $//')"
else
  echo "  == skipped: the repository's .git cannot be read here (a worktree copied from another machine), so its ignore rule is not read; GitHub's run reads it"
fi
check "check.sh writes its environment through that writer alone" "1 0" \
  "$(grep -c 'bruno_env_write' "$OPS_DIR/check.sh" || true) $(grep -c 'cat >' "$OPS_DIR/check.sh" || true)"
check "check.sh sweeps stranded check clients after bff_env_read and before it makes its own, once" "1 yes" \
  "$(grep -c 'ridge_cli clear-checks' "$OPS_DIR/check.sh" || true) $(awk '/^  bff_env_read$/ {a = NR} /ridge_cli clear-checks/ {b = NR} /ridge_cli tenant / {c = NR} END {print (a && a < b && b < c) ? "yes" : "no"}' "$OPS_DIR/check.sh")"
# Under set -e a bare assignment from a failing command ends the script, an if's condition does not:
# the sweep is a warning only while it stays `if swept=$(…); then … else WARN … fi` with no die or exit in it.
sweep_form() {
  printf '%s %s ' "$(grep -cE '^  if swept=[$][(]' "$1" || true)" "$(grep -cE '^ *swept=[$][(]' "$1" || true)"
  awk '/^  if swept=[$][(]/ {on = 1} on && /WARN the sweep of stranded check clients/ {warn = 1} on && /(^|[ ;])(die|exit)[ ;]/ {bad = 1} on && /^  fi$/ {on = 0} END {print (warn && !bad) ? "warns" : "broken"}' "$1"
}
check "check.sh runs the sweep as an if condition that warns, with no die or exit inside it" "1 0 warns" \
  "$(sweep_form "$OPS_DIR/check.sh")"

echo "== a refused write removes nothing, even through on_exit; a second signal does not cut on_exit short"
cat >"$WORK/refused.sh" <<'CHILD'
set -euo pipefail
. "$OPS_DIR/lib.sh"
REPO_DIR=$KR
log_start refusedtest x
INTERNAL_KEY=k
ADMIN_KEY=a
bruno_env_write "$KENV" 3192 c d
CHILD
fresh_dirs() { rm -rf "${WORK:?}/logs" "${WORK:?}/tmp" "${WORK:?}/ssh.calls"; mkdir -p "$WORK/tmp"; }
fresh_dirs
printf 'the committed one\n' >"$ENVS/local.yml"
rc=0
OPS_DIR=$OPS_DIR OPS_LOG_DIR=$WORK/logs TMPDIR=$WORK/tmp KR=$KR KENV=$ENVS/local.yml bash "$WORK/refused.sh" >/dev/null 2>&1 || rc=$?
check "a path git does not ignore: the run fails, naming it" "1 1" "$rc $(grep -c 'git does not ignore services/c-storage/bruno/environments/local.yml' "$WORK"/logs/*.log || true)"
check "  and the file survives the run's exit" "the committed one" "$(cat "$ENVS/local.yml")"
rm -f "$ENVS/local.yml"
cat >"$WORK/twice.sh" <<'CHILD'
set -euo pipefail
. "$OPS_DIR/lib.sh"
log_start twicetest x
mask thekey0
# a writer in a session of its own keeps the log's pipe open, so on_exit waits for it as it would for
# a stray ssh, and survives the signals sent to this script's group
python3 -I -c 'import os, time; os.setsid(); time.sleep(4)' &
touch "$READY"
sleep 10
CHILD
fresh_dirs
rc=0
OPS_DIR=$OPS_DIR OPS_LOG_DIR=$WORK/logs TMPDIR=$WORK/tmp READY=$WORK/twice.ready \
  python3 -I -c 'import os,signal,sys; signal.signal(signal.SIGINT, signal.SIG_DFL); signal.alarm(int(sys.argv[1])); os.setsid(); os.execvp(sys.argv[2], sys.argv[2:])' "$LIFE_CASE" bash "$WORK/twice.sh" >/dev/null 2>&1 &
PID=$!; live "$PID" g
for _ in $(seq 1 100); do if [ -e "$WORK/twice.ready" ]; then break; fi; sleep 0.1; done
kill -s INT -- "-$PID"
sleep 0.4
kill -s INT -- "-$PID" 2>/dev/null || true
wait "$PID" || rc=$?
PID=''
rm -f "$WORK/twice.ready"
check "a second Ctrl-C while on_exit waits: the script still exits 130" 130 "$rc"
check "  the log still searched itself for the keys, then ends on its exit" "ok   no key in this log == exit 130" "$(tail -n 2 "$WORK"/logs/*.log | tr '\n' ' ' | sed 's/ $//')"
check "  and the scratch folder is removed" 0 "$(find "$WORK/tmp" -mindepth 1 | wc -l | tr -d ' ')"

echo "== tunnel_hold leaves at once on a signal, and closes the tunnel"
cat >"$WORK/hold.sh" <<'CHILD'
set -euo pipefail
. "$OPS_DIR/lib.sh"
log_start holdtest x
ssh() { echo "$*" >>"$MARK"; }
box_ready=1
BOX_ID=i-test
tunnel_hold 30
CHILD
fresh_dirs
OPS_DIR=$OPS_DIR OPS_LOG_DIR=$WORK/logs TMPDIR=$WORK/tmp MARK=$WORK/ssh.calls bash "$WORK/hold.sh" >/dev/null 2>&1 &
PID=$!; live "$PID"
for _ in $(seq 1 100); do if [ -s "$WORK/ssh.calls" ]; then break; fi; sleep 0.1; done
SECONDS=0
kill -s TERM "$PID"
rc=0
wait "$PID" || rc=$?
PID=''
check "a connection that holds is left by a signal at once, not after the 30 s between checks (143)" "143 fast" "$rc $(if [ "$SECONDS" -lt 5 ]; then echo fast; else echo slow; fi)"
check "  the log ends on it" "== exit 143" "$(tail -n 1 "$WORK"/logs/*.log)"
check "  and the tunnel is closed (one -O exit)" 1 "$(grep -c -e '-O exit' "$WORK/ssh.calls" || true)"

echo "== ops/tunnel.sh and check.sh run whole, on stand-ins for aws and ssh, with the real c-storage behind the forward"
# A scratch clone with a local origin holds ops/ as it is here, so main_synced passes. Only two value
# lines of the clone's tunnel.sh differ from the real one: its port, so this run neither meets a
# tunnel the human holds open nor another worktree's test, and the seconds between its checks.
E2E=$WORK/e2e
mkdir -p "$E2E/fakebin" "$E2E/repo/services/c-storage/bruno/environments"
tport=$(free_port)
cport=$(free_port)
# The whole-check cases run on a free port, never check.sh's own default (3191, which a run stopped part way, or the
# human's own check, may hold): CHECK_LOCAL_PORT, and the second box's check adds 5 to it, so both must be free. The
# cases that read the port's own number or the refusal of a taken one set CHECK_LOCAL_PORT themselves, in front of the run.
free_port_pair() {
  local p n
  for n in 1 2 3 4 5 6 7 8 9 10; do
    p=$(free_port)
    if not_taken $((p + 5)); then break; fi
  done
  echo "$p"
}
CHECK_LOCAL_PORT=$(free_port_pair)
export CHECK_LOCAL_PORT
cp -R "$OPS_DIR" "$E2E/repo/ops"
cp "$REPO_DIR/services/c-storage/bruno/environments/.gitignore" "$E2E/repo/services/c-storage/bruno/environments/.gitignore"
echo 'info: {}' >"$E2E/repo/services/c-storage/bruno/opencollection.yml"
# docs/ is outside every path ci.yml checks: an edit there passes main_synced and meets the
# whole-tree check against HEAD that root-password.sh keeps.
mkdir -p "$E2E/repo/docs"
echo 'a note' >"$E2E/repo/docs/note.md"
# The scripts read the paths a push checks from ci.yml, so the clone holds the real one.
mkdir -p "$E2E/repo/.github/workflows"
cp "$REPO_DIR/.github/workflows/ci.yml" "$E2E/repo/.github/workflows/ci.yml"
sed -i.bak -e "s/^TUNNEL_PORT=3192\$/TUNNEL_PORT=$tport/" -e 's/^CHECK_EVERY=5$/CHECK_EVERY=1/' "$E2E/repo/ops/tunnel.sh"
rm -f "$E2E/repo/ops/tunnel.sh.bak"
check "the clone's tunnel.sh differs from the real one in two lines" 4 "$(diff "$OPS_DIR/tunnel.sh" "$E2E/repo/ops/tunnel.sh" | grep -c '^[<>]')"
git init -q --bare "$E2E/origin.git"
git -C "$E2E/repo" init -q
git -C "$E2E/repo" remote add origin "$E2E/origin.git"
git -C "$E2E/repo" add -A
git -C "$E2E/repo" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m main
git -C "$E2E/repo" push -q origin HEAD:refs/heads/main
e2e_sha=$(git -C "$E2E/repo" rev-parse HEAD)
build "$WORK/server-e2e" "$e2e_sha"
# The stand-in aws answers the stack (with layer four's outputs when FAKE_LAYER4 is set) and the
# function and bucket calls app.sh makes, keeping what it was given in the run's state folder.
cat >"$E2E/fakebin/aws" <<'STANDIN'
#!/bin/bash
S=${FAKE_STATE:?}
echo "aws $*" >>"$S/aws.calls"
args=("$@")
# The environment file must be gone by the next call after the one that read it: any later call that
# still finds it writes envfile.kept.
if [[ "$*" != *"lambda update-function-configuration"* ]] && [ -f "$S/envfile.path" ] && [ -f "$(cat "$S/envfile.path")" ]; then
  echo kept >"$S/envfile.kept"
fi
arg_after() { local prev='' a; for a in "${args[@]}"; do if [ "$prev" = "$1" ]; then echo "$a"; return; fi; prev=$a; done; }
case "$*" in
  *"account get-region-opt-status"*) echo ENABLED ;;
  *"describe-stacks --stack-name credo-network"*)
    echo '{"Stacks":[{"StackName":"credo-network","StackStatus":"UPDATE_COMPLETE","Outputs":[{"OutputKey":"VpcId","OutputValue":"vpc-test"},{"OutputKey":"VpcCidr","OutputValue":"10.0.0.0/16"}]}]}' ;;
  *"cloudformation describe-stacks"*)
    layer4=''
    if [ -n "${FAKE_LAYER4:-}" ]; then
      layer4=',{"OutputKey":"BffName","OutputValue":"ridge-bff"},{"OutputKey":"BffGroupId","OutputValue":"sg-0bff"},{"OutputKey":"SubnetId","OutputValue":"subnet-test"},{"OutputKey":"UiBucketName","OutputValue":"ui-test-bucket"},{"OutputKey":"AppAddress","OutputValue":"'"$FAKE_APP"'"},{"OutputKey":"ApiAddress","OutputValue":"'"$FAKE_API"'"}'
      [ -n "${FAKE_DISTID_NONE:-}" ] || layer4="$layer4"',{"OutputKey":"DistributionId","OutputValue":"E1TESTDIST"}'
    fi
    # a domain (FAKE_DOMAIN): the stack's output the company's own address is made from
    [ -z "${FAKE_DOMAIN:-}" ] || layer4="$layer4"',{"OutputKey":"Domain","OutputValue":"ridge.example.test"}'
    # a box added to the home box (FAKE_BOX2): its id, address and records disk, as the loop's outputs name them
    [ -z "${FAKE_BOX2:-}" ] || layer4="$layer4"',{"OutputKey":"MoreBoxb2Id","OutputValue":"i-test-b2"},{"OutputKey":"MoreBoxb2Address","OutputValue":"10.20.30.41"},{"OutputKey":"MoreRecordsVolumeb2Id","OutputValue":"vol-test-b2"}'
    echo '{"Stacks":[{"StackName":"ridge","StackStatus":"UPDATE_COMPLETE","Parameters":[{"ParameterKey":"Repository","ParameterValue":"test-owner/test-repo"},{"ParameterKey":"SubjectPrefix","ParameterValue":"repo:test-owner/test-repo"},{"ParameterKey":"FrontDoorKey","ParameterValue":"****"}],"Outputs":[{"OutputKey":"BoxId","OutputValue":"i-test"},{"OutputKey":"BoxAddress","OutputValue":"10.20.30.40"},{"OutputKey":"Zone","OutputValue":"ap-southeast-5a"}'"$layer4"']}]}' ;;
  # the key run's change set (ops/keys.sh front-door): the parameters are kept, executing it makes the distribution send the new key
  *"create-change-set"*) all="$*"; p=${all##*--parameters file://}; cp "${p%% *}" "$S/params.json" ;;
  *"wait change-set-create-complete"*) [ -n "${FAKE_CHANGESET:-}" ] || exit 255 ;;
  *"describe-change-set"*)
    if [ -n "${FAKE_CHANGESET:-}" ]; then cat "$FAKE_CHANGESET"; else echo "The submitted information didn't contain changes. Submit different information to create a change set."; fi ;;
  *"execute-change-set"*)
    jq -r '.[] | select(.ParameterKey == "FrontDoorKey") | .ParameterValue' "$S/params.json" >"$S/door.key"
    echo execute >>"$S/events" ;;
  *"delete-change-set"* | *"wait stack-update-complete"*) : ;;
  *"send-ssh-public-key"*)
    [ ! -e "$S/send-fails" ] || { echo "stand-in aws: send-ssh-public-key failed (the session ended)" >&2; exit 254; }
    if [[ "$*" == *"--instance-id i-test-b2 "* ]] && [ -n "${FAKE_BOX2_DOWN:-}" ]; then echo "stand-in aws: box b2 does not answer" >&2; exit 254; fi
    echo True ;;
  *"lambda update-function-code"*)
    [ -z "${FAKE_CODE_FAIL:-}" ] || { echo "stand-in aws: update-function-code failed" >&2; exit 254; }
    cp "$(arg_after --zip-file | sed 's#^fileb://##')" "$S/code.zip"
    openssl dgst -sha256 -binary "$S/code.zip" | base64 >"$S/code.sha"
    echo 1 >"$S/inprogress"
    echo Successful ;;
  *"lambda update-function-configuration"*)
    envfile=$(arg_after --environment | sed 's#^file://##')
    if [ -n "$envfile" ]; then
      echo "$envfile" >"$S/envfile.path"
      python3 -I -c 'import os,sys; print(oct(os.stat(sys.argv[1]).st_mode & 0o777)[2:])' "$envfile" >"$S/envfile.mode"
      cp "$envfile" "$S/envfile.seen"
      jq -c .Variables "$envfile" >>"$S/envfile.history"
      echo "settings $(jq -r '.Variables.FRONT_DOOR_KEYS | split(",") | length' "$envfile")" >>"$S/events"
    fi
    if [[ "$*" == *" --description "* ]]; then arg_after --description >"$S/description"; fi
    arg_after --vpc-config >"$S/vpc"
    echo Successful ;;
  *"lambda get-function-configuration"*)
    case $(arg_after --query) in
      LastUpdateStatus) if [ -f "$S/inprogress" ]; then rm -f "$S/inprogress"; echo InProgress; else echo Successful; fi ;;
      CodeSha256) if [ -n "${FAKE_BAD_SHA:-}" ]; then echo wrongchecksum; else cat "$S/code.sha"; fi ;;
      Description) if [ -n "${FAKE_RUNNING:-}" ]; then echo "$FAKE_RUNNING"; elif [ -f "$S/description" ]; then cat "$S/description"; else echo None; fi ;;
      *) echo "stand-in aws: unknown query: $*" >&2; exit 1 ;;
    esac ;;
  *"cloudfront wait distribution-deployed"*) echo deployed >>"$S/events" ;;
  *"cloudfront get-distribution-config"*)
    # the API origin's header carries the door's key (FAKE_DOOR_NONE: it carries none)
    if [ -n "${FAKE_DOOR_NONE:-}" ]; then
      echo '{"ETag":"E","DistributionConfig":{"Origins":{"Items":[{"Id":"api","CustomHeaders":{"Quantity":0}}]}}}'
    else
      printf '{"ETag":"E","DistributionConfig":{"Origins":{"Items":[{"Id":"ui","CustomHeaders":{"Quantity":0}},{"Id":"api","CustomHeaders":{"Quantity":1,"Items":[{"HeaderName":"x-front-door-key","HeaderValue":"%s"}]}}]}}}\n' "$([ -f "$S/door.key" ] && cat "$S/door.key" || echo "$FAKE_DKEY")"
    fi ;;
  *"s3 cp"*) if [[ "${args[3]:-}" == s3://*/index.html ]]; then cp "${args[2]}" "$S/index.sent"; fi ;;
  *) echo "stand-in aws: unknown: $*" >&2; exit 1 ;;
esac
STANDIN
# shellcheck disable=SC2016 # the stand-in's literal text
printf '#!/bin/sh\nif [ "${1:-}" = --version ]; then echo 4.2.0; fi\n' >"$E2E/fakebin/bru"
# The stand-in node answers the proof of a Bruno run with nothing, and runs the scripts' own commands
# (node --import tsx ...) with the real one.
REAL_NODE=$(command -v node)
# shellcheck disable=SC2016 # the stand-in's literal text
printf '#!/bin/sh\nif [ "${1:-}" = --import ]; then exec "%s" "$@"; fi\nexit 0\n' "$REAL_NODE" >"$E2E/fakebin/node"
# The stand-in ssh is the master: opening it starts the real c-storage on the forwarded port (or
# fails as ssh does with ExitOnForwardFailure when the port is taken); -O check asks whether it is
# alive, -O exit stops it; a command on the box prints the keys. FAKE_STEAL=1 takes the port first.
cat >"$E2E/fakebin/ssh" <<'STANDIN'
#!/bin/bash
S=${FAKE_STATE:?}
echo "$*" >>"$S/ssh.calls"
args=("$@")
op='' fwd='' strict=0 prev=''
for a in "${args[@]}"; do
  if [ "$prev" = -O ]; then op=$a; fi
  if [ "$prev" = -L ]; then fwd=$a; fi
  if [ "$a" = ExitOnForwardFailure=yes ]; then strict=1; fi
  prev=$a
done
# every server it starts is put on the run's list ($LIVE_LIST); the store (a Go program) ends by itself after FAKE_LIFE through a watcher forked before the exec (BOUNDED_SETSID_PY, exported by the test), the `detach` sleep by an alarm, which an exec keeps
detach() { python3 -I -c 'import os,signal,sys; signal.alarm(int(sys.argv[1])); os.setsid(); os.execv(sys.argv[2], sys.argv[2:])' "${FAKE_LIFE:-1800}" "$@"; }
listed() { local t=-; if [ "${HAVE_PS:-0}" = 1 ]; then t=$(ps -o lstart= -p "$1" 2>/dev/null | tr -s ' '); [ -n "$t" ] || t=gone; fi; [ -z "${LIVE_LIST:-}" ] || printf '%s|%s|\n' "$1" "$t" >>"$LIVE_LIST"; }
# the real store, on the forwarded port, with the keys the box's file holds (the test's own until a key run writes one)
start_store() {
  local ik=$FAKE_IKEY ak=$FAKE_AKEY
  if [ -f "$S/box/keys.env" ]; then
    ik=$(sed -n 's/^INTERNAL_ACCESS_KEY=//p' "$S/box/keys.env")
    ak=$(sed -n 's/^X_SUPER_ADMIN_KEY=//p' "$S/box/keys.env")
  fi
  mkdir -p "$S/db"
  env -i PATH="$PATH" PORT="$1" DB_PATH="$S/db/c-storage.db" INTERNAL_ACCESS_KEY="$ik" X_SUPER_ADMIN_KEY="$ak" \
    python3 -I -c "$BOUNDED_SETSID_PY" "${FAKE_LIFE:-1800}" "$FAKE_CS" </dev/null >>"$S/server.log" 2>&1 &
  echo $! >"$S/master.pid"
  listed "$!"
  for _ in $(seq 1 50); do curl -fsS -m 1 "http://127.0.0.1:$1/health" >/dev/null 2>&1 && return 0; sleep 0.1; done
  return 1
}
alive() { [ -f "$S/master.pid" ] && kill -0 "$(cat "$S/master.pid")" 2>/dev/null; }
case $op in
  check) alive && exit 0; echo "Control socket connect: No such file or directory" >&2; exit 255 ;;
  exit) if alive; then kill "$(cat "$S/master.pid")"; rm -f "$S/master.pid"; exit 0; fi; exit 255 ;;
  forward) alive && exit 0; exit 255 ;;
esac
# A run that holds a stand-in box ($S/box.real, made by the company-restore case): the three scripts that one run
# sends with `sudo bash -s -- <records folder> ...` run here, on scratch folders for /var/lib/private/c-storage,
# /etc/c-storage, /opt/c-storage and /run, with shims for what macOS lacks. A dropped connection answers as ssh does.
if [ -e "$S/box.real" ]; then
  rest=()
  seen=0
  for a in "${args[@]}"; do if [ "$seen" = 1 ]; then rest+=("$a"); fi; case $a in ec2-user@*) seen=1 ;; esac; done
  if [ "${rest[0]:-}" = sudo ] && [ "${rest[1]:-}" = bash ] && [ "${rest[3]:-}" = -- ]; then
    alive || { echo "Control socket connect: No such file or directory" >&2; exit 255; }
    box=$S/box
    sub() { sed -e "s#/var/lib/private/c-storage#$box/records#g" -e "s#/etc/c-storage#$box/etc#g" -e "s#/opt/c-storage#$box/opt#g" -e "s#/run/#$box/run/#g"; }
    sub >"$box/script.sh"
    boxargs=()
    for a in "${rest[@]:4}"; do boxargs+=("$(printf '%s' "$a" | sub)"); done
    rc=0
    PATH="$box/bin:$PATH" bash "$box/script.sh" "${boxargs[@]}" >"$box/script.out" || rc=$?
    sed "s#$box/records#/var/lib/private/c-storage#g" "$box/script.out"
    exit $rc
  fi
fi
if [ -z "$fwd" ] && printf '%s\n' "${args[@]}" | grep -qx -- '-N'; then
  detach sleep 120 </dev/null >/dev/null 2>&1 &
  echo $! >"$S/master.pid"
  listed "$!"
  exit 0
fi
if [ -n "$fwd" ]; then
  lport=$(cut -d: -f2 <<<"$fwd")
  if [ -n "${FAKE_STEAL:-}" ]; then
    python3 -I -c "import os,socket,time; os.setsid(); s=socket.socket(); s.bind(('127.0.0.1',$lport)); s.listen(5); time.sleep(60)" </dev/null >/dev/null 2>&1 &
    echo $! >"$S/thief.pid"
    listed "$!"
    sleep 0.5
  fi
  if (exec 9<>"/dev/tcp/127.0.0.1/$lport") 2>/dev/null; then
    echo "bind [127.0.0.1]:$lport: Address already in use" >&2
    if [ "$strict" = 1 ]; then echo "Could not request local forwarding." >&2; exit 255; fi
    exit 0
  fi
  echo "$lport" >"$S/lport"
  start_store "$lport" && exit 0
  echo "stand-in ssh: the server did not start" >&2
  exit 255
fi
cmd=''
seen=0
for a in "${args[@]}"; do if [ "$seen" = 1 ]; then cmd="$cmd $a"; fi; case $a in ec2-user@*) seen=1 ;; esac; done
case $cmd in
  # a key run (ops/keys.sh): a file written on the box, a file moved, the store restarted with the box's keys file
  *'cat >"$0.tmp"'*) path=${cmd##* }; mkdir -p "$S/box"; cat >"$S/box/${path##*/}"; echo "write ${path##*/}" >>"$S/events" ;;
  *"mv -f /etc/c-storage/bff.env.new /etc/c-storage/bff.env"*) [ -z "${FAKE_MV_FAIL:-}" ] || { echo "stand-in ssh: the mv failed" >&2; exit 1; }; mv -f "$S/box/bff.env.new" "$S/box/bff.env"; echo "mv bff.env" >>"$S/events" ;;
  *"rm -f /etc/c-storage/bff.env.new"*) rm -f "$S/box/bff.env.new"; echo "rm bff.env.new" >>"$S/events" ;;
  *"systemctl restart c-storage"*)
    echo restart >>"$S/events"
    if alive; then kill "$(cat "$S/master.pid")"; fi
    for _ in $(seq 1 50); do (exec 9<>"/dev/tcp/127.0.0.1/$(cat "$S/lport")") 2>/dev/null || break; sleep 0.1; done
    start_store "$(cat "$S/lport")" ;;
  *"cat /etc/c-storage/keys.env"*)
    if [ -f "$S/box/keys.env" ]; then cat "$S/box/keys.env"; else printf 'INTERNAL_ACCESS_KEY=%s\nX_SUPER_ADMIN_KEY=%s\n' "$FAKE_IKEY" "$FAKE_AKEY"; fi ;;
  *"cat /etc/c-storage/bff.env"*)
    if [ -f "$S/box/bff.env" ]; then cat "$S/box/bff.env"; else printf 'SERVICE_CODE=bff\nSERVICE_ACCESS_KEY=%s\n' "$FAKE_SKEY"; fi ;;
  *"cat /etc/audit-backbone/keys.env"*) if [ -n "${FAKE_NO_AUDIT_KEY:-}" ]; then exit 1; fi; printf 'ACTIVITY_WRITE_KEY=%s\n' "$FAKE_UKEY" ;;
  *"test -e /etc/c-storage/photo-store.env"*) if [ -n "${FAKE_PHOTO_SSH_FAIL:-}" ]; then exit 255; fi; [ -n "${FAKE_PHOTO_STORE:-}" ] || [ -f "$S/box/photo-store.env" ] ;;
  *"test -e /etc/c-storage/keys.env"*) [ -n "${FAKE_RELEASED:-}" ] ;;
  *"test -d /etc/c-storage"*) : ;;
  *"stat -c '%a %U' /etc/c-storage/photo-store.env"*) echo "600 root" ;;
  *"cat /etc/c-storage/photo-store.env"*)
    if [ -f "$S/box/photo-store.env" ]; then cat "$S/box/photo-store.env"; exit 0; fi
    printf 'PHOTO_STORE_URL=%s\nPHOTO_STORE_KEY_ID=%s\n' "$FAKE_PURL" "$FAKE_PKID"
    if [ -z "${FAKE_PHOTO_PARTIAL:-}" ]; then printf 'PHOTO_STORE_KEY_SECRET=%s\n' "$FAKE_PSEC"; fi ;;
  *"test -e /etc/c-storage/bff.env"*) [ -f "$S/bff.made" ] ;;
  *"sudo bash -s /var/lib/private/c-storage"*) cat >/dev/null; echo "${FAKE_BOX:-2048 2048 8192} " ;;
  *"sudo bash -s"*) cat >/dev/null; touch "$S/bff.made"; echo "bff.env: made"; echo "bff.env: mode 600, owner root" ;;
  *"bash -s"*) cat >/dev/null; echo "${FAKE_BOX:-2048 2048 8192} " ;;
  *"curl -fsS -m 5 http://"*"/health"*) if [ -n "${FAKE_RUNNING:-}" ]; then printf '{"status":"OK","buildVersion":"%s"}' "$FAKE_RUNNING"; else exit 7; fi ;;
  *) echo "stand-in ssh: unknown command:$cmd" >&2; exit 1 ;;
esac
STANDIN
chmod +x "$E2E/fakebin/aws" "$E2E/fakebin/bru" "$E2E/fakebin/node" "$E2E/fakebin/ssh"
export FAKE_DKEY=c0ffee11c0ffee22c0ffee33c0ffee44c0ffee55c0ffee66c0ffee77c0ffee88
export FAKE_IKEY=4f1c9e0b7a2d4c6e8f103a5b7c9d1e2f FAKE_AKEY=9a8b7c6d5e4f30211203f4e5d6c7b8a9 FAKE_SKEY=5d6e7f8091a2b3c4d5e6f708192a3b4c FAKE_UKEY=0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f9
export FAKE_PURL=https://r2-test-host.invalid/photo-bucket FAKE_PKID=7b1e5d0c9a3f42e8b6d4a1c0e9f87d65 FAKE_PSEC=3c9e1f7a5b2d4086a1c3e5f7092b4d6e8a0c2e4f61739b5d7f1a3c5e7092b4d6
export RIDGE_SCRIPTS_DIR=$REPO_DIR/scripts
export PATH="$E2E/fakebin:$PATH"
# By hand, as the human runs it: in GitHub's job GITHUB_ACTIONS is set, and mask then writes
# ::add-mask::<key> to the terminal, which is not a leak (the mask case below runs with it set).
unset GITHUB_ACTIONS
KEYS=$E2E/repo/services/c-storage/bruno/environments/ridge-tunnel.yml
S=''
RC=0
LPID=''
e2e_fresh() { # <name> [<c-storage binary>]: a state folder for the stand-ins and a log folder, for one run
  S=$E2E/state-$1
  rm -rf "${S:?}" "${E2E:?}/logs-$1"
  mkdir -p "$S"
  export FAKE_STATE=$S OPS_LOG_DIR=$E2E/logs-$1 FAKE_CS=${2:-$WORK/server-e2e}
}
e2e_launch() { # <script> <args...>: in its own session with SIGINT at its default, as a terminal's foreground job, ended by its own alarm after LIFE_RUN
  (cd "$E2E/repo" && exec python3 -I -c 'import os,signal,sys; signal.signal(signal.SIGINT, signal.SIG_DFL); signal.alarm(int(os.environ["FAKE_LIFE"])); os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])' bash "ops/$1" "${@:2}") >"$S/out" 2>&1 &
  LPID=$!; live "$LPID" g
}
e2e_run() { # <script> <args...>: runs it whole in the clone and waits for its end (a run that holds is killed after 40 s: RC 999)
  e2e_launch "$@"
  e2e_reap 40
}
e2e_wait() { # <text> <seconds>: until the run's terminal output holds it
  for _ in $(seq 1 $(($2 * 10))); do if grep -qF -- "$1" "$S/out" 2>/dev/null; then return 0; fi; sleep 0.1; done
  return 1
}
e2e_ended() { grep -q '^== exit' "$OPS_LOG_DIR"/*.log 2>/dev/null; }
e2e_reap() { # <seconds>: waits for LPID to end, sets RC (999, and its group and master killed, after the seconds)
  for _ in $(seq 1 $(($1 * 10))); do if e2e_ended; then break; fi; sleep 0.1; done
  if e2e_ended; then
    RC=0
    wait "$LPID" || RC=$?
  else
    kill -9 -- "-$LPID" 2>/dev/null || true
    if [ -f "$S/master.pid" ]; then kill "$(cat "$S/master.pid")" 2>/dev/null || true; fi
    RC=999
  fi
  LPID=''
}
master_state() { if [ -f "$S/master.pid" ] && kill -0 "$(cat "$S/master.pid")" 2>/dev/null; then echo alive; else echo gone; fi; }
file_state() { if [ -e "$1" ]; then echo there; else echo gone; fi; }
sum_of() { cksum <"$1" 2>/dev/null || echo none; }
keys_seen() { cat "$OPS_LOG_DIR"/*.log "$S/out" | grep -cE "$FAKE_IKEY|$FAKE_AKEY" || true; }
last2() { tail -n 2 "$OPS_LOG_DIR"/*.log | tr '\n' ' ' | sed 's/ $//'; }
# hold_port <port>: a listener that speaks no HTTP, in PID
hold_port() {
  python3 -I -c "import socket, time
s = socket.socket(); s.bind(('127.0.0.1', $1)); s.listen(5); time.sleep(30)" &
  PID=$!; live "$PID"
  for _ in $(seq 1 25); do if port_taken "$1"; then break; fi; sleep 0.2; done
}

# A run held open: it replaces a keys file an earlier run left, and holds.
e2e_fresh held
printf 'an earlier run left this\n' >"$KEYS"
chmod 644 "$KEYS"
e2e_launch tunnel.sh ridge
held_s=$S
held_pid=$LPID
if e2e_wait "this run's service" 30; then ready=ready; else ready='not ready'; fi
check "the tunnel says ready" ready "$ready"
check "  after its four steps" 4 "$(grep -c '^\[[1-4]/4\]' "$S/out" || true)"
check "  with /health naming the commit of main it reached" 1 "$(grep -c "^ok   /health names $e2e_sha, a commit of main" "$S/out" || true)"
check "  and the endpoint's hour as a clock time" 1 "$(grep -cE "^ready: http://127.0.0.1:$tport is ridge's c-storage, until Ctrl-C or [0-9]{2}:[0-9]{2} \(the endpoint's hour\)" "$S/out" || true)"
check "  replacing the file an earlier run left, and saying so" 1 "$(grep -c '^note: replacing a keys file an earlier run left' "$S/out" || true)"
check "the keys file is 0600 and holds ridge's two keys" "$KEYS 2" "$(find "$KEYS" -perm 600) $(grep -cE "$FAKE_IKEY|$FAKE_AKEY" "$KEYS" || true)"
check "the forward is asked to fail if it cannot bind, for this port" "1 1" \
  "$(grep -c 'ExitOnForwardFailure=yes' "$S/ssh.calls" || true) $(grep -c -e "-L 127.0.0.1:$tport:" "$S/ssh.calls" || true)"
check "  to the stack's BoxAddress, from the box" 1 "$(grep -c -e "-L 127.0.0.1:$tport:10.20.30.40:$BOX_PORT" "$S/ssh.calls" || true)"
check "the real c-storage answers /health through the port" "$e2e_sha" "$(curl -fsS -m 5 "http://127.0.0.1:$tport/health" | jq -r .buildVersion)"
sleep 2
check "the run holds: two seconds on, it has not ended" no "$(if e2e_ended; then echo yes; else echo no; fi)"
sum_first=$(sum_of "$KEYS")
# a second run while the first holds the port
e2e_fresh second
e2e_run tunnel.sh ridge
check "a second run is refused at the port, naming it" "1 1" "$RC $(grep -c "something already answers on 127.0.0.1:$tport" "$OPS_LOG_DIR"/*.log || true)"
check "  before any aws call or ssh" "gone gone" "$(file_state "$S/aws.calls") $(file_state "$S/ssh.calls")"
check "  leaving the first run's keys file as it was" "$sum_first" "$(sum_of "$KEYS")"
# the drop: the first run's master dies
S=$held_s
export FAKE_STATE=$S OPS_LOG_DIR=$E2E/logs-held
# a dropped connection leaves no master: the process is killed and its pid file goes, as -O exit
# does. (Killed alone, a child nobody reaps stays a zombie that kill -0 still finds, as in a
# container whose first process reaps nothing.)
kill "$(cat "$S/master.pid")"
rm -f "$S/master.pid"
LPID=$held_pid
e2e_reap 20
check "a tunnel that drops ends the command with exit 1" 1 "$RC"
check "  the log names the drop" 1 "$(grep -c '^error: the tunnel dropped' "$OPS_LOG_DIR"/*.log || true)"
check "  the keys file is removed" gone "$(file_state "$KEYS")"
check "  the tunnel is closed (one -O exit), and the log ends on its exit" "1 == exit 1" "$(grep -c -e '-O exit' "$S/ssh.calls" || true) $(tail -n 1 "$OPS_LOG_DIR"/*.log)"
check "  with no key in the log or the terminal" 0 "$(keys_seen)"

# every way a held run is ended from outside
for sig in INT:130 TERM:143 HUP:129; do
  name=${sig%%:*} code=${sig##*:}
  e2e_fresh "sig-$name"
  rm -f "$KEYS"
  e2e_launch tunnel.sh ridge
  e2e_wait "this run's service" 30 || true
  kill -s "$name" -- "-$LPID"
  e2e_reap 20
  check "$name: the command exits $code" "$code" "$RC"
  check "$name: the keys file is removed, and the tunnel's master stopped" "gone gone" "$(file_state "$KEYS") $(master_state)"
  check "$name: the log searched itself for the keys, found none, and ends on the code" "ok   no key in this log == exit $code" "$(last2)"
  check "$name: no key reached the log or the terminal" 0 "$(keys_seen)"
done

# in GitHub's job, each key is masked as it is read: the two of the box's, and the access key made here
e2e_fresh masks
rm -f "$KEYS"
GITHUB_ACTIONS=true e2e_launch tunnel.sh ridge
e2e_wait "this run's service" 30 || true
kill -s INT -- "-$LPID"
e2e_reap 20
check "with GITHUB_ACTIONS set, the run masks its three keys and the box's private address" "130 4" "$RC $(grep -c '^::add-mask::' "$S/out" || true)"

# /health must name a commit of main before anything is written
health_case() { # <name> <c-storage binary> <what the refusal says>
  e2e_fresh "health-$1" "$2"
  rm -f "$KEYS"
  e2e_run tunnel.sh ridge
  check "a c-storage that is $1 stops the run, naming why" "1 1" "$RC $(grep -c "^error: /health.*$3" "$OPS_LOG_DIR"/*.log || true)"
  check "  with no keys file written, and the tunnel closed" "gone gone 1" "$(file_state "$KEYS") $(master_state) $(grep -c -e '-O exit' "$S/ssh.calls" || true)"
}
health_case dev "$WORK/server-dev" "names no commit"
health_case other "$WORK/server-other" "which origin/main does not hold"

# a listener that speaks no HTTP holds the port: refused before anything opens, and a file there is left
e2e_fresh silent
hold_port "$tport"
printf 'the first run keys\n' >"$KEYS"
e2e_run tunnel.sh ridge
stop_server
check "a listener that speaks no HTTP holds the port: the run is refused, naming it" "1 1" "$RC $(grep -c "something already answers on 127.0.0.1:$tport" "$OPS_LOG_DIR"/*.log || true)"
check "  before any aws call or ssh" "gone gone" "$(file_state "$S/aws.calls") $(file_state "$S/ssh.calls")"
check "  and the file already there is as it was" "the first run keys" "$(cat "$KEYS")"
rm -f "$KEYS"

# the port taken between the check and the bind
e2e_fresh stolen
FAKE_STEAL=1 e2e_run tunnel.sh ridge
if [ -f "$S/thief.pid" ]; then kill "$(cat "$S/thief.pid")" 2>/dev/null || true; fi
check "a port taken after the check fails the open, naming both causes" "1 1" "$RC $(grep -c "^error: the box does not answer through the endpoint, or 127.0.0.1:$tport could not be bound" "$OPS_LOG_DIR"/*.log || true)"
check "  and no keys file is written" gone "$(file_state "$KEYS")"

# invented data alone, before any aws call
e2e_fresh other-env
e2e_run tunnel.sh other
check "an environment other than ridge is refused, naming why" "1 1" "$RC $(grep -c '^error: tunnel.sh holds the environments that keep invented data alone (ridge fjord)' "$OPS_LOG_DIR"/*.log || true)"
check "  before any aws call or ssh" "gone gone" "$(file_state "$S/aws.calls") $(file_state "$S/ssh.calls")"

# a keys file git would not ignore is refused before any aws call
e2e_fresh not-ignored
mv "$E2E/repo/services/c-storage/bruno/environments/.gitignore" "$E2E/not-ignored.off"
e2e_run tunnel.sh ridge
mv "$E2E/not-ignored.off" "$E2E/repo/services/c-storage/bruno/environments/.gitignore"
check "a keys file git does not ignore stops the run" "1 1" "$RC $(grep -c '^error: git does not ignore services/c-storage/bruno/environments/ridge-tunnel.yml' "$OPS_LOG_DIR"/*.log || true)"
check "  before any aws call" gone "$(file_state "$S/aws.calls")"

check "the tunnel's port is fixed: no override" "3192 0" "$(sed -n 's/^TUNNEL_PORT=//p' "$OPS_DIR/tunnel.sh") $(grep -c 'TUNNEL_PORT:-' "$OPS_DIR/tunnel.sh" || true)"
rc=0
out=$(bash "$OPS_DIR/tunnel.sh" 2>&1) || rc=$?
check "tunnel.sh with no environment prints its usage and exits 2" "2 usage: ops/tunnel.sh <env> [--box <name>]" "$rc $out"

# check.sh refuses a taken port, whatever answers on it, before any aws call
start_server "$WORK/server-new"
port=${URL#http://127.0.0.1:}
port=${port%/health}
e2e_fresh check-http
CHECK_LOCAL_PORT=$port e2e_run check.sh ridge
stop_server
check "check.sh refuses a port with c-storage on it, with its message" "1 1" \
  "$RC $(grep -c "^error: something already answers on 127.0.0.1:$port: free it, or set CHECK_LOCAL_PORT" "$OPS_LOG_DIR"/*.log || true)"
check "  before any aws call" gone "$(file_state "$S/aws.calls")"
e2e_fresh check-silent
hold_port "$cport"
CHECK_LOCAL_PORT=$cport e2e_run check.sh ridge
stop_server
check "  and a listener that speaks no HTTP too" "1 gone" "$RC $(file_state "$S/aws.calls")"

echo "== layer four's reads of AWS, on hand-written answers (rows 21, 22, 26, 27)"
tcp() { # <port> <ranges json> <group ids...>: one IpPermission, as describe-security-groups shows it
  local port=$1 ranges=$2 pairs
  shift 2
  if [ $# -eq 0 ]; then pairs='[]'; else pairs=$(printf '%s\n' "$@" | jq -R '{GroupId: .}' | jq -sc .); fi # a rule to a range names no group
  jq -nc --argjson p "$port" --argjson r "$ranges" --argjson g "$pairs" \
    '{IpProtocol: "tcp", FromPort: $p, ToPort: $p, IpRanges: $r, Ipv6Ranges: [], PrefixListIds: [], UserIdGroupPairs: $g}'
}
none='[]'
anywhere='[{"CidrIp":"0.0.0.0/0"}]'
eg='["sg-ep"]'
ssh_rule=$(tcp 22 "$none" sg-ep)
app_rule=$(tcp "$BOX_PORT" "$none" sg-bff)
rules() { jq -sc . <<<"$*"; }
# the activity log's writing port (row 12 of docs/plans/2026-11-12-activity-log.md): the box admits it from the BFF's group too
audit_rule=$(tcp "$AUDIT_PORT" "$none" sg-bff)
check "before layer four the box admits ssh from the endpoint's group alone" yes "$(box_rules_verdict "$(rules "$ssh_rule")" "$eg" '' "$BOX_PORT")"
check "with layer four it admits ssh from the endpoint's group and c-storage's port from the BFF's group" yes \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$app_rule" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "  in any order" yes "$(box_rules_verdict "$(rules "$app_rule" "$audit_rule" "$ssh_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "c-storage's port open before layer four is refused" no "$(box_rules_verdict "$(rules "$ssh_rule" "$app_rule")" "$eg" '' "$BOX_PORT")"
check "layer four without the BFF's rule is refused" no "$(box_rules_verdict "$(rules "$ssh_rule" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "c-storage's port from an address range is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$(tcp "$BOX_PORT" "$anywhere" sg-bff)" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "c-storage's port from another group is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$(tcp "$BOX_PORT" "$none" sg-other)" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "c-storage's port from two groups is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$(tcp "$BOX_PORT" "$none" sg-bff sg-other)" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "a third rule (another port) is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$app_rule" "$audit_rule" "$(tcp 8080 "$none" sg-bff)")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "ssh from another group than the endpoint's is refused" no \
  "$(box_rules_verdict "$(rules "$(tcp 22 "$none" sg-other)" "$app_rule" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "ssh from anywhere is refused" no \
  "$(box_rules_verdict "$(rules "$(tcp 22 "$anywhere" sg-ep)" "$app_rule" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "no ssh rule is refused" no "$(box_rules_verdict "$(rules "$app_rule" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "with the log's port the box admits ssh, c-storage's port and the log's port from the BFF's group" yes \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$app_rule" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "  in any order" yes "$(box_rules_verdict "$(rules "$audit_rule" "$ssh_rule" "$app_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "  a ridge without the log's rule reads red, the stack run having to come before the code that uses it (the step 6 pin)" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$app_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "  the log's port from an address range is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$app_rule" "$(tcp "$AUDIT_PORT" "$anywhere" sg-bff)")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "  the log's port from another group is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$app_rule" "$(tcp "$AUDIT_PORT" "$none" sg-other)")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "  a fourth rule (another port) beside the log's is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$app_rule" "$audit_rule" "$(tcp 8080 "$none" sg-bff)")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "  the log's rule without c-storage's is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$audit_rule")" "$eg" sg-bff "$BOX_PORT" "$AUDIT_PORT")"
check "  the log's port open before layer four is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$audit_rule")" "$eg" '' "$BOX_PORT" "$AUDIT_PORT")"
check "  the log's port when no log port is asked for is refused" no \
  "$(box_rules_verdict "$(rules "$ssh_rule" "$app_rule" "$audit_rule")" "$eg" sg-bff "$BOX_PORT")"

egress_rule=$(tcp "$BOX_PORT" "$none" sg-box)
audit_egress=$(tcp "$AUDIT_PORT" "$none" sg-box)
# the stack's third rule (BffGroup): https to S3, the only route out; describe-security-groups adds its Description
https_egress=$(tcp 443 '[{"CidrIp":"0.0.0.0/0","Description":"https to S3, the only route out"}]')
check "the BFF's group sends to c-storage's port and the log's port on the box's group and https out, and admits nothing" yes \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$https_egress")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  in any order" yes \
  "$(bff_rules_verdict "$(rules "$https_egress" "$audit_egress" "$egress_rule")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  the https rule without its description reads the same" yes \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$(tcp 443 "$anywhere")")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  the two box ports without the https rule read red, the stack run having to come before the watch" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  a fourth egress rule (all traffic) is refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$https_egress" '{"IpProtocol":"-1","IpRanges":[{"CidrIp":"0.0.0.0/0"}],"Ipv6Ranges":[],"PrefixListIds":[],"UserIdGroupPairs":[]}')" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  a fourth egress rule (another port) is refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$https_egress" "$(tcp 8080 "$none" sg-box)")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  https to another address range is refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$(tcp 443 '[{"CidrIp":"10.0.0.0/8"}]')")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  another port to anywhere in place of https is refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$(tcp 80 "$anywhere")")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  https to a group in place of the range is refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$(tcp 443 "$none" sg-other)")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  https to the range and a group together is refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$(tcp 443 "$anywhere" sg-other)")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  two https rules are refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$https_egress" "$(tcp 443 "$anywhere")")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  egress to an address range on c-storage's port is refused" no \
  "$(bff_rules_verdict "$(rules "$(tcp "$BOX_PORT" "$anywhere" sg-box)" "$audit_egress" "$https_egress")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  egress to another group on c-storage's port is refused" no \
  "$(bff_rules_verdict "$(rules "$(tcp "$BOX_PORT" "$none" sg-other)" "$audit_egress" "$https_egress")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  the log's egress to an address range is refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$(tcp "$AUDIT_PORT" "$anywhere" sg-box)" "$https_egress")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  the log's egress to another group is refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$(tcp "$AUDIT_PORT" "$none" sg-other)" "$https_egress")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  c-storage's rule and https alone read red (the step 6 pin)" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$https_egress")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  the log's egress and https without c-storage's are refused" no \
  "$(bff_rules_verdict "$(rules "$audit_egress" "$https_egress")" '[]' sg-box "$BOX_PORT" "$AUDIT_PORT")"
check "  three rules when no log port is asked for are refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$https_egress")" '[]' sg-box "$BOX_PORT")"
check "  an ingress rule beside the three is refused" no \
  "$(bff_rules_verdict "$(rules "$egress_rule" "$audit_egress" "$https_egress")" "$(rules "$(tcp 443 "$none" sg-bff)")" sg-box "$BOX_PORT" "$AUDIT_PORT")"

# The function as BFF_FN_QUERY reads it: the names of its variables, and the two non-secret values; never a key's value.
fn='{"VpcConfig":{"SubnetIds":["subnet-test"],"SecurityGroupIds":["sg-bff"]},"Description":"abc","Names":["C_STORAGE_URL","INTERNAL_ACCESS_KEY","SERVICE_CODE","SERVICE_ACCESS_KEY","APP_ORIGIN","FRONT_DOOR_KEYS","AUDIT_URL","AUDIT_KEY","BODY_ENCODING","ENV_NAME"],"AppOrigin":"https://app.example.test","Url":"u","BodyEncoding":"off"}'
check "the function is read by names and two non-secret values, never its variables whole" 0 "$(printf '%s' "$BFF_FN_QUERY" | grep -c 'INTERNAL_ACCESS_KEY\|SERVICE_ACCESS_KEY\|Environment.Variables}' || true)"
check "  and the query asks for the names, the origin and the storage address" 3 "$(printf '%s' "$BFF_FN_QUERY" | grep -o 'keys(Environment.Variables\|Variables.APP_ORIGIN\|Variables.C_STORAGE_URL' | wc -l | tr -d ' ')"
check "the function sits in ridge's subnet under the BFF's group alone" yes "$(function_network_verdict "$fn" subnet-test sg-bff)"
check "  another subnet is refused" no "$(function_network_verdict "$fn" subnet-other sg-bff)"
check "  a second group is refused" no "$(function_network_verdict "$(jq -c '.VpcConfig.SecurityGroupIds += ["sg-box"]' <<<"$fn")" subnet-test sg-bff)"
check "  a function out of the VPC is refused" no "$(function_network_verdict "$(jq -c '.VpcConfig = {SubnetIds: [], SecurityGroupIds: []}' <<<"$fn")" subnet-test sg-bff)"
check "the function holds the ten variables" "$BFF_ENV_NAMES" "$(function_env_names "$fn")"
check "  and the super-admin key among them is seen" "APP_ORIGIN,AUDIT_KEY,AUDIT_URL,BODY_ENCODING,C_STORAGE_URL,ENV_NAME,FRONT_DOOR_KEYS,INTERNAL_ACCESS_KEY,SERVICE_ACCESS_KEY,SERVICE_CODE,X_SUPER_ADMIN_KEY" \
  "$(function_env_names "$(jq -c '.Names += ["X_SUPER_ADMIN_KEY"]' <<<"$fn")")"
check "  a function with no environment is seen" "" "$(function_env_names '{}')"
check "the function's BODY_ENCODING is read from the one query, and none reads as empty" "off on none none" \
  "$(function_body_encoding "$fn") $(function_body_encoding "$(jq -c '.BodyEncoding = "on"' <<<"$fn")") $(function_body_encoding "$(jq -c 'del(.BodyEncoding)' <<<"$fn")" | grep . || echo none) $(function_body_encoding '{}' | grep . || echo none)"
check "  and the query asks for it" 1 "$(printf '%s' "$BFF_FN_QUERY" | grep -c 'BodyEncoding: Environment.Variables.BODY_ENCODING' || true)"
# body_encoding_of (the body encoding of a deployed environment): on for every one, ridge as production, an explicit word wins, nothing else is taken
check "body encoding: ridge, production and an unlisted name are all on" "on on on" \
  "$(bash -c '. "$1/lib.sh"; unset BODY_ENCODING; body_encoding_of ridge' _ "$OPS_DIR") $(bash -c '. "$1/lib.sh"; unset BODY_ENCODING; body_encoding_of prod' _ "$OPS_DIR") $(bash -c '. "$1/lib.sh"; unset BODY_ENCODING; body_encoding_of ridge-two' _ "$OPS_DIR")"
check "  an explicit BODY_ENCODING wins, either way: off for ridge, on for production" "off on" \
  "$(BODY_ENCODING=off bash -c '. "$1/lib.sh"; body_encoding_of ridge' _ "$OPS_DIR") $(BODY_ENCODING=on bash -c '. "$1/lib.sh"; body_encoding_of prod' _ "$OPS_DIR")"
check "  an empty BODY_ENCODING counts as none: ridge and production are on" "on on" \
  "$(BODY_ENCODING='' bash -c '. "$1/lib.sh"; body_encoding_of ridge' _ "$OPS_DIR") $(BODY_ENCODING='' bash -c '. "$1/lib.sh"; body_encoding_of prod' _ "$OPS_DIR")"
body_refused=$(BODY_ENCODING=maybe bash -c '. "$1/lib.sh"; body_encoding_of ridge' _ "$OPS_DIR" 2>&1 || true)
check "  any other word is refused by name, whatever the environment" "error: BODY_ENCODING must be on or off, not 'maybe'" "$body_refused"
# the environment's name is the first part of every photo's key and the BFF takes a lowercase word alone: a name that is not one stops the settings before aws is called
env_refused=$(bash -c '. "$1/lib.sh"; AUDIT_KEY=a PHOTO_STORE_READ=1 ENVNAME="$2" bff_settings_set k' _ "$OPS_DIR" 'Ridge' 2>&1 || true)
check "  an environment named with a capital is refused by name before the function is touched, as is one that opens with a digit" "error: ENV_NAME must be a lowercase word of at most 31 letters, digits and hyphens, not 'Ridge' error: ENV_NAME must be a lowercase word of at most 31 letters, digits and hyphens, not '1ridge'" \
  "$env_refused $(bash -c '. "$1/lib.sh"; AUDIT_KEY=a PHOTO_STORE_READ=1 ENVNAME="$2" bff_settings_set k' _ "$OPS_DIR" '1ridge' 2>&1 || true)"
# The whole runs below on stand-ins that answer plain calls (the check's edge, the deploy's page) name BODY_ENCODING=off, which
# wins over the kind, so their reads stay plain; the cases of the sealed path name it empty (none: on) and use the sealed stand-in.
export BODY_ENCODING=off
check "the function's APP_ORIGIN is the app's address, with or without a trailing slash on the address" "yes yes" \
  "$(function_origin_verdict "$fn" https://app.example.test) $(function_origin_verdict "$fn" https://app.example.test/)"
check "  another address, an origin with a path, and no origin at all are refused" "no no no no" \
  "$(function_origin_verdict "$fn" https://other.example.test) $(function_origin_verdict "$fn" https://app.example.test/x) $(function_origin_verdict "$(jq -c 'del(.AppOrigin)' <<<"$fn")" https://app.example.test) $(function_origin_verdict "$fn" '')"

pab='{"PublicAccessBlockConfiguration":{"BlockPublicAcls":true,"IgnorePublicAcls":true,"BlockPublicPolicy":true,"RestrictPublicBuckets":true}}'
statement='{"Effect":"Allow","Principal":{"Service":"cloudfront.amazonaws.com"},"Action":"s3:GetObject","Resource":"arn:aws:s3:::b/*","Condition":{"StringEquals":{"AWS:SourceArn":"arn:aws:cloudfront::123:distribution/E1ABC"}}}'
policy_of() { jq -nc --arg p "$(jq -nc --argjson st "$1" '{Version: "2012-10-17", Statement: $st}')" '{Policy: $p}'; }
check "the bucket blocks every public path and admits the distribution alone" yes "$(bucket_verdict "$pab" "$(policy_of "[$statement]")")"
check "  a block switched off is refused" no "$(bucket_verdict "$(jq -c '.PublicAccessBlockConfiguration.BlockPublicPolicy = false' <<<"$pab")" "$(policy_of "[$statement]")")"
check "  a second statement is refused" no "$(bucket_verdict "$pab" "$(policy_of "[$statement, $(jq -c '.Principal = "*"' <<<"$statement")]")")"
check "  a policy for everyone is refused" no "$(bucket_verdict "$pab" "$(policy_of "[$(jq -c '.Principal = "*"' <<<"$statement")]")")"
check "  a policy with no source condition is refused" no "$(bucket_verdict "$pab" "$(policy_of "[$(jq -c 'del(.Condition)' <<<"$statement")]")")"
check "  no policy at all is refused" no "$(bucket_verdict "$pab" '{}')"

sha1=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
check "/health, the function's description and index.html's metadata name one commit" yes "$(commits_agree "$sha1" "$sha1" "$sha1")"
check "  a function a deploy behind is refused" no "$(commits_agree "$sha1" "$other" "$sha1")"
check "  an index.html a deploy behind is refused" no "$(commits_agree "$sha1" "$sha1" "$other")"
check "  a stub function (no description) is refused" no "$(commits_agree "$sha1" '' "$sha1")"
check "  and no commit at all is refused" no "$(commits_agree '' '' '')"
check "index.html's commit is read from CloudFront's headers" "$sha1" "$(meta_commit "$(printf 'http/2 200\nx-amz-meta-commit: %s\netag: "x"' "$sha1")")"

echo "== through the app's address, on a stand-in edge (rows 10, 23, 25: the check's reads, each red when its behaviour breaks)"
cat >"$WORK/edge.py" <<'PY'
import hashlib, io, json, os, sys
from http.client import HTTPMessage
from http.server import BaseHTTPRequestHandler, HTTPServer
MODE, PASS, NAME, CODE = os.environ.get('FAKE_EDGE_MODE', ''), os.environ['FAKE_EDGE_PASS'], os.environ['FAKE_EDGE_NAME'], os.environ['FAKE_EDGE_CODE']
HANDLE = 'handle-' + 'x' * 12
# a sign-in mints a handle of its own and keeps the device it came from; a handle used from another device (or none) is ended and refused, as the product does (MODE device-unchecked: it is not; MODE second-signin-fails: the run's second sign-in is refused, so the check holds no handle to copy)
sessions = {}
PAGE = b'<!doctype html><html><body><div id="root"></div></body></html>'
PAGE_ON = b'<!doctype html><html><head><meta name="credo-body-encoding" content="on"></head><body><div id="root"></div></body></html>'
# The product's sealed body (shared/src/tunnel.ts), in a few lines: the nonce, then the bytes and an 8-byte check of them
# XORed with the SHA-256 of the seed and the nonce. A case holds these lines to the product's own codec, each way.
SEED = b'credo/body-encoding/1:7c1e4d0a9b52'
def xor(data, key): return bytes(b ^ key[i % len(key)] for i, b in enumerate(data))
def seal(plain, nonce):
    return nonce + xor(plain + hashlib.sha256(plain).digest()[:8], hashlib.sha256(SEED + nonce).digest())
def unseal(sealed):
    if len(sealed) < 24: return None
    opened = xor(sealed[16:], hashlib.sha256(SEED + sealed[:16]).digest())
    plain, check = opened[:-8], opened[-8:]
    return plain if hashlib.sha256(plain).digest()[:8] == check else None
# The stand-in edge is `on` while the flag file exists: its page carries the body-encoding meta, and a plain call to /api/
# is the BFF's 406 (the check's reads name no plain route). The tunnel answers either way, as the BFF does.
def on(): return os.path.exists(os.environ.get('FAKE_EDGE_SEALED_FLAG', '/nonexistent'))
def refused(path, tunnelled):
    return on() and path.startswith('/api/') and not tunnelled
class H(BaseHTTPRequestHandler):
    tunnelled = False
    def tunnel(self):
        sealed = self.rfile.read(int(self.headers.get('content-length') or 0))
        plain = unseal(sealed)
        if plain is None: return self.reply(400, b'{}')
        call = json.loads(plain)
        out = {}
        def capture(status, body=b'', ctype='application/json', cached=False, extra=None):
            out.update(status=status, body=body, ctype=ctype)
        headers = HTTPMessage()
        for k, v in call['headers'].items(): headers[k] = v
        payload = json.dumps(call['body']).encode() if 'body' in call else b''
        headers['content-length'] = str(len(payload))
        self.tunnelled, self.reply, self.headers, self.path, self.rfile = True, capture, headers, call['path'], io.BytesIO(payload)
        getattr(self, 'do_' + call['method'])()
        del self.reply
        answer = {'status': out['status'], 'type': out['ctype'] if out['body'] else None, 'text': out['body'].decode()}
        self.reply(200, seal(json.dumps(answer).encode(), os.urandom(16)), 'application/octet-stream', extra={'cache-control': 'no-store'})
    def log_message(self, *a): pass
    def reply(self, status, body=b'', ctype='application/json', cached=False, extra=None):
        self.send_response(status)
        self.send_header('content-type', ctype)
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.send_header('content-length', str(len(body)))
        self.send_header('x-cache', 'Hit from cloudfront' if cached else 'Miss from cloudfront')
        self.end_headers()
        self.wfile.write(body)
    def body(self):
        n = int(self.headers.get('content-length') or 0)
        return json.loads(self.rfile.read(n) or b'{}')
    def live(self):
        kept = sessions.get(self.headers.get('x-auth-id') or '')
        if not kept or kept['ended']: return False
        if MODE != 'device-unchecked' and kept['device'] != self.headers.get('x-device-id'):
            kept['ended'] = True
            return False
        return True
    def known(self):
        code = self.headers.get('x-client-code') or ''
        # FAKE_EDGE_ANYCODE: the whole check's client, whose code carries the date, is known (the open reads' check-no-such-client is not)
        return code == CODE or (os.environ.get('FAKE_EDGE_ANYCODE') != None and code.startswith('check-2'))
    def do_GET(self):
        path = self.path.split('?')[0]
        if refused(path, self.tunnelled): return self.reply(406, b'{"error":"Not acceptable"}')
        if path == '/index.html' and os.environ.get('FAKE_EDGE_COMMIT'):
            return self.reply(200, PAGE_ON if on() else PAGE, 'text/html', extra={'x-amz-meta-commit': os.environ['FAKE_EDGE_COMMIT']})
        if path == '/login': return self.reply(200, PAGE, 'text/html')
        if path == '/health':
            if MODE == 'health-leak': return self.reply(200, b'{"status":"OK","buildVersion":"abc"}')
            return self.reply(200, PAGE, 'text/html')
        if path == '/api/health':
            return self.reply(404, b'{"status":"OK","buildVersion":"abc"}' if MODE == 'api-health-leak' else b'{"error":"Not found"}')
        if path == '/api/operator/me':
            return self.reply(200, b'{"operator":{"name":"x"}}') if MODE == 'operator-open' else self.reply(401, b'{}')
        if path == '/api/config':
            code = self.headers.get('x-client-code')
            if code is None: return self.reply(400, b'{}')
            if not self.known():
                return self.reply(200, PAGE, 'text/html') if MODE == 'unknown-is-page' else self.reply(404, b'{}')
            return self.reply(200, json.dumps({'config': {'name': ('Check ' + code) if os.environ.get('FAKE_EDGE_ANYCODE') else NAME}, 'version': 'v'}).encode(), cached=(MODE == 'cached'))
        if path == '/api/auth/me':
            ok = self.known() and self.live()
            return self.reply(200, b'{"user":{"name":"root","root":true}}') if ok else self.reply(401, b'{}')
        self.reply(404, b'{}')
    def do_POST(self):
        path = self.path.split('?')[0]
        if path == '/api/request': return self.tunnel()
        if refused(path, self.tunnelled): return self.reply(406, b'{"error":"Not acceptable"}')
        if path == '/api/auth/sign-in':
            b = self.body()
            if self.known() and b.get('name') == 'root' and b.get('password') == PASS and not (MODE == 'second-signin-fails' and len(sessions) == 1):
                handle = HANDLE + '-' + str(len(sessions))  # a new sign-in is a new session, as the check's second pass through a company's own address makes
                sessions[handle] = {'device': self.headers.get('x-device-id'), 'ended': False}
                return self.reply(200, json.dumps({'authId': handle, 'expiresAt': 1, 'user': {'name': 'root', 'root': True}}).encode())
            return self.reply(401, b'{}')
        if path == '/api/customers':
            b = self.body()
            # FAKE_EDGE_NOADD_FLAG: while the file exists the add fails (the customer is not made, so no record id)
            if os.path.exists(os.environ.get('FAKE_EDGE_NOADD_FLAG', '/nonexistent')):
                return self.reply(500, b'{}')
            if self.known() and self.live() and b.get('code') == 'CHK-1':
                return self.reply(200, json.dumps({'v': '1', 'record': {'id': 'rec-0001', 'code': 'CHK-1', 'name': b.get('name')}, 'copy': {'before': '', 'after': '1'}}).encode())
            return self.reply(401, b'{}')
        if path == '/api/auth/sign-out':
            kept = sessions.get(self.headers.get('x-auth-id') or '')
            if kept and MODE != 'no-sign-out': kept['ended'] = True
            return self.reply(204)
        if path == '/api/operator/passkey/options':
            # the relying party is the app's host (MODE rp-from-request: the request's, which is wrong)
            rp = 'attacker.example' if MODE == 'rp-from-request' else '127.0.0.1'
            return self.reply(200, json.dumps({'options': {'rpId': rp, 'challenge': 'c'}, 'token': 't'}).encode())
        self.reply(404, b'{}')
if os.environ.get('FAKE_EDGE_LIFE'):
    import threading
    threading.Timer(float(os.environ['FAKE_EDGE_LIFE']), lambda: os._exit(0)).start()
HTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
PY
export FAKE_EDGE_PASS=pa55word-test FAKE_EDGE_NAME="Check check-t" FAKE_EDGE_CODE=check-t
export FAKE_EDGE_SEALED_FLAG=$WORK/sealed.flag # while the file exists the stand-in edge is `on`: its page carries the meta and it refuses a plain /api/ call with 406
edge_case() { # <mode> [sealed] → the reds edge_reads finds, one line each, with the stand-in edge in that mode (sealed: `on`, read as a page reads it)
  local eport out
  eport=$(free_port)
  if [ "${2:-}" = sealed ] || [ "${2:-}" = plain-on ]; then : >"$FAKE_EDGE_SEALED_FLAG"; else rm -f "$FAKE_EDGE_SEALED_FLAG"; fi
  FAKE_EDGE_MODE=$1 python3 -I "$WORK/edge.py" "$eport" >/dev/null 2>&1 &
  PID=$!; live "$PID"
  for _ in $(seq 1 50); do if port_taken "$eport"; then break; fi; sleep 0.1; done
  out=$( (REDS=''; if [ "${2:-}" = sealed ]; then EDGE_SEALED=1; fi; edge_reads "http://127.0.0.1:$eport" check-t "$FAKE_EDGE_PASS" "$FAKE_EDGE_NAME" >"$WORK/edge-stdout"; printf '%s' "$REDS") 2>&1 )
  rm -f "$FAKE_EDGE_SEALED_FLAG"
  kill "$PID" 2>/dev/null || true
  PID=''
  echo "$out"
}
check "a client as a partner reaches it: no red" "" "$(edge_case '')"
# The sealed path, read as a page reads it: the stand-in is `on` (a plain /api/ call is its 406, its page carries the meta), every
# read is the one sealed POST by `ridge_cli seal`, the stand-in opens it with its own few lines and seals its answer, which ridge_cli
# opens: one case each way against the product's codec, and the reads, sign-in (the password on stdin) included, with no red.
check "sealed: the whole of the reads is green with the stand-in on, so ridge_cli's seal opens in the stand-in and the stand-in's answer opens in ridge_cli" "" "$(edge_case '' sealed)"
refuses_sealed() { # <name> <mode> <text the red names>
  local got
  got=$(edge_case "$2" sealed)
  if grep -qF -- "$3" <<<"$got"; then echo "  ok   $1"; else echo "  FAIL $1: wanted a red naming '$3', got '$got'"; fail=1; fi
}
refuses_edge() { # <name> <mode> <text the red names>
  local got
  got=$(edge_case "$2")
  if grep -qF -- "$3" <<<"$got"; then echo "  ok   $1"; else echo "  FAIL $1: wanted a red naming '$3', got '$got'"; fail=1; fi
}
refuses_edge "  a code we do not know answered with the app's page (error pages) is red" unknown-is-page "a code we do not know is the BFF's 404"
refuses_edge "  /health answering c-storage's body is red" health-leak "/health is the app's page"
refuses_edge "  /api/health carrying the build is red" api-health-leak "/api/health is the BFF's 404"
refuses_edge "  an /api/* answer from a cache is red" cached "with no cache in front of /api/*"
refuses_edge "  a handle that outlives sign-out is red" no-sign-out "the handle is refused after"
refuses_edge "  a handle that works from another device is red" device-unchecked "a handle used from another device is refused"
refuses_sealed "  sealed: a handle that works from another device is red" device-unchecked "a handle used from another device is refused"
refuses_edge "  a second sign-in that gives no handle is red, not a refusal read from a handle that was never there" second-signin-fails "a second session signs in"
refuses_sealed "  sealed: a second sign-in that gives no handle is red" second-signin-fails "a second session signs in"
refuses_edge "  the operator's door open without a session is red" operator-open "the operator's door without a session"
refuses_edge "  a sign-in whose relying party is not the app's host is red" rp-from-request "relying party is the app's host"
refuses_sealed "  sealed: a handle that outlives sign-out is red" no-sign-out "the handle is refused after"
check "  sealed: the cache reads are moot (every call is the outer POST), so a cached answer cannot turn them red" "" "$(edge_case cached sealed | grep -F 'with no cache in front of /api/*' || true)"
check "  sealed: and the reads say they were skipped (so the case cannot pass by the reads dying before that point)" 1 "$(grep -cF 'skipped: sealed' "$WORK/edge-stdout")"
# a plain read of an `on` back end is the BFF's 406 on each call: the very red the sealed reads are made to avoid
plain_on=$(edge_case '' plain-on)
check "  a plain read of the stand-in that is on is red on its first read of the app's page's settings (a 406, never the 404 the code asks)" 1 \
  "$(grep -cF "a code we do not know is the BFF's 404" <<<"$plain_on")"
# the session handle on no command line: a stand-in curl and a stand-in ridge_cli record their arguments (and the header file's
# lines and mode as they are read); edge puts every -H line in a 0600 file and removes it after, plain and sealed
mkdir -p "$WORK/hdrbin"
cat >"$WORK/hdrbin/curl" <<'STUB'
#!/bin/sh
echo "curl $*" >>"$EDGE_ARGS_LOG"
while [ $# -gt 0 ]; do
  case "$1" in -H) case "$2" in @*) cat "${2#@}" >>"$EDGE_ARGS_LOG"; ls -l "${2#@}" | cut -c1-10 >>"$EDGE_ARGS_LOG" ;; esac ;; esac
  shift
done
printf 200
STUB
chmod +x "$WORK/hdrbin/curl"
export EDGE_ARGS_LOG=$WORK/edge-args.log
: >"$EDGE_ARGS_LOG"
hdr_probe=$( (
  # the stand-in curl is for this subshell alone, a function, so PATH stays as it is
  curl() { "$WORK/hdrbin/curl" "$@"; }
  ridge_cli() {
    echo "ridge_cli $*" >>"$EDGE_ARGS_LOG"
    for a in "$@"; do
      if [ "$a" = "$WORK/edge.request-headers" ]; then
        cat "$a" >>"$EDGE_ARGS_LOG"
        # shellcheck disable=SC2012 # the mode is read, no file name
        ls -l "$a" | cut -c1-10 >>"$EDGE_ARGS_LOG"
      fi
    done
    printf 201
  }
  EDGE_BASE=http://127.0.0.1:9
  EDGE_SEALED=0 edge GET /api/auth/me -H 'x-client-code: acme' -H 'x-auth-id: handle-secret-1'
  echo "plain=$EDGE_STATUS"
  EDGE_SEALED=1 edge GET /api/auth/me -H 'x-client-code: acme' -H 'x-auth-id: handle-secret-2'
  echo "sealed=$EDGE_STATUS"
) 2>&1 )
check "the handle is on no command line of curl or ridge_cli, plain and sealed" 0 "$(grep -E '^(curl|ridge_cli) ' "$EDGE_ARGS_LOG" | grep -c 'handle-secret' || true)"
check "  and both calls read it from a file, each by curl's and ridge_cli's own option" "1 1" "$(grep -c -- '^curl .*-H @' "$EDGE_ARGS_LOG" | tr -d ' ') $(grep -c -- '^ridge_cli .*--header-file ' "$EDGE_ARGS_LOG" | tr -d ' ')" 
check "  and the file held the handle, readable by its owner alone" "x-auth-id: handle-secret-1 x-auth-id: handle-secret-2 -rw-------" \
  "$(grep -E 'handle-secret' "$EDGE_ARGS_LOG" | tr '\n' ' ' | sed 's/ *$//') $(grep -E '^-r' "$EDGE_ARGS_LOG" | sort -u | tr '\n' ' ' | sed 's/ *$//')"
check "  and the file is gone after the call" none "$([ -e "$WORK/edge.request-headers" ] && echo there || echo none)"
check "  and each status is the call's own" "plain=200 sealed=201" "$(grep -E '^(plain|sealed)=' <<<"$hdr_probe" | tr '\n' ' ' | sed 's/ *$//')"
# built like the deploy's run: logged, the app's host masked (the bare host, stricter than app_load's
# host with its port), then the reads. The host is what the relying party is, so a check that prints
# it turns a green deploy red (row 37). The log must also hold the check's own line, as a yes.
cat >"$WORK/edge-log.sh" <<'CHILD'
set -euo pipefail
. "$OPS_DIR/lib.sh"
log_start edgelog x
mask 127.0.0.1
edge_reads "http://127.0.0.1:$1" check-t "$FAKE_EDGE_PASS" "$FAKE_EDGE_NAME"
CHILD
rm -rf "$WORK/logs" "$WORK/tmp"
mkdir -p "$WORK/tmp"
(
  eport_log=$(free_port)
  FAKE_EDGE_MODE='' python3 -I "$WORK/edge.py" "$eport_log" >/dev/null 2>&1 &
  epid=$!; live "$epid"
  for _ in $(seq 1 50); do if port_taken "$eport_log"; then break; fi; sleep 0.1; done
  OPS_DIR=$OPS_DIR OPS_LOG_DIR=$WORK/logs TMPDIR=$WORK/tmp bash "$WORK/edge-log.sh" "$eport_log" >/dev/null 2>&1 || true
  kill "$epid" 2>/dev/null || true
)
check "the edge reads, logged with the app's host masked: the host's line says yes, no key, exit 0" \
  "1 ok   no key in this log == exit 0" \
  "$(grep -c "the sign-in options' relying party is the app's host, never the request's: 200 yes" "$WORK"/logs/*.log || true) $(tail -n 2 "$WORK"/logs/*.log | tr '\n' ' ' | sed 's/ $//')"
cport_edge=$(free_port)
check "  an address that answers nothing is red, and the address is not in what is printed" "no" \
  "$( (REDS=''; edge_reads "http://127.0.0.1:$cport_edge" check-t x y 2>&1 | grep -c "127.0.0.1:$cport_edge" | sed 's/^0$/no/'))"

echo "== ops/app.sh builds the bundle and the UI with the commit stamped (row 39)"
mkdir -p "$WORK/stampbin" "$WORK/stampsrc"
cat >"$WORK/stampbin/pnpm" <<'STANDIN'
#!/bin/bash
echo "$* | ${CREDO_BUILD:-unset}" >>"$STAMP_LOG"
STANDIN
chmod +x "$WORK/stampbin/pnpm"
STAMP_LOG=$WORK/stamp.log
export STAMP_LOG
(PATH="$WORK/stampbin:$PATH" build_app "$WORK/stampsrc" 0123456789abcdef0123456789abcdef01234567)
check "the BFF's bundle is built with the commit" "--filter @credo/bff bundle | 0123456789abcdef0123456789abcdef01234567" \
  "$(grep 'bff bundle' "$STAMP_LOG")"
check "the UI is built with the commit" "--filter @credo/ui build | 0123456789abcdef0123456789abcdef01234567" \
  "$(grep 'ui build' "$STAMP_LOG")"
check "the install is not stamped, and runs from the lockfile" "install --frozen-lockfile | unset" "$(grep install "$STAMP_LOG")"

echo "== ops/check.sh only reads on an environment that may hold real data, and with --reads-only on ridge (cases 7 to 9), run whole on stand-ins"
# On top of the stand-ins above: the aws that answers layer four's reads and the box's group, the ssh that
# answers the box's facts, the bru and node that log what they were asked, and the stand-in edge, which
# carries the commit index.html's metadata names. Each run's state folder holds the calls.
CHK=$E2E/chk
mkdir -p "$CHK/bin"
chk_port=$(free_port)
chk_sha=$e2e_sha
# the API's own address, which refuses a call without the front door's key (door_reads asks it)
chk_api_port=$(free_port)
export FAKE_APP=http://127.0.0.1:$chk_port FAKE_API=http://127.0.0.1:$chk_api_port FAKE_LAYER4=1
export FAKE_AUDIT_SHA=$chk_sha
rules "$ssh_rule" "$(tcp "$BOX_PORT" "$none" sg-0bff)" "$(tcp "$AUDIT_PORT" "$none" sg-0bff)" >"$CHK/box-rules.json"
# the stack's BffGroup as the whole runs read it: the two box ports and https out ($https_egress, set where the verdict is tested)
jq -n --argjson e "$(rules "$(tcp "$BOX_PORT" "$none" sg-0box)" "$(tcp "$AUDIT_PORT" "$none" sg-0box)" "$https_egress")" '{SecurityGroups: [{IpPermissionsEgress: $e, IpPermissions: []}]}' >"$CHK/bff-sg.json"
jq -c --arg sha "$chk_sha" --arg app "$FAKE_APP" --arg url "http://10.20.30.40:$BOX_PORT" \
  '.VpcConfig = {SubnetIds: ["subnet-test"], SecurityGroupIds: ["sg-0bff"]} | .Description = $sha | .AppOrigin = $app | .Url = $url | .Names += ["PHOTO_STORE_URL", "PHOTO_STORE_KEY_ID", "PHOTO_STORE_KEY_SECRET"]' <<<"$fn" >"$CHK/fn.json"
echo "$pab" >"$CHK/pab.json"
# the copy: a status and a bucket listing that are sound by the stand-ins' clock (a run that wants them red rewrites them)
chk_stamp=$(date -u +%Y-%m-%dT%H:%M:%SZ)
printf '{"freeBytes": 5000000000, "lastWriteAt": "%s"}' "$chk_stamp" >"$CHK/status.json"
cp_listing "${chk_stamp%Z}+00:00" "${chk_stamp%Z}+00:00" >"$CHK/listing.json"
# the activity log's copy beside it: the same listing under the box's <box>/activity path, and the newest entry's time on the box (the first
# ten characters of its id, in milliseconds) at the same moment, so the log's copy is sound by the stand-ins' clock until a run rewrites them
chk_epoch=$(date +%s)
chk_entry_at() { al_ulid "$1"; } # <epoch seconds> -> the first ten characters of an entry's id, as the box prints them
chk_copy_at() { cp_listing "$(jq -nr --argjson e "$1" '$e | todate | sub("Z$"; "+00:00")')" "$(jq -nr --argjson e "$1" '$e | todate | sub("Z$"; "+00:00")')" | sed 's#Box/records/#Box/activity/#g'; } # <epoch seconds> -> the log's listing, its newest copy and its full copy then
cp_listing "${chk_stamp%Z}+00:00" "${chk_stamp%Z}+00:00" | sed 's#Box/records/#Box/activity/#g' >"$CHK/log-listing.json"
FAKE_NEWEST=$(chk_entry_at "$chk_epoch")
export FAKE_NEWEST
policy_of "[$statement]" >"$CHK/policy.json"
# aws: layer four's reads and the box's group on files; the stack gains the two outputs the base lacks; the rest is the base stand-in's
cat >"$CHK/bin/aws" <<'STANDIN'
#!/bin/bash
C=${CHK_DIR:?}
case "$*" in
  *"cloudformation describe-stacks"*) "$CHK_BASE/aws" "$@" | jq -c '.Stacks[0].Outputs += [{OutputKey: "BoxGroupId", OutputValue: "sg-0box"}, {OutputKey: "VpcId", OutputValue: "vpc-test"}, {OutputKey: "CopyBucketName", OutputValue: "credo-test-copy"}, {OutputKey: "RecordsVolumeId", OutputValue: "vol-0rec"}] + (if env.FAKE_NIGHT then [{OutputKey: "NightStop", OutputValue: env.FAKE_NIGHT}] else [] end)' ;;
  *"ec2 describe-instances"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; echo None ;;
  *"describe-internet-gateways"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; echo 0 ;;
  *"describe-instance-connect-endpoints"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; echo '["sg-ep"]' ;;
  *"describe-security-groups --group-ids sg-0bff"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; cat "$C/bff-sg.json" ;;
  *"describe-security-groups"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; cat "$C/box-rules.json" ;;
  *"lambda get-function-configuration"*"--query {VpcConfig: VpcConfig,"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; cat "$C/fn.json" ;;
  # the whole configuration holds the BFF's two keys: a read without the check's --query is refused here
  *"lambda get-function-configuration"*"--output json"*) echo "stand-in aws: the function's whole configuration is never read: $*" >&2; exit 1 ;;
  *"s3api get-public-access-block"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; cat "$C/pab.json" ;;
  *"s3api get-bucket-policy"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; cat "$C/policy.json" ;;
  *"s3api list-objects-v2"*"--prefix Box/activity/"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; cat "$C/log-listing.json" ;;
  *"s3api list-objects-v2"*) echo "aws $*" >>"$FAKE_STATE/aws.calls"; cat "$C/listing.json" ;;
  *) exec "$CHK_BASE/aws" "$@" ;;
esac
STANDIN
# ssh: the box's facts (the heredoc script the check sends), the rest is the base stand-in's
cat >"$CHK/bin/ssh" <<'STANDIN'
#!/bin/bash
case "$*" in
  *"sudo bash -s -- status "*)
    echo "$*" >>"${FAKE_STATE:?}/ssh.calls"
    cat >/dev/null
    cat "${CHK_DIR:?}/status.json" ;;
  *"night-stop.last"*)
    echo "$*" >>"${FAKE_STATE:?}/ssh.calls"
    cat "${CHK_DIR:?}/night.last" ;;
  *"sudo bash -s -- blank /var/lib/private/c-storage "*)
    echo "$*" >>"${FAKE_STATE:?}/ssh.calls"
    echo "$*" >>"$FAKE_STATE/blank.calls"
    cat >/dev/null
    printf 'records disk: formatted\nrestored=/var/lib/private/c-storage/c-storage.db\n' ;;
  *"sudo bash -s -- /var/lib/private/c-storage "*)
    echo "$*" >>"${FAKE_STATE:?}/ssh.calls"
    echo "$*" >>"$FAKE_STATE/restore.calls"
    cat >/dev/null
    all="$*"
    words=${all##*-- }
    set -- $words
    if [ "$3" = 1 ]; then printf 'answering=yes\naside=%s\n' "$4"; else printf 'restored=/var/lib/private/c-storage/restored-%s.db\n' "$4"; fi ;;
  *"sudo bash -s -- log "*)
    echo "$*" >>"${FAKE_STATE:?}/ssh.calls"
    echo "$*" >>"$FAKE_STATE/logrestore.calls"
    cat >/dev/null
    all="$*"
    words=${all##*-- }
    set -- $words
    # the box's own words: log, the log's folder, the moment, the stamp, new or blank; it prints the file, the count and the newest time
    if [ "$5" = blank ]; then file=$2/audit-backbone.db; else file=$2/restored-$4.db; fi
    printf 'restored=%s\nentries=%s\nnewest=2026-11-12T09:59:00.123Z\n' "$file" "${FAKE_LOG_ENTRIES:-3}" ;;
  *"sudo bash -s -- audit "*)
    echo "$*" >>"${FAKE_STATE:?}/ssh.calls"
    cat >/dev/null
    all="$*"
    words=${all##*-- }
    set -- $words
    # the log's own facts (the check passes: audit, the box's address, the writing port, the reading port); FAKE_AUDIT_BREAK
    # names the one fact to break, FAKE_OOM is the box's kernel log count read by the c-storage call
    facts=$(printf 'unit=active\nlisten_w=%s:%s \nlisten_r=127.0.0.1:%s \nkeys=600 root\ndir=700\nfiles=600 \nhealth={"buildVersion":"%s"}\nmem_c-storage=%s\nmem_audit-backbone=%s\nnewest=%s\n' "$2" "$3" "$4" "${FAKE_AUDIT_SHA:-}" "${FAKE_MEM_C:-41943040}" "${FAKE_MEM_A:-20971520}" "${FAKE_NEWEST-}")
    if [ -n "${FAKE_AUDIT_BREAK:-}" ]; then facts=$(sed "s/^${FAKE_AUDIT_BREAK}=.*/${FAKE_AUDIT_BREAK}=broken/" <<<"$facts"); fi
    printf '%s\n' "$facts" ;;
  *"sudo bash -s -- entry "*)
    echo "$*" >>"${FAKE_STATE:?}/ssh.calls"
    echo "$*" >>"$FAKE_STATE/entry.calls"
    cat >/dev/null
    # as the box does: no token minted, nothing more is read, so it prints minted=no alone
    if [ "${FAKE_ENTRY_MINTED:-yes}" = no ]; then echo 'minted=no'; else printf 'minted=yes\ncreated=%s\nleak=%s\n' "${FAKE_ENTRY_CREATED:-1}" "${FAKE_ENTRY_LEAK:-0}"; fi ;;
  *"sudo bash -s -- "*)
    echo "$*" >>"${FAKE_STATE:?}/ssh.calls"
    cat >/dev/null
    all="$*"
    port=${all##* } # the check passes c-storage's port last
    printf 'unit=active\nlisten=10.20.30.40:%s \nkeys=600 root\noom=%s\ndbdir=700\ndbfiles=600 \narch=aarch64\nmemory=2048 MiB available of 4096 MiB\nswap=0 of 0 MiB used\ndisk=8192 MiB free of 16384 MiB\n' "$port" "${FAKE_OOM:-0}" ;;
  *) exec "$CHK_BASE/ssh" "$@" ;;
esac
STANDIN
# bru logs its calls; node logs the product's own commands (the client's make, sweep and delete) and answers them
cat >"$CHK/bin/bru" <<'STANDIN'
#!/bin/sh
echo "bru $*" >>"${FAKE_STATE:?}/bru.calls"
if [ "${1:-}" = --version ]; then echo 4.2.0; fi
STANDIN
cat >"$CHK/bin/node" <<'STANDIN'
#!/bin/sh
if [ "${1:-}" = --import ] && [ "${3:-}" = src/ridge-main.ts ]; then
  if [ "$4" = seal ]; then exec "$CHK_BASE/node" "$@"; fi
  echo "$4" >>"${FAKE_STATE:?}/ridge.calls"
  case $4 in
    tenant) echo pa55word-test ;;
    untenant) echo "client $5 removed" ;;
    clear-checks) echo "swept 0 stranded clients" ;;
    tenant-id) echo 0b9c1f5e-4c1d-4a53-9d0e-6f2a3b1c7d11 ;;
  esac
  exit 0
fi
exec "$CHK_BASE/node" "$@"
STANDIN
chmod +x "$CHK/bin/aws" "$CHK/bin/ssh" "$CHK/bin/bru" "$CHK/bin/node"
FAKE_EDGE_SEALED_FLAG=$WORK/sealed.flag FAKE_EDGE_NOADD_FLAG=$WORK/noadd.flag FAKE_EDGE_ANYCODE=1 FAKE_EDGE_COMMIT=$chk_sha FAKE_EDGE_LIFE=$LIFE_SECTION python3 -I "$WORK/edge.py" "$chk_port" >/dev/null 2>&1 &
chk_edge=$!; live "$chk_edge"
cat >"$WORK/api.py" <<'PY'
import os, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
STATUS = int(sys.argv[2])
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        self.send_response(STATUS)
        self.send_header('content-length', '0')
        self.end_headers()
    def do_POST(self):
        self.rfile.read(int(self.headers.get('content-length') or 0))
        self.do_GET()
# ends by itself after FAKE_API_LIFE seconds, whatever became of the test that started it
if os.environ.get('FAKE_API_LIFE'):
    import threading
    threading.Timer(float(os.environ['FAKE_API_LIFE']), lambda: os._exit(0)).start()
HTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
PY
FAKE_API_LIFE=$LIFE_SECTION python3 -I "$WORK/api.py" "$chk_api_port" 403 >/dev/null 2>&1 &
chk_api=$!; live "$chk_api"
for _ in $(seq 1 50); do if port_taken "$chk_api_port"; then break; fi; sleep 0.1; done
for _ in $(seq 1 50); do if port_taken "$chk_port"; then break; fi; sleep 0.1; done
chk_run() { # <name> <script args...>: one run on the check's stand-ins, with the state folder named chk-<name>
  local name=$1
  shift
  e2e_fresh "chk-$name"
  # CHK_BODY names the run's BODY_ENCODING: off unless a case says otherwise, empty for none (on, as a deploy writes it)
  BODY_ENCODING=${CHK_BODY-off} CHK_DIR=$CHK CHK_BASE=$E2E/fakebin PATH="$CHK/bin:$PATH" e2e_run "$@"
}
chk_has() { grep -c -- "$1" "$2" 2>/dev/null || true; }
six_reads() { # the log of a run → how many of the six reads that need no client are green in it
  grep -cE "^ok   (/health is the app's page|a code we do not know is the BFF's 404|a missing code is a 400|the operator's door without a session|the sign-in options' relying party|/api/health is the BFF's 404)" "$1" || true
}
bruno_files() { find "$E2E/repo/services/c-storage/bruno/environments" -name '*.yml' | wc -l | tr -d ' '; }
NOCLIENT="the root signs in through the edge"

# An environment not listed is production, whose function is on (lib.sh's body_encoding_of), and the check reads it back against
# that answer, in the mode the function holds: the stand-in function says on for taiga, the stand-in edge is on (its page carries
# the meta, a plain /api/ call is its 406) and the six reads are sealed. The ridge runs after it name BODY_ENCODING=off and are plain.
jq -c '.BodyEncoding = "on"' "$CHK/fn.json" >"$CHK/fn.body" && mv "$CHK/fn.body" "$CHK/fn.json"
: >"$WORK/sealed.flag"
CHK_BODY='' chk_run real check.sh taiga
rm -f "$WORK/sealed.flag"
jq -c '.BodyEncoding = "off"' "$CHK/fn.json" >"$CHK/fn.body" && mv "$CHK/fn.body" "$CHK/fn.json"
check "case 7: the check on an environment not listed ends green, saying it is safe there" "0 1 1" \
  "$RC $(chk_has '^== green' "$S/out") $(chk_has '^ok   taiga may hold real data; this script is safe there: it only reads' "$S/out")"
check "  no key is read off the box (the ssh calls hold neither keys file)" "0 0" \
  "$(chk_has 'c-storage/keys.env' "$S/ssh.calls") $(chk_has 'c-storage/bff.env' "$S/ssh.calls")"
check "  no collection runs and Bruno is not asked for its version" "gone" "$(file_state "$S/bru.calls")"
check "  no Bruno file is written, and the run says the collection is skipped" "0 1" "$(bruno_files) $(chk_has '^skipped: reads only, so no key is read off the box' "$S/out")"
check "  and the log holds neither key" 0 "$(keys_seen)"
check "case 8: the check on an environment not listed makes no client and sweeps none" "gone 0" "$(file_state "$S/ridge.calls") $(chk_has "$NOCLIENT" "$S/out")"
check "  and still runs the six reads that need no client, each green, sealed as the function holds on, with the page's meta and the door's reads read back" "6 1 1" \
  "$(six_reads "$S/out") $(chk_has '^ok   index.html carries the body-encoding meta exactly when the function holds on (the function holds on): yes' "$S/out") $(chk_has '^ok   the API.s own address refuses a call that did not come through the front door: 403' "$S/out")"
check "  and layer four's reads and the commit agreement are made" "1 1" \
  "$(chk_has '^ok   /health, the function.s description and index.html.s metadata name one commit: yes' "$S/out") $(chk_has '^ok   the UI.s bucket blocks all public access' "$S/out")"

# the body encoding is read back against what the deploy writes: a function that holds it other than that is red, naming it
jq -c '.BodyEncoding = "on"' "$CHK/fn.json" >"$CHK/fn.body" && mv "$CHK/fn.body" "$CHK/fn.json"
chk_run encodedridge check.sh ridge --reads-only
check "the body encoding: a ridge function that holds it on when the run names off is red, naming what the deploy writes" "1 1" \
  "$RC $(chk_has "^RED .*the function.s BODY_ENCODING is off, as the deploy writes it" "$S/out")"
jq -c '.BodyEncoding = "off"' "$CHK/fn.json" >"$CHK/fn.body" && mv "$CHK/fn.body" "$CHK/fn.json"
CHK_BODY='' chk_run plainridge check.sh ridge --reads-only
check "  and a ridge function that holds it off, which a deploy with none named writes on, is red" "1 1" \
  "$RC $(chk_has "^RED .*the function.s BODY_ENCODING is on, as the deploy writes it" "$S/out")"
# the deploy's two halves, read back: the page's meta and the function agree, or the check is red
jq -c '.BodyEncoding = "on"' "$CHK/fn.json" >"$CHK/fn.body" && mv "$CHK/fn.body" "$CHK/fn.json"
CHK_BODY='' chk_run nometa check.sh taiga
check "  a function that holds on while the served index.html carries no meta is red (the six sealed reads still green)" "1 1 6" \
  "$RC $(chk_has "^RED .*index.html carries the body-encoding meta exactly when the function holds on" "$S/out") $(six_reads "$S/out")"
jq -c '.BodyEncoding = "off"' "$CHK/fn.json" >"$CHK/fn.body" && mv "$CHK/fn.body" "$CHK/fn.json"
: >"$WORK/sealed.flag"
chk_run metaoff check.sh ridge --reads-only
rm -f "$WORK/sealed.flag"
check "  and a function that holds off while the page carries the meta is red too" "1 1" \
  "$RC $(chk_has "^RED .*index.html carries the body-encoding meta exactly when the function holds on" "$S/out")"

# the photo is mandatory: a function holding the eight alone is red, and the red names the box's file
cp "$CHK/fn.json" "$CHK/fn.eleven"
jq -c '.Names -= ["PHOTO_STORE_URL", "PHOTO_STORE_KEY_ID", "PHOTO_STORE_KEY_SECRET"]' "$CHK/fn.eleven" >"$CHK/fn.json"
chk_run photoless check.sh ridge --reads-only
check "13 of the delivery photos plan: a function with the eight variables and no photo store is red, naming the box's photo-store.env and that no driver can deliver" "1 1 1" \
  "$RC $(chk_has "RED  the function holds the photo store's three settings.*photo-store.env is missing, so write it with ops/photo-store.sh ridge" "$S/out") $(chk_has "^RED .*no driver can deliver" "$S/out")"
cp "$CHK/fn.eleven" "$CHK/fn.json"
# a box added (plan step 6y): app.sh hands the function STORAGE_BOXES then and only then, and the check wants it exactly then.
# The whole check with b2 in the stack runs a second check of its own (--box b2); under FAKE_BOX2_DOWN=1 that run's
# send-ssh-public-key to b2 fails, so it stops before it opens a forward and leaves none (open item 495), and the home
# run's own forward is closed on its exit. So the whole check runs with b2 in the stack, and its verdict on the function's
# names is read, below the two lists the check compares.
BOXVAR="the function's variables .names only"
fn_boxes_handed=$(jq -c '.Names += ["STORAGE_BOXES"]' "$CHK/fn.eleven")
fn_boxes_names=$(function_env_names "$fn_boxes_handed")
check "6y: with b2 in the stack, a function holding the eleven names and STORAGE_BOXES is what the check wants" "yes" \
  "$([ "$fn_boxes_names" = "$(function_env_wanted b2)" ] && echo yes || echo no)"
check "6y: with b2 in the stack, a function holding the eleven names alone is not (the back end was not handed b2)" "no" \
  "$([ "$(function_env_names "$(cat "$CHK/fn.eleven")")" = "$(function_env_wanted b2)" ] && echo yes || echo no)"
check "6y: with no box beyond the home one, the eleven names are what the check wants, and STORAGE_BOXES beside them is not" "yes no" \
  "$([ "$(function_env_names "$(cat "$CHK/fn.eleven")")" = "$(function_env_wanted '')" ] && echo yes || echo no) $([ "$fn_boxes_names" = "$(function_env_wanted '')" ] && echo yes || echo no)"
echo "$fn_boxes_handed" >"$CHK/fn.json"
FAKE_BOX2=1 FAKE_BOX2_DOWN=1 chk_run boxes-added-handed check.sh ridge --reads-only
check "6y: the whole check with b2 in the stack, the function holding the eleven names and STORAGE_BOXES, is green on its variables" "1 0" \
  "$(chk_has "^ok   $BOXVAR" "$S/out") $(chk_has "^RED  $BOXVAR" "$S/out")"
cp "$CHK/fn.eleven" "$CHK/fn.json"
FAKE_BOX2=1 FAKE_BOX2_DOWN=1 chk_run boxes-added-missing check.sh ridge --reads-only
check "6y: the whole check with b2 in the stack, the function holding the eleven names alone, is red on its variables" "1 0" \
  "$(chk_has "^RED  $BOXVAR" "$S/out") $(chk_has "^ok   $BOXVAR" "$S/out")"
echo "$fn_boxes_handed" >"$CHK/fn.json"
chk_run boxes-left-behind check.sh ridge --reads-only
check "6y: with no box beyond the home one, STORAGE_BOXES left in the function is red on its variables, wanting the eleven" "1 0" \
  "$(chk_has "^RED  $BOXVAR" "$S/out") $(chk_has "^ok   $BOXVAR" "$S/out")"
cp "$CHK/fn.eleven" "$CHK/fn.json"
chk_run flag check.sh ridge --reads-only
check "case 9: --reads-only on ridge gives the same run: green, no key, no collection, no client" "0 1 0 gone gone 6" \
  "$RC $(chk_has '^== green' "$S/out") $(chk_has 'c-storage/keys.env' "$S/ssh.calls") $(file_state "$S/bru.calls") $(file_state "$S/ridge.calls") $(six_reads "$S/out")"
check "  and prints no 'safe there' line, which ridge never had" 0 "$(chk_has 'may hold real data' "$S/out")"

chk_run full check.sh ridge
check "  without the flag ridge's check is today's: the keys are read, the collection runs, a client is made, swept and deleted" "1 1 1 clear-checks,tenant,tenant-id,untenant" \
  "$(chk_has 'c-storage/keys.env' "$S/ssh.calls") $(chk_has '^bru run' "$S/bru.calls") $(chk_has '^ok   bru run exits: 0' "$S/out") $(paste -sd, "$S/ridge.calls")"
check "  and prints nothing about real data" 0 "$(chk_has 'may hold real data' "$S/out")"
# the activity log in the whole check (cases 11, 13 and 16 of docs/plans/2026-11-12-activity-log.md)
check "case 13: the check adds a customer through the edge, makes the client's id known to the box and reads the record's entry there, green" "1 1 1 0" \
  "$(chk_has '^ok   .*adds one customer through the edge' "$S/out") $(chk_has '^ok   the customer the root added is in the activity log on the box, read by its record, with no key in it' "$S/out") $(chk_has '-- entry 10.20.30.40 3184 3185 0b9c1f5e-4c1d-4a53-9d0e-6f2a3b1c7d11 rec-0001$' "$S/ssh.calls") $(chk_has '^RED' "$S/out")"
check "case 13: where the stack names no domain the check says 'skipped' by name and reads one company address, the app's" "1 1 1" \
  "$(chk_has "^skipped: ridge's stack names no domain, so no company's own address is read" "$S/out") $(chk_has "^ok   the app's page at the client's link" "$S/out") $(chk_has '^ok   the root signs in through the edge' "$S/out")"
check "  and its two passes are told apart: the app's address's header once, the own address's none" "1 0" \
  "$(chk_has "^the check's company, through the app's address:$" "$S/out") $(chk_has "^the check's company, through its own address:$" "$S/out")"
# the night stop in the check (case 21 of docs/plans/2026-11-18-ridge-night-stop.md): where the stack has it on, the box's last stop line
export FAKE_NIGHT=on
printf '2026-12-03T15:00:12Z night-stop: proved: the copy holds the last write of 2026-12-03T14:59:40.123Z\n' >"$CHK/night.last"
chk_run night-proved check.sh ridge --reads-only
check "21: the check prints the proved line of the last night and stays green" "0 1 0" \
  "$RC $(chk_has '^ok   the last night stop (2026-12-03T15:00:12Z): proved: the copy holds the last write of 2026-12-03T14:59:40.123Z$' "$S/out") $(chk_has '^RED' "$S/out")"
printf '2026-12-03T15:00:12Z night-stop: refused: the newest copy (2026-12-03T14:59:00+00:00) is older than the last write (2026-12-03T14:59:40.123Z)\n' >"$CHK/night.last"
chk_run night-refused check.sh ridge --reads-only
# later 4 of the 2026-12-05 evening review: the box stayed up on a refused night, so with a sound copy now the refusal is one note
check "  a refused last night with this run's own copy reading sound is one note naming the refusal and its reason, not red, exit 0" "0 1 0 1" \
  "$RC $(chk_has '^note: the last night stop was refused and the box stayed up (2026-12-03T15:00:12Z): the newest copy .*sound, so it is not red$' "$S/out") $(chk_has '^RED' "$S/out") $(chk_has '^ok   the copy holds the last write within 300s' "$S/out")"
cp_listing 2026-01-01T00:00:00+00:00 2026-01-01T00:00:00+00:00 >"$CHK/listing.json"
chk_run night-refused-stale check.sh ridge --reads-only
check "  a refused last night with a stale copy in this run is red, naming why, exit 1" "1 1 1 0" \
  "$RC $(chk_has '^RED  the last night stop was refused and the box stayed up (2026-12-03T15:00:12Z): the newest copy' "$S/out") $(chk_has '^RED  the newest copy lags the last write' "$S/out") $(chk_has '^note: the last night stop was refused' "$S/out")"
cp_listing "${chk_stamp%Z}+00:00" "${chk_stamp%Z}+00:00" >"$CHK/listing.json"
: >"$CHK/night.last"
chk_run night-none check.sh ridge --reads-only
check "  no stop yet is said and is not red" "0 1" "$RC $(chk_has '^no night stop has run on this box yet$' "$S/out")"
unset FAKE_NIGHT
chk_run night-off check.sh ridge --reads-only
check "  with NightStop off (no such output) the check reads no night line at all" "0 0 0" \
  "$RC $(chk_has 'night stop' "$S/out") $(chk_has 'night-stop.last' "$S/ssh.calls")"
FAKE_DOMAIN=1 CHECK_OWN_BASE=$FAKE_APP chk_run own check.sh ridge
check "case 13: where the stack names a domain the check reads the company's page, settings and sign-in a second time through its own address, adding no second customer, green" "0 1 2 2 2 1 0" \
  "$RC $(chk_has '^== green' "$S/out") $(chk_has "^ok   the app's page at the client's link" "$S/out") $(chk_has '^ok   the root signs in through the edge' "$S/out") $(chk_has '^ok   /api/config reaches the BFF' "$S/out") $(chk_has '^ok   .*adds one customer through the edge' "$S/out") $(chk_has '^skipped: ridge.s stack names no domain' "$S/out")"
check "  and each pass has its header once, the own address's before the first page read and the app's address's after the own pass's last" "1 1 yes" \
  "$(chk_has "^the check's company, through its own address:$" "$S/out") $(chk_has "^the check's company, through the app's address:$" "$S/out") $(awk '/^the check.s company, through its own address:$/ {o = NR} /^ok   the app.s page at the client.s link/ {if (!f) f = NR; l = NR} /^the check.s company, through the app.s address:$/ {a = NR} END {print (o && a && o < f && f < a && a < l) ? "yes" : "no"}' "$S/out")"
check "  and the key goes to curl on a pipe as a config, never on a command line or back off the box" "1 0 0" \
  "$(grep -c "printf 'header = \"x-internal-access-key: %s" "$OPS_DIR/check.sh" || true) $(grep -cE 'curl .*(-H|--header) .?.?x-internal-access-key' "$OPS_DIR/check.sh" || true) $(grep -cE 'echo "[^"]*[$][{]?key' "$OPS_DIR/check.sh" || true)"
check "case 11: the log's unit, listeners, key file, folder, files and /health read sound on the box, green" "1 0" \
  "$(chk_has '^ok   the activity log is sound on the box' "$S/out") $(chk_has '^RED  the activity log' "$S/out")"
check "case 16: the check prints each program's memory beside the box's free memory" 1 \
  "$(chk_has '^programs: c-storage 40 MiB; audit-backbone 20 MiB; box free 2048 MiB available of 4096 MiB$' "$S/out")"
for broken in minted created leak; do
  case $broken in
    minted) export FAKE_ENTRY_MINTED=no  wantmsg='could not mint a read token' ;;
    created) export FAKE_ENTRY_CREATED=0 wantmsg="holds '0' customer.create entries" ;;
    leak) export FAKE_ENTRY_LEAK=1  wantmsg='holds the write key' ;;
  esac
  chk_run "entry-$broken" check.sh ridge
  unset FAKE_ENTRY_MINTED FAKE_ENTRY_CREATED FAKE_ENTRY_LEAK
  check "case 13: with $broken broken the check is red, naming it, and the log ends on == red" "1 1 1" \
    "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has "^RED  .*$wantmsg" "$S/out") $(chk_has '^== red' "$S/out")"
  if [ "$broken" = minted ]; then
    check "  and with no token minted it claims no count of entries and no leaked key, nothing having been read (the review's Low 2)" 0 \
      "$(chk_has '^RED  .*\(customer.create entries\|holds the write key\)' "$S/out")"
  fi
done
# the review's Low 3: the customer's add fails, so there is no record id and the box is never asked to read an entry
touch "$WORK/noadd.flag"
chk_run noadd check.sh ridge
rm -f "$WORK/noadd.flag"
check "  with the customer's add failing the check reds on the empty record, never asks the box to read it, and ends on == red" "1 1 1 gone 1" \
  "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has "^RED  the customer the root added has no record id" "$S/out") $(chk_has '^== red' "$S/out") $(file_state "$S/entry.calls") $(chk_has '^RED  .*adds one customer through the edge' "$S/out")"
FAKE_OOM=2 chk_run oom check.sh ridge --reads-only
check "case 16: an out-of-memory kill since boot keeps the check red, with the memory line still printed" "1 1 1" \
  "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has "^RED  OOM kills since boot: wanted '0', got '2'" "$S/out") $(chk_has '^programs: ' "$S/out")"
for broken in unit listen_w listen_r keys dir files health; do
  FAKE_AUDIT_BREAK=$broken chk_run "log-$broken" check.sh ridge --reads-only
  case $broken in
    unit) wantmsg="unit is 'broken', not active" ;;
    listen_w) wantmsg="writing listener is not the box's private address alone" ;;
    listen_r) wantmsg="reading listener is not loopback alone" ;;
    keys) wantmsg="key file is 'broken', not '600 root'" ;;
    dir) wantmsg="data folder is mode 'broken', not 700" ;;
    files) wantmsg="database files are mode 'broken'" ;;
    health) wantmsg="/health names 'nothing'" ;;
  esac
  check "case 11: with the log's $broken broken the check is red, naming it" "1 1 1" \
    "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has "^RED  the activity log's $wantmsg" "$S/out") $(chk_has '^== red' "$S/out")"
done
sound_facts=$(printf 'unit=active\nlisten_w=10.20.30.40:%s \nlisten_r=127.0.0.1:%s \nkeys=600 root\ndir=700\nfiles=600 \nhealth={"buildVersion":"abc"}\nmem_c-storage=41943040\nmem_audit-backbone=[not set]\n' "$AUDIT_PORT" "$AUDIT_OPEN_PORT")
check "case 11: sound facts on written input give no problem, and /health naming another commit gives one" "[] 1" \
  "[$(audit_problems "$sound_facts" 10.20.30.40 "$AUDIT_PORT" "$AUDIT_OPEN_PORT" abc)] $(audit_problems "$sound_facts" 10.20.30.40 "$AUDIT_PORT" "$AUDIT_OPEN_PORT" def | grep -c 'names .abc., not def' || true)"
check "case 16: a figure the box did not give is said as not read, never as zero" "c-storage 40 MiB; audit-backbone not read" "$(audit_memory_line "$sound_facts")"
REAL=1 chk_run strayreal check.sh ridge
check "  a stray REAL=1 in the environment cannot narrow ridge's check: the keys are read, a client is made and deleted" "1 1 clear-checks,tenant,tenant-id,untenant" \
  "$(chk_has 'c-storage/keys.env' "$S/ssh.calls") $(chk_has '^bru run' "$S/bru.calls") $(paste -sd, "$S/ridge.calls")"
rc=0
out=$(bash "$OPS_DIR/check.sh" ridge --nope 2>&1) || rc=$?
check "  a flag it does not know is its usage, exit 2" "2 usage: ops/check.sh <env> [--reads-only] [--box <name>]" "$rc $out"
# the copy (row 15) in the whole check: read on the box without a key off it, and each fault a red
check "  the check reads the copy: the status on the box and the bucket's listing, green on a sound copy" "1 1 1" \
  "$(chk_has '^ok   the copy holds the last write within 300s' "$S/out") $(chk_has 'list-objects-v2 --bucket credo-test-copy --prefix Box/records/ --query' "$S/aws.calls") $(chk_has 'bash -s -- status ' "$S/ssh.calls")"
# after a restart c-storage knows no write time: the check must not call the copy current, and says the lag was not read
printf '{"freeBytes": 5000000000, "lastWriteAt": null}' >"$CHK/status.json"
chk_run copynull check.sh ridge --reads-only
check "row 15: with no write time known (after any restart) the check does not say the copy holds the last write, and says the lag was not read" "0 1 0 1" \
  "$RC $(chk_has '^ok   .*the lag was NOT read' "$S/out") $(chk_has 'copy holds the last write within' "$S/out") $(chk_has '^== green' "$S/out")"
check "  copy_lag_read says no on a null write time and yes on one" "no yes" \
  "$(copy_lag_read '{"freeBytes": 1, "lastWriteAt": null}') $(copy_lag_read '{"freeBytes": 1, "lastWriteAt": "2026-11-12T10:00:00Z"}')"
printf '{"freeBytes": 1000, "lastWriteAt": "%s"}' "$chk_stamp" >"$CHK/status.json"
cp_listing 2026-01-01T00:00:00+00:00 2026-01-01T00:00:00+00:00 >"$CHK/listing.json"
chk_run copyred check.sh ridge --reads-only
check "row 15: the whole check is red on a disk below its floor, a lagging copy and an old full copy, naming each" "1 1 1 1 1" \
  "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has '^RED  the records disk has 0 MiB free' "$S/out") $(chk_has '^RED  the newest copy lags the last write' "$S/out") $(chk_has '^RED  the newest full copy is' "$S/out") $(chk_has '^== red' "$S/out")"
printf '{"freeBytes": 5000000000, "lastWriteAt": "%s"}' "$chk_stamp" >"$CHK/status.json"
cp_listing "${chk_stamp%Z}+00:00" "${chk_stamp%Z}+00:00" >"$CHK/listing.json"
# the activity log's copy in the whole check (campaign hardening, piece log-copy; log-copy-read): the log has no status route, so its
# newest entry's time is read on the box with the log's other facts, and the bucket is listed under the log's own path
chk_run logcopy check.sh ridge --reads-only
check "the check reads the activity log's copy: the log's own path listed in the bucket, the newest entry among the box's facts, green on a sound copy" "0 1 1 0" \
  "$RC $(chk_has "^ok   the activity log's copy is there, within 300s of the log's newest entry" "$S/out") $(chk_has 'list-objects-v2 --bucket credo-test-copy --prefix Box/activity/ --query' "$S/aws.calls") $(chk_has '^RED' "$S/out")"
FAKE_NEWEST=$(chk_entry_at $((chk_epoch + 900))) chk_run logcopylag check.sh ridge --reads-only
check "  an entry 15 minutes after the newest copy is red, naming the lag, and only the log's copy is red" "1 1 1 1" \
  "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has "^RED  the newest copy of the activity log lags its newest entry by 90[01] s, over 300 s" "$S/out") $(chk_has '^== red' "$S/out") $(chk_has '^RED' "$S/out")"
FAKE_NEWEST=$(chk_entry_at $((chk_epoch - 39489))) chk_run logcopyrestart check.sh ridge --reads-only
check "  a log whose file changed after its newest entry (a restart, 12-11's deploy) and whose newest entry is older than the copy is green" "0 1 0" \
  "$RC $(chk_has "^ok   the activity log's copy is there, within 300s of the log's newest entry" "$S/out") $(chk_has '^RED' "$S/out")"
cp "$CHK/log-listing.json" "$CHK/log-listing.good"
chk_copy_at $((chk_epoch - 1500)) >"$CHK/log-listing.json"
FAKE_NEWEST=$(chk_entry_at $((chk_epoch - 1200))) chk_run logcopystopped check.sh ridge --reads-only
check "  an entry that the copy, stopped some minutes before it, does not hold is red, naming it, and only the log's copy is red (not flipping with a slow run: it names the seconds by the real clock)" "1 1 1" \
  "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has "^RED  the activity log's last entry, [0-9][0-9]* s ago, is not in the copy$" "$S/out") $(grep -c '^RED' "$S/out")"
chk_copy_at $((chk_epoch - 7200)) >"$CHK/log-listing.json"
FAKE_NEWEST=$(chk_entry_at $((chk_epoch - 7197))) chk_run logcopyslack check.sh ridge --reads-only
check "  an entry three seconds newer than the copy and hours old is green (S3's whole seconds)" "0 0" \
  "$RC $(chk_has '^RED' "$S/out")"
cp "$CHK/log-listing.good" "$CHK/log-listing.json"
FAKE_NEWEST='' chk_run logcopyunread check.sh ridge --reads-only
check "  a newest entry the box did not give is red, naming it" "1 1" \
  "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has "^RED  the activity log's newest entry could not be read on the box" "$S/out")"
FAKE_NEWEST=none chk_run logcopyempty check.sh ridge --reads-only
check "  a log with no entry is green, and the green line says the lag was NOT read" "0 1 0" \
  "$RC $(chk_has "^ok   the activity log's copy and a full copy under six days old exist, but the lag was NOT read" "$S/out") $(chk_has '^RED' "$S/out")"
echo null >"$CHK/log-listing.json"
chk_run logcopynone check.sh ridge --reads-only
check "  an empty bucket path for the log is red for no copy and no full copy, and the records' copy beside it is still read green" "1 1 1 1" \
  "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has '^RED  the bucket holds no copy of the activity log' "$S/out") $(chk_has '^RED  the bucket holds no full copy of the activity log' "$S/out") $(chk_has '^ok   the copy holds the last write within 300s' "$S/out")"
cp "$CHK/log-listing.good" "$CHK/log-listing.json"

# the restore, whole: a new file by default, the live path only when named, never on an environment that may hold real data
restore_calls() { sed -n 's/.*bash -s -- \/var\/lib\/private\/c-storage //p' "$S/restore.calls" 2>/dev/null | head -n 1; }
chk_run rdef restore.sh ridge
check "row 16: the restore on ridge writes a new file and passes the box 'no moment, not onto the live file'" "0 1 1" \
  "$RC $(chk_has '^restored=/var/lib/private/c-storage/restored-' "$S/out") $(restore_calls | grep -c '^- 0 [0-9]\{8\}T[0-9]\{6\}Z ' || true)"
check "  and says the live file is untouched" 1 "$(chk_has '^the live file is untouched' "$S/out")"
chk_run rat restore.sh ridge --at 2026-11-12T10:00:00Z
check "  a moment is passed on whole" "0 1" "$RC $(restore_calls | grep -c '^2026-11-12T10:00:00Z 0 ' || true)"
chk_run rlive restore.sh ridge --onto-live
check "  --onto-live on ridge is passed to the box, and /health is read after the swap" "0 1 1" \
  "$RC $(restore_calls | grep -c '^- 1 ' || true) $(chk_has '^ok   c-storage answers /health after the swap' "$S/out")"
chk_run rtaiga restore.sh taiga
check "  on an environment that may hold real data the default runs, saying why" "0 1 1" \
  "$RC $(chk_has '^ok   taiga may hold real data; this script is safe there: by default it writes a new file' "$S/out") $(restore_calls | grep -c '^- 0 ' || true)"
chk_run rtaigalive restore.sh taiga --onto-live
check "  --onto-live there is refused, before any aws or box call" "1 1 gone gone" \
  "$RC $(grep -c '^error: --onto-live is refused on taiga' "$S/out" || true) $(file_state "$S/aws.calls") $(file_state "$S/ssh.calls")"
# the blank-disk restore (the one scripted path): the box gets the mount, the moment and the disk's id, c-storage is not started
chk_run rblank restore.sh ridge --onto-blank
check "the blank-disk restore on ridge calls the box once with the records disk's id and no moment, and says c-storage is not started" "0 1 1 1" \
  "$RC $(sed -n 's/.*bash -s -- blank \/var\/lib\/private\/c-storage //p' "$S/blank.calls" 2>/dev/null | grep -c '^- vol-0rec$' || true) $(chk_has '^ok   the restored file stands on the records disk: yes' "$S/out") $(chk_has '^c-storage is not started: release again' "$S/out")"
chk_run rblankat restore.sh taiga --onto-blank --at 2026-11-12T10:00:00Z
check "  it runs on an environment that may hold real data (nothing live exists on a blank disk), with the moment passed on whole" "0 1" \
  "$RC $(sed -n 's/.*bash -s -- blank \/var\/lib\/private\/c-storage //p' "$S/blank.calls" 2>/dev/null | grep -c '^2026-11-12T10:00:00Z vol-0rec$' || true)"
rc=0
out=$(bash "$OPS_DIR/restore.sh" ridge --onto-blank --onto-live 2>&1) || rc=$?
check "  and --onto-blank with --onto-live together is its usage, exit 2, before any call" "2 usage: ops/restore.sh <env> [--log] [--at <time>] [--onto-live | --onto-blank] [--box <name>]" "$rc $out"
rc=0
out=$(bash "$OPS_DIR/restore.sh" ridge --at nonsense 2>&1) || rc=$?
check "  a time that is not an RFC 3339 time is the usage, exit 2" "2 usage: ops/restore.sh <env> [--log] [--at <time>] [--onto-live | --onto-blank] [--box <name>]" "$rc $out"
# the restore takes a box (docs/plans/2026-11-17-move-fixes.md, step 3, cases 10 and 11)
FAKE_BOX2=1 chk_run rbox restore.sh ridge --box b2 --onto-blank
check "case 10: the blank-disk restore with --box b2 opens b2's instance, passes b2's disk id and no other, logs as restore-ridge-b2, and its last line names the release for that box" "0 1 0 1 1 1" \
  "$RC $(sed -n 's/.*bash -s -- blank \/var\/lib\/private\/c-storage //p' "$S/blank.calls" 2>/dev/null | grep -c '^- vol-test-b2$' || true) $(grep -c 'vol-0rec' "$S/blank.calls" 2>/dev/null || true) $([ "$(grep -c 'ec2-user@i-test-b2' "$S/ssh.calls" || true)" -gt 0 ] && echo 1 || echo 0) $(find "$OPS_LOG_DIR" -name '*-restore-ridge-b2.log' | wc -l | tr -d ' ') $(chk_has '^c-storage is not started: release again (the deploy, or ops/release.sh ridge --box b2)' "$S/out")"
FAKE_BOX2=1 chk_run rboxhome restore.sh ridge --onto-blank
check "case 12: with b2 in the stack and no --box the restore stays on the home box, its log restore-ridge, its last line the plain release" "0 1 0 1 1" \
  "$RC $(grep -c -e '- vol-0rec$' "$S/blank.calls" || true) $(grep -c 'i-test-b2' "$S/ssh.calls" || true) $(find "$OPS_LOG_DIR" -name '*-restore-ridge.log' | wc -l | tr -d ' ') $(chk_has '^c-storage is not started: release again (the deploy, or ops/release.sh ridge)' "$S/out")"
FAKE_BOX2=1 chk_run rboxnope restore.sh ridge --box nope --onto-blank
check "case 11: a box the stack does not hold is refused by the restore, naming the ones it does, before any call on a box" "1 1 gone" \
  "$RC $(grep -c "stack ridge holds no box 'nope' (the boxes added: b2 )" "$S/out" || true) $(file_state "$S/ssh.calls")"
rc=0
out=$(bash "$OPS_DIR/restore.sh" ridge --box 2>&1) || rc=$?
check "  --box with no name is the usage, exit 2, naming --box" "2 usage: ops/restore.sh <env> [--log] [--at <time>] [--onto-live | --onto-blank] [--box <name>]" "$rc $out"
# the log's restore (campaign hardening, piece log-copy): the same script with --log reaches the box's log script, never the records'
chk_run rlog restore.sh ridge --log
check "the log's restore on ridge writes a new file beside the live log: the box is asked for the log's folder, no moment and a new file, and the count of entries is read" "0 1 1 1 1 0" \
  "$RC $(chk_has '^restored=/var/lib/private/audit-backbone/restored-' "$S/out") $(sed -n 's/.*bash -s -- log \/var\/lib\/private\/audit-backbone //p' "$S/logrestore.calls" 2>/dev/null | grep -c '^- [0-9]\{8\}T[0-9]\{6\}Z new$' || true) $(chk_has "^ok   the restored log's entries were counted: yes" "$S/out") $(chk_has '^the live log is untouched' "$S/out") $(file_state "$S/restore.calls" | grep -c there || true)"
FAKE_LOG_ENTRIES=none chk_run rlognone restore.sh ridge --log
check "  a restored file whose entries could not be counted is red, naming it" "1 1" \
  "$([ "$RC" != 0 ] && echo 1 || echo 0) $(chk_has "^RED  the restored log's entries were counted: wanted 'yes', got 'no'" "$S/out")"
chk_run rlogblank restore.sh taiga --log --onto-blank --at 2026-11-12T10:00:00Z
check "  onto an empty log folder it runs on an environment that may hold real data, passes the moment on whole, and says the log is not started" "0 1 1" \
  "$RC $(sed -n 's/.*bash -s -- log \/var\/lib\/private\/audit-backbone //p' "$S/logrestore.calls" 2>/dev/null | grep -c '^2026-11-12T10:00:00Z [0-9]\{8\}T[0-9]\{6\}Z blank$' || true) $(chk_has '^the log is not started: release again' "$S/out")"
rc=0
out=$(bash "$OPS_DIR/restore.sh" ridge --log --onto-live 2>&1) || rc=$?
check "  --log with --onto-live is the usage, exit 2, before any call" "2 usage: ops/restore.sh <env> [--log] [--at <time>] [--onto-live | --onto-blank] [--box <name>]" "$rc $out"
# ---- the front door, as the check reads it (docs/plans/2026-11-11-front-door-keys.md, step 3, case 12)
echo "== ops/check.sh reads the front door: the API's own address refuses, the app answers a wrong key of the caller's own"
chk_run door check.sh ridge --reads-only
check "case 12: the check reads the API's own address refusing a call, and the app answering one sent with a wrong key" "0 1 1" \
  "$RC $(chk_has "^ok   the API's own address refuses a call that did not come through the front door: 403" "$S/out") $(chk_has "^ok   the app's address answers a call sent with a wrong door key of its own: 404" "$S/out")"
check "  and the function's variables now name FRONT_DOOR_KEYS among the ten" 1 \
  "$(chk_has "^ok   the function's variables (names only; never the super-admin key): APP_ORIGIN,AUDIT_KEY,AUDIT_URL,BODY_ENCODING,C_STORAGE_URL,ENV_NAME,FRONT_DOOR_KEYS," "$S/out")"
door_case() { # <the API's status> <the edge's mode> → the reds door_reads finds, with those two stand-ins
  local aport eport out apid epid
  aport=$(free_port)
  eport=$(free_port)
  python3 -I "$WORK/api.py" "$aport" "$1" >/dev/null 2>&1 &
  apid=$!; live "$apid"
  FAKE_EDGE_MODE=$2 python3 -I "$WORK/edge.py" "$eport" >/dev/null 2>&1 &
  epid=$!; live "$epid"
  for _ in $(seq 1 50); do if port_taken "$aport" && port_taken "$eport"; then break; fi; sleep 0.1; done
  out=$( (REDS=''; door_reads "http://127.0.0.1:$eport" "http://127.0.0.1:$aport" >/dev/null; printf '%s' "$REDS") 2>&1 )
  kill "$apid" "$epid" 2>/dev/null || true
  echo "$out"
}
check "the door reads are green when the API refuses and the app answers the BFF's 404" "" "$(door_case 403 '')"
refuses_door() { # <name> <the API's status> <the edge's mode> <text the red names>
  local got
  got=$(door_case "$2" "$3")
  if grep -qF -- "$4" <<<"$got"; then echo "  ok   $1"; else echo "  FAIL $1: wanted a red naming '$4', got '$got'"; fail=1; fi
}
refuses_door "  an API that answers a call without the key is red" 200 '' "the API's own address refuses a call that did not come through the front door"
refuses_door "  an app that does not answer a call with a wrong key as the BFF does is red" 403 unknown-is-page "the app's address answers a call sent with a wrong door key"
kill "$chk_api" 2>/dev/null || true
kill "$chk_edge" 2>/dev/null || true
unset FAKE_LAYER4 FAKE_APP FAKE_API

echo "== ops/app.sh run whole, on stand-ins for aws and ssh (rows 27, 28, 30, 31)"
FAKE_APP_PORT=$(free_port)
export FAKE_APP=http://localhost:$FAKE_APP_PORT FAKE_API=http://api-test-host.invalid:9
APP_LOCAL=$(free_port)
export APP_LOCAL_PORT=$APP_LOCAL
mkdir -p "$E2E/ui/assets"
app_sha=$e2e_sha
# the stand-ins carry the commit as the real builds do (CREDO_BUILD), which app.sh refuses to ship without
echo "exports.handler = async () => ({build: '$app_sha'});" >"$E2E/index.js"
echo '<div id="root"></div>' >"$E2E/ui/index.html"
echo 'body{}' >"$E2E/ui/assets/index-abc123.css"
echo "console.log('$app_sha');" >"$E2E/ui/assets/index-abc123.js"
mkdir -p "$E2E/ui/landing"
echo '<h1>vi</h1>' >"$E2E/ui/landing/index.vi.html"
echo '<h1>en</h1>' >"$E2E/ui/landing/index.en.html"
echo '[""]' >"$E2E/ui/landing/pages.json"
export APP_BUNDLE=$E2E/index.js APP_UI_DIR=$E2E/ui
git_e2e() { git -C "$E2E/repo" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false "$@"; }
line_of() { grep -n -- "$1" "$S/aws.calls" | head -n 1 | cut -d: -f1; }

# before layer four: nothing is sent
e2e_fresh app-skip
e2e_run app.sh ridge
check "app.sh before layer four ends green, saying so, and sends nothing" "0 1 gone gone" \
  "$RC $(grep -c '^skipped: ridge.s stack holds no layer four yet' "$S/out" || true) $(file_state "$S/code.zip") $(file_state "$S/ssh.calls")"

# the whole deploy, in the job (GITHUB_ACTIONS and a mask on every secret)
export FAKE_LAYER4=1
e2e_fresh app-job
GITHUB_ACTIONS=true e2e_run app.sh ridge
check "app.sh ships the BFF and the UI: exit 0, and the commit shipped" "0 1" "$RC $(grep -c "^shipped $app_sha\$" "$S/out" || true)"
check "  the service is made sure of through the tunnel with the product's own function" 1 "$(grep -c '^service registered$' "$S/out" || true)"
check "  the environment goes first, then the code, then the description, then the UI's files with index.html last" yes \
  "$([ "$(line_of 'lambda update-function-configuration .*--environment')" -lt "$(line_of 'lambda update-function-code')" ] &&
    [ "$(line_of 'lambda update-function-code')" -lt "$(line_of 'lambda update-function-configuration .*--description')" ] &&
    [ "$(line_of 'lambda update-function-configuration .*--description')" -lt "$(line_of 's3 cp .*--exclude index.html')" ] &&
    [ "$(line_of 's3 cp .*--exclude index.html')" -lt "$(line_of 's3 cp .*index.html --cache-control no-cache')" ] && echo yes || echo no)"
check "  the landing's pages go between the hashed files and index.html: the html and then pages.json, each kept no-cache with its own type, and the hashed files' send leaves them out" "1 1 1 yes" \
  "$(grep -c "s3 cp .*/ui/landing/ s3://ui-test-bucket/landing/ --recursive --exclude \* --include \*.html --cache-control no-cache --content-type text/html; charset=utf-8" "$S/aws.calls" || true) \
$(grep -c "s3 cp .*/ui/landing/ s3://ui-test-bucket/landing/ --recursive --exclude \* --include pages.json --cache-control no-cache --content-type application/json; charset=utf-8" "$S/aws.calls" || true) \
$(grep -c "s3 cp .*/ui/ s3://ui-test-bucket/ --recursive --exclude index.html --exclude landing/\*.html --exclude landing/pages.json --cache-control public, max-age=31536000, immutable" "$S/aws.calls" || true) \
$([ "$(line_of 's3 cp .*--exclude index.html')" -lt "$(line_of 's3 cp .*--include \*.html')" ] &&
    [ "$(line_of 's3 cp .*--include \*.html')" -lt "$(line_of 's3 cp .*--include pages.json')" ] &&
    [ "$(line_of 's3 cp .*--include pages.json')" -lt "$(line_of 's3 cp .*index.html --cache-control no-cache')" ] && echo yes || echo no)"
check "  the zip holds the bundle as index.js, and its checksum was compared" "$(cksum <"$E2E/index.js")" "$(unzip -p "$S/code.zip" index.js | cksum)"
check "  the settings carry the commit as the description, and ridge's subnet and the BFF's group" "$app_sha subnet-test sg-0bff" \
  "$(cat "$S/description") $(sed -n 's/^SubnetIds=\([^,]*\),SecurityGroupIds=\(.*\)$/\1 \2/p' "$S/vpc")"
check "  case 1: the first settings call carries the environment and the VPC settings, no description, and goes before the code" "1 1 0 yes" \
  "$(grep -m1 'lambda update-function-configuration' "$S/aws.calls" | grep -c -- '--environment file://' || true) $(grep -m1 'lambda update-function-configuration' "$S/aws.calls" | grep -c -- '--vpc-config SubnetIds=subnet-test,SecurityGroupIds=sg-0bff' || true) $(grep -m1 'lambda update-function-configuration' "$S/aws.calls" | grep -c -- '--description' || true) \
$([ "$(line_of 'lambda update-function-configuration')" -lt "$(line_of 'lambda update-function-code')" ] && echo yes || echo no)"
check "  case 2: the description, the commit, goes in one later call, after the code's checksum was read and before the UI's files, with ridge's subnet and the BFF's group" "1 yes subnet-test sg-0bff" \
  "$(grep -c "lambda update-function-configuration.*--description $app_sha .*--vpc-config SubnetIds=subnet-test,SecurityGroupIds=sg-0bff" "$S/aws.calls" || true) \
$([ "$(line_of 'get-function-configuration .*CodeSha256')" -lt "$(line_of 'lambda update-function-configuration .*--description')" ] &&
    [ "$(line_of 'lambda update-function-configuration .*--description')" -lt "$(line_of 's3 cp')" ] && echo yes || echo no) \
$(sed -n 's/^SubnetIds=\([^,]*\),SecurityGroupIds=\(.*\)$/\1 \2/p' "$S/vpc")"
check "  the environment file was 0600 when aws read it, and is gone" "600 gone" "$(cat "$S/envfile.mode") $(file_state "$(cat "$S/envfile.path")")"
check "  and it was gone by the next aws call, not left until the run's end" gone "$(file_state "$S/envfile.kept")"
check "  it names the ten variables, and the super-admin key is not among them" "APP_ORIGIN,AUDIT_KEY,AUDIT_URL,BODY_ENCODING,C_STORAGE_URL,ENV_NAME,FRONT_DOOR_KEYS,INTERNAL_ACCESS_KEY,SERVICE_ACCESS_KEY,SERVICE_CODE 0" \
  "$(jq -r '.Variables | keys | join(",")' "$S/envfile.seen") $(grep -c "$FAKE_AKEY" "$S/envfile.seen" || true)"
check "  body encoding: named off for the run, the function is told off, and the index.html sent is the built one with no meta" "off yes 1" \
  "$(jq -r .Variables.BODY_ENCODING "$S/envfile.seen") $(cmp -s "$S/index.sent" "$E2E/ui/index.html" && echo yes || echo no) $(grep -c '^body encoding: off$' "$S/out" || true)"
check "  and holds the app's address as the origin its passkeys are bound to" "$FAKE_APP" "$(jq -r .Variables.APP_ORIGIN "$S/envfile.seen")"
check "  and holds the box's private address for c-storage" "http://10.20.30.40:$BOX_PORT" "$(jq -r .Variables.C_STORAGE_URL "$S/envfile.seen")"
check "  the UI's files other than index.html are kept a year, index.html is read again with the commit in its metadata" "1 1 1" \
  "$(grep -c "immutable" "$S/aws.calls" || true) $(grep -c "index.html --cache-control no-cache.*--metadata commit=$app_sha" "$S/aws.calls" || true) $(grep -c 's3://ui-test-bucket/ --recursive' "$S/aws.calls" || true)"
check "  no key is in the log or on the terminal, apart from GitHub's mask lines" "0 0" "$(cat "$OPS_LOG_DIR"/*.log | grep -cE "$FAKE_IKEY|$FAKE_AKEY|$FAKE_SKEY" || true) $(grep -vE '^::add-mask::' "$S/out" | grep -cE "$FAKE_IKEY|$FAKE_AKEY|$FAKE_SKEY" || true)" 
check "  each key was masked first" 3 "$(grep -cE "^::add-mask::($FAKE_IKEY|$FAKE_AKEY|$FAKE_SKEY)\$" "$S/out" || true)"
check "  the app's address and the API's are masked, and print nowhere" "1 1 0" \
  "$(grep -cF "::add-mask::$FAKE_APP" "$S/out" || true) $(grep -cF "::add-mask::api-test-host.invalid:9" "$S/out" || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cE "localhost:$FAKE_APP_PORT|api-test-host" || true)"
check "  the box's private address is masked, and prints nowhere" "1 0" \
  "$(grep -cF "::add-mask::10.20.30.40" "$S/out" || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cF 10.20.30.40 || true)"
check "  and check.sh never lets expect print it as the wanted value" 0 \
  "$(grep -cE 'expect +"[^"]*" +"(http://)?[$]BOX_LISTEN_ADDR' "$OPS_DIR/check.sh" || true)"
check "  and the log says no key is in it" 1 "$(grep -c '^ok   no key in this log' "$OPS_LOG_DIR"/*.log || true)"
# the activity log's address and key (case 10 of docs/plans/2026-11-12-activity-log.md): from the box's own file, masked first, never in a log
check "  the function's settings carry the log's address, the box's private address on the log's port, and the key the box holds" "http://10.20.30.40:$AUDIT_PORT $FAKE_UKEY" \
  "$(jq -r .Variables.AUDIT_URL "$S/envfile.seen") $(jq -r .Variables.AUDIT_KEY "$S/envfile.seen")"
check "  the log's key is masked first, and is in no log and nowhere on the terminal but the mask line" "1 0 0" \
  "$(grep -cE "^::add-mask::$FAKE_UKEY\$" "$S/out" || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cF "$FAKE_UKEY" || true) $(grep -v '^::add-mask::' "$S/out" | grep -cF "$FAKE_UKEY" || true)"

# case 15 of docs/plans/2026-11-11-delivery-photos.md: a box with no photo-store.env sends the function none of the three settings
check "15: with no photo-store.env the deploy prints that photos are off, and that no driver can deliver, and the function's environment holds none of the three" "1 0" \
  "$(grep -c '^photo-store.env: absent, photos off: no driver can deliver until the file is written' "$S/out" || true) $(jq -r '.Variables | keys | map(select(startswith("PHOTO_STORE_"))) | length' "$S/envfile.seen")"

# a second run: the service is present; the first run's bff.env is left as it is
GITHUB_ACTIONS='' e2e_run app.sh ridge
check "a second app.sh finds the service present, and the box's file left as it is" "0 1 1" \
  "$RC $(grep -c '^service present$' "$S/out" || true) $(grep -c '^shipped ' "$S/out" || true)"

# the body encoding (docs/memo/bff.md, "The tunnel"): every deployed environment on, ridge as production; an explicit word in the run's own environment wins
echo "== ops/app.sh and the body encoding: on everywhere, an explicit word wins, any other word is refused, a page that cannot carry the meta is refused before anything is sent"
mkdir -p "$E2E/ui-head/assets"
cp "$E2E/ui/assets/"* "$E2E/ui-head/assets/"
printf '<!doctype html><html><head><title>t</title></head><body><div id="root"></div></body></html>\n' >"$E2E/ui-head/index.html"
body_meta='<meta name="credo-body-encoding" content="on">'
sent_meta() { grep -cF -- "$body_meta" "$S/index.sent" || true; }
e2e_fresh app-prod
BODY_ENCODING='' APP_UI_DIR=$E2E/ui-head e2e_run app.sh prodtest
check "a production name: the function is told on, and the index.html sent carries the page's meta, once" "0 on 1 1" \
  "$RC $(jq -r .Variables.BODY_ENCODING "$S/envfile.seen") $(sent_meta) $(grep -c '^body encoding: on$' "$S/out" || true)"
e2e_fresh app-ridge-on
BODY_ENCODING='' APP_UI_DIR=$E2E/ui-head e2e_run app.sh ridge
check "ridge by its kind is on, as production is: the function is told on and the page carries the meta, once" "0 on 1 1" \
  "$RC $(jq -r .Variables.BODY_ENCODING "$S/envfile.seen") $(sent_meta) $(grep -c '^body encoding: on$' "$S/out" || true)"
e2e_fresh app-ridge-named-on
BODY_ENCODING=on APP_UI_DIR=$E2E/ui-head e2e_run app.sh ridge
check "an explicit BODY_ENCODING=on gives ridge the same: the function is told on and the page carries the meta" "0 on 1" \
  "$RC $(jq -r .Variables.BODY_ENCODING "$S/envfile.seen") $(sent_meta)"
e2e_fresh app-prod-off
BODY_ENCODING=off APP_UI_DIR=$E2E/ui-head e2e_run app.sh prodtest
check "an explicit BODY_ENCODING=off turns production off for the run: the function is told off and the page carries no meta" "0 off 0" \
  "$RC $(jq -r .Variables.BODY_ENCODING "$S/envfile.seen") $(sent_meta)"
e2e_fresh app-ridge-off
BODY_ENCODING=off APP_UI_DIR=$E2E/ui-head e2e_run app.sh ridge
check "an explicit BODY_ENCODING=off turns ridge off for the run (readable calls in devtools): the function is told off and the page is as built" "0 off yes" \
  "$RC $(jq -r .Variables.BODY_ENCODING "$S/envfile.seen") $(cmp -s "$S/index.sent" "$E2E/ui-head/index.html" && echo yes || echo no)"
# a refused run may make no aws call at all, so its calls file may not exist: that counts as none
aws_calls() { { cat "$S/aws.calls" 2>/dev/null || true; } | grep -c -- "$1" || true; }
e2e_fresh app-body-word
BODY_ENCODING=maybe e2e_run app.sh ridge
check "a BODY_ENCODING that is neither on nor off is refused by name, before the function or the UI is touched" "1 1 0 gone" \
  "$RC $(grep -c "BODY_ENCODING must be on or off, not 'maybe'" "$S/out" || true) $(aws_calls 'lambda update-function') $(file_state "$S/code.zip")"
e2e_fresh app-prod-headless
BODY_ENCODING='' e2e_run app.sh prodtest
check "a production page with no head, which cannot carry the meta, is refused before the function or the UI is touched" "1 1 0 gone" \
  "$RC $(grep -c 'index.html could not be written for body encoding on' "$S/out" || true) $(aws_calls 'lambda update-function') $(file_state "$S/code.zip")"

# case 15 of docs/plans/2026-11-11-pooled-shape.md: a stack that holds a box beside the home box
echo "== ops/app.sh with a box added: the back end is handed every box, and a box that does not answer stops the run before any setting (case 15)"
export FAKE_BOX2=1
e2e_fresh app-box2
GITHUB_ACTIONS=true e2e_run app.sh ridge
check "15: with a box added, app.sh ships, and hands the back end that box beside the home box" "0 1 b2" \
  "$RC $(grep -c "^shipped $app_sha\$" "$S/out" || true) $(jq -r '.Variables.STORAGE_BOXES | fromjson | keys | join(",")' "$S/envfile.seen")"
check "  the box's address, its internal key and the BFF's service key on it are written as the box's own" "http://10.20.30.41:$BOX_PORT $FAKE_IKEY $FAKE_SKEY" \
  "$(jq -r '.Variables.STORAGE_BOXES | fromjson | .b2 | "\(.url) \(.internalKey) \(.serviceKey)"' "$S/envfile.seen")"
check "  the home box's variables are as they were, BODY_ENCODING among them, with STORAGE_BOXES beside them" "APP_ORIGIN,AUDIT_KEY,AUDIT_URL,BODY_ENCODING,C_STORAGE_URL,ENV_NAME,FRONT_DOOR_KEYS,INTERNAL_ACCESS_KEY,SERVICE_ACCESS_KEY,SERVICE_CODE,STORAGE_BOXES http://10.20.30.40:$BOX_PORT" \
  "$(jq -r '.Variables | keys | join(",")' "$S/envfile.seen") $(jq -r .Variables.C_STORAGE_URL "$S/envfile.seen")"
check "  the BFF's service is made sure of on the box added too, through its own instance and its own forward" "1 yes 1" \
  "$(grep -c '^box b2: service ' "$S/out" || true) $([ "$(grep -c 'ec2-user@i-test-b2' "$S/ssh.calls" || true)" -gt 0 ] && echo yes || echo no) $(grep -c -e "-L 127.0.0.1:$APP_LOCAL:10.20.30.41:$BOX_PORT" "$S/ssh.calls" || true)"
check "  the box's address is masked and in no log, the keys are in no log, and each of the two connections is closed once" "1 0 0 2" \
  "$(grep -cF "::add-mask::10.20.30.41" "$S/out" || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cF 10.20.30.41 || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cE "$FAKE_IKEY|$FAKE_AKEY|$FAKE_SKEY" || true) $(grep -c -e '-O exit' "$S/ssh.calls" || true)"
e2e_fresh app-box2-down
FAKE_BOX2_DOWN=1 e2e_run app.sh ridge
check "  a box that does not answer stops the run, naming it, with no setting written, no code and no file sent" "nonzero 1 gone 0 0" \
  "$([ "$RC" != 0 ] && echo nonzero || echo "$RC") $(grep -c 'the box b2 does not answer through the endpoint' "$S/out" || true) $(file_state "$S/code.zip") $(grep -c 'lambda update-function' "$S/aws.calls" || true) $(grep -c 's3 cp' "$S/aws.calls" || true)"
check "  and the home box's connection was closed on the way out" 1 "$(grep -c -e '-O exit' "$S/ssh.calls" || true)"
# a name the stack does not hold is refused by the four scripts that take one, before they send, change or open anything on a box
e2e_fresh box-nope-tunnel
e2e_run tunnel.sh ridge --box nope
check "a box the stack does not hold is refused by tunnel.sh, naming the ones it does" "1 1" "$RC $(grep -c "stack ridge holds no box 'nope' (the boxes added: b2 )" "$S/out" || true)"
e2e_fresh box-nope-drill
e2e_run drill.sh ridge --box nope
check "  by drill.sh" "1 1" "$RC $(grep -c "stack ridge holds no box 'nope'" "$S/out" || true)"
e2e_fresh box-nope-check
e2e_run check.sh ridge --box nope
check "  by check.sh" "1 1" "$RC $(grep -c "stack ridge holds no box 'nope'" "$S/out" || true)"
e2e_fresh box-nope-release
RELEASE_BINARY=$WORK/server-e2e e2e_run release.sh ridge --box nope
check "  by release.sh, with nothing sent" "1 1 gone" "$RC $(grep -c "stack ridge holds no box 'nope'" "$S/out" || true) $(file_state "$S/ssh.calls")"
for sc in release check drill tunnel restore; do
  check "  $sc.sh's usage names --box" 1 "$(grep -c -e "usage: ops/$sc.sh .*--box <name>" "$OPS_DIR/$sc.sh" || true)"
done
unset FAKE_BOX2

# ---- the deploy copies the door's key (docs/plans/2026-11-11-front-door-keys.md, step 3, case 11)
echo "== ops/app.sh sets the function's FRONT_DOOR_KEYS from the distribution's header"
e2e_fresh app-door
GITHUB_ACTIONS=true e2e_run app.sh ridge
check "case 11: app.sh sets the function's key from the distribution's, read once before the function is changed" "0 1 yes" \
  "$RC $(grep -c 'cloudfront get-distribution-config --id E1TESTDIST' "$S/aws.calls" || true) \
$([ "$(line_of 'cloudfront get-distribution-config')" -lt "$(line_of 'lambda update-function-configuration')" ] && echo yes || echo no)"
check "  the function's environment holds that key as FRONT_DOOR_KEYS, and the key is in no other variable" "$FAKE_DKEY 1" \
  "$(jq -r .Variables.FRONT_DOOR_KEYS "$S/envfile.seen") $(grep -c "$FAKE_DKEY" "$S/envfile.seen" || true)"
check "  the key is masked first, and is in no log, no aws or ssh call, and not on the terminal but in GitHub's mask line" "1 0 0 0 0" \
  "$(grep -cF "::add-mask::$FAKE_DKEY" "$S/out" || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cF "$FAKE_DKEY" || true) $(grep -cF "$FAKE_DKEY" "$S/aws.calls" || true) $(grep -cF "$FAKE_DKEY" "$S/ssh.calls" || true) $(grep -vE '^::add-mask::' "$S/out" | grep -cF "$FAKE_DKEY" || true)"
e2e_fresh app-door-none
FAKE_DOOR_NONE=1 e2e_run app.sh ridge
check "  a distribution whose API origin carries no key stops the deploy by name, before the function is changed" "1 1 0 0" \
  "$RC $(grep -c "carries no x-front-door-key of 64 hex characters" "$S/out" || true) $(grep -c 'lambda update-function' "$S/aws.calls" || true) $(grep -c 's3 cp' "$S/aws.calls" || true)"
e2e_fresh app-door-noid
FAKE_DISTID_NONE=1 e2e_run app.sh ridge
check "  a stack that names no distribution stops the deploy by name, and the aws call for it is never made" "1 1 0" \
  "$RC $(grep -c "names no distribution" "$S/out" || true) $(grep -c 'cloudfront get-distribution-config' "$S/aws.calls" || true)"

# the function runs other code than was sent
e2e_fresh app-sha
FAKE_BAD_SHA=1 e2e_run app.sh ridge
check "a function whose CodeSha256 is not the upload's stops the deploy before the UI's files" "1 1" \
  "$RC $(grep -c 'the function runs code of checksum' "$S/out" || true)"
check "  and no UI file is sent" 0 "$(grep -c 's3 cp' "$S/aws.calls" || true)"
check "  case 4: and the description is left as it was: no call names one" "gone 0" \
  "$(file_state "$S/description") $(grep -c 'lambda update-function-configuration.*--description' "$S/aws.calls" || true)"

# the code write fails: the description is never written (the production plan's case 3)
e2e_fresh app-codefail
FAKE_CODE_FAIL=1 e2e_run app.sh ridge
check "case 3: a code write that fails stops the run there, leaves the description as it was and sends no UI file" "failed 1 gone 0 0" \
  "$([ "$RC" != 0 ] && echo failed || echo "exit $RC") $(grep -c 'stand-in aws: update-function-code failed' "$S/out" || true) $(file_state "$S/description") $(grep -c 'lambda update-function-configuration.*--description' "$S/aws.calls" || true) $(grep -c 's3 cp' "$S/aws.calls" || true)"

# a bundle or a UI built without the commit is refused before anything is sent (row 39)
e2e_fresh app-unstamped-bundle
echo 'exports.handler = async () => ({build: "dev"});' >"$E2E/unstamped.js"
APP_BUNDLE=$E2E/unstamped.js e2e_run app.sh ridge
check "a bundle that does not carry the commit stops the deploy before anything is sent" "1 1 gone gone" \
  "$RC $(grep -c 'the bundle carries no .*built without CREDO_BUILD' "$S/out" || true) $(file_state "$S/code.zip") $(file_state "$S/ssh.calls")"
e2e_fresh app-unstamped-ui
mkdir -p "$E2E/unstamped-ui/assets"
echo '<div id="root"></div>' >"$E2E/unstamped-ui/index.html"
echo "console.log('dev');" >"$E2E/unstamped-ui/assets/index-abc123.js"
APP_UI_DIR=$E2E/unstamped-ui e2e_run app.sh ridge
check "a UI whose scripts do not carry the commit stops the deploy before anything is sent" "1 1 gone gone" \
  "$RC $(grep -c 'the UI.s scripts carry no .*built without CREDO_BUILD' "$S/out" || true) $(file_state "$S/code.zip") $(file_state "$S/ssh.calls")"

# ridge never moves backwards: the function already runs a descendant
e2e_fresh app-superseded
desc_newer=$(git_e2e commit-tree "HEAD^{tree}" -p HEAD -m newer)
FAKE_RUNNING=$desc_newer e2e_run app.sh ridge
check "a function that runs a newer commit is left as it is: exit 0, nothing sent" "0 1 gone" \
  "$RC $(grep -c "^nothing sent: $app_sha is behind what ridge runs" "$S/out" || true) $(file_state "$S/code.zip")"

echo "== ops/app.sh on a box that holds no key for the activity log (case 10 of docs/plans/2026-11-12-activity-log.md)"
e2e_fresh app-no-audit-key
FAKE_NO_AUDIT_KEY=1 e2e_run app.sh ridge
check "a box with no /etc/audit-backbone/keys.env is refused by name, before the function or the UI is touched" "1 1 0 gone" \
  "$RC $(grep -c 'the box holds no /etc/audit-backbone/keys.env: ops/release.sh ridge ships the activity log' "$S/out" || true) $(grep -c 'lambda update-function' "$S/aws.calls" || true) $(file_state "$S/code.zip")"

echo "== ops/app.sh on a box that holds photo-store.env: the three settings go into the function's whole environment, masked (case 15 of docs/plans/2026-11-11-delivery-photos.md)"
e2e_fresh app-photos
GITHUB_ACTIONS=true FAKE_PHOTO_STORE=1 e2e_run app.sh ridge
check "15: with a photo-store.env on the box the function's environment holds the three settings as the file has them" "0 $FAKE_PURL $FAKE_PKID $FAKE_PSEC" \
  "$RC $(jq -r .Variables.PHOTO_STORE_URL "$S/envfile.seen") $(jq -r .Variables.PHOTO_STORE_KEY_ID "$S/envfile.seen") $(jq -r .Variables.PHOTO_STORE_KEY_SECRET "$S/envfile.seen")"
check "  the ten variables stay, so the function holds thirteen names, and check.sh takes that list" "$BFF_ENV_NAMES_PHOTOS yes" \
  "$(jq -r '.Variables | keys | join(",")' "$S/envfile.seen") $([ "$(function_env_names "$(jq -c '{Names: (.Variables | keys)}' "$S/envfile.seen")")" = "$BFF_ENV_NAMES_PHOTOS" ] && echo yes || echo no)"
check "  each of the three is masked first, and is in no log and nowhere on the terminal but the mask lines" "3 0 0" \
  "$(grep -cE "^::add-mask::($FAKE_PURL|$FAKE_PKID|$FAKE_PSEC)\$" "$S/out" || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cE "$FAKE_PURL|$FAKE_PKID|$FAKE_PSEC" || true) $(grep -v '^::add-mask::' "$S/out" | grep -cE "$FAKE_PURL|$FAKE_PKID|$FAKE_PSEC" || true)"
e2e_fresh app-photos-partial
FAKE_PHOTO_STORE=1 FAKE_PHOTO_PARTIAL=1 e2e_run app.sh ridge
check "  a file holding two of the three is refused by name, before the function is touched" "1 1 0" \
  "$RC $(grep -c "photo-store.env holds not all three" "$S/out" || true) $(grep -c 'lambda update-function' "$S/aws.calls" || true)"

e2e_fresh app-photos-sshfail
FAKE_PHOTO_SSH_FAIL=1 e2e_run app.sh ridge
check "  a box that cannot be asked about photo-store.env (ssh's 255) stops the deploy by name, before the function is touched, never as an absent file" "1 1 0 0" \
  "$RC $(grep -c 'could not be asked whether photo-store.env is there (exit 255)' "$S/out" || true) $(grep -c 'lambda update-function' "$S/aws.calls" || true) $(grep -c 'photos off' "$S/out" || true)"
check "  bff_settings_set refuses a call that never ran photo_store_read, as it refuses one that never ran audit_read" 1 \
  "$(bash -c '. "$1/lib.sh"; AUDIT_KEY=k; bff_settings_set door' _ "$OPS_DIR" 2>&1 | grep -c 'bff_settings_set: photo_store_read first' || true)"
# M2: bash 3.2 writes a here-string to a temp file, so none may carry a key's value
check "  ops/lib.sh holds no here-string that carries a key's value (a secret reaches a command on a pipe)" 0 \
  "$(grep -cE '<<<.*(kv|SECRET|STORAGE_BOXES_JSON|pass)' "$OPS_DIR/lib.sh" || true)"

echo "== ops/photo-store.sh: the four values typed, the box's file, the two asks of the bucket, nothing typed anywhere but the box"
PS_BIN=$E2E/photobin
mkdir -p "$PS_BIN"
# the stand-in curl: it keeps its arguments, and answers a signed read (FAKE_READ: status and R2's code) or a preflight
# (FAKE_CORS=none: a bucket with no rule)
cat >"$PS_BIN/curl" <<'STANDIN'
#!/bin/bash
S=${FAKE_STATE:?}
echo "$*" >>"$S/curl.args"
cat >>"$S/curl.stdin"
out='' hdr='' origin='' prev=''
for a in "$@"; do
  case $prev in -o) out=$a ;; -D) hdr=$a ;; -H) case $a in "Origin: "*) origin=${a#Origin: } ;; esac ;; esac
  prev=$a
done
case " $* " in
  *" -X OPTIONS "*)
    if [ "${FAKE_CORS:-}" = none ]; then printf 'HTTP/1.1 403 Forbidden\r\n' >"$hdr"; printf 403; exit 0; fi
    printf 'HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: %s\r\nAccess-Control-Allow-Methods: PUT, GET\r\nAccess-Control-Allow-Headers: content-type\r\n' "$origin" >"$hdr"
    printf 204 ;;
  *)
    set -- ${FAKE_READ:-404 NoSuchKey}
    printf '<Error><Code>%s</Code></Error>' "$2" >"$out"
    printf '%s' "$1" ;;
esac
STANDIN
chmod +x "$PS_BIN/curl"
PS_ADDR=https://account0test.r2.example.invalid
PS_ID=typedkeyid0123456789abcdef
PS_SECRET=typedkeysecret9876543210fedcba9876543210
photo_run() { # <state name> <address> <bucket> <id> <secret> [VAR=value…]: the script whole in the clone, the four values on its input
  e2e_fresh "$1"
  printf '%s\n' "$2" "$3" "$4" "$5" >"$S/typed"
  shift 5
  RC=0
  (cd "$E2E/repo" && env PATH="$PS_BIN:$PATH" OPS_TEST_NO_TTY=1 "$@" bash ops/photo-store.sh ridge) >"$S/out" 2>&1 <"$S/typed" || RC=$?
}
ps_calls() { echo "$(file_state "$S/aws.calls") $(file_state "$S/ssh.calls") $(file_state "$S/curl.args")"; }
ps_typed() { cat "$OPS_LOG_DIR"/*.log "$S/out" "$S/ssh.calls" "$S/curl.args" 2>/dev/null | grep -cE "$PS_ADDR|$PS_ID|$PS_SECRET" || true; }
photo_run ps-notty "$PS_ADDR" photos "$PS_ID" "$PS_SECRET" OPS_TEST_NO_TTY=
check "no terminal is refused before any call" "1 1 gone gone gone" "$RC $(grep -c '^error: no terminal on the input' "$S/out" || true) $(ps_calls)"
photo_run ps-empty "$PS_ADDR" photos "$PS_ID" ''
check "an empty value is refused before any call" "1 1 gone gone gone" "$RC $(grep -c '^error: a value is empty' "$S/out" || true) $(ps_calls)"
photo_run ps-space "$PS_ADDR" photos "$PS_ID" "two words"
check "a value with a space is refused before any call" "1 1 gone gone gone" "$RC $(grep -c '^error: a value has a space in it' "$S/out" || true) $(ps_calls)"
photo_run ps-quote "$PS_ADDR" photos "$PS_ID" 'a"quote'
check "  and one with a quote" "1 1 gone gone gone" "$RC $(grep -c '^error: a value has a quote or a backslash in it' "$S/out" || true) $(ps_calls)"
for addr in http://account0test.r2.example.invalid "$PS_ADDR/photos"; do
  photo_run ps-address "$addr" photos "$PS_ID" "$PS_SECRET"
  check "a wrong address is refused before any call ($([ "$addr" = "$PS_ADDR/photos" ] && echo 'with the bucket on it' || echo 'not https'))" "1 1 gone gone gone" \
    "$RC $(grep -c '^error: the address must start with https:// and end at the host' "$S/out" || true) $(ps_calls)"
done
photo_run ps-green "$PS_ADDR" photos "$PS_ID" "$PS_SECRET" FAKE_DOMAIN=1
check "a first run, before any release: green, the file written and read back, the bucket's two answers" "0 1 1 1 1 == green == exit 0" \
  "$RC $(grep -c '^photo-store.env: written, mode 600$' "$S/out" || true) $(grep -c '^ok   the box.s file reads back as typed$' "$S/out" || true) $(grep -c '^ok   the bucket takes the key$' "$S/out" || true) $(grep -c '^ok   the bucket lets a company.s page send a photo$' "$S/out" || true) $(grep -E '^== (green|exit)' "$OPS_LOG_DIR"/*.log | tr '\n' ' ' | sed 's/ $//')"
check "  the folder is made first, and the file holds the address with the bucket, the id and the secret" "1 $PS_ADDR/photos $PS_ID $PS_SECRET" \
  "$(grep -c 'sudo test -d /etc/c-storage || sudo install -d -m 0755 /etc/c-storage' "$S/ssh.calls" || true) $(sed -n 's/^PHOTO_STORE_URL=//p' "$S/box/photo-store.env") $(sed -n 's/^PHOTO_STORE_KEY_ID=//p' "$S/box/photo-store.env") $(sed -n 's/^PHOTO_STORE_KEY_SECRET=//p' "$S/box/photo-store.env")"
check "  nothing typed is in the log, on the terminal or in any command's arguments" 0 "$(ps_typed)"
check "  curl has the key on its standard input, and the preflight comes from a company's address for a PUT" "1 1" \
  "$(grep -c "^user = \"$PS_ID:$PS_SECRET\"\$" "$S/curl.stdin" || true) $(grep -c 'Origin: https://probe.ridge.example.test .*Access-Control-Request-Method: PUT' "$S/curl.args" || true)"
check "  an environment never released is told of no deploy" 0 "$(grep -c 'gh workflow run' "$S/out" || true)"
photo_run ps-released "$PS_ADDR" photos "$PS_ID" "$PS_SECRET" FAKE_DOMAIN=1 FAKE_RELEASED=1
check "  a released one is told the deploy that takes the file" "0 1" \
  "$RC $(grep -c '^ridge already runs: it takes these at its next deploy: gh workflow run deploy.yml --ref deploy/ridge$' "$S/out" || true)"
photo_run ps-refused "$PS_ADDR" photos "$PS_ID" "$PS_SECRET" FAKE_DOMAIN=1 'FAKE_READ=403 SignatureDoesNotMatch'
check "a key the bucket refuses is red, naming it, and nothing typed is printed" "1 1 0" \
  "$RC $(grep -c '^RED  the bucket refuses the key (HTTP 403 SignatureDoesNotMatch)' "$S/out" || true) $(ps_typed)"
photo_run ps-nobucket "$PS_ADDR" photos "$PS_ID" "$PS_SECRET" 'FAKE_READ=404 NoSuchBucket'
check "  and so is a bucket that is not there, though it answers 404 too" "1 1" "$RC $(grep -c '^RED  there is no bucket of that name' "$S/out" || true)"
photo_run ps-norule "$PS_ADDR" photos "$PS_ID" "$PS_SECRET" FAKE_DOMAIN=1 FAKE_CORS=none
check "a bucket with no rule for the app's pages is red, naming the rule" "1 1" "$RC $(grep -c "^RED  the bucket.s rule does not let a company.s page send a photo (HTTP 403)" "$S/out" || true)"
photo_run ps-nodomain "$PS_ADDR" photos "$PS_ID" "$PS_SECRET"
check "with no domain in the stack the rule is not asked, said so, and the run is green" "0 1 0" \
  "$RC $(grep -c '^skipped: ridge.s stack names no domain' "$S/out" || true) $(grep -c -- '-X OPTIONS' "$S/curl.args" || true)"

echo "== ops/release.sh ends the deploy job's later steps when superseded"
e2e_fresh release-superseded
printf 'binary' >"$E2E/binary"
: >"$S/gh_output"
GITHUB_ACTIONS=true GITHUB_OUTPUT=$S/gh_output RELEASE_BINARY=$E2E/binary FAKE_RUNNING=$desc_newer e2e_run release.sh ridge
check "a superseded release exits 0, sends nothing and writes superseded=true for the job" "0 superseded=true 0" \
  "$RC $(cat "$S/gh_output") $(grep -c 'tee /opt/c-storage' "$S/ssh.calls" || true)"
e2e_fresh release-superseded-by-hand
GITHUB_ACTIONS='' RELEASE_BINARY=$E2E/binary FAKE_RUNNING=$desc_newer e2e_run release.sh ridge
check "  by hand it exits 0 as before" 0 "$RC"

echo "== the night stop on the box (ops/night-stop.sh: cases 1 to 6 of docs/plans/2026-11-18-ridge-night-stop.md, on stand-ins for curl, aws, systemctl and logger)"
# The box's script, run on this machine against a folder that stands for /etc/c-storage and stand-ins first on PATH. The status
# is read from numbered files (the n-th call reads status.n, the last one stays), the bucket's listing is one file.
NS=$WORK/ns
mkdir -p "$NS/bin" "$NS/etc"
printf 'INTERNAL_ACCESS_KEY=%s\nX_SUPER_ADMIN_KEY=%s\n' "$(printf 'a%.0s' $(seq 1 32))" "$(printf 'b%.0s' $(seq 1 32))" >"$NS/etc/keys.env"
printf 'LISTEN_ADDR=10.20.30.40\n' >"$NS/etc/listen.env"
printf 'COPY_URL=s3://credo-test-copy/Box/records?region=ap-southeast-5\nAWS_REGION=ap-southeast-5\n' >"$NS/etc/copy.env"
printf '[Service]\nEnvironment=PORT=3181\n' >"$NS/c-storage.service"
cat >"$NS/bin/curl" <<'STANDIN'
#!/bin/bash
N=${NS_DIR:?}
cat >"$N/curl.config"
date +%s >>"$N/curl.times"
[ ! -e "$N/curl.fail" ] || exit 22
echo "$*" >>"$N/curl.args"
n=$(($(cat "$N/curl.n" 2>/dev/null || echo 0) + 1))
echo "$n" >"$N/curl.n"
max=$(cat "$N/status.max")
if [ "$n" -gt "$max" ]; then n=$max; fi
# a status written with @FIRST@ is answered with the second of the proof's own first read, fixed for the run, so the write is
# "this very second" however long the machine took between the setup and the script
if [ ! -e "$N/first.stamp" ]; then date -u +%Y-%m-%dT%H:%M:%SZ >"$N/first.stamp"; fi
sed "s/@FIRST@/$(cat "$N/first.stamp")/" "$N/status.$n"
STANDIN
cat >"$NS/bin/aws" <<'STANDIN'
#!/bin/bash
N=${NS_DIR:?}
date +%s >>"$N/aws.times"
echo "$*" >>"$N/aws.calls"
[ ! -e "$N/aws.fail" ] || { echo "stand-in aws: AccessDenied" >&2; exit 254; }
cat "$N/listing"
STANDIN
printf '#!/bin/sh\necho "Fri 2026-12-04 08:00:00 UTC"\n' >"$NS/bin/systemctl"
cat >"$NS/bin/logger" <<'STANDIN'
#!/bin/bash
echo "$*" >>"${NS_DIR:?}/logger.calls"
STANDIN
chmod +x "$NS/bin/curl" "$NS/bin/aws" "$NS/bin/systemctl" "$NS/bin/logger"
iso_at() { date -u -d "@$1" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u -r "$1" +%Y-%m-%dT%H:%M:%SZ; }
# ns_fresh: a clean state; ns_status <seconds before now>... the status calls in order (null: no last write)
ns_fresh() {
  rm -f "$NS"/status.* "$NS"/curl.* "$NS"/first.stamp "$NS"/aws.* "$NS"/logger.calls "$NS/listing" "$NS/poweroff" "$NS/last"
}
ns_status() {
  local n=0 age t
  for age in "$@"; do
    n=$((n + 1))
    if [ "$age" = null ]; then
      printf '{"freeBytes":5000000000,"lastWriteAt":null}' >"$NS/status.$n"
    elif [ "$age" = first ]; then
      printf '{"freeBytes":5000000000,"lastWriteAt":"@FIRST@"}' >"$NS/status.$n"
    else
      t=$(iso_at $(($(date +%s) - age)))
      printf '{"freeBytes":5000000000,"lastWriteAt":"%s"}' "$t" >"$NS/status.$n"
    fi
  done
  echo "$n" >"$NS/status.max"
}
ns_status_time() { sed -n 's/.*"lastWriteAt":"\([^"]*\)".*/\1/p' "$NS/status.$1"; }
# ns_listing <seconds after the n-th status' last write>: the bucket's newest object, as aws prints it for --output json
ns_listing() {
  local w
  w=$(ns_status_time "$1")
  printf '"%s"\n' "$(iso_at $(($(date -u -d "$w" +%s 2>/dev/null || date -j -u -f %Y-%m-%dT%H:%M:%SZ "$w" +%s) + $2)) | sed 's/Z$/+00:00/')" >"$NS/listing"
}
NS_OUT=''
NS_RC=0
ns_run() { # <script> [VAR=value...]: the box's script with the stand-ins; its output in NS_OUT, its exit in NS_RC
  local script=$1
  shift
  NS_RC=0
  NS_OUT=$(env NS_DIR="$NS" PATH="$NS/bin:$PATH" NIGHT_ETC="$NS/etc" NIGHT_UNIT="$NS/c-storage.service" NIGHT_SETTLE=2 \
    NIGHT_POWEROFF="touch $NS/poweroff" NIGHT_LAST="$NS/last" "$@" bash "$script" 2>&1) || NS_RC=$?
}
ns_calls() { if [ -f "$NS/$1" ]; then wc -l <"$NS/$1" | tr -d ' '; else echo 0; fi; }
ns_has() { grep -cF -- "$1" <<<"$NS_OUT" || true; }

# case 1: a copy no older than the last write, in whole seconds, powers the box off, and the line is kept in the journal and on the disk
ns_fresh
ns_status 30
ns_listing 1 1
ns_run "$OPS_DIR/night-stop.sh"
w=$(ns_status_time 1)
check "1: a copy newer than the last write is proved, the box powers off, exit 0" "0 1 there" "$NS_RC $(ns_has "night-stop: proved: the copy holds the last write of $w") $(file_state "$NS/poweroff")"
check "  the line is in the journal's tag and on the system disk, and the key never in the output" "1 1 0" \
  "$(grep -c "night-stop: proved: the copy holds the last write of $w" "$NS/logger.calls") $(grep -c "night-stop: proved: the copy holds the last write of $w" "$NS/last") $(ns_has "$(sed -n 's/^INTERNAL_ACCESS_KEY=//p' "$NS/etc/keys.env")")"
check "  the bucket's path is the box's own, listed with its prefix" 1 "$(grep -c -- '--bucket credo-test-copy --prefix Box/records/' "$NS/aws.calls")"
ns_fresh
ns_status 30
ns_listing 1 0
ns_run "$OPS_DIR/night-stop.sh"
check "1: a copy of the very second of the last write is proved (whole seconds)" "0 there" "$NS_RC $(file_state "$NS/poweroff")"
# case 2: a copy behind the last write refuses the stop
ns_fresh
ns_status 30
ns_listing 1 -1
ns_run "$OPS_DIR/night-stop.sh"
check "2: a copy one second behind the last write refuses: no power-off, the refused line, exit 1" "1 1 gone" \
  "$NS_RC $(ns_has "night-stop: refused: the newest copy") $(file_state "$NS/poweroff")"
check "  the refusal is kept on the system disk for the check" 1 "$(grep -c 'night-stop: refused: the newest copy' "$NS/last")"
# case 3: a bucket that cannot be listed refuses
ns_fresh
ns_status 30
ns_listing 1 1
touch "$NS/aws.fail"
ns_run "$OPS_DIR/night-stop.sh"
check "3: a bucket that cannot be listed refuses the stop, never reads as proved" "1 1 gone 0" \
  "$NS_RC $(ns_has 'night-stop: refused: the bucket s3://credo-test-copy/Box/records/ could not be listed') $(file_state "$NS/poweroff") $(ns_has 'night-stop: proved')"
ns_fresh
ns_status 30
ns_listing 1 1
printf 'null\n' >"$NS/listing"
ns_run "$OPS_DIR/night-stop.sh"
check "3: a bucket that holds nothing under the path refuses too" "1 1 gone" "$NS_RC $(ns_has 'night-stop: refused: the bucket holds no copy') $(file_state "$NS/poweroff")"
ns_fresh
ns_status 30
ns_listing 1 1
touch "$NS/curl.fail"
ns_run "$OPS_DIR/night-stop.sh"
check "  a c-storage that does not answer refuses the stop, the bucket never read" "1 1 gone 0" \
  "$NS_RC $(ns_has "night-stop: refused: c-storage's /api/status did not answer") $(file_state "$NS/poweroff") $(ns_calls aws.calls)"
# case 4: the proof waits until the last write is NIGHT_SETTLE (here 2) seconds old before it reads the bucket
ns_fresh
ns_status first
printf '"%s"\n' "$(iso_at $(($(date +%s) + 3600)) | sed 's/Z$/+00:00/')" >"$NS/listing"
ns_run "$OPS_DIR/night-stop.sh"
first_status=$(head -n 1 "$NS/curl.times")
first_list=$(head -n 1 "$NS/aws.times")
check "4: a last write of this very second is waited out: the bucket is read at least 2 s after the first status" "0 yes 1" \
  "$NS_RC $([ $((first_list - first_status)) -ge 2 ] && echo yes || echo no) $(ns_has 'waiting: the last write is')"
ns_fresh
ns_status 30
ns_listing 1 1
ns_run "$OPS_DIR/night-stop.sh"
check "  a last write already old enough is not waited for" "0 0" "$NS_RC $(ns_has 'waiting:')"
# case 5: a write between the proof and the power-off runs the proof once more
ns_fresh
ns_status 30 1 1 1
ns_listing 2 60
ns_run "$OPS_DIR/night-stop.sh"
w2=$(ns_status_time 2)
check "5: a write after the proof is proved again: the bucket is read twice, the line names the newer write, then power-off" "0 2 1 1 there" \
  "$NS_RC $(ns_calls aws.calls) $(ns_has 'a write came while the proof ran: proving again') $(ns_has "night-stop: proved: the copy holds the last write of $w2") $(file_state "$NS/poweroff")"
ns_fresh
# every write old enough, so no wait changes which status the proof reads next, whatever the machine's pace
ns_status 40 30 20
ns_listing 2 60
ns_run "$OPS_DIR/night-stop.sh"
check "  a second new write refuses, no power-off" "1 1 gone" "$NS_RC $(ns_has 'night-stop: refused: c-storage was written to again') $(file_state "$NS/poweroff")"
# case 6: no write since c-storage started is said with its start time, and the stop goes on
ns_fresh
ns_status null
ns_run "$OPS_DIR/night-stop.sh"
check "6: no write since c-storage started: the line says so with its start time, the bucket is not read, the box powers off" "0 1 0 there" \
  "$NS_RC $(ns_has 'night-stop: proved: c-storage has seen no write since it started at Fri 2026-12-04 08:00:00 UTC; there is nothing new to copy') $(ns_calls aws.calls) $(file_state "$NS/poweroff")"
# the status is read the way copy_status reads it: the key in curl's config on stdin, never in an argument
check "  the status is read with the internal key in curl's config, never in an argument" "yes 0" \
  "$(grep -q 'X-Internal-Access-Key: a' "$NS/curl.config" && echo yes || echo no) $(grep -c "$(sed -n 's/^INTERNAL_ACCESS_KEY=//p' "$NS/etc/keys.env")" "$NS/curl.args" || true)"

# later 5 of the 2026-12-05 evening review: no stop during a release. ops/release.sh keeps /run/credo-release on the box from before
# c-storage restarts to its end; the stop refuses while that file is under 30 minutes old, naming the release, and ignores an older one.
ago() { TZ=UTC date -u -d "$1 minutes ago" +%Y%m%d%H%M 2>/dev/null || TZ=UTC date -u -v-"$1"M +%Y%m%d%H%M; }
ns_fresh
ns_status 30
ns_listing 1 1
rm -f "$NS/release"
touch "$NS/release"
ns_run "$OPS_DIR/night-stop.sh" NIGHT_RELEASE="$NS/release"
check "later 5: a release's marker made just now refuses the stop, naming the release: no power-off, nothing read, exit 1" "1 1 gone 0 0" \
  "$NS_RC $(ns_has 'night-stop: refused: a release is running on this box') $(file_state "$NS/poweroff") $(ns_calls curl.args) $(ns_calls aws.calls)"
check "  the refusal is kept on the system disk for the check" 1 "$(grep -c 'night-stop: refused: a release is running on this box' "$NS/last")"
ns_fresh
ns_status 30
ns_listing 1 1
TZ=UTC touch -t "$(ago 29)" "$NS/release"
ns_run "$OPS_DIR/night-stop.sh" NIGHT_RELEASE="$NS/release"
check "  a marker 29 minutes old still refuses" "1 gone" "$NS_RC $(file_state "$NS/poweroff")"
ns_fresh
ns_status 30
ns_listing 1 1
TZ=UTC touch -t "$(ago 120)" "$NS/release"
ns_run "$OPS_DIR/night-stop.sh" NIGHT_RELEASE="$NS/release"
check "  a marker two hours old (a release that died) is not held to: proved and powered off, exit 0" "0 1 there" \
  "$NS_RC $(ns_has 'night-stop: proved') $(file_state "$NS/poweroff")"
rm -f "$NS/release"

# release_marker_guard <release.sh>: the marker is written before anything reaches c-storage's restart, and every end removes it
# shellcheck disable=SC2016 # the script's source text is searched, not expanded
release_marker_guard() {
  need "$1" "^box 'sudo touch /run/credo-release'" "the release does not write /run/credo-release on the box"
  first_before "$1" "^box 'sudo touch /run/credo-release'" "sudo systemctl daemon-reload && sudo systemctl enable c-storage" "the release's marker is written after c-storage is restarted"
  first_before "$1" "^box 'sudo touch /run/credo-release'" '^step "the binary and the unit, sent"' "the release's marker is written after the first byte is sent"
  awk '/^cleanup_extra\(\) \{/ {on = 1} on && /sudo rm -f \/run\/credo-release/ {found = 1} on && /^\}/ {on = 0} END {exit !found}' "$1" || die "cleanup_extra, which runs on every end, does not remove /run/credo-release"
}
passes "the release writes its marker on the box before c-storage restarts, and every end removes it (later 5)" release_marker_guard "$OPS_DIR/release.sh"
refuses "  a release that never writes the marker is refused (later 5)" "does not write /run/credo-release" \
  release_marker_guard "$(mutated release-nomark.sh "/^box 'sudo touch \/run\/credo-release'/d" "$OPS_DIR/release.sh")"
refuses "  a release that writes it after the restart is refused (later 5)" "after c-storage is restarted" \
  release_marker_guard "$(mutated release-latemark.sh "/^box 'sudo touch \/run\/credo-release'/d; s#^step \"/health names the commit\"#box 'sudo touch /run/credo-release'\n&#" "$OPS_DIR/release.sh")"
refuses "  a release that leaves the marker standing at its end is refused (later 5)" "does not remove /run/credo-release" \
  release_marker_guard "$(mutated release-keepmark.sh 's#sudo rm -f /run/credo-release#true#' "$OPS_DIR/release.sh")"

echo "== ops/night.sh run whole, on stand-ins for aws and ssh (cases 7 to 11 of docs/plans/2026-11-18-ridge-night-stop.md: a real environment's stop refused while it holds a company, the proof over the tunnel, the box read stopped, a start only for a stopped box and /health before green)"
# The stand-ins on top of the base ones: aws answers a box's state from a file and counts the starts and the waits; ssh answers the
# script the stop sends (`sudo bash -s`) with a canned proof line, powering the stand-in box off (its state file) when it is proved,
# and answers /health only from its third try, which the start must wait for.
NT=$E2E/night
mkdir -p "$NT/bin"
cat >"$NT/bin/aws" <<'STANDIN'
#!/bin/bash
S=${FAKE_STATE:?}
echo "${AWS_REGION:-none}" >>"$S/regions"
case "$*" in
  *"ec2 describe-instances"*) echo "aws $*" >>"$S/aws.calls"; cat "$S/box.state" ;;
  *"ec2 start-instances"*) echo "aws $*" >>"$S/aws.calls"; echo start >>"$S/events"; echo pending >"$S/box.state"; echo pending ;;
  *"ec2 wait instance-running"*) echo "aws $*" >>"$S/aws.calls"; echo wait-running >>"$S/events"; echo running >"$S/box.state" ;;
  *"ec2 wait instance-stopped"*) echo "aws $*" >>"$S/aws.calls"; echo wait-stopped >>"$S/events"; [ ! -e "$S/never-stops" ] || exit 255 ;;
  *"describe-stacks --stack-name credo-network"*) exec "${NT_BASE:?}/aws" "$@" ;;
  *"cloudformation describe-stacks"*) "${NT_BASE:?}/aws" "$@" | jq -c '.Stacks[0].Outputs += (if env.FAKE_NIGHT then [{OutputKey: "NightStop", OutputValue: env.FAKE_NIGHT}] else [] end)' ;;
  *) exec "${NT_BASE:?}/aws" "$@" ;;
esac
STANDIN
cat >"$NT/bin/ssh" <<'STANDIN'
#!/bin/bash
S=${FAKE_STATE:?}
case "$*" in
  *"sudo bash -s -- "*)
    echo "$*" >>"$S/holdings.calls"
    cat >/dev/null
    cat "$S/holdings.out" 2>/dev/null || echo none
    exit "$(cat "$S/holdings.rc" 2>/dev/null || echo 0)" ;;
  *"sudo bash -s")
    echo "$*" >>"$S/ssh.calls"
    cksum >"$S/proof.stdin"
    cat "$S/proof.out"
    if grep -q '^night-stop: proved: ' "$S/proof.out"; then echo stopped >"$S/box.state"; echo poweroff >>"$S/events"; fi
    exit "$(cat "$S/proof.rc")" ;;
  *"curl -fsS -m 5 http://"*"/health"*)
    echo "$*" >>"$S/ssh.calls"
    n=$(($(cat "$S/health.n" 2>/dev/null || echo 0) + 1))
    echo "$n" >"$S/health.n"
    [ "$n" -gt "${FAKE_HEALTH_FAILS:-0}" ] || exit 7
    exec "${NT_BASE:?}/ssh" "$@" ;;
  *) exec "${NT_BASE:?}/ssh" "$@" ;;
esac
STANDIN
chmod +x "$NT/bin/aws" "$NT/bin/ssh"
night_run() { # <state of the box> <script args...>: night.sh whole, the stand-in box in that state
  printf '%s\n' "$1" >"$S/box.state"
  shift
  NT_BASE=$E2E/fakebin PATH="$NT/bin:$PATH" NIGHT_PAUSE=0 NIGHT_TRIES=5 e2e_run night.sh "$@"
}
night_lines() { grep -c -- "$1" "$OPS_LOG_DIR"/*.log || true; }
night_calls() { grep -c -- "$1" "$S/aws.calls" 2>/dev/null || true; }

# A real environment's box (any name not in INVENTED_ENVS: production) is stopped only while its records hold no company, none being
# deleted and no waiting sign-up; the records are read on the box (lib.sh's store_holdings), and a read that fails counts as holding.
for held in 'holds: a company' 'holds: a waiting sign-up' 'holds: a company, a waiting sign-up'; do
  e2e_fresh night-other
  printf 'night-stop: proved: the copy holds the last write of 2026-12-04T10:00:00.123Z\n' >"$S/proof.out"
  echo 0 >"$S/proof.rc"
  printf '%s\n' "$held" >"$S/holdings.out"
  night_run running crest stop
  check "7: stop on a real environment whose box '$held' is refused red, the box still running, no proof sent, no wait for stopped" "1 1 gone 0 running" \
    "$RC $(night_lines "^RED  box home was not stopped: its records hold ${held#holds: }, and a box with a company's records is never put to sleep") $(file_state "$S/proof.stdin") $(night_calls 'wait instance-stopped') $(cat "$S/box.state")"
done
e2e_fresh night-other-unread
printf 'night-stop: proved: the copy holds the last write of 2026-12-04T10:00:00.123Z\n' >"$S/proof.out"
echo 0 >"$S/proof.rc"
echo 1 >"$S/holdings.rc"
night_run running crest stop
check "  a read of the records that fails counts as holding: red, nothing sent, the box running" "1 1 gone running" \
  "$RC $(night_lines '^RED  box home was not stopped: its records could not be read') $(file_state "$S/proof.stdin") $(cat "$S/box.state")"
e2e_fresh night-other-empty
printf 'night-stop: proved: the copy holds the last write of 2026-12-04T10:00:00.123Z\n' >"$S/proof.out"
echo 0 >"$S/proof.rc"
printf 'none\n' >"$S/holdings.out"
night_run running crest stop
check "  a real environment whose records hold nothing is stopped as ridge is: proved, read stopped, green, and the alarm's one message said" "0 1 1 1 1" \
  "$RC $(night_lines "^ok   box home's records hold no company and no waiting sign-up") $(night_lines '^ok   box home: proved') $(night_lines '^== green') $(night_lines "^the stack's box alarm reads a stopped box as down")"
check "  the records were read with the port and the box's address as arguments, never a key" "1 0" \
  "$(grep -c 'sudo bash -s -- ' "$S/holdings.calls") $(grep -c "$FAKE_SKEY" "$S/holdings.calls" || true)"
e2e_fresh night-other-start
FAKE_RUNNING=$e2e_sha night_run stopped crest start
check "  start on a real environment is done as on ridge, and reads no records" "0 1 gone" \
  "$RC $(night_calls 'start-instances') $(file_state "$S/holdings.calls")"
e2e_fresh night-usage
rc=0
(cd "$E2E/repo" && bash ops/night.sh ridge sleep) >/dev/null 2>&1 || rc=$?
check "  a word other than stop or start is a usage error, exit 2, before any aws call" "2 gone" "$rc $(file_state "$S/aws.calls")"

e2e_fresh night-stop
printf 'night-stop: proved: the copy holds the last write of 2026-12-04T10:00:00.123Z\n' >"$S/proof.out"
echo 0 >"$S/proof.rc"
night_run running ridge stop
check "8: stop on a running box sends the box's script over the tunnel, waits for the box to read stopped, ends green with the proof's line" "0 1 1 1 1" \
  "$RC $(night_lines "^ok   box home: proved: the copy holds the last write of 2026-12-04T10:00:00.123Z") $(night_lines '^== green') $(night_calls 'wait instance-stopped') $(night_lines "^ok   box home's state: stopped")"
check "  the script that arrived is ops/night-stop.sh, whole" "$(cksum <"$OPS_DIR/night-stop.sh")" "$(cat "$S/proof.stdin")"
check "  ridge's records are not read, and no word of the box alarm is said (ridge holds no real data)" "gone 0" "$(file_state "$S/holdings.calls") $(night_lines "^the stack's box alarm reads a stopped box as down")"
# later 3 of the 2026-12-05 evening review: the last line says what starts the box again, read from the stack's NightStop output
check "  with the night off (no NightStop output) the last line says nothing starts the box, and gives the command" "1 0" \
  "$(night_lines '^the way back: nothing starts it (the stack.s night is off, so no schedule at 9:00): ops/night.sh ridge start') $(night_lines "the stack's schedule at 9:00 (+07), starts it")"
e2e_fresh night-stop-on
printf 'night-stop: proved: the copy holds the last write of 2026-12-04T10:00:00.123Z\n' >"$S/proof.out"
echo 0 >"$S/proof.rc"
FAKE_NIGHT=on night_run running ridge stop
check "  with the night on the last line names the stack's 9:00 schedule, as before, and not the off line" "0 1 0" \
  "$RC $(night_lines "^the way back: ops/night.sh ridge start, or the stack's schedule at 9:00 (+07), starts it") $(night_lines '^the way back: nothing starts it')"
e2e_fresh night-stop-off
printf 'night-stop: proved: the copy holds the last write of 2026-12-04T10:00:00.123Z\n' >"$S/proof.out"
echo 0 >"$S/proof.rc"
FAKE_NIGHT=off night_run running ridge stop
check "  with NightStop read as off the last line says nothing starts the box" "0 1 0" \
  "$RC $(night_lines '^the way back: nothing starts it') $(night_lines "the stack's schedule at 9:00 (+07), starts it")"
check "  the proof ran before the power-off, and the wait for stopped came after it" "poweroff wait-stopped" "$(grep -E '^(poweroff|wait-stopped)$' "$S/events" | tr '\n' ' ' | sed 's/ $//')"
# a box that dropped the connection at its power-off answers 255: the proof's own line is what counts
e2e_fresh night-stop-dropped
printf 'night-stop: proved: the copy holds the last write of 2026-12-04T10:00:00.123Z\n' >"$S/proof.out"
echo 255 >"$S/proof.rc"
night_run running ridge stop
check "  a connection dropped by the power-off (ssh exit 255) after the proof's line is still green" "0 1" "$RC $(night_lines '^== green')"

e2e_fresh night-refused
printf 'night-stop: refused: the newest copy (2026-12-04T09:59:00+00:00) is older than the last write (2026-12-04T10:00:00.123Z)\n' >"$S/proof.out"
echo 1 >"$S/proof.rc"
night_run running ridge stop
check "9: stop ends red and the box running when the proof refuses: the refusal said, no wait for stopped, state unchanged" "1 1 1 0 running" \
  "$RC $(night_lines '^RED  box home did not stop, and is still running: night-stop: refused: the newest copy') $(night_lines '^== red') $(night_calls 'wait instance-stopped') $(cat "$S/box.state")"
e2e_fresh night-silent
: >"$S/proof.out"
echo 1 >"$S/proof.rc"
night_run running ridge stop
check "  a box that says nothing is not read as proved: red, exit 1" "1 1" "$RC $(night_lines '^RED  box home did not stop')"
e2e_fresh night-stop-stopped
: >"$S/proof.out"
echo 0 >"$S/proof.rc"
night_run stopped ridge stop
check "  stop on a box already stopped sends nothing and ends green" "0 gone" "$RC $(file_state "$S/proof.stdin")"

e2e_fresh night-start-running
night_run running ridge start
check "10: start on a running box makes no start call, no wait, and ends green" "0 0 0 1" \
  "$RC $(night_calls 'start-instances') $(night_calls 'wait instance-running') $(night_lines '^ok   box home is running: no start call made')"
e2e_fresh night-start-stopped
export FAKE_RUNNING=$e2e_sha FAKE_HEALTH_FAILS=2
night_run stopped ridge start
check "11: start on a stopped box starts it, waits for it to run, and waits for /health before green" "0 1 1 3 1" \
  "$RC $(night_calls 'start-instances') $(night_calls 'wait instance-running') $(cat "$S/health.n") $(night_lines '^ok   box home started; c-storage answers')"
check "  the start came before the wait, and green after the third /health" "start wait-running" "$(grep -E '^(start|wait-running)$' "$S/events" | tr '\n' ' ' | sed 's/ $//')"
e2e_fresh night-start-sick
export FAKE_HEALTH_FAILS=99
night_run stopped ridge start
check "  a box that runs and never answers /health ends red, naming it" "1 1" "$RC $(night_lines '^error: box home is running, c-storage did not answer /health in time')"
unset FAKE_RUNNING FAKE_HEALTH_FAILS

# Each environment's Region (ENV_REGIONS): a script run on a listed environment calls aws in its Region, whatever the shell holds.
region_calls() { sort -u "$S/regions" 2>/dev/null | tr '\n' ' ' | sed 's/ $//'; }
e2e_fresh night-region-prod
night_run running production start
check "production's run calls aws in ap-southeast-1 alone" "0 ap-southeast-1" "$RC $(region_calls)"
e2e_fresh night-region-prod-set
CREDO_REGION=ap-southeast-1 night_run running production start
check "  and with the shell naming that same Region, the same" "0 ap-southeast-1" "$RC $(region_calls)"
e2e_fresh night-region-prod-wrong
CREDO_REGION=ap-southeast-5 night_run running production start
check "  a CREDO_REGION that differs is refused before any aws call, naming both" "1 1 gone" \
  "$RC $(night_lines '^error: CREDO_REGION is ap-southeast-5, and production lives in ap-southeast-1') $(file_state "$S/regions")"
e2e_fresh night-region-ridge
night_run running ridge start
check "ridge's run calls aws in ap-southeast-5 alone, as before" "0 ap-southeast-5" "$RC $(region_calls)"
e2e_fresh night-region-ridge-wrong
CREDO_REGION=ap-southeast-1 night_run running ridge start
check "  and a CREDO_REGION that differs is refused for ridge too" "1 1 gone" \
  "$RC $(night_lines '^error: CREDO_REGION is ap-southeast-1, and ridge lives in ap-southeast-5') $(file_state "$S/regions")"
e2e_fresh night-region-unlisted
night_run running crest start
check "a name not listed takes ridge's Region by default, as today" "0 ap-southeast-5" "$RC $(region_calls)"
e2e_fresh night-region-unlisted-set
CREDO_REGION=ap-southeast-1 night_run running crest start
check "  and the shell's CREDO_REGION when it names one (the network stack's way)" "0 ap-southeast-1" "$RC $(region_calls)"

echo "== ops/operator.sh (the operator's join link is shown on the terminal and in no log)"
# A pseudo-terminal where the machine can open one (GitHub's runner can); where it cannot, fd 3 is a
# plain file and the script is told so for this test (OPS_TEST_NO_TTY).
if python3 -I -c 'import pty; pty.openpty()' >/dev/null 2>&1; then have_pty=1; else have_pty=0; echo "note: no pseudo-terminal here; operator.sh is run with OPS_TEST_NO_TTY=1"; fi
pty_run() { # <script> <args...>: under a pseudo-terminal, its transcript in the run's out file
  if [ "$have_pty" = 0 ]; then
    OPS_TEST_NO_TTY=1 e2e_run "$@"
    return 0
  fi
  (cd "$E2E/repo" && exec python3 -I -c 'import os,pty,sys; import signal; signal.alarm(int(os.environ["FAKE_LIFE"])); os.setsid(); sys.exit(pty.spawn(sys.argv[1:]) >> 8)' bash "ops/$1" "${@:2}") >"$S/out" 2>&1 </dev/null &
  LPID=$!; live "$LPID" g
  e2e_reap 60
}
e2e_fresh operator
GITHUB_ACTIONS='' e2e_run app.sh ridge
check "the BFF's service exists on the box, for the operator to be written with it" 0 "$RC"
export OPS_LOG_DIR=$E2E/logs-operator-pty
pty_run operator.sh ridge
link=$(sed -n 's/^.*the operator is operator, join link \(http[^ ]*\).*$/\1/p' "$S/out" | tr -d '\r' | head -n 1)
token=${link##*#}
check "the operator is made, and its join link, at the app's address, shown on the terminal once" "0 ${#token} $FAKE_APP/operator/join 1" \
  "$RC 43 ${link%%#*} $(grep -c "join link $link" "$S/out" || true)"
check "  the log holds the operator made and neither the link nor its token" "1 0 0" \
  "$(grep -c '^operator operator made' "$OPS_LOG_DIR"/*.log || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cF -e "$link" || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cF -e "$token" || true)"
check "  and the log's search for it ran" 1 "$(grep -c '^ok   no key in this log' "$OPS_LOG_DIR"/*.log || true)"
export OPS_LOG_DIR=$E2E/logs-operator-pty2
pty_run operator.sh ridge
check "a second run refuses to make it over, and shows no link" "1 0" \
  "$RC $(grep -c 'join link' "$S/out" || true)"
export OPS_LOG_DIR=$E2E/logs-operator-pty3
pty_run operator.sh ridge --replace
link2=$(sed -n 's/^.*the operator is operator, new-passkey link \(http[^ ]*\).*$/\1/p' "$S/out" | tr -d '\r' | head -n 1)
check "--replace gives a new-passkey link, and a different one" "0 yes" "$RC $([ -n "$link2" ] && [ "$link2" != "$link" ] && echo yes || echo no)"
export OPS_LOG_DIR=$E2E/logs-operator-pipe
e2e_run operator.sh ridge
check "without a terminal it refuses, and writes no operator" "1 1 0" \
  "$RC $(grep -c 'needs a terminal to show the link on' "$OPS_LOG_DIR"/*.log || true) $(grep -c 'join link' "$S/out" || true)"
rc=0
out=$(GITHUB_ACTIONS=true bash "$E2E/repo/ops/operator.sh" ridge 2>&1) || rc=$?
check "in GitHub's job it refuses before anything else" "1 1" "$rc $(grep -c "never in a job's log" <<<"$out" || true)"

echo "== ops/plain-key.sh (the plain key is shown on the terminal once and is in no log)"
e2e_fresh plainkey
export OPS_LOG_DIR=$E2E/logs-plainkey-pty
pty_run plain-key.sh ridge
shown_key=$(tr -d '\r' <"$S/out" | grep -E '^[0-9a-f]{64}$' | head -n 1 || true)
# the key as the back end works it out from the box's internal key: worked out here, never typed
want_key=$(INTERNAL=$FAKE_IKEY "$REAL_NODE" -e 'process.stdout.write(Buffer.from(require("node:crypto").hkdfSync("sha256", process.env.INTERNAL, "", "credo plain key", 32)).toString("hex"))')
check "the plain key is shown on the terminal once, and is the one the back end works out" "0 yes 1" \
  "$RC $([ -n "$shown_key" ] && [ "$shown_key" = "$want_key" ] && echo yes || echo no) $(grep -c "^$shown_key" "$S/out" || true)"
check "  the log holds neither it nor the box's internal key, and its search for keys ran" "0 0 1" \
  "$(cat "$OPS_LOG_DIR"/*.log | grep -cF -e "$shown_key" || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cF -e "$FAKE_IKEY" || true) $(grep -c '^ok   no key in this log' "$OPS_LOG_DIR"/*.log || true)"
export OPS_LOG_DIR=$E2E/logs-plainkey-pipe
e2e_run plain-key.sh ridge
check "without a terminal it refuses, and shows no key" "1 1 0" \
  "$RC $(grep -c 'needs a terminal to show the key on' "$OPS_LOG_DIR"/*.log || true) $(grep -cE '^[0-9a-f]{64}' "$S/out" || true)"
rc=0
out=$(GITHUB_ACTIONS=true bash "$E2E/repo/ops/plain-key.sh" ridge 2>&1) || rc=$?
check "in GitHub's job it refuses before anything else" "1 1" "$rc $(grep -c "never in a job's log" <<<"$out" || true)"
rc=0
out=$(bash "$E2E/repo/ops/plain-key.sh" 2>&1) || rc=$?
check "with no environment it prints its usage and exits 2" "2 usage: ops/plain-key.sh <env>" "$rc $out"

echo "== ops/root-password.sh run whole (rows 1, 2, 3, 6, 8, 15, 16, 17: ridge's demo copies alone; the password typed twice and in no log, call or screen; every refusal before a write)"
# The password is typed at a terminal: a pseudo-terminal where the machine can open one (GitHub's runner
# can), the typing sent once each prompt shows, so nothing is echoed; elsewhere the typing is a file on
# the script's input and the script is told so for this test (OPS_TEST_NO_TTY).
cat >"$WORK/rp-driver.py" <<'DRIVER'
import os, pty, select, signal, sys, termios, time
limit = float(os.environ.get("RP_ECHO_WAIT", "50"))
answers = open(sys.argv[1]).read().split("\n")
if answers and answers[-1] == "":
    answers.pop()
prompts = [b"(not shown): ", b"Again: "]
pid, fd = pty.fork()
if pid == 0:
    os.execvp(sys.argv[2], sys.argv[2:])
seen, consumed, said = b"", 0, 0
while True:
    ready, _, _ = select.select([fd], [], [], 0.2)
    if ready:
        try:
            data = os.read(fd, 4096)
        except OSError:
            break
        if not data:
            break
        sys.stdout.buffer.write(data)
        sys.stdout.buffer.flush()
        seen += data
    if said < len(prompts) and said < len(answers):
        at = seen.find(prompts[said], consumed)
        if at >= 0:
            consumed = at + len(prompts[said])
            # Typed only once the script has switched echo off (its read -s follows the prompt): a typing sent
            # in the gap would be echoed into the transcript. Bounded at 50 s, under the reap's 60 s; then it
            # types nothing, says so on a line of its own (the prompt has no newline after it) and ends the
            # script: a typing never goes in with echo on, however loaded the Mac is.
            # The wait keeps reading the terminal and forwarding it: the script's own lines reach it through a pipe
            # and a tee, so one can land after its prompt, and the script's switch of echo (a drain of the
            # terminal's output) waits for this side to read it. A wait that read nothing could never see echo go off.
            t0 = time.monotonic()
            gone = False
            while termios.tcgetattr(fd)[3] & termios.ECHO and time.monotonic() - t0 < limit:
                ready, _, _ = select.select([fd], [], [], 0.02)
                if ready:
                    try:
                        data = os.read(fd, 4096)
                    except OSError:
                        data = b""
                    if not data:
                        gone = True
                        break
                    sys.stdout.buffer.write(data)
                    sys.stdout.buffer.flush()
                    seen += data
            if gone:
                break
            if termios.tcgetattr(fd)[3] & termios.ECHO:
                sys.stdout.flush()
                sys.stderr.write("\nrp-driver: echo still on after %g s at prompt %d; nothing typed\n" % (limit, said + 1))
                sys.stderr.flush()
                os.kill(pid, signal.SIGKILL)
                os.waitpid(pid, 0)
                sys.exit(3)
            time.sleep(0.05)
            os.write(fd, b"\x04" if answers[said] == "^D" else answers[said].encode() + b"\n")
            said += 1
_, status = os.waitpid(pid, 0)
sys.exit(os.waitstatus_to_exitcode(status))
DRIVER
rp_run() { # <the typing, one line a prompt (^D for none)> <args...>: root-password.sh whole, typed to; its transcript in the run's out file
  local typed=$1
  shift
  printf '%s\n' "$typed" >"$S/typed"
  if [ "$have_pty" = 1 ]; then
    (cd "$E2E/repo" && exec python3 -I -c "$BOUNDED_PY" "$LIFE_CASE" python3 -I "$WORK/rp-driver.py" "$S/typed" bash ops/root-password.sh "$@") >"$S/out" 2>&1 </dev/null &
  else
    grep -vx -e '\^D' "$S/typed" >"$S/typed.file" || true
    (cd "$E2E/repo" && OPS_TEST_NO_TTY=1 exec bash ops/root-password.sh "$@") >"$S/out" 2>&1 <"$S/typed.file" &
  fi
  LPID=$!; live "$LPID"
  e2e_reap 60
}
rp_status() { # <code> <password> → the status of that root's sign-in through the product's own routes, on this state's database
  local port pid result
  port=$(free_port)
  env -i PATH="$PATH" PORT="$port" DB_PATH="$S/db/c-storage.db" INTERNAL_ACCESS_KEY="$FAKE_IKEY" X_SUPER_ADMIN_KEY="$FAKE_AKEY" \
    python3 -I -c "$BOUNDED_PY" "$LIFE_CASE" "$FAKE_CS" >>"$S/server.log" 2>&1 &
  pid=$!; live "$pid"
  for _ in $(seq 1 50); do curl -fsS -m 1 "http://127.0.0.1:$port/health" >/dev/null 2>&1 && break; sleep 0.1; done
  result=$(cd "$REPO_DIR/scripts" && RP_CODE=$1 RP_PASSWORD=$2 C_STORAGE_URL=http://127.0.0.1:$port INTERNAL_ACCESS_KEY=$FAKE_IKEY SERVICE_CODE=bff SERVICE_ACCESS_KEY=$FAKE_SKEY \
    node --import tsx -e "
Promise.all([import('@credo/bff'), import('@credo/shared')]).then(async ([bff, shared]) => {
  const e = process.env;
  const storage = shared.createCStorageClient({ baseUrl: e.C_STORAGE_URL, internalAccessKey: e.INTERNAL_ACCESS_KEY, serviceCode: e.SERVICE_CODE, accessKey: e.SERVICE_ACCESS_KEY });
  const app = bff.buildApp({ storage, now: Date.now, origin: 'http://localhost', serviceKey: 'the test', logger: false });
  const reply = await app.inject({ method: 'POST', url: shared.ROUTES.signIn, headers: { [shared.CLIENT_HEADER]: e.RP_CODE, [shared.DEVICE_HEADER]: 'device-test-0001' }, payload: { name: 'root', password: e.RP_PASSWORD } });
  console.log(reply.statusCode);
});")
  kill "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
  echo "$result"
}
rp_make_copy() { # <code>: the operator's own create on this state's database; prints the root's first password
  local port pid
  port=$(free_port)
  env -i PATH="$PATH" PORT="$port" DB_PATH="$S/db/c-storage.db" INTERNAL_ACCESS_KEY="$FAKE_IKEY" X_SUPER_ADMIN_KEY="$FAKE_AKEY" \
    python3 -I -c "$BOUNDED_PY" "$LIFE_CASE" "$FAKE_CS" >>"$S/server.log" 2>&1 &
  pid=$!; live "$pid"
  for _ in $(seq 1 50); do curl -fsS -m 1 "http://127.0.0.1:$port/health" >/dev/null 2>&1 && break; sleep 0.1; done
  INTERNAL_ACCESS_KEY=$FAKE_IKEY SERVICE_CODE=bff SERVICE_ACCESS_KEY=$FAKE_SKEY C_STORAGE_URL=http://127.0.0.1:$port ridge_cli tenant "$1" "A demo copy"
  kill "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
}
# The length of a first password the app makes (madePassword: a capital, nine small letters, ! and four digits): bff/src/calling/password.ts
RP_PW_LEN=15
rp_lines() { grep -c -- "$1" "$OPS_LOG_DIR"/*.log || true; }
rp_calls() { cat "$S/aws.calls" "$S/ssh.calls" 2>/dev/null | wc -l | tr -d ' '; }
rp_exits() { grep -c -e '-O exit' "$S/ssh.calls" || true; }
rp_seen() { # <text>: how many times the text is in this run's log, terminal and the stand-ins' calls
  cat "$OPS_LOG_DIR"/*.log "$S/out" "$S/aws.calls" "$S/ssh.calls" | grep -cF -e "$1" || true
}
rp_show_transcript() { # <the sample password>: a failed case's terminal transcript, 60 lines at most, the password replaced (in the shell, never on a command line)
  local pw=$1 line n=0
  echo "  -- the transcript of the failed case:"
  while IFS= read -r line || [ -n "$line" ]; do
    n=$((n + 1))
    if [ "$n" -gt 60 ]; then echo "     ... (cut at 60 lines)"; break; fi
    printf '     | %s\n' "${line//"$pw"/<the sample password>}"
  done <"$S/out"
}
rport_default=$(free_port)
export ROOT_PASSWORD_LOCAL_PORT=$rport_default
NEWPW='Invented-New1!'
DIFFPW='Invented-Other2@'
# shellcheck disable=SC2207 # the six codes have no space
rp_codes=($(cd "$REPO_DIR/scripts" && node --import tsx -e "import('./src/demo/mapping.ts').then((m) => console.log(m.allCopies().map((c) => c.code).join(' ')))"))
c1=${rp_codes[0]} c2=${rp_codes[1]} c3=${rp_codes[2]} c6=${rp_codes[5]}

e2e_fresh rootpw
export OPS_LOG_DIR=$E2E/logs-rp-app
GITHUB_ACTIONS='' e2e_run app.sh ridge
check "the BFF's service exists on the box, for the copies to be made with it" 0 "$RC"
old1=$(rp_make_copy "$c1")
old2=$(rp_make_copy "$c2")
old3=$(rp_make_copy "$c3")
check "three demo copies exist, each with its first root password" "$RP_PW_LEN $RP_PW_LEN $RP_PW_LEN" "${#old1} ${#old2} ${#old3}"
check "  and each root signs in with it" "200 200 200" "$(rp_status "$c1" "$old1") $(rp_status "$c2" "$old2") $(rp_status "$c3" "$old3")"

# refused before the box is opened: no aws call, no ssh, and no root changed
refused_untouched() { # <name> <text the refusal names> <command run already>: RC 2, the line, no call made since <calls before>, the roots as they were
  check "$1" "2 1 0 1" \
    "$RC $(rp_lines "^== refused: .*$2") $(($(rp_calls) - calls_before)) $(rp_lines '^== exit 2$')"
}
calls_before=$(rp_calls)
export OPS_LOG_DIR=$E2E/logs-rp-other-env
rp_run "$NEWPW"$'\n'"$NEWPW" other "$c1"
refused_untouched "another environment than ridge is refused before any aws call, naming why" "root-password.sh holds ridge's demo copies alone"
export OPS_LOG_DIR=$E2E/logs-rp-job
GITHUB_ACTIONS=true rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1"
refused_untouched "in GitHub's job it refuses before anything else" "typed on a terminal, never in a job"
export OPS_LOG_DIR=$E2E/logs-rp-pipe
e2e_run root-password.sh ridge "$c1"
refused_untouched "without a terminal it refuses, before anything is asked or written" "needs a terminal to type the password on"
export OPS_LOG_DIR=$E2E/logs-rp-nocode
rp_run "$NEWPW"$'\n'"$NEWPW" ridge
refused_untouched "no code named is refused" "name at least one demo copy's code"
rc=0
out=$(bash "$E2E/repo/ops/root-password.sh" 2>&1) || rc=$?
check "no environment at all prints the usage and exits 2" "2 usage: ops/root-password.sh ridge <code>…" "$rc $out"
export OPS_LOG_DIR=$E2E/logs-rp-ops
printf '# touched\n' >>"$E2E/repo/ops/README.md"
rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1"
git -C "$E2E/repo" checkout -q -- ops/README.md
refused_untouched "an ops/ that is not origin/main's is refused" "the code here (tracked and unignored files under every path ci.yml checks, and .gitignore) differs from origin/main's"
export OPS_LOG_DIR=$E2E/logs-rp-head
printf 'a note\n' >"$E2E/repo/NOTES-ROOT-PASSWORD.md"
git -C "$E2E/repo" add NOTES-ROOT-PASSWORD.md
git -C "$E2E/repo" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m 'docs: not pushed'
rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1"
git -C "$E2E/repo" reset -q --hard "$e2e_sha"
refused_untouched "a HEAD that is no commit of main is refused" "is not a commit of main"
export OPS_LOG_DIR=$E2E/logs-rp-dirty
printf '# touched\n' >>"$E2E/repo/docs/note.md"
rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1"
git -C "$E2E/repo" checkout -q -- docs/note.md
refused_untouched "a tree that differs from its commit is refused" "this tree differs from"
export OPS_LOG_DIR=$E2E/logs-rp-modules
RIDGE_SCRIPTS_DIR='' rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1"
refused_untouched "a checkout with no pnpm install is refused" "needs pnpm install done"
export OPS_LOG_DIR=$E2E/logs-rp-differ
rp_run "$NEWPW"$'\n'"$DIFFPW" ridge "$c1"
refused_untouched "two typings that differ are refused, before the box is opened" "the two typings differ"
check "  the log holds neither typing" "0 0" "$(rp_seen "$NEWPW") $(rp_seen "$DIFFPW")"
export OPS_LOG_DIR=$E2E/logs-rp-none
rp_run '^D' ridge "$c1"
refused_untouched "no typing at all is refused" "no password was typed"
for weak in 'weak' 'ALLUPPERCASE1!' 'NoDigits!!' 'NoSymbol123a' 'Short1!'; do
  export OPS_LOG_DIR=$E2E/logs-rp-weak
  rm -rf "${OPS_LOG_DIR:?}"
  rp_run "$weak"$'\n'"$weak" ridge "$c1"
  refused_untouched "a password that breaks piece 2's rule ($weak) is refused before the box is opened" "the password or a code is refused"
  seen_weak=$(rp_seen "$weak")
  echo_on=$(grep -c '^rp-driver: echo still on' "$S/out" || true)
  check "  the log names the rule and not the password" "1 0" "$(rp_lines 'the password breaks the rule') $seen_weak"
  check "  and the driver never typed before echo was off" 0 "$echo_on"
  if [ "$seen_weak" != 0 ] || [ "$echo_on" != 0 ]; then rp_show_transcript "$weak"; fi
done
if [ "$have_pty" = 1 ]; then
  # The driver's own bound, proved: a script that keeps echo on past the bound gets no typing at all (before this,
  # the driver typed anyway after the bound and the password was echoed into the transcript).
  cat >"$WORK/rp-slow.sh" <<'SLOW'
printf 'New password (not shown): '
sleep 4
IFS= read -rs pw
printf '\nAgain: '
IFS= read -rs again
printf '\n'
SLOW
  printf '%s\n%s\n' "$NEWPW" "$NEWPW" >"$S/typed"
  (cd "$E2E/repo" && RP_ECHO_WAIT=1 exec python3 -I -c "$BOUNDED_PY" "$LIFE_CASE" python3 -I "$WORK/rp-driver.py" "$S/typed" bash "$WORK/rp-slow.sh") >"$S/out" 2>&1 </dev/null &
  LPID=$!; live "$LPID"
  e2e_reap 30
  check "a driver that finds echo still on past its bound types nothing and says so" "3 1 0" \
    "$RC $(grep -c '^rp-driver: echo still on after 1 s at prompt 1; nothing typed' "$S/out" || true) $(grep -cF -e "$NEWPW" "$S/out" || true)"
  # A line that lands after the prompt, while the driver waits for echo to go off: the driver keeps reading, so the
  # script's switch of echo is not held up by output nobody reads (the 12-01 and 12-04 reds, a missing "[2/5]" line).
  cat >"$WORK/rp-late.sh" <<'LATE'
printf 'New password (not shown): '
(sleep 0.3; echo "a late line") &
sleep 0.8
IFS= read -rs pw
printf '\nAgain: '
IFS= read -rs again
printf '\n'
wait
LATE
  printf '%s\n%s\n' "$NEWPW" "$NEWPW" >"$S/typed"
  (cd "$E2E/repo" && exec python3 -I -c "$BOUNDED_PY" "$LIFE_CASE" python3 -I "$WORK/rp-driver.py" "$S/typed" bash "$WORK/rp-late.sh") >"$S/out" 2>&1 </dev/null &
  LPID=$!; live "$LPID"
  e2e_reap 30
  check "a line that lands after the prompt does not hold the driver: typed once echo is off, exit 0" "0 1 0 0" \
    "$RC $(grep -c 'a late line' "$S/out" || true) $(grep -c '^rp-driver: echo still on' "$S/out" || true) $(grep -cF -e "$NEWPW" "$S/out" || true)"
fi
export OPS_LOG_DIR=$E2E/logs-rp-foreign
rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1" some-real-client
refused_untouched "a code outside the six demo copies is refused before the box is opened, nothing changed" "the password or a code is refused"
check "  and the log names it" 1 "$(rp_lines 'some-real-client is not one of the demo copies')"
check "no root was changed by any refusal above" "200 200 200" "$(rp_status "$c1" "$old1") $(rp_status "$c2" "$old2") $(rp_status "$c3" "$old3")"

# refused after the box is opened, still before any write
calls_before=$(rp_calls)
sends_before=$(grep -c 'send-ssh-public-key' "$S/aws.calls" || true)
export OPS_LOG_DIR=$E2E/logs-rp-port
rport=$(free_port)
hold_port "$rport"
ROOT_PASSWORD_LOCAL_PORT=$rport rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1"
stop_server
check "a taken port is refused before the box is opened, naming it" "2 1 $sends_before" \
  "$RC $(rp_lines "^== refused: something already answers on 127.0.0.1:$rport") $(grep -c 'send-ssh-public-key' "$S/aws.calls" || true)"
export OPS_LOG_DIR=$E2E/logs-rp-disk
exits_before=$(rp_exits)
FAKE_BOX='2048 2048 100' rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1"
check "a box below the disk floor stops the run before /health is read, nothing written, the tunnel closed" "2 1 0 0 1" \
  "$RC $(rp_lines "^== refused: disk: 100 MiB free, below the floor of $FLOOR_DISK_MB") $(rp_lines '^ok   /health names') $(rp_lines ': set$') $(($(rp_exits) - exits_before))"
export OPS_LOG_DIR=$E2E/logs-rp-dev
FAKE_CS=$WORK/server-dev rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1"
check "an unstamped ridge (dev) stops the run, naming why, nothing written" "2 1 0" \
  "$RC $(rp_lines '^== refused: /health names no commit') $(rp_lines ': set$')"
export OPS_LOG_DIR=$E2E/logs-rp-unknown
rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1" "$c6"
check "a demo copy nobody made is refused after the box is opened and before any write, the one beside it unchanged" "2 1 0 200" \
  "$RC $(rp_lines "^error: $c6 is not on this service") $(rp_lines ': set$') $(rp_status "$c1" "$old1")"
export OPS_LOG_DIR=$E2E/logs-rp-key
FAKE_SKEY=00000000000000000000000000000000 rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1"
check "a run that fails (the BFF's key refused) ends red with error:, exit 1, and says nothing was set" "1 1 0 0" \
  "$RC $(rp_lines '^error: the run stopped') $(rp_lines '^== refused') $(rp_lines ': set$')"
check "  the unchanged root still has its first password" 200 "$(rp_status "$c1" "$old1")"

# the run itself: two of the three copies
export OPS_LOG_DIR=$E2E/logs-rp-run
exits_before=$(rp_exits)
# a node that keeps what it is given, its arguments and its environment, and runs the real one
mkdir -p "$E2E/argsbin"
# shellcheck disable=SC2016 # the stand-in's literal text
printf '#!/bin/sh\necho "$*" >>"%s/node.calls"\nenv >>"%s/node.env"\nexec "%s" "$@"\n' "$S" "$S" "$(command -v node)" >"$E2E/argsbin/node"
chmod +x "$E2E/argsbin/node"
# ...and a grep that keeps its arguments: the end-of-run search must not put the password on grep's argv
# shellcheck disable=SC2016 # the stand-in's literal text
printf '#!/bin/sh\necho "$*" >>"%s/grep.calls"\nexec "%s" "$@"\n' "$S" "$(command -v grep)" >"$E2E/argsbin/grep"
chmod +x "$E2E/argsbin/grep"
PATH="$E2E/argsbin:$PATH" rp_run "$NEWPW"$'\n'"$NEWPW" ridge "$c1" "$c2"
check "the run ends 0 and the log ends on its exit" "0 == exit 0" "$RC $(tail -n 1 "$OPS_LOG_DIR"/*.log)"
check "  five steps with the time" 5 "$(grep -cE '^\[[1-5]/5\] .* \([0-9]+m[0-9]{2}s\)$' "$OPS_LOG_DIR"/*.log || true)"
check "  each code's company named, before the first write" "yes" \
  "$(awk -v a="$c1: A demo copy" -v b="$c2: A demo copy" -v s="$c1: set" '$0 == a {x = NR} $0 == b {y = NR} $0 == s {z = NR} END {print (x && y && z && x < z && y < z) ? "yes" : "no"}' "$OPS_LOG_DIR"/*.log)"
check "  each root set, then signs in" "1 1 1 1" "$(rp_lines "^$c1: set$") $(rp_lines "^$c1: signs in$") $(rp_lines "^$c2: set$") $(rp_lines "^$c2: signs in$")"
check "  the log's search ran, and the tunnel was closed once" "1 1" "$(rp_lines '^ok   no key in this log') $(($(rp_exits) - exits_before))"
check "the named roots take the new password, and refuse their old one" "200 200 401 401" \
  "$(rp_status "$c1" "$NEWPW") $(rp_status "$c2" "$NEWPW") $(rp_status "$c1" "$old1") $(rp_status "$c2" "$old2")"
check "  the copy not named keeps its password" "200 401" "$(rp_status "$c3" "$old3") $(rp_status "$c3" "$NEWPW")"
check "the password is in no log, on no screen and in no call of aws or ssh" 0 "$(rp_seen "$NEWPW")"
check "  nor is a key, or the box's address, in the log" "0 0" \
  "$(cat "$OPS_LOG_DIR"/*.log | grep -cE "$FAKE_IKEY|$FAKE_AKEY|$FAKE_SKEY" || true) $(cat "$OPS_LOG_DIR"/*.log | grep -cF 10.20.30.40 || true)"
check "  nor in node's arguments or environment, which name the command and the codes" "0 0 2" \
  "$(grep -cF -e "$NEWPW" "$S/node.calls" || true) $(grep -cF -e "$NEWPW" "$S/node.env" || true) $(grep -c -e "root-password.* $c1 $c2\$" "$S/node.calls" || true)"
check "  nor on the argument list of the grep that searches the log for it" "0 yes" \
  "$(grep -cF -e "$NEWPW" "$S/grep.calls" || true) $([ -s "$S/grep.calls" ] && echo yes || echo no)"

# the run again, with another typing: the same end state shape
export OPS_LOG_DIR=$E2E/logs-rp-again
rp_run "$DIFFPW"$'\n'"$DIFFPW" ridge "$c2"
check "a second run on one root sets it again, and only it" "0 200 401 200" \
  "$RC $(rp_status "$c2" "$DIFFPW") $(rp_status "$c2" "$NEWPW") $(rp_status "$c1" "$NEWPW")"

# the log is searched for the password: a node that echoes what it is given makes the run red
export OPS_LOG_DIR=$E2E/logs-rp-leak
mkdir -p "$E2E/leakbin"
# shellcheck disable=SC2016 # the stand-in's literal text
printf '#!/bin/sh\nif [ "${1:-}" = --import ]; then cat >"%s/leaked"; cat "%s/leaked"; exec "%s" "$@" <"%s/leaked"; fi\nexit 0\n' "$S" "$S" "$REAL_NODE" "$S" >"$E2E/leakbin/node"
chmod +x "$E2E/leakbin/node"
PATH="$E2E/leakbin:$PATH" rp_run "$DIFFPW"$'\n'"$DIFFPW" ridge "$c3"
check "a password that reached the log makes the run red, naming it, and the exit 1" "1 1" \
  "$RC $(rp_lines '^RED  the new password is in this log: redact it in this log, and run again with another password')"
unset ROOT_PASSWORD_LOCAL_PORT

echo "== ops/company-restore.sh (row 16: any company of any environment, every refusal before the box is touched; the second c-storage ends by itself and at the run's end; nothing live is written by the restore, and the proof writes nothing) (docs/plans/2026-11-11-store-pages-copy.md, real-client-ready piece 13)"
# The box's helpers and the script that calls them, read as text, as the restore's are.
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
serve_guard() { # <lib.sh> <company-restore.sh>
  local b=$WORK/serve-block.sh
  sed -n '/^box_serve_restored() {/,/^REMOTE$/p' "$1" >"$b"
  [ -s "$b" ] || die "lib.sh has no box_serve_restored"
  need "$b" 'setsid timeout "\$secs" /opt/c-storage/c-storage' "the second c-storage is not started under a timeout of its own"
  need "$b" '^case \$file in "\$mount"/restored-\*\.db\) ;; \*\) echo' "the second c-storage serves a file that is not a restored one"
  need "$b" 'DB_PATH=\$file' "the second c-storage is not pointed at the restored file"
  need "$b" 'LISTEN_ADDR=127\.0\.0\.1' "the second c-storage does not bind the loopback"
  [ "$(grep -cE 'systemctl|c-storage\.db|/var/lib/c-storage' "$b")" = 0 ] || die "the second c-storage's start touches the live c-storage or its file"
  need "$2" '^  if \[ -n "\$RESTORED_FILE" \] && ! box_stop_restored "\$RESTORED_FILE"; then$' "the run does not end the second c-storage and remove the restored file whatever its end"
  need "$2" '^cleanup_extra\(\) \{$' "the run has no cleanup at its end"
}
passes "the second c-storage starts under its own timeout, on a restored file, on the loopback, touching nothing live; the run ends it at its end (row 16)" \
  serve_guard "$OPS_DIR/lib.sh" "$OPS_DIR/company-restore.sh"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  a second c-storage without a timeout of its own is refused" "under a timeout of its own" \
  serve_guard "$(mutated lib-notimeout.sh 's#setsid timeout "$secs" /opt#setsid /opt#' "$OPS_DIR/lib.sh")" "$OPS_DIR/company-restore.sh"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  a second c-storage on a file that is not a restored one is refused" "not a restored one" \
  serve_guard "$(mutated lib-anyfile.sh 's#^case $file in "$mount"/restored-\*\.db) ;; \*) echo.*#true#' "$OPS_DIR/lib.sh")" "$OPS_DIR/company-restore.sh"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  a second c-storage on the live file is refused" "pointed at the restored file" \
  serve_guard "$(mutated lib-livedb.sh '/^box_serve_restored/,/^REMOTE$/s#DB_PATH=$file#DB_PATH=$mount/c-storage.db#' "$OPS_DIR/lib.sh")" "$OPS_DIR/company-restore.sh"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  a run that does not end the second c-storage at its end is refused" "whatever its end" \
  serve_guard "$OPS_DIR/lib.sh" "$(mutated cr-nocleanup.sh 's#! box_stop_restored "$RESTORED_FILE"#! true#' "$OPS_DIR/company-restore.sh")"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
restore_call_guard() { # <company-restore.sh>
  need "$1" '^got=\$\(box_restore "\$AT" 0 "c\$stamp"\)' "the run restores anything but the asked moment in a new file"
  first_before "$1" '^real_ok ' '^box_open ' "the box is opened before the environment says what the run does on production"
  first_before "$1" '^checked=\$\(ridge_cli copy-company --check' '^box_open ' "the box is opened before the code is checked"
  first_before "$1" '^TYPED=\$\(printf' '^got=\$\(box_restore' "the restore is made before the company's code is typed"
  first_before "$1" '^\[ "\$TYPED" = "\$CODE" \]' '^WRITTEN=1$' "a write is made before the typed code is read as the company's"
  first_before "$1" '^\[ "\$\{GITHUB_ACTIONS:-\}" != true \]' '^box_open ' "the box is opened in GitHub's job"
}
passes "the run restores to the asked moment in a new file, and refuses the job, the code and an untyped code before it opens the box or writes (row 16)" \
  restore_call_guard "$OPS_DIR/company-restore.sh"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  a run that restores onto the live file is refused" "anything but the asked moment in a new file" \
  restore_call_guard "$(mutated cr-live.sh 's#box_restore "$AT" 0 "c$stamp"#box_restore "$AT" 1 "c$stamp"#' "$OPS_DIR/company-restore.sh")"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  a run that opens the box before the environment says what it does is refused" "box is opened before the environment" \
  restore_call_guard "$(mutated cr-order.sh '/^real_ok /d' "$OPS_DIR/company-restore.sh")"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  a run that does not read the typed code as the company's before its first write is refused" "a write is made before the typed code" \
  restore_call_guard "$(mutated cr-untyped.sh '/^\[ "\$TYPED" = "\$CODE" \]/d' "$OPS_DIR/company-restore.sh")"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  a run that restores before the code is typed is refused" "restore is made before the company's code is typed" \
  restore_call_guard "$(mutated cr-early.sh '/^TYPED=\$(printf/d' "$OPS_DIR/company-restore.sh")"
# the proof writes no drill record anywhere: the script names none
check "the run writes no drill record anywhere" 0 "$(grep -c 'drill' "$OPS_DIR/company-restore.sh" || true)"

cr_calls() { { cat "$S/aws.calls" "$S/ssh.calls" 2>/dev/null || true; } | wc -l | tr -d ' '; }
cr_lines() { grep -c -- "$1" "$OPS_LOG_DIR"/*.log || true; }
crun() { # <args...>: company-restore.sh whole in the clone, its transcript in the run's out file
  e2e_run company-restore.sh "$@"
}
cr_refused() { # <name> <text the refusal names>: RC 2, the line, and no aws or ssh call made since cr_before
  check "$1" "2 1 0 1" "$RC $(cr_lines "^== refused: .*$2") $(($(cr_calls) - cr_before)) $(cr_lines '^== exit 2$')"
}
e2e_fresh crestore
cr_before=$(cr_calls)
export OPS_LOG_DIR=$E2E/logs-cr-job
GITHUB_ACTIONS=true OPS_TEST_NO_TTY=1 crun ridge "$c1"
cr_refused "GitHub's job is refused before any aws call, naming why" "GitHub's job never runs this"
export OPS_LOG_DIR=$E2E/logs-cr-notty
crun ridge "$c1"
cr_refused "a run with no terminal on the input is refused before any aws call" "no terminal on the input"
export OPS_LOG_DIR=$E2E/logs-cr-foreign
OPS_TEST_NO_TTY=1 crun ridge 'Bad Code'
cr_refused "a text that is no company code is refused before the box is opened" "Bad Code is refused"
export OPS_LOG_DIR=$E2E/logs-cr-ops
printf '# touched\n' >>"$E2E/repo/ops/README.md"
OPS_TEST_NO_TTY=1 crun ridge "$c1"
git -C "$E2E/repo" checkout -q -- ops/README.md
cr_refused "an ops/ that is not origin/main's is refused before the box is opened" "differs from origin/main's"
rc=0
out=$(bash "$E2E/repo/ops/company-restore.sh" ridge 2>&1) || rc=$?
check "a missing code prints the usage and exits 2" "2 usage: ops/company-restore.sh <env> <code> [--at <time>]" "$rc $out"
rc=0
out=$(bash "$E2E/repo/ops/company-restore.sh" ridge "$c1" --at yesterday 2>&1) || rc=$?
check "a moment that is no RFC 3339 time prints the usage and exits 2" "2 usage: ops/company-restore.sh <env> <code> [--at <time>]" "$rc $out"
check "no refusal above touched the box" 0 "$(($(cr_calls) - cr_before))"

echo "== ops/company-restore.sh run whole, on a stand-in box (row 16: the happy path offline, the company's code typed, a mistake put back, and what the cleanup says when the run is stopped)"
# The stand-in ssh runs the three scripts the run sends with `sudo bash -s -- <records folder> ...` here, on scratch
# folders for the box's paths: litestream restore is a sqlite3 backup of the live stand-in's file, setsid and timeout
# (which macOS lacks) are shims, and the second c-storage is the real binary on the local forward's own port (the
# forward is a no-op: COMPANY_RESTORE_BOX_PORT is that port). Two demo copies are made on the live stand-in first.
e2e_fresh crestore-run
export OPS_LOG_DIR=$E2E/logs-crr-app
GITHUB_ACTIONS='' e2e_run app.sh ridge
check "the BFF's service exists on the stand-in box, for the two copies to be made with it" 0 "$RC"
crr_pw=$(rp_make_copy "$c1")
crr_pw=$crr_pw$(rp_make_copy "$c2")
check "two demo copies exist on the live stand-in" "$((2 * RP_PW_LEN))" "${#crr_pw}"
BOX=$S/box
mkdir -p "$BOX/records" "$BOX/etc" "$BOX/opt" "$BOX/run" "$BOX/bin"
ln -s "$S/db/c-storage.db" "$BOX/records/c-storage.db"
ln -s "$FAKE_CS" "$BOX/opt/c-storage"
echo 'COPY_URL=s3://stand-in/copy' >"$BOX/etc/copy.env"
printf 'INTERNAL_ACCESS_KEY=%s\nX_SUPER_ADMIN_KEY=%s\n' "$FAKE_IKEY" "$FAKE_AKEY" >"$BOX/etc/keys.env"
# shellcheck disable=SC2016 # the stand-ins' literal text
printf '#!/bin/bash\nout=\nwhile [ $# -gt 0 ]; do case $1 in -o) out=$2; shift 2 ;; -timestamp) shift 2 ;; *) shift ;; esac; done\nexec sqlite3 "%s/db/c-storage.db" ".backup $out"\n' "$S" >"$BOX/opt/litestream"
printf '#!/bin/sh\nexit 0\n' >"$BOX/bin/mountpoint"
printf '#!/bin/sh\nexit 0\n' >"$BOX/bin/chown"
printf '#!/bin/sh\nexec "$@"\n' >"$BOX/bin/setsid"
# shellcheck disable=SC2016 # the stand-ins' literal text
printf '#!/bin/bash\nsecs=$1\nshift\n"$@" &\npid=$!\ntrap '"'"'kill $pid 2>/dev/null; exit 143'"'"' TERM INT\n( for _ in $(seq 1 "$secs"); do sleep 1; kill -0 $pid 2>/dev/null || exit 0; done; kill $pid 2>/dev/null ) &\nwait $pid\n' >"$BOX/bin/timeout"
chmod +x "$BOX/opt/litestream" "$BOX/bin/mountpoint" "$BOX/bin/chown" "$BOX/bin/setsid" "$BOX/bin/timeout"
touch "$S/box.real"
# A node that waits before the copy (not before its check), so that a signal can meet the copy.
mkdir -p "$E2E/slowbin"
# shellcheck disable=SC2016 # the stand-in's literal text
printf '#!/bin/sh\ncase "$*" in *--check*) ;; *copy-company*) sleep 20 ;; esac\nexec "%s" "$@"\n' "$REAL_NODE" >"$E2E/slowbin/node"
chmod +x "$E2E/slowbin/node"
crl=$(free_port)
crr=$(free_port)
export COMPANY_RESTORE_LIVE_PORT=$crl COMPANY_RESTORE_RESTORED_PORT=$crr COMPANY_RESTORE_BOX_PORT=$crr
# cr_launch <typed text> <script args...>: the run launched as e2e_launch does, its input a file holding what a person types
# (OPS_TEST_NO_TTY: the code is read from the input, where a terminal is not to be had)
cr_launch() {
  printf '%s\n' "$1" >"$S/typed"
  # shellcheck disable=SC2016 # the launcher's literal text
  (cd "$E2E/repo" && OPS_TEST_NO_TTY=1 exec python3 -I -c 'import os,signal,sys; signal.signal(signal.SIGINT, signal.SIG_DFL); signal.alarm(int(os.environ["FAKE_LIFE"])); os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])' bash "ops/$2" "${@:3}") <"$S/typed" >"$S/out" 2>&1 &
  LPID=$!; live "$LPID" g
}
# cr_poke <code>: a mistake in that company on the live stand-in, written through the run's own forward (a record the restored file lacks)
cr_poke() {
  (cd "$RIDGE_SCRIPTS_DIR" && INTERNAL_ACCESS_KEY=$FAKE_IKEY SERVICE_ACCESS_KEY=$FAKE_SKEY C_STORAGE_URL=http://127.0.0.1:$(cat "$S/lport") CODE=$1 \
    "$REAL_NODE" --import tsx --input-type=module -e "
import { createCStorageClient, recordKeys, storedClientSchema } from '@credo/shared';
const store = createCStorageClient({ baseUrl: process.env.C_STORAGE_URL, internalAccessKey: process.env.INTERNAL_ACCESS_KEY, serviceCode: 'bff', accessKey: process.env.SERVICE_ACCESS_KEY });
const line = await store.getRecord(recordKeys.client(process.env.CODE));
const id = storedClientSchema.parse(line.data).id;
await store.putRecord(recordKeys.tenant(id).session('c9999'), { id: 'c9999', name: 'A mistake' });
")
}
cr_log() { cat "$OPS_LOG_DIR"/*.log; }
cr_n() { cr_log | grep -c "$@" || true; }
cr_second() { if curl -fsS -m 2 -o /dev/null "http://127.0.0.1:$crr/health" 2>/dev/null; then echo there; else echo gone; fi; }
cr_left() { { find "$BOX/records" -name 'restored-*' 2>/dev/null || true; } | wc -l | tr -d ' '; }

# the run whole, the code typed in capitals as a person may (the run reads it as the checks do)
export OPS_LOG_DIR=$E2E/logs-crr-happy
crr_upper=$(printf '%s' "$c1" | tr '[:lower:]' '[:upper:]')
cr_launch "$crr_upper" company-restore.sh ridge "$crr_upper"
e2e_reap 170
check "the whole run on a stand-in box ends 0, and the log ends on its exit" "0 == exit 0" "$RC $(tail -n 1 "$OPS_LOG_DIR"/*.log)"
check "  eight steps, each with the time" 8 "$(cr_n -E '^\[[1-8]/8\] .* \([0-9]+m[0-9]{2}s\)$')"
check "  the run says what goes before it asks for the code, and the code was read" "1 1" \
  "$(cr_n "^On ridge, $c1's records are put back to the newest copy of the continuous copy:$") $(cr_n "^typed: $crr_upper$")"
check "  the named company and its neighbour are fingerprinted before (the neighbour again after), the compare reads 0 differ before and after" "1 2 1 1" \
  "$(cr_n -E "^company $c1: [0-9]+ records, [0-9a-f]{16}$") $(cr_n -E "^neighbour [^ :]+: [0-9]+ records, [0-9a-f]{16}$") $(cr_n "^$c1 before: the source holds [0-9]* records, 0 differ on the target$") $(cr_n "^$c1 after: the source holds [0-9]* records, 0 differ on the target$")"
check "  the verdict is green: the company equal to the restored file, the neighbour as it was" "1 1 1" \
  "$(cr_n "^ok   the named company reads equal to the restored file: yes$") $(cr_n "^ok   the neighbour's records read as they were before: yes$") $(cr_n '^== green$')"
check "  nothing was written to prove it: no drill record, and the copy wrote and removed nothing" "0 1" "$(cr_n 'drill') $(cr_n "^$c1: 0 written, 0 removed$")"
check "  the restored file, the pid file and the second c-storage are all gone" "0 gone gone" "$(cr_left) $(file_state "$BOX/run/c-storage-restored.pid") $(cr_second)"
check "  the company was held once and released once, and the prompt said so" "1 1 1" \
  "$(cr_n "^$c1 held$") $(cr_n "^$c1 released$") $(cr_n "is held for the copy, up to 15 minutes")"
check "  no WARN line, and the live file was not moved or replaced" "0 there" "$(cr_n '^WARN') $(file_state "$S/db/c-storage.db")"
check "  the log says how long the walks may take and until what clock time" 1 \
  "$(cr_n -E "^the copy's three whole-company walks over the tunnel may take up to 15 minutes .*, until [0-9]{2}:[0-9]{2};")"

# a code that is not the company's, typed: refused before the box's file is restored, nothing written
export OPS_LOG_DIR=$E2E/logs-crr-wrong
cr_launch "$c2" company-restore.sh ridge "$c1"
e2e_reap 120
check "a typed code that is not the company's: refused, exit 2, before the restore" "2 1 0 0" \
  "$RC $(cr_n "^== refused: the typed code was not $c1: nothing was changed$") $(cr_left) $(cr_n 'whole-company walks')"
export OPS_LOG_DIR=$E2E/logs-crr-empty
cr_launch '' company-restore.sh ridge "$c1"
e2e_reap 120
check "  and an Enter alone is refused the same" "2 1 0" \
  "$RC $(cr_n "^== refused: the typed code was not $c1: nothing was changed$") $(cr_left)"

# a mistake written into the company after the restore is put right, and the neighbour is left as it was
export OPS_LOG_DIR=$E2E/logs-crr-mistake
PATH="$E2E/slowbin:$PATH" cr_launch "$c1" company-restore.sh ridge "$c1"
e2e_wait "whole-company walks" 90 || true
cr_poke "$c1"
e2e_reap 170
check "a record the restored file lacks is removed by the copy: 1 differ before, 1 removed, 0 after" "0 1 1 1" \
  "$RC $(cr_n "^$c1 before: the source holds [0-9]* records, 1 differ on the target$") $(cr_n "^$c1: 0 written, 1 removed$") $(cr_n "^$c1 after: the source holds [0-9]* records, 0 differ on the target$")"
check "  and the verdict is green, the neighbour as it was" "1 1" "$(cr_n "^ok   the neighbour's records read as they were before: yes$") $(cr_n '^== green$')"

# Ctrl-C during the copy, the connection alive: the cleanup takes everything out and says nothing is left
export OPS_LOG_DIR=$E2E/logs-crr-int
PATH="$E2E/slowbin:$PATH" cr_launch "$c1" company-restore.sh ridge "$c1"
e2e_wait "a line follows every 30 seconds" 90 || true
kill -s INT -- "-$LPID"
e2e_reap 60
check "INT during the copy: the run exits 130, the log ends on it, and the box is clean" "130 == exit 130 0 gone gone" \
  "$RC $(tail -n 1 "$OPS_LOG_DIR"/*.log) $(cr_left) $(file_state "$BOX/run/c-storage-restored.pid") $(cr_second)"
check "  with no WARN line" 0 "$(cr_n '^WARN')"

# the connection gone when the cleanup runs (the endpoint's hour, a drop): the cleanup says what it could not remove
export OPS_LOG_DIR=$E2E/logs-crr-drop
PATH="$E2E/slowbin:$PATH" cr_launch "$c1" company-restore.sh ridge "$c1"
e2e_wait "a line follows every 30 seconds" 90 || true
kill "$(cat "$S/master.pid")"
rm -f "$S/master.pid"
kill -s INT -- "-$LPID"
e2e_reap 60
check "a dropped connection and INT: the run exits 130 and names what was left" "130 1" \
  "$RC $(cr_n -E "^WARN the restored file /var/lib/private/c-storage/restored-c[0-9]{8}T[0-9]{6}Z[.]db .* by itself by [0-9]{2}:[0-9]{2}\\)")"
check "  and the restored file is indeed still on the box, as the line says" 1 "$(cr_left)"
if [ -s "$BOX/run/c-storage-restored.pid" ]; then kill "$(cat "$BOX/run/c-storage-restored.pid")" 2>/dev/null || true; fi
for _ in $(seq 1 50); do if [ "$(cr_second)" = gone ]; then break; fi; sleep 0.2; done
rm -f "$BOX"/records/restored-* "$BOX/run/c-storage-restored.pid"

# that run left the company held: the command its WARN line prints is taken out and run as printed
cr_line_of() { sqlite3 "$S/db/c-storage.db" "select data from records where key = 'client.$1'"; }
crr_again=$(cr_log | sed -n 's/^WARN .* is still held .*, run: \(ops\/company-restore[.]sh .*\)$/\1/p')
check "  the company is still held, and the WARN line holds the whole command with its moment" "1 1" \
  "$(cr_line_of "$c1" | grep -c '"move"' || true) $(grep -cE "^ops/company-restore[.]sh ridge $c1 --at [0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$" <<<"$crr_again" || true)"
read -ra crr_words <<<"${crr_again:-ops/company-restore.sh ridge $c1}" # a line not found fails above and the run still ends
export OPS_LOG_DIR=$E2E/logs-crr-again
cr_launch "$c1" "${crr_words[0]#ops/}" "${crr_words[@]:1}"
e2e_reap 170
check "  run as printed, it ends 0 and green and releases the company once" "0 1 1 0" \
  "$RC $(cr_n '^== green$') $(cr_n "^$c1 released$") $(cr_n '^WARN')"
check "  and the company's line carries no move" "1 0" \
  "$(cr_line_of "$c1" | grep -c '"id"' || true) $(cr_line_of "$c1" | grep -c '"move"' || true)"
unset COMPANY_RESTORE_LIVE_PORT COMPANY_RESTORE_RESTORED_PORT COMPANY_RESTORE_BOX_PORT

# the box's guard against a name that climbs out of the records folder (a case pattern's * also matches a /)
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
climb_probe() { # <lib.sh>: the stop must keep the live file, the serve must refuse; the plain restored name is still removed
  local d=$WORK/climb out rc=0
  rm -rf "$d"
  mkdir -p "$d/mnt/restored-x" "$d/run"
  echo live >"$d/mnt/c-storage.db"
  echo plain >"$d/mnt/restored-a.db"
  sed -n '/^box_stop_restored() {/,/^REMOTE$/p' "$1" | sed -e '1,2d;$d' -e "s#/run/#$d/run/#g" >"$d/stop.sh"
  sed -n '/^box_serve_restored() {/,/^REMOTE$/p' "$1" | sed -e '1,2d;$d' -e "s#/run/#$d/run/#g" -e "s#/etc/c-storage#$d/etc#g" >"$d/serve.sh"
  [ -s "$d/stop.sh" ] && [ -s "$d/serve.sh" ] || die "lib.sh has no stop or serve helper"
  bash "$d/stop.sh" "$d/mnt" "$d/mnt/restored-x/../c-storage.db"
  [ -e "$d/mnt/c-storage.db" ] || die "the stop removed the live file through a climbing name"
  bash "$d/stop.sh" "$d/mnt" "$d/mnt/restored-a.db"
  [ ! -e "$d/mnt/restored-a.db" ] || die "the stop no longer removes a restored file"
  out=$(bash "$d/serve.sh" "$d/mnt" "$d/mnt/restored-x/../c-storage.db" 1 1 2>&1) || rc=$?
  if [ "$rc" != 1 ] || ! grep -qF 'not a restored file' <<<"$out"; then die "the serve took a climbing name: $out"; fi
}
passes "a name that climbs out of the records folder is neither removed nor served (the review's finding 3)" climb_probe "$OPS_DIR/lib.sh"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  the stop that lets a climbing name through is refused" "removed the live file" \
  climb_probe "$(mutated lib-climb-stop.sh 's#in \*/\*) ;; \*) rm -f#in NONE) ;; *) rm -f#' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  the serve that lets a climbing name through is refused" "took a climbing name" \
  climb_probe "$(mutated lib-climb-serve.sh '/^box_serve_restored/,/^REMOTE$/{/^case ${file#/d;}' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
first_before "$OPS_DIR/company-restore.sh" '^RESTORED_FILE=\$RECORDS_MOUNT/restored-c\$stamp[.]db$' '^got=\$\(box_restore' "the restored file's name is not known before the restore writes it"
# the company is held before the copy writes and released after it, and the cleanup releases it again on any end
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
first_before "$OPS_DIR/company-restore.sh" '^live_cli hold-company "\$CODE" on' '^  live_cli copy-company' "the company is not held before the copy writes"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
first_before "$OPS_DIR/company-restore.sh" '^  live_cli copy-company' '^live_cli hold-company "\$CODE" off' "the company is not released after the copy"
# a mark written whose answer was lost is lifted only if the run counts it as held before it asks
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
hold_guard() { # <company-restore.sh>
  first_before "$1" '^HELD=1$' '^live_cli hold-company "\$CODE" on' "the company is not counted held before the hold is asked for"
}
passes "the run counts the company held before it asks for the hold" hold_guard "$OPS_DIR/company-restore.sh"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
refuses "  a run that counts it held only after the call is refused" "not counted held before the hold is asked for" \
  hold_guard "$(mutated cr-heldlate.sh '/^HELD=1$/{h;d;};/^live_cli hold-company "$CODE" on/G' "$OPS_DIR/company-restore.sh")"
# shellcheck disable=SC2016 # the script's source text is searched, not expanded
check "company-restore: the cleanup releases the hold on every end, and the prompt says people, passwords and the hold" "1 1 1" \
  "$(grep -c '^    if live_cli hold-company "$CODE" off' "$OPS_DIR/company-restore.sh") $(grep -c "people, their passwords, sign-ins and sessions go back" "$OPS_DIR/company-restore.sh") $(grep -c '^echo .*is held for the copy' "$OPS_DIR/company-restore.sh")"

echo "== ops/stack.sh env, run whole on stand-ins for aws, gh and ssh (no value of an output in the log; --plan on an unchanged stack changes nothing)"
# A clone whose origin is named as GitHub's are, so the script reads the repository from it; the stack
# is described with the box's address and the deploy role's ARN, and its change set holds no change.
mkdir -p "$E2E/github.com/test-owner" "$E2E/stackbin"
git clone -q --bare "$E2E/origin.git" "$E2E/github.com/test-owner/test-repo.git"
git clone -q -b main "$E2E/github.com/test-owner/test-repo.git" "$E2E/stackrepo"
cat >"$E2E/stackbin/aws" <<'STANDIN'
#!/bin/bash
echo "aws $*" >>"${FAKE_STATE:?}/aws.calls"
case "$*" in
  *get-region-opt-status*) echo ENABLED ;;
  *"describe-stacks --stack-name credo-network"*) echo '{"Stacks":[{"StackName":"credo-network","StackStatus":"UPDATE_COMPLETE","Outputs":[{"OutputKey":"VpcId","OutputValue":"vpc-test"}]}]}' ;;
  *"describe-stacks"*)
    echo '{"Stacks":[{"StackName":"ridge","StackStatus":"UPDATE_COMPLETE","Parameters":[{"ParameterKey":"Repository","ParameterValue":"test-owner/test-repo"},{"ParameterKey":"SubjectPrefix","ParameterValue":"repo:test-owner/test-repo"}'"${FAKE_STACK_EXTRA:-}"'],"Outputs":[{"OutputKey":"BoxId","OutputValue":"i-test"},{"OutputKey":"BoxAddress","OutputValue":"10.9.8.7"},{"OutputKey":"Zone","OutputValue":"z"},{"OutputKey":"DeployRoleArn","OutputValue":"arn:aws:iam::000000000000:role/fake-deploy"},{"OutputKey":"AppAddress","OutputValue":"https://app.example.test"}]}]}' | jq -c --arg m "${FAKE_MOREBOXES-unset}" 'if $m == "unset" then . else .Stacks[0].Parameters += [{ParameterKey: "MoreBoxes", ParameterValue: $m}] end' |
      jq -c --arg b "${FAKE_BOXOUTS-}" '.Stacks[0].Outputs += [{OutputKey: "CopyBucketName", OutputValue: "credo-test-copy"}] + ($b | split(",") | map(select(. != "") | {OutputKey: ("MoreBox" + . + "Id"), OutputValue: "i-more"}))' ;;
  # the copy bucket's keys (FAKE_COPY_KEYS, a list of keys), kept in the state folder: a listing counts those under --prefix, or gives the newest time; a recursive remove deletes them and reports each
  *"s3api list-objects-v2"*)
    all="$*"; pre=${all##*--prefix }; pre=${pre%% *}
    [ -z "${FAKE_LIST_FAIL:-}" ] || { echo "stand-in aws: the listing fails" >&2; exit 254; }
    [ -f "${FAKE_STATE:?}/copy.keys" ] || { tr ' ' '\n' <<<"${FAKE_COPY_KEYS:-}" | grep . >"$FAKE_STATE/copy.keys" || true; }
    # FAKE_COPY_BULK=<n> adds n keys under b2/records/ (a prefix holding more than a page)
    if [ -n "${FAKE_COPY_BULK:-}" ] && [ ! -f "$FAKE_STATE/copy.bulk" ]; then touch "$FAKE_STATE/copy.bulk"; seq 1 "$FAKE_COPY_BULK" | sed 's|^|b2/records/9999/k|' >>"$FAKE_STATE/copy.keys"; fi
    # the real CLI pages a listing at 1000 keys: its text output runs --query on each page (one line a page), its json output
    # merges the pages first (awscli/formatter.py, TextFormatter and JSONFormatter)
    total=$(grep -c "^$pre" "$FAKE_STATE/copy.keys" || true)
    case "$all" in
      *"--output json"*) js=1 ;;
      *) js=0 ;;
    esac
    case "$all" in
      *"max("*)
        if [ "$total" = 0 ]; then if [ "$js" = 1 ]; then echo null; else echo None; fi
        else pages=$(((total + 999) / 1000)); while [ "$pages" -gt 0 ]; do if [ "$js" = 1 ]; then echo '"2026-11-17T09:00:00+00:00"'; exit 0; fi; echo 2026-11-17T09:00:00+00:00; pages=$((pages - 1)); done; fi ;;
      *)
        if [ "$js" = 1 ]; then echo "$total"; exit 0; fi
        left=$total; [ "$left" -gt 0 ] || echo 0
        while [ "$left" -gt 0 ]; do if [ "$left" -gt 1000 ]; then echo 1000; left=$((left - 1000)); else echo "$left"; left=0; fi; done ;;
    esac ;;
  *"s3 rm s3://"*)
    all="$*"; uri=${all##*s3 rm s3://}; uri=${uri%% *}; pre=${uri#*/}
    # FAKE_RM_SHORT reports one delete fewer than it makes; FAKE_RM_KEEP reports every delete and leaves the last key
    grep "^$pre" "${FAKE_STATE:?}/copy.keys" | { if [ -n "${FAKE_RM_SHORT:-}" ]; then tail -n +2; else cat; fi; } | while IFS= read -r k; do echo "delete: s3://${uri%%/*}/$k"; done || true
    { grep -v "^$pre" "$FAKE_STATE/copy.keys" || true; [ -z "${FAKE_RM_KEEP:-}" ] || grep "^$pre" "$FAKE_STATE/copy.keys" | tail -n 1; } >"$FAKE_STATE/copy.left"; mv "$FAKE_STATE/copy.left" "$FAKE_STATE/copy.keys" ;;
  *"s3api get-bucket-versioning"*) echo "${FAKE_VERS:-None}" ;;
  *execute-change-set*) : ;;
  *"wait stack-update-complete"*) : ;;
  *"wait change-set-create-complete"*) [ -z "${FAKE_CHANGESET:-}" ] || exit 0; exit 255 ;;
  *describe-change-set*) if [ -n "${FAKE_CHANGESET:-}" ]; then cat "$FAKE_CHANGESET"; else echo "The submitted information didn't contain changes. Submit different information to create a change set."; fi ;;
  *create-change-set*) all="$*"; p=${all##*--parameters file://}; cp "${p%% *}" "${FAKE_STATE:?}/params.json"; echo "$*" >"${FAKE_STATE:?}/create.args" ;;
  *delete-change-set*) : ;;
  *send-ssh-public-key*) echo True ;;
  *) echo "stand-in aws: unknown: $*" >&2; exit 1 ;;
esac
STANDIN
cat >"$E2E/stackbin/gh" <<'STANDIN'
#!/bin/bash
echo "gh $*" >>"${FAKE_STATE:?}/gh.calls"
cat >/dev/null
case "$*" in
  *oidc/customization/sub*) echo '{"use_default":true}' ;;
  *"secret list"*) echo "${FAKE_SECRETS:-DOCS_URL,AWS_ROLE_ARN,WALKS_URL}" ;;
  # the environment's branches, FAKE_BRANCHES at first (deploy/ridge unset), a POSTed one added; the script's join reads them as one line
  *deployment-branch-policies*--jq*)
    [ -f "$FAKE_STATE/branches" ] || tr ' ' '\n' <<<"${FAKE_BRANCHES-deploy/ridge}" | grep . >"$FAKE_STATE/branches" || true
    case "$*" in *join*) paste -sd, - <"$FAKE_STATE/branches" ;; *) cat "$FAKE_STATE/branches" ;; esac ;;
  *"POST repos/"*deployment-branch-policies*) a="$*"; a=${a#* name=}; echo "${a%% *}" >>"$FAKE_STATE/branches" ;;
  *) : ;;
esac
STANDIN
printf '#!/bin/sh\ncat >/dev/null\nexit 0\n' >"$E2E/stackbin/ssh"
chmod +x "$E2E/stackbin/aws" "$E2E/stackbin/gh" "$E2E/stackbin/ssh"
stack_run() { # <state name> <args...>: stack.sh env ridge in the clone, its terminal output in the state's out file
  e2e_fresh "$1"
  shift
  RC=0
  (cd "$E2E/stackrepo" && PATH="$E2E/stackbin:$PATH" bash ops/stack.sh env ridge "$@") >"$S/out" 2>&1 </dev/null || RC=$?
}
stack_run stack-plan --plan
check "--plan on an unchanged stack ends there: exit 0 and 'nothing changed'" "0 1" "$RC $(grep -c '^--plan: nothing changed' "$S/out" || true)"
check "  and writes nothing to GitHub (its one gh call reads the OIDC subject), opens no box, prints no outputs" "0 0 0" \
  "$(grep -vc 'oidc/customization/sub' "$S/gh.calls" || true) $(grep -c 'send-ssh-public-key' "$S/aws.calls" || true) $(grep -c '^\[.*the outputs' "$S/out" || true)"
stack_run stack-whole
check "the whole run on an unchanged stack: exit 0, green" "0 1" "$RC $(grep -c '^== green' "$S/out" || true)"
check "  the box's private address and the role's ARN are in neither the log nor the terminal" 0 \
  "$(cat "$OPS_LOG_DIR"/*.log "$S/out" | grep -cF -e 10.9.8.7 -e 000000000000 || true)"
check "  the app's address is printed, and the log ends on no key" "1 1" \
  "$(grep -c '^  AppAddress = https://app.example.test' "$OPS_LOG_DIR"/*.log || true) $(grep -c '^ok   no key in this log' "$OPS_LOG_DIR"/*.log || true)"
check "  and the secrets read (the role and both addresses, in the stand-in's order) are said ok, once" 1 "$(grep -cxF 'ok   environment ridge holds secrets: DOCS_URL,AWS_ROLE_ARN,WALKS_URL' "$S/out" || true)"
check "  GitHub's environment was written (the run went past the outputs)" 1 "$(grep -c '^gh secret set AWS_ROLE_ARN' "$S/gh.calls" || true)"
check "  it admits deploy/ridge, which it already did, so no branch is added" "1 0" \
  "$(grep -cxF 'ok   environment ridge admits branches: deploy/ridge' "$S/out" || true) $(grep -c 'POST repos/.*deployment-branch-policies' "$S/gh.calls" || true)"
FAKE_BRANCHES='main deploy/ridge' stack_run stack-mainleft
check "  main left beside it ends red" "1 1" "$RC $(grep -cm1 "environment ridge admits branches: wanted 'deploy/ridge', got 'main,deploy/ridge'" "$S/out" || true)"
FAKE_BRANCHES='' stack_run stack-nobranch
check "  an environment that lacks the branch gets it added, and is green" "0 1 1" \
  "$RC $(grep -c 'POST repos/test-owner/test-repo/environments/ridge/deployment-branch-policies -f name=deploy/ridge -f type=branch' "$S/gh.calls" || true) $(grep -cxF 'ok   environment ridge admits branches: deploy/ridge' "$S/out" || true)"

# secrets_problem (the environment's secrets: the role, with WALKS_URL and DOCS_URL beside it or not, no other name)
check "secrets_problem: the role alone, the role with either address or both, in any order, are green" "||||" \
  "$(secrets_problem AWS_ROLE_ARN)|$(secrets_problem AWS_ROLE_ARN,WALKS_URL)|$(secrets_problem DOCS_URL,AWS_ROLE_ARN)|$(secrets_problem DOCS_URL,WALKS_URL,AWS_ROLE_ARN)|$(secrets_problem WALKS_URL,AWS_ROLE_ARN,DOCS_URL)"
check "secrets_problem: a fourth name is red and said" "a secret nobody named: TOKEN, OTHER" "$(secrets_problem AWS_ROLE_ARN,DOCS_URL,WALKS_URL,TOKEN,OTHER)"
check "secrets_problem: no role is red, with or without the addresses, and none at all" "AWS_ROLE_ARN is missing; |AWS_ROLE_ARN is missing; |AWS_ROLE_ARN is missing; " \
  "$(secrets_problem WALKS_URL,DOCS_URL)|$(secrets_problem DOCS_URL)|$(secrets_problem '')"

# A change set with changes: the stand-in hands back a hand-written body (FAKE_CHANGESET), so the lines the
# operator reads before the irreversible act are the script's own.
FAKE_CHANGESET=$OPS_DIR/testdata/changeset-conditional.json stack_run stack-conditional --plan
check "a Conditional change refused: exit 1, REFUSED, and no change applied" "1 1 0" \
  "$RC $(grep -c '^REFUSED: this change set removes or replaces' "$S/out" || true) $(grep -c 'execute-change-set' "$S/aws.calls" || true)"
check "  and its refusal line names the property that carried it" 1 \
  "$(grep -c '^      Properties InstanceType requires-recreation=Conditionally evaluation=Dynamic source=DirectModification cause=-$' "$S/out" || true)"
FAKE_CHANGESET=$OPS_DIR/testdata/changeset-conditional.json stack_run stack-conditional-taken --plan --take Box
check "  with Box taken the plan passes, exit 0, and the verdict names what was let through" "0 1 0" \
  "$RC $(grep -c 'nothing unsafe except what was taken: Box$' "$S/out" || true) $(grep -c 'no removal and no replacement' "$S/out" || true)"
FAKE_CHANGESET=$OPS_DIR/testdata/changeset-replaces.json stack_run stack-replaces-taken --plan --take Box
check "  with Box taken the removal of OldGroup, not taken, is still refused, naming only it" "1 1 0" \
  "$RC $(grep -c '^  OldGroup (AWS::EC2::SecurityGroup): Remove, replacement none$' "$S/out" || true) $(grep -c '^  Box (AWS::EC2::Instance): Modify, replacement' "$S/out" || true)"
FAKE_CHANGESET=$OPS_DIR/testdata/changeset-adds.json stack_run stack-adds --plan
check "  a change set that only adds and modifies keeps its old verdict" "0 1 0" \
  "$RC $(grep -c 'ok   no removal and no replacement' "$S/out" || true) $(grep -c 'except what was taken' "$S/out" || true)"

# A change carrying no Details key at all: the `?` on .Details[] in stack.sh keeps it from dying before the guard.
FAKE_CHANGESET=$OPS_DIR/testdata/changeset-nodetails.json stack_run stack-nodetails --plan
check "a change with no Details key still prints its change line and reaches a verdict" "0 1 1" \
  "$RC $(grep -c '^  Add Box (AWS::EC2::Instance) replacement=none$' "$S/out" || true) $(grep -c 'ok   no removal and no replacement' "$S/out" || true)"
# A blank --take names nothing yet would print as an authorisation: it is a usage error, first or after a good one.
stack_run stack-take-blank --plan --take ''
check "--take '' is refused as usage (exit 2) and reaches no verdict line" "2 0" \
  "$RC $(grep -cE '^(ok  |REFUSED|no changes)' "$S/out" || true)"
FAKE_CHANGESET=$OPS_DIR/testdata/changeset-conditional.json stack_run stack-take-blank-later --plan --take Box --take ''
check "  and so is a blank one after a good one" "2 0" \
  "$RC $(grep -cE '^(ok  |REFUSED|no changes)' "$S/out" || true)"

# The domain and its certificate (case 4 of docs/plans/2026-11-12-company-address.md): taken together from the
# two variables, kept as the stack holds them, never one alone, never a certificate outside us-east-1, and never
# printed. The change set's parameters are read from the file the stand-in kept of the call (the stand-in copies the parameters file a change set was made from).
DOM=ridge.example.test
CERT=arn:aws:acm:us-east-1:123456789012:certificate/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee
cs_domain_params() { # <state>: the Domain and CertificateArn entries of the change set's parameters, as JSON
  jq -c '[.[] | select(.ParameterKey == "Domain" or .ParameterKey == "CertificateArn")]' "$1/params.json"
}
stack_run stack-domain-none --plan
check "a run that sets no domain, on a stack that holds none, sends neither parameter" "0 []" "$RC $(cs_domain_params "$S")"
CREDO_DOMAIN=$DOM CREDO_CERTIFICATE_ARN=$CERT stack_run stack-domain-set --plan
check "a run that sets both sends both values" "0 [{\"ParameterKey\":\"Domain\",\"ParameterValue\":\"$DOM\"},{\"ParameterKey\":\"CertificateArn\",\"ParameterValue\":\"$CERT\"}]" \
  "$RC $(cs_domain_params "$S")"
check "  and the terminal shows neither the domain nor the certificate" "0 1" \
  "$(grep -cF -e "$DOM" -e 123456789012 "$S/out" || true) $(grep -c '^  Domain=(set, not printed)$' "$S/out" || true)"
FAKE_STACK_EXTRA=",{\"ParameterKey\":\"Domain\",\"ParameterValue\":\"$DOM\"},{\"ParameterKey\":\"CertificateArn\",\"ParameterValue\":\"$CERT\"}" stack_run stack-domain-kept --plan
check "a run that sets none, on a stack that holds both, keeps both as they are" "0 [{\"ParameterKey\":\"Domain\",\"UsePreviousValue\":true},{\"ParameterKey\":\"CertificateArn\",\"UsePreviousValue\":true}]" \
  "$RC $(cs_domain_params "$S")"
CREDO_DOMAIN=$DOM stack_run stack-domain-alone --plan
check "a domain without its certificate is refused, and no change set is made" "1 1 0" \
  "$RC $(grep -c 'are set together or not at all' "$S/out" || true) $(grep -c 'create-change-set' "$S/aws.calls" || true)"
CREDO_CERTIFICATE_ARN=$CERT stack_run stack-cert-alone --plan
check "  a certificate without its domain, the same" "1 1 0" \
  "$RC $(grep -c 'are set together or not at all' "$S/out" || true) $(grep -c 'create-change-set' "$S/aws.calls" || true)"
CREDO_DOMAIN=$DOM CREDO_CERTIFICATE_ARN=${CERT/us-east-1/ap-southeast-5} stack_run stack-cert-region --plan
check "  a certificate outside us-east-1, the same, saying why" "1 1 0" \
  "$RC $(grep -c 'not a certificate in us-east-1' "$S/out" || true) $(grep -c 'create-change-set' "$S/aws.calls" || true)"
CREDO_DOMAIN='Ridge_Example' CREDO_CERTIFICATE_ARN=$CERT stack_run stack-domain-shape --plan
check "  a domain that is not a name of two parts or more, the same" "1 1 0" \
  "$RC $(grep -c 'CREDO_DOMAIN is not a domain' "$S/out" || true) $(grep -c 'create-change-set' "$S/aws.calls" || true)"

echo "== the domain is masked wherever the stack's outputs are read (case 5)"
# app_load on a stack that names a domain: the bare domain and CloudFront's own name join the masked lines, so the
# printing of the outputs holds them back; a stack that names none masks neither.
dom_outs='{"Stacks":[{"Outputs":[{"OutputKey":"BffName","OutputValue":"b"},{"OutputKey":"BffGroupId","OutputValue":"sg-1"},{"OutputKey":"SubnetId","OutputValue":"subnet-1"},{"OutputKey":"UiBucketName","OutputValue":"u"},{"OutputKey":"AppAddress","OutputValue":"https://operator.ridge.example.test"},{"OutputKey":"ApiAddress","OutputValue":"https://api.example.test"},{"OutputKey":"Domain","OutputValue":"ridge.example.test"},{"OutputKey":"DistributionName","OutputValue":"d111111abcdef8.cloudfront.net"}]}]}'
loaded_secrets() { (STACK_JSON=$1; app_load && printf '%s' "$SECRETS"); }
loaded_printed() { (STACK_JSON=$1; app_load && outputs_print); }
check "app_load masks the domain and CloudFront's own name" "1 1" \
  "$(grep -cxF ridge.example.test <<<"$(loaded_secrets "$dom_outs")" || true) $(grep -cxF d111111abcdef8.cloudfront.net <<<"$(loaded_secrets "$dom_outs")" || true)"
check "  and then no output prints the domain, its own or the app's" "0 1 1" \
  "$(loaded_printed "$dom_outs" | grep -cF ridge.example.test || true) $(loaded_printed "$dom_outs" | grep -cF '  Domain = (not printed)' || true) $(loaded_printed "$dom_outs" | grep -cF '  AppAddress = (not printed)' || true)"
check "  a stack that names no domain masks neither (it has no Domain output)" 0 \
  "$(loaded_secrets "${dom_outs/'{"OutputKey":"Domain","OutputValue":"ridge.example.test"},'/}" | grep -cxF ridge.example.test || true)"

# case 13: the list of boxes added is the stack's own unless the run names one (docs/plans/2026-11-11-pooled-shape.md, step 6)
echo "== ops/stack.sh env --more-boxes (case 13: without the flag the stack keeps its list; the list is checked before anything runs)"
more_param() { jq -c '[.[] | select(.ParameterKey == "MoreBoxes")]' "$S/params.json"; }
FAKE_MOREBOXES=b2 stack_run stack-keeps --plan
check "13: without --more-boxes a stack that holds a list keeps it (the previous value is passed)" '[{"ParameterKey":"MoreBoxes","UsePreviousValue":true}]' "$(more_param)"
stack_run stack-nolist-yet --plan
check "  a stack made before the parameter is passed none, so the template's default, the word none, stands" '[]' "$(more_param)"
FAKE_MOREBOXES=b2 stack_run stack-names --plan --more-boxes b2,b3
check "  --more-boxes b2,b3 passes the whole list, whatever the stack held" '[{"ParameterKey":"MoreBoxes","ParameterValue":"b2,b3"}]' "$(more_param)"
FAKE_MOREBOXES=b2 stack_run stack-none --plan --more-boxes ''
check "  --more-boxes '' passes the word none (every box taken out of the list, never a blank, which AWS reads as one empty name), not the previous list" '[{"ParameterKey":"MoreBoxes","ParameterValue":"none"}]' "$(more_param)"
FAKE_MOREBOXES=b2 stack_run stack-none-word --plan --more-boxes none
check "  --more-boxes none passes the same word" '[{"ParameterKey":"MoreBoxes","ParameterValue":"none"}]' "$(more_param)"
check "  the change set is made with both capabilities, the transform's beside IAM" 1 \
  "$(grep -c -- '--capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND' "$S/create.args" || true)"
check "  and the run prints the list it passes" 1 "$(grep -c '^  MoreBoxes=' "$S/out" || true)"
for bad in "home" "b2,none" "none,b2" "B2" "2b" "b-2" "b2,,b3" "b2," ",b2" "b2,b2" "xxxxxxxxxxxxxxxxx"; do
  stack_run stack-bad --plan --more-boxes "$bad"
  check "  --more-boxes '$bad' is refused before any aws call" "1 gone" "$RC $(file_state "$S/aws.calls")"
done
stack_run stack-usage --plan --more-boxes
check "  --more-boxes with no list is a usage error" 2 "$RC"
stack_run stack-twice --plan --more-boxes b2 --more-boxes b3
check "  and two of them are too" 2 "$RC"
# a box taken out of the list is a removal: the guard names its five, and --take lets through what it names
check "  a box taken out of the list is refused, the guard naming its five" "MoreBoxb2 (AWS::EC2::Instance): Remove, replacement none
MoreBoxProfileb2 (AWS::IAM::InstanceProfile): Remove, replacement none
MoreBoxRoleb2 (AWS::IAM::Role): Remove, replacement none
MoreRecordsAttachmentb2 (AWS::EC2::VolumeAttachment): Remove, replacement none
MoreRecordsVolumeb2 (AWS::EC2::Volume): Remove, replacement none" "$(filter changeset-boxremoved.json '[]')"
check "  and each taken by its own name lets that one through" "MoreBoxRoleb2 (AWS::IAM::Role): Remove, replacement none" \
  "$(filter changeset-boxremoved.json '["MoreBoxb2","MoreBoxProfileb2","MoreRecordsAttachmentb2","MoreRecordsVolumeb2"]')"

# --night on|off (docs/plans/2026-11-18-ridge-night-stop.md, "Scope"): the stack's NightStop; without the flag the stack keeps its own
night_param() { jq -c '[.[] | select(.ParameterKey == "NightStop")]' "$S/params.json"; }
FAKE_STACK_EXTRA=',{"ParameterKey":"NightStop","ParameterValue":"on"}' stack_run stack-night-keeps --plan
check "without --night a stack that holds NightStop keeps it (the previous value is passed)" '[{"ParameterKey":"NightStop","UsePreviousValue":true}]' "$(night_param)"
stack_run stack-night-nonight --plan
check "  a stack made before the parameter is passed none, so the template's off stands" '[]' "$(night_param)"
stack_run stack-night-on --plan --night on
check "  --night on passes on, the stack's value or none" '[{"ParameterKey":"NightStop","ParameterValue":"on"}]' "$(night_param)"
FAKE_STACK_EXTRA=',{"ParameterKey":"NightStop","ParameterValue":"on"}' stack_run stack-night-off --plan --night off
check "  --night off passes off, whatever the stack held" '[{"ParameterKey":"NightStop","ParameterValue":"off"}]' "$(night_param)"
for bad in maybe '' ON; do
  stack_run stack-night-bad --plan --night "$bad"
  check "  --night '$bad' is a usage error before any aws call" "2 gone" "$RC $(file_state "$S/aws.calls")"
done
stack_run stack-night-twice --plan --night on --night off
check "  and two of them are too" 2 "$RC"
rc=0
(cd "$E2E/stackrepo" && PATH="$E2E/stackbin:$PATH" bash ops/stack.sh network --night on) >/dev/null 2>&1 </dev/null || rc=$?
check "  --night on a network stack is a usage error too" 2 "$rc"
# a template body over CloudFormation's 51,200 bytes is refused by name before any change set (the stand-in's origin/main holds one padded past it)
OVER_REMOTE=$E2E/github.com/test-owner/test-repo.git
OVER_BASE=$(git -C "$OVER_REMOTE" rev-parse main)
OVER_BLOB=$({ git -C "$OVER_REMOTE" show main:ops/env.yml; for i in $(seq 1 90); do head -c 600 /dev/zero | tr '\0' 'x' | sed 's/^/# /'; done; } | git -C "$OVER_REMOTE" hash-object -w --stdin)
OVER_TREE=$(GIT_INDEX_FILE="$E2E/over.index" bash -c 'git -C "$1" read-tree main && git -C "$1" update-index --cacheinfo "100644,$2,ops/env.yml" && git -C "$1" write-tree' _ "$OVER_REMOTE" "$OVER_BLOB")
OVER_COMMIT=$(git -C "$OVER_REMOTE" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit-tree "$OVER_TREE" -p "$OVER_BASE" -m over)
git -C "$OVER_REMOTE" update-ref refs/heads/main "$OVER_COMMIT"
git -C "$E2E/stackrepo" pull -q --ff-only origin main
stack_run stack-over --plan
git -C "$OVER_REMOTE" update-ref refs/heads/main "$OVER_BASE"
git -C "$E2E/stackrepo" fetch -q origin
git -C "$E2E/stackrepo" reset -q --hard "$OVER_BASE"
check "a template over 51,200 bytes is refused before any change set, naming its size and the limit" "1 1 0" \
  "$RC $(grep -cE "^error: ops/env.yml at origin/main is [0-9]+ bytes, over CloudFormation's limit of 51200" "$S/out" || true) $(cat "$S/aws.calls" 2>/dev/null | grep -c create-change-set || true)"

# The box taken out takes its copy with it, the records' and the activity log's (docs/plans/2026-11-17-move-fixes.md, cases 1, 2 and 6;
# the log's path from the hardening campaign's review, B1): the stand-in's bucket holds keys under b2, Box and b20, each with both
# paths, so only the first is the delete's reach.
TAKE5=(--take MoreBoxb2 --take MoreBoxProfileb2 --take MoreBoxRoleb2 --take MoreRecordsAttachmentb2 --take MoreRecordsVolumeb2)
COPYKEYS="b2/records/0009/a b2/records/0009/b b2/activity/0009/e Box/records/0009/c Box/activity/0009/f b20/records/0009/d b20/activity/0009/g"
KEPT="Box/records/0009/c Box/activity/0009/f b20/records/0009/d b20/activity/0009/g"
BUCKETURI=s3://credo-test-copy/b2/records/
BUCKETBOTH="s3://credo-test-copy/b2/records/ and s3://credo-test-copy/b2/activity/"
call_line() { grep -n -m1 -e "$1" "$S/aws.calls" | cut -d: -f1; }
FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-boxremoved.json stack_run stack-takeout --more-boxes none "${TAKE5[@]}"
check "1: a run that takes b2 out deletes under b2/records/ and under b2/activity/ once each, after the update completes, and the log names both paths and 0 left" "0 1 1 after 1" \
  "$RC $(grep -c -F -e "aws s3 rm $BUCKETURI --recursive" "$S/aws.calls" || true) $(grep -c -F -e "aws s3 rm ${BUCKETURI%records/}activity/ --recursive" "$S/aws.calls" || true) $(if [ "$(call_line 's3 rm')" -gt "$(call_line 'execute-change-set')" ] 2>/dev/null; then echo after; else echo not; fi) $(grep -c -F -x "ok   the copy under ${BUCKETBOTH} is deleted: 3 file(s), 0 left" "$S/out" || true)"
check "  and the keys under Box/ and b20/ are still there" "$KEPT" "$(tr '\n' ' ' <"$S/copy.keys" | sed 's/ $//')"
FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-boxremoved.json stack_run stack-takeout-plan --plan --more-boxes none "${TAKE5[@]}"
check "2: the --plan of that removal names both paths, its count and 'after the update', and deletes nothing" "0 1 0 7" \
  "$RC $(grep -c -F -x "  the copy under ${BUCKETBOTH}: 3 file(s), newest 2026-11-17T09:00:00+00:00, is deleted after the update" "$S/out" || true) $(grep -c -F ' s3 rm' "$S/aws.calls" || true) $(wc -l <"$S/copy.keys" | tr -d ' ')"
FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-adds.json stack_run stack-keep-run
check "6: a run with no --more-boxes, boxes held and changes executed, makes no s3 call" "0 1 0" \
  "$RC $(grep -c 'execute-change-set' "$S/aws.calls" || true) $(grep -c '^aws s3' "$S/aws.calls" || true)"
FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-adds.json stack_run stack-same-list --more-boxes b2
check "  a run naming the list the stack holds, changes executed, makes none" "0 1 0" \
  "$RC $(grep -c 'execute-change-set' "$S/aws.calls" || true) $(grep -c '^aws s3' "$S/aws.calls" || true)"
FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS stack_run stack-same-list-plan --plan --more-boxes b2
check "  and the same list with no changes, none" "0 0" "$RC $(grep -c '^aws s3' "$S/aws.calls" || true)"

# Cases 3, 4, 5 and 7 (docs/plans/2026-11-17-move-fixes.md, step 2): the delete's reach and its guards, and the add's leftover.
FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-boxremoved.json stack_run stack-reach --more-boxes none "${TAKE5[@]}"
check "3: every delete and listing the removal makes names b2/records/ or b2/activity/ alone, never Box/ or b20/ (and there are some)" "0 12" \
  "$(grep -F -e ' s3 rm ' -e 'list-objects-v2' "$S/aws.calls" | grep -c -v -e ' s3://credo-test-copy/b2/records/ ' -e ' s3://credo-test-copy/b2/activity/ ' -e '--prefix b2/records/ ' -e '--prefix b2/activity/ ' || true) $(grep -c -F -e ' s3 rm ' -e 'list-objects-v2' "$S/aws.calls" || true)"
FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_RM_SHORT=1 FAKE_CHANGESET=$OPS_DIR/testdata/changeset-boxremoved.json stack_run stack-short --more-boxes none "${TAKE5[@]}"
check "4: a delete that reports fewer deletes than the count ends red naming the path, exit 1" "1 1" \
  "$RC $(grep -c -F "s3://credo-test-copy/b2/records/: 1 delete(s) reported against 2 file(s) counted before" "$S/out" || true)"
FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_RM_KEEP=1 FAKE_CHANGESET=$OPS_DIR/testdata/changeset-boxremoved.json stack_run stack-left --more-boxes none "${TAKE5[@]}"
check "  and a read-back that still holds one ends red naming the path, exit 1" "1 1" \
  "$RC $(grep -c -F "s3://credo-test-copy/b2/records/ still holds 1 file(s) after the delete" "$S/out" || true)"
FAKE_COPY_BULK=1234 FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-boxremoved.json stack_run stack-paged --more-boxes none "${TAKE5[@]}"
check "9: a copy holding more than a page (1236 keys under b2/records/, listed 1000 then 236, and one under b2/activity/) is counted once, deleted, read back empty: exit 0, the count and 0 left in the log, Box/ and b20/ kept" "0 1 $KEPT" \
  "$RC $(grep -c -F -x "ok   the copy under ${BUCKETBOTH} is deleted: 1237 file(s), 0 left" "$S/out" || true) $(tr '\n' ' ' <"$S/copy.keys" | sed 's/ $//')"
FAKE_COPY_BULK=1234 FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-boxremoved.json stack_run stack-paged-plan --plan --more-boxes none "${TAKE5[@]}"
check "  and its --plan names one count and one newest time for that copy, not one a page" "0 1" \
  "$RC $(grep -c -F -x "  the copy under ${BUCKETBOTH}: 1237 file(s), newest 2026-11-17T09:00:00+00:00, is deleted after the update" "$S/out" || true)"
for V in Enabled Suspended; do
  FAKE_VERS=$V FAKE_MOREBOXES=b2 FAKE_BOXOUTS=b2 FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-boxremoved.json stack_run "stack-vers-$V" --more-boxes none "${TAKE5[@]}"
  check "7: a copy bucket whose versioning reads $V stops the delete before any delete: exit 1, no s3 rm, the refusal said" "1 0 1" \
    "$RC $(grep -c -F ' s3 rm' "$S/aws.calls" || true) $(grep -c -F "has versioning '$V'" "$S/out" || true)"
done
# the add: the stack holds no b2, the list names it, and the bucket holds the leftover of an earlier b2 (and a Box and a b20 beside it)
FAKE_MOREBOXES=none FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-adds.json stack_run stack-add --more-boxes b2
check "5: an add of b2 deletes what b2/records/ and b2/activity/ hold before the change set executes, and the log names both paths and 0 left" "0 1 1 before 1" \
  "$RC $(grep -c -F -e "aws s3 rm $BUCKETURI --recursive" "$S/aws.calls" || true) $(grep -c -F -e "aws s3 rm ${BUCKETURI%records/}activity/ --recursive" "$S/aws.calls" || true) $(if [ "$(call_line 's3 rm')" -lt "$(call_line 'execute-change-set')" ] 2>/dev/null; then echo before; else echo not; fi) $(grep -c -F -x "ok   the copy under ${BUCKETBOTH} is deleted: 3 file(s), 0 left" "$S/out" || true)"
check "  and the keys under Box/ and b20/ are still there" "$KEPT" "$(tr '\n' ' ' <"$S/copy.keys" | sed 's/ $//')"
FAKE_MOREBOXES=none FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-adds.json stack_run stack-add-plan --plan --more-boxes b2
check "  its --plan names both paths of the leftover, its count and the time, and deletes nothing" "0 1 0 7" \
  "$RC $(grep -c -F -x "  the copy under ${BUCKETBOTH}: 3 file(s), newest 2026-11-17T09:00:00+00:00, is a leftover of an earlier box of that name, and is deleted before the change set runs" "$S/out" || true) $(grep -c -F ' s3 rm' "$S/aws.calls" || true) $(wc -l <"$S/copy.keys" | tr -d ' ')"
FAKE_LIST_FAIL=1 FAKE_MOREBOXES=none FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-adds.json stack_run stack-add-listfail --more-boxes b2
check "  a failed listing stops the run before the change set executes: exit 1, no execute-change-set, no s3 rm" "1 0 0" \
  "$RC $(grep -c 'execute-change-set' "$S/aws.calls" || true) $(grep -c -F ' s3 rm' "$S/aws.calls" || true)"
FAKE_MOREBOXES=none FAKE_COPY_KEYS="$KEPT" FAKE_CHANGESET=$OPS_DIR/testdata/changeset-adds.json stack_run stack-add-clean --more-boxes b2
check "  an add of b2 with nothing under b2/records/ or b2/activity/ deletes nothing and executes" "0 0 1" \
  "$RC $(grep -c -F ' s3 rm' "$S/aws.calls" || true) $(grep -c 'execute-change-set' "$S/aws.calls" || true)"
FAKE_MOREBOXES=none FAKE_COPY_KEYS="b2/activity/0009/e $KEPT" FAKE_CHANGESET=$OPS_DIR/testdata/changeset-adds.json stack_run stack-add-logonly --more-boxes b2
check "  an add of b2 over a leftover of its log's copy alone (no records' copy) deletes that, before the change set executes, and keeps Box/ and b20/" "0 1 before $KEPT" \
  "$RC $(grep -c -F -e "aws s3 rm ${BUCKETURI%records/}activity/ --recursive" "$S/aws.calls" || true) $(if [ "$(call_line 's3 rm')" -lt "$(call_line 'execute-change-set')" ] 2>/dev/null; then echo before; else echo not; fi) $(tr '\n' ' ' <"$S/copy.keys" | sed 's/ $//')"
FAKE_MOREBOXES=none FAKE_COPY_KEYS=$COPYKEYS FAKE_CHANGESET=$OPS_DIR/testdata/changeset-adds.json stack_run stack-none-run --more-boxes none
check "  a list of the word none adds no box: no s3 call" "0 0" "$RC $(grep -c '^aws s3' "$S/aws.calls" || true)"

echo "== the front door's key (plan 2026-11-11-front-door-keys, step 1): the template carries it, the deploy role reads it, stack.sh makes, keeps and masks it"
# row 8: the API's origin carries x-front-door-key from a NoEcho parameter with no default
# shellcheck disable=SC2016 # jq programs, in single quotes
front_door_guard() {
  must "$1" "FrontDoorKey is not a NoEcho string parameter with no default" \
    '.Parameters.FrontDoorKey | .Type == "String" and .NoEcho == true and (has("Default") | not)'
  must "$1" "the API's origin does not carry x-front-door-key from FrontDoorKey, and nothing else" \
    '.Resources.Distribution.Properties.DistributionConfig.Origins | map(select(.Id == "api")) | length == 1 and .[0].OriginCustomHeaders == [{"HeaderName":"x-front-door-key","HeaderValue":{"Ref":"FrontDoorKey"}}]'
  must "$1" "the UI's origin carries a custom header" \
    '.Resources.Distribution.Properties.DistributionConfig.Origins | map(select(.Id == "ui")) | length == 1 and (.[0] | has("OriginCustomHeaders") | not)'
}
# row 9: the deploy role reads its own distribution's configuration and writes nothing on CloudFront
# shellcheck disable=SC2016 # jq programs, in single quotes
distribution_read_guard() {
  must "$1" "the deploy role does not read its own distribution's configuration, and only that" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action | tostring | contains("cloudfront:")) | {Action, Resource}] == [{"Action":"cloudfront:GetDistributionConfig","Resource":{"Fn::Sub":"arn:${AWS::Partition}:cloudfront::${AWS::AccountId}:distribution/${Distribution}"}}]'
  must "$1" "a CloudFront action of the deploy role writes" \
    '[.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | .Action | if type == "array" then .[] else . end | select(startswith("cloudfront:"))] | all(startswith("cloudfront:Get"))'
}
passes "the API's origin carries the door's key from a NoEcho parameter (row 8)" front_door_guard "$WORK/env.json"
refuses "  a parameter that echoes is refused" "NoEcho string parameter" \
  front_door_guard "$(mut '.Parameters.FrontDoorKey.NoEcho = false')"
refuses "  a parameter with a default is refused" "no default" \
  front_door_guard "$(mut '.Parameters.FrontDoorKey.Default = "0000000000000000000000000000000000000000000000000000000000000000"')"
refuses "  an origin with no header is refused" "does not carry x-front-door-key" \
  front_door_guard "$(mut 'del(.Resources.Distribution.Properties.DistributionConfig.Origins[1].OriginCustomHeaders)')"
refuses "  a header with a literal value is refused" "does not carry x-front-door-key" \
  front_door_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.Origins[1].OriginCustomHeaders[0].HeaderValue = "a-literal"')"
refuses "  the header on the UI's origin is refused" "UI's origin carries" \
  front_door_guard "$(mut '.Resources.Distribution.Properties.DistributionConfig.Origins[0].OriginCustomHeaders = [{"HeaderName":"x-front-door-key","HeaderValue":{"Ref":"FrontDoorKey"}}]')"
passes "the deploy role reads its own distribution and writes nothing on CloudFront (row 9)" distribution_read_guard "$WORK/env.json"
refuses "  a read of every distribution is refused" "read its own distribution" \
  distribution_read_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action == "cloudfront:GetDistributionConfig") | .Resource) = "*"')"
refuses "  an update of the distribution is refused" "read its own distribution" \
  distribution_read_guard "$(mut '(.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement[] | select(.Action == "cloudfront:GetDistributionConfig") | .Action) = ["cloudfront:GetDistributionConfig","cloudfront:UpdateDistribution"]')"
refuses "  no read at all is refused" "read its own distribution" \
  distribution_read_guard "$(mut '.Resources.DeployRole.Properties.Policies[0].PolicyDocument.Statement |= map(select(.Action != "cloudfront:GetDistributionConfig"))')"

# row 10: stack.sh makes the key on a creation and once for a stack without one, keeps it otherwise,
# takes it from a 0600 file for a key run, and never prints it. The wrapper stands in front of the
# stand-in aws above: it keeps the parameters file a change set was made from, and describes the stack
# without the parameter (the default), with it as NoEcho shows it (FDK_HASKEY), or not at all (FDK_NOSTACK,
# a creation). Every key here is made up.
mkdir -p "$E2E/fdkbin"
cat >"$E2E/fdkbin/aws" <<'STANDIN'
#!/bin/bash
a="$*"
case "$a" in
  *create-change-set*) p=${a##*--parameters file://}; cp "${p%% *}" "${FAKE_STATE:?}/params.json" ;;
esac
case "$a" in
  *"describe-stacks --stack-name credo-network"*)
    echo "aws $a" >>"${FAKE_STATE:?}/aws.calls"
    echo '{"Stacks":[{"StackName":"credo-network","StackStatus":"UPDATE_COMPLETE","Outputs":[{"OutputKey":"VpcId","OutputValue":"vpc-test"},{"OutputKey":"VpcCidr","OutputValue":"10.0.0.0/16"}]}]}' ;;
  *"describe-stacks"*)
    if [ -n "${FDK_NOSTACK:-}" ]; then
      echo "aws $a" >>"${FAKE_STATE:?}/aws.calls"
      echo "An error occurred (ValidationError) when calling the DescribeStacks operation: Stack with id ridge does not exist" >&2
      exit 255
    elif [ -n "${FDK_HASKEY:-}" ]; then
      "${FDK_REAL:?}" "$@" | sed 's/"Parameters":\[/&{"ParameterKey":"FrontDoorKey","ParameterValue":"****"},/'
    else
      exec "${FDK_REAL:?}" "$@"
    fi ;;
  *describe-subnets*) echo "aws $a" >>"${FAKE_STATE:?}/aws.calls" ;;
  *"ssm get-parameter"*) echo "aws $a" >>"${FAKE_STATE:?}/aws.calls"; echo ami-test ;;
  *) exec "${FDK_REAL:?}" "$@" ;;
esac
STANDIN
chmod +x "$E2E/fdkbin/aws"
fdk_run() { # <state name> <args...>: stack.sh env ridge --plan in the clone, through the wrapper
  e2e_fresh "$1"
  shift
  RC=0
  (cd "$E2E/stackrepo" && PATH="$E2E/fdkbin:$E2E/stackbin:$PATH" FDK_REAL="$E2E/stackbin/aws" bash ops/stack.sh env ridge --plan "$@") >"$S/out" 2>&1 </dev/null || RC=$?
}
fdk_sent() { jq -r '.[] | select(.ParameterKey == "FrontDoorKey") | .ParameterValue // "(previous)"' "$S/params.json"; }
fdk_seen() { # <key>: how many places a run wrote hold it: the terminal, the log, the aws calls, the parameters shown
  cat "$S/out" "$S/aws.calls" "$OPS_LOG_DIR"/*.log | grep -cF -- "$1" || true
}
fdk_run fdk-old
fdk_key=$(fdk_sent)
check "a stack made before the parameter: a key of 64 hex characters is made once and sent" "0 1" \
  "$RC $(grep -cE '^[0-9a-f]{64}$' <<<"$fdk_key" || true)"
check "  it prints as (not printed), and no log, terminal line or aws call holds it" "1 0" \
  "$(grep -c '^  FrontDoorKey=(not printed)$' "$S/out" || true) $(fdk_seen "$fdk_key")"
check "  and the end-of-run search of the log ran with the key remembered" 1 "$(grep -c '^ok   no key in this log' "$OPS_LOG_DIR"/*.log || true)"
FDK_NOSTACK=1 fdk_run fdk-create
fdk_key=$(fdk_sent)
check "a creation makes a key of its own and sends it" "0 1" "$RC $(grep -cE '^[0-9a-f]{64}$' <<<"$fdk_key" || true)"
check "  and never prints it" "1 0" "$(grep -c '^  FrontDoorKey=(not printed)$' "$S/out" || true) $(fdk_seen "$fdk_key")"
FDK_HASKEY=1 fdk_run fdk-kept
check "a stack that holds the parameter keeps it: the previous value, none made" "0 (previous)" "$RC $(fdk_sent)"
check "  and the terminal still says (not printed)" 1 "$(grep -c '^  FrontDoorKey=(not printed)$' "$S/out" || true)"
fdk_made=$(printf 'ab%.0s' $(seq 1 32))
printf '%s\n' "$fdk_made" >"$E2E/fdk.key"
chmod 600 "$E2E/fdk.key"
FDK_HASKEY=1 FRONT_DOOR_KEY_FILE=$E2E/fdk.key fdk_run fdk-file
check "a key run takes the key from the 0600 file it names, replacing the stack's" "0 $fdk_made" "$RC $(fdk_sent)"
check "  and never prints it" 0 "$(fdk_seen "$fdk_made")"
chmod 644 "$E2E/fdk.key"
FDK_HASKEY=1 FRONT_DOOR_KEY_FILE=$E2E/fdk.key fdk_run fdk-file-open
check "a key file other than 0600 is refused before any change set, without its value" "1 1 0 0" \
  "$RC $(grep -c 'must be 0600' "$S/out" || true) $(grep -c 'create-change-set' "$S/aws.calls" || true) $(fdk_seen "$fdk_made")"
printf 'not-a-key\n' >"$E2E/fdk.key"
chmod 600 "$E2E/fdk.key"
FDK_HASKEY=1 FRONT_DOOR_KEY_FILE=$E2E/fdk.key fdk_run fdk-file-short
check "a key file that holds no 64 hex characters is refused, without its content" "1 1 0 0" \
  "$RC $(grep -c '64 hex characters' "$S/out" || true) $(grep -c 'create-change-set' "$S/aws.calls" || true) $(fdk_seen not-a-key)"

# ---- the key script (docs/plans/2026-11-11-front-door-keys.md, step 5, cases 14 to 16)
echo "== ops/keys.sh replaces each of the four keys in its order and reads the old one back refused (case 14); a key run changes the distribution alone (case 15); no key reaches its log (case 16)"
# The door's two addresses are stand-ins that answer as the chain would: the API's own address answers (404, the
# BFF's) a call carrying a key the function's latest settings hold and refuses (403) any other; the app's address
# answers with the key the distribution sends, so it is refused when the function holds none of it.
cat >"$WORK/door.py" <<'PY'
import json, os, signal, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
signal.alarm(1200)
MODE, POINTER = sys.argv[2], sys.argv[3]
def state():
    return open(POINTER).read().strip()
def function_keys():
    try:
        lines = open(state() + '/envfile.history').read().strip().split('\n')
        return json.loads(lines[-1])['FRONT_DOOR_KEYS'].split(',')
    except Exception:
        return []
def distribution_key():
    try:
        return open(state() + '/door.key').read().strip()
    except Exception:
        return os.environ['FAKE_DKEY']
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        sent = distribution_key() if MODE == 'app' else (self.headers.get('x-front-door-key') or '')
        self.send_response(404 if sent in function_keys() else 403)
        self.send_header('content-length', '0')
        self.end_headers()
# ends by itself after FAKE_DOOR_LIFE seconds, whatever became of the test that started it
if os.environ.get('FAKE_DOOR_LIFE'):
    import threading
    threading.Timer(float(os.environ['FAKE_DOOR_LIFE']), lambda: os._exit(0)).start()
HTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
PY
kapi=$(free_port)
kapp=$(free_port)
python3 -I "$WORK/door.py" "$kapi" api "$WORK/door.state" >/dev/null 2>&1 &
kapi_pid=$!; live "$kapi_pid"
python3 -I "$WORK/door.py" "$kapp" app "$WORK/door.state" >/dev/null 2>&1 &
kapp_pid=$!; live "$kapp_pid"
for _ in $(seq 1 50); do if port_taken "$kapi" && port_taken "$kapp"; then break; fi; sleep 0.1; done
export FAKE_LAYER4=1 FAKE_APP=http://127.0.0.1:$kapp FAKE_API=http://127.0.0.1:$kapi KEYS_LOCAL_PORT
KEYS_LOCAL_PORT=$(free_port)
mkdir -p "$E2E/keysbin"
cp "$E2E/stackbin/gh" "$E2E/keysbin/gh"
chmod +x "$E2E/keysbin/gh"
jq -c '.Changes += [{"Type":"Resource","ResourceChange":{"Action":"Modify","LogicalResourceId":"DeployRole","ResourceType":"AWS::IAM::Role","Replacement":"False","Scope":["Properties"],"Details":[]}}]' \
  "$OPS_DIR/testdata/changeset-door.json" >"$E2E/changeset-door-role.json"
keys_run() { # <state name> <logs name> <args…>: keys.sh ridge <args> in the stack clone, on the state an earlier run of the name left
  local st=$1 lg=$2
  shift 2
  S=$E2E/state-$st
  mkdir -p "$S"
  touch "$S/bff.made" # the BFF's service is on the box already (the deploy makes it)
  export FAKE_STATE=$S OPS_LOG_DIR=$E2E/logs-$st-$lg FAKE_CS=$WORK/server-e2e
  rm -rf "${OPS_LOG_DIR:?}"
  : >"$S/events"
  printf '%s\n' "$S" >"$WORK/door.state"
  RC=0
  (cd "$E2E/stackrepo" && PATH="$E2E/keysbin:$PATH" bash ops/keys.sh ridge "$@") >"$S/out" 2>&1 </dev/null || RC=$?
  if [ "$RC" != 0 ]; then # diagnostic only: a red shows which line of keys.sh ended it
    echo "  keys.sh exit $RC, last lines of its output:"
    tail -n 5 "$S/out" | sed 's/^/    /'
  fi
}
boxkey() { sed -n "s/^$1=//p" "$S/box/$2"; } # <name> <file on the box>
function_var() { tail -n 1 "$S/envfile.history" | jq -r ".$1"; }
events() { tr '\n' ',' <"$S/events" | sed 's/,$//'; }
leaks() { cat "$OPS_LOG_DIR"/*.log "$S/out" | grep -cF -e "$1" -e "$2" || true; } # <old key> <new key>: lines of the log and the terminal that hold either
is_new() { if [[ $2 =~ ^[0-9a-f]{64}$ ]] && [ "$1" != "$2" ]; then echo yes; else echo no; fi; } # <old> <new>

# the BFF's service is made (and registered in the real store) by the deploy, as on ridge
e2e_fresh keys-all
e2e_run app.sh ridge
check "the deploy that makes the BFF's service ends green (the keys run on its state)" 0 "$RC"
printf '%s\n' "$S" >"$WORK/door.state"

old_i=$FAKE_IKEY
keys_run keys-all internal internal
new_i=$(boxkey INTERNAL_ACCESS_KEY keys.env)
check "case 14, internal: the run ends green, and says which key it replaced" "0 1 1" \
  "$RC $(grep -c '^== green' "$S/out" || true) $(grep -c '^replaced the internal key$' "$S/out" || true)"
check "  the new key is 64 hex characters and not the old; the super-admin key is as it was" "yes $FAKE_AKEY" "$(is_new "$old_i" "$new_i") $(boxkey X_SUPER_ADMIN_KEY keys.env)"
check "  its order: the keys file on the box, the store restarted, then the function's copy" "write keys.env,restart,settings 1" "$(events)"
check "  the function holds the new key and the door's key as it was" "$new_i $FAKE_DKEY" "$(function_var INTERNAL_ACCESS_KEY) $(function_var FRONT_DOOR_KEYS)"
check "  and the body encoding as the deploy wrote it, the key run writing it alike (ridge, named off for the run: off)" "off" "$(function_var BODY_ENCODING)"
check "  and the log's address and key as they were: a settings call replaces the whole environment" "http://10.20.30.40:$AUDIT_PORT $FAKE_UKEY" "$(function_var AUDIT_URL) $(function_var AUDIT_KEY)"
check "  the old key is read back refused (401) and the new accepted (200) by the real store" "1 1" \
  "$(grep -c '^ok   the store refuses the old internal key: 401$' "$S/out" || true) $(grep -c '^ok     and accepts the new: 200$' "$S/out" || true)"
check "  the seconds of refused calls and of the store's restart are printed" "1 1" \
  "$(grep -cE '^calls were refused for about [0-9]+ seconds' "$S/out" || true) $(grep -cE '^the store was down for about [0-9]+ seconds' "$S/out" || true)"
check "  and the app's address, through the door, answers a call afterwards (the back end holds the keys it needs)" 1 \
  "$(grep -c "^ok     and the app's address, through the door, answers a call with no key of its own: 404$" "$S/out" || true)"
check "case 16, internal: neither key is in the log or on the terminal, and the log says so" "0 1" "$(leaks "$old_i" "$new_i") $(grep -c '^ok   no key in this log' "$OPS_LOG_DIR"/*.log || true)"

old_a=$FAKE_AKEY
keys_run keys-all admin admin
new_a=$(boxkey X_SUPER_ADMIN_KEY keys.env)
check "case 14, admin: the run ends green, and says which key it replaced" "0 1 1" \
  "$RC $(grep -c '^== green' "$S/out" || true) $(grep -c '^replaced the admin key$' "$S/out" || true)"
check "  the new key is 64 hex characters and not the old; the internal key is as the last run left it" "yes $new_i" "$(is_new "$old_a" "$new_a") $(boxkey INTERNAL_ACCESS_KEY keys.env)"
check "  its order: the keys file on the box, then the store restarted, and the function is not touched" "write keys.env,restart" "$(events)"
check "  the old key is read back refused (401) and the new accepted (404 for a service that is not there, nothing written)" "1 1" \
  "$(grep -c '^ok   the store refuses the old super-admin key: 401$' "$S/out" || true) $(grep -c '^ok     and accepts the new (a service that does not exist: 404, nothing written): 404$' "$S/out" || true)"
check "  and the app's address, through the door, answers a call afterwards (the back end holds the keys it needs)" 1 \
  "$(grep -c "^ok     and the app's address, through the door, answers a call with no key of its own: 404$" "$S/out" || true)"
check "case 16, admin: neither key is in the log or on the terminal, and the log says so" "0 1" "$(leaks "$old_a" "$new_a") $(grep -c '^ok   no key in this log' "$OPS_LOG_DIR"/*.log || true)"

old_s=$FAKE_SKEY
keys_run keys-all service service
new_s=$(boxkey SERVICE_ACCESS_KEY bff.env)
check "case 14, service: the run ends green, and says which key it replaced" "0 1 1" \
  "$RC $(grep -c '^== green' "$S/out" || true) $(grep -c '^replaced the service key$' "$S/out" || true)"
check "  the new key is 64 hex characters and not the old; the service code is as it was; no file waits beside bff.env" "yes bff gone" \
  "$(is_new "$old_s" "$new_s") $(boxkey SERVICE_CODE bff.env) $(file_state "$S/box/bff.env.new")"
check "  its order: the new file beside the old, the store's rekey, the new file in place, then the function's copy" "write bff.env.new,mv bff.env,settings 1" "$(events)"
check "  the function holds the new service key, and the internal key the last run left" "$new_s $new_i" "$(function_var SERVICE_ACCESS_KEY) $(function_var INTERNAL_ACCESS_KEY)"
check "  the old key is read back refused (403) and the new accepted (404 for a record that is not there) by the real store" "1 1 1" \
  "$(grep -c '^ok   the store refuses the old service key: 403$' "$S/out" || true) $(grep -c '^ok     and accepts the new (a record that does not exist: 404): 404$' "$S/out" || true) $(grep -c '^service rekeyed$' "$S/out" || true)"
check "  and the app's address, through the door, answers a call afterwards (the back end holds the keys it needs)" 1 \
  "$(grep -c "^ok     and the app's address, through the door, answers a call with no key of its own: 404$" "$S/out" || true)"
check "  its closing lines say the sign-in waits restarted and the open operator challenges are void" 1 \
  "$(grep -A 2 '^replaced the service key$' "$S/out" | grep -c '^it also restarted every sign-in wait .* every open operator challenge' || true)"
check "case 16, service: neither key is in the log or on the terminal, and the log says so" "0 1" "$(leaks "$old_s" "$new_s") $(grep -c '^ok   no key in this log' "$OPS_LOG_DIR"/*.log || true)"

old_d=$FAKE_DKEY
FAKE_CHANGESET=$OPS_DIR/testdata/changeset-door.json keys_run keys-all door front-door
new_d=$(cat "$S/door.key")
check "case 14, front door: the run ends green (its own verdict and the stack run's), and says which key it replaced" "0 2 1" \
  "$RC $(grep -c '^== green' "$S/out" || true) $(grep -c '^replaced the front-door key$' "$S/out" || true)"
check "  the new key is 64 hex characters and not the old" yes "$(is_new "$old_d" "$new_d")"
check "  its order: the function takes both keys, the change set is executed, the distribution's deploy is waited for, the function takes the new alone" "settings 2,execute,deployed,settings 1" "$(events)"
check "  the both-keys settings held the old key and the new, and the last settings the new alone" "$old_d,$new_d $new_d" \
  "$(tail -n 2 "$S/envfile.history" | head -n 1 | jq -r .FRONT_DOOR_KEYS) $(function_var FRONT_DOOR_KEYS)"
check "  the change set was made with the new key from the key file (a parameter, not a new stack), in the compact form add_param writes" "$new_d yes" \
  "$(jq -r '.[] | select(.ParameterKey == "FrontDoorKey") | .ParameterValue' "$S/params.json") $([ "$(cat "$S/params.json")" = "$(jq -c . "$S/params.json")" ] && echo yes || echo no)"
check "  the old key is read back refused (403) at the API's own address, the new answered (404), and the app answers through the door" "1 1 1" \
  "$(grep -c "^ok   the API's own address refuses the old door key: 403$" "$S/out" || true) $(grep -c '^ok     and answers a call with the new one (a client that does not exist: 404): 404$' "$S/out" || true) $(grep -c "^ok     and the app's address, through the door, answers a call with no key of its own: 404$" "$S/out" || true)"
check "  the key run opened no box for the stack and wrote nothing to GitHub" "0" "$(grep -c 'secret set' "$S/gh.calls" || true)"
check "case 16, front door: neither key is in the logs (this run's and the stack run's) or on the terminal, and each log says so" "0 2" "$(leaks "$old_d" "$new_d") $(cat "$OPS_LOG_DIR"/*.log | grep -c '^ok   no key in this log' || true)"

# case 15: a key run's change set that touches anything but the distribution is refused before it runs
e2e_fresh keys-refused
e2e_run app.sh ridge # the BFF's service is registered, as on ridge, which the run's first reads need
FAKE_CHANGESET=$E2E/changeset-door-role.json keys_run keys-refused door front-door
check "case 15: a change set that also modifies the deploy role is refused before it is executed" "1 1 1 1" \
  "$RC $(grep -c '^REFUSED: a key run changes the distribution alone' "$S/out" || true) $(grep -c '^  DeployRole (AWS::IAM::Role): Modify$' "$S/out" || true) $(grep -c "the stack's key run did not finish" "$S/out" || true)"
check "  nothing was executed, the distribution sends the key it did, and the function took both keys and no more" "gone settings 2" \
  "$(file_state "$S/door.key") $(events)"
key15=$(printf 'cd%.0s' $(seq 1 32))
printf '%s\n' "$key15" >"$E2E/kr.key"
chmod 600 "$E2E/kr.key"
FRONT_DOOR_KEY_FILE=$E2E/kr.key FAKE_CHANGESET=$E2E/changeset-door-role.json stack_run key-stack-refused
check "  stack.sh itself, given a key file, refuses it before execute-change-set is called" "1 0 1" \
  "$RC $(grep -c 'execute-change-set' "$S/aws.calls" || true) $(grep -c '^REFUSED: a key run changes the distribution alone' "$S/out" || true)"
jq -c '.Changes[0].ResourceChange.Details += [{"Target":{"Attribute":"Properties","Name":"DistributionConfig","RequiresRecreation":"Never"},"Evaluation":"Static","ChangeSource":"DirectModification"}]' \
  "$OPS_DIR/testdata/changeset-door.json" >"$E2E/changeset-door-extra.json"
FRONT_DOOR_KEY_FILE=$E2E/kr.key FAKE_CHANGESET=$E2E/changeset-door-extra.json stack_run key-stack-extra
check "  a change set that also changes the distribution for another cause than the key is refused before execute-change-set is called" "1 0 1 1" \
  "$RC $(grep -c 'execute-change-set' "$S/aws.calls" || true) $(grep -c '^REFUSED: a key run changes the distribution alone' "$S/out" || true) $(grep -c '^  Distribution (AWS::CloudFront::Distribution): Modify$' "$S/out" || true)"
check "  and its refusal prints every detail with its source and cause (the key's two, and the extra), no parameter value" "1 1 1 0" \
  "$(grep -c '^      Properties DistributionConfig requires-recreation=Never evaluation=Dynamic source=DirectModification cause=-$' "$S/out" || true) $(grep -c '^      Properties DistributionConfig requires-recreation=Never evaluation=Static source=ParameterReference cause=FrontDoorKey$' "$S/out" || true) $(grep -c '^      Properties DistributionConfig requires-recreation=Never evaluation=Static source=DirectModification cause=-$' "$S/out" || true) $(grep -cF "$key15" "$S/out" || true)"
# The documented shape (ops/testdata/changeset-door.json, built as the user guide's "Modifying an input parameter value" shows it,
# docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-changesets-samples.html: a Dynamic
# DirectModification detail with no cause, and a Static ParameterReference one naming the parameter, over one Target) is
# accepted above; a distribution change that shape does not explain is refused: another parameter, a Dynamic
# detail whose Static partner names another Target, and a Modify with no detail at all.
jq -c '.Changes[0].ResourceChange.Details[1].CausingEntity = "SubjectPrefix"' "$OPS_DIR/testdata/changeset-door.json" >"$E2E/changeset-door-param.json"
jq -c '.Changes[0].ResourceChange.Details[1].Target.Name = "Origins"' "$OPS_DIR/testdata/changeset-door.json" >"$E2E/changeset-door-orphan.json"
jq -c '.Changes[0].ResourceChange.Details = []' "$OPS_DIR/testdata/changeset-door.json" >"$E2E/changeset-door-empty.json"
for variant in param orphan empty; do
  FRONT_DOOR_KEY_FILE=$E2E/kr.key FAKE_CHANGESET=$E2E/changeset-door-$variant.json stack_run key-stack-$variant
  check "  a distribution change the documented shape does not explain ($variant) is refused before execute-change-set" "1 0 1" \
    "$RC $(grep -c 'execute-change-set' "$S/aws.calls" || true) $(grep -c '^REFUSED: a key run changes the distribution alone' "$S/out" || true)"
done
FAKE_CHANGESET=$E2E/changeset-door-role.json stack_run key-stack-plain --plan
check "  and the same change set without a key file is not that run's to refuse" "0 0" \
  "$RC $(grep -c 'REFUSED' "$S/out" || true)"
FRONT_DOOR_KEY_FILE=$E2E/kr.key FAKE_CHANGESET=$OPS_DIR/testdata/changeset-door.json stack_run key-stack-door --plan
check "  a change set of the distribution alone passes, and the key is not printed" "0 1 0" \
  "$RC $(grep -c '^ok   the key run changes the distribution alone' "$S/out" || true) $(cat "$S/out" "$OPS_LOG_DIR"/*.log | grep -cF "$key15" || true)"

# a service run whose last move fails stops saying what it left and what mends it (the state a stop leaves)
e2e_fresh keys-stopped
e2e_run app.sh ridge
FAKE_MV_FAIL=1 keys_run keys-stopped stopped service
check "a service run whose mv of bff.env fails stops red, and says the store holds the new key, the box the old, and the mending mv and app.sh" "1 1 1 1 1" \
  "$RC $(grep -c '^STOPPED: the store holds the new service key while the box.s bff.env and the function hold the old' "$S/out" || true) $(grep -c 'sudo mv -f /etc/c-storage/bff.env.new /etc/c-storage/bff.env, then run ops/app.sh ridge' "$S/out" || true) $(grep -c '^STOPPED: ' "$OPS_LOG_DIR"/*.log || true) $(grep -c '^write bff.env.new$' "$S/events" || true)"
# a store that refuses the service key the box holds is found before a second run changes anything
e2e_fresh keys-half
e2e_run app.sh ridge
mkdir -p "$S/box"
printf 'SERVICE_CODE=bff\nSERVICE_ACCESS_KEY=%s\n' "$(printf 'ef%.0s' $(seq 1 32))" >"$S/box/bff.env"
keys_run keys-half half internal
check "an internal run finds the store refusing the service key the box holds: nothing is changed, and it says what to do" "1 1 [] 0" \
  "$RC $(grep -c 'the store refuses the service key the box.s bff.env holds: nothing was changed' "$S/out" || true) [$(events)] $(grep -c '^STOPPED: ' "$S/out" || true)"

# a box without the log's key file (the release's log half stopped before it made the key) is found before a run changes anything
e2e_fresh keys-noaudit
e2e_run app.sh ridge
FAKE_NO_AUDIT_KEY=1 keys_run keys-noaudit noaudit internal
check "an internal run on a box without the log's key is refused before anything changes: nothing written, no restart, no settings, no STOPPED line" "1 1 [] 0" \
  "$RC $(grep -c 'the box holds no /etc/audit-backbone/keys.env' "$S/out" || true) [$(events)] $(grep -c '^STOPPED: ' "$S/out" || true)"

# the store does not know the BFF's service: the rekey is refused, and nothing is left or changed
e2e_fresh keys-unregistered
keys_run keys-unregistered unreg service
check "the store holds no BFF service: the run stops, the waiting file is removed, no file is moved and the function is not touched" "1 1 rm bff.env.new" \
  "$RC $(grep -c 'the store did not replace the BFF.s service key' "$S/out" || true) $(events | sed 's/^write bff.env.new,//')"
check "  and no file was put over bff.env" gone "$(file_state "$S/box/bff.env")"

# the refusals before any act
e2e_fresh keys-usage
rc=0
out=$(bash "$OPS_DIR/keys.sh" 2>&1) || rc=$?
check "keys.sh with no argument prints its usage and exits 2" "2 usage: ops/keys.sh <env> front-door|internal|admin|service" "$rc $out"
rc=0
out=$(bash "$OPS_DIR/keys.sh" ridge nonsense 2>&1) || rc=$?
check "  and so does a key it does not know" "2 usage: ops/keys.sh <env> front-door|internal|admin|service" "$rc $out"
e2e_fresh keys-job
GITHUB_ACTIONS=true keys_run keys-job job internal
check "keys.sh in a job is refused before any aws call or ssh" "1 1 gone gone" \
  "$RC $(grep -c 'is run by a person at a terminal, never by a job' "$S/out" || true) $(file_state "$S/aws.calls") $(file_state "$S/ssh.calls")"

kill "$kapi_pid" "$kapp_pid" 2>/dev/null || true
unset KEYS_LOCAL_PORT

# a text guard: no key-holding variable is an argument of jq (--arg), aws, curl, ssh, box or add_param in the three
# scripts that hold keys (an external command's argument list is readable by any user's ps while it runs); an
# assignment in front of a command (NAME=$KEY cmd) is the environment, not an argument
key_arg_lines() { # <file>…: the lines that put a key-holding variable in a command's arguments
  local f
  for f in "$@"; do
    sed -e 's/^[[:space:]]*#.*//' -e 's/[A-Za-z_][A-Za-z_]*=\$[{(]*[A-Za-z_]*[})]*//g' "$f" |
      grep -nE '(--arg|--argjson|add_param|curl|aws|ssh|box|jq)[ ].*\$\{?(NEW|OLD|INTERNAL_KEY|ADMIN_KEY|SERVICE_ACCESS_KEY|FRONT_DOOR_KEY|key)\b' || true
  done
}
# shellcheck disable=SC2016 # the control's literal text
printf '%s\n' '  PARAMS=$(jq -c --arg v "$key" ". + [\$v]" <<<"$PARAMS")' 'KEY=$NEW aws x' >"$WORK/key-arg-control.sh"
check "no key-holding variable is an argument of a command in keys.sh, stack.sh, app.sh or plain-key.sh" 0 "$(key_arg_lines "$OPS_DIR/keys.sh" "$OPS_DIR/stack.sh" "$OPS_DIR/app.sh" "$OPS_DIR/plain-key.sh" | wc -l | tr -d ' ')"
check "  and the guard sees a key in jq's --arg, and not one in an assignment in front of a command (a planted control)" 1 "$(key_arg_lines "$WORK/key-arg-control.sh" | wc -l | tr -d ' ')"

unset FAKE_LAYER4 APP_LOCAL_PORT APP_BUNDLE APP_UI_DIR

echo "== the walks page's deploy: the folder's digest, the newest deploy (walks.yml reads them)"
# refuses_quiet <name> <text the refusal names> <command...>: refuses, and what the command says
# (standard output and error) names no address, no sign-in host and no dashboard link
refuses_quiet() {
  local name=$1 text=$2 out rc=0
  shift 2
  out=$( ("$@") 2>&1 ) || rc=$?
  if [ "$rc" = 1 ] && grep -qF -- "$text" <<<"$out" && ! grep -qE -- 'cloudflareaccess\.com|dash\.cloudflare\.com|://|pages\.dev|127\.0\.0\.1' <<<"$out"; then
    echo "  ok   $name"
  else
    echo "  FAIL $name: wanted a refusal naming '$text' and no address, got exit $rc: $out"
    fail=1
  fi
}

DIGEST=$OPS_DIR/walks-digest.sh
mkdir "$WORK/page"
printf 'one' >"$WORK/page/index.html"
printf 'two!' >"$WORK/page/walks.json"
check "a folder's files are listed by name, each with its SHA-256 and bytes" \
  "7692c3ad3540bb803c020b3aee66cd8887123234ea0c6e7143c0add73ff431ed  3  index.html
a97b629a5b1da759586c3353a9bc284bf673970d8eca56e11e556b715c329614  4  walks.json" \
  "$(bash "$DIGEST" "$WORK/page")"
sum=$(bash "$DIGEST" --sum "$WORK/page")
check "the same files give the same sum" "$sum" "$(bash "$DIGEST" --sum "$WORK/page")"
printf 'twO!' >"$WORK/page/walks.json"
check "a file changed by one byte gives another sum" 1 "$([ "$sum" != "$(bash "$DIGEST" --sum "$WORK/page")" ] && echo 1 || echo 0)"
printf 'two!' >"$WORK/page/walks.json"
printf 'x' >"$WORK/page/extra.txt"
check "a file added gives another sum" 1 "$([ "$sum" != "$(bash "$DIGEST" --sum "$WORK/page")" ] && echo 1 || echo 0)"

SERVED=$OPS_DIR/walks-served.sh
commit=0123456789abcdef0123456789abcdef01234567
deploy() { # <environment> <commit's first seven> <address>
  jq -nc --arg e "$1" --arg s "$2" --arg d "$3" \
    '{Id: "id", Environment: $e, Branch: "main", Source: $s, Deployment: $d, Status: "ok", Build: "https://dash.cloudflare.com/ACCOUNT/pages/view/p/id"}'
}
served() { jq -s . | bash "$SERVED" "$commit" 2>&1; }
check "the newest production deploy that carries the commit gives its address, and nothing else" \
  "https://abc.p.pages.dev" "$({ deploy Production 0123456 https://abc.p.pages.dev; deploy Production 7654321 https://old.p.pages.dev; } | served)"
check "  a newer preview of another commit is passed over" \
  "https://abc.p.pages.dev" "$({ deploy Preview 7654321 https://pre.p.pages.dev; deploy Production 0123456 https://abc.p.pages.dev; } | served)"
refuses_quiet "a newest production deploy of another commit is refused, naming both" "carries commit 7654321, not 0123456" \
  bash -c "{ $(declare -f deploy); deploy Production 7654321 https://x.p.pages.dev; deploy Production 0123456 https://old.p.pages.dev; } | jq -s . | bash '$SERVED' '$commit'"
refuses_quiet "a project with no production deploy is refused" "no production deploy" \
  bash -c "{ $(declare -f deploy); deploy Preview 0123456 https://x.p.pages.dev; } | jq -s . | bash '$SERVED' '$commit'"
refuses_quiet "a deploy's commit too short to match is refused" "too short" \
  bash -c "{ $(declare -f deploy); deploy Production 0123 https://x.p.pages.dev; } | jq -s . | bash '$SERVED' '$commit'"

echo "== ops/full-run.sh's run lock, on a stand-in worktree and a stand-in walk/run.sh (nothing real is run)"
FR=$OPS_DIR/full-run.sh
FRW=$WORK/fr
mkdir -p "$FRW/nvm/versions/node/v0.0.1/bin" "$FRW/tree/walk/specs/x-snapshots" "$FRW/logs" "$FRW/pics" "$FRW/bin"
# the stand-in pnpm: records "<cwd> <arguments>"; PNPM_RED names a package whose check ends 1; PNPM_SLEEP holds it
cat >"$FRW/bin/pnpm" <<'STUB'
#!/bin/sh
echo "$(basename "$PWD") $*" >>"$PNPM_CALLS"
[ -z "${PNPM_PIDS:-}" ] || echo "$$ $PPID" >"$PNPM_PIDS"
[ -z "${PNPM_SLEEP:-}" ] || sleep "$PNPM_SLEEP"
case "$*" in *"@credo/${PNPM_RED:-none} "*) echo "stand-in: red"; exit 1 ;; esac
echo "stand-in: green"
STUB
chmod +x "$FRW/bin/pnpm"
printf '#!/bin/sh\necho v0.0.1\n' >"$FRW/nvm/versions/node/v0.0.1/bin/node"
chmod +x "$FRW/nvm/versions/node/v0.0.1/bin/node"
: >"$FRW/tree/walk/specs/x-snapshots/.keep"
cat >"$FRW/tree/walk/run.sh" <<'STUB'
#!/bin/bash
# the stand-in: records that it ran; STUB_SLEEP holds it; STUB_RED ends run 1 red
echo "ran $*" >>"$STUB_RAN"
[ -z "${STUB_SLEEP:-}" ] || { echo $$ >"$STUB_PID"; exec sleep 30; }
case " $* " in
  *" --bytes "*)
    echo "compare x: 0 raw, 0 byte, 0 moved, 0 new, 0 without a counterpart, 0 unreadable"
    ;;
  *)
    [ -z "${STUB_RED:-}" ] || { echo "== verdict: red: stand-in"; exit 1; }
    echo "  pictures and results in $STUB_PICS"
    [ -z "${STUB_EXTRA:-}" ] || printf '%s\n' "$STUB_EXTRA"
    ;;
esac
echo "== verdict: green"
echo "== done"
STUB
git -C "$FRW/tree" init -q -b piece
git -C "$FRW/tree" add -A
git -C "$FRW/tree" -c user.name=t -c user.email=t@t -c commit.gpgsign=false commit -q -m stand-in
FRLOCK=$FRW/.full-run-lock
fr() { # <args…>: the full run on the stand-ins, its text in $FRW/out, its exit in $FR_RC
  FR_RC=0
  PATH="$FRW/bin:$PATH" PNPM_CALLS=$FRW/pnpmcalls NVM_DIR=$FRW/nvm OPS_LOG_DIR=$FRW/logs STUB_RAN=$FRW/ran STUB_PICS=$FRW/pics STUB_PID=$FRW/stubpid \
    bash "$FR" --worktree "$FRW/tree" --branch piece --walks a,b --node v0.0.1 --lock "$FRW/gate-lock" \
    --run-lock "$FRLOCK" --stem frtest "$@" >"$FRW/out" 2>&1 || FR_RC=$?
}
mkdir "$FRLOCK"
printf 'pid 4242 started 2026-01-02 03:04:05 +0000 for a,b\n' >"$FRLOCK/owner"
rm -f "$FRW/ran"
fr
check "a full run started while another holds the run lock is refused, exit 2" 2 "$FR_RC"
check "  the refusal names the owner" 1 "$(grep -c 'pid 4242 started 2026-01-02 03:04:05' "$FRW/out" || true)"
check "  and the command that clears it, which it never runs itself" 1 "$(grep -c "rm -rf '$FRLOCK'" "$FRW/out" || true)"
check "  nothing was run" none "$([ -e "$FRW/ran" ] && echo ran || echo none)"
check "  and the other's lock is as it was" "pid 4242 started 2026-01-02 03:04:05 +0000 for a,b" "$(cat "$FRLOCK/owner")"
rm -rf "$FRLOCK"
fr
check "a full run with no lock goes green, exit 0" 0 "$FR_RC"
check "  and its steps are numbered of five" 1 "$(grep -c '^== 5/5 the verdict' "$FRW/out" || true)"
check "  and the run lock is gone after it" gone "$([ -e "$FRLOCK" ] && echo there || echo gone)"
check "  both runs ran" 2 "$(cat "$FRW/ran" 2>/dev/null | wc -l | tr -d ' ')"
rm -f "$FRW/ran"
STUB_RED=1 fr
check "a red run 1 ends red, exit 1" 1 "$FR_RC"
check "  and the run lock is gone after it" gone "$([ -e "$FRLOCK" ] && echo there || echo gone)"
rm -f "$FRW/ran" "$FRW/stubpid"
fr_bg() {
  PATH="$FRW/bin:$PATH" PNPM_CALLS=$FRW/pnpmcalls NVM_DIR=$FRW/nvm OPS_LOG_DIR=$FRW/logs STUB_RAN=$FRW/ran STUB_PICS=$FRW/pics STUB_PID=$FRW/stubpid STUB_SLEEP=1 \
    bash "$FR" --worktree "$FRW/tree" --branch piece --walks a,b --node v0.0.1 --lock "$FRW/gate-lock" \
    --run-lock "$FRLOCK" --stem frtest >"$FRW/out" 2>&1 &
  FRPID=$!; live "$FRPID"
}
fr_bg
for _ in $(seq 1 100); do
  [ -s "$FRW/stubpid" ] && [ -s "$FRLOCK/owner" ] && break
  sleep 0.1
done
check "while it runs, the run lock names its owner's pid" 1 "$(grep -c '^pid [0-9][0-9]* started ' "$FRLOCK/owner" || true)"
holder=$(sed -n 's/^pid \([0-9]*\) .*/\1/p' "$FRLOCK/owner")
kill -TERM "$holder" "$(cat "$FRW/stubpid")" 2>/dev/null || true
FR_RC=0
wait "$FRPID" || FR_RC=$?
check "an interrupted run ends 130" 130 "$FR_RC"
check "  and the run lock is gone after it" gone "$([ -e "$FRLOCK" ] && echo there || echo gone)"
rm -f "$FRW/ran"
fr --check
check "--check passes, exit 0" 0 "$FR_RC"
check "  takes no run lock" gone "$([ -e "$FRLOCK" ] && echo there || echo gone)"
check "  and runs nothing" none "$([ -e "$FRW/ran" ] && echo ran || echo none)"
mkdir "$FRW/gate-lock"
fr
check "a held gate lock refuses a run, exit 2" 2 "$FR_RC"
check "  naming the gate lock" 1 "$(grep -c 'the gate lock .* is held' "$FRW/out" || true)"
check "  and the run lock was never taken" gone "$([ -e "$FRLOCK" ] && echo there || echo gone)"
mkdir "$FRLOCK"
printf 'pid 4242 started x for a,b\n' >"$FRLOCK/owner"
fr
check "with both held, the gate lock refuses first" 1 "$(grep -c 'the gate lock .* is held' "$FRW/out" || true)"
check "  and the other's run lock is left as it was" 1 "$(grep -c '^pid 4242' "$FRLOCK/owner" || true)"
rm -rf "$FRLOCK"
# a gate lock whose owner's pid is GATE_HOLDER is the caller's: the refusal does not fire, the full run goes on
printf 'pid=4242 id=0a1b2c3d started=T epoch=1 script=/x/one-off.sh log=none\n' >"$FRW/gate-lock/owner"
GATE_HOLDER=4242 fr --check
check "a gate lock held by the caller (GATE_HOLDER is the owner's pid) does not refuse, exit 0" 0 "$FR_RC"
check "  and the log says whose it is" 1 "$(grep -c 'the gate lock .* is held by the calling run (pid 4242)' "$FRW/out" || true)"
GATE_HOLDER=4243 fr --check
check "a GATE_HOLDER that is not the owner's pid still refuses, exit 2" 2 "$FR_RC"
rm -f "$FRW/gate-lock/owner"
rmdir "$FRW/gate-lock"

# row 4: the verdict names what moved, what is new, and each named screen that moved nothing, read from the
# compare lines; --moved only asked (s1,s2,s3,s4,s5), and the counts still decide the exit
EXTRA='compare full-1 to the bases: a: 4 pictures, 2 moved, 1 new, 0 without a counterpart, 0 unreadable
  moved s1-en-1280.png: 5 px, shade 255, box 1,1 to 2,2 (named)
  moved s1-vi-390.png: 5 px, shade 255, box 1,1 to 2,2 (named)
  new s2-en-390.png
  named, not moved: s3
  named, no such screen: s4
result: green
compare full-1 to the bases: b: 2 pictures, 0 moved, 0 new, 0 without a counterpart, 0 unreadable
  named, not moved: s5
  named, no such screen: s4
result: green'
STUB_EXTRA=$EXTRA fr --moved s1,s2,s3,s4,s5
check "the verdict names the screen that moved" 1 "$(grep -c '^== verdict: green: .*moved 1 screen (s1)' "$FRW/out" || true)"
check "  the screen that is new" 1 "$(grep -c '^== verdict: green: .*new 1 screen (s2)' "$FRW/out" || true)"
check "  and the named screens that moved nothing, not the ones that do not exist" 1 \
  "$(grep -c '^== verdict: green: .*named but not moved 2 screens (s3, s5)' "$FRW/out" || true)"
check "  and an asked screen that is in no walk is said, not left to a diff" 1 "$(grep -c '^== verdict: green: .*asked but in no walk 1 screen (s4)' "$FRW/out" || true)"
check "  and the run still ends green on its counts, exit 0" 0 "$FR_RC"
fr --moved s1,s2
check "with nothing seen, the verdict says none for each" 1 "$(grep -c '^== verdict: green: .*moved none, new none, named but not moved none' "$FRW/out" || true)"

# The walk and visual package checks (the walk-speed campaign, piece 1): skipped when the code tree is in the record of
# green whole gates, run first otherwise, a red one refusing run 1. The stand-in pnpm records its calls.
FRSNAP=$FRW/tree/walk/specs/x-snapshots
fr_commit() { git -C "$FRW/tree" -c user.name=t -c user.email=t@t -c commit.gpgsign=false commit -q -a -m "$1"; }
fr_calls() { if [ -e "$FRW/pnpmcalls" ]; then wc -l <"$FRW/pnpmcalls" | tr -d ' '; else echo 0; fi; }
fr_record() { printf '%s abc1234 2026-01-02 03:04:05 +0000\n' "$(code_tree_id "$FRW/tree")" >"$FRW/logs/gated-trees.txt"; }
rm -f "$FRW/pnpmcalls" "$FRW/ran" "$FRW/logs/gated-trees.txt"
fr
check "with no record, the run goes green, exit 0" 0 "$FR_RC"
check "  and both package checks ran, the walk's first, in the worktree" "tree --filter @credo/walk check
tree --filter @credo/visual check" "$(cat "$FRW/pnpmcalls")"
check "  and the line says why they ran" 1 "$(grep -c 'run: no record of a green whole gate' "$FRW/out" || true)"
check "  and each check names how long it may wait and until when" 2 "$(grep -c 'check: may take up to 30 minutes, until [0-9:]* ([0-9:]* now)' "$FRW/out" || true)"
check "  and the run's own steps are numbered 2/5 for the checks and 3/5 for run 1" 2 "$(grep -c '^== [23]/5 ' "$FRW/out" || true)"
rm -f "$FRW/pnpmcalls" "$FRW/ran"
fr_record
fr
check "a tree whose code tree is recorded goes green, exit 0" 0 "$FR_RC"
check "  with no package check run" 0 "$(fr_calls)"
check "  one line says they were skipped, naming the gate's commit and time" 1 "$(grep -c 'skipped: the whole gate was green on this code tree: abc1234 2026-01-02 03:04:05' "$FRW/out" || true)"
check "  and both walk runs ran" 2 "$(wc -l <"$FRW/ran" | tr -d ' ')"
rm -f "$FRW/pnpmcalls" "$FRW/ran"
fr --check
check "--check says the checks are skipped, and runs nothing" "0 0" "$(fr_calls) $([ -e "$FRW/ran" ] && echo 1 || echo 0)"
check "  naming the gate's commit" 1 "$(grep -c 'checks: skipped, the whole gate was green on this code tree: abc1234' "$FRW/out" || true)"
# a bases commit (only pictures) keeps the code tree; one other file changes it
printf 'moved\n' >"$FRSNAP/a.png"
git -C "$FRW/tree" add -A
fr_commit bases
fr --check
check "a commit of base pictures alone leaves the checks skipped" 1 "$(grep -c 'checks: skipped' "$FRW/out" || true)"
printf '# a change\n' >>"$FRW/tree/walk/run.sh"
fr_commit "one file"
fr --check
check "--check says the checks would run when one other file changed" 1 "$(grep -c 'checks: run first, this code tree is not in the record' "$FRW/out" || true)"
rm -f "$FRW/pnpmcalls" "$FRW/ran"
fr
check "a run on a tree with one file changed since the record runs both checks" "0 2" "$FR_RC $(fr_calls)"
rm -f "$FRW/logs/gated-trees.txt"
printf 'not a record\n' >"$FRW/logs/gated-trees.txt"
rm -f "$FRW/pnpmcalls" "$FRW/ran"
fr
check "a record that holds other trees only runs both checks" "0 2" "$FR_RC $(fr_calls)"
# the script is called from another worktree's copy (ops/README.md): the record is read for --worktree's tree, never the caller's
printf '%s abc1234 2026-01-02 03:04:05 +0000\n' "$(code_tree_id "$REPO_DIR")" >"$FRW/logs/gated-trees.txt"
rm -f "$FRW/pnpmcalls" "$FRW/ran"
fr
check "a record that holds the tree the script was called from, not the worktree's, runs both checks" "0 2" "$FR_RC $(fr_calls)"
fr --check
check "  and --check says the checks would run, naming no record" 1 "$(grep -c 'checks: run first, this code tree is not in the record' "$FRW/out" || true)"
rm -f "$FRW/logs/gated-trees.txt"
mkdir "$FRW/logs/gated-trees.txt"
rm -f "$FRW/pnpmcalls" "$FRW/ran"
fr
check "an unreadable record (a folder) runs both checks" "0 2" "$FR_RC $(fr_calls)"
rmdir "$FRW/logs/gated-trees.txt"
fr_record
printf 'dirty\n' >"$FRW/tree/walk/untracked.txt"
rm -f "$FRW/pnpmcalls"
fr
check "a dirty tree is refused before any check, exit 2" "2 0" "$FR_RC $(fr_calls)"
rm -f "$FRW/tree/walk/untracked.txt"
# a red check refuses run 1, takes no run lock it keeps, and the other check still runs
rm -f "$FRW/logs/gated-trees.txt" "$FRW/pnpmcalls" "$FRW/ran"
PNPM_RED=walk fr
check "a red walk check ends the run red, exit 1" 1 "$FR_RC"
check "  the visual check still ran (both verdicts are read)" 2 "$(fr_calls)"
check "  run 1 was never started" none "$([ -e "$FRW/ran" ] && echo ran || echo none)"
check "  the verdict names the package and its exit" 1 "$(grep -c '^== verdict: red: @credo/walk check exit 1 (its text: ' "$FRW/out" || true)"
check "  and the run lock is gone" gone "$([ -e "$FRLOCK" ] && echo there || echo gone)"
rm -f "$FRW/pnpmcalls"
PNPM_RED=visual fr
check "a red visual check alone also ends the run red, exit 1" 1 "$FR_RC"
check "  naming the visual package" 1 "$(grep -c '^== verdict: red: @credo/visual check exit 1' "$FRW/out" || true)"
# a lock held by another run is refused before the checks, which take minutes
mkdir "$FRLOCK"
printf 'pid 4242 started T for a,b\n' >"$FRLOCK/owner"
rm -f "$FRW/pnpmcalls"
fr
check "another run's lock is refused before any check runs" "2 0" "$FR_RC $(fr_calls)"
rm -rf "$FRLOCK"
# a check that takes a while beats, and an interrupt during it ends 130 with the lock never held and the check stopped
rm -f "$FRW/pnpmcalls" "$FRW/ran"
PNPM_SLEEP=3 FULL_RUN_BEAT=1 fr
check "a slow check goes green, exit 0" 0 "$FR_RC"
check "  and a line says it is still running, each beat" 1 "$([ "$(grep -c 'check still running: [0-9]*s' "$FRW/out" || true)" -ge 2 ] && echo 1 || echo 0)"
rm -f "$FRW/pnpmcalls" "$FRW/ran" "$FRW/pnpmpids"
(
  PATH="$FRW/bin:$PATH" PNPM_CALLS=$FRW/pnpmcalls PNPM_PIDS=$FRW/pnpmpids PNPM_SLEEP=30 NVM_DIR=$FRW/nvm OPS_LOG_DIR=$FRW/logs STUB_RAN=$FRW/ran STUB_PICS=$FRW/pics \
    bash "$FR" --worktree "$FRW/tree" --branch piece --walks a,b --node v0.0.1 --lock "$FRW/gate-lock" \
    --run-lock "$FRLOCK" --stem frtest >"$FRW/out" 2>&1
) &
FRPID=$!; live "$FRPID"
for _ in $(seq 1 100); do
  [ -s "$FRW/pnpmpids" ] && break
  sleep 0.1
done
read -r FRCHECK FRMAIN <"$FRW/pnpmpids"
kill -TERM "$FRMAIN"
FR_RC=0
wait "$FRPID" || FR_RC=$?
check "an interrupt during a check ends 130" 130 "$FR_RC"
check "  and no run was started" none "$([ -e "$FRW/ran" ] && echo ran || echo none)"
sleep 0.3
check "  and the stand-in check was stopped, not left to outlive the run" gone "$(kill -0 "$FRCHECK" 2>/dev/null && echo alive || echo gone)"
rm -f "$FRW/logs/gated-trees.txt"

# ---- ops/gate.sh (docs/plans/2026-11-09-one-gate-command.md, cases 1 to 13 and the three that step 2 to 4 added)
# pnpm and uptime are stand-ins on PATH: pnpm logs its arguments to GATE_CALLS and exits 1 when they hold GATE_FAIL,
# uptime prints a file. The gate's lock, log folder and polling are the overrides its own header names, so no run
# touches the real .gate-lock or logs/, and none waits more than a couple of seconds.
echo "== ops/gate.sh (the five steps, the lock, the skips)"
GW=$WORK/gate
mkdir -p "$GW/bin"
cat >"$GW/bin/pnpm" <<'STUB'
#!/bin/sh
echo "$*" >>"$GATE_CALLS"
echo "$*|${NODE_OPTIONS:-}" >>"$GATE_CALLS.node"
[ -z "${GATE_OWNER_SEEN:-}" ] || [ -s "$GATE_OWNER_SEEN" ] || cat "$GATE_LOCK/owner" >"$GATE_OWNER_SEEN" 2>/dev/null
[ -z "${GATE_SLOW:-}" ] || sleep "$GATE_SLOW"
[ -z "${GATE_HIGH_AT:-}" ] || case "$*" in *"run typecheck"*) cp "$GATE_HIGH_AT" "$GATE_UPTIME_FILE" ;; esac
if [ -n "${GATE_FAIL:-}" ]; then
  case "$*" in *"$GATE_FAIL"*) exit 1 ;; esac
fi
exit 0
STUB
cat >"$GW/bin/uptime" <<'STUB'
#!/bin/sh
cat "$GATE_UPTIME_FILE"
STUB
chmod +x "$GW/bin/pnpm" "$GW/bin/uptime"
echo "14:00  up 1 day,  2:00, 3 users,  load averages: 1.00 1.00 1.00" >"$GW/load-ok"
echo "14:00  up 1 day,  2:00, 3 users,  load averages: 9.50 9.00 9.00" >"$GW/load-high"
echo "garbage" >"$GW/load-bad"
# a live holder (a sleep this section started, ended at its end) and a dead one (a process started and ended here)
sleep 600 &
GLIVE=$!; live "$GLIVE"
sleep 0 &
GDEAD=$!; live "$GDEAD"
wait "$GDEAD" || true
# a stand-in ps (the sandbox this is written in refuses ps): "ps -ww -p <pid> -o command=" prints $GW/psdir/<pid>, or nothing
mkdir -p "$GW/psdir"
cat >"$GW/bin/ps" <<'STUB'
#!/bin/sh
while [ $# -gt 0 ]; do
  case "$1" in -p) pid=$2; shift ;; esac
  shift
done
cat "$GATE_PSDIR/$pid" 2>/dev/null
STUB
chmod +x "$GW/bin/ps"
echo "sleep 600" >"$GW/psdir/$GLIVE"
GN=0 GRC=0 GOUT='' GLOG='' GCALLS=''
# gate_run [VAR=value ...] -- <gate.sh arguments>: sets GRC, GOUT (the terminal), GLOG (the log), GCALLS (pnpm's calls)
gate_run() {
  local envs=()
  while [ "$1" != -- ]; do
    envs+=("$1")
    shift
  done
  shift
  GN=$((GN + 1))
  GCALLS=$GW/calls-$GN
  GOUT=$GW/out-$GN
  : >"$GCALLS"
  GRC=0
  env -u CI -u GATE_HOLDER PATH="$GW/bin:$BASE_PATH" OPS_LOG_DIR="$GW/logs-$GN" GATE_CALLS="$GCALLS" GATE_LOCK="$GW/lock" GATE_RUN_LOCK="$GW/runlock" \
    GATE_UPTIME_FILE="$GW/load-ok" GATE_POLL=1 GATE_WAIT_MAX=2 GATE_PSDIR="$GW/psdir" \
    ${envs[@]+"${envs[@]}"} bash "${GATE_SH:-$OPS_DIR/gate.sh}" "$@" >"$GOUT" 2>&1 || GRC=$?
  GLOG=$(find "$GW/logs-$GN" -name '*.log' 2>/dev/null | head -1 || true)
}
hits() { grep -cF -- "$2" "$1" || true; } # <file> <fixed text>: how many lines hold it
lastline() { tail -n 1 "$1"; }
seenre() { if grep -q -- "$1" "$2"; then echo 1; else echo 0; fi; } # <regex> <file>: 1 if any line matches

# case 1: five steps, each named with its result
gate_run -- shared
check "case 1: a package's gate exits 0" 0 "$GRC"
check "  prints five numbered steps" 5 "$(grep -c '^\[[1-5]/5\]' "$GOUT" || true)"
check "  and the verdict is green" 1 "$(hits "$GOUT" '== green')"
check "  and the log's last line is == exit 0" "== exit 0" "$(lastline "$GLOG")"
check "  and the summary names all five steps passed" "== steps: typecheck 0 eslint 0 prettier 0 test 0 knip 0" "$(grep '^== steps' "$GLOG")"
check "  and the typecheck ran on the package alone" 1 "$(hits "$GCALLS" '--filter @credo/shared run typecheck')"

# case 5: the test step is the package's own script
check "case 5: the test step calls the package's own test script" 1 "$(hits "$GCALLS" '--filter @credo/shared run test')"
check "  and gate.sh never spells vitest" 0 "$(grep -c vitest "$OPS_DIR/gate.sh" || true)"

# case 6: the repo-wide steps run once in a scoped call
check "case 6: eslint ran once" 1 "$(hits "$GCALLS" 'exec eslint')"
check "  and prettier once" 1 "$(hits "$GCALLS" 'exec prettier')"
check "  and knip once" 1 "$(hits "$GCALLS" 'exec knip')"
# eslint alone gets the larger heap (the tree outgrew Node's default); no other step does, and a NODE_OPTIONS already set stays
check "  and eslint's step has the gate's heap, the one the workflow is held to" 1 "$(hits "$GCALLS.node" "exec eslint .|$GATE_HEAP")"
check "  and no other step has it" 1 "$(hits "$GCALLS.node" 'max-old-space-size')"
gate_run NODE_OPTIONS=--trace-warnings -- shared
check "  and a NODE_OPTIONS already set stays beside it" 1 "$(hits "$GCALLS.node" "exec eslint .|--trace-warnings $GATE_HEAP")"

# cases 2 and 3: a red step stops nothing, and the exit line is 1, in each of the five positions
for pos in "typecheck|run typecheck" "eslint|exec eslint" "prettier|exec prettier" "test|run test" "knip|exec knip"; do
  name=${pos%%|*}
  pat=${pos#*|}
  gate_run GATE_FAIL="$pat" -- shared
  check "case 3: a red $name exits 1" 1 "$GRC"
  check "  the log ends == exit 1" "== exit 1" "$(lastline "$GLOG")"
  check "  the summary names $name as the red one" 1 "$(grep -c "^== steps:.* $name 1" "$GLOG" || true)"
  check "case 2: and all five steps still ran ($name red)" 5 "$(grep -c '^\[[1-5]/5\]' "$GLOG" || true)"
  check "  and the verdict is red" 1 "$(hits "$GLOG" '== red')"
done

# case 4 and the skip's own marker: a package with no test script is a named skip, shown as skip, not as a pass
gate_run -- walk
check "case 4: a package with no test script is a named skip" 1 "$(hits "$GLOG" 'skipped: @credo/walk has no test script')"
check "  and does not redden the run" 0 "$GRC"
check "  and the summary shows it as skip, not 0" 1 "$(grep -c '^== steps:.* test skip ' "$GLOG" || true)"
check "  and walk's test script was never called" 0 "$(hits "$GCALLS" '@credo/walk run test')"

# case 7: no package, every package's typecheck and test, none hiding the rest
gate_run -- 
check "case 7: the whole-tree call exits 0" 0 "$GRC"
check "  names seven typecheck results" 7 "$(grep -c '^ok   typecheck @credo/' "$GLOG" || true)"
check "  and six test results" 6 "$(grep -c '^ok   test @credo/' "$GLOG" || true)"
check "  and the repo-wide steps once" 1 "$(hits "$GCALLS" 'exec knip')"
check "  and the skipped package shows beside the passes in the summary" 1 "$(grep -c '^== steps:.* test 0+1skipped ' "$GLOG" || true)"
gate_run GATE_FAIL="@credo/ui run typecheck" -- 
check "  and a red package typecheck does not stop the others (7 ran)" 7 "$(grep -c 'run typecheck' "$GCALLS" || true)"
check "  and the other six tests still ran" 6 "$(grep -c 'run test' "$GCALLS" || true)"
check "  and the red package is named" 1 "$(hits "$GLOG" 'RED  typecheck @credo/ui exit 1')"
gate_run -- a b
check "a call with two packages is a usage refusal, exit 2" 2 "$GRC"

# case 13: the verdict names the gate it is not
gate_run -- shared
check "case 13: the log names make check as each Go service's own gate" 1 "$(grep -cF "not covered: each Go service's own gate, make check in services/<name>/" "$GLOG" || true)"

# the second load wait: before the scripts package's tests, the load is waited under the ceiling again, bounded
# (GATE_SCRIPTS_WAIT_MAX), logged; the first wait (the lock's) passes at 1.00, the load rises at the first typecheck
gate_run -- scripts
check "the second load wait: a quiet load before the scripts tests is one line, exit 0" "0 1" "$GRC $(hits "$GLOG" 'load wait before the scripts tests: one-minute load 1.00 is under 8')"
gate_run -- shared
check "  a package other than scripts has none" 0 "$(hits "$GLOG" 'before the scripts tests')"
gate_run -- 
check "  the whole gate has it once, inside its test step (after the step's line, before the next)" "1 1" \
  "$(hits "$GLOG" 'load wait before the scripts tests: one-minute load 1.00 is under 8') $(awk '/^\[4\/5\]/ {t = 1} /load wait before the scripts tests/ && t {ok = 1} /^\[5\/5\]/ {t = 0} END {print ok + 0}' "$GLOG")"
cp "$GW/load-ok" "$GW/load-live"
gate_run GATE_UPTIME_FILE="$GW/load-live" GATE_HIGH_AT="$GW/load-high" GATE_SCRIPTS_WAIT_MAX=2 GATE_POLL=1 -- 
check "  a load that stays high is waited for up to the bound, a line a poll, then the gate goes on: exit 0" "0 1" \
  "$GRC $([ "$(hits "$GLOG" 'waiting before the scripts tests: one-minute load 9.50 is not under 8, up to 2s')" -ge 1 ] && echo 1 || echo 0)"
check "  the bound's line names the load and the seconds" 1 "$(hits "$GLOG" 'one-minute load 9.50 is still not under 8 after 2s: going on')"
check "  and the scripts tests were run after it" 1 "$(hits "$GCALLS" '--filter @credo/scripts run test')"
cp "$GW/load-ok" "$GW/load-live"
gate_run GATE_UPTIME_FILE="$GW/load-live" GATE_HIGH_AT="$GW/load-high" GATE_SCRIPTS_WAIT_MAX=2 GATE_POLL=1 CI=1 -- 
check "  under CI the wait is skipped with one line" "0 1 0" "$GRC $(hits "$GLOG" 'load wait before the scripts tests: skipped, CI is set') $(hits "$GLOG" 'waiting before the scripts tests')"
cp "$GW/load-ok" "$GW/load-live"
gate_run GATE_UPTIME_FILE="$GW/load-live" GATE_HIGH_AT="$GW/load-bad" GATE_SCRIPTS_WAIT_MAX=2 GATE_POLL=1 -- scripts
check "  a load that cannot be read goes on with one line, exit 0" "0 1" "$GRC $(hits "$GLOG" 'the load could not be read from uptime')"

# case 8: the load is waited for, and the wait is logged
gate_run GATE_UPTIME_FILE="$GW/load-high" -- shared
check "case 8: above the load ceiling it logs its wait" 1 "$(seenre '^waiting: one-minute load 9.50 is not under 8' "$GLOG")"
check "  and gives up with exit 1, no step run" 1 "$GRC"
check "  and took no lock" 0 "$([ -d "$GW/lock" ] && echo 1 || echo 0)"
check "  and ran no step" 0 "$(wc -l <"$GCALLS" | tr -d ' ')"
# a held lock names its owner
mkdir "$GW/lock"
echo "pid=$GLIVE log=other-lane.log started=T" >"$GW/lock/owner"
gate_run -- shared
check "case 8: a held lock is waited for, naming its owner" 1 "$(seenre "^waiting: lock .* is held by: pid=$GLIVE log=other-lane.log" "$GLOG")"
check "  and the run gives up with exit 1" 1 "$GRC"
check "  and ran no step" 0 "$(wc -l <"$GCALLS" | tr -d ' ')"
# the step-3 property that matters most: a giving-up run leaves a foreign lock exactly where it was
check "case 10b: a giving-up run leaves the foreign lock's owner as it was" "pid=$GLIVE log=other-lane.log started=T" "$(cat "$GW/lock/owner")"
check "  and the lock itself" 1 "$([ -d "$GW/lock" ] && echo 1 || echo 0)"
# case 11: a nested call, whose holder is the lock's owner, does not take it, and the outer lock survives
echo "pid=$GLIVE log=outer started=T" >"$GW/lock/owner"
gate_run GATE_HOLDER=$GLIVE -- shared
check "case 11: a nested call runs the steps" 0 "$GRC"
check "  says it did not take the lock" 1 "$(hits "$GLOG" "lock: not taken, held by the calling gate (pid $GLIVE)")"
check "  and runs all five steps" 5 "$(grep -c '^\[[1-5]/5\]' "$GLOG" || true)"
check "  and the outer lock and its owner survive" "pid=$GLIVE log=outer started=T" "$(cat "$GW/lock/owner")"
# a stale holder (not the owner) is not a nested call: it waits
gate_run GATE_HOLDER=1111 -- shared
check "case 11b: a holder that is not the owner waits like anyone" 1 "$(seenre '^waiting: lock' "$GLOG")"
# case 12: under CI there is no lock and no load wait, and the log says so, even with the lock held and the load high
gate_run CI=1 GATE_UPTIME_FILE="$GW/load-high" -- shared
check "case 12: under CI the gate runs green past a held lock and a high load" 0 "$GRC"
check "  and the log says it skipped both" 1 "$(hits "$GLOG" 'lock: skipped, CI is set')"
check "  and the foreign lock was left alone" "pid=$GLIVE log=outer started=T" "$(cat "$GW/lock/owner")"
rm -f "$GW/lock/owner"
rmdir "$GW/lock"
# case 9: an unreadable load refuses rather than taking the lock
gate_run GATE_UPTIME_FILE="$GW/load-bad" -- shared
check "case 9: an unreadable uptime reading refuses, exit 1" 1 "$GRC"
check "  names why" 1 "$(grep -c "load could not be read from uptime" "$GLOG" || true)"
check "  and took no lock" 0 "$([ -d "$GW/lock" ] && echo 1 || echo 0)"
# case 10: the lock is released from the trap on a red, with its time and "free at the end"
gate_run GATE_FAIL="exec knip" -- shared
check "case 10: after a red the lock is gone" 0 "$([ -d "$GW/lock" ] && echo 1 || echo 0)"
check "  and the log says it was released and free at the end" 1 "$(grep -c "released [0-9:]*: lock free at the end: yes" "$GLOG" || true)"
check "  and the release is logged before the exit line" "== exit 1" "$(lastline "$GLOG")"
# case 10: and on a signal. The gate runs slowly under the stand-in; SIGTERM arrives during its first step.
GN=$((GN + 1))
GCALLS=$GW/calls-$GN
: >"$GCALLS"
env -u CI -u GATE_HOLDER PATH="$GW/bin:$BASE_PATH" OPS_LOG_DIR="$GW/logs-$GN" GATE_CALLS="$GCALLS" GATE_LOCK="$GW/lock" GATE_RUN_LOCK="$GW/runlock" \
  GATE_UPTIME_FILE="$GW/load-ok" GATE_SLOW=3 bash "$OPS_DIR/gate.sh" shared >"$GW/out-$GN" 2>&1 &
GPID=$!; live "$GPID"
for _ in $(seq 1 50); do
  [ -s "$GCALLS" ] && break
  sleep 0.2
done
kill -TERM "$GPID" 2>/dev/null || true
GRC=0
wait "$GPID" || GRC=$?
GLOG=$(find "$GW/logs-$GN" -name '*.log' | head -1)
check "case 10: a SIGTERM during a step exits 143" 143 "$GRC"
check "  and the lock is gone" 0 "$([ -d "$GW/lock" ] && echo 1 || echo 0)"
check "  and the log ends == exit 143" "== exit 143" "$(lastline "$GLOG")"

# M1: a package list that cannot be read refuses, it never runs nothing and says green
printf 'packages:\n' >"$GW/ws-empty.yaml"
printf 'packages:\n    - shared\n' >"$GW/ws-reformatted.yaml"
for ws in "$GW/ws-empty.yaml" "$GW/ws-reformatted.yaml" "$GW/ws-missing.yaml"; do
  gate_run GATE_WORKSPACE="$ws" -- 
  check "M1: an unreadable or empty package list ($(basename "$ws")) refuses, exit 1" 1 "$GRC"
  check "  names why" 1 "$(hits "$GLOG" 'no package could be read from')"
  check "  runs no step" 0 "$(wc -l <"$GCALLS" | tr -d ' ')"
  check "  and never says green" 0 "$(hits "$GLOG" '== green')"
  check "  and the log ends == exit 1" "== exit 1" "$(lastline "$GLOG")"
done
gate_run GATE_WORKSPACE="$GW/ws-missing.yaml" -- shared
check "M1: a named package does not read the list at all" 0 "$GRC"

# L2: a package.json that cannot be asked is a red, never the skip a missing script is
mkdir -p "$GW/badnode"
printf '#!/bin/sh\nexit 1\n' >"$GW/badnode/node"
chmod +x "$GW/badnode/node"
gate_run PATH="$GW/badnode:$GW/bin:$BASE_PATH" -- shared
check "L2: a node that fails is a red, exit 1" 1 "$GRC"
check "  names the package and the node exit" 1 "$(hits "$GLOG" 'RED  typecheck @credo/shared: could not read its scripts from package.json (node exit 1)')"
check "  and is not read as a skip" 0 "$(hits "$GLOG" 'has no typecheck script')"
check "  and the summary shows 1, not skip" 1 "$(grep -c '^== steps: typecheck 1 ' "$GLOG" || true)"
mkdir -p "$GW/badnode10"
printf '#!/bin/sh\nexit 10\n' >"$GW/badnode10/node"
chmod +x "$GW/badnode10/node"
gate_run PATH="$GW/badnode10:$GW/bin:$BASE_PATH" -- shared
check "R2: node's own reserved exit 10 is a red, not a plain no" 1 "$(hits "$GLOG" 'RED  typecheck @credo/shared: could not read its scripts from package.json (node exit 10)')"
gate_run PATH="$GW/bin:/usr/bin:/bin" -- shared
check "L2: node absent from PATH is a red naming node exit 127" 1 "$(seenre 'RED  typecheck @credo/shared: could not read its scripts from package.json (node exit 127)' "$GLOG")"
check "  and the run is red" 1 "$GRC"

# M2: the give-up refusal names the owner, says if its pid is alive, prints the one clearing command, clears nothing
mkdir "$GW/lock"
echo "pid=$$ log=other.log started=T" >"$GW/lock/owner"
gate_run -- shared
check "M2: the refusal names the owner" 1 "$(hits "$GLOG" "(owner: pid=$$ log=other.log started=T;")"
check "  says its pid is alive" 1 "$(hits "$GLOG" "pid $$ is still alive")"
check "R1: a live owner is waited for, so no rm -rf is printed" 0 "$(hits "$GLOG" "rm -rf")"
check "  and the refusal says to wait and clear nothing" 1 "$(hits "$GLOG" "That run is still going: wait for it")"
check "  and the lock is as it was" "pid=$$ log=other.log started=T" "$(cat "$GW/lock/owner")"
# the four orphans (qa.md "The gate lock"): each is cleared with one logged line naming its owner, then the gate runs
echo "pid=$GDEAD log=other.log started=T" >"$GW/lock/owner"
gate_run -- shared
check "orphan 2: a dead owner's lock is cleared, the gate runs green, exit 0" 0 "$GRC"
check "  the log names the old owner and why" 1 "$(seenre "^old lock .* cleared: the owner's pid $GDEAD is not alive; its owner was: pid=$GDEAD log=other.log" "$GLOG")"
check "  all five steps ran" 5 "$(grep -c '^\[[1-5]/5\]' "$GLOG" || true)"
check "  and the lock is free at the end" 1 "$(grep -c 'lock free at the end: yes' "$GLOG" || true)"
mkdir "$GW/lock"
echo "pid=$GLIVE id=gate-1 started=T epoch=$(date +%s) script=$OPS_DIR/gate.sh log=x" >"$GW/lock/owner"
gate_run -- shared
check "orphan 3: a live pid whose command line does not name the owner's script (reused) is cleared" 0 "$GRC"
check "  the log says the pid was reused" 1 "$(seenre "^old lock .* cleared: pid $GLIVE is alive but its command line .* does not name gate.sh: the pid was reused" "$GLOG")"
mkdir "$GW/lock"
echo "pid=$GLIVE id=gate-1 started=T epoch=1 script= log=x" >"$GW/lock/owner"
gate_run -- shared
check "orphan 4: an owner older than three hours is cleared, exit 0" 0 "$GRC"
check "  the log says it is hung and not stopped" 1 "$(seenre "^old lock .* cleared: the owner started more than 3 hours ago and pid $GLIVE is still alive" "$GLOG")"
check "  and nothing was killed: the holder's process is still alive" 1 "$(kill -0 "$GLIVE" 2>/dev/null && echo 1 || echo 0)"
mkdir "$GW/lock"
touch -t 202001010000 "$GW/lock"
gate_run -- shared
check "orphan 1: a lock folder with no owner file, older than a minute, is cleared" 0 "$GRC"
check "  the log says so" 1 "$(seenre "^old lock .* cleared: the lock folder has no owner file and is [0-9]*s old (a run killed while taking it); its owner was: no owner file" "$GLOG")"
mkdir "$GW/lock"
gate_run -- shared
check "a lock folder with no owner file, just made, is waited for (a run taking it), exit 1" 1 "$GRC"
check "  and is left as it was" 1 "$([ -d "$GW/lock" ] && echo 1 || echo 0)"
rmdir "$GW/lock"
# a live holder that does name its script, started just now, is waited for, never cleared
bash -c 'sleep 600 & p=$!; trap "kill $p" TERM; wait $p' gate-holder.sh &
GNAMED=$!; live "$GNAMED"
echo "bash gate-holder.sh" >"$GW/psdir/$GNAMED"
mkdir "$GW/lock"
echo "pid=$GNAMED id=gate-2 started=T epoch=$(date +%s) script=/somewhere/gate-holder.sh log=x" >"$GW/lock/owner"
gate_run -- shared
check "a live holder whose command line names its script is waited for, exit 1" 1 "$GRC"
check "  and its lock is as it was" 1 "$([ -d "$GW/lock" ] && grep -q "^pid=$GNAMED id=gate-2 " "$GW/lock/owner" && echo 1 || echo 0)"
kill "$GNAMED" 2>/dev/null || true
{ wait "$GNAMED"; } 2>/dev/null || true
rm -f "$GW/lock/owner"
rmdir "$GW/lock"
# the gate's own owner line: pid, id, start, epoch, script, log (the pnpm stand-in copies the owner file once)
GATE_OWNER_SEEN=$GW/owner-seen
gate_run GATE_OWNER_SEEN="$GATE_OWNER_SEEN" -- shared
check "the owner line the gate writes holds pid, id, start, epoch, script and log" 1 \
  "$(grep -c '^pid=[0-9][0-9]* id=gate-[0-9][0-9]* started=[0-9-]* [0-9:]* epoch=[0-9][0-9]* script=.*/gate.sh log=.*gate-shared.log$' "$GATE_OWNER_SEEN" || true)"
mkdir "$GW/lock"
echo "no pid here" >"$GW/lock/owner"
gate_run -- shared
check "M2: an owner with no readable pid says so" 1 "$(hits "$GLOG" "its pid could not be read")"
check "R1: an unknown owner keeps the hedge and the clearing command" 1 "$(hits "$GLOG" "clear it with: rm -rf '$GW/lock'")"
rm -f "$GW/lock/owner"
rmdir "$GW/lock"

# a gate stopped between its lock's folder and its owner line leaves no lock (the hidden GATE_TEST_STOP_AFTER_MKDIR switch)
gate_run GATE_TEST_STOP_AFTER_MKDIR=1 -- shared
check "a gate stopped right after making its lock folder exits 9" 9 "$GRC"
check "  and leaves no lock behind" 0 "$([ -e "$GW/lock" ] && echo 1 || echo 0)"
check "  and runs no step" 0 "$(wc -l <"$GCALLS" | tr -d ' ')"

# M3: a full run's lock makes the gate wait, as ops/full-run.sh waits on nothing and refuses on the gate lock
mkdir "$GW/runlock"
echo "pid 999999 started T for walks a,b in /tree" >"$GW/runlock/owner"
gate_run -- shared
check "M3: a full run's lock is waited for, naming its owner" 1 "$(seenre '^waiting: a full run holds .*runlock: pid [0-9]* started T for walks a,b' "$GLOG")"
check "  and the gate lock was never taken" 0 "$([ -d "$GW/lock" ] && echo 1 || echo 0)"
check "  and no step ran" 0 "$(wc -l <"$GCALLS" | tr -d ' ')"
check "  and the give-up names the run lock's clearing command" 1 "$(hits "$GLOG" "clear it with: rm -rf '$GW/runlock'")"
check "  and the run lock is as it was" 1 "$([ -d "$GW/runlock" ] && echo 1 || echo 0)"
echo "pid $$ started T for walks a,b in /tree" >"$GW/runlock/owner"
gate_run -- shared
check "R1: a healthy full run (live pid) is not given the rm -rf" 0 "$(hits "$GLOG" "rm -rf")"
check "  and is told to wait" 1 "$(hits "$GLOG" "That run is still going: wait for it")"
gate_run CI=1 -- shared
check "M3: under CI the full run's lock is not waited for" 0 "$GRC"
# and when the full run ends while the gate waits, the gate goes on and takes its own lock
GN=$((GN + 1))
GCALLS=$GW/calls-$GN
: >"$GCALLS"
env -u CI -u GATE_HOLDER PATH="$GW/bin:$BASE_PATH" OPS_LOG_DIR="$GW/logs-$GN" GATE_CALLS="$GCALLS" GATE_LOCK="$GW/lock" GATE_RUN_LOCK="$GW/runlock" \
  GATE_UPTIME_FILE="$GW/load-ok" GATE_POLL=1 GATE_WAIT_MAX=30 bash "$OPS_DIR/gate.sh" shared >"$GW/out-$GN" 2>&1 &
GPID=$!; live "$GPID"
for _ in $(seq 1 50); do
  grep -qs 'waiting: a full run' "$GW"/logs-"$GN"/*.log && break
  sleep 0.2
done
rm -f "$GW/runlock/owner"
rmdir "$GW/runlock"
GRC=0
wait "$GPID" || GRC=$?
GLOG=$(find "$GW/logs-$GN" -name '*.log' | head -1)
check "M3: once the full run's lock goes the gate runs and is green" 0 "$GRC"
check "  having waited first" 1 "$(seenre '^waiting: a full run holds' "$GLOG")"
check "  and having taken and freed its own lock" 1 "$(grep -c 'lock free at the end: yes' "$GLOG" || true)"
kill "$GLIVE" 2>/dev/null || true
wait "$GLIVE" 2>/dev/null || true

# The record of a green whole gate (the walk-speed campaign, piece 1): a stand-in repository holds a copy of ops/, one
# package that has typecheck and test scripts, and one walk base picture; the record is the file in OPS_LOG_DIR.
echo "== ops/gate.sh's record of a green whole gate (gated-trees.txt: the code tree's id, the commit, the time)"
GR=$WORK/gaterec
GRL=$WORK/gaterec-logs # outside the repository, so a record never makes its tree dirty
mkdir -p "$GR/ops" "$GR/shared" "$GR/walk/specs/a.spec.ts-snapshots" "$GRL"
cp "$OPS_DIR/gate.sh" "$OPS_DIR/lib.sh" "$GR/ops/"
printf '{ "scripts": { "typecheck": "x", "test": "x" } }\n' >"$GR/shared/package.json"
printf 'packages:\n  - shared\n' >"$GR/pnpm-workspace.yaml"
printf 'one\n' >"$GR/walk/specs/a.spec.ts-snapshots/a.png"
printf 'code\n' >"$GR/walk/run.txt"
git -C "$GR" init -q -b piece
git -C "$GR" add -A
git -C "$GR" -c user.name=t -c user.email=t@t -c commit.gpgsign=false commit -q -m one
GATE_SH=$GR/ops/gate.sh
GREC=$GRL/gated-trees.txt
grec_lines() { if [ -e "$GREC" ]; then wc -l <"$GREC" | tr -d ' '; else echo 0; fi; }
grec_commit() { git -C "$GR" -c user.name=t -c user.email=t@t -c commit.gpgsign=false commit -q -a -m "$1"; }
GRID=$(code_tree_id "$GR")
check "the code tree's id is a 40-character hash" 1 "$([ "${#GRID}" = 40 ] && echo 1 || echo 0)"
gate_run OPS_LOG_DIR="$GRL" GATE_WORKSPACE="$GR/pnpm-workspace.yaml" -- shared
check "a package's gate writes no record, exit 0" "0 0" "$GRC $(grec_lines)"
gate_run OPS_LOG_DIR="$GRL" GATE_WORKSPACE="$GR/pnpm-workspace.yaml" GATE_FAIL="exec knip" --
check "a red whole gate writes no record, exit 1" "1 0" "$GRC $(grec_lines)"
check "  and says so" 1 "$(hits "$GOUT" 'record: none, the run is red')"
gate_run OPS_LOG_DIR="$GRL" GATE_WORKSPACE="$GR/pnpm-workspace.yaml" --
check "a green whole gate writes one line, exit 0" "0 1" "$GRC $(grec_lines)"
check "  the line is the code tree's id, the commit and the time" 1 \
  "$(grep -c "^$GRID $(git -C "$GR" rev-parse --short HEAD) [0-9-]* [0-9:]* [+-][0-9]*$" "$GREC" || true)"
check "  the run says where it kept it" 1 "$(hits "$GOUT" "record: kept in $GREC")"
printf 'two\n' >"$GR/walk/specs/a.spec.ts-snapshots/a.png"
printf 'new\n' >"$GR/walk/specs/a.spec.ts-snapshots/b.png"
git -C "$GR" add -A
grec_commit bases
check "a change to a base picture alone keeps the code tree's id" "$GRID" "$(code_tree_id "$GR")"
printf 'moved\n' >"$GR/walk/run.txt"
grec_commit code
check "a change to any other file moves it" 1 "$([ "$(code_tree_id "$GR")" != "$GRID" ] && echo 1 || echo 0)"
printf 'x\n' >"$GR/walk/untracked.txt"
gate_run OPS_LOG_DIR="$GRL" GATE_WORKSPACE="$GR/pnpm-workspace.yaml" --
check "a green whole gate on a tree that is not clean writes no record" "0 1" "$GRC $(grec_lines)"
check "  and says why" 1 "$(hits "$GOUT" 'record: not kept for this run, the tree is not clean at its start')"
rm -f "$GR/walk/untracked.txt"
gate_run OPS_LOG_DIR="$GRL" GATE_WORKSPACE="$GR/pnpm-workspace.yaml" CI=1 --
check "a whole gate under CI writes no record" "0 1" "$GRC $(grec_lines)"
gate_run OPS_LOG_DIR="$GRL" GATE_WORKSPACE="$GR/pnpm-workspace.yaml" --
check "a second green whole gate on the new code tree adds a second line" "0 2" "$GRC $(grec_lines)"
# a tree changed under the gate by a step: the stand-in pnpm writes a file when it runs eslint
cat >"$GW/bin/pnpm" <<'STUB'
#!/bin/sh
echo "$*" >>"$GATE_CALLS"
case "$*" in *"exec eslint"*) echo x >"$GATE_TOUCH" ;; esac
exit 0
STUB
gate_run OPS_LOG_DIR="$GRL" GATE_WORKSPACE="$GR/pnpm-workspace.yaml" GATE_TOUCH="$GR/walk/touched.txt" --
check "a whole gate whose tree changed during the run writes no record" "0 2" "$GRC $(grec_lines)"
check "  and says so" 1 "$(hits "$GOUT" 'record: none, the tree changed or was not clean at the end')"
rm -f "$GR/walk/touched.txt"
# the stand-in pnpm of the other cases, as it was
cat >"$GW/bin/pnpm" <<'STUB'
#!/bin/sh
echo "$*" >>"$GATE_CALLS"
[ -z "${GATE_OWNER_SEEN:-}" ] || [ -s "$GATE_OWNER_SEEN" ] || cat "$GATE_LOCK/owner" >"$GATE_OWNER_SEEN" 2>/dev/null
[ -z "${GATE_SLOW:-}" ] || sleep "$GATE_SLOW"
if [ -n "${GATE_FAIL:-}" ]; then
  case "$*" in *"$GATE_FAIL"*) exit 1 ;; esac
fi
exit 0
STUB
GATE_SH=''
# gate_recorded: the reader full-run.sh uses (called here, not in a subshell, so GATED_NOTE is read)
OPS_LOG_DIR=$GRL
GRR=0
git -C "$GR" checkout -q HEAD
gate_recorded "$GR" "$GR" || GRR=$?
check "a tree whose code tree is in the record reads as recorded" 0 "$GRR"
check "  and the note names the commit and the time" 1 "$(printf '%s' "$GATED_NOTE" | grep -c 'green on this code tree: [0-9a-f]* [0-9-]* [0-9:]* ' || true)"
printf 'again\n' >"$GR/walk/run.txt"
GRR=0
gate_recorded "$GR" "$GR" || GRR=$?
check "a tree that is not clean never reads as recorded" 1 "$GRR"
git -C "$GR" checkout -q -- walk/run.txt
printf 'third\n' >"$GR/walk/run.txt"
grec_commit third
GRR=0
gate_recorded "$GR" "$GR" || GRR=$?
check "a code tree not in the record reads as not recorded" 1 "$GRR"
check "  and the note says so" 1 "$(printf '%s' "$GATED_NOTE" | grep -c 'not in the record' || true)"
GRR=0
OPS_LOG_DIR=$GR/none gate_recorded "$GR" "$GR" || GRR=$?
check "a missing record reads as not recorded" 1 "$GRR"
check "  and the note names the file" 1 "$(printf '%s' "$GATED_NOTE" | grep -c 'none/gated-trees.txt' || true)"
GRR=0
gate_recorded "$WORK" "$GR" || GRR=$?
check "a folder that is no repository reads as not recorded" 1 "$GRR"
unset OPS_LOG_DIR

# ---- the scripts' answer on an environment that may hold real data (docs/plans/2026-11-12-safe-scripts.md, cases 1 to 6)
echo "== ops/fire-alarm.sh run whole, on a stand-in for aws: one test line in a stream of its own in the matching group, the alarm's own history read until ALARM, nothing else written"
# The stand-in aws answers the alarm's name, its state and its history from files of the run's state folder, and keeps each call;
# a line written to a log group is kept whole ($S/events.json) beside the group and stream it went to.
FA=$E2E/fire
mkdir -p "$FA/bin"
cat >"$FA/bin/aws" <<'STANDIN'
#!/bin/bash
S=${FAKE_STATE:?}
echo "aws $*" >>"$S/aws.calls"
case "$*" in
  *"sts get-caller-identity"*) [ ! -e "$S/no-session" ] || exit 255 ;;
  *"describe-alarms --alarm-name-prefix"*) cat "$S/alarm.name" ;;
  *"describe-alarms --alarm-names"*"StateValue,StateTransitionedTimestamp"*) echo "$(cat "$S/alarm.state") 2026-12-22T00:00:00Z" ;;
  *"describe-alarms --alarm-names"*) cat "$S/alarm.state" ;;
  *"describe-alarm-history"*)
    if [ -e "$S/raise" ]; then echo '{"AlarmHistoryItems":[{"Timestamp":"2026-12-22T00:01:00Z","HistorySummary":"Alarm updated from OK to ALARM"}]}'; else echo '{"AlarmHistoryItems":[]}'; fi ;;
  *"logs create-log-stream"*) echo "$*" >"$S/stream" ;;
  *"logs put-log-events"*)
    echo "$*" >"$S/put"
    all="$*"; f=${all##*file://}
    cp "${f%% *}" "$S/events.json"
    touch "$S/raise" ;;
  *) echo "stand-in aws: unknown: $*" >&2; exit 1 ;;
esac
STANDIN
chmod +x "$FA/bin/aws"
fire_run() { # <alarm name> <alarm state> <script args...>: fire-alarm.sh whole on the stand-in, the alarm answering that name and state
  printf '%s\n' "$1" >"$S/alarm.name"
  printf '%s\n' "$2" >"$S/alarm.state"
  shift 2
  PATH="$FA/bin:$PATH" FIRE_ALARM_LIMIT=${FIRE_LIMIT:-3} FIRE_ALARM_TICK=1 e2e_run fire-alarm.sh "$@"
}
fire_lines() { grep -c -- "$1" "$OPS_LOG_DIR"/*.log || true; }
fire_calls() { grep -c -- "$1" "$S/aws.calls" 2>/dev/null || true; }

e2e_fresh fire-calls
fire_run ridge-AlarmCalls-ABC OK ridge calls
check "calls: one stream and one line in the function's group, the alarm's history read to ALARM, green (exit 0)" "0 1 1 1" \
  "$RC $(fire_calls 'logs create-log-stream --log-group-name /aws/lambda/credo-ridge-bff ') $(fire_calls 'logs put-log-events') $(fire_lines '^== verdict: green')"
check "  the line is the back end's finished call answered 503, and holds nothing of a company" '{"msg":"request completed","res":{"statusCode":503},"test":"fired by hand to prove the alarm"}' \
  "$(jq -r '.[0].message' "$S/events.json")"
check "  nothing but the stream and its line was written (no put, delete or update besides)" 0 "$(grep -cE ' (put-metric|delete|update|set-alarm|put-metric-alarm|put-subscription)' "$S/aws.calls" || true)"
e2e_fresh fire-gate
fire_run ridge-AlarmGate-ABC OK ridge gate
check "gate: the line goes to the API's access-log group, status 429, green" "0 1 429" \
  "$RC $(fire_calls 'logs create-log-stream --log-group-name /aws/apigateway/credo-ridge ') $(jq -r '.[0].message | fromjson | .status' "$S/events.json")"
e2e_fresh fire-lost
fire_run ridge-AlarmLostEntry-ABC INSUFFICIENT_DATA ridge lost-entry
check "lost-entry: the line's msg is the lost entry's, in the function's group, green" "0 1 audit entry lost" \
  "$RC $(fire_calls 'logs create-log-stream --log-group-name /aws/lambda/credo-ridge-bff ') $(jq -r '.[0].message | fromjson | .msg' "$S/events.json")"
e2e_fresh fire-watch
fire_run ridge-AlarmWatch-ABC OK ridge watch
check "watch: the line is the watch's fault line, in the function's group, green" "0 1 watch fault" \
  "$RC $(fire_calls 'logs create-log-stream --log-group-name /aws/lambda/credo-ridge-bff ') $(jq -r '.[0].message | fromjson | .msg' "$S/events.json")"
e2e_fresh fire-already
fire_run ridge-AlarmCalls-ABC ALARM ridge calls
check "an alarm already in ALARM is refused before any line is written (exit 1, no stream, no put)" "1 0 0 1" \
  "$RC $(fire_calls 'logs create-log-stream') $(fire_calls 'logs put-log-events') $(fire_lines 'already in ALARM')"
e2e_fresh fire-nosession
touch "$S/no-session"
fire_run ridge-AlarmCalls-ABC OK ridge calls
check "no AWS session is refused before any alarm is read or line written" "1 0 1" "$RC $(fire_calls 'describe-alarms') $(fire_lines 'no AWS session')"
e2e_fresh fire-noalarm
fire_run None OK ridge gate
check "no alarm of that name in the stack is refused before any line is written" "1 0 1" "$RC $(fire_calls 'logs create-log-stream') $(fire_lines 'no alarm named ridge-AlarmGate')"
# the stand-in above raises the alarm on the put; this case holds the history empty, so the wait meets its limit
e2e_fresh fire-red
cat >"$FA/bin/aws-quiet" <<'STANDIN'
#!/bin/bash
S=${FAKE_STATE:?}
case "$*" in
  *"describe-alarm-history"*) echo "aws $*" >>"$S/aws.calls"; echo '{"AlarmHistoryItems":[]}' ;;
  *"logs put-log-events"*) echo "aws $*" >>"$S/aws.calls" ;;
  *) exec "${FA_BASE:?}/aws" "$@" ;;
esac
STANDIN
mkdir -p "$FA/quiet"
cp "$FA/bin/aws-quiet" "$FA/quiet/aws"
chmod +x "$FA/quiet/aws"
printf '%s\n' ridge-AlarmCalls-ABC >"$S/alarm.name"
printf '%s\n' OK >"$S/alarm.state"
FA_BASE=$FA/bin PATH="$FA/quiet:$PATH" FIRE_ALARM_LIMIT=2 FIRE_ALARM_TICK=1 e2e_run fire-alarm.sh ridge calls
check "an alarm that never reaches ALARM within the limit ends red (exit 1) naming the wait" "1 1 1" \
  "$RC $(fire_lines '^== verdict: red: the alarm did not change to ALARM') $(fire_lines '^waiting at most')"
e2e_fresh fire-usage
rc=0
(cd "$E2E/repo" && bash ops/fire-alarm.sh ridge mouse) >/dev/null 2>&1 || rc=$?
check "a word other than calls, gate, lost-entry or watch is a usage error, exit 2, before any aws call" "2 gone" "$rc $(file_state "$S/aws.calls")"

echo "== every script that reaches an environment says what it does on production (INVENTED_ENVS, refuse_real, real_ok)"
# stance_of <script> → "ok", or what is wrong: exactly one call of refuse_real or real_ok, after log_start and before main_synced
stance_of() {
  awk '/^log_start /{ if (!l) l = NR } /^(refuse_real|real_ok) /{ c++; k = NR } /^main_synced( |$)/{ if (!m) m = NR }
    END { if (c == 1 && l && m && l < k && k < m) print "ok"; else print "calls " c + 0 ", log_start " l + 0 ", call " k + 0 ", main_synced " m + 0 }' "$1"
}
stance_bad=''
stance_n=0
for f in "$OPS_DIR"/*.sh; do
  grep -qE '^main_synced( |$)' "$f" || continue
  stance_n=$((stance_n + 1))
  r=$(stance_of "$f")
  [ "$r" = ok ] || stance_bad="$stance_bad $(basename "$f") ($r)"
done
check "1: every ops script that calls main_synced calls exactly one of refuse_real and real_ok, after log_start and before main_synced" "" "$stance_bad"
check "  and the glob finds scripts at all" 1 "$([ "$stance_n" -ge 10 ] && echo 1 || echo 0)"
check "2: the list of invented environments has one home" 1 "$(cat "$OPS_DIR"/*.sh | grep -c '^INVENTED_ENVS=' || true)"
check "  and it names ridge and fjord" 'INVENTED_ENVS="ridge fjord"' "$(grep '^INVENTED_ENVS=' "$OPS_DIR/lib.sh")"
# stance_sub <marker value> [VAR=value…] -- <function> <args…>: in a subshell with the tests' marker and switches as the case sets them
stance_sub() {
  local marker=$1
  shift
  local sw=()
  while [ "$1" != -- ]; do sw+=("$1"); shift; done
  shift
  ( [ -n "$marker" ] || unset OPS_TESTS_RUNNING; unset RIDGE_SCRIPTS_DIR OPS_TEST_NO_TTY; for kv in ${sw[@]+"${sw[@]}"}; do export "${kv?}"; done; "$@" ) 2>&1
}
check "6: on an unlisted environment RIDGE_SCRIPTS_DIR is refused without the tests' marker" 1 "$(stance_sub '' RIDGE_SCRIPTS_DIR=/x -- real_ok crest why | grep -c 'RIDGE_SCRIPTS_DIR is set, and crest may hold real data' || true)"
check "  and so is OPS_TEST_NO_TTY" 1 "$(stance_sub '' OPS_TEST_NO_TTY=1 -- real_ok crest why | grep -c 'OPS_TEST_NO_TTY is set, and crest may hold real data' || true)"
check "  and with the marker set both pass" "ok   crest may hold real data; this script is safe there: why" "$(stance_sub 1 RIDGE_SCRIPTS_DIR=/x OPS_TEST_NO_TTY=1 -- real_ok crest why)"
check "  and on ridge they are not looked at, and nothing is printed" "" "$(stance_sub '' RIDGE_SCRIPTS_DIR=/x OPS_TEST_NO_TTY=1 -- real_ok ridge why)"
check "  refuse_real passes ridge and dies on another name, in the script's words" "|error: my words" "$(stance_sub 1 -- refuse_real ridge 'my words' || true)|$(stance_sub 1 -- refuse_real crest 'my words' || true)"
# the whole runs, in the scratch clone the tunnel's section made: the clone's ops/ is this tree's
e2e_fresh drill-other
e2e_run drill.sh crest
check "3: the drill on an unlisted environment refuses, naming why" "1 1" "$RC $(grep -c '^error: drill.sh holds the environments that keep invented data alone (ridge fjord)' "$OPS_LOG_DIR"/*.log || true)"
check "  before any aws or box call" "gone gone" "$(file_state "$S/aws.calls") $(file_state "$S/ssh.calls")"
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
check "4: the tunnel and the root password keep their words, now through refuse_real (their whole runs are the cases above)" "1 1" \
  "$(grep -c 'refuse_real "\$ENVNAME" "tunnel.sh holds the environments that keep invented data alone (\$INVENTED_ENVS): another stack' "$OPS_DIR/tunnel.sh" || true) $(grep -c "refuse_real \"\\\$ENVNAME\" \"root-password.sh holds ridge's demo copies alone" "$OPS_DIR/root-password.sh" || true)"
stack_other() { # <state name> <env> <args…>: stack.sh env <env> in the stack clone, its terminal output in the state's out file
  e2e_fresh "$1"
  local env=$2
  shift 2
  RC=0
  (cd "$E2E/stackrepo" && PATH="$E2E/stackbin:$PATH" bash ops/stack.sh env "$env" "$@") >"$S/out" 2>&1 </dev/null || RC=$?
}
stack_other stack-crest crest --plan
check "5: a script that works prints its reason on an unlisted environment" 1 "$(grep -c '^ok   crest may hold real data; this script is safe there: a change set is shown first' "$S/out" || true)"
stack_other stack-ridge-stance ridge --plan
check "  and nothing new on ridge" 0 "$(grep -c 'may hold real data' "$S/out" || true)"

echo "== each environment's Region (ENV_REGIONS), and what a real environment takes to a release (real_release_guard, store_holdings)"
check "the Regions have one home" 1 "$(cat "$OPS_DIR"/*.sh | grep -c '^ENV_REGIONS=' || true)"
check "  and name ridge's, fjord's and production's" 'ENV_REGIONS="ridge=ap-southeast-5 fjord=ap-southeast-7 production=ap-southeast-1"' "$(grep '^ENV_REGIONS=' "$OPS_DIR/lib.sh")"
# shellcheck disable=SC2016 # lib.sh's text, not an expansion
check "  ridge's entry is the Region lib.sh defaults to, which the gate gives the deploy job" "$(sed -n 's/^CREDO_REGION=\${CREDO_REGION:-\(.*\)}$/\1/p' "$OPS_DIR/lib.sh")" "$(env_region_of ridge)"
check "  production is not an invented environment" 1 "$(is_invented production && echo 0 || echo 1)"
region_probe() { # <the shell's CREDO_REGION, or empty> <env> <function: settle_region, refuse_real or real_ok>: what the function leaves in the three Region variables, or its refusal
  # shellcheck disable=SC2016 # the script is bash -c's, and expands there
  env -u CREDO_REGION ${1:+CREDO_REGION=$1} bash -c '. "$1"; "$3" "$2" why >/dev/null; echo "$CREDO_REGION $AWS_REGION $AWS_DEFAULT_REGION"' _ "$OPS_DIR/lib.sh" "$2" "$3" 2>&1 || true
}
P1=ap-southeast-1
P5=ap-southeast-5
check "settle_region: production takes ap-southeast-1 with nothing in the shell" "$P1 $P1 $P1" "$(region_probe '' production settle_region)"
check "  and with the shell naming it" "$P1 $P1 $P1" "$(region_probe $P1 production settle_region)"
check "  a differing CREDO_REGION is refused, naming both" "error: CREDO_REGION is $P5, and production lives in $P1 (ops/lib.sh's ENV_REGIONS): unset CREDO_REGION" "$(region_probe $P5 production settle_region)"
check "  ridge takes its own, and refuses another" "$P5 $P5 $P5|error: CREDO_REGION is $P1, and ridge lives in $P5 (ops/lib.sh's ENV_REGIONS): unset CREDO_REGION" \
  "$(region_probe '' ridge settle_region)|$(region_probe $P1 ridge settle_region)"
check "  fjord takes ap-southeast-7, and refuses ridge's" "ap-southeast-7 ap-southeast-7 ap-southeast-7|error: CREDO_REGION is $P5, and fjord lives in ap-southeast-7 (ops/lib.sh's ENV_REGIONS): unset CREDO_REGION" \
  "$(region_probe '' fjord settle_region)|$(region_probe $P5 fjord settle_region)"
check "  a name not listed changes nothing: ridge's default, or the shell's" "$P5 $P5 $P5|$P1 $P1 $P1" "$(region_probe '' crest settle_region)|$(region_probe $P1 crest settle_region)"
check "real_ok settles the Region first, and so does refuse_real" "$P1 $P1 $P1|error: CREDO_REGION is $P5, and production lives in $P1 (ops/lib.sh's ENV_REGIONS): unset CREDO_REGION|$P5 $P5 $P5|error: CREDO_REGION is $P1, and ridge lives in $P5 (ops/lib.sh's ENV_REGIONS): unset CREDO_REGION" \
  "$(region_probe '' production real_ok)|$(region_probe $P5 production real_ok)|$(region_probe '' ridge refuse_real)|$(region_probe $P1 ridge refuse_real)"

# real_release_guard: in a subshell with lib.sh sourced, the tests' marker cleared, aws a stand-in function that says what ridge's function runs
rg_probe() { # <REAL> <ridge's commit, None or fail> <sha> [VAR=value…]: its output, or its refusal; fjord's commit is FJORD_HELD (fail: unreadable)
  local real=$1 ridge=$2 sha=$3
  shift 3
  : >"$WORK/rg.calls"
  # shellcheck disable=SC2016 # the script is bash -c's, and expands there
  env -u FJORD_HELD -u OPS_TESTS_RUNNING -u RELEASE_BINARY -u RELEASE_AUDIT_BINARY -u APP_BUNDLE -u APP_UI_DIR -u GITHUB_ACTIONS "$@" bash -c '
    . "$1"
    REAL=$2
    ENVNAME=production
    held=$3
    calls=$5
    aws() {
      echo "$*" >>"$calls"
      local run=$held
      case "$*" in *"--region ap-southeast-7"*) run=${FJORD_HELD:-fail} ;; esac
      [ "$run" != fail ] || return 255
      case "$*" in
        *"cloudformation describe-stacks"*) echo credo-some-bff ;;
        *"lambda get-function-configuration"*) echo "$run" ;;
      esac
    }
    real_release_guard "$4"
    echo "calls: $(wc -l <"$5" | tr -d " ")"' _ "$OPS_DIR/lib.sh" "$real" "$ridge" "$sha" "$WORK/rg.calls" 2>&1 || true
}
SHA1=1111111111111111111111111111111111111111
SHA2=2222222222222222222222222222222222222222
check "real_release_guard: a commit ridge runs passes, said in one line" "ok   ridge runs $SHA1, so production may take it
calls: 2" "$(rg_probe 1 $SHA1 $SHA1)"
check "  ridge's function and stack are read in ridge's Region, not production's" "2" "$(rg_probe 1 $SHA1 $SHA1 >/dev/null; grep -c -- "--region $P5" "$WORK/rg.calls")"
check "  a commit neither runs is refused, naming it" "error: no environment that keeps invented data alone (ridge fjord) runs $SHA2, or none that does could be read: a commit reaches production only after one of them runs it (the deploy there first, then this)" "$(rg_probe 1 $SHA1 $SHA2)"
check "  ridge running nothing, or unreadable, and fjord unreadable, refuses" "error: no environment that keeps invented data alone (ridge fjord) runs $SHA1, or none that does could be read: a commit reaches production only after one of them runs it (the deploy there first, then this)|error: no environment that keeps invented data alone (ridge fjord) runs $SHA1, or none that does could be read: a commit reaches production only after one of them runs it (the deploy there first, then this)" \
  "$(rg_probe 1 None $SHA1)|$(rg_probe 1 fail $SHA1)"
check "  ridge gone while fjord runs it passes, named" "ok   fjord runs $SHA1, so production may take it
calls: 3" "$(rg_probe 1 fail $SHA1 FJORD_HELD=$SHA1)"
check "  and so does fjord while ridge runs another" "ok   fjord runs $SHA1, so production may take it
calls: 4" "$(rg_probe 1 $SHA2 $SHA1 FJORD_HELD=$SHA1)"
check "  fjord is asked in its own Region" 2 "$(rg_probe 1 fail $SHA1 FJORD_HELD=$SHA1 >/dev/null; grep -c -- "--region ap-southeast-7" "$WORK/rg.calls")"
for v in RELEASE_BINARY RELEASE_AUDIT_BINARY APP_BUNDLE APP_UI_DIR; do
  check "  $v by hand is refused, before any environment is read" "error: $v is set, and production may hold real data: a binary or a bundle made by hand is never shipped there; release from main's own commit" "$(rg_probe 1 $SHA1 $SHA1 $v=/x)"
  check "    and inside the GitHub job it is not" "ok   ridge runs $SHA1, so production may take it
calls: 2" "$(rg_probe 1 $SHA1 $SHA1 $v=/x GITHUB_ACTIONS=true)"
done
check "  ridge itself (REAL is 0) is not asked: no call, no line, whatever is set" "calls: 0" "$(rg_probe 0 $SHA2 $SHA1 RELEASE_BINARY=/x APP_BUNDLE=/y)"
check "  the tests' marker skips it, as it does real_ok's switches" "calls: 0" "$(rg_probe 1 $SHA2 $SHA1 OPS_TESTS_RUNNING=1 RELEASE_BINARY=/x)"
guard_after_ancestor() { # <script>: exactly one real_release_guard "$sha", after the line that holds the commit to main's
  awk '/merge-base --is-ancestor "\$sha" origin\/main/ { m = NR } /^real_release_guard "\$sha"$/ { c++; g = NR } END { if (c == 1 && m && g > m) print "ok"; else print "calls " c + 0 ", ancestor line " m + 0 ", guard " g + 0 }' "$1"
}
check "release.sh and app.sh call real_release_guard once, after the commit is known to be main's" "ok ok" "$(guard_after_ancestor "$OPS_DIR/release.sh") $(guard_after_ancestor "$OPS_DIR/app.sh")"
# deploy-ruleset.json is the text GitHub's ruleset is made from (the guide's step): the four moves of deploy/*, the admin alone past it
check "the ruleset's text covers refs/heads/deploy/* with its four rules, active, the repository's admin role alone past it" \
  "deploy: only the owner moves it|branch|active|refs/heads/deploy/*||creation,deletion,non_fast_forward,update|5 RepositoryRole always" \
  "$(jq -r '[.name, .target, .enforcement, (.conditions.ref_name.include | join(",")), (.conditions.ref_name.exclude | join(",")), ([.rules[].type] | sort | join(",")), ([.bypass_actors[] | "\(.actor_id) \(.actor_type) \(.bypass_mode)"] | join(","))] | join("|")' "$OPS_DIR/deploy-ruleset.json")"
# shellcheck disable=SC2016 # the line written is a script's text
check "  and a script without the call is read as missing" "calls 0, ancestor line 2, guard 0" "$(printf '%s\n' x 'git merge-base --is-ancestor "$sha" origin/main || die y' >"$WORK/no-guard.sh"; guard_after_ancestor "$WORK/no-guard.sh")"

# store_holdings runs on the box; its remote script is run here with the box's file and curl stood in for, to read what it asks and says
sh_run() { # <held prefixes, space-separated, or -> <present|absent|curlfail>: the remote script's output and exit code, then curl's arguments' line count
  local d=$WORK/holdings held=$1 mode=$2 rc=0 out
  rm -rf "$d"
  mkdir -p "$d/bin" "$d/etc"
  [ "$mode" = absent ] || printf 'SERVICE_CODE=bff\nSERVICE_ACCESS_KEY=thekeyofthebff\n' >"$d/etc/bff.env"
  printf 'INTERNAL_ACCESS_KEY=theinternalkey\nX_SUPER_ADMIN_KEY=theadminkey\n' >"$d/etc/keys.env"
  cat >"$d/bin/curl" <<'STANDIN'
#!/bin/bash
echo "$*" >>"$SH_DIR/curl.args"
cfg=$(cat)
printf '%s\n' "$cfg" >>"$SH_DIR/curl.config"
[ "${SH_MODE:-}" != curlfail ] || exit 22
# c-storage answers 401 to a call without its internal key (services/c-storage/internal/server/server.go), and curl -f exits 22
case $cfg in *'X-Internal-Access-Key: theinternalkey'*) ;; *) exit 22 ;; esac
case $cfg in *'x-access-key: thekeyofthebff'*) ;; *) exit 22 ;; esac
for a in "$@"; do case "$a" in prefix=*) p=${a#prefix=} ;; esac; done
case " $SH_HELD " in
  *" $p "*) printf '{"records":[{"key":"%sabc","data":{},"tag":"t"}],"more":false}' "$p" ;;
  *) printf '{"records":[],"more":false}' ;;
esac
STANDIN
  chmod +x "$d/bin/curl"
  sed -n "/^store_holdings() {/,/^}/p" "$OPS_DIR/lib.sh" | sed -e '1,/<<.REMOTE.$/d' -e '/^REMOTE$/,$d' -e "s#/etc/c-storage/bff.env#$d/etc/bff.env#" -e "s#/etc/c-storage/keys.env#$d/etc/keys.env#" >"$d/remote.sh"
  out=$(SH_DIR=$d SH_HELD=$held SH_MODE=$mode PATH="$d/bin:$PATH" bash -s -- 3180 10.0.0.1 <"$d/remote.sh" 2>&1) || rc=$?
  echo "$rc $out"
}
check "store_holdings' remote script: nothing held reads none" "0 none" "$(sh_run - present)"
check "  a company reads as one" "0 holds: a company" "$(sh_run 'client.' present)"
check "  a company being deleted reads as one" "0 holds: a company being deleted" "$(sh_run 'client-deletion.' present)"
check "  a waiting sign-up reads as one" "0 holds: a waiting sign-up" "$(sh_run 'sign-up.' present)"
check "  all three are named, in order" "0 holds: a company, a company being deleted, a waiting sign-up" "$(sh_run 'sign-up. client. client-deletion.' present)"
check "  a box whose BFF service was never made holds none, and curl is never called" "0 none gone" "$(sh_run - absent | head -n 1) $(file_state "$WORK/holdings/curl.args")"
check "  a curl that fails ends non-zero (the caller counts it as holding)" 22 "$(sh_run 'client.' curlfail | cut -d' ' -f1)"
sh_run 'client.' present >/dev/null
check "  both keys, the service's and the internal one, go in curl's config on stdin, never in an argument; the listing is the BFF's, by prefix, on the box's own address" "3 3 0 0 3" \
  "$(grep -c 'x-access-key: thekeyofthebff' "$WORK/holdings/curl.config") $(grep -c 'X-Internal-Access-Key: theinternalkey' "$WORK/holdings/curl.config") $(grep -c thekeyofthebff "$WORK/holdings/curl.args" || true) $(grep -c theinternalkey "$WORK/holdings/curl.args" || true) $(grep -c 'http://10.0.0.1:3180/api/records/bff' "$WORK/holdings/curl.args")"

echo "== workflows_of names the workflows that reach an environment (the destroy and the remake switch those, never walks.yml)"
check "15: workflows_of ridge names deploy.yml alone" "deploy.yml" "$(workflows_of ridge | tr '\n' ' ' | sed 's/ $//')"
check "  and an environment no workflow names gets nothing" "" "$(workflows_of nowhere)"
wf_odd_shape() { # <file body> [<the file's name>]: workflows_of ridge over a folder holding that one workflow file, "<exit> <the error names the file and the line>"
  local d=$WORK/wfodd rc=0 out f=${2:-odd.yml}
  rm -rf "$d"
  mkdir -p "$d/.github/workflows"
  printf '%b' "$1" >"$d/.github/workflows/$f"
  out=$(REPO_DIR=$d workflows_of ridge 2>&1) || rc=$?
  echo "$rc $(grep -c "^error: $f has an environment: line that is not the plain form.*(line 3:" <<<"$out" || true)"
}
check "25: a workflow naming its environment as a mapping stops workflows_of, naming the file and the line" "1 1" \
  "$(wf_odd_shape 'jobs:\n  d:\n    environment:\n      name: ridge\n')"
check "  a quoted name stops it the same way" "1 1" "$(wf_odd_shape 'jobs:\n  d:\n    environment: "ridge"\n')"
check "  a trailing comment stops it the same way" "1 1" "$(wf_odd_shape 'jobs:\n  d:\n    environment: ridge # the stage\n')"
check "  and the plain line, with comment lines about environments around it, is read" "0 odd.yml" \
  "$(d=$WORK/wfodd; rm -rf "$d"; mkdir -p "$d/.github/workflows"; printf 'jobs:\n  d:\n    # the environment: here is plain\n    environment: ridge\n' >"$d/.github/workflows/odd.yml"; rc=0; out=$(REPO_DIR=$d workflows_of ridge 2>&1) || rc=$?; echo "$rc $out")"

# shellcheck disable=SC2016 # literal workflow expressions, never expanded
{
  GATED='jobs:\n  d:\n    environment: ${{ needs.gate.outputs.env }}\n'
  check "  the gate's expression in another file stops it" "1 1" "$(wf_odd_shape "$GATED")"
  check "  and so does another expression in deploy.yml" "1 1" "$(wf_odd_shape 'jobs:\n  d:\n    environment: ${{ github.ref_name }}\n' deploy.yml)"
  check "  and the gate's expression with a comment after it" "1 1" "$(wf_odd_shape 'jobs:\n  d:\n    environment: ${{ needs.gate.outputs.env }} # any\n' deploy.yml)"
  check "  the gate's expression in deploy.yml reaches every name of the table" "0 0" "$(wf_odd_shape "$GATED" deploy.yml)"
}

echo "== no file the ci workflow runs on its Ubuntu runner uses BSD sed's in-place form (GNU sed reads the empty suffix as the script)"
# ci.yml runs ops/*.sh, walk/*.sh and services/*/scripts/*.sh (ShellCheck, the guards, the deploy) and make check
# in services/c-storage, on GNU sed: `-i` there takes its suffix attached, so a separate empty one is the script.
# The pattern is written so that this line does not match itself.
BSD_SED=$(grep -nE "sed( +-[A-Za-z]+)* +-[A-Za-z]*i +(''|\"\")" "$REPO_DIR"/ops/*.sh "$REPO_DIR"/walk/*.sh "$REPO_DIR"/services/*/scripts/*.sh "$REPO_DIR"/services/c-storage/Makefile "$REPO_DIR"/.github/workflows/*.yml || true)
check "no sed -i with a separate empty suffix in a file the runner runs" "" "$BSD_SED"

echo "== ops/destroy.sh and ops/remake.sh, run whole once on stand-ins for aws, gh, bru and the four children (rows 8 and 18)"
# A clone whose origin is named as GitHub's are, holding this tree's ops/ and workflows, except that the
# four scripts the remake calls are stand-ins: each logs as the real one does, records its call and
# ends green, or red when FAKE_RED names it. The fixtures are parsed alone before any run.
CYC=$E2E/cycle
mkdir -p "$CYC/bin" "$CYC/fx" "$E2E/github.com/test-owner"
git init -q --bare "$E2E/github.com/test-owner/cycle-repo.git"
mkdir -p "$CYC/repo/.github"
cp -R "$OPS_DIR" "$CYC/repo/ops"
# These cases read deploy.yml being switched off, which the destroy does for the last name DEPLOY_ENVS lists: here ridge
# alone is listed. repo3 below holds the real list, with its two names.
sed -i.bak 's/^DEPLOY_ENVS=".*"$/DEPLOY_ENVS="ridge"/' "$CYC/repo/ops/lib.sh"
rm -f "$CYC/repo/ops/lib.sh.bak"
cp -R "$REPO_DIR/.github/workflows" "$CYC/repo/.github/workflows"
# The real workflows name `environment: ridge` in deploy.yml alone (by the gate's output), so a stand-in second one gives the cases their
# two workflows going off and on in order.
cat >"$CYC/repo/.github/workflows/second.yml" <<'SECONDWF'
name: second
on: workflow_dispatch
jobs:
  second:
    runs-on: ubuntu-24.04
    environment: ridge
    steps:
      - run: "true"
SECONDWF
for child in stack release app check; do
  cat >"$CYC/repo/ops/$child.sh" <<'CHILD'
#!/usr/bin/env bash
set -euo pipefail
. "$(dirname "$0")/lib.sh"
name=$(basename "$0" .sh)
env=$1
[ "$name" != stack ] || env=$2
log_start "$name" "$env"
echo "$name.sh $*" >>"${FAKE_STATE:?}/children.calls"
[ "${FAKE_RED:-}" != "$name" ] || die "stand-in $name goes red"
echo "== green"
CHILD
done
git -C "$CYC/repo" init -q
git -C "$CYC/repo" remote add origin "$E2E/github.com/test-owner/cycle-repo.git"
git -C "$CYC/repo" add -A
git -C "$CYC/repo" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m main
git -C "$CYC/repo" push -q origin HEAD:refs/heads/main
# A second clone, with its own origin, whose lib.sh lists one more id a stack delete keeps, to show that an id
# no step of destroy.sh deletes stops it (row 22).
git init -q --bare "$E2E/github.com/test-owner/cycle-repo2.git"
cp -R "$CYC/repo" "$CYC/repo2"
rm -rf "$CYC/repo2/.git"
sed -i.bak 's/^DESTROY_BY_HAND="Box CopyBucket RecordsVolume UiBucket"$/DESTROY_BY_HAND="Box UiBucket CopyBucket RecordsVolume Archive"/' "$CYC/repo2/ops/lib.sh"
rm -f "$CYC/repo2/ops/lib.sh.bak"
git -C "$CYC/repo2" init -q
git -C "$CYC/repo2" remote add origin "$E2E/github.com/test-owner/cycle-repo2.git"
git -C "$CYC/repo2" add -A
git -C "$CYC/repo2" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m main
git -C "$CYC/repo2" push -q origin HEAD:refs/heads/main
# A third, holding the real list, ridge and fjord, and no second workflow: the real tree, whose deploy.yml alone names them.
git init -q --bare "$E2E/github.com/test-owner/cycle-repo3.git"
cp -R "$CYC/repo" "$CYC/repo3"
rm -rf "$CYC/repo3/.git" "$CYC/repo3/.github/workflows/second.yml"
cp "$OPS_DIR/lib.sh" "$CYC/repo3/ops/lib.sh"
git -C "$CYC/repo3" init -q
git -C "$CYC/repo3" remote add origin "$E2E/github.com/test-owner/cycle-repo3.git"
git -C "$CYC/repo3" add -A
git -C "$CYC/repo3" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false commit -q -m main
git -C "$CYC/repo3" push -q origin HEAD:refs/heads/main
FX=$CYC/fx
ACCT=123456789012
jq -nc '{StackSummaries: [{StackName: "ridge", StackStatus: "UPDATE_COMPLETE"}, {StackName: "credo-network", StackStatus: "UPDATE_COMPLETE"}, {StackName: "credo-github", StackStatus: "CREATE_COMPLETE"}]}' >"$FX/stacks.json"
jq -nc '{Stacks: [{StackName: "ridge", StackStatus: "UPDATE_COMPLETE", EnableTerminationProtection: false, Parameters: [{ParameterKey: "Env", ParameterValue: "ridge"}, {ParameterKey: "Network", ParameterValue: "credo-network"}, {ParameterKey: "Repository", ParameterValue: "test-owner/cycle-repo"}], Outputs: [{OutputKey: "BoxId", OutputValue: "i-0box"}]}]}' >"$FX/desc.json"
jq -nc --arg acct "$ACCT" '{StackResourceSummaries: [
  {ResourceType: "AWS::EC2::Subnet", LogicalResourceId: "Subnet", PhysicalResourceId: "subnet-0aaa", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::EC2::Instance", LogicalResourceId: "Box", PhysicalResourceId: "i-0box", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::EC2::SecurityGroup", LogicalResourceId: "BoxGroup", PhysicalResourceId: "sg-0box", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::EC2::SecurityGroup", LogicalResourceId: "BffGroup", PhysicalResourceId: "sg-0bff", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::Logs::LogGroup", LogicalResourceId: "BffLogs", PhysicalResourceId: "/aws/lambda/credo-ridge-bff", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::Logs::LogGroup", LogicalResourceId: "ApiLogs", PhysicalResourceId: "/aws/apigateway/credo-ridge", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::S3::Bucket", LogicalResourceId: "UiBucket", PhysicalResourceId: "ridge-uibucket-abc", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::IAM::Role", LogicalResourceId: "BffRole", PhysicalResourceId: "ridge-BffRole-1", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::IAM::Role", LogicalResourceId: "DeployRole", PhysicalResourceId: "ridge-DeployRole-1", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::Lambda::Function", LogicalResourceId: "Bff", PhysicalResourceId: ("arn:aws:lambda:ap-southeast-5:" + $acct + ":function:credo-ridge-bff"), ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::ApiGatewayV2::Api", LogicalResourceId: "Api", PhysicalResourceId: "api0", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::CloudFront::OriginAccessControl", LogicalResourceId: "UiAccess", PhysicalResourceId: "oac0", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::CloudFront::Function", LogicalResourceId: "UiRewrite", PhysicalResourceId: "credo-ridge-rewrite", ResourceStatus: "CREATE_COMPLETE"},
  {ResourceType: "AWS::CloudFront::Distribution", LogicalResourceId: "Distribution", PhysicalResourceId: "E0DIST", ResourceStatus: "CREATE_COMPLETE"}]}' >"$FX/res.json"
jq -nc '["AWS::EC2::Subnet", "AWS::EC2::Instance", "AWS::EC2::SecurityGroup", "AWS::Logs::LogGroup", "AWS::S3::Bucket", "AWS::IAM::Role", "AWS::Lambda::Function", "AWS::ApiGatewayV2::Api", "AWS::CloudFront::OriginAccessControl", "AWS::CloudFront::Function", "AWS::CloudFront::Distribution"]' >"$FX/types.json"
jq -nc '{State: {Name: "running"}, InstanceType: "t4g.nano", SubnetId: "subnet-0aaa", Tags: [{Key: "Env", Value: "ridge"}, {Key: "Name", Value: "credo-ridge"}], BlockDeviceMappings: [{DeviceName: "/dev/xvda", Ebs: {VolumeId: "vol-0root", DeleteOnTermination: false}}]} | {Reservations: [{Instances: [.]}]}' >"$FX/box.json"
jq -nc '[{id: "eni-1", d: "box interface", i: "i-0box"}, {id: "eni-2", d: "AWS Lambda VPC ENI-credo-ridge-bff", i: null}]' >"$FX/enis.json"
jq -nc '{Volumes: [{VolumeId: "vol-0root", State: "available", Attachments: []}]}' >"$FX/vol.json"
jq -nc '{Volumes: [{VolumeId: "vol-0rec", State: "in-use", Tags: [{Key: "Env", Value: "ridge"}, {Key: "Name", Value: "credo-ridge-records"}], Attachments: []}]}' >"$FX/recvol.json"
jq -nc '{Volumes: [{VolumeId: "vol-0orph", Size: 8, VolumeType: "gp3", Encrypted: true, CreateTime: "2026-11-08T00:00:00Z"}]}' >"$FX/orphans.json"
fx_bad=''
for f in "$FX"/*.json; do jq -e . "$f" >/dev/null 2>&1 || fx_bad="$fx_bad $(basename "$f")"; done
check "the stand-ins' fixtures all parse as JSON" "" "$fx_bad"
cat >"$CYC/bin/aws" <<'STANDIN'
#!/bin/bash
echo "aws $*" >>"${FAKE_STATE:?}/aws.calls"
FX=${FAKE_FX:?}
gone() { echo "An error occurred (NotFound) when calling the operation: 404 not found" >&2; exit 254; }
case "$*" in
  *"sts get-caller-identity"*) echo 123456789012 ;;
  *"describe-snapshots"*"volume-id,Values=vol-0rec"*"Snapshots[].SnapshotId"*) echo snap-0stack ;;
  *"describe-snapshots"*"volume-id,Values=vol-0rec"*) echo 0 ;;
  *"ec2 describe-volumes --volume-ids vol-0rec"*) if [ -e "$FAKE_STATE/stack.gone" ]; then echo "An error occurred (InvalidVolume.NotFound)" >&2; exit 254; fi; cat "$FX/recvol.json" ;;
  *"s3api head-bucket"*"ridge-copybucket-xyz"*) [ ! -e "$FAKE_STATE/copy.gone" ] || gone ;;
  *"s3api list-objects-v2"*"ridge-copybucket-xyz"*) if [ -e "$FAKE_STATE/copy.rm.done" ]; then echo 0; else echo 2; fi ;;
  *"s3 rm"*"ridge-copybucket-xyz"*) touch "$FAKE_STATE/copy.rm.done"; printf 'delete: s3://ridge-copybucket-xyz/Box/records/%s\n' 1 2 ;;
  *"s3api delete-bucket"*"ridge-copybucket-xyz"*) touch "$FAKE_STATE/copy.gone" ;;
  *"cloudformation list-stacks"*) cat "$FX/stacks.json" ;;
  *"cloudformation describe-stacks"*"--query"*) [ ! -e "$FAKE_STATE/stack.gone" ] || gone; echo UPDATE_COMPLETE ;;
  *"cloudformation describe-stacks"*) [ ! -e "$FAKE_STATE/stack.gone" ] || { echo "An error occurred (ValidationError): Stack with id ridge does not exist" >&2; exit 254; }; cat "$FX/desc.json" ;;
  *"list-stack-resources"*) cat "$FX/res.json" ;;
  *"get-template-summary"*) cat "$FX/types.json" ;;
  *"ec2 describe-instances"*"--filters"*) [ -e "$FAKE_STATE/box.gone" ] || echo i-0box ;;
  *"describe-instances --instance-ids"*"Tags[?Key"*) printf 'ridge\tsubnet-0aaa\n' ;;
  *"describe-instances --instance-ids"*"State.Name"*) if [ -e "$FAKE_STATE/box.gone" ]; then echo terminated; else echo running; fi ;;
  *"describe-instances --instance-ids"*) cat "$FX/box.json" ;;
  *"ec2 create-snapshot"*) echo snap-0keep ;;
  *"wait snapshot-completed"*) : ;;
  *"describe-snapshots --snapshot-ids"*) echo completed ;;
  *"ec2 describe-volumes --filters"*) cat "$FX/orphans.json" ;;
  *"describe-snapshots"*) echo 0 ;;
  *"describe-network-interfaces"*) cat "$FX/enis.json" ;;
  *"s3api head-bucket"*) [ ! -e "$FAKE_STATE/stack.gone" ] || gone ;;
  *"get-bucket-tagging"*) echo '{"TagSet":[{"Key":"Env","Value":"ridge"}]}' ;;
  *"get-bucket-versioning"*) echo None ;;
  *"s3api list-objects-v2"*)
    if [ -e "$FAKE_STATE/rm.done" ]; then
      [ -z "${FAKE_LIST_FAIL:-}" ] || { echo "An error occurred (AccessDenied) when calling the ListObjectsV2 operation: denied for arn:aws:iam::123456789012:role/x" >&2; exit 255; }
      echo 0
    else echo 3; fi ;;
  *"s3 rm"*) touch "$FAKE_STATE/rm.done"; printf 'delete: s3://ridge-uibucket-abc/f%s\n' 1 2; [ -n "${FAKE_RM_SHORT:-}" ] || echo 'delete: s3://ridge-uibucket-abc/f3' ;;
  *"logs describe-log-groups"*"length(@)"*) if [ -e "$FAKE_STATE/stack.gone" ]; then echo 0; else echo 1; fi ;;
  *"logs describe-log-groups"*"/aws/lambda/credo-ridge"*) echo /aws/lambda/credo-ridge-bff ;;
  *"logs describe-log-groups"*) echo /aws/apigateway/credo-ridge ;;
  *"ec2 terminate-instances"*) : ;;
  *"wait instance-terminated"*) touch "$FAKE_STATE/box.gone" ;;
  *"ec2 describe-volumes --volume-ids"*) if [ -e "$FAKE_STATE/vol.gone" ]; then echo "An error occurred (InvalidVolume.NotFound)" >&2; exit 254; fi; cat "$FX/vol.json" ;;
  *"wait volume-available"*) : ;;
  *"ec2 delete-volume"*) touch "$FAKE_STATE/vol.gone" ;;
  *"cloudformation delete-stack"*)
    [ -z "${FAKE_DELETE_DENIED:-}" ] || { echo "An error occurred (AccessDenied) when calling the DeleteStack operation: User: arn:aws:sts::123456789012:assumed-role/admin/me is not authorized to perform: cloudformation:DeleteStack" >&2; exit 254; } ;;
  *"wait stack-delete-complete"*) touch "$FAKE_STATE/stack.gone" ;;
  *"cloudfront get-distribution"* | *"lambda get-function"* | *"apigatewayv2 get-api"* | *"get-origin-access-control"* | *"cloudfront describe-function"* | *"iam get-role"* | *"describe-security-groups"* | *"describe-subnets"*) gone ;;
  *) echo "stand-in aws: unknown: $*" >&2; exit 1 ;;
esac
STANDIN
cat >"$CYC/bin/gh" <<'STANDIN'
#!/bin/bash
echo "gh $*" >>"${FAKE_STATE:?}/gh.calls"
case "$*" in
  "auth status"*) [ -z "${FAKE_GH_OUT:-}" ] || exit 1; exit 0 ;;
  "workflow list"*)
    for f in "$FAKE_STATE"/wf.*; do printf '%s %s\n' "${f##*/wf.}" "$(cat "$f")"; done |
      jq -R -s -c 'split("\n") | map(select(length > 0) | split(" ")) | map({name: .[0], path: (".github/workflows/" + .[0]), state: .[1]})' ;;
  "workflow disable "*) echo disabled_manually >"$FAKE_STATE/wf.$3" ;;
  "workflow enable "*) [ "${FAKE_ENABLE_FAIL:-}" != "$3" ] || { echo "HTTP 502: Bad gateway" >&2; exit 1; }; echo active >"$FAKE_STATE/wf.$3" ;;
  "run list"*) if [ -n "${FAKE_RUN:-}" ] && [[ "$*" == *in_progress* ]]; then echo '[{"databaseId":1,"workflowName":"ci","status":"in_progress","url":"https://example.test/run/1"}]'; elif [ -n "${FAKE_RUN_QUEUED:-}" ] && [[ "$*" == *queued* ]]; then echo '[{"databaseId":2,"workflowName":"second","status":"queued","url":"https://example.test/run/2"}]'; elif [ -n "${FAKE_RUN_LATE:-}" ] && [[ "$*" == *in_progress* ]] && grep -q disabled_manually "$FAKE_STATE/wf.deploy.yml"; then echo '[{"databaseId":3,"workflowName":"ci","status":"in_progress","url":"https://example.test/run/3"}]'; else echo '[]'; fi ;;
  *) echo "stand-in gh: unknown: $*" >&2; exit 1 ;;
esac
STANDIN
cat >"$CYC/bin/bru" <<'STANDIN'
#!/bin/sh
echo "${FAKE_BRU:-4.2.0}"
STANDIN
chmod +x "$CYC/bin/aws" "$CYC/bin/gh" "$CYC/bin/bru"
cycle_run() { # <state name> <initial workflow state> <typed text> <script> <args…>: the script whole in the clone; terminal output in $S/out
  local name=$1 wf=$2 typed=$3 f
  shift 3
  e2e_fresh "$name"
  export FAKE_FX=$FX
  for f in "$CYC"/repo/.github/workflows/*.yml; do echo "$wf" >"$S/wf.$(basename "$f")"; done
  RC=0
  (cd "$CYC/repo" && PATH="$CYC/bin:$PATH" RIDGE_SCRIPTS_DIR=/x OPS_TEST_NO_TTY=1 bash "ops/$1" "${@:2}") <<<"$typed" >"$S/out" 2>&1 || RC=$?
}
cycle_case() { # <state name> <initial workflow state> <typed text> <script> <args…>: as cycle_run, with CASE_FX (fixtures), CASE_SETUP (run in the state folder first), CASE_ENV (KEY=VALUE words) CASE_NOTTY (set: no test switch), CASE_REPO (the clone) and CASE_BIN (the stand-ins)
  local name=$1 wf=$2 typed=$3 f
  shift 3
  e2e_fresh "$name"
  export FAKE_FX=${CASE_FX:-$FX}
  for f in "$CYC"/repo/.github/workflows/*.yml; do echo "$wf" >"$S/wf.$(basename "$f")"; done
  if [ -n "${CASE_SETUP:-}" ]; then (cd "$S" && eval "$CASE_SETUP"); fi
  RC=0
  (
    cd "$CYC/${CASE_REPO:-repo}"
    export PATH="${CASE_BIN:-$CYC/bin}:$PATH" RIDGE_SCRIPTS_DIR=/x
    unset OPS_TEST_NO_TTY
    [ -n "${CASE_NOTTY:-}" ] || export OPS_TEST_NO_TTY=1
    for kv in ${CASE_ENV:-}; do export "${kv?}"; done
    bash "ops/$1" "${@:2}"
  ) <<<"$typed" >"$S/out" 2>&1 || RC=$?
}
cycle_run destroy-whole active ridge destroy.sh ridge
check "8: the destroy on a whole ridge: exit 0, its verdict, the log ending on its exit" "0 1 == exit 0" \
  "$RC $(grep -c '^== verdict: ridge is destroyed, deploy.yml and second.yml are off$' "$OPS_LOG_DIR"/*.log || true) $(tail -n 1 "$OPS_LOG_DIR"/*.log)"
check "  it deleted in the one-off's order: the box, its disk, the bucket's files, the stack" "wait instance-terminated,ec2 delete-volume,s3 rm,cloudformation delete-stack," \
  "$(grep -oE -e 'wait instance-terminated|ec2 delete-volume|s3 rm|cloudformation delete-stack' "$S/aws.calls" | tr '\n' ',')"
check "  deploy.yml and second.yml are off, walks.yml stays on (so does walk.yml, which names no environment), no workflow file is deleted (the six: ci, deploy, docs, second, walk, walks)" "disabled_manually disabled_manually active 6" \
  "$(cat "$S/wf.deploy.yml") $(cat "$S/wf.second.yml") $(cat "$S/wf.walks.yml") $(find "$CYC/repo/.github/workflows" -type f | wc -l | tr -d ' ')"
check "  ci.yml stays active: the checks go on while ridge is down" "active 0" "$(cat "$S/wf.ci.yml") $(grep -c 'workflow disable ci.yml' "$S/gh.calls" || true)"
check "  the account id is in neither the log nor the terminal" 0 "$(cat "$OPS_LOG_DIR"/*.log "$S/out" | grep -cF "$ACCT" || true)"
check "  the bucket's three deletes were counted against the three files" 1 "$(grep -c '^   AWS reported 3 delete(s); 3 file(s) were counted before$' "$OPS_LOG_DIR"/*.log || true)"
echo "== the destroy's guards, each on its own case (rows 1 to 7 and 9 to 14)"
destroy_calls() { cat "$S/aws.calls" "$S/gh.calls" 2>/dev/null | grep -cE 'terminate-instances|delete-volume|s3 rm|delete-stack|delete-log-group|workflow disable|create-snapshot' || true; }
wf_states() { echo "$(cat "$S/wf.deploy.yml") $(cat "$S/wf.second.yml") $(cat "$S/wf.walks.yml")"; }
# rows 4, 9 and 13 read the whole run above (the state folder and logs of destroy-whole are still the current ones)
check "4: it disabled deploy.yml and second.yml, in that order, and nothing else" "gh workflow disable deploy.yml,gh workflow disable second.yml," \
  "$(grep '^gh workflow disable' "$S/gh.calls" | sed 's/ --repo.*//' | tr '\n' ',')"
check "  after the typed name, never before" "after" \
  "$(awk '/^   typed: /{t=NR} /^   disabling /{if(!d)d=NR} END{print (t&&d&&t<d)?"after":"not after"}' "$OPS_LOG_DIR"/*.log)"
check "  and it deleted no workflow file" 0 "$(grep -cE 'workflow delete|api .*DELETE|workflows/' "$S/gh.calls" || true)"
check "9: the account id is in neither the log nor the terminal, and the listing's twelve digits were hidden" "0 0 yes" \
  "$(grep -cF "$ACCT" "$OPS_LOG_DIR"/*.log || true) $(grep -cF "$ACCT" "$S/out" || true) $([ "$(grep -c '<12 digits>' "$OPS_LOG_DIR"/*.log || true)" -ge 1 ] && echo yes || echo no)"
check "13: without the switch no snapshot is taken" 0 "$(grep -c 'create-snapshot' "$S/aws.calls" || true)"

# walks is the one other environment a workflow names (walks.yml), so only the refusal itself, never the
# missing workflow file, can stop it before the first call
cycle_case destroy-walks active ridge destroy.sh walks
check "1: an environment but ridge is refused, in the script's words" "1 1" "$RC $(grep -c '^error: destroy.sh destroys only the environments that keep invented data alone (ridge fjord)' "$S/out" || true)"
check "  before any aws or gh call" "gone gone" "$(file_state "$S/aws.calls") $(file_state "$S/gh.calls")"
CASE_NOTTY=1 cycle_case destroy-notty active ridge destroy.sh ridge
check "2: without a terminal it refuses, saying so" "1 1" "$RC $(grep -c '^error: no terminal on the input' "$S/out" || true)"
check "  and made no aws or gh call" "gone gone" "$(file_state "$S/aws.calls") $(file_state "$S/gh.calls")"
cycle_case destroy-wrong active nope destroy.sh ridge
check "3: a typed word other than ridge ends it, saying nothing was changed" "1 1" "$RC $(grep -c "^== STOPPED: the typed name was not 'ridge'" "$S/out" || true)"
check "  with no workflow disabled" "active active active" "$(wf_states)"
check "  and nothing deleted" 0 "$(destroy_calls)"
CASE_ENV=FAKE_RUN=1 cycle_case destroy-running active ridge destroy.sh ridge
check "5: a run in progress stops it before the name is asked" "1 1 0" "$RC $(grep -c '^== STOPPED: a workflow run is still in progress or queued' "$S/out" || true) $(grep -c '^   > ' "$S/out" || true)"
check "  with no workflow disabled and nothing deleted" "active active active 0" "$(wf_states) $(destroy_calls)"
CASE_ENV=FAKE_RUN_QUEUED=1 cycle_case destroy-queued active ridge destroy.sh ridge
check "  a queued run stops it the same way" "1 1 active active active 0" "$RC $(grep -c '^== STOPPED: a workflow run is still in progress or queued' "$S/out" || true) $(wf_states) $(destroy_calls)"
FX6=$CYC/fx-strange
cp -R "$FX" "$FX6"
jq -c '.StackResourceSummaries += [{ResourceType: "AWS::SNS::Topic", LogicalResourceId: "Odd", PhysicalResourceId: "odd", ResourceStatus: "CREATE_COMPLETE"}]' "$FX/res.json" >"$FX6/res.json"
CASE_FX=$FX6 cycle_case destroy-strange active ridge destroy.sh ridge
check "6: a type origin/main's env.yml does not declare is refused, naming it" "1 1" "$RC $(grep -c '^== STOPPED: the stack holds resources of a type env.yml does not declare: AWS::SNS::Topic Odd' "$S/out" || true)"
check "  with nothing destroyed and no workflow disabled" "0 active active active" "$(destroy_calls) $(wf_states)"
FX7=$CYC/fx-env
cp -R "$FX" "$FX7"
jq -c '.Stacks[0].Parameters |= map(if .ParameterKey == "Env" then .ParameterValue = "crest" else . end)' "$FX/desc.json" >"$FX7/desc.json"
CASE_FX=$FX7 cycle_case destroy-env active ridge destroy.sh ridge
check "7: a stack whose Env parameter is not ridge is refused" "1 1" "$RC $(grep -c "^== STOPPED: stack ridge has parameter Env='crest', not 'ridge'" "$S/out" || true)"
check "  with nothing destroyed and no workflow disabled" "0 active active active" "$(destroy_calls) $(wf_states)"
CASE_ENV=FAKE_LIST_FAIL=1 cycle_case destroy-listfail active ridge destroy.sh ridge
check "10: a failed read of the bucket after emptying stops before the stack delete" "1 0" "$RC $(grep -c 'cloudformation delete-stack' "$S/aws.calls" || true)"
check "  and AWS's own words are in the log, the account id not" "1 0" "$(grep -c 'AccessDenied' "$OPS_LOG_DIR"/*.log || true) $(cat "$OPS_LOG_DIR"/*.log "$S/out" | grep -cF "$ACCT" || true)"
CASE_ENV=FAKE_RM_SHORT=1 cycle_case destroy-short active ridge destroy.sh ridge
check "11: two deletes against three files counted stops before the stack delete, saying so" "1 1 0" \
  "$RC $(grep -c '^== STOPPED: bucket ridge-uibucket-abc: 2 delete(s) reported against 3 file(s) counted before' "$S/out" || true) $(grep -c 'cloudformation delete-stack' "$S/aws.calls" || true)"
FX12=$CYC/fx-nostack
cp -R "$FX" "$FX12"
jq -nc '{StackSummaries: [{StackName: "credo-network", StackStatus: "UPDATE_COMPLETE"}, {StackName: "credo-github", StackStatus: "CREATE_COMPLETE"}]}' >"$FX12/stacks.json"
CASE_FX=$FX12 CASE_SETUP='touch box.gone' cycle_case destroy-nostack active ridge destroy.sh ridge
check "12: with no stack and no ridge box it ends 0 on its own verdict, the log ending on its exit" "0 1 == exit 0" \
  "$RC $(grep -c "^== verdict: ridge's stack and box were already gone" "$OPS_LOG_DIR"/*.log || true) $(tail -n 1 "$OPS_LOG_DIR"/*.log)"
check "  it lists the unattached disk, asks no name and changes no workflow" "1 0 active active active" \
  "$(grep -c 'vol-0orph' "$S/out" || true) $(grep -c '^   > ' "$S/out" || true) $(wf_states)"
check "  and deletes nothing" 0 "$(destroy_calls)"
CASE_ENV=RIDGE_KEEP_DISK_SNAPSHOT=1 cycle_case destroy-keep active ridge destroy.sh ridge
check "13: RIDGE_KEEP_DISK_SNAPSHOT=1 takes one snapshot, before the box goes, and the run ends 0" "0 create-snapshot,terminate-instances," \
  "$RC $(grep -oE -e 'create-snapshot|terminate-instances' "$S/aws.calls" | tr '\n' ',')"
CASE_ENV=RIDGE_KEEP_DISK_SNAPSHOT=2 cycle_case destroy-keep2 active ridge destroy.sh ridge
check "  a value but 0 or 1 is refused before any call" "1 1 gone" "$RC $(grep -c '^error: RIDGE_KEEP_DISK_SNAPSHOT must be 0 or 1' "$S/out" || true) $(file_state "$S/aws.calls")"
FX21=$CYC/fx-repo
cp -R "$FX" "$FX21"
jq -c '.Stacks[0].Parameters |= map(if .ParameterKey == "Repository" then .ParameterValue = "someone-else/other-repo" else . end)' "$FX/desc.json" >"$FX21/desc.json"
CASE_FX=$FX21 cycle_case destroy-repo active ridge destroy.sh ridge
check "21: a stack whose Repository parameter is another repository's is refused before the name is asked, saying nothing was destroyed" "1 1 0" \
  "$RC $(grep -c "^== STOPPED: stack ridge has Repository parameter 'someone-else/other-repo', but this clone's origin is 'test-owner/cycle-repo'.* Nothing was destroyed\.$" "$S/out" || true) $(grep -c '^   > ' "$S/out" || true)"
check "  with nothing destroyed and no workflow disabled" "0 active active active" "$(destroy_calls) $(wf_states)"
FX21B=$CYC/fx-repo-empty
cp -R "$FX" "$FX21B"
jq -c '.Stacks[0].Parameters |= map(select(.ParameterKey != "Repository"))' "$FX/desc.json" >"$FX21B/desc.json"
CASE_FX=$FX21B cycle_case destroy-repo-empty active ridge destroy.sh ridge
check "  a stack with no Repository parameter is refused the same way" "1 1 0" "$RC $(grep -c "^== STOPPED: stack ridge has Repository parameter 'empty'" "$S/out" || true) $(destroy_calls)"
FX22=$CYC/fx-repo2
cp -R "$FX" "$FX22"
jq -c '.Stacks[0].Parameters |= map(if .ParameterKey == "Repository" then .ParameterValue = "test-owner/cycle-repo2" else . end)' "$FX/desc.json" >"$FX22/desc.json"
CASE_FX=$FX22 CASE_REPO=repo2 cycle_case destroy-byhand active ridge destroy.sh ridge
check "22: an id the list names that no step deletes stops it before the name is asked, naming the id" "1 1 0 0" \
  "$RC $(grep -c '^== STOPPED: DESTROY_BY_HAND (ops/lib.sh) lists Archive, and no step of this script deletes it\. Nothing was destroyed' "$S/out" || true) $(grep -c '^   > ' "$S/out" || true) $(destroy_calls)"
CASE_ENV=FAKE_RUN_LATE=1 cycle_case destroy-late active ridge destroy.sh ridge
check "23: a run that starts after the workflows go off stops it before any delete, and the stop says the two are off and how to turn them on" "1 1 disabled_manually disabled_manually active 0 1" \
  "$RC $(grep -c '^== STOPPED: a workflow run is still in progress or queued' "$S/out" || true) $(wf_states) $(grep -cE 'terminate-instances|delete-volume|s3 rm|delete-stack' "$S/aws.calls" || true) $(grep -c '^-- This run stopped after the workflows (deploy.yml and second.yml) were switched off, and they are still off\..*ops/remake.sh ridge\.$' "$OPS_LOG_DIR"/*.log || true)"
CASE_ENV=FAKE_DELETE_DENIED=1 cycle_case destroy-denied active ridge destroy.sh ridge
check "  a command failing under set -e after the disable says so too, and AWS's words are kept" "nonzero 1 1" \
  "$([ "$RC" != 0 ] && echo nonzero || echo "$RC") $(grep -c 'AccessDenied' "$OPS_LOG_DIR"/*.log || true) $(grep -c '^-- This run stopped after the workflows (deploy.yml and second.yml) were switched off' "$OPS_LOG_DIR"/*.log || true)"
check "24: and the account id AWS quoted in that error is in neither the log nor the terminal" "0 0" \
  "$(grep -cF "$ACCT" "$OPS_LOG_DIR"/*.log || true) $(grep -cF "$ACCT" "$S/out" || true)"
check "  and a run that finished says nothing of the kind" 0 "$(cat "$E2E"/logs-destroy-whole/*.log | grep -c 'This run stopped after the workflows' || true)"
# two names in DEPLOY_ENVS (repo3): the destroy goes through, and deploy.yml, which deploys the other too, stays on
FX3=$CYC/fx-two
cp -R "$FX" "$FX3"
jq -c '.Stacks[0].Parameters |= map(if .ParameterKey == "Repository" then .ParameterValue = "test-owner/cycle-repo3" else . end)' "$FX/desc.json" >"$FX3/desc.json"
CASE_FX=$FX3 CASE_REPO=repo3 cycle_case destroy-two active ridge destroy.sh ridge
check "  while DEPLOY_ENVS holds a second name the destroy goes through, leaves deploy.yml on and says so" "0 1 1 0" \
  "$RC $(grep -c '^== verdict: ridge is destroyed, deploy.yml stays on for fjord$' "$S/out" || true) $(grep -c 'cloudformation delete-stack --stack-name ridge' "$S/aws.calls" || true) $(grep -c 'workflow disable' "$S/gh.calls" || true)"
check "  deploy.yml is still active, and the run was looked for before the name and after it" "active 4" \
  "$(cat "$S/wf.deploy.yml") $(grep -c '^gh run list' "$S/gh.calls" || true)"
CASE_FX=$FX3 CASE_REPO=repo3 CASE_ENV=FAKE_RUN=1 cycle_case destroy-two-running active ridge destroy.sh ridge
check "  and a run in progress still stops it before the name is asked" "1 0 0" "$RC $(grep -c '^   > ' "$S/out" || true) $(destroy_calls)"

# the second name, end to end: the same stand-ins and fixtures renamed to fjord, with a stack of ridge's beside it
mkdir -p "$CYC/bin-fjord" "$CYC/fx-fjord"
sed 's/ridge/fjord/g' "$CYC/bin/aws" >"$CYC/bin-fjord/aws"
cp "$CYC/bin/gh" "$CYC/bin/bru" "$CYC/bin-fjord/"
chmod +x "$CYC/bin-fjord/aws"
for f in "$FX3"/*.json; do sed 's/ridge/fjord/g' "$f" >"$CYC/fx-fjord/$(basename "$f")"; done
FXF=$CYC/fx-fjord
jq -c '.StackSummaries += [{StackName: "ridge", StackStatus: "UPDATE_COMPLETE"}]' "$FXF/stacks.json" >"$FXF/stacks.tmp" && mv "$FXF/stacks.tmp" "$FXF/stacks.json"
fjord_case() { # <state name> <typed text> <fixtures>
  CASE_FX=$3 CASE_REPO=repo3 CASE_BIN=$CYC/bin-fjord cycle_case "$1" active "$2" destroy.sh fjord
}
fjord_case destroy-fjord fjord "$FXF"
check "  the destroy of fjord runs end to end: the box, its disk, the bucket's files and the stack fjord" "0 wait instance-terminated,ec2 delete-volume,s3 rm,cloudformation delete-stack, 1" \
  "$RC $(grep -oE -e 'wait instance-terminated|ec2 delete-volume|s3 rm|cloudformation delete-stack' "$S/aws.calls" | tr '\n' ',') $(grep -c '^== verdict: fjord is destroyed, deploy.yml stays on for ridge$' "$S/out" || true)"
check "  no call names anything of ridge's, and no workflow is switched off" "0 0" \
  "$(grep -c 'ridge' "$S/aws.calls" || true) $(grep -c 'workflow disable' "$S/gh.calls" || true)"
fjord_case destroy-fjord-wrong ridge "$FXF"
check "  ridge typed for fjord ends it with nothing destroyed" "1 1 0" \
  "$RC $(grep -c "^== STOPPED: the typed name was not 'fjord'" "$S/out" || true) $(destroy_calls)"
FXG=$CYC/fx-fjord-bucket
cp -R "$FXF" "$FXG"
jq -c '(.StackResourceSummaries[] | select(.LogicalResourceId == "UiBucket") | .PhysicalResourceId) = "ridge-uibucket-abc"' "$FXF/res.json" >"$FXG/res.json"
fjord_case destroy-fjord-bucket fjord "$FXG"
check "  a bucket of ridge's name in fjord's stack stops it before the name is asked, nothing destroyed" "1 1 0 0" \
  "$RC $(grep -c "^== STOPPED: the UI bucket is named 'ridge-uibucket-abc', not fjord-uibucket-<random>" "$S/out" || true) $(grep -c '^   > ' "$S/out" || true) $(destroy_calls)"
FXH=$CYC/fx-fjord-copy
cp -R "$FXF" "$FXH"
jq -c '.StackResourceSummaries += [{ResourceType: "AWS::S3::Bucket", LogicalResourceId: "CopyBucket", PhysicalResourceId: "ridge-copybucket-xyz", ResourceStatus: "CREATE_COMPLETE"}]' "$FXF/res.json" >"$FXH/res.json"
fjord_case destroy-fjord-copy fjord "$FXH"
check "  and so does ridge's copy bucket there" "1 1 0 0" \
  "$RC $(grep -c "^== STOPPED: the copy bucket is named 'ridge-copybucket-xyz', not fjord-copybucket-<random>" "$S/out" || true) $(grep -c '^   > ' "$S/out" || true) $(destroy_calls)"
# unlisted_keepers <template json> <the destroy's list>: every resource a stack delete keeps, and every bucket, that the list lacks
unlisted_keepers() {
  jq -r --arg list "$2" '.Resources | to_entries[]
    | select((.value.DeletionPolicy // "" | IN("Retain", "RetainExceptOnCreate", "Snapshot")) or .value.Type == "AWS::S3::Bucket")
    | .key | select(. as $k | ($list | split(" ") | index($k)) == null)' "$1" | tr '\n' ' ' | sed 's/ $//'
}
BY_HAND_LIST=$DESTROY_BY_HAND
check "14: the template's keepers read as JSON are the box, the copy bucket, the records disk and the UI bucket (so the list below is read from something)" "Box CopyBucket RecordsVolume UiBucket" "$(unlisted_keepers "$WORK/env.json" "")"
check "  every env.yml resource a stack delete keeps, and every bucket, is in the destroy's list" "" "$(unlisted_keepers "$WORK/env.json" "$BY_HAND_LIST")"
jq '.Resources.ArchiveBucket = {Type: "AWS::S3::Bucket", DeletionPolicy: "Retain"} | .Resources.ArchiveVolume = {Type: "AWS::EC2::Volume", DeletionPolicy: "Snapshot"}' "$WORK/env.json" >"$WORK/env-more.json"
check "  and a template with one more retained bucket and one more snapshotted volume added names both" "ArchiveBucket ArchiveVolume" "$(unlisted_keepers "$WORK/env-more.json" "$BY_HAND_LIST")"

# a ridge that holds the copy: the stack also lists the copy bucket and the records disk, which the box has attached
FXC=$CYC/fx-copy
cp -R "$FX" "$FXC"
jq -c '.StackResourceSummaries += [{ResourceType: "AWS::S3::Bucket", LogicalResourceId: "CopyBucket", PhysicalResourceId: "ridge-copybucket-xyz", ResourceStatus: "CREATE_COMPLETE"}, {ResourceType: "AWS::EC2::Volume", LogicalResourceId: "RecordsVolume", PhysicalResourceId: "vol-0rec", ResourceStatus: "CREATE_COMPLETE"}]' "$FX/res.json" >"$FXC/res.json"
jq -c '. += ["AWS::EC2::Volume"]' "$FX/types.json" >"$FXC/types.json"
jq -c '.Reservations[0].Instances[0].BlockDeviceMappings += [{DeviceName: "/dev/sdf", Ebs: {VolumeId: "vol-0rec", DeleteOnTermination: false}}]' "$FX/box.json" >"$FXC/box.json"
CASE_FX=$FXC cycle_case destroy-copy active ridge destroy.sh ridge
check "8b: the destroy on a ridge that holds the copy: exit 0, then the order: the box, the root disk, the UI bucket's files, the copy bucket's files and the bucket, the stack" "0 wait instance-terminated,ec2 delete-volume,s3 rm,s3 rm,s3api delete-bucket,cloudformation delete-stack," \
  "$RC $(grep -oE -e 'wait instance-terminated|ec2 delete-volume|s3 rm|s3api delete-bucket|cloudformation delete-stack' "$S/aws.calls" | tr '\n' ',')"
check "  the records disk is never deleted by hand: only the root disk is, and the stack delete's snapshot of it is read back" "1 0 1" \
  "$(grep -c 'delete-volume --volume-id vol-0root' "$S/aws.calls" || true) $(grep -c 'delete-volume --volume-id vol-0rec' "$S/aws.calls" || true) $(grep -c '^   read back: the snapshot(s) of the records disk, kept until you delete them: snap-0stack$' "$S/out" || true)"
check "  the copy bucket's two deletes were counted against its two files, and it is read back as gone (after its delete, and again at the last read)" "1 2" \
  "$(grep -c '^   AWS reported 2 delete(s); 2 file(s) were counted before$' "$S/out" || true) $(grep -c '^   read back: bucket ridge-copybucket-xyz is gone$' "$S/out" || true)"
check "  and the words no longer say the records are one file on the root disk with no copy" "0 0" \
  "$(grep -c 'one SQLite file on the box.s root disk' "$S/out" || true) $(grep -c 'holds no backup and no copy job' "$S/out" || true)"
FXD=$CYC/fx-disks
cp -R "$FXC" "$FXD"
jq -c '.Reservations[0].Instances[0].BlockDeviceMappings += [{DeviceName: "/dev/sdg", Ebs: {VolumeId: "vol-0stray", DeleteOnTermination: false}}]' "$FXC/box.json" >"$FXD/box.json"
CASE_FX=$FXD cycle_case destroy-stray active ridge destroy.sh ridge
check "  a box with a disk beyond its root and the records disk is refused before the name is asked, nothing destroyed" "1 1 0 0" \
  "$RC $(grep -c '^== STOPPED: box i-0box has attached disks other than its root disk and the stack.s records disk (vol-0stray)' "$S/out" || true) $(grep -c '^   > ' "$S/out" || true) $(grep -cE 'terminate-instances|delete-volume|s3 rm|delete-bucket|delete-stack' "$S/aws.calls" || true)"
FXE=$CYC/fx-copyname
cp -R "$FXC" "$FXE"
jq -c '(.StackResourceSummaries[] | select(.LogicalResourceId == "CopyBucket") | .PhysicalResourceId) = "someone-elses-bucket"' "$FXC/res.json" >"$FXE/res.json"
CASE_FX=$FXE cycle_case destroy-copyname active ridge destroy.sh ridge
check "  a copy bucket not named as ridge's stack names it is refused before the name is asked, nothing destroyed" "1 1 0 0" \
  "$RC $(grep -c "^== STOPPED: the copy bucket is named 'someone-elses-bucket', not ridge-copybucket-<random>" "$S/out" || true) $(grep -c '^   > ' "$S/out" || true) $(grep -cE 'terminate-instances|delete-volume|s3 rm|delete-bucket|delete-stack' "$S/aws.calls" || true)"

cycle_run remake-whole disabled_manually '' remake.sh ridge
check "18: the remake on a stack that is down: exit 0, ending == green then == exit 0" "0 == green == exit 0" \
  "$RC $(tail -n 2 "$OPS_LOG_DIR"/*-remake-ridge.log | tr '\n' ' ' | sed 's/ $//')"
check "  it ran the stack, the release, the app and the check, in that order" "stack.sh env ridge,release.sh ridge,app.sh ridge,check.sh ridge," \
  "$(tr '\n' ',' <"$S/children.calls")"
check "  and turned the two workflows on, read back active, walks.yml untouched" "active active disabled_manually" \
  "$(cat "$S/wf.deploy.yml") $(cat "$S/wf.second.yml") $(cat "$S/wf.walks.yml")"
check "  its log holds its own lines only: four steps named with their logs, one == green, no child's line" "4 1 0" \
  "$(grep -c '^-- step [1-4]/5: ops/.* ended with exit 0; its log: .*-ridge.log$' "$OPS_LOG_DIR"/*-remake-ridge.log || true) $(grep -c '^== green$' "$OPS_LOG_DIR"/*-remake-ridge.log || true) $(grep -c 'stand-in' "$OPS_LOG_DIR"/*-remake-ridge.log || true)"

check "20: its closing says ridge holds no operator and no demo copy, and gives the operator's command as the next step" "1 1" \
  "$(grep -c '^== ridge is remade from main and checked. It is empty: it holds no operator and no demo copy.$' "$OPS_LOG_DIR"/*-remake-ridge.log || true) $(grep -cE '^ +cd .* && bash .*/ops/operator.sh ridge$' "$OPS_LOG_DIR"/*-remake-ridge.log || true)"
# two names in DEPLOY_ENVS (repo3): the destroy left deploy.yml on, so the remake reads it and enables nothing
CASE_REPO=repo3 cycle_case remake-two-on active '' remake.sh ridge
check "  with two names listed and the workflow already on, the remake is green, says so and asks gh to enable nothing" "0 1 0" \
  "$RC $(grep -c '^deploy.yml is already on$' "$S/out" || true) $(grep -c 'workflow enable' "$S/gh.calls" || true)"
echo "== the remake's guards, each on its own case (rows 16, 17 and 19)"
remake_calls() { cat "$S/aws.calls" "$S/gh.calls" "$S/children.calls" 2>/dev/null | grep -cE 'stack.sh|release.sh|app.sh|check.sh|workflow enable|cloudformation|get-caller' || true; }
cycle_case remake-crest disabled_manually '' remake.sh crest
check "16: an environment but ridge is refused, in the script's words" "1 1" "$RC $(grep -c '^error: remake.sh remakes only the environments that keep invented data alone (ridge fjord)' "$S/out" || true)"
check "  before any call, a child's or gh's or aws's" "0 gone gone" "$(remake_calls) $(file_state "$S/aws.calls") $(file_state "$S/gh.calls")"
CASE_ENV=FAKE_GH_OUT=1 cycle_case remake-nogh disabled_manually '' remake.sh ridge
check "17: gh not logged in is refused, saying so, before the first step" "1 1 0" "$RC $(grep -c '^error: gh is not logged in' "$S/out" || true) $(remake_calls)"
CASE_ENV=FAKE_BRU=3.0.0 cycle_case remake-nobru disabled_manually '' remake.sh ridge
check "  a Bruno CLI of another version is refused the same way" "1 1 0" "$RC $(grep -c '^error: needs Bruno CLI 4.2.0, found 3.0.0' "$S/out" || true) $(remake_calls)"
CASE_ENV=RIDGE_SCRIPTS_DIR= cycle_case remake-nopnpm disabled_manually '' remake.sh ridge
check "  pnpm install not done is refused the same way" "1 1 0" "$RC $(grep -c '^error: needs pnpm install done' "$S/out" || true) $(remake_calls)"
CASE_ENV=FAKE_RED=release cycle_case remake-red disabled_manually '' remake.sh ridge
check "19: a red at the release stops it there: the app and the check never ran" "1 stack.sh env ridge,release.sh ridge," "$RC $(tr '\n' ',' <"$S/children.calls")"
check "  the workflows stay off and none was enabled" "disabled_manually disabled_manually disabled_manually 0" "$(wf_states) $(cat "$S/gh.calls" 2>/dev/null | grep -c 'workflow enable' || true)"
check "  and the log's last two lines name the step, then the exit" "1 == exit 1" \
  "$(tail -n 2 "$OPS_LOG_DIR"/*-remake-ridge.log | grep -c '^== stopped at step 2/5, ops/release.sh (exit 1)' || true) $(tail -n 1 "$OPS_LOG_DIR"/*-remake-ridge.log)"
CASE_ENV=FAKE_ENABLE_FAIL=second.yml cycle_case remake-enablefail disabled_manually '' remake.sh ridge
check "26: a gh enable that fails on second.yml after deploy.yml ends it on the stop line naming step 5 and the workflows, with deploy.yml on and second.yml off" "1 1 active disabled_manually" \
  "$RC $(tail -n 2 "$OPS_LOG_DIR"/*-remake-ridge.log | grep -c '^== stopped at step 5/5, the workflows: second.yml: gh could not enable it' || true) $(cat "$S/wf.deploy.yml") $(cat "$S/wf.second.yml")"
check "  and the log ends on its exit" "== exit 1" "$(tail -n 1 "$OPS_LOG_DIR"/*-remake-ridge.log)"
check "27: the Bruno version is declared once, in lib.sh, and neither check.sh nor remake.sh sets its own" "1 0" \
  "$(grep -c '^WANT_BRUNO=' "$OPS_DIR/lib.sh") $(cat "$OPS_DIR/check.sh" "$OPS_DIR/remake.sh" | grep -c '^[[:space:]]*WANT_BRUNO=' || true)"

# ---- ops/words-in.sh (docs/plans/2026-11-17-words-paste.md, the refusals and stops: cases 1 to 11, 13 to 20, 22 to 24)
# A throwaway credo root a case: .bare, a main worktree holding ops/ and the two word files, a pre-merge worktree, the
# lock overrides and OPS_LOG_DIR as the gate's section sets them. pnpm and sleep are stand-ins on PATH; pnpm answers by
# switches (WI_INSTALL_FAIL, WI_IMPORT, WI_UI, WI_UI_GIVEUP, WI_CITE) and runs a hook on the first (WI_HOOK) and the second (WI_HOOK2) ui check.
echo "== ops/words-in.sh (the refusals and stops, each on its own throwaway root: the files a partner returns are read in only as the plan says)"
WI=$WORK/words-in
mkdir -p "$WI/bin"
WI=$(cd "$WI" && pwd -P)
cat >"$WI/bin/pnpm" <<'STUB'
#!/bin/sh
echo "$PWD: $*" >>"$WI_CALLS"
case "$*" in
  "install "*)
    [ -z "${WI_INSTALL_FAIL:-}" ] || { echo "ERR_PNPM_NO_OFFLINE_TARBALL"; exit 1; }
    exit 0 ;;
  "words in "*)
    case ${WI_IMPORT:-change} in
      refuse) echo "row 3: the key is not in the app"; exit 1 ;;
      readback) echo "nothing written: vi.ts did not read back as intended (a.b)"; exit 1 ;;
      none) echo "0 changes, 0 clashes, 0 keys gone, 0 notes"; exit 0 ;;
    esac
    echo "1 changes, 0 clashes, 0 keys gone, 0 notes"
    printf 'Write these 1 changes? (y/N) '
    read -r ans
    [ "$ans" = y ] || { echo "nothing written"; exit 0; }
    echo "// a returned word" >>ui/src/i18n/vi.ts
    [ "${WI_IMPORT:-}" != extra ] || echo stray >stray.txt
    exit 0 ;;
  *"@credo/ui check"*)
    n=$(($(cat "$WI_CALLS.ui" 2>/dev/null || echo 0) + 1))
    echo "$n" >"$WI_CALLS.ui"
    if [ "$n" = 1 ] && [ -n "${WI_HOOK:-}" ]; then sh -c "$WI_HOOK"; fi
    if [ "$n" = 2 ] && [ -n "${WI_HOOK2:-}" ]; then sh -c "$WI_HOOK2"; fi
    echo "the ui check's own line $n"
    [ -z "${WI_UI_GIVEUP:-}" ] || { echo "error: gave up after 600s waiting for the lock"; exit 1; }
    exit "${WI_UI:-0}" ;;
  *"@credo/scripts exec vitest"*) echo "the citation test's own line"; exit "${WI_CITE:-0}" ;;
esac
exit 0
STUB
cat >"$WI/bin/sleep" <<'STUB'
#!/bin/sh
# a wait: the first call frees WI_REL1, the second WI_REL2 (a lock folder each); with none set, it waits for real
n=$(($(cat "$WI_CALLS.sleep" 2>/dev/null || echo 0) + 1))
echo "$n" >"$WI_CALLS.sleep"
if [ -n "${WI_REL1:-}" ] || [ -n "${WI_REL2:-}" ]; then
  if [ "$n" = 1 ] && [ -n "${WI_REL1:-}" ]; then rm -rf "$WI_REL1"; fi
  if [ "$n" = 2 ] && [ -n "${WI_REL2:-}" ]; then rm -rf "$WI_REL2"; fi
  exit 0
fi
exec /bin/sleep "$@"
STUB
chmod +x "$WI/bin/pnpm" "$WI/bin/sleep"
WIN=0 WI_R='' WI_RC=0 WI_OUT='' WI_LOG=''
wig() { git -C "$1" -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false "${@:2}"; }
# wi_make: a new root in WI_R; its main worktree holds this tree's ops/words-in.sh and lib.sh
wi_make() {
  WIN=$((WIN + 1))
  WI_R=$WI/r$WIN
  mkdir -p "$WI_R/seed/ops" "$WI_R/seed/ui/src/i18n" "$WI_R/words-sent"
  cp "$OPS_DIR/words-in.sh" "$OPS_DIR/lib.sh" "$OPS_DIR"/*.service "$WI_R/seed/ops/"
  printf 'export const en = {\n  a: "A",\n}\n' >"$WI_R/seed/ui/src/i18n/en.ts"
  printf 'export const vi = {\n  a: "B",\n}\n' >"$WI_R/seed/ui/src/i18n/vi.ts"
  git init -q -b main "$WI_R/seed"
  wig "$WI_R/seed" add ops ui
  wig "$WI_R/seed" commit -q -m seed
  git clone -q --bare "$WI_R/seed" "$WI_R/.bare"
  rm -rf "$WI_R/seed"
  wig "$WI_R/.bare" worktree add -q "$WI_R/main" main
  wig "$WI_R/.bare" branch pre-merge main
  wig "$WI_R/.bare" worktree add -q "$WI_R/pre-merge" pre-merge
  echo sent >"$WI_R/words-sent/p1.csv"
  echo returned >"$WI_R/returned.csv"
}
# wi_run [VAR=value ...] -- <words-in.sh arguments>: sets WI_RC, WI_OUT (the terminal), WI_LOG (the log); the answer is WI_ANSWER (y)
wi_run() {
  local envs=()
  while [ "$1" != -- ]; do
    envs+=("$1")
    shift
  done
  shift
  WI_OUT=$WI_R/out-$((++WIN))
  WI_RC=0
  printf '%s\n' "${WI_ANSWER:-y}" | env PATH="$WI/bin:$BASE_PATH" OPS_LOG_DIR="$WI_R/logs" WI_CALLS="$WI_R/calls" WI_PM="$WI_R/pre-merge" \
    GATE_LOCK="$WI_R/gl" GATE_RUN_LOCK="$WI_R/rl" WORDS_LAND_WAIT=5 WORDS_LAND_POLL=1 OPS_TEST_NO_TTY=1 \
    GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@example.com GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@example.com \
    GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=commit.gpgsign GIT_CONFIG_VALUE_0=false \
    ${envs[@]+"${envs[@]}"} bash "$WI_R/main/ops/words-in.sh" "$@" >"$WI_OUT" 2>&1 || WI_RC=$?
  WI_LOG=$(find "$WI_R/logs" -name '*-words-in-all.log' 2>/dev/null | sort | tail -1 || true)
}
wi_ret() { echo "$WI_R/returned.csv"; }
wi_tip() { git -C "$WI_R/.bare" rev-parse pre-merge; }
wi_has() { grep -cE -- "$1" "${2:-$WI_LOG}" || true; }          # <regex> [file]: the lines that match
wi_made() { # wip folders and words- branches there now, "none" when no folder and no branch
  local d b
  d=$(find "$WI_R" -maxdepth 1 -name 'wip-*' | wc -l | tr -d ' ')
  b=$(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ')
  if [ "$d $b" = "0 0" ]; then echo none; else echo "$d folders, $b branches"; fi
}
wi_stamp() { date "+words-p1-%m%d-%H%M"; }
wi_next() { local at=$(($(date +%s) + 60)); date -r "$at" "+words-p1-%m%d-%H%M" 2>/dev/null || date -d "@$at" "+words-p1-%m%d-%H%M"; }
wi_landed() { git -C "$WI_R/.bare" show pre-merge:ui/src/i18n/vi.ts | grep -c 'a returned word' || true; } # 1 when pre-merge holds the stand-in's word
wi_wtof() { git -C "$WI_R/.bare" worktree list --porcelain | awk -v b="refs/heads/$1" '/^worktree /{w=substr($0,10)} $0=="branch " b{print w}'; }
# wi_kept_branch: a stopped run's branch with its worktree, for --land: sets WI_B
wi_kept_branch() {
  wi_run WI_UI_GIVEUP=1 -- "$(wi_ret)" p1
  WI_B=$(git -C "$WI_R/.bare" branch --list 'words-*' | tr -d ' *+')
}

wi_make
wi_run -- "$(wi_ret)" p1
check "words-in 0: the stand-in root lands a returned word (the cases below are its refusals and stops)" "0 1" "$WI_RC $(wi_has '^== verdict: landed')"

# case 1: the usage, exit 2, nothing made
for args in "" "x" "a b c" "--bogus p1" "--land"; do
  wi_make
  # shellcheck disable=SC2086
  wi_run -- $args
  check "1: '$args' is refused with the usage, exit 2, nothing made" "2 1 none" "$WI_RC $(wi_has '^== refused: usage: ops/words-in.sh') $(wi_made)"
done
# case 2: a name, or a label that is not p and a number
for lab in anna p P1 p1x; do
  wi_make
  wi_run -- "$(wi_ret)" "$lab"
  check "2: the label '$lab' is refused, exit 2, nothing made" "2 1 none" "$WI_RC $(wi_has "^== refused: the label '$lab' is not p and a number") $(wi_made)"
done
# case 3: a returned file the script cannot read, with the system's reason
wi_make
wi_run -- "$WI_R/nothing.csv" p1
check "3: a returned file that is not there is refused with the system's reason, before any worktree, exit 2" "2 1 none" "$WI_RC $(wi_has '^== refused: cannot read the returned file .*No such file or directory') $(wi_made)"
wi_run -- "$WI_R" p1
check "3: a folder in its place is refused the same way" "2 1" "$WI_RC $(wi_has '^== refused: cannot read the returned file .*Is a directory')"
# case 4: no sent copy
wi_make
rm "$WI_R/words-sent/p1.csv"
wi_run -- "$(wi_ret)" p1
check "4: no sent copy is refused, naming its path and the command that makes it, exit 2, nothing made" "2 1 1 none" \
  "$WI_RC $(wi_has "^== refused: no $WI_R/words-sent/p1.csv") $(wi_has 'made by: pnpm words out') $(wi_made)"
# case 5: no terminal and no switch
wi_make
wi_run OPS_TEST_NO_TTY= -- "$(wi_ret)" p1
check "5: with no terminal to answer on, and the tests' switch off, it is refused, exit 2, nothing made" "2 1 none" "$WI_RC $(wi_has '^== refused: needs a terminal') $(wi_made)"
# case 6: the branch or folder of that name is already there; nothing made or removed
wi_make
wig "$WI_R/.bare" branch "$(wi_stamp)" main
wig "$WI_R/.bare" branch "$(wi_next)" main
wi_run -- "$(wi_ret)" p1
check "6: a branch of that name already there is refused, exit 2, both branches still there, no folder made" "2 1 2 0" \
  "$WI_RC $(wi_has '^== refused: the branch or folder words-p1-.* already exists; nothing was made or removed') $(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ') $(find "$WI_R" -maxdepth 1 -name 'wip-*' | wc -l | tr -d ' ')"
wi_make
mkdir "$WI_R/wip-$(wi_stamp)" "$WI_R/wip-$(wi_next)"
wi_run -- "$(wi_ret)" p1
check "6: a folder of that name already there is refused too, left as it was, no branch made" "2 1 2 0" \
  "$WI_RC $(wi_has '^== refused: the branch or folder words-p1-.* already exists') $(find "$WI_R" -maxdepth 1 -name 'wip-*' | wc -l | tr -d ' ') $(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ')"
# a stop before the commit removes what this run made, and only that (case 24's first half): another piece's worktree and branch stay
wi_other() {
  wig "$WI_R/.bare" worktree add -q -b words-p9-0101-0101 "$WI_R/wip-words-p9-0101-0101" pre-merge
  wig "$WI_R/.bare" branch words-p9-0303-0303 pre-merge
}
wi_other_kept() { [ -d "$WI_R/wip-words-p9-0101-0101" ] && git -C "$WI_R/.bare" show-ref --verify --quiet refs/heads/words-p9-0101-0101 && git -C "$WI_R/.bare" show-ref --verify --quiet refs/heads/words-p9-0303-0303 && echo kept || echo GONE; }
# case 7: the offline install fails
wi_make
wi_other
wi_run WI_INSTALL_FAIL=1 -- "$(wi_ret)" p1
check "7: a failed offline install stops it, exit 1, the worktree and branch it made removed" "1 1 1 2 kept" \
  "$WI_RC $(wi_has '^== verdict: the offline install failed') $(find "$WI_R" -maxdepth 1 -name 'wip-*' | wc -l | tr -d ' ') $(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ') $(wi_other_kept)"
# case 8: the import refuses the file
wi_make
wi_other
wi_run WI_IMPORT=refuse -- "$(wi_ret)" p1
check "8: the import's refusal shows its rows, writes nothing, removes what was made, exit 1" "1 1 1 1 2 kept" \
  "$WI_RC $(wi_has '^row 3: the key is not in the app') $(wi_has '^== verdict: the import refused the file') $(find "$WI_R" -maxdepth 1 -name 'wip-*' | wc -l | tr -d ' ') $(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ') $(wi_other_kept)"
# case 9: no change, or any answer but y
wi_make
wi_run WI_IMPORT=none -- "$(wi_ret)" p1
check "9: no change says nothing written, nothing to land, removes what was made, exit 0" "0 1 none" "$WI_RC $(wi_has '^== verdict: nothing written, nothing to land') $(wi_made)"
wi_make
T9=$(wi_tip)
WI_ANSWER=n wi_run -- "$(wi_ret)" p1
check "9: an answer but y writes nothing, removes what was made, exit 0, pre-merge untouched" "0 1 none $T9" "$WI_RC $(wi_has '^== verdict: nothing written, nothing to land') $(wi_made) $(wi_tip)"
# case 10: the import's read-back fails
wi_make
wi_run WI_IMPORT=readback -- "$(wi_ret)" p1
check "10: a read-back that fails is named a tool fault, nothing kept, exit 1" "1 1 none" "$WI_RC $(wi_has "^== verdict: the import's read-back failed .*a tool fault") $(wi_made)"
# case 11: after the y, a file beyond the two word files
wi_make
T11=$(wi_tip)
wi_run WI_IMPORT=extra -- "$(wi_ret)" p1
B11=$(git -C "$WI_R/.bare" branch --list 'words-*' | tr -d ' *+')
check "11: a changed file beyond the word files is named, nothing committed, the worktree kept, exit 1" "1 1 1 1 $T11 $T11" \
  "$WI_RC $(wi_has 'a file beyond the two word files changed: stray.txt') $(wi_has '^== verdict: stopped before the commit') $(find "$WI_R" -maxdepth 1 -name 'wip-*' | wc -l | tr -d ' ') $(git -C "$WI_R/.bare" rev-parse "$B11") $(wi_tip)"
# case 13: a red check, each named, nothing landed, the branch kept
wi_make
T13=$(wi_tip)
wi_run WI_UI=1 -- "$(wi_ret)" p1
check "13: a red ui check is named red with item 549, the citation test green, nothing landed, branch kept, a session takes it, exit 1" "1 1 1 1 0 1 $T13" \
  "$WI_RC $(wi_has '^the ui check is red;.*open item 549') $(wi_has '^the ui check exit 1, the citation test exit 0') $(wi_has 'a session takes it from here') $(wi_has 'to land it again') $(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ') $(wi_tip)"
wi_make
wi_run WI_CITE=1 -- "$(wi_ret)" p1
check "13: a red citation test is named, the ui check green, nothing landed, branch kept, exit 1" "1 1 1 0 1" \
  "$WI_RC $(wi_has '^the citation test is red') $(wi_has '^the ui check exit 0, the citation test exit 1') $(wi_has 'the ui check is red') $(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ')"
# case 25: both checks' own lines reach the terminal and the log, each before the line that gives its exit
wi_make
wi_run WI_UI=1 WI_CITE=1 -- "$(wi_ret)" p1
check "25: the ui check's and the citation test's own lines reach the terminal and the log, before the exit line" "1 1 1 1 1" \
  "$(wi_has "^the ui check's own line 1\$" "$WI_OUT") $(wi_has "^the citation test's own line\$" "$WI_OUT") $(wi_has "^the ui check's own line 1\$") $(wi_has "^the citation test's own line\$") $(awk '/^the ui check.s own line 1$/{u=NR} /^the citation test.s own line$/{c=NR} /^the ui check exit/{e=NR} END{print (u>0 && u<c && c<e) ? 1 : 0}' "$WI_LOG")"
# case 14: the ui check gives up on the lock: not run, not red, the land line
wi_make
T14=$(wi_tip)
wi_run WI_UI_GIVEUP=1 -- "$(wi_ret)" p1
B14=$(git -C "$WI_R/.bare" branch --list 'words-*' | tr -d ' *+')
check "14: a ui check that gave up is said as not run and not red, the branch kept, the land line printed, exit 1" "1 1 0 1 1 $T14" \
  "$WI_RC $(wi_has '^the ui check did not run: it gave up waiting for the machine.s lock; that is not red') $(wi_has 'the ui check is red') $(wi_has "to land it again, paste: cd /[^ ]+ && bash /[^ ]+/ops/words-in\.sh --land $B14\$") $(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ') $(wi_tip)"
check "14: the printed land line holds the script's absolute path, to paste from anywhere" "1" \
  "$(wi_has "to land it again, paste: cd $WI_R/main && bash $WI_R/main/ops/words-in\\.sh --land $B14\$")"
# case 15: before each wait, its bound and the clock time it ends (the ui check's, from case 14's log; the landing's)
check "15: before the ui check, the bound and the clock time it ends" "1" \
  "$(wi_has '^the ui check waits at most 600 s for the machine.s lock, until [0-2][0-9]:[0-5][0-9];')"
wi_make
wi_run -- "$(wi_ret)" p1
check "15: before the landing, the bound and the clock time it ends" "1" "$(wi_has '^the landing waits at most 5 s for the gate lock and any full run, until [0-2][0-9]:[0-5][0-9]$')"
# case 16: both locks held at the landing: waited for, a line a poll naming each holder, then it lands
wi_make
mkdir "$WI_R/gl" "$WI_R/rl"
echo "pid=1 log=/x/gate-ui.log started=2026-11-17 10:00:00" >"$WI_R/gl/owner"
echo "pid=2 log=/x/full-run.log started=2026-11-17 10:00:00" >"$WI_R/rl/owner"
wi_run WI_REL1="$WI_R/rl" WI_REL2="$WI_R/gl" -- "$(wi_ret)" p1
check "16: both locks held at the landing are waited for, each holder named, then it lands, exit 0, pre-merge holds the word" "0 1 1 1 1" \
  "$WI_RC $(wi_has '^waiting: a full run holds .*rl: pid=2 ') $(wi_has '^waiting: lock .*gl is held by: pid=1 log=/x/gate-ui.log') $(wi_has '^== verdict: landed p1') $(wi_landed)"
# case 18: at the merge the gate lock was held in the gate's owner form; none of the script's is left
wi_make
cat >"$WI_R/.bare/hooks/pre-merge-commit" <<HOOK
#!/bin/sh
cat "$WI_R/gl/owner" >"$WI_R/owner-at-merge"
HOOK
chmod +x "$WI_R/.bare/hooks/pre-merge-commit"
wi_run -- "$(wi_ret)" p1
check "18: at the merge the gate lock was held in the gate's owner form, and none of the script's is left after the landing" "0 1 gone" \
  "$WI_RC $(grep -cE '^pid=[0-9]+ log=.*-words-in-all\.log started=[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9:]{8}$' "$WI_R/owner-at-merge" || true) $([ -e "$WI_R/gl" ] && echo LEFT || echo gone)"
# case 17: either still held after the wait: nothing landed, branch kept, the land line, exit 1, a lock that is not its own left as it was
wi_make
mkdir "$WI_R/gl"
echo "pid=1 log=/x/gate-ui.log started=2026-11-17 10:00:00" >"$WI_R/gl/owner"
T17=$(wi_tip)
wi_run WORDS_LAND_WAIT=2 -- "$(wi_ret)" p1
B17=$(git -C "$WI_R/.bare" branch --list 'words-*' | tr -d ' *+')
check "17: a lock still held after the wait: nothing landed, the land line printed, branch kept, the other's lock untouched, exit 1" "1 1 1 $T17 1" \
  "$WI_RC $(wi_has '^== verdict: stopped, the locks were still held after 2 s, nothing landed') $(wi_has "to land it again, paste: cd /[^ ]+ && bash /[^ ]+/ops/words-in\.sh --land $B17\$") $(wi_tip) $(grep -c 'pid=1 log=/x/gate-ui.log' "$WI_R/gl/owner")"
wi_make
mkdir "$WI_R/rl"
echo "pid=2 log=/x/full-run.log started=2026-11-17 10:00:00" >"$WI_R/rl/owner"
wi_run WORDS_LAND_WAIT=2 -- "$(wi_ret)" p1
check "17: a full run's lock still held after the wait ends the same way, no gate lock of the script's left" "1 1 gone" \
  "$WI_RC $(wi_has '^== verdict: stopped, the locks were still held after 2 s') $([ -e "$WI_R/gl" ] && echo LEFT || echo gone)"
# case 19: pre-merge moved: taken in when merge-tree is clean, the checks run again; a conflict is left to a session
wi_make
HOOK19="cd \"\$WI_PM\" && echo other >other.txt && git add other.txt && git -c user.name=t -c user.email=t@example.com -c commit.gpgsign=false commit -q -m other"
wi_run WI_HOOK="$HOOK19" -- "$(wi_ret)" p1
check "19: pre-merge moved past the base is taken in, the checks run again, then it lands, exit 0, the landing's diff the word files alone" "0 1 2 ui/src/i18n/vi.ts" \
  "$WI_RC $(wi_has "^pre-merge moved past the branch's base") $(cat "$WI_R/calls.ui") $(git -C "$WI_R/.bare" diff --name-only pre-merge^1 pre-merge | tr '\n' ' ' | sed 's/ $//')"
wi_make
HOOK19C="cd \"\$WI_PM\" && echo clash >>ui/src/i18n/vi.ts && git -c user.name=t -c user.email=t@example.com -c commit.gpgsign=false commit -q -am clash"
wi_run WI_HOOK="$HOOK19C" -- "$(wi_ret)" p1
check "19: a conflict in taking pre-merge in lands nothing, keeps the branch, hands it to a session, exit 1" "1 1 1 0 1 0" \
  "$WI_RC $(wi_has '^== verdict: stopped, taking pre-merge in conflicts') $(wi_has 'a session takes it from here') $(wi_has 'to land it again') $(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ') $(wi_landed)"
# case 20: moved again, a dirty pre-merge worktree, or a merge that fails
wi_make
HOOK20="cd \"\$WI_PM\" && echo again >again.txt && git add again.txt && git -c user.name=t -c user.email=t@example.com -c commit.gpgsign=false commit -q -m again"
wi_run WI_HOOK="$HOOK19" WI_HOOK2="$HOOK20" -- "$(wi_ret)" p1
B20=$(git -C "$WI_R/.bare" branch --list 'words-*' | tr -d ' *+')
check "20: pre-merge moved again after taking it in lands nothing, the land line printed, branch kept, exit 1" "1 1 1 2 0" \
  "$WI_RC $(wi_has '^== verdict: stopped, pre-merge moved again, nothing landed') $(wi_has "to land it again, paste: cd /[^ ]+ && bash /[^ ]+/ops/words-in\.sh --land $B20\$") $(cat "$WI_R/calls.ui") $(wi_landed)"
wi_make
wi_run WI_HOOK="cd \"\$WI_PM\" && echo dirty >dirty.txt" -- "$(wi_ret)" p1
B20=$(git -C "$WI_R/.bare" branch --list 'words-*' | tr -d ' *+')
check "20: a dirty pre-merge worktree lands nothing, the land line printed, branch kept, exit 1" "1 1 1 0" \
  "$WI_RC $(wi_has "^== verdict: stopped, pre-merge's worktree is not clean, nothing landed") $(wi_has "to land it again, paste: cd /[^ ]+ && bash /[^ ]+/ops/words-in\.sh --land $B20\$") $(wi_landed)"
wi_make
cat >"$WI_R/.bare/hooks/pre-merge-commit" <<'HOOK'
#!/bin/sh
exit 1
HOOK
chmod +x "$WI_R/.bare/hooks/pre-merge-commit"
T20=$(wi_tip)
wi_run -- "$(wi_ret)" p1
B20=$(git -C "$WI_R/.bare" branch --list 'words-*' | tr -d ' *+')
check "20: a merge that fails lands nothing, leaves pre-merge's worktree as it was, the land line printed, the gate lock released, exit 1" "1 1 1 $T20 0 gone" \
  "$WI_RC $(wi_has '^== verdict: stopped, the merge on pre-merge failed, nothing landed') $(wi_has "to land it again, paste: cd /[^ ]+ && bash /[^ ]+/ops/words-in\.sh --land $B20\$") $(wi_tip) $(git -C "$WI_R/pre-merge" status --porcelain | wc -l | tr -d ' ') $([ -e "$WI_R/gl" ] && echo LEFT || echo gone)"
# case 22: --land refuses what is not a kept words branch; exit 2, nothing landed
wi_make
wig "$WI_R/.bare" worktree add -q -b feature-x "$WI_R/wip-feature-x" pre-merge
wi_run -- --land feature-x
check "22: --land of a branch not words-p<n>-... is refused, exit 2" "2 1" "$WI_RC $(wi_has "^== refused: the branch 'feature-x' is not a words-p<n>")"
wi_run -- --land words-p1-0101-0101
check "22: --land of a branch that is not there is refused, exit 2" "2 1" "$WI_RC $(wi_has '^== refused: no branch words-p1-0101-0101')"
wig "$WI_R/.bare" branch words-p1-0202-0202 pre-merge
wi_run -- --land words-p1-0202-0202
check "22: --land of a branch without its worktree is refused, exit 2" "2 1" "$WI_RC $(wi_has '^== refused: the branch words-p1-0202-0202 has no worktree')"
wi_make
wi_kept_branch
echo dirt >"$(wi_wtof "$WI_B")/dirty.txt"
wi_run -- --land "$WI_B"
check "22: --land of a dirty worktree is refused, exit 2, nothing landed" "2 1 0" "$WI_RC $(wi_has '^== refused: the worktree .* is not clean') $(wi_landed)"
wi_make
wi_kept_branch
echo stray >"$(wi_wtof "$WI_B")/stray.txt"
wig "$(wi_wtof "$WI_B")" add stray.txt
wig "$(wi_wtof "$WI_B")" commit -q -m stray
wi_run -- --land "$WI_B"
check "22: --land of a branch changing another file is refused naming it, exit 2, nothing landed" "2 1 0" "$WI_RC $(wi_has '^== refused: the branch .* changes more than the two word files: stray.txt') $(wi_landed)"
wi_make
wig "$WI_R/.bare" worktree add -q -b words-p1-0303-0303 "$WI_R/wip-words-p1-0303-0303" pre-merge
wi_run -- --land words-p1-0303-0303
check "22: --land of a branch pre-merge already holds is refused, exit 2" "2 1" "$WI_RC $(wi_has '^== refused: pre-merge already holds words-p1-0303-0303')"
# case 23: --land on a kept branch: taken in, checked and landed as 16 to 21; no install and no import run
wi_make
wi_kept_branch
BEFORE=$(wc -l <"$WI_R/calls" | tr -d ' ')
rm "$WI_R/calls.ui"
wi_run WI_HOOK="$HOOK19" -- --land "$WI_B"
check "23: --land on a kept branch takes pre-merge in, checks again, lands it, exit 0, no install or import run, folder and branch gone" "0 1 1 2 0 none" \
  "$WI_RC $(wi_has '^== verdict: landed p1') $(wi_has '^pre-merge moved past') $(cat "$WI_R/calls.ui") $(tail -n +$((BEFORE + 1)) "$WI_R/calls" | grep -cE ': (install|words in) ' || true) $(wi_made)"
# case 24: the branch goes only when pre-merge holds all its commits
wi_make
cat >"$WI_R/.bare/hooks/pre-merge-commit" <<HOOK
#!/bin/sh
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE
b=\$(git -C "$WI_R/.bare" branch --list 'words-*' | tr -d ' *+')
wt=\$(git -C "$WI_R/.bare" worktree list --porcelain | awk -v b="refs/heads/\$b" '/^worktree /{w=substr(\$0,10)} \$0=="branch " b{print w}')
git -C "\$wt" -c user.name=t -c user.email=t@example.com -c commit.gpgsign=false commit -q --allow-empty -m late
HOOK
chmod +x "$WI_R/.bare/hooks/pre-merge-commit"
wi_run -- "$(wi_ret)" p1
check "24: a branch pre-merge does not hold whole is kept when the landing ends, said so, exit 0" "0 1 1" \
  "$WI_RC $(wi_has '^could not delete words-p1-.*: pre-merge does not hold all its commits') $(git -C "$WI_R/.bare" branch --list 'words-*' | wc -l | tr -d ' ')"
# end of the words-in section

[ "$fail" = 0 ] || { echo "ops/test.sh: FAILURES"; exit 1; }
TESTS_ENDED=1
echo "ops/test.sh: all checks passed"
