#!/usr/bin/env bash
# ops/check.sh <env> [--reads-only]
# Reads <env> from AWS and from the box, runs c-storage's Bruno collection through the tunnel and,
# once the stack holds layer four, reads the BFF's function and the UI's bucket and walks a fresh
# client through the app's address as a partner would (docs/plans/2026-10-28-ridge-app.md#layer-four).
# Green is every read below passing; the log ends on == green, or names each red.
# On an environment that may hold real data (not listed in lib.sh's INVENTED_ENVS), and on any with
# --reads-only, the check only reads: it copies no key off the box, writes no Bruno file, runs no
# collection (so needs no Bruno) and makes and sweeps no client; it keeps every AWS read, the box's
# facts, /health, the records' copy, layer four's reads and the six reads through the app's address that need no client.
# The copy: c-storage's /api/status, read on the box (its key never leaves it), against the newest object the
# bucket holds under the box's path (lib.sh's copy_problems names what is red).
# The activity log's copy (the home box alone: a box added runs a log nobody writes, and an idle file makes no copy): the
# newest entry's time, the first ten characters of the last row's id (a ULID's time part, minted at the insert; created_at is
# the caller's own time), read on the box from the live file, read-only (the log has no status route; a restart changes the file
# with no entry written, so the file's own change is no reading), against the newest object under the box's <box>/activity
# path in the bucket (lib.sh's audit_copy_problems names what is red; its limits are the records' own).
# The activity log (when released): its unit, listeners, key file and folder modes, /health and each program's memory, read on the
# box; and, with a client of the check's own, the customer its root adds, read back from the log on the box by its record.
# Runs after each release in the deploy job, and by hand.
# Needs services/c-storage/bruno/ (the collection), Bruno CLI 4.2.0 (`npm install -g --ignore-scripts @usebruno/cli@4.2.0`) and
# node, which reads its report, and /health's buildVersion (the plan's step 6). With layer four also
# pnpm install done, for the client it makes through the operator's own create function.
# Run from a worktree whose ops/ is origin/main's.
# Expected length: about 2 minutes.
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

usage() {
  echo "usage: ops/check.sh <env> [--reads-only] [--box <name>]" >&2
  exit 2
}
[ $# -ge 1 ] || usage
ENVNAME=$1
shift
READS_ONLY=0
BOX_WANTED=home
while [ $# -gt 0 ]; do
  case "$1" in
    --reads-only) READS_ONLY=1 ;;
    --box)
      [ $# -ge 2 ] || usage
      [ "$BOX_WANTED" = home ] || usage
      BOX_WANTED=$2
      shift
      ;;
    *) usage ;;
  esac
  shift
done
# --box <name> reads that box alone, as --reads-only reads: the box's own facts, /health, the copy and the log; with none, the
# home box is read whole and then each box added, each its own run and log.
if [ "$BOX_WANTED" != home ]; then READS_ONLY=1; fi
BOX_NAME=$BOX_WANTED
STEPS=9
# Never the local stack's port (3181): a c-storage on this machine must not answer for the box.
LOCAL_PORT=${CHECK_LOCAL_PORT:-3191}
BRUNO_DIR=$REPO_DIR/services/c-storage/bruno

log_start check "$ENVNAME$([ "$BOX_WANTED" = home ] || echo "-$BOX_WANTED")"
mkwork
real_ok "$ENVNAME" "it only reads there: no key off the box, no collection, no client made"
# The mode: a real environment is always read-only (real_ok set REAL); --reads-only gives the shared environment the same run.
if [ "${REAL:-0}" = 1 ]; then READS_ONLY=1; fi

# The client the check makes (set before it is made) is deleted here, which runs on every end of the
# run, green, red or died, while the tunnel is still open. A failed delete is reported and does not
# turn a green check red.
CHECK_TENANT=''
cleanup_extra() {
  if [ "$READS_ONLY" = 0 ]; then rm -f "$BRUNO_DIR/environments/$ENVNAME.yml"; fi
  if [ -n "$CHECK_TENANT" ]; then
    local gone
    if gone=$(INTERNAL_ACCESS_KEY=$INTERNAL_KEY SERVICE_CODE=$SERVICE_CODE SERVICE_ACCESS_KEY=$SERVICE_ACCESS_KEY C_STORAGE_URL=http://127.0.0.1:$LOCAL_PORT \
      ridge_cli untenant "$CHECK_TENANT" 2>&1); then
      echo "ok   $gone"
    else
      echo "WARN the check's client $CHECK_TENANT was not deleted (delete it in the console): $gone"
    fi
  fi
}

