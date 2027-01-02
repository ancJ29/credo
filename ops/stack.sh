#!/usr/bin/env bash
# ops/stack.sh network | github | env <name> [--plan] [--take <LogicalId>]... [--more-boxes <list>] [--night on|off] [--screens-host <host>|none]
# Makes or changes one stack through a change set built from the template in origin/main, so only a
# reviewed template reaches AWS. A change set that removes or replaces anything is deleted and
# named, unless the plan's step names that logical id with --take. --plan builds and reads the
# change set, deletes it, and changes nothing: for a first creation it also deletes the empty stack
# that CloudFormation keeps for the change set (REVIEW_IN_PROGRESS), so the next run is a creation too.
# --more-boxes b2,b3 (env only) is the names of the boxes added to the home box, one block each in the template
# (the loop over MoreBoxes); a blank value is the word none, which the template reads as no box. Without the flag the stack keeps the list it has: a box is
# added or taken out by naming the whole list. A box taken out is a removal, which the guard refuses unless it is
# named with --take (its instance, its records disk, its attachment, its role and its profile).
# --night on|off (env only) is the stack's NightStop parameter: on makes the box's start schedule at 08:00 +07 (one a box), its group and the role it
# takes, and the box's own timer, switched on by the next release (ops/release.sh), stops it at 01:00; off takes
# them away, and the next release switches the timer off, so run it and that release between 08:00 and 01:00. Without the flag the stack keeps the value it has
# (a stack made before the parameter has none, so the template's off stands), as --more-boxes does.
# --screens-host <host>|none (env only) is the stack's ScreensHost parameter: the host CloudFront takes the screens'
# files from in place of the UI's bucket; none is the bucket again. Without the flag the stack keeps the value it has.
# For now none is the only value taken: the page Netlify serves names no commit, so ops/check.sh and every later deploy
# of an environment pointed at it would be red.
# Switching off removes those three, and the guard refuses each unless it is named: --night off --take NightGroup --take NightStartRole
# --take BoxStart, and --take MoreBoxStart<name> for each box added (the template's own ids, the ones HasNight holds).
# A box taken out while the night is on is six: its start schedule, MoreBoxStart<name>, with the five of its own.
# Once the update completes, the copy under each box taken out (its <name>/records/ and <name>/activity/ in the copy bucket, the records' and
# the activity log's) is deleted and read back empty; --plan shows both paths, their count and their newest time first. A box added clears
# what is left under both before the change set runs (a log copy left behind would refuse the new box's first release). A run with no list, or one that
# adds or takes out no box, reads no bucket.
# Run by the human, from a worktree at main, in a terminal holding an AWS session. Never by CI.
# Expected length: about 5 minutes for network and env (the endpoint and the box take the time),
# about a minute for github.
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

NETWORK_STACK=credo-network
GITHUB_STACK=credo-github
GITHUB_ISSUER=token.actions.githubusercontent.com

usage() {
  echo "usage: ops/stack.sh network | github | env <name> [--plan] [--take <LogicalId>]... [--more-boxes <list>] [--night on|off] [--screens-host <host>|none]" >&2
  exit 2
}

[ $# -ge 1 ] || usage
KIND=$1
shift
ENVNAME=''
case "$KIND" in
  network | github) ;;
  env)
    [ $# -ge 1 ] || usage
    ENVNAME=$1
    shift
    ;;
  *) usage ;;
