#!/usr/bin/env bash
# ops/destroy.sh <env>
# Destroys an AWS environment that keeps invented data alone (ops/lib.sh's INVENTED_ENVS), in dependency order, after
# printing everything it owns and everything the templates cannot re-create, and after you type its name. Then it
# switches off the GitHub workflows that reach it (never deleted); deploy.yml stays on while DEPLOY_ENVS holds another
# name, whose deploys it also runs. Any other environment is refused before any call. The way back is
# ops/remake.sh <env>, then ops/operator.sh <env>.
#
# IT CANNOT BE UNDONE. An environment's records are one SQLite file on the records disk (a disk of its own;
# the box's root disk holds only the file as it stood before the copy began), copied to the copy bucket.
# The box, both disks and the copy bucket with its files are deleted here. The stack delete takes one
# snapshot of the records disk on its way out (the template's Snapshot policy), which stays until you
# delete it; no script in ops/ restores a snapshot into a new box. RIDGE_KEEP_DISK_SNAPSHOT=1 in front of
# the command takes one more snapshot of the records disk first (a few cents a month each).
#
# WHAT IT REMOVES: the box and its root disk, the records disk (by the stack delete, leaving its
#   snapshot), the copy bucket and its files, the UI bucket and its files, the origins list's bucket and
#   its file, the function, the API, the distribution, both roles, the security groups, the environment's subnet and both log groups.
# WHAT IT KEEPS: the network stack and GitHub's provider stack (shared by every environment),
#   GitHub's environment of that name and its secret, and every workflow file.
# WHAT IT DOES, in this order (the order is not a preference):
#   1. Refuses before acting: an environment INVENTED_ENVS does not list, a stranger's code, no terminal, no AWS
#      session, no gh login.
#   2. Enumerates what the environment owns by asking the live account (stacks, the stack's resources, the
#      box, its disk, the bucket and its contents, the log groups, the network interfaces in
#      its subnet), not by trusting the templates. Prints it. Stops, and says what it found, at
#      anything it cannot attribute to the environment, and at a workflow run still in progress or queued.
#   3. Prints "RE-UP": the commands that bring it back, and what nothing re-creates.
#   4. Asks you to type the environment's name. Anything else stops the run, with nothing changed.
#   5. Switches off the workflows that name `environment: <env>`, and deploy.yml when no other name is in
#      DEPLOY_ENVS (read from the files), reads each back, and looks again for a run in progress. Others stay on.
#   6. Destroys, each step followed by a read-back that it is gone: the box (CloudFormation keeps
#      it on a stack delete), its root disk, the UI bucket's files, the copy bucket's files and the
#      bucket itself (both kept by a stack delete), the stack (everything else in it, the records disk
#      among it, snapshotted), the two log groups if they are still there, then a final read of
#      every name.
# LOOK FOR: "== RE-UP" (the way back, in the log too), "== verdict", and the closing paragraph.
# Length: about 4 minutes (the 11-08 rerun took 3 minutes 39; its first run took 6), nearly all in
#   the stack delete. Safe to run again after a stop: it enumerates again and skips what is gone. The box's
#   root disk carries no tag of its own, so it is tagged before the box is terminated (Env, Name, the box's
#   id); a run stopped before the disk was deleted leaves it to the next one, which finds it by those tags.
# For the tests only: DESTROY_GONE_S (60) and DESTROY_GONE_TICK (5), how long and how often a read-back asks again.
# Run by the human, from a worktree at main, in a terminal holding an AWS session and a gh login.
# shellcheck disable=SC2016 # the backticks are JMESPath literals for aws --query, not shell
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

[ $# -eq 1 ] || {
  echo "usage: ops/destroy.sh <env>" >&2
  exit 2
}
ENVNAME=$1

log_start destroy "$ENVNAME"
refuse_real "$ENVNAME" "destroy.sh destroys only the environments that keep invented data alone ($INVENTED_ENVS): any other may hold a real company's records"
main_synced

STACK=$ENVNAME
NETWORK_STACK=credo-network
GITHUB_STACK=credo-github
LOG_GROUP_BFF=/aws/lambda/credo-$ENVNAME-bff
LOG_GROUP_API=/aws/apigateway/credo-$ENVNAME
KEEP_SNAPSHOT=${RIDGE_KEEP_DISK_SNAPSHOT:-0}
GONE_S=${DESTROY_GONE_S:-60}
GONE_TICK=${DESTROY_GONE_TICK:-5}
# the root disk's Name tag, written by this script alone, just before it terminates the box
ROOT_NAME=credo-$ENVNAME-root

# Everything printed passes this: a run of twelve digits (an account id) is hidden, since AWS's
# listings and errors quote ARNs. The account id itself is also masked and searched for at the end.
scrub() { sed -E 's/[0-9]{12}/<12 digits>/g'; }
say() { printf '%s\n' "$*" | scrub; }
fail() {
  say "== STOPPED: $1"
  exit 1
}

# ---- 1. refusals, before acting
case "$KEEP_SNAPSHOT" in 0 | 1) ;; *) die "RIDGE_KEEP_DISK_SNAPSHOT must be 0 or 1" ;; esac
for tool in aws gh jq git sed; do
  command -v "$tool" >/dev/null 2>&1 || die "$tool is not installed"
done
# Every aws call below goes through this: AWS's own error text (an AccessDenied quotes the caller's ARN, so
# the account id) passes through scrub on the way out, on every path, the ones under set -e included. The
# standard output is left alone: its readers parse it, and what is printed from it is scrubbed where printed.
aws() {
  local rc=0
  command aws "$@" 2>"$WORK/aws.err" || rc=$?
  if [ -s "$WORK/aws.err" ]; then scrub <"$WORK/aws.err" >&2; fi
  return "$rc"
}
# Set once a workflow is off. A stop after that point says so (cleanup_extra, which lib.sh's on_exit runs on
# every end of the run, a stop by fail, a command failing under set -e, or a signal), unless the run finished.
WF_OFF=''
FINISHED=''
cleanup_extra() {
  if [ -n "$WF_OFF" ] && [ -z "$FINISHED" ]; then
    local off
    off=$(printf '%s' "$WF_FILES" | tr '\n' ' ' | sed 's/ $//; s/ / and /g')
    case "$off" in
      *" and "*) echo "-- This run stopped after the workflows ($off) were switched off, and they are still off. To finish the destroy run ops/destroy.sh $ENVNAME again; to bring $ENVNAME back and turn them on run ops/remake.sh $ENVNAME." ;;
      *) echo "-- This run stopped after the workflow ($off) was switched off, and it is still off. To finish the destroy run ops/destroy.sh $ENVNAME again; to bring $ENVNAME back and turn it on run ops/remake.sh $ENVNAME." ;;
    esac
  fi
}
# OPS_TEST_NO_TTY is ops/test.sh's alone, on a machine that cannot open a pseudo-terminal: the name is
# then read from the input. Only invented environments reach this script, so no other sees it.
[ -t 0 ] || [ "${OPS_TEST_NO_TTY:-}" = 1 ] || die "no terminal on the input: the confirmation has to be typed by you"
WF_FILES=$(workflows_of "$ENVNAME")
[ -n "$WF_FILES" ] || die "no workflow file in $REPO_DIR/.github/workflows names environment: $ENVNAME"
# deploy.yml deploys every environment of DEPLOY_ENVS, so while another name is listed it stays on. Safe: a deploy starts
# only from a push or a press of that environment's own branch, which an admin alone moves, and with this stack gone a
# deploy of this one is refused at its role, changing nothing. no_runs below still stops for a run in progress.
OTHERS=$(other_deploy_envs "$ENVNAME")
STAYS=''
if [ -n "$OTHERS" ]; then
  [[ $'\n'"$WF_FILES"$'\n' != *$'\n'deploy.yml$'\n'* ]] || STAYS="deploy.yml stays on for $OTHERS"
  WF_FILES=$(printf '%s\n' "$WF_FILES" | grep -vx deploy.yml || true)