step "the tools and the collection"
main_synced
if [ "$READS_ONLY" = 1 ]; then
  echo "skipped: reads only, so no collection and no Bruno"
else
  command -v node >/dev/null || die "needs node on PATH, to read Bruno's report"
  [ -d "$BRUNO_DIR" ] || die "no services/c-storage/bruno: the collection arrives with main (the plan's step 5)"
  have=$(bru_clean --version 2>/dev/null) || have=none
  [ "$have" = "$WANT_BRUNO" ] || die "needs Bruno CLI $WANT_BRUNO, found $have: npm install -g --ignore-scripts @usebruno/cli@$WANT_BRUNO"
  # The keys go into this file, so git must ignore it.
  require_ignored "services/c-storage/bruno/environments/$ENVNAME.yml"
fi
refuse_taken_port "$LOCAL_PORT" "free it, or set CHECK_LOCAL_PORT"

step "the AWS reads"
stack_load "$ENVNAME"
[ -n "$STACK_JSON" ] || die "stack $ENVNAME does not exist"
if [ "$BOX_WANTED" != home ]; then require_box "$ENVNAME" "$BOX_WANTED"; fi
box_id=$(box_out BoxId)
group_id=$(out BoxGroupId)
vpc_id=$(out VpcId)
# Layer four's names, masked here before anything else can print them; empty before the stack holds it.
LAYER4=1
app_load || LAYER4=0
# A box added is read for the box alone: the function, the bucket and the app's address are the stack's, read in the home box's run.
if [ "$BOX_WANTED" != home ]; then LAYER4=0; fi
public=$(aws ec2 describe-instances --instance-ids "$box_id" --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)
expect "the box's public address" None "$public"
igw=$(aws ec2 describe-internet-gateways --filters "Name=attachment.vpc-id,Values=$vpc_id" --query 'length(InternetGateways)' --output text)
expect "internet gateways on the VPC" 0 "$igw"
endpoint_groups=$(aws ec2 describe-instance-connect-endpoints --filters "Name=vpc-id,Values=$vpc_id" \
  --query 'InstanceConnectEndpoints[].SecurityGroupIds[]' --output json)
rules=$(aws ec2 describe-security-groups --group-ids "$group_id" --query 'SecurityGroups[0].IpPermissions' --output json)
# Ssh from a group of the endpoint and, from layer four, c-storage's port from the BFF's group: those and nothing else.
expect "the box's group admits ssh from the endpoint's group, and c-storage's port and the log's port from the BFF's group, nothing else" yes \
  "$(box_rules_verdict "$rules" "$endpoint_groups" "$BFF_GROUP" "$BOX_PORT" "$AUDIT_PORT")"