esac
PLAN_ONLY=0
TAKE='[]'
MORE_BOXES=''
MORE_BOXES_GIVEN=0
NIGHT=''
SCREENS_HOST=''
while [ $# -gt 0 ]; do
  case "$1" in
    --plan) PLAN_ONLY=1 ;;
    --take)
      [ $# -ge 2 ] || usage
      [ -n "$2" ] || usage # a blank id names nothing and would still print as an authorisation
      TAKE=$(jq -c --arg id "$2" '. + [$id]' <<<"$TAKE")
      shift
      ;;
    --more-boxes)
      [ $# -ge 2 ] || usage
      [ "$KIND" = env ] || usage
      [ "$MORE_BOXES_GIVEN" = 0 ] || usage
      MORE_BOXES=$2
      MORE_BOXES_GIVEN=1
      shift
      ;;
    --night)
      [ $# -ge 2 ] || usage
      [ "$KIND" = env ] || usage
      [ -z "$NIGHT" ] || usage
      case "$2" in on | off) NIGHT=$2 ;; *) usage ;; esac
      shift
      ;;
    --screens-host)
      [ $# -ge 2 ] || usage
      [ "$KIND" = env ] || usage
      [ -z "$SCREENS_HOST" ] || usage
      [[ "$2" =~ ^(none|[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+)$ ]] || usage
      SCREENS_HOST=$2
      shift
      ;;
    *) usage ;;
  esac
  shift
done
if [ -n "$SCREENS_HOST" ] && [ "$SCREENS_HOST" != none ]; then
  die "--screens-host takes none alone for now: the page Netlify serves names no commit, so ops/check.sh and every later deploy would be red; nothing was changed"
fi
# A list is never blank: AWS reads a blank CommaDelimitedList as one empty name, so no box is the word none (env.yml's HasMoreBoxes).
if [ "$MORE_BOXES_GIVEN" = 1 ]; then
  boxes_list_refusal "$MORE_BOXES" || exit 1
  [ -n "$MORE_BOXES" ] || MORE_BOXES=none
fi

case "$KIND" in
  network)
    STACK=$NETWORK_STACK
    TEMPLATE=network.yml
    CAPS=''
    STEPS=6
    ;;
  github)
    STACK=$GITHUB_STACK
    TEMPLATE=github.yml
    CAPS=''
    STEPS=7
    ;;
  env)
    [[ "$ENVNAME" =~ ^[a-z][a-z0-9-]{1,20}$ ]] || die "'$ENVNAME' is not an environment name (a-z, 0-9, -)"
    STACK=$ENVNAME
    TEMPLATE=env.yml
    # CAPABILITY_AUTO_EXPAND beside it for the loop's transform: AWS says it has no effect on a change set (docs/plans/2026-11-11-pooled-shape.md, step 6)
    CAPS='CAPABILITY_IAM CAPABILITY_AUTO_EXPAND'
    STEPS=10
    # A key run (ops/keys.sh front-door) ends at the outputs: it opens no box and writes nothing to GitHub.
    [ -z "${FRONT_DOOR_KEY_FILE:-}" ] || STEPS=6
    ;;
esac

log_start stack "${ENVNAME:-$KIND}"
mkwork
real_ok "${ENVNAME:-$KIND}" "a change set is shown first, and a removal or replacement is refused unless named; the network and GitHub stacks sit under every environment"
main_synced

CS=''
CS_OPEN=0
# cleanup_extra: a change set left behind is deleted, whatever ended the run; and a stack that
# holds nothing but that change set (REVIEW_IN_PROGRESS) is deleted with it. After an execute,
# CS_OPEN is 0 and the stack is left alone.
cleanup_extra() {
  local status
  if [ "$CS_OPEN" = 1 ]; then
    aws cloudformation delete-change-set --stack-name "$STACK" --change-set-name "$CS" >/dev/null 2>&1 || true
    status=$(aws cloudformation describe-stacks --stack-name "$STACK" --query 'Stacks[0].StackStatus' --output text 2>/dev/null) || status=''
    if [ "$status" = REVIEW_IN_PROGRESS ]; then
      aws cloudformation delete-stack --stack-name "$STACK" >/dev/null 2>&1 || true
      aws cloudformation wait stack-delete-complete --stack-name "$STACK" >/dev/null 2>&1 || true
    fi
  fi
}

