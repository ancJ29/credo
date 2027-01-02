#!/usr/bin/env bash
# ops/photo-store.sh <env>
# Puts the delivery photos' bucket and its key on <env>'s box, in /etc/c-storage/photo-store.env (root's, mode 600), then
# asks the bucket whether it takes that key and whether it lets a company's page send a photo. You type four values, none
# shown: the bucket service's S3 address (https://, ending at the host), the bucket's name, the key's ID and the key's
# secret. They reach the box on a pipe from the shell's own printf and curl on its standard input: never in an argument,
# the environment, a here-document, a here-string, a log or a file on this machine. It changes one file on the box (one
# already there is replaced, by a rename) and nothing in AWS; the function takes the three settings at its next deploy
# (ops/app.sh). Run it again to replace the key.
# Run by the human, from a worktree at main, in a terminal holding an AWS session. Expected length: under a minute.
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

[ $# -eq 1 ] || {
  echo "usage: ops/photo-store.sh <env>" >&2
  exit 2
}
ENVNAME=$1
STEPS=5
FILE=/etc/c-storage/photo-store.env

log_start photo-store "$ENVNAME"
mkwork
real_ok "$ENVNAME" "it writes one file on that box, the delivery photos' bucket and its key, and changes nothing else"

step "a person's terminal, and main's code"
# OPS_TEST_NO_TTY is ops/test.sh's alone (real_ok refuses it on an environment that may hold real data).
[ -t 0 ] || [ "${OPS_TEST_NO_TTY:-}" = 1 ] || die "no terminal on the input: the four values are typed, never piped in"
env_region_of "$ENVNAME" >/dev/null || die "$ENVNAME is not an environment listed in ops/lib.sh's ENV_REGIONS"
for tool in aws ssh jq curl; do
  command -v "$tool" >/dev/null 2>&1 || die "$tool is not installed"
done
main_synced

# A name the shell already exported would carry what is typed into every child's environment.
unset TYPED_ADDRESS TYPED_BUCKET TYPED_ID TYPED_SECRET PHOTO_STORE_URL PHOTO_STORE_KEY_ID PHOTO_STORE_KEY_SECRET

# ask <variable> <what>: one value, read without echo
ask() {
  local v=''
  printf '   %s: ' "$2" >&3
  IFS= read -rs v || true
  printf '\n' >&3
  printf -v "$1" '%s' "$v"
}

step "the four values (nothing you type is shown)"
ask TYPED_ADDRESS "the S3 address (starts with https://)"
mask "$TYPED_ADDRESS" "the bucket service's address"
ask TYPED_BUCKET "the bucket's name"
ask TYPED_ID "the key's ID"
mask "$TYPED_ID"
ask TYPED_SECRET "the key's secret"
mask "$TYPED_SECRET"
for v in "$TYPED_ADDRESS" "$TYPED_BUCKET" "$TYPED_ID" "$TYPED_SECRET"; do
  [ -n "$v" ] || die "a value is empty: nothing was changed"
  case $v in
    *[[:space:]]*) die "a value has a space in it: nothing was changed" ;;
    *[\"\\]*) die "a value has a quote or a backslash in it: nothing was changed" ;;
  esac
done
[[ $TYPED_ADDRESS =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?/?$ ]] ||
  die "the address must start with https:// and end at the host, without the bucket's name: nothing was changed"
[[ $TYPED_BUCKET =~ ^[a-z0-9][a-z0-9.-]*[a-z0-9]$ ]] ||
  die "that is no bucket name (small letters, digits, dots and hyphens): nothing was changed"
case $TYPED_ID in *:*) die "a key's ID holds no colon: nothing was changed" ;; esac
URL=${TYPED_ADDRESS%/}/$TYPED_BUCKET
mask "$URL" "the bucket's address"

step "the box"
box_open "$ENVNAME" || die "the box does not answer through the endpoint: nothing was written"
# the release made keys.env: an environment that has been released takes the new file at its next deploy
RELEASED=0
if box sudo test -e /etc/c-storage/keys.env; then RELEASED=1; fi
# Before the first release the folder is not there (ops/release.sh makes it, the same way).
box 'sudo test -d /etc/c-storage || sudo install -d -m 0755 /etc/c-storage' ||
  die "the folder /etc/c-storage could not be made: nothing was written"

step "the file, written and read back by the deploy's own reader"
printf 'PHOTO_STORE_URL=%s\nPHOTO_STORE_KEY_ID=%s\nPHOTO_STORE_KEY_SECRET=%s\n' "$URL" "$TYPED_ID" "$TYPED_SECRET" |
  box_secret_write "$FILE" || die "the file could not be written"