step "the tunnel, and the box's reads"
box_open "$ENVNAME" "$LOCAL_PORT" "$BOX_WANTED" || die "the box does not answer through the endpoint, or 127.0.0.1:$LOCAL_PORT could not be bound (taken since it was checked)"
facts=$(box sudo bash -s -- "$BOX_PORT" <<'REMOTE'
port=$1
echo "unit=$(systemctl is-active c-storage 2>&1 || true)"
echo "listen=$(ss -Hltn sport = :"$port" | awk '{print $4}' | sort -u | tr '\n' ' ')"
echo "keys=$(stat -c '%a %U' /etc/c-storage/keys.env 2>&1 || true)"
echo "oom=$(journalctl -k -b --no-pager 2>/dev/null | grep -ciE 'out of memory|oom-kill' || true)"
echo "dbdir=$(stat -L -c '%a' /var/lib/c-storage 2>&1 || true)"
echo "dbfiles=$(stat -L -c '%a' /var/lib/c-storage/c-storage.db* 2>&1 | sort -u | tr '\n' ' ')"
echo "arch=$(uname -m)"
echo "memory=$(free -m | awk '/^Mem:/{print $7" MiB available of "$2" MiB"}')"
echo "swap=$(free -m | awk '/^Swap:/{print $3" of "$2" MiB used"}')"
echo "disk=$(df -Pm / | awk 'NR==2{print $4" MiB free of "$2" MiB"}')"
REMOTE
)
fact() { sed -n "s/^$1=//p" <<<"$facts"; }
expect "c-storage's unit" active "$(fact unit)"
# yes or no, so a red never prints the box's private address either way
expect "c-storage listens on the box's private address alone" yes "$([ "$(fact listen)" = "$BOX_LISTEN_ADDR:$BOX_PORT " ] && echo yes || echo no)"
expect "the keys file's mode and owner" "600 root" "$(fact keys)"
expect "the database directory's mode" 700 "$(fact dbdir)"
expect "the database files' mode (the db, its wal and shm)" "600 " "$(fact dbfiles)"
expect "OOM kills since boot" 0 "$(fact oom)"
echo "box: $(fact arch); memory $(fact memory); swap $(fact swap); disk $(fact disk)"
# The activity log's own reads, in a call of their own whose first word the stand-ins tell apart.
audit_facts=$(box sudo bash -s -- audit "$BOX_LISTEN_ADDR" "$AUDIT_PORT" "$AUDIT_OPEN_PORT" <<'REMOTE'
addr=$2
w=$3
r=$4
echo "unit=$(systemctl is-active audit-backbone 2>&1 || true)"
echo "listen_w=$(ss -Hltn sport = :"$w" | awk '{print $4}' | sort -u | tr '\n' ' ')"
echo "listen_r=$(ss -Hltn sport = :"$r" | awk '{print $4}' | sort -u | tr '\n' ' ')"
echo "keys=$(stat -c '%a %U' /etc/audit-backbone/keys.env 2>&1 || true)"
echo "dir=$(stat -L -c '%a' /var/lib/audit-backbone 2>&1 || true)"
echo "files=$(stat -L -c '%a' /var/lib/audit-backbone/audit-backbone.db* 2>&1 | sort -u | tr '\n' ' ')"
echo "health=$(curl -fsS -m 5 "http://$addr:$w/health" 2>&1 | tr -d '\n' || true)"
# The newest entry's time: the first ten characters of the last row's id (the primary key; a ULID's time part, minted at the
# insert, never the caller's created_at), read from the live file read-only: never opened immutable, which would skip the
# journal where the newest entries are. `none` where the table holds no row, empty where it could not be read. Nothing but
# those ten characters is printed, no content.
newest=''
if command -v python3 >/dev/null 2>&1; then
  newest=$(python3 -I -c '
import sqlite3, sys
c = sqlite3.connect("file:" + sys.argv[1] + "?mode=ro", uri=True, timeout=3)
r = c.execute("select substr(id, 1, 10) from activities order by id desc limit 1").fetchone()
print(r[0] if r else "none")
' /var/lib/audit-backbone/audit-backbone.db 2>/dev/null) || newest=''
elif command -v sqlite3 >/dev/null 2>&1; then
  newest=$(sqlite3 -readonly -cmd '.timeout 3000' /var/lib/audit-backbone/audit-backbone.db 'select coalesce((select substr(id, 1, 10) from activities order by id desc limit 1), "none")' 2>/dev/null) || newest=''
fi
echo "newest=$newest"
echo "mem_c-storage=$(systemctl show -p MemoryCurrent --value c-storage 2>&1 || true)"
echo "mem_audit-backbone=$(systemctl show -p MemoryCurrent --value audit-backbone 2>&1 || true)"
REMOTE
)
echo "programs: $(audit_memory_line "$audit_facts"); box free $(fact memory)"

step "/health names a commit of main"
health_main_read "$LOCAL_PORT"
if [ -n "$HEALTH_PROBLEM" ]; then
  red "$HEALTH_PROBLEM"
else
  ok "/health names $HEALTH_BUILD, a commit of main"
fi
# The activity log is read against the same commit: it is released with c-storage, from one sha
audit_found=$(audit_problems "$audit_facts" "$BOX_LISTEN_ADDR" "$AUDIT_PORT" "$AUDIT_OPEN_PORT" "$HEALTH_BUILD")
if [ -z "$audit_found" ]; then
  ok "the activity log is sound on the box: unit active, listeners where they belong, key file 600 root, data folder 700, /health naming $HEALTH_BUILD"
else
  while IFS= read -r fault; do red "$fault"; done <<<"$audit_found"
fi

step "the records' copy: the status on the box, and the bucket's newest copy"
copy_bucket=$(out CopyBucketName)
copy_red=0
if [ -z "$copy_bucket" ]; then
  echo "skipped: $ENVNAME's stack holds no copy bucket yet"
else
  copy_state=$(copy_status) || die "c-storage's /api/status did not answer on the box"
  copy_listing=$(aws s3api list-objects-v2 --bucket "$copy_bucket" --prefix "$COPY_PATH/" \
    --query 'Contents[].{Key: Key, LastModified: LastModified}' --output json)
  copy_faults=$(copy_problems "$copy_state" "$copy_listing" "$(date +%s)")
  if [ -z "$copy_faults" ] && [ "$(copy_lag_read "$copy_state")" = yes ]; then
    ok "the copy holds the last write within ${COPY_LAG_S}s, a full copy under six days old, and the records disk is above its floor: $(jq -c . <<<"$copy_state")"
  elif [ -z "$copy_faults" ]; then
    # c-storage keeps the time of its last write in memory, so right after a restart (every release is one) there
    # is none to compare with: the copy is not claimed current. The drill on the shared environment reads the copy for real.
    ok "a copy and a full copy under six days old exist and the records disk is above its floor, but the lag was NOT read: c-storage has seen no write since it started, so this does not say the copy holds the last write: $(jq -c . <<<"$copy_state")"
  else
    while IFS= read -r fault; do red "$fault"; done <<<"$copy_faults"
    copy_red=1
  fi
fi

step "the activity log's copy: its newest entry on the box, and the bucket's newest copy"
if [ "$BOX_WANTED" != home ]; then
  echo "skipped: $ENVNAME's box $BOX_WANTED runs a log nobody writes, and an idle file makes no copy: the home box's check reads the log's copy"
elif [ -z "$copy_bucket" ]; then
  echo "skipped: $ENVNAME's stack holds no copy bucket yet"
else
  log_listing=$(aws s3api list-objects-v2 --bucket "$copy_bucket" --prefix "$LOG_COPY_PATH/" \
    --query 'Contents[].{Key: Key, LastModified: LastModified}' --output json)
  log_newest=$(audit_fact "$audit_facts" newest)
  log_faults=$(audit_copy_problems "$log_newest" "$log_listing" "$(date +%s)")
  if [ -z "$log_faults" ] && [ "$log_newest" = none ]; then
    ok "the activity log's copy and a full copy under six days old exist, but the lag was NOT read: the log holds no entry yet, so there is nothing for the copy to be behind"
  elif [ -z "$log_faults" ]; then
    ok "the activity log's copy is there, within ${COPY_LAG_S}s of the log's newest entry, and its newest full copy is under six days old"
  else
    while IFS= read -r fault; do red "$fault"; done <<<"$log_faults"
  fi
fi

# The night stop (docs/plans/2026-11-18-ridge-night-stop.md): where the stack has it on, the box's last stop, kept on its system
# disk by ops/night-stop.sh (the journal of a stopped box may not survive a boot), is read. A refused one is red: the box stayed up
# that night and its copy was not proved current. It is red only when this run's own copy reading above is red too: the box stayed up,
# so Litestream kept copying, and a refused night with a copy now sound is one note (a last line that stays until the next stop would
# otherwise turn every check and deploy red for a day). No stop yet (the timer is switched on by a release after the stack run) is said.
night_line=''
if [ "$(out NightStop)" = on ]; then
  night_line=$(box 'sudo tail -n 1 /var/log/night-stop.last 2>/dev/null || true')
  case $night_line in
    *" night-stop: refused: "*)
      if [ "$copy_red" = 1 ]; then
        red "the last night stop was refused and the box stayed up (${night_line%% *}): ${night_line#* night-stop: refused: }"
      else
        echo "note: the last night stop was refused and the box stayed up (${night_line%% *}): ${night_line#* night-stop: refused: }; this run's copy reading is sound, so it is not red"
      fi
      ;;
    *" night-stop: proved: "*) ok "the last night stop (${night_line%% *}): ${night_line#* night-stop: }" ;;
    *) echo "no night stop has run on this box yet" ;;
  esac
