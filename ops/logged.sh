#!/usr/bin/env bash
# ops/logged.sh --name <stem> --expect <minutes> [--quiet <minutes>] [--dir <folder>] -- <command> [<args>...]
# Runs one command so it can never go silent: the output goes to this terminal and to
# logs/<date>-<time>-<stem>-logged.log in the credo root. It says when it started, when the command should end
# and where the log is; every 30 seconds it says how long the command has run and how long it has been quiet;
# once, "== quiet for <limit>: may be stuck" when the command has printed nothing for the quiet limit (default 3
# minutes); once, "== past its expected <n> minutes"; and it ends on "== exit <n> after <time>", also after
# Ctrl-C (130). The command runs as given, no eval, in --dir (default the current folder); a command of several
# steps is passed as: bash -c '...'. ops/watch-log.sh reads the log from another place and turns a quiet
# command, an overrun or a dead runner into one line each.
# A secret never passes through it: it takes none and masks none. A command that needs one keeps its own prompt
# and pipe; this runner only carries what the command prints.
# Exit: the command's own, 2 when refused (no name, no expect, no command, --dir missing; nothing ran).
# Hidden, for the tests: LOGGED_TICK (seconds between beats, default 30), LOGGED_QUIET_S and LOGGED_EXPECT_S
# (the two limits in seconds).
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

refuse() {
  echo "== refused: $*" >&2
  echo "usage: ops/logged.sh --name <stem> --expect <minutes> [--quiet <minutes>] [--dir <folder>] -- <command> [<args>...]" >&2
  exit 2
}

NAME='' EXPECT='' QUIET=3 RUN_DIR=$PWD
while [ $# -gt 0 ]; do
  case $1 in
    --name) [ $# -ge 2 ] || refuse "--name needs a value"; NAME=$2; shift 2 ;;
    --expect) [ $# -ge 2 ] || refuse "--expect needs a value"; EXPECT=$2; shift 2 ;;
    --quiet) [ $# -ge 2 ] || refuse "--quiet needs a value"; QUIET=$2; shift 2 ;;
    --dir) [ $# -ge 2 ] || refuse "--dir needs a value"; RUN_DIR=$2; shift 2 ;;
    --) shift; break ;;
    *) refuse "unknown parameter: $1" ;;
  esac
done
[ -n "$NAME" ] || refuse "--name is required"
case $NAME in *[!A-Za-z0-9._-]*) refuse "--name takes letters, digits, dot, dash and underscore only" ;; esac
[ -n "$EXPECT" ] || refuse "--expect <minutes> is required"
case $EXPECT in '' | *[!0-9]*) refuse "--expect takes whole minutes" ;; esac
case $QUIET in '' | *[!0-9]*) refuse "--quiet takes whole minutes" ;; esac
[ $# -gt 0 ] || refuse "no command after --"
[ -d "$RUN_DIR" ] || refuse "--dir $RUN_DIR is not a folder"
RUN_DIR=$(cd "$RUN_DIR" && pwd)

TICK=${LOGGED_TICK:-30}
QUIET_S=${LOGGED_QUIET_S:-$((QUIET * 60))}
EXPECT_S=${LOGGED_EXPECT_S:-$((EXPECT * 60))}
RUNNER=$$
set -m
EXPECT_TEXT="$EXPECT minutes"
[ "$EXPECT" != 1 ] || EXPECT_TEXT='1 minute'
CMD_PID='' READER_PID='' BEAT_PID=''

# dur <seconds>: 45s, 3m, 4m30s
dur() {
  local s=$1
  if [ "$s" -lt 60 ]; then printf '%ds' "$s"
  elif [ $((s % 60)) -eq 0 ]; then printf '%dm' $((s / 60))
  else printf '%dm%02ds' $((s / 60)) $((s % 60)); fi
}
mtime() { stat -c %Y "$1" 2>/dev/null || stat -f %m "$1"; }

# stop <pid>: the job and everything it started. set -m below gives each background job its own process group
# (the sandbox lists no processes, so a tree is not walked), and a group is signalled as one.
# shellcheck disable=SC2329 # called by cleanup_extra
stop() { kill -- "-$1" 2>/dev/null || kill "$1" 2>/dev/null || true; }

# beat: a background loop of the runner's. It counts quiet only by the command's own lines ($WORK/last, touched
# by the reader), and ends by itself when the runner's process is gone.
beat() {
  local now last quiet warned_quiet=0 warned_past=0 seen_last=0
  while sleep "$TICK"; do
    kill -0 "$RUNNER" 2>/dev/null || exit 0
    now=$(date +%s)
    last=$(mtime "$WORK/last")
    quiet=$((now - last))
    [ "$last" -eq "$seen_last" ] || { warned_quiet=0; seen_last=$last; }
    if [ ! -e "$WORK/seen" ]; then
      echo "== still running, $(elapsed) in, no output yet"
    else
      echo "== still running, $(elapsed) in, last output $(dur "$quiet") ago"
    fi
    if [ "$quiet" -ge "$QUIET_S" ] && [ "$warned_quiet" = 0 ]; then
      echo "== quiet for $(dur "$QUIET_S"): may be stuck"
      warned_quiet=1
    fi
    if [ $((now - START)) -ge "$EXPECT_S" ] && [ "$warned_past" = 0 ]; then
      echo "== past its expected $EXPECT_TEXT"
      warned_past=1
    fi
  done
}

# on_exit calls this before it closes the log: the beat, the reader and the command (with whatever it started) end here
# shellcheck disable=SC2329 # lib.sh's on_exit calls it
cleanup_extra() {
  # the shell's own "Terminated" notes are kept off the terminal
  if [ -n "$BEAT_PID" ]; then { stop "$BEAT_PID"; wait "$BEAT_PID" || true; } 2>/dev/null; fi
  if [ -n "$CMD_PID" ]; then { stop "$CMD_PID"; wait "$CMD_PID" || true; } 2>/dev/null; fi
  if [ -n "$READER_PID" ]; then { stop "$READER_PID"; wait "$READER_PID" || true; } 2>/dev/null; fi
  EXIT_NOTE="after $(elapsed)"
}

log_start "$NAME" logged
echo "== expect: $EXPECT_TEXT, to end about $(clock $((START + EXPECT_S))); the quiet limit is $(dur "$QUIET_S"); the log is $LOG"
echo "== run: $* (in $RUN_DIR)"

: >"$WORK/last"
mkfifo "$WORK/cmd.fifo"
# the reader carries the command's lines to the log and notes the moment of each; the beat's own lines never touch it
(
  while IFS= read -r line || [ -n "$line" ]; do
    printf '%s\n' "$line"
    : >"$WORK/last"
    [ -e "$WORK/seen" ] || : >"$WORK/seen"
  done <"$WORK/cmd.fifo"
) &
READER_PID=$!
(
  cd "$RUN_DIR" || exit 2
  exec "$@"
) >"$WORK/cmd.fifo" 2>&1 </dev/null &
CMD_PID=$!
beat &
BEAT_PID=$!

rc=0
wait "$CMD_PID" || rc=$?
CMD_PID=''
wait "$READER_PID" || true
READER_PID=''
exit "$rc"