fi
# the workflows that go off, on one line; empty when deploy.yml was the only one and stays
OFF_LIST=$(printf '%s' "$WF_FILES" | tr '\n' ' ' | sed 's/ $//; s/ / and /g')
ACCOUNT=$(aws sts get-caller-identity --query Account --output text 2>/dev/null) ||
  die "no working AWS session in this terminal (sign in first); the identity is not printed"
mask "$ACCOUNT" "the AWS account id"
gh auth status >/dev/null 2>&1 || die "gh is not logged in"
REPO=$(repository)
[ -n "$REPO" ] || die "the origin remote names no repository"
say "== repository: $REPO; AWS region: $CREDO_REGION; stack to destroy: $STACK"
if [ -n "$WF_FILES" ]; then
  say "-- the workflows that reach $ENVNAME, and so go off after the typed name: $(printf '%s' "$WF_FILES" | tr '\n' ' ')"
fi
[ -z "$STAYS" ] || say "-- $STAYS: it also deploys another environment"

wf_table() { # prints the repository's workflow list as GitHub holds it
  gh workflow list --all --repo "$REPO" --limit 100 --json name,path,state |
    jq -r '.[] | "   \(.state)\t\(.path)\t(\(.name))"' | scrub
}
wf_state() { # <path> -> state, or nothing
  gh workflow list --all --repo "$REPO" --limit 100 --json path,state |
    jq -r --arg p "$1" '.[] | select(.path == $p) | .state'
}
runs_running() { # a line for each run in progress or queued
  local s
  for s in in_progress queued; do
    gh run list --repo "$REPO" --status "$s" --limit 50 --json databaseId,workflowName,status,url
  done | jq -rs 'add | .[] | "   \(.status)  \(.workflowName)  \(.url)"'
}
no_runs() { # stops, nothing destroyed, when a run is in progress or queued
  local running
  running=$(runs_running)
  if [ -n "$running" ]; then
    say "$running"
    fail "a workflow run is still in progress or queued (listed above). Disabling does not cancel it. Cancel it on GitHub, then run this script again. Nothing was destroyed."
  fi
  say "   no run in progress or queued"
}

# what the workflows are, for a stop's words
if [ -n "$WF_FILES" ]; then WF_SAYS="the workflows are off"; else WF_SAYS=$STAYS; fi

# ---- 2. the enumeration, read-only
say "== 2. what $ENVNAME owns, read from the live account (nothing is changed in this part)"
STACKS_JSON=$(aws cloudformation list-stacks --output json | jq '[.StackSummaries[] | select(.StackStatus != "DELETE_COMPLETE")]')
say "-- every stack in the account (name, status):"
jq -r '.[] | "   \(.StackName)  \(.StackStatus)"' <<<"$STACKS_JSON" | scrub
ODD=$(jq -r --arg s "$STACK" --arg e "$ENVNAME" '.[] | select((.StackName | contains($e)) and .StackName != $s) | .StackName' <<<"$STACKS_JSON")
[ -z "$ODD" ] || fail "another stack has $ENVNAME in its name and this script cannot tell if it is $ENVNAME's: $ODD. Nothing was destroyed. Tell the session which it is."
HAVE_NETWORK=$(jq -r --arg s "$NETWORK_STACK" '[.[] | select(.StackName == $s)] | length' <<<"$STACKS_JSON")
HAVE_GITHUB=$(jq -r --arg s "$GITHUB_STACK" '[.[] | select(.StackName == $s)] | length' <<<"$STACKS_JSON")
say "-- stays: $NETWORK_STACK present=$HAVE_NETWORK, $GITHUB_STACK present=$HAVE_GITHUB (shared by every environment; this script never touches them)"

HAVE_STACK=$(jq -r --arg s "$STACK" '[.[] | select(.StackName == $s)] | length' <<<"$STACKS_JSON")
BOX=''
DEADBOX=''
VOL=''
BUCKET=''
NOBJ=''
ORIGB=''
NORIG=''
RECVOL=''
NRSNAP=''
COPYB=''
NCOPY=''
RSNAPS=''
SUBNET=''
STACK_RES=''
LIVE_BOXES=$(aws ec2 describe-instances --filters "Name=tag:Env,Values=$ENVNAME" \
  --query 'Reservations[].Instances[?State.Name!=`terminated`].InstanceId' --output text | tr '\t' '\n' | grep . || true)

if [ "$HAVE_STACK" = 0 ]; then
  say "   there is no stack named $STACK"
  [ -z "$LIVE_BOXES" ] || fail "no stack $STACK, but instances tagged Env=$ENVNAME exist: $LIVE_BOXES. They cannot be attributed to a stack; nothing was destroyed. Tell the session."
  say "   no instance tagged Env=$ENVNAME either: $ENVNAME's AWS side is already gone. Skipping to the way back and the close."