fi

step "Bruno's collection, through the tunnel"
if [ "$READS_ONLY" = 1 ]; then
  echo "skipped: reads only, so no key is read off the box and no collection runs"
else
  read_keys
  service_code="check-$(date -u +%Y%m%dT%H%M%SZ)"
  access_key=$(random_hex)
  mask "$access_key"
  # A fresh code and access key each run: the collection registers a service, and a second run under
  # the same code would answer 409. The file is 0600, git-ignored, and deleted at the end.
  bruno_env_write "$BRUNO_DIR/environments/$ENVNAME.yml" "$LOCAL_PORT" "$service_code" "$access_key"
  ran=0
  (cd "$BRUNO_DIR" && bru_clean run --env "$ENVNAME" --reporter-json "$WORK/report.json") || ran=$?
  expect "bru run exits" 0 "$ran"
  # bru exits 0 for a file it cannot parse and for a run that reaches no request: the shared proof
  # (the same e2e.sh asks) wants every request file passed, with a test, and none skipped.
  proof=0
  requests=$(node "$REPO_DIR/services/c-storage/scripts/bruno-proof.cjs" "$WORK/report.json" "$BRUNO_DIR" check) || proof=$?
  expect "every request ran, passed and asserted ($requests)" 0 "$proof"
  rm -f "$BRUNO_DIR/environments/$ENVNAME.yml"
