#!/usr/bin/env bash
# ops/watch-log.sh <log> [--silence <seconds>]
# Reads a log that ops/logged.sh (or any lib.sh script) is writing, and prints only the lines that change the
# next action: the start line and the "== expect" line, every RED line, every FAIL step line, "== quiet", "== past"
# and "== exit". The session arms it as its Monitor's command. It writes nothing and signals nothing.
# It waits for the log to exist. When the log grows by no line for <seconds> (default 90, three beats), it prints
# "== watcher: no line for <n>s, the runner may be dead"; seen dead twice with no line between, it exits 3. It exits 0
# after the runner's "== exit <n> after <time>" line (a gate's own "== exit <n>" line in the output does not end it). Exit 2: a bad call.
# Hidden, for the tests: WATCH_POLL (seconds between reads, default 1).
set -euo pipefail

refuse() {
  echo "== refused: $*" >&2
  echo "usage: ops/watch-log.sh <log> [--silence <seconds>]" >&2
  exit 2
}

LOGFILE='' SILENCE=90
while [ $# -gt 0 ]; do
  case $1 in
    --silence) [ $# -ge 2 ] || refuse "--silence needs a value"; SILENCE=$2; shift 2 ;;
    -*) refuse "unknown parameter: $1" ;;
    *) [ -z "$LOGFILE" ] || refuse "one log only"; LOGFILE=$1; shift ;;
  esac
done
[ -n "$LOGFILE" ] || refuse "the log's path is required"
case $SILENCE in '' | *[!0-9]*) refuse "--silence takes whole seconds" ;; esac
[ "$SILENCE" -gt 0 ] || refuse "--silence takes whole seconds above 0"

POLL=${WATCH_POLL:-1}
seen=0 dead=0 idle=0 first=1
line='' new='' total=0
say() { printf '%s\n' "$*"; }

while :; do
  total=0
  [ ! -f "$LOGFILE" ] || total=$(wc -l <"$LOGFILE" | tr -d ' ')
  if [ "$total" -gt "$seen" ]; then
    idle=0 dead=0
    new=$(sed -n "$((seen + 1)),${total}p" "$LOGFILE")
    while IFS= read -r line; do
      if [ "$first" = 1 ]; then say "$line"; first=0
      else
        case $line in
          '== exit '*' after '*) say "$line"; exit 0 ;;
          '== expect'* | RED* | '== quiet'* | '== past'*) say "$line" ;;
          *) if [[ $line =~ ^[[:space:]]*FAIL[[:space:]] ]]; then say "$line"; fi ;;
        esac
      fi
    done <<<"$new"
    seen=$total
  else
    idle=$((idle + POLL))
    if [ "$idle" -ge "$SILENCE" ]; then
      say "== watcher: no line for ${SILENCE}s, the runner may be dead"
      dead=$((dead + 1))
      idle=0
      [ "$dead" -lt 2 ] || exit 3
    fi
  fi
  sleep "$POLL"
done