else
  DESC=$(aws cloudformation describe-stacks --stack-name "$STACK" --output json)
  ST=$(jq -r '.Stacks[0].StackStatus' <<<"$DESC")
  case "$ST" in
    CREATE_COMPLETE | UPDATE_COMPLETE | UPDATE_ROLLBACK_COMPLETE | DELETE_FAILED | ROLLBACK_COMPLETE) ;;
    *) fail "stack $STACK is in status $ST, which this script does not delete from. Wait for it to settle or tell the session." ;;
  esac
  [ "$(jq -r '.Stacks[0].EnableTerminationProtection' <<<"$DESC")" = false ] ||
    fail "stack $STACK has termination protection on. This script never lifts it; lift it yourself if you mean it, then run again."
  PENV=$(jq -r '.Stacks[0].Parameters[]? | select(.ParameterKey == "Env") | .ParameterValue' <<<"$DESC")
  [ "$PENV" = "$ENVNAME" ] || fail "stack $STACK has parameter Env='$PENV', not '$ENVNAME': not clearly $ENVNAME's."
  PNET=$(jq -r '.Stacks[0].Parameters[]? | select(.ParameterKey == "Network") | .ParameterValue' <<<"$DESC")
  [ "$PNET" = "$NETWORK_STACK" ] || fail "stack $STACK reads network '$PNET', not '$NETWORK_STACK': unexpected."
  PREPO=$(jq -r '.Stacks[0].Parameters[]? | select(.ParameterKey == "Repository") | .ParameterValue' <<<"$DESC")
  say "-- stack $STACK: status $ST, Env=$PENV, network=$PNET, repository=$PREPO"
  # The sibling of repository_matches_stack (stack.sh, on an update), stricter: a stack with no Repository
  # is refused too, since a destroy has no later step to put it right. A terminal signed in to another
  # account, or a fork's clone, must not destroy an environment that is not this repository's.
  [ "$PREPO" = "$REPO" ] || fail "stack $STACK has Repository parameter '${PREPO:-empty}', but this clone's origin is '$REPO': not this repository's $ENVNAME. Run from a clone of the stack's repository, in the right account. Nothing was destroyed."
  EXPORTED=$(jq -r '[.Stacks[0].Outputs[]? | select(.ExportName != null)] | length' <<<"$DESC")
  [ "$EXPORTED" = 0 ] || fail "stack $STACK exports values ($EXPORTED); another stack may import them. Not what the template says. Tell the session."

  STACK_RES=$(aws cloudformation list-stack-resources --stack-name "$STACK" --output json)
  say "-- the stack's resources (type, logical name, physical name, status):"
  jq -r '.StackResourceSummaries[] | "   \(.ResourceType)  \(.LogicalResourceId)  \(.PhysicalResourceId // "-")  \(.ResourceStatus)"' <<<"$STACK_RES" | scrub
  # The types env.yml declares, and no others. Anything else is not clearly $ENVNAME's. They are read from
  # origin/main's template, the file stack.sh reads, so a lane that adds a type is allowed with no second list:
  # the Type lines of its Resources section alone (a Parameter's type starts AWS:: too), a resource's four
  # spaces in, and eight inside an Fn::ForEach loop. CloudFormation is not asked: on 2026-12-30
  # get-template-summary's ResourceTypes came back null for this template, which has a Transform and such a loop.
  git -C "$REPO_DIR" show "origin/main:ops/env.yml" >"$WORK/env.yml" || fail "origin/main holds no ops/env.yml, so the allowed types are not known. Nothing was destroyed."
  ALLOWED=$(awk '
    /^[^ #]/ { res = /^Resources:/; loop = 0; next }
    res && /^  [^ #]/ { loop = /^  Fn::ForEach::/; next }
    res && $1 == "Type:" && $2 ~ /^AWS::[A-Za-z0-9]+::[A-Za-z0-9]+$/ { match($0, /^ */); if (RLENGTH == (loop ? 8 : 4)) print $2 }
  ' "$WORK/env.yml" | jq -Rnc '[inputs] | unique') ||
    fail "origin/main's ops/env.yml could not be read for its resource types. Nothing was destroyed."
  jq -e 'type == "array" and length > 0' <<<"$ALLOWED" >/dev/null || fail "origin/main's ops/env.yml gave no resource types. Nothing was destroyed."
  # A type an older env.yml declared and today's does not: a stack not updated since still holds it, and the
  # stack delete removes it.
  RETIRED_TYPES='["AWS::Chatbot::SlackChannelConfiguration", "AWS::SNS::Topic", "AWS::Logs::MetricFilter", "AWS::CloudWatch::Alarm"]'
  STRANGE=$(jq -r --argjson ok "$ALLOWED" --argjson retired "$RETIRED_TYPES" '.StackResourceSummaries[] | select(.ResourceType as $t | ($ok + $retired | index($t)) == null) | "\(.ResourceType) \(.LogicalResourceId)"' <<<"$STACK_RES")
  [ -z "$STRANGE" ] || fail "the stack holds resources of a type env.yml does not declare: $STRANGE. Not clearly $ENVNAME's. Nothing was destroyed."
  phys() { jq -r --arg id "$1" '.StackResourceSummaries[] | select(.LogicalResourceId == $id) | .PhysicalResourceId // empty' <<<"$STACK_RES"; }
  # DESTROY_BY_HAND (lib.sh, read by ops/test.sh row 14 against ops/env.yml) lists the logical ids a stack
  # delete keeps or cannot empty. Each needs a step of step 6 below; an id none of them deletes stops the run
  # here, before the prompt, since the closing would say everything is gone.
  for id in $DESTROY_BY_HAND; do
    case "$id" in
      Box | UiBucket | CopyBucket | OriginsBucket | RecordsVolume) ;; # 6c and 6d the box and its root disk, 6e the UI bucket's files and the origins list, 6e2 the copy bucket, 6f2 the records disk's snapshot
      *) fail "DESTROY_BY_HAND (ops/lib.sh) lists $id, and no step of this script deletes it. Nothing was destroyed. Tell the session." ;;
    esac
  done
  say "-- the ids a stack delete keeps or cannot empty, each deleted by hand below: $DESTROY_BY_HAND"

  # the log groups: exactly these two names, or stop
  for lg in BffLogs ApiLogs; do
    n=$(phys "$lg")
    case "$n" in
      "$LOG_GROUP_BFF" | "$LOG_GROUP_API") ;;
      *) fail "the stack's $lg is '$n', not one of the two expected names ($LOG_GROUP_BFF, $LOG_GROUP_API)." ;;
    esac
  done

  # the box
  BOX=$(phys Box)
  SUBNET=$(phys Subnet)
  if [ -n "$BOX" ]; then
    # A retained box stays in the stack's resource list after a failed delete; once AWS has reaped the
    # terminated instance, the id is not found. That means already gone, not a failure.
    if BOXOUT=$(aws ec2 describe-instances --instance-ids "$BOX" --output json 2>&1); then
      BOXJ=$(jq '.Reservations[0].Instances[0]' <<<"$BOXOUT")
    else
      case "$BOXOUT" in
        *NotFound*) BOXJ='{"State":{"Name":"terminated"}}' ;;
        *) fail "could not read box $BOX: $BOXOUT" ;;
      esac
    fi
    BSTATE=$(jq -r '.State.Name' <<<"$BOXJ")
    BENV=$(jq -r '[.Tags[]? | select(.Key == "Env") | .Value] | first // ""' <<<"$BOXJ")
    BNAME=$(jq -r '[.Tags[]? | select(.Key == "Name") | .Value] | first // ""' <<<"$BOXJ")
    BSUB=$(jq -r '.SubnetId // ""' <<<"$BOXJ")
    if [ "$BSTATE" != terminated ]; then
      [ "$BENV" = "$ENVNAME" ] && [ "$BNAME" = "credo-$ENVNAME" ] || fail "box $BOX is tagged Env='$BENV' Name='$BNAME', not $ENVNAME's (Env=$ENVNAME, Name=credo-$ENVNAME). Nothing was destroyed."
      [ "$BSUB" = "$SUBNET" ] || fail "box $BOX sits in subnet '$BSUB', not the stack's subnet '$SUBNET'."
      VOL=$(jq -r '.BlockDeviceMappings[]? | select(.DeviceName == "/dev/xvda") | .Ebs.VolumeId' <<<"$BOXJ")
      VDOT=$(jq -r '.BlockDeviceMappings[]? | select(.DeviceName == "/dev/xvda") | .Ebs.DeleteOnTermination' <<<"$BOXJ")
      # the root disk, and the stack's records disk (RecordsAttachment) if it is attached: no other
      OTHERVOLS=$(jq -r --arg r "$(phys RecordsVolume)" '[.BlockDeviceMappings[]? | select(.DeviceName != "/dev/xvda") | .Ebs.VolumeId | select(. != $r)] | join(" ")' <<<"$BOXJ")
      [ -n "$VOL" ] && [ -z "$OTHERVOLS" ] || fail "box $BOX has attached disks other than its root disk and the stack's records disk (${OTHERVOLS:-no root disk found}). Not what the template says."
      say "-- the box: $BOX, state $BSTATE, type $(jq -r '.InstanceType' <<<"$BOXJ"), tags Env=$BENV Name=$BNAME"
      say "-- its root disk: $VOL (delete-on-termination: $VDOT; since the records moved to a disk of their own it holds only the file as it stood before)"
      NSNAP=$(aws ec2 describe-snapshots --owner-ids self --filters "Name=volume-id,Values=$VOL" --query 'length(Snapshots)' --output text)
      say "-- snapshots of that disk that exist now: $NSNAP"
    else
      say "-- the box $BOX is already terminated"
      DEADBOX=$BOX
      BOX=''
    fi
  fi
  # A run stopped between the box and its root disk left that disk, which outlives the box. Only a disk that carries
  # this environment's own tags and the id of the stack's own terminated box is taken; any doubt stops the run.
  if [ -n "$DEADBOX" ]; then
    LEFT=$(aws ec2 describe-volumes --filters "Name=tag:Box,Values=$DEADBOX" --output json) ||
      fail "could not look for the root disk of the terminated box $DEADBOX. Nothing was destroyed."
    NLEFT=$(jq -r '.Volumes | length' <<<"$LEFT")
    if [ "$NLEFT" != 0 ]; then
      [ "$NLEFT" = 1 ] || fail "$NLEFT disks are tagged as the root disk of box $DEADBOX, and it had one. Nothing was destroyed. Tell the session."
      LTAGS=$(jq -r '.Volumes[0] | [(.Tags[]? | select(.Key == "Env") | .Value), (.Tags[]? | select(.Key == "Name") | .Value), (.Tags[]? | select(.Key == "Box") | .Value)] | join(" ")' <<<"$LEFT")
      VOL=$(jq -r '.Volumes[0].VolumeId' <<<"$LEFT")
      [ "$LTAGS" = "$ENVNAME $ROOT_NAME $DEADBOX" ] || fail "disk $VOL is tagged '$LTAGS', not as the root disk of $ENVNAME's box $DEADBOX (Env=$ENVNAME, Name=$ROOT_NAME, Box=$DEADBOX). Nothing was destroyed."
      [ "$(jq -r '.Volumes[0].Attachments | length' <<<"$LEFT")" = 0 ] || fail "disk $VOL, the root disk of the terminated box $DEADBOX, is attached to something. Nothing was destroyed. Tell the session."
      say "-- its root disk, left by an earlier run: $VOL, unattached, tagged Env=$ENVNAME Name=$ROOT_NAME Box=$DEADBOX"
      NSNAP=$(aws ec2 describe-snapshots --owner-ids self --filters "Name=volume-id,Values=$VOL" --query 'length(Snapshots)' --output text)
      say "-- snapshots of that disk that exist now: $NSNAP"
    else
      say "-- no disk is tagged as the root disk of box $DEADBOX. Either it is gone, or it carries no tags and this script cannot tell whose it is, so it deletes none. Unattached disks in this Region now:"
      UNTAGGED=$(aws ec2 describe-volumes --filters Name=status,Values=available --output json |
        jq -r '.Volumes[] | "   \(.VolumeId)  \(.Size) GB  \(.VolumeType)  made \(.CreateTime)  tags=\([.Tags[]? | "\(.Key)=\(.Value)"] | join(","))"')
      if [ -n "$UNTAGGED" ]; then say "$UNTAGGED"; else say "   none found"; fi
    fi
  fi
  # any other instance tagged for this environment is not the stack's
  for i in $LIVE_BOXES; do
    [ "$i" = "$BOX" ] || fail "instance $i is tagged Env=$ENVNAME but is not the stack's box. Not attributable; nothing was destroyed."
  done

  # network interfaces in the environment's subnet: the box's and the function's, nothing else
  if [ -n "$SUBNET" ]; then
    ENIS=$(aws ec2 describe-network-interfaces --filters "Name=subnet-id,Values=$SUBNET" \
      --query 'NetworkInterfaces[].{id:NetworkInterfaceId,d:Description,i:Attachment.InstanceId}' --output json)
    say "-- network interfaces in $ENVNAME's subnet $SUBNET:"
    jq -r '.[] | "   \(.id)  \(.d // "-")  instance=\(.i // "-")"' <<<"$ENIS" | scrub
    OWNED=$(jq -r --arg b "${BOX:-none}" '.[] | select((.i // "-") != $b and ((.d // "") | startswith("AWS Lambda VPC ENI") | not)) | .id' <<<"$ENIS")
    [ -z "$OWNED" ] || fail "interfaces in $ENVNAME's subnet that are neither the box's nor the function's: $OWNED. Something else lives there. Nothing was destroyed."
  fi

  # the bucket
  BUCKET=$(phys UiBucket)
  if [ -n "$BUCKET" ]; then
    case "$BUCKET" in
      "$ENVNAME"-uibucket-*) ;;
      *) fail "the UI bucket is named '$BUCKET', not $ENVNAME-uibucket-<random> (CloudFormation's name for stack $ENVNAME). Not clearly $ENVNAME's." ;;
    esac
    if aws s3api head-bucket --bucket "$BUCKET" >/dev/null 2>&1; then
      BTAG=$(aws s3api get-bucket-tagging --bucket "$BUCKET" --output json 2>/dev/null | jq -r '[.TagSet[]? | select(.Key == "Env") | .Value] | first // ""' || true)
      [ "$BTAG" = "$ENVNAME" ] || fail "bucket $BUCKET is tagged Env='$BTAG', not $ENVNAME."
      VERS=$(aws s3api get-bucket-versioning --bucket "$BUCKET" --query Status --output text 2>/dev/null || true)
      case "$VERS" in "" | None) ;; *) fail "bucket $BUCKET has versioning '$VERS'; the template has none. Emptying it would leave old versions behind. Tell the session." ;; esac
      NOBJ=$(aws s3api list-objects-v2 --bucket "$BUCKET" --query 'length(Contents || `[]`)' --output json 2>"$WORK/count.err") ||
        fail "could not count the files in bucket $BUCKET; AWS said: $(cat "$WORK/count.err"). Nothing was destroyed."
      case "$NOBJ" in None | "") NOBJ=0 ;; esac
      say "-- the UI bucket: $BUCKET, tagged Env=$BTAG, versioning off, $NOBJ file(s) now (a stack delete does NOT empty a bucket; this script does, below)"
    else
      say "-- the UI bucket $BUCKET is already gone"
      BUCKET=''
    fi
  fi

  # the origins list's bucket: its one file, emptied here; the bucket goes with the stack. A stack made before it has none.
  ORIGB=$(phys OriginsBucket)
  if [ -n "$ORIGB" ]; then
    case "$ORIGB" in
      "$ENVNAME"-originsbucket-*) ;;
      *) fail "the origins list's bucket is named '$ORIGB', not $ENVNAME-originsbucket-<random> (CloudFormation's name for stack $ENVNAME). Not clearly $ENVNAME's." ;;
    esac
    if aws s3api head-bucket --bucket "$ORIGB" >/dev/null 2>&1; then
      OTAG=$(aws s3api get-bucket-tagging --bucket "$ORIGB" --output json 2>/dev/null | jq -r '[.TagSet[]? | select(.Key == "Env") | .Value] | first // ""' || true)
      [ "$OTAG" = "$ENVNAME" ] || fail "bucket $ORIGB is tagged Env='$OTAG', not $ENVNAME."
      OVERS=$(aws s3api get-bucket-versioning --bucket "$ORIGB" --query Status --output text 2>/dev/null || true)
      case "$OVERS" in "" | None) ;; *) fail "bucket $ORIGB has versioning '$OVERS'; the template has none. Emptying it would leave old versions behind. Tell the session." ;; esac
      NORIG=$(aws s3api list-objects-v2 --bucket "$ORIGB" --query 'length(Contents || `[]`)' --output json 2>"$WORK/count.err") ||
        fail "could not count the files in bucket $ORIGB; AWS said: $(cat "$WORK/count.err"). Nothing was destroyed."
      case "$NORIG" in None | "") NORIG=0 ;; esac
      say "-- the origins list's bucket: $ORIGB, tagged Env=$OTAG, versioning off, $NORIG file(s) now"
    else
      say "-- the origins list's bucket $ORIGB is already gone"
      ORIGB=''
    fi
  fi

  # the records disk: the stack's RecordsVolume, snapshotted by the stack delete itself (DeletionPolicy Snapshot)
  RECVOL=$(phys RecordsVolume)
  if [ -n "$RECVOL" ]; then
    if RVOUT=$(aws ec2 describe-volumes --volume-ids "$RECVOL" --output json 2>&1); then
      RTAG=$(jq -r '[.Volumes[0].Tags[]? | select(.Key == "Env") | .Value] | first // ""' <<<"$RVOUT")
      RNAME=$(jq -r '[.Volumes[0].Tags[]? | select(.Key == "Name") | .Value] | first // ""' <<<"$RVOUT")
      [ "$RTAG" = "$ENVNAME" ] && [ "$RNAME" = "credo-$ENVNAME-records" ] || fail "disk $RECVOL is tagged Env='$RTAG' Name='$RNAME', not the records disk of $ENVNAME (Env=$ENVNAME, Name=credo-$ENVNAME-records). Nothing was destroyed."
      NRSNAP=$(aws ec2 describe-snapshots --owner-ids self --filters "Name=volume-id,Values=$RECVOL" --query 'length(Snapshots)' --output text)
      say "-- the records disk: $RECVOL, state $(jq -r '.Volumes[0].State' <<<"$RVOUT"), tagged Env=$RTAG Name=$RNAME. The stack delete snapshots it and deletes it; snapshots of it that exist now: $NRSNAP"
    else
      case "$RVOUT" in
        *NotFound*)
          say "-- the records disk $RECVOL is already gone"
          RECVOL=''
          ;;
        *) fail "could not read the records disk $RECVOL: $RVOUT" ;;
      esac
    fi
  fi

  # the copy bucket: kept by a stack delete (Retain), so emptied and deleted here, by hand
  COPYB=$(phys CopyBucket)
  if [ -n "$COPYB" ]; then
    case "$COPYB" in
      "$ENVNAME"-copybucket-*) ;;
      *) fail "the copy bucket is named '$COPYB', not $ENVNAME-copybucket-<random> (CloudFormation's name for stack $ENVNAME). Not clearly $ENVNAME's." ;;
    esac
    if aws s3api head-bucket --bucket "$COPYB" >/dev/null 2>&1; then
      CTAG=$(aws s3api get-bucket-tagging --bucket "$COPYB" --output json 2>/dev/null | jq -r '[.TagSet[]? | select(.Key == "Env") | .Value] | first // ""' || true)
      [ "$CTAG" = "$ENVNAME" ] || fail "bucket $COPYB is tagged Env='$CTAG', not $ENVNAME."
      CVERS=$(aws s3api get-bucket-versioning --bucket "$COPYB" --query Status --output text 2>/dev/null || true)
      case "$CVERS" in "" | None) ;; *) fail "bucket $COPYB has versioning '$CVERS'; the template has none. Emptying it would leave old versions behind. Tell the session." ;; esac
      NCOPY=$(aws s3api list-objects-v2 --bucket "$COPYB" --query 'length(Contents || `[]`)' --output json 2>"$WORK/count.err") ||
        fail "could not count the files in bucket $COPYB; AWS said: $(cat "$WORK/count.err"). Nothing was destroyed."
      case "$NCOPY" in None | "") NCOPY=0 ;; esac
      say "-- the copy bucket: $COPYB, tagged Env=$CTAG, versioning off, $NCOPY file(s) now: the continuous copy of the records. A stack delete keeps it; this script empties and deletes it, below"
    else
      say "-- the copy bucket $COPYB is already gone"
      COPYB=''
    fi
  fi

  # the log groups as they are now (past lines are kept 14 days and are lost with the group)
  say "-- log groups:"
  for lgn in "$LOG_GROUP_BFF" "$LOG_GROUP_API"; do
    found=$(aws logs describe-log-groups --log-group-name-prefix "$lgn" --query "logGroups[?logGroupName=='$lgn'] | length(@)" --output text)
    say "   $lgn  exists=$([ "$found" = 0 ] && echo no || echo yes)"
  done
  EXTRA=$(aws logs describe-log-groups --log-group-name-prefix "/aws/lambda/credo-$ENVNAME" --query 'logGroups[].logGroupName' --output text | tr '\t' '\n'
    aws logs describe-log-groups --log-group-name-prefix "/aws/apigateway/credo-$ENVNAME" --query 'logGroups[].logGroupName' --output text | tr '\t' '\n')
  EXTRA=$(printf '%s\n' "$EXTRA" | grep . | grep -vxF -e "$LOG_GROUP_BFF" -e "$LOG_GROUP_API" || true)
  [ -z "$EXTRA" ] || fail "log groups that start like $ENVNAME's but are not the two expected: $EXTRA. Not attributable. Nothing was destroyed."
  say "-- will be removed with the stack (names above): the function, its role and the deploy role, the HTTP API, the CloudFront distribution and its function and access control, the security groups, the subnet."