fi

step "layer four's AWS reads: the BFF's group, its function, the UI's bucket"
if [ "$LAYER4" = 0 ]; then
  echo "skipped: $ENVNAME's stack holds no layer four yet"
else
  if [ "$READS_ONLY" = 0 ]; then
    [ -d "$REPO_DIR/scripts/node_modules" ] || [ -n "${RIDGE_SCRIPTS_DIR:-}" ] || die "needs pnpm install done, for the client the check makes"
  fi
  bff_sg=$(aws ec2 describe-security-groups --group-ids "$BFF_GROUP" --output json)
  expect "the BFF's group sends to c-storage's port and the log's port on the box's group${ORIGINS_BUCKET:+, https out for the origins list}, and admits nothing" yes \
    "$(bff_rules_verdict "$(jq -c '.SecurityGroups[0].IpPermissionsEgress' <<<"$bff_sg")" "$(jq -c '.SecurityGroups[0].IpPermissions' <<<"$bff_sg")" "$group_id" "$BOX_PORT" "$AUDIT_PORT" "$ORIGINS_BUCKET")"
  # The function's configuration holds its two access keys, so only the fields BFF_FN_QUERY names are
  # read: no key value reaches this shell, on any environment (open item 50).
  fn=$(aws lambda get-function-configuration --function-name "$BFF_NAME" --query "$BFF_FN_QUERY" --output json)
  expect "the function sits in $ENVNAME's subnet, under the BFF's group alone" yes "$(function_network_verdict "$fn" "$SUBNET_ID" "$BFF_GROUP")"
  # The photo is mandatory: with no photo store the ask for an address is a 503 and no driver can deliver, so a function
  # without the photo store's three settings is red, naming the file that holds them.
  got_names=$(function_env_names "$fn")
  expect "the function holds the photo store's three settings (without them no driver can deliver: the box's /etc/c-storage/photo-store.env is missing, so write it with ops/photo-store.sh $ENVNAME, then deploy; where a remake stopped here, deploy.yml is still off: run ops/remake.sh $ENVNAME again instead)" yes \
    "$(printf '%s' ",$got_names," | grep -qF ',PHOTO_STORE_URL,' && printf '%s' ",$got_names," | grep -qF ',PHOTO_STORE_KEY_ID,' && printf '%s' ",$got_names," | grep -qF ',PHOTO_STORE_KEY_SECRET,' && echo yes || echo no)"
  # STORAGE_BOXES is among them exactly when the stack holds a box beyond the home one (app.sh writes it then and only then)
  expect "the function's variables (names only; never the super-admin key)" "$(function_env_wanted "$(stack_boxes)" "$ORIGINS_BUCKET")" "$got_names"
  # Every deployed environment is on (lib.sh's body_encoding_of); a deploy that named BODY_ENCODING for itself is read
  # here under the same name, so a one-off run in the other mode is red until it is put back. The reads below are made
  # in the mode the function holds, as a page would: sealed when it is on.
  want_encoding=$(body_encoding_of "$ENVNAME") || exit 1
  held_encoding=$(function_body_encoding "$fn")
  expect "the function's BODY_ENCODING is $want_encoding, as the deploy writes it (on unless a deploy named BODY_ENCODING=off)" "$want_encoding" "$held_encoding"
  if [ "$held_encoding" = on ]; then EDGE_SEALED=1; else EDGE_SEALED=0; fi
  expect "the function's APP_ORIGIN is the app's address, which its passkeys are bound to" yes "$(function_origin_verdict "$fn" "$APP_ADDRESS")"
  expect "the function reaches c-storage at the box's private address" yes \
    "$([ "$(function_url "$fn")" = "http://$BOX_LISTEN_ADDR:$BOX_PORT" ] && echo yes || echo no)"
  fn_commit=$(jq -r '.Description // empty' <<<"$fn")
  pab=$(aws s3api get-public-access-block --bucket "$UI_BUCKET" --output json)
  policy=$(aws s3api get-bucket-policy --bucket "$UI_BUCKET" --output json)
  expect "the UI's bucket blocks all public access, and its policy admits the distribution alone" yes "$(bucket_verdict "$pab" "$policy")"
  EDGE_BASE=$APP_ADDRESS
  edge GET /index.html
  index_commit=$(meta_commit "$EDGE_HEADERS")
  expect "/health, the function's description and index.html's metadata name one commit" yes "$(commits_agree "$HEALTH_BUILD" "$fn_commit" "$index_commit")"
  # The deploy's two halves, read back: the served page carries the body-encoding meta exactly when the function holds on,
  # so a page that sends plain never meets a function that refuses it, nor a sealing page one that cannot open it.
  expect "index.html carries the body-encoding meta exactly when the function holds on (the function holds ${held_encoding:-none})" "$([ "$held_encoding" = on ] && echo yes || echo no)" \
    "$(grep -qE '<meta name="credo-body-encoding" content="on"' <<<"$EDGE_BODY" && echo yes || echo no)"
  door_reads "$APP_ADDRESS" "$API_ADDRESS"
