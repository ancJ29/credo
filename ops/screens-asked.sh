#!/usr/bin/env bash
# ops/screens-asked.sh <channel> <site> <server> <env, may be empty> <the page's script>: the two questions after a publish
# (.github/workflows/screens.yml, the job `asked`), with no token. The published page is read until it names this build's
# script, at most 60 seconds; then the server is asked what a browser asks before its first call from that page
# (OPTIONS /api/request with its address, as ops/origins.sh asks). Allowed: green. No answer or a 5xx: said, green. A
# page of another build, a page never read, or any other answer: `refused:`, exit 1. Expected length: seconds, at most about 100.
# For the tests only: ASKED_WAIT_S (60) and ASKED_TICK_S (5).
set -euo pipefail

if [ "$#" -ne 5 ] || [ -z "$1" ] || [ -z "$2" ] || [ -z "$3" ] || [ -z "$5" ]; then
  echo "usage: ops/screens-asked.sh <channel> <site> <server> <env> <the page's script>" >&2
  exit 2
fi
server=$3
env=${4:-the server}
script=$5
address="https://$1--$2.netlify.app"
wait_s=${ASKED_WAIT_S:-60}
tick_s=${ASKED_TICK_S:-5}
work=$(mktemp -d "${TMPDIR:-/tmp}/credo-screens-asked.XXXXXX")
trap 'rm -rf "$work"' EXIT

echo "reading $address/ until it names $script: at most $wait_s seconds"
until_s=$((SECONDS + wait_s))
# whether any try read a page: a page that was never read is not said to be another's
read_one=
while :; do
  rc=0
  curl -sS -m 10 -o "$work/page" "$address/" || rc=$?
  if [ "$rc" = 0 ]; then
    read_one=1
    if grep -qF -- "$script" "$work/page"; then break; fi
  fi
  if [ "$SECONDS" -ge "$until_s" ]; then
    if [ -n "$read_one" ]; then
      echo "refused: the address shows another page than this build"
    else
      echo "refused: the address could not be read, so which build it shows is not known"
    fi
    exit 1
  fi
  sleep "$tick_s"
done

: >"$work/answer"
rc=0
code=$(curl -sS -m 30 -o /dev/null -D "$work/answer" -w '%{http_code}' -X OPTIONS -H "Origin: $address" \
  -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: content-type' \
  "$server/api/request") || rc=$?
[ "$rc" = 0 ] || code='no answer'
allowed=$(tr -d '\r' <"$work/answer" | tr '[:upper:]' '[:lower:]' | sed -n 's/^access-control-allow-origin: *//p' | tail -n 1)
case $code in
  'no answer' | 5??)
    echo "asked: the page is this build; $env did not answer ($code), so whether it allows the page is not known"
    ;;
  2??)
    if [ "$allowed" != "$address" ]; then
      echo "refused: $env does not allow $address: ops/origins.sh $env --add $address"
      exit 1
    fi
    echo "asked: the page is this build, and $env allows it"
    ;;
  *)
    echo "refused: $env does not allow $address: ops/origins.sh $env --add $address"
    exit 1
    ;;
esac
