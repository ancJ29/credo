#!/usr/bin/env bash
# ops/screens-asked-test.sh: ops/screens-asked.sh run whole on a stand-in curl, its waits set to nothing. ops/test.sh runs it
# as one section; it also runs alone. Nothing reaches Netlify or a server. Expected length: a few seconds.
set -uo pipefail
OPS_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
fail=0
check() { # name wanted got
  if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1: wanted '$2', got '$3'"; fail=1; fi
}
T=$(mktemp -d "${TMPDIR:-/tmp}/credo-screens-asked-test.XXXXXX")
# TESTS_ENDED is set just before the verdict: a 0 without it is a file cut short, read as 1.
TESTS_ENDED=0
tests_exit() {
  local rc=$?
  trap - EXIT INT TERM HUP
  rm -rf "$T"
  if [ "$rc" = 0 ] && [ "$TESTS_ENDED" != 1 ]; then
    echo "ops/screens-asked-test.sh: the file stopped before its end" >&2
    rc=1
  fi
  exit "$rc"
}
trap tests_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

mkdir -p "$T/bin"
# The stand-in answers from $FAKE: the page (page.<n> for the nth read, else page; a missing file is no answer), and the
# question's status (code) and allowed address (allow); no file code is no answer. Each call is kept in calls. Every run of the
# script has it first on PATH, so a broken copy reaches no network.
cat >"$T/bin/curl" <<'STANDIN'
#!/bin/bash
echo "curl $*" >>"$FAKE/calls"
out='' head='' url=''
while [ $# -gt 0 ]; do
  case $1 in
    -o) out=$2; shift ;;
    -D) head=$2; shift ;;
    -m | -w | -X | -H) shift ;;
    -*) ;;
    *) url=$1 ;;
  esac
  shift
done
case $url in
  "$FAKE_PAGE")
    n=$(($(cat "$FAKE/n" 2>/dev/null || echo 0) + 1))
    echo "$n" >"$FAKE/n"
    cat "$FAKE/page.$n" >"$out" 2>/dev/null || cat "$FAKE/page" >"$out" 2>/dev/null || exit 7
    ;;
  "$FAKE_SERVER/api/request")
    [ -f "$FAKE/code" ] || { printf 000; exit 28; }
    printf 'HTTP/2 %s\r\n' "$(cat "$FAKE/code")" >"$head"
    [ ! -f "$FAKE/allow" ] || printf 'Access-Control-Allow-Origin: %s\r\n' "$(cat "$FAKE/allow")" >>"$head"
    cat "$FAKE/code"
    ;;
  *) echo "stand-in curl: unknown: $url" >&2; exit 6 ;;
esac
STANDIN
chmod +x "$T/bin/curl"

ADDRESS=https://review--shop-site.netlify.app
SERVER=https://operator.example.test
SCRIPT=/assets/index-Ab_1-2.js
NEW="<script type=\"module\" src=\"$SCRIPT\"></script>"
OLD='<script type="module" src="/assets/index-old.js"></script>'
# fresh: the page is this build and the server allows it
fresh() {
  rm -rf "$T/fake"
  mkdir -p "$T/fake"
  echo "$NEW" >"$T/fake/page"
  echo 204 >"$T/fake/code"
  echo "$ADDRESS" >"$T/fake/allow"
}
# ran <name> <exit> <the last line> [VAR=value…]
ran() {
  local name=$1 want=$2 line=$3 rc=0 out
  shift 3
  rm -f "$T/fake/n" "$T/fake/calls"
  out=$(env PATH="$T/bin:$PATH" FAKE="$T/fake" FAKE_PAGE="$ADDRESS/" FAKE_SERVER="$SERVER" ASKED_TICK_S=0 "$@" \
    bash "$OPS_DIR/screens-asked.sh" review shop-site "$SERVER" shop "$SCRIPT" 2>/dev/null) || rc=$?
  check "$name" "$want $line" "$rc $(tail -n 1 <<<"$out")"
}
YES='asked: the page is this build, and shop allows it'
NO="refused: shop does not allow $ADDRESS: ops/origins.sh shop --add $ADDRESS"
STALE='refused: the address shows another page than this build'
UNREAD='refused: the address could not be read, so which build it shows is not known'
UNKNOWN='so whether it allows the page is not known'

echo "== the two questions after a publish"
fresh
ran "a page of this build that the server allows is green" 0 "$YES"
check "  asked as the browser asks, with the page's address" 1 "$(grep -c -- "-X OPTIONS -H Origin: $ADDRESS -H Access-Control-Request-Method: POST" "$T/fake/calls")"
echo 403 >"$T/fake/code"
rm "$T/fake/allow"
ran "a 403 is refused" 1 "$NO"
fresh
echo https://other.netlify.app >"$T/fake/allow"
ran "another address allowed is refused" 1 "$NO"
rm "$T/fake/allow"
ran "  and none allowed" 1 "$NO"
fresh
echo 503 >"$T/fake/code"
ran "a 503 is said and is not a red" 0 "asked: the page is this build; shop did not answer (503), $UNKNOWN"
rm "$T/fake/code"
ran "no answer is said and is not a red" 0 "asked: the page is this build; shop did not answer (no answer), $UNKNOWN"
fresh
echo "$OLD" >"$T/fake/page.1"
ran "an old page that turns new is waited for" 0 "$YES"
check "  read twice" 2 "$(cat "$T/fake/n")"
fresh
echo "$OLD" >"$T/fake/page"
ran "an old page that stays is refused" 1 "$STALE" ASKED_WAIT_S=0
check "  and the server is not asked" 0 "$(grep -c OPTIONS "$T/fake/calls")"
rm "$T/fake/page"
ran "a page that never answers is said to be unread, not another build's" 1 "$UNREAD" ASKED_WAIT_S=0
fresh
echo "$OLD" >"$T/fake/page.1"
rm "$T/fake/page"
ran "  and one read once, then silent, shows another page" 1 "$STALE" ASKED_WAIT_S=1

echo "== a call of another shape"
for args in "review shop-site $SERVER shop" "review shop-site $SERVER shop ''"; do
  rc=0
  eval "env PATH=\"\$T/bin:\$PATH\" FAKE=\"\$T/fake\" ASKED_WAIT_S=0 bash \"\$OPS_DIR/screens-asked.sh\" $args" >/dev/null 2>&1 || rc=$?
  check "refused with the usage: $args" 2 "$rc"
done

TESTS_ENDED=1
[ "$fail" = 0 ] || { echo "ops/screens-asked-test.sh: a check failed"; exit 1; }
echo "ops/screens-asked-test.sh: all checks passed"