fi

# GitHub, read only: the workflows as they stand, and no run in the way
say "-- GitHub's workflows now (gh workflow list --all):"
wf_table
no_runs

# ---- 3. the way back, printed before the confirmation and kept in the log
say ""
say "== RE-UP: what it takes to bring $ENVNAME back (this heading is in the log for the session that does it)"
say "-- the commands, in order. Run from the worktree at main, whose ops/ must match origin/main. Each is alone below."
say "   1. make $ENVNAME again and turn the workflows back on. Put CREDO_DOMAIN and CREDO_CERTIFICATE_ARN in front of it:"
say "        cd $REPO_DIR && bash $OPS_DIR/remake.sh $ENVNAME"
say "      That runs ops/stack.sh env $ENVNAME, ops/release.sh, ops/app.sh and ops/check.sh, then turns on: $(workflows_of "$ENVNAME" | tr '\n' ' ')"
say "      If the stack step ends with \"the box never answered through the endpoint\", the secret AWS_ROLE_ARN of environment $ENVNAME still holds the deleted role's address: run remake.sh again (the stack is then an update, and it reaches the secret step)."
say "   2. make the operator again, and open its link at the new address to make your passkey:"
say "        cd $REPO_DIR && bash $OPS_DIR/operator.sh $ENVNAME"
say "-- what nothing re-creates (read this before you type the confirmation):"
say "   a. THE RECORDS. All of $ENVNAME's data is one SQLite file on the records disk, a disk of its own, copied second by second to the copy bucket. After this run the copy bucket and its files are gone, and the records disk is deleted by the stack delete after it takes one snapshot of it (the template's Snapshot policy); that snapshot stays until you delete it, and no script in ops/ restores a snapshot into a new box. The box's root disk holds only the file as it stood before the copy began and is deleted with the box. With RIDGE_KEEP_DISK_SNAPSHOT=1 one more snapshot of the records disk is taken first. Snapshots of the records disk existing right now: ${NRSNAP:-none to read (no records disk in the stack)}; of the root disk: ${NSNAP:-unknown, not read}."
say "   b. THE OPERATOR AND THE COPIES. After the remake $ENVNAME holds no operator and no demo copy, and nothing fills the demo copies again: ops/operator.sh makes the operator's one-time join link on the new $ENVNAME (passkeys are bound to the address, so old ones stop working at the new one), and empty clients are made at the console's /operator."
say "   c. THE ADDRESS. The app's address is a CloudFront domain CloudFront chooses, so a re-created $ENVNAME has a NEW address unless a custom domain is set; a DNS record that points at the old distribution is repointed by hand. Anything that holds the old address (links given to people, Bruno environment files, bookmarks, docs) must be updated."
say "   d. THE KEYS ON THE BOX. ops/app.sh reads the BFF's keys from the box and copies them to the function; they live on the box's disk and are gone with it. A new box makes new ones, but for the delivery photos' bucket and its key: /etc/c-storage/photo-store.env is on that disk too and no new box makes it. Have the key at hand (or make a new one) before the remake: its check is red until ops/photo-store.sh $ENVNAME has written the file; then run ops/remake.sh $ENVNAME again."
say "   e. THE LOG LINES. The two log groups keep 14 days of lines. They are deleted here; the lines cannot be re-created."
say "   f. THE ALLOWED ADDRESSES. The origins list's file is deleted: each address added with ops/origins.sh is added again."
say "   g. UNKNOWN: whether anything else in the account depends on $ENVNAME or was created by hand outside the stack. This script reads instances tagged Env=$ENVNAME, the network interfaces in $ENVNAME's subnet, log groups starting with credo-$ENVNAME and the stack list; it cannot see anything else."
say "-- GitHub's environment $ENVNAME and its secret are left as they are; no workflow file is deleted."
say "== END RE-UP"
say ""