# front_door_key_param: appends FrontDoorKey to PARAMS, the secret the distribution adds to every call
# it passes to the API. Made here (32 random bytes, as the release makes the store's keys) on a creation
# and once for a stack made before the parameter; kept on every other run; or, for a key run, taken from
# the 0600 file FRONT_DOOR_KEY_FILE names. It is masked, so the end-of-run search reads the log for it, and
# never printed: it reaches aws in a file in WORK (0700), not on a command line.
front_door_key_param() {
  local key f mode
  f=${FRONT_DOOR_KEY_FILE:-}
  if [ -n "$f" ]; then
    [ -f "$f" ] || die "FRONT_DOOR_KEY_FILE names no file"
    mode=$(stat -c %a "$f" 2>/dev/null || stat -f %Lp "$f")
    [ "$mode" = 600 ] || die "the key file's mode is $mode: it must be 0600"
    key=$(tr -d '\n' <"$f")
    [[ "$key" =~ ^[0-9a-f]{64}$ ]] || die "the key file does not hold one key of 64 hex characters"
  elif [ "$CS_TYPE" = CREATE ] || [ -z "$(stack_param FrontDoorKey)" ]; then
    key=$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
  else
    add_param FrontDoorKey
    return 0
  fi
  mask "$key"
  # The key reaches jq on a pipe, never as an --arg (add_param's form), which is a command line any user's ps reads.
  # PARAMS holds no key before this line: this is the last parameter in both branches of the caller.
  PARAMS=$(printf '%s' "$key" | jq -Rsc --argjson p "$PARAMS" '$p + [{ParameterKey: "FrontDoorKey", ParameterValue: .}]')
}

# stack_events: what failed, from the stack's events
stack_events() {
  aws cloudformation describe-stack-events --stack-name "$STACK" --output json |
    jq -r '.StackEvents[] | select(.ResourceStatus | test("FAILED")) | "  \(.LogicalResourceId): \(.ResourceStatusReason)"' | head -10
}

# free_cidr <vpc cidr> <vpc id> → the lowest unused 10.x.N.0/24 for N >= 1
free_cidr() {
  local prefix used n
  prefix=$(cut -d. -f1,2 <<<"$1")
  used=$(aws ec2 describe-subnets --filters "Name=vpc-id,Values=$2" --query 'Subnets[].CidrBlock' --output text)
  for n in $(seq 1 255); do
    if ! grep -qw -- "$prefix.$n.0/24" <<<"$used"; then
      echo "$prefix.$n.0/24"
      return 0
    fi
  done
  die "the VPC holds no free /24"
}

step "the Region is enabled"
region_enabled

# --- github: the provider, only where the account lacks one ---
if [ "$KIND" = github ]; then
  step "the account's providers"
  stack_load "$STACK"
  choose_change_type
  if [ "$CS_TYPE" = CREATE ]; then
    arn=$(aws iam list-open-id-connect-providers --query "OpenIDConnectProviderList[].Arn" --output text |
      tr '\t' '\n' | grep "/$GITHUB_ISSUER\$" || true)
    if [ -n "$arn" ]; then
      aud=$(aws iam get-open-id-connect-provider --open-id-connect-provider-arn "$arn" --query ClientIDList --output text)
      case " $aud " in
        *" sts.amazonaws.com "*) ok "found already there: the provider for $GITHUB_ISSUER holds the audience sts.amazonaws.com; no stack made" ;;
        *) die "the account's provider for $GITHUB_ISSUER lacks the audience sts.amazonaws.com (it holds: $aud)" ;;
      esac
      exit 0
    fi
  fi
fi

# --- the change set ---
step "the parameters"
git -C "$REPO_DIR" show "origin/main:ops/$TEMPLATE" >"$WORK/template.yml" ||
  die "origin/main holds no ops/$TEMPLATE: the template must be merged first"