mode=$(box "sudo stat -c '%a %U' $FILE") || mode=''
[ "$mode" = "600 root" ] || die "the file's mode and owner read back as '$mode', not '600 root'"
echo "photo-store.env: written, mode 600"
photo_store_read
[ "$PHOTO_STORE_URL|$PHOTO_STORE_KEY_ID|$PHOTO_STORE_KEY_SECRET" = "$URL|$TYPED_ID|$TYPED_SECRET" ] ||
  die "the box's file does not read back as typed"
ok "the box's file reads back as typed"

step "two questions to the bucket"
# a key that is not there: a key the bucket takes is told so (404), one it refuses is told nothing else (403)
OBJECT=$URL/probe/absent-$(date +%Y%m%d-%H%M%S).jpg
# curl reads the address and the key from its standard input, and its own words are dropped: they would name the address
status=$(printf 'url = "%s"\nuser = "%s:%s"\n' "$OBJECT" "$TYPED_ID" "$TYPED_SECRET" |
  curl -q -sS -m 30 -K - --aws-sigv4 aws:amz:auto:s3 -H 'x-amz-content-sha256: UNSIGNED-PAYLOAD' \
    -o "$WORK/read.body" -w '%{http_code}' 2>/dev/null) || true
code=''
[ ! -f "$WORK/read.body" ] || code=$(sed -n 's/.*<Code>\([A-Za-z]*\)<\/Code>.*/\1/p' "$WORK/read.body" | head -n 1)
case "${status:-000}:$code" in
  404:NoSuchBucket) red "there is no bucket of that name at that address: run this again with the bucket's own name" ;;
  404:*) ok "the bucket takes the key" ;;
  401:* | 403:*) red "the bucket refuses the key (HTTP $status ${code:-no code}): make a new key for this bucket, Object Read & Write, and run this again" ;;
  *) red "the bucket did not answer a signed read as expected (HTTP ${status:-000} ${code:-no code}): check the address and run this again" ;;
esac

# header_of <name>: the preflight's answer header of that name, in small letters; empty when absent
header_of() { tr -d '\r' <"$WORK/preflight.headers" | tr '[:upper:]' '[:lower:]' | sed -n "s/^$1: *//p" | head -n 1; }
# lists <comma-separated list> <item>: the list names the item, or everything
lists() {
  case ",$(printf '%s' "$1" | tr -d ' ')," in
    *",$2,"* | *",*,"*) return 0 ;;
  esac
  return 1
}

DOMAIN=$(out Domain)
if [ -z "$DOMAIN" ]; then
  echo "skipped: $ENVNAME's stack names no domain, so no company has an address of its own and the bucket's rule was not asked"
else
  ORIGIN=https://probe.$DOMAIN
  : >"$WORK/preflight.headers"
  status=$(printf 'url = "%s"\n' "$OBJECT" |
    curl -q -sS -m 30 -K - -X OPTIONS -H "Origin: $ORIGIN" -H 'Access-Control-Request-Method: PUT' \
      -H 'Access-Control-Request-Headers: content-type' -D "$WORK/preflight.headers" -o /dev/null -w '%{http_code}' 2>/dev/null) || true
  allow=$(header_of access-control-allow-origin)
  if { [ "$status" = 200 ] || [ "$status" = 204 ]; } &&
    { [ "$allow" = '*' ] || [ "$allow" = "$(printf '%s' "$ORIGIN" | tr '[:upper:]' '[:lower:]')" ]; } &&
    lists "$(header_of access-control-allow-methods)" put &&
    lists "$(header_of access-control-allow-headers)" content-type; then
    ok "the bucket lets a company's page send a photo"
  else
    red "the bucket's rule does not let a company's page send a photo (HTTP ${status:-000}): its CORS rule allows the origin https://*.<your domain>, PUT and GET, and the header content-type"
  fi
fi

if ! verdict; then
  echo "The box holds what you typed: run this again until it is green, before the next deploy."
  exit 1
fi
if [ "$RELEASED" = 1 ]; then
  case " $DEPLOY_ENVS " in
    *" $ENVNAME "*) echo "$ENVNAME already runs: it takes these at its next deploy: gh workflow run deploy.yml --ref deploy/$ENVNAME (where a remake stopped at its check, deploy.yml is still off: bash ops/remake.sh $ENVNAME instead)" ;;
    *) echo "$ENVNAME already runs: it takes these at its next release of the app: bash ops/app.sh $ENVNAME" ;;
  esac
fi