if [ "$HAVE_STACK" = 0 ]; then
  say "== nothing to destroy on AWS (no stack, no box). Nothing was read back as gone, because nothing was deleted. No name was asked for and no workflow was changed."
  say "-- looking for an orphaned disk: unattached (available) volumes in this region. One tagged Name=$ROOT_NAME is $ENVNAME's root disk; only one with no tags is a CANDIDATE, not proven $ENVNAME's. A box's root disk here is 8 GB gp3, encrypted."
  ORPHANS=$(aws ec2 describe-volumes --filters Name=status,Values=available --output json |
    jq -r '.Volumes[] | "   \(.VolumeId)  \(.Size) GB  \(.VolumeType)  encrypted=\(.Encrypted)  made \(.CreateTime)  tags=\([.Tags[]? | "\(.Key)=\(.Value)"] | join(","))"')
  if [ -n "$ORPHANS" ]; then printf '%s\n' "$ORPHANS" | scrub; else say "   none found"; fi
  say "   This script deletes none of them: the records live on such a disk. If one is $ENVNAME's and you do not want it, delete it yourself."
else
  # ---- 4. the typed confirmation, before anything is changed
  say "== 4. confirmation"
  say "   This will, with no way back (except the disk snapshot if you set it, snapshot requested: $KEEP_SNAPSHOT):"
  [ -z "$BOX" ] || say "     terminate box $BOX and delete its root disk $VOL"
  [ -z "$DEADBOX" ] || [ -z "$VOL" ] || say "     delete the root disk $VOL, left by the terminated box $DEADBOX"
  [ -z "$BUCKET" ] || say "     delete every file in bucket $BUCKET"
  [ -z "$ORIGB" ] || say "     delete the origins list's file in bucket $ORIGB"
  [ -z "$COPYB" ] || say "     delete every file in the copy bucket $COPYB, then the bucket"
  [ -z "$RECVOL" ] || say "     delete the records disk $RECVOL with the stack, after the stack's own snapshot of it (which stays)"
  say "     delete stack $STACK and every resource listed above, and the two log groups"
  [ -z "$WF_FILES" ] || say "     switch off the workflows that reach $ENVNAME: $(printf '%s' "$WF_FILES" | tr '\n' ' ')"
  [ -z "$STAYS" ] || say "     ($STAYS)"
  say "   Type the environment's name ($ENVNAME) and press Enter to go on. Anything else stops here, with nothing changed."
  printf '   > ' >&3
  ANSWER=''
  if [ "${OPS_TEST_NO_TTY:-}" = 1 ]; then
    read -r ANSWER || ANSWER=''
  else
    read -r ANSWER </dev/tty || ANSWER=''
  fi
  say "   typed: $ANSWER"
  [ "$ANSWER" = "$ENVNAME" ] || fail "the typed name was not '$ENVNAME'. Nothing was changed: the workflows are still on and nothing was destroyed."

  # ---- 5. the workflows that reach the environment, off
  say "== 5. GitHub workflows that name environment: $ENVNAME, switched off (never deleted)"
  [ -n "$WF_FILES" ] || say "   none to switch off: $STAYS"
  for base in $WF_FILES; do
    p=.github/workflows/$base
    st=$(wf_state "$p")
    [ -n "$st" ] || fail "GitHub does not list $p (is the file on the default branch?). Nothing was disabled for it; nothing was destroyed."
    if [ "$st" = active ]; then
      say "   disabling $base (was: $st)"
      gh workflow disable "$base" --repo "$REPO" 2>&1 | scrub
    else
      say "   $base is already off (state: $st)"
    fi
    WF_OFF=1
  done
  say "-- after (gh workflow list --all):"
  wf_table
  for base in $WF_FILES; do
    st=$(wf_state ".github/workflows/$base")
    [ -n "$st" ] && [ "$st" != active ] || fail "$base is still '$st' after the disable. Nothing was destroyed."
    say "   read back: $base is off (state: $st)"
  done
  OTHER_ACTIVE=$( (gh workflow list --all --repo "$REPO" --limit 100 --json path,state |
    jq -r '.[] | select(.state == "active") | .path') || true)
  if [ -n "$OTHER_ACTIVE" ]; then
    say "   stay on, because they do not reach $ENVNAME:"
    printf '%s\n' "$OTHER_ACTIVE" | sed 's/^/     /' | scrub
  fi
  no_runs

  # ---- 6. destroy, in dependency order
  say "== 6. destroying (started $(date '+%H:%M:%S'))"
  gone() { # <label> <command...>: succeeds only when the command fails with a not-found message, asked again for GONE_S
    local label=$1 out until waiting=''
    shift
    until=$(($(date +%s) + GONE_S))
    # AWS answers a deleted name for a while after the delete
    while out=$("$@" 2>&1); do
      [ "$(date +%s)" -lt "$until" ] || fail "$label is still there after the delete."
      [ -n "$waiting" ] || say "   $label is still there: asking again for up to $GONE_S seconds, until $(clock "$until")"
      waiting=1
      sleep "$GONE_TICK"
    done
    case "$out" in
      *NotFound* | *NoSuch* | *"does not exist"* | *"not found"* | *"Not Found"* | *404*) say "   read back: $label is gone" ;;
      *) fail "could not tell whether $label is gone; the command said: $out" ;;
    esac
  }

  # 6a. the stack's status right before acting: it must not have moved since the list
  ST2=$(aws cloudformation describe-stacks --stack-name "$STACK" --query 'Stacks[0].StackStatus' --output text)
  [ "$ST2" = "$ST" ] || fail "stack $STACK changed status from $ST to $ST2 while you were reading. Nothing was destroyed; run again."

  # 6b. the disk snapshot, only on request: the records disk (the root disk when the stack has none)
  SNAPVOL=${RECVOL:-$VOL}
  if [ "$KEEP_SNAPSHOT" = 1 ] && [ -n "$SNAPVOL" ]; then
    say "-- 6b. snapshot of disk $SNAPVOL (requested)"
    SNAP=$(aws ec2 create-snapshot --volume-id "$SNAPVOL" --description "$ENVNAME disk before teardown" \
      --tag-specifications "ResourceType=snapshot,Tags=[{Key=Env,Value=$ENVNAME},{Key=Note,Value=before-teardown}]" --query SnapshotId --output text)
    say "   snapshot $SNAP started; waiting for it to complete"
    aws ec2 wait snapshot-completed --snapshot-ids "$SNAP"
    SS=$(aws ec2 describe-snapshots --snapshot-ids "$SNAP" --query 'Snapshots[0].State' --output text)
    [ "$SS" = completed ] || fail "snapshot $SNAP is '$SS', not completed. The box was not touched."
    say "   read back: snapshot $SNAP is completed (it stays in the account until you delete it)"
  fi

  # 6c. the box: a stack delete retains it (and its subnet and groups then cannot go), so it is terminated first
  if [ -n "$BOX" ]; then
    say "-- 6c. terminate box $BOX"
    CUR=$(aws ec2 describe-instances --instance-ids "$BOX" --query 'Reservations[0].Instances[0].[Tags[?Key==`Env`]|[0].Value,SubnetId]' --output text)
    [ "$CUR" = "$ENVNAME"$'\t'"$SUBNET" ] || fail "box $BOX is not what was listed (tag/subnet now: $CUR). Not terminated."
    # before the box goes: afterwards nothing says the disk was its
    aws ec2 create-tags --resources "$VOL" --tags "Key=Env,Value=$ENVNAME" "Key=Name,Value=$ROOT_NAME" "Key=Box,Value=$BOX" >/dev/null ||
      fail "the root disk $VOL could not be tagged, so a stopped run could not find it again. The box was not terminated."
    aws ec2 terminate-instances --instance-ids "$BOX" >/dev/null
    aws ec2 wait instance-terminated --instance-ids "$BOX"
    BS=$(aws ec2 describe-instances --instance-ids "$BOX" --query 'Reservations[0].Instances[0].State.Name' --output text)
    [ "$BS" = terminated ] || fail "box $BOX is '$BS' after the wait, not terminated."
    say "   read back: box $BOX is terminated"
  fi

  # 6d. the disk: it outlives the box when delete-on-termination is false
  if [ -n "$VOL" ]; then
    say "-- 6d. delete the root disk $VOL"
    if VOUT=$(aws ec2 describe-volumes --volume-ids "$VOL" --output json 2>&1); then
      VST=$(jq -r '.Volumes[0].State' <<<"$VOUT")
      VATT=$(jq -r '.Volumes[0].Attachments | length' <<<"$VOUT")
      [ "$VATT" = 0 ] || fail "disk $VOL is still attached to something ($VATT attachment); not deleted."
      say "   disk $VOL is '$VST' with no attachment; waiting until it is available"
      aws ec2 wait volume-available --volume-ids "$VOL"
      aws ec2 delete-volume --volume-id "$VOL"
      gone "disk $VOL" aws ec2 describe-volumes --volume-ids "$VOL"
    else
      case "$VOUT" in
        *NotFound*) say "   read back: disk $VOL is already gone (it went with the box)" ;;
        *) fail "could not read disk $VOL: $VOUT" ;;
      esac
    fi
  fi

  # 6e. the files of the two buckets a stack delete takes only once empty
  # Counts are asked as json: with text the query runs once a page, one number for every 1,000 files. A delete
  # line can follow the CLI's progress line, which ends in a carriage return alone.
  empty_bucket() { # <bucket> <its logical id in lower case> <the files counted before>
    local bucket=$1 kind=$2 counted=$3 out deleted left
    case "$bucket" in "$ENVNAME-$kind"-*) ;; *) fail "bucket name '$bucket' lost its $ENVNAME prefix; not emptied." ;; esac
    say "-- 6e. empty bucket $bucket (the bucket itself goes with the stack)"
    out=$(aws s3 rm "s3://$bucket" --recursive 2>&1) || fail "emptying bucket $bucket failed; AWS said: $out"
    deleted=$(printf '%s\n' "$out" | tr '\r' '\n' | grep -c '^delete: ' || true)
    say "   AWS reported $deleted delete(s); $counted file(s) were counted before"
    [ "$deleted" = "$counted" ] || fail "bucket $bucket: $deleted delete(s) reported against $counted file(s) counted before. The stack delete was not started."
    left=$(aws s3api list-objects-v2 --bucket "$bucket" --query 'length(Contents || `[]`)' --output json 2>"$WORK/left.err") ||
      fail "could not read bucket $bucket after emptying it, so I cannot say it is empty; AWS said: $(cat "$WORK/left.err"). The stack delete was not started."
    case "$left" in None | "") left=0 ;; esac
    [ "$left" = 0 ] || fail "bucket $bucket still holds $left file(s) after the delete."
    say "   read back: bucket $bucket holds 0 files"
  }
  [ -z "$BUCKET" ] || empty_bucket "$BUCKET" uibucket "$NOBJ"
  [ -z "$ORIGB" ] || empty_bucket "$ORIGB" originsbucket "$NORIG"

  # 6e2. the copy bucket: kept by a stack delete (Retain), so its files and then the bucket go here
  if [ -n "$COPYB" ]; then
    case "$COPYB" in "$ENVNAME"-copybucket-*) ;; *) fail "bucket name '$COPYB' lost its $ENVNAME prefix; not emptied." ;; esac
    say "-- 6e2. empty and delete the copy bucket $COPYB"
    # the box copies until it is terminated, so the count taken before the question is taken again now
    NBEFORE=$NCOPY
    NCOPY=$(aws s3api list-objects-v2 --bucket "$COPYB" --query 'length(Contents || `[]`)' --output json 2>"$WORK/count.err") ||
      fail "could not count the files in bucket $COPYB again; AWS said: $(cat "$WORK/count.err"). The bucket was not emptied and the stack delete was not started."
    case "$NCOPY" in None | "") NCOPY=0 ;; esac
    [ "$NCOPY" = "$NBEFORE" ] || say "   counted again now the box is gone: $NCOPY file(s) ($NBEFORE before the question)"
    CRMOUT=$(aws s3 rm "s3://$COPYB" --recursive 2>&1) || fail "emptying bucket $COPYB failed; AWS said: $CRMOUT"
    CDELETED=$(printf '%s\n' "$CRMOUT" | tr '\r' '\n' | grep -c '^delete: ' || true)
    say "   AWS reported $CDELETED delete(s); $NCOPY file(s) were counted before"
    [ "$CDELETED" = "$NCOPY" ] || fail "bucket $COPYB: $CDELETED delete(s) reported against $NCOPY file(s) counted before. The bucket was not deleted and the stack delete was not started."
    CLEFT=$(aws s3api list-objects-v2 --bucket "$COPYB" --query 'length(Contents || `[]`)' --output json 2>"$WORK/left.err") ||
      fail "could not read bucket $COPYB after emptying it, so I cannot say it is empty; AWS said: $(cat "$WORK/left.err"). The stack delete was not started."
    case "$CLEFT" in None | "") CLEFT=0 ;; esac
    [ "$CLEFT" = 0 ] || fail "bucket $COPYB still holds $CLEFT file(s) after the delete."
    aws s3api delete-bucket --bucket "$COPYB"
    gone "bucket $COPYB" aws s3api head-bucket --bucket "$COPYB"
  fi

  # 6f. the stack: everything else in it
  say "-- 6f. delete stack $STACK (CloudFront and the function's interfaces are slow)"
  aws cloudformation delete-stack --stack-name "$STACK"
  if ! aws cloudformation wait stack-delete-complete --stack-name "$STACK"; then
    say "   the stack did not finish deleting. Its failed events:"
    aws cloudformation describe-stack-events --stack-name "$STACK" --output json 2>/dev/null |
      jq -r '[.StackEvents[] | select(.ResourceStatus | test("FAILED"))] | .[0:6][] | "   \(.LogicalResourceId)  \(.ResourceStatus)  \(.ResourceStatusReason // "-")"' | scrub || true
    fail "stack $STACK is not deleted (events above). The box, disk and files are already gone, and $WF_SAYS. A function's network interface can take a while to release: run this script again in 20 minutes, it will pick up from here."
  fi
  gone "stack $STACK" aws cloudformation describe-stacks --stack-name "$STACK"

  # 6f2. the records disk: the stack delete took a snapshot of it and deleted it; read both back
  if [ -n "$RECVOL" ]; then
    say "-- 6f2. the records disk $RECVOL"
    gone "records disk $RECVOL" aws ec2 describe-volumes --volume-ids "$RECVOL"
    RSNAPS=$(aws ec2 describe-snapshots --owner-ids self --filters "Name=volume-id,Values=$RECVOL" --query 'Snapshots[].SnapshotId' --output text | tr '\t' ' ')
    [ -n "$RSNAPS" ] || fail "the stack delete left no snapshot of the records disk $RECVOL, and the disk is gone: the records are in no place this script can name. Look in the account's snapshots before anything else."
    say "   read back: the snapshot(s) of the records disk, kept until you delete them: $RSNAPS"
  fi

  # 6g. the log groups, only if the stack delete left them
  for lgn in "$LOG_GROUP_BFF" "$LOG_GROUP_API"; do
    found=$(aws logs describe-log-groups --log-group-name-prefix "$lgn" --query "logGroups[?logGroupName=='$lgn'] | length(@)" --output text)
    if [ "$found" != 0 ]; then
      say "-- 6g. log group $lgn survived the stack; deleting it by its exact name"
      aws logs delete-log-group --log-group-name "$lgn"
      found=$(aws logs describe-log-groups --log-group-name-prefix "$lgn" --query "logGroups[?logGroupName=='$lgn'] | length(@)" --output text)
      [ "$found" = 0 ] || fail "log group $lgn is still there after the delete."
      say "   read back: log group $lgn is gone"
    else
      say "   read back: log group $lgn is gone (the stack removed it)"
    fi
  done

  # 6h. a last read of every name from the enumeration
  say "-- 6h. last read of every name"
  if [ -n "$BOX" ]; then
    if BOUT=$(aws ec2 describe-instances --instance-ids "$BOX" --query 'Reservations[0].Instances[0].State.Name' --output text 2>&1); then
      [ "$BOUT" = terminated ] || fail "box $BOX is '$BOUT'"
      say "   box $BOX: terminated"
    else
      case "$BOUT" in
        *NotFound*) say "   box $BOX: gone (AWS no longer lists it)" ;;
        *) fail "could not read box $BOX: $BOUT" ;;
      esac
    fi
  fi
  [ -z "$VOL" ] || gone "disk $VOL" aws ec2 describe-volumes --volume-ids "$VOL"
  [ -z "$BUCKET" ] || gone "bucket $BUCKET" aws s3api head-bucket --bucket "$BUCKET"
  [ -z "$ORIGB" ] || gone "bucket $ORIGB" aws s3api head-bucket --bucket "$ORIGB"
  [ -z "$COPYB" ] || gone "bucket $COPYB" aws s3api head-bucket --bucket "$COPYB"
  [ -z "$RECVOL" ] || gone "disk $RECVOL" aws ec2 describe-volumes --volume-ids "$RECVOL"
  for logical in Distribution Bff Api UiAccess UiRewrite BffRole DeployRole BoxGroup BffGroup Subnet; do
    id=$(phys "$logical")
    [ -n "$id" ] || continue
    case "$logical" in
      Distribution) gone "distribution $id" aws cloudfront get-distribution --id "$id" ;;
      Bff) gone "function $id" aws lambda get-function --function-name "$id" ;;
      Api) gone "HTTP API $id" aws apigatewayv2 get-api --api-id "$id" ;;
      UiAccess) gone "access control $id" aws cloudfront get-origin-access-control --id "$id" ;;
      UiRewrite) gone "CloudFront function credo-$ENVNAME-rewrite" aws cloudfront describe-function --name "credo-$ENVNAME-rewrite" ;;
      BffRole | DeployRole) gone "role $id" aws iam get-role --role-name "$id" ;;
      BoxGroup | BffGroup) gone "security group $id" aws ec2 describe-security-groups --group-ids "$id" ;;
      Subnet) gone "subnet $id" aws ec2 describe-subnets --subnet-ids "$id" ;;
    esac
  done
  REST=$(aws ec2 describe-instances --filters "Name=tag:Env,Values=$ENVNAME" --query 'Reservations[].Instances[?State.Name!=`terminated`].InstanceId' --output text | tr '\t' '\n' | grep . || true)
  [ -z "$REST" ] || fail "instances tagged Env=$ENVNAME still exist: $REST"
  say "   no instance tagged Env=$ENVNAME is left"