echo "template: ops/$TEMPLATE at origin/main $(git -C "$REPO_DIR" rev-parse --short origin/main)"
# CloudFormation takes a template body of at most 51,200 bytes (a larger one fails at the change set); the way past it is
# a shorter template, never a body sent another way (ops/README.md, "A change to a template").
TEMPLATE_LIMIT=51200
template_bytes=$(wc -c <"$WORK/template.yml" | tr -d ' ')
[ "$template_bytes" -le "$TEMPLATE_LIMIT" ] ||
  die "ops/$TEMPLATE at origin/main is $template_bytes bytes, over CloudFormation's limit of $TEMPLATE_LIMIT for a template body: shorten the template, then merge it; nothing was changed"

stack_load "$STACK"
choose_change_type
echo "stack $STACK: $CS_TYPE"
# The boxes taken out: those the stack holds that the list given leaves out. Each one's copy in the bucket goes after the update
# (a run with no list keeps it, and a creation holds none).
TAKEN_OUT=''
ADDED=''
COPY_BUCKET=''
if [ "$KIND" = env ] && [ "$MORE_BOXES_GIVEN" = 1 ] && [ "$CS_TYPE" = UPDATE ]; then
  TAKEN_OUT=$(stack_boxes | grep -vxFf <(tr ',' '\n' <<<"$MORE_BOXES") || true)
  # The boxes added: those the list names that the stack does not hold (the word none is no box). Anything under an added name's path is a leftover
  # of an earlier box of that name; nothing writes there, so it is cleared before the change set runs.
  ADDED=$(tr ',' '\n' <<<"$MORE_BOXES" | grep -vxFf <(stack_boxes; echo none) || true)
  if [ -n "$TAKEN_OUT" ] || [ -n "$ADDED" ]; then
    COPY_BUCKET=$(out CopyBucketName)
    [ -n "$COPY_BUCKET" ] || die "stack $STACK names no copy bucket (CopyBucketName), so the copy of $(tr '\n' ' ' <<<"$TAKEN_OUT")cannot be found: nothing was changed"
  fi