fi

step "through the app's address, as a partner reaches it"
if [ "$LAYER4" = 0 ]; then
  echo "skipped: $ENVNAME's stack holds no layer four yet"
elif [ "$READS_ONLY" = 1 ]; then
  echo "skipped: reads only, so no client of the check's own is made or swept, and the reads that need one wait"
  edge_reads_open "$APP_ADDRESS"
else
  bff_env_read
  # First the stranded ones: every check client older than two hours (an earlier run's delete failed or
  # the run died) goes, inside this tunnel with the same keys. A failed sweep is a WARN and never turns
  # a green check red, as cleanup_extra's delete does.
  if swept=$(INTERNAL_ACCESS_KEY=$INTERNAL_KEY SERVICE_CODE=$SERVICE_CODE SERVICE_ACCESS_KEY=$SERVICE_ACCESS_KEY C_STORAGE_URL=http://127.0.0.1:$LOCAL_PORT \
    ridge_cli clear-checks 2>&1); then
    echo "ok   $swept"
  else
    echo "WARN the sweep of stranded check clients did not finish (delete them in the console): $swept"
  fi
  # A fresh client each run, made by the operator's own create function through the tunnel (the BFF's
  # own service and keys); cleanup_extra deletes it at the run's end, by the same function and keys.
  # (Each Bruno run still leaves a service row.)
  tenant=check-$(date -u +%Y%m%dt%H%M%Sz)
  CHECK_TENANT=$tenant
  tenant_name="Check $tenant"
  tenant_pass=$(INTERNAL_ACCESS_KEY=$INTERNAL_KEY SERVICE_CODE=$SERVICE_CODE SERVICE_ACCESS_KEY=$SERVICE_ACCESS_KEY C_STORAGE_URL=http://127.0.0.1:$LOCAL_PORT \
    ridge_cli tenant "$tenant" "$tenant_name") || die "the check's client could not be made"
  mask "$tenant_pass"
  # The same company through its own address (docs/plans/2026-11-12-company-address.md, case 13): where the stack
  # names a domain, its page, its settings and its root's sign-in are read at https://<code>.<domain>, with no
  # customer added (the one add below is the log's one entry) and none of the six open reads, whose relying-party
  # read names the operator's host. CHECK_OWN_BASE stands in for that address in the stand-in cases, whose edge has no name.
  own_domain=$(out Domain)
  if [ -n "$own_domain" ]; then
    echo "the check's company, through its own address:"
    EDGE_ADD_CUSTOMER='' edge_reads_client "${CHECK_OWN_BASE:-https://$tenant.$own_domain}" "$tenant" "$tenant_pass" "$tenant_name"
  else
    echo "skipped: $ENVNAME's stack names no domain, so no company's own address is read"
  fi
  echo "the check's company, through the app's address:"
  EDGE_ADD_CUSTOMER=1
  edge_reads "$APP_ADDRESS" "$tenant" "$tenant_pass" "$tenant_name"
  # The customer the root added is read back from the activity log on the box itself: the box mints a read token
  # for the client from the write key it holds, reads the record's entries on its loopback, and prints counts alone.
  tenant_id=$(INTERNAL_ACCESS_KEY=$INTERNAL_KEY SERVICE_CODE=$SERVICE_CODE SERVICE_ACCESS_KEY=$SERVICE_ACCESS_KEY C_STORAGE_URL=http://127.0.0.1:$LOCAL_PORT \
    ridge_cli tenant-id "$tenant") || die "the check's client has no id in c-storage"
  if [ -z "$EDGE_RECORD" ]; then
    # ssh joins its arguments into one string, so an empty record would vanish there and end the box's read unbound
    red "the customer the root added has no record id, so its entry cannot be read from the activity log on the box"
  else
    entry_facts=$(box sudo bash -s -- entry "$BOX_LISTEN_ADDR" "$AUDIT_PORT" "$AUDIT_OPEN_PORT" "$tenant_id" "$EDGE_RECORD" <<'REMOTE'
set -u
addr=$2
w=$3
r=$4
client=$5
record=$6
key=$(sed -n 's/^ACTIVITY_WRITE_KEY=//p' /etc/audit-backbone/keys.env)
# the key and the token go to curl on its standard input as a config, never on a command line
minted=$(printf 'header = "x-internal-access-key: %s"\n' "$key" |
  curl -sS -m 5 -K - -H 'content-type: application/json' -d "{\"clientId\":\"$client\"}" "http://$addr:$w/api/read-tokens" 2>/dev/null |
  sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
if [ -z "$minted" ]; then
  echo "minted=no"
else
  echo "minted=yes"
  body=$(printf 'header = "authorization: Bearer %s"\n' "$minted" |
    curl -sS -m 5 -K - "http://127.0.0.1:$r/api/activities/by-target/$record" 2>/dev/null)
  echo "created=$(printf '%s' "$body" | grep -o '"action":"customer.create"' | wc -l | tr -d ' ')"
  echo "leak=$(printf '%s' "$body" | grep -cFf <(printf '%s\n' "$key") || true)"
fi
REMOTE
)
    entry_found=$(audit_entry_problems "$entry_facts")
    if [ -z "$entry_found" ]; then
      ok "the customer the root added is in the activity log on the box, read by its record, with no key in it"
    else
      while IFS= read -r fault; do red "$fault"; done <<<"$entry_found"
    fi
  fi
fi

# The boxes added, each its own run, in its own log, reading alone; a red one is this run's red.
if [ "$BOX_WANTED" = home ]; then
  while IFS= read -r other; do
    [ -n "$other" ] || continue
    echo "the box $other: its own run and log"
    if ! CHECK_LOCAL_PORT=$((LOCAL_PORT + 5)) bash "$0" "$ENVNAME" --box "$other" >&3 2>&3; then red "the check of box $other is red: its own log says what"; fi
  done <<<"$(stack_boxes)"
fi

verdict