fi

# ---- the closing
FINISHED=1
say ""
if [ "$HAVE_STACK" = 0 ]; then
  say "== verdict: $ENVNAME's stack and box were already gone, so nothing was destroyed by this run, and no workflow was changed"
  say "== CLOSING, in plain words:"
  say "   Gone before this run: the stack $STACK and any box tagged Env=$ENVNAME (I found neither). Nothing was read back as gone, because this run deleted nothing on AWS."
  say "   Check the list of unattached volumes printed above: an orphaned root disk keeps billing and may hold the records, and this script did not delete any."
else
  case "$OFF_LIST" in
    *" "*) OFF_VERB=are ;;
    *) OFF_VERB=is ;;
  esac
  say "== verdict: $ENVNAME is destroyed${OFF_LIST:+, $OFF_LIST $OFF_VERB off}${STAYS:+, $STAYS}"
  say "== CLOSING, in plain words:"
  if [ -n "$DEADBOX" ] && [ -z "$VOL" ]; then
    GONE_BOX="the box (its root disk was not found by its tags: see the unattached disks listed above)"
  else
    GONE_BOX="the box and its root disk"
  fi
  say "   Gone: $GONE_BOX, the copy bucket and its files, the records disk (its snapshot stays: ${RSNAPS:-none, the stack had no records disk}), the UI bucket and its files, the origins list's bucket where there was one, the function, the API, the CloudFront distribution, the deploy role and the function's role, the security groups, $ENVNAME's subnet, and the two log groups. Each was read back as gone above."