fi
PARAMS='[]'
case "$KIND" in
  network)
    if [ "$CS_TYPE" = CREATE ]; then
      # The first zone, by name, that offers the box's type; an update keeps it.
      zone=$(aws ec2 describe-instance-type-offerings --location-type availability-zone \
        --filters Name=instance-type,Values=t4g.nano --query 'sort_by(InstanceTypeOfferings, &Location)[0].Location' --output text)
      [ -n "$zone" ] && [ "$zone" != None ] || die "no zone in $CREDO_REGION offers t4g.nano"
      echo "zone: $zone"
      add_param Zone "$zone"
    else
      add_param Zone
    fi
    ;;
  env)
    net=$(aws cloudformation describe-stacks --stack-name "$NETWORK_STACK" --output json 2>/dev/null) ||
      die "$NETWORK_STACK does not exist: ops/stack.sh network first"
    add_param Env "$ENVNAME"
    # c-storage's and the activity log's ports, each from the unit that sets it: the template has no default, so a run without either fails
    add_param BoxPort "$BOX_PORT"
    add_param AuditPort "$AUDIT_PORT"
    # The boxes added: the list given, else the stack's own kept (a stack made before the parameter has none to keep)
    if [ "$MORE_BOXES_GIVEN" = 1 ]; then
      add_param MoreBoxes "$MORE_BOXES"
    elif [ "$CS_TYPE" = UPDATE ] && stack_has_param MoreBoxes; then
      add_param MoreBoxes
    fi
    # The night stop: the word given, else the stack's own kept (a stack made before the parameter has none, so the template's off stands)
    if [ -n "$NIGHT" ]; then
      add_param NightStop "$NIGHT"
    elif [ "$CS_TYPE" = UPDATE ] && stack_has_param NightStop; then
      add_param NightStop
    fi
    # Where the screens' files come from: the host given (none is the bucket), else the stack's own kept
    if [ -n "$SCREENS_HOST" ]; then
      host=$SCREENS_HOST
      [ "$host" != none ] || host='' # the whole word alone: a host that begins with it is a host
      add_param ScreensHost "$host"
    elif [ "$CS_TYPE" = UPDATE ] && stack_has_param ScreensHost; then
      add_param ScreensHost
    fi
    if [ "$CS_TYPE" = CREATE ]; then
      repo=$(repository)
      add_param Repository "$repo"
      prefix=$(github_subject_prefix "$repo")
      echo "subject prefix: $prefix"
      add_param SubjectPrefix "$prefix"
      vpc=$(jq -r '.Stacks[0].Outputs[] | select(.OutputKey == "VpcId").OutputValue' <<<"$net")
      vpc_cidr=$(jq -r '.Stacks[0].Outputs[] | select(.OutputKey == "VpcCidr").OutputValue' <<<"$net")
      cidr=$(free_cidr "$vpc_cidr" "$vpc")
      # AL2023's arm64 image, read once: an SSM-parameter type would replace the box at an update.
      image=$(aws ssm get-parameter --name /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64 \
        --query Parameter.Value --output text)
      echo "subnet: $cidr; image: $image"
      add_param SubnetCidr "$cidr"
      add_param ImageId "$image"
      front_door_key_param
    else
      # The deploy role trusts this repository: a fork's clone must not move it.
      repo=$(repository)
      repository_matches_stack "$repo"
      add_param Repository
      # The trust's subject, too: GitHub may issue the immutable one (owner@id/name@id), and a fork's
      # clone has other ids. A stack made before the parameter existed takes GitHub's prefix once.
      prefix=$(github_subject_prefix "$repo")
      echo "subject prefix: $prefix"
      add_subject_param "$prefix"
      add_param SubnetCidr
      add_param ImageId
      front_door_key_param
    fi
    # The domain and its certificate (CREDO_DOMAIN, CREDO_CERTIFICATE_ARN): both on the run that sets them,
    # kept as the stack holds them on every other run, never one without the other. They are never read from git
    # and the parameters' print hides them (the certificate's ARN holds the account's id, so it is never in git; a domain may
    # be: a channel of ops/screens-channels names its server); both default to empty in the template, which is today's distribution.
    domain=${CREDO_DOMAIN:-}
    cert=${CREDO_CERTIFICATE_ARN:-}
    if [ -n "$domain" ] || [ -n "$cert" ]; then
      [ -n "$domain" ] && [ -n "$cert" ] || die "CREDO_DOMAIN and CREDO_CERTIFICATE_ARN are set together or not at all"
      [[ "$domain" =~ ^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$ ]] || die "CREDO_DOMAIN is not a domain of two parts or more (lower case, a-z, 0-9, -)"
      [[ "$cert" =~ ^arn:aws:acm:us-east-1:[0-9]{12}:certificate/[0-9a-f-]{36}$ ]] ||
        die "CREDO_CERTIFICATE_ARN is not a certificate in us-east-1, the only Region CloudFront takes certificates from"
      add_param Domain "$domain"
      add_param CertificateArn "$cert"
    elif [ -n "$(stack_param Domain)" ]; then
      add_param Domain
      add_param CertificateArn
    fi
    ;;
esac
echo "$PARAMS" | jq -r '.[] | "  \(.ParameterKey)=\(if .ParameterKey == "FrontDoorKey" then "(not printed)" elif (.ParameterKey | IN("Domain", "CertificateArn")) and .ParameterValue then "(set, not printed)" else (.ParameterValue // "(previous)") end)"'

step "the change set"
CS="ops-$(date -u +%Y%m%d-%H%M%S)"
caps=()
if [ -n "$CAPS" ]; then
  read -ra cap_list <<<"$CAPS"
  caps=(--capabilities "${cap_list[@]}")
fi
CS_OPEN=1
printf '%s\n' "$PARAMS" >"$WORK/params.json"
aws cloudformation create-change-set --stack-name "$STACK" --change-set-name "$CS" --change-set-type "$CS_TYPE" \
  --template-body "file://$WORK/template.yml" --parameters "file://$WORK/params.json" ${caps[@]+"${caps[@]}"} \
  >/dev/null
