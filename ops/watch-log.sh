#!/usr/bin/env bash
# ops/watch-log.sh (<log> | --name <stem> [--dir <logs folder>]) [--silence <seconds>]
# Reads a log that ops/logged.sh (or any lib.sh script) is writing, and prints only the lines that change the
# next action: the start line and the "== expect" line, every RED line, every FAIL step line, "== quiet", "== past"
# and "== exit". The session arms it as its Monitor's command. It writes nothing and signals nothing.
# It waits for the log to exist. With --name <stem> instead of a path it may be armed before the run: it waits for
# the first log of that name that was not there when it started (logs/<stamp>-<stem>-logged.log in the credo root's
# logs folder, or --dir), takes it, and counts no silence until it comes. When the log grows by no line for <seconds> (default 90, three beats), it prints
# "== watcher: no line for <n>s, the runner may be dead"; seen dead twice with no line between, it exits 3. It exits 0
# after the runner's "== exit <n> after <time>" line (a gate's own "== exit <n>" line in the output does not end it). Exit 2: a bad call.
# Hidden, for the tests: WATCH_POLL (seconds between reads, default 1).
set -euo pipefail

refuse() {
  echo "== refused: $*" >&2
  echo "usage: ops/watch-log.sh (<log> | --name <stem> [--dir <logs folder>]) [--silence <seconds>]" >&2
  exit 2
}

LOGFILE='' SILENCE=90 NAME='' DIR=''
while [ $# -gt 0 ]; do
  case $1 in
    --name) [ $# -ge 2 ] || refuse "--name needs a value"; NAME=$2; shift 2 ;;
    --dir) [ $# -ge 2 ] || refuse "--dir needs a value"; DIR=$2; shift 2 ;;
    --silence) [ $# -ge 2 ] || refuse "--silence needs a value"; SILENCE=$2; shift 2 ;;
    -*) refuse "unknown parameter: $1" ;;
    *) [ -z "$LOGFILE" ] || refuse "one log only"; LOGFILE=$1; shift ;;
  esac
done
[ -n "$LOGFILE" ] || [ -n "$NAME" ] || refuse "the log's path or --name is required"
[ -z "$LOGFILE" ] || [ -z "$NAME" ] || refuse "a log's path or --name, not both"
[ -z "$DIR" ] || [ -n "$NAME" ] || refuse "--dir goes with --name"
case $NAME in *[!A-Za-z0-9._-]*) refuse "--name takes letters, digits, dot, dash and underscore only" ;; esac
case $SILENCE in '' | *[!0-9]*) refuse "--silence takes whole seconds" ;; esac
[ "$SILENCE" -gt 0 ] || refuse "--silence takes whole seconds above 0"

POLL=${WATCH_POLL:-1}
before=''
if [ -n "$NAME" ]; then
  if [ -z "$DIR" ]; then
    DIR=$(dirname "$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --path-format=absolute --git-common-dir)")/logs
  fi
  [ ! -d "$DIR" ] || before=$(find "$DIR" -maxdepth 1 -name "*-$NAME-logged.log" | sort)
fi
# newest: the first log of the name that was not there at the start, if any
newest() {
  local f
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    case $'\n'$before$'\n' in *$'\n'"$f"$'\n'*) ;; *) printf '%s' "$f"; return 0 ;; esac
  done < <(find "$DIR" -maxdepth 1 -name "*-$NAME-logged.log" 2>/dev/null | sort)
}
seen=0 dead=0 idle=0 first=1
line='' new='' total=0
say() { printf '%s\n' "$*"; }

while :; do
  if [ -z "$LOGFILE" ]; then
    LOGFILE=$(newest)
    if [ -z "$LOGFILE" ]; then sleep "$POLL"; continue; fi
  fi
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
