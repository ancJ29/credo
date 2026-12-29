#!/usr/bin/env bash
# ops/origins.sh <env> [--add <address> | --remove <address>]
# Who may call <env>'s back end from a page of another address: the list the function reads, one exact https://
# address a line, beside the environment's own names, which need no line (bff/src/origins.ts). With no flag it
# shows the list. --add and --remove take one address, print the list before and after, and hold within a minute.
# The owner's alone: GitHub's deploy role has no right to the file.
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

usage() {
  echo "usage: ops/origins.sh <env> [--add <address> | --remove <address>]" >&2
  exit 2
}
case $# in
  1) ACT=show ADDRESS='' ;;
  3) ACT=$2 ADDRESS=$3 ;;
  *) usage ;;
esac
ENVNAME=$1
case "$ACT" in show | --add | --remove) ;; *) usage ;; esac
if [ "$ACT" != show ]; then
  # bff/src/origins.ts's form of an address, and no default port, which a browser never writes
  [[ "$ADDRESS" =~ ^https://[a-z0-9-]+(\.[a-z0-9-]+)*(:[0-9]{1,5})?$ && "$ADDRESS" != *:443 ]] ||
    die "'$ADDRESS' is not one exact https:// address (lower case; no path, no trailing slash, no *)"
fi

STEPS=2
log_start origins "$ENVNAME"
mkwork
real_ok "$ENVNAME" "it shows or writes one small file of addresses whose pages may call, and holds no company's data"
main_synced

step "the list $ENVNAME's stack holds"
stack_load "$ENVNAME"
[ -n "$STACK_JSON" ] || die "stack $ENVNAME does not exist"
bucket=$(out OriginsBucketName)
[ -n "$bucket" ] || die "$ENVNAME's stack holds no origins list yet: ops/stack.sh env $ENVNAME makes it"

# list_read <file>: the list's lines into <file>, empty where the bucket holds none yet. A listing or a read
# that fails ends the run: a list taken for empty would be written back over the real one.
list_read() {
  local keys
  keys=$(aws s3api list-objects-v2 --bucket "$bucket" --prefix "$ORIGINS_KEY" --query 'Contents[].Key' --output text) ||
    die "the list could not be looked for: nothing was changed"
  : >"$1"
  if tr '\t' '\n' <<<"$keys" | grep -qxF -- "$ORIGINS_KEY"; then
    aws s3 cp "s3://$bucket/$ORIGINS_KEY" "$1" --only-show-errors || die "the list could not be read: nothing was changed"
  fi
}
list_show() { # <heading> <file>
  echo "$1:"
  if grep -q . "$2"; then sed -n 's/^./  &/p' "$2"; else echo "  (no address: the environment's own names alone)"; fi
}

list_read "$WORK/before"
list_show "the list before" "$WORK/before"

if [ "$ACT" != show ]; then
  step "${ACT#--} $ADDRESS"
  # every line without its spaces and its carriage return, the blank ones dropped
  sed -e 's/[[:space:]]//g' -e '/^$/d' "$WORK/before" >"$WORK/lines"
  if [ "$ACT" = --add ]; then
    if grep -qxF -- "$ADDRESS" "$WORK/lines"; then
      ok "already in the list: nothing was written"
      verdict
      exit
    fi
    cp "$WORK/lines" "$WORK/after"
    printf '%s\n' "$ADDRESS" >>"$WORK/after"
  else
    grep -qxF -- "$ADDRESS" "$WORK/lines" || die "$ADDRESS is not in the list: nothing was written"
    grep -vxF -- "$ADDRESS" "$WORK/lines" >"$WORK/after" || true
  fi
  aws s3 cp "$WORK/after" "s3://$bucket/$ORIGINS_KEY" --content-type 'text/plain; charset=utf-8' --only-show-errors
  list_read "$WORK/read-back"
  list_show "the list after" "$WORK/read-back"
  expect "the list reads back as written" "$(cat "$WORK/after")" "$(cat "$WORK/read-back")"
  echo "the back end reads it again within a minute"
fi
verdict