no_changes=0
if ! aws cloudformation wait change-set-create-complete --stack-name "$STACK" --change-set-name "$CS" 2>/dev/null; then
  reason=$(aws cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$CS" --query StatusReason --output text)
  case "$reason" in
    *"didn't contain changes"* | *"No updates"*) no_changes=1 ;;
    *) die "the change set failed: $reason" ;;
  esac
fi
if [ "$no_changes" = 1 ]; then
  echo "no changes: the stack is as the template says"
  if [ "$PLAN_ONLY" = 1 ]; then
    echo "--plan: nothing changed"
    exit 0
  fi
else
  aws cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$CS" --output json >"$WORK/changes.json"
  # Each change, then one line per detail naming the property that carried it: the change set is deleted
  # on the way out, so this print is the only record of a refusal's cause.
  jq -r '.Changes[]?.ResourceChange | "  \(.Action) \(.LogicalResourceId) (\(.ResourceType)) replacement=\(.Replacement // "none")", (.Details[]? | "      \(.Target.Attribute // "-") \(.Target.Name // "-") requires-recreation=\(.Target.RequiresRecreation // "-") evaluation=\(.Evaluation // "-") source=\(.ChangeSource // "-") cause=\(.CausingEntity // "-")")' "$WORK/changes.json"

  step "the guard: nothing removed or replaced"
  unsafe=$(jq -r --argjson take "$TAKE" -f "$OPS_DIR/unsafe-changes.jq" "$WORK/changes.json")
  if [ -n "$unsafe" ]; then
    echo "REFUSED: this change set removes or replaces:"
    while IFS= read -r line; do echo "  $line"; done <<<"$unsafe"
    echo "The change set is deleted and nothing changed. A change meant on purpose is named in its"
    echo "plan step, and taken with --take <LogicalId>."
    exit 1
  fi
  # A key run (FRONT_DOOR_KEY_FILE) changes the distribution's header and nothing else: a change set that
  # touches another resource, does more to the distribution than modify it, or modifies it for any cause but the
  # FrontDoorKey parameter (a detail the documented parameter change does not explain, ops/key-run-changes.jq) is refused before it runs.
  if [ -n "${FRONT_DOOR_KEY_FILE:-}" ]; then
    others=$(jq -r -f "$OPS_DIR/key-run-changes.jq" "$WORK/changes.json")
    if [ -n "$others" ]; then
      echo "REFUSED: a key run changes the distribution alone, and this change set also holds:"
      while IFS= read -r line; do echo "  $line"; done <<<"$others"
      echo "The change set is deleted and nothing changed. Run ops/stack.sh env $ENVNAME for those changes first."
      exit 1
    fi
    ok "the key run changes the distribution alone"
  fi
  if [ "$TAKE" = '[]' ]; then
    ok "no removal and no replacement"
  else
    ok "nothing unsafe except what was taken: $(jq -r 'join(", ")' <<<"$TAKE")"
  fi

  # what the run deletes after the update, shown before it is done
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    # read first, so a listing that fails ends the run here (a die inside the echo's substitution would not)
    n=$(copy_count "$COPY_BUCKET" "$name")
    t=$(copy_newest "$COPY_BUCKET" "$name")
    echo "  the copy under $(copy_where "$COPY_BUCKET" "$name"): $n file(s), newest $t, is deleted after the update"
  done <<<"$TAKEN_OUT"
  while IFS= read -r name; do
    [ -n "$name" ] || continue
    # read first, so a listing that fails ends the run here (a die inside the echo's substitution would not)
    n=$(copy_count "$COPY_BUCKET" "$name")
    t=$(copy_newest "$COPY_BUCKET" "$name")
    echo "  the copy under $(copy_where "$COPY_BUCKET" "$name"): $n file(s), newest $t, is a leftover of an earlier box of that name, and is deleted before the change set runs"
  done <<<"$ADDED"

  if [ "$PLAN_ONLY" = 1 ]; then
    echo "--plan: the change set is deleted, nothing changed"
    exit 0
  fi

  if [ -n "$ADDED" ]; then
    step "the leftover copy of each box added"
    while IFS= read -r name; do
      [ -n "$name" ] || continue
      copy_clear "$COPY_BUCKET" "$name"
    done <<<"$ADDED"
  fi

  step "execute, and wait"
  aws cloudformation execute-change-set --stack-name "$STACK" --change-set-name "$CS"
  CS_OPEN=0
  if aws cloudformation wait "stack-$(tr '[:upper:]' '[:lower:]' <<<"$CS_TYPE")-complete" --stack-name "$STACK"; then
    ok "stack $STACK: $CS_TYPE complete"
    if [ -n "$TAKEN_OUT" ]; then
      step "the copy of each box taken out"
      while IFS= read -r name; do
        [ -n "$name" ] || continue
        copy_clear "$COPY_BUCKET" "$name"
      done <<<"$TAKEN_OUT"
    fi
  else
    stack_events
    die "stack $STACK did not complete"
  fi