fi
say "   What remains in the account: the network stack $NETWORK_STACK and GitHub's provider stack $GITHUB_STACK (shared, not $ENVNAME's), and any other stack in the list near the top. If you set RIDGE_KEEP_DISK_SNAPSHOT=1, one snapshot of the old disk remains and costs a few cents a month${SNAP:+ (it is $SNAP)}. On GitHub: the environment $ENVNAME and its secret remain, and no workflow file was deleted."
if [ -n "${RSNAPS:-}" ]; then
  RECORDS_FATE="Its records live on only in the snapshot(s) of the records disk${SNAP:+ (one is $SNAP)}, which no script here restores into a new box."
else
  RECORDS_FATE="Its records are gone with the disk${SNAP:+ unless you restore snapshot $SNAP, which no script here does}."
fi
say "   $ENVNAME is gone until it is re-created. $RECORDS_FATE The way back is the RE-UP section above (also in the log under '== RE-UP'). The command that remakes $ENVNAME and turns the workflows back on:"
say "        cd $REPO_DIR && bash $OPS_DIR/remake.sh $ENVNAME"
say "   (with CREDO_DOMAIN and CREDO_CERTIFICATE_ARN in front of it)"
say "   Then the operator, whose link you open to make your passkey:"
say "        cd $REPO_DIR && bash $OPS_DIR/operator.sh $ENVNAME"