fi

# --- read back ---
step "the outputs"
stack_load "$STACK"
outputs_show

if [ "$KIND" = network ]; then
  vpc=$(out VpcId)
  igw=$(aws ec2 describe-internet-gateways --filters "Name=attachment.vpc-id,Values=$vpc" --query 'length(InternetGateways)' --output text)
  expect "internet gateways on the VPC" 0 "$igw"
  [ "$igw" = 0 ] || exit 1
  echo "zone: $(out Zone)"
fi

if [ "$KIND" = env ] && [ -z "${FRONT_DOOR_KEY_FILE:-}" ]; then
  step "the box over the tunnel"
  # The instance may still be starting its first boot; the key and the tunnel are tried again.
  opened=0
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
    if box_open "$ENVNAME"; then
      opened=1
      break
    fi
    echo "the box does not answer yet; trying again in 15 s"
    sleep 15
  done
  [ "$opened" = 1 ] || die "the box never answered through the endpoint"
  box bash -s <<'REMOTE'
echo "arch: $(uname -m)"
echo "swap: $(swapon --noheadings --show=NAME,SIZE | tr '\n' ' ')"
echo "ssm agent: $(systemctl is-active amazon-ssm-agent || true)"
echo "memory: $(free -m | awk '/^Mem:/{print $7" MiB available of "$2}')"
REMOTE
  step "GitHub's environment $ENVNAME and its secret"
  repo=$(stack_param Repository)
  [ -n "$repo" ] || die "stack $STACK holds no Repository parameter"
  gh api -X PUT "repos/$repo/environments/$ENVNAME" --input - >/dev/null <<'JSON'
{"deployment_branch_policy": {"protected_branches": false, "custom_branch_policies": true}}
JSON
  if ! gh api "repos/$repo/environments/$ENVNAME/deployment-branch-policies" --jq '.branch_policies[].name' | grep -qxF "deploy/$ENVNAME"; then
    gh api -X POST "repos/$repo/environments/$ENVNAME/deployment-branch-policies" -f name="deploy/$ENVNAME" -f type=branch >/dev/null
  fi
  # The role's ARN holds the account's id: it goes in on stdin, never on a command line or in a log.
  out DeployRoleArn | tr -d '\n' | gh secret set AWS_ROLE_ARN --env "$ENVNAME" --repo "$repo"
  policies=$(gh api "repos/$repo/environments/$ENVNAME/deployment-branch-policies" --jq '[.branch_policies[].name] | join(",")')
  expect "environment $ENVNAME admits branches" "deploy/$ENVNAME" "$policies"
  secrets=$(gh secret list --env "$ENVNAME" --repo "$repo" --json name --jq '[.[].name] | join(",")')
  # The role, and beside it WALKS_URL and DOCS_URL (the human sets them or not); no other name.
  problem=$(secrets_problem "$secrets")
  if [ -z "$problem" ]; then ok "environment $ENVNAME holds secrets: $secrets"; else red "environment $ENVNAME holds secrets '$secrets': $problem"; fi
fi

verdict
