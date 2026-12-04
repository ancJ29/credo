#!/usr/bin/env bash
# ops/logged.sh --name <stem> --expect <minutes> [--quiet <minutes>] [--dir <folder>] -- <command> [<args>...]
# Runs one command so it can never go silent: the output goes to this terminal and to
# logs/<date>-<time>-<stem>-logged.log in the credo root. It says when it started, when the command should end
# and where the log is; every 30 seconds it says how long the command has run and how long it has been quiet;
# once, "== quiet for <limit>: may be stuck" when the command has printed nothing for the quiet limit (default 3
# minutes); when ONE_OFF_ID is set (a one-off started this runner), each beat line ends with " (one-off <id>)" and
# is otherwise unchanged; once, "== past its expected <n> minutes"; and it ends on "== exit <n> after <time>", also after
# Ctrl-C (130). The command runs as given, no eval, in --dir (default the current folder); a command of several
# steps is passed as: bash -c '...'. ops/watch-log.sh reads the log from another place and turns a quiet
# command, an overrun or a dead runner into one line each.
# A secret never passes through it: it takes none and masks none, and its "== run:" line shows as *** what follows a flag
# whose name says key, token, pass, secret or auth (--password=x, --token x, --pass x, --auth x), what follows -p, and the
# value of a NAME=value word whose name says the same (env TOKEN=x shows TOKEN=***); a secret inside a bash -c
# string is not seen, so a command that needs one keeps its own pipe, never a prompt on the terminal: the command runs in a background group with stdin /dev/null and with SIGTTIN and
# SIGTTOU ignored, so reading the terminal fails with an error instead of stopping it; this runner only carries what
# the command prints.
# When the command ends, a child it left running that still holds its output is waited for a few seconds, then
# ended with the command's whole process group, and the runner says so; the exit line and the command's own code
# still come. Ctrl-C ends the group too (TERM, then KILL after a few seconds), whenever it comes.
# Exit: the command's own, 2 when refused (no name, no expect, no command, --dir missing; nothing ran).
# Hidden, for the tests: LOGGED_TICK (seconds between beats, default 30), LOGGED_QUIET_S and LOGGED_EXPECT_S
# (the two limits in seconds), LOGGED_DRAIN_S (seconds to wait for the output after the command ends, default 3)
# and LOGGED_GRACE_S (seconds between TERM and KILL, default 3).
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
DRAIN_S=${LOGGED_DRAIN_S:-3}
GRACE_S=${LOGGED_GRACE_S:-3}
RUNNER=$$
# the one-off that started this runner (lib.sh's one_off_lock exports its id): each beat ends with it
ID_TAIL=''
[ -z "${ONE_OFF_ID:-}" ] || ID_TAIL=" (one-off $ONE_OFF_ID)"
set -m
EXPECT_TEXT="$EXPECT minutes"
[ "$EXPECT" != 1 ] || EXPECT_TEXT='1 minute'
CMD_PID='' CMD_PGID='' READER_PID='' BEAT_PID=''

# dur <seconds>: 45s, 3m, 4m30s
dur() {
  local s=$1
  if [ "$s" -lt 60 ]; then printf '%ds' "$s"
  elif [ $((s % 60)) -eq 0 ]; then printf '%dm' $((s / 60))
  else printf '%dm%02ds' $((s / 60)) $((s % 60)); fi
}
mtime() { stat -c %Y "$1" 2>/dev/null || stat -f %m "$1"; }

alive() { kill -0 "$1" 2>/dev/null; }

# end_group <pid>: the job and everything it started. set -m gives each background job its own process group (the
# sandbox lists no processes, so a tree is not walked), and a group is signalled as one: CONT first (a stopped
# process takes no TERM), TERM, then KILL for what is still there after GRACE_S seconds.
end_group() {
  local g=$1 i
  kill -CONT -- "-$g" 2>/dev/null || { kill -TERM "$g" 2>/dev/null || true; return 0; }
  kill -TERM -- "-$g" 2>/dev/null || true
  for i in $(seq 1 $((GRACE_S * 10))); do
    kill -0 -- "-$g" 2>/dev/null || return 0
    sleep 0.1
  done
  kill -KILL -- "-$g" 2>/dev/null || true
}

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
      echo "== still running, $(elapsed) in, no output yet$ID_TAIL"
    else
      echo "== still running, $(elapsed) in, last output $(dur "$quiet") ago$ID_TAIL"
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
  if [ -n "$BEAT_PID" ]; then { end_group "$BEAT_PID"; wait "$BEAT_PID" || true; } 2>/dev/null; fi
  # the group outlives CMD_PID (cleared when the command ends), so it has its own record
  if [ -n "$CMD_PGID" ]; then { end_group "$CMD_PGID"; wait "$CMD_PID" || true; } 2>/dev/null; fi
  if [ -n "$READER_PID" ]; then { end_group "$READER_PID"; wait "$READER_PID" || true; } 2>/dev/null; fi
  EXIT_NOTE="after $(elapsed)"
}

# a run line that shows no secret: the argument after a flag named key, token, pass, secret or auth, or after -p, is ***, as is
# the value of a NAME=value word of such a name
SHOWN=''
hide_next=0
for arg in "$@"; do
  if [ "$hide_next" = 1 ]; then
    hide_next=0
    case $arg in -*) ;; *) SHOWN="$SHOWN ***"; continue ;; esac
  fi
  case $arg in
    -*)
      flag=$(printf '%s' "${arg%%=*}" | tr '[:upper:]' '[:lower:]')
      case $flag in
        *key* | *token* | *pass* | *secret* | *auth* | -p)
          if [ "$flag" != "$(printf '%s' "$arg" | tr '[:upper:]' '[:lower:]')" ]; then arg="${arg%%=*}=***"; else hide_next=1; fi ;;
      esac ;;
    [A-Za-z_]*=*)
      name=${arg%%=*}
      case $name in
        *[!A-Za-z0-9_]*) ;;
        *)
          lower=$(printf '%s' "$name" | tr '[:upper:]' '[:lower:]')
          case $lower in *key* | *token* | *pass* | *secret* | *auth*) arg="$name=***" ;; esac ;;
      esac ;;
  esac
  SHOWN="$SHOWN $arg"
done

# the screen is fed from the log, not by tee: tee writes the log and /dev/null, the terminal is fd 4
exec 4>&1 1>/dev/null
SCREEN_PID=''
# final's last call, the exit line, waits a bounded time for the screen copy to catch up, then ends it
# shellcheck disable=SC2329 # lib.sh's on_exit calls it
final() {
  echo "$*" | tee -a "$LOG" >/dev/null
  case $* in '== exit '*' after '*) finish_screen ;; esac
}
# shellcheck disable=SC2329 # final calls it
finish_screen() {
  [ -n "$SCREEN_PID" ] || return 0
  for _ in $(seq 1 $((DRAIN_S * 10))); do
    alive "$SCREEN_PID" || break
    sleep 0.1
  done
  # a follower stuck on a terminal that takes nothing has nothing to clean up: KILL, no grace
  { kill -KILL -- "-$SCREEN_PID" 2>/dev/null || kill -KILL "$SCREEN_PID" 2>/dev/null || true; wait "$SCREEN_PID" || true; } 2>/dev/null
  SCREEN_PID=''
}
# follow: the log, line by line, to the terminal; a blocked terminal blocks only this, and it ends after the exit line,
# or, with the whole log read, when the runner's process is gone (the beat's own check: a runner killed outright
# writes no exit line)
follow() {
  local line pending=''
  exec 5<"$LOG"
  while :; do
    if IFS= read -r line <&5; then
      line=$pending$line
      pending=''
      printf '%s\n' "$line" >&4
      case $line in '== exit '*' after '*) exit 0 ;; esac
    elif [ -n "$line" ]; then
      pending=$pending$line
    else
      kill -0 "$RUNNER" 2>/dev/null || exit 0
      sleep 0.1
    fi
  done
}

log_start "$NAME" logged
follow >/dev/null 2>&1 &
SCREEN_PID=$!
echo "== expect: $EXPECT_TEXT, to end about $(clock $((START + EXPECT_S))); the quiet limit is $(dur "$QUIET_S"); the log is $LOG"
echo "== run:$SHOWN (in $RUN_DIR)"

: >"$WORK/last"
mkfifo "$WORK/cmd.fifo"
# the reader carries the command's lines to the log and notes the moment of each; the beat's own lines never touch it
(
  while IFS= read -r line || [ -n "$line" ]; do
    printf '%s\n' "$line"
    : >"$WORK/last"
    [ -e "$WORK/seen" ] || : >"$WORK/seen"
  done <"$WORK/cmd.fifo"
) 4>&- &
READER_PID=$!
(
  # a background group that reads the terminal is stopped, and bash 3.2's wait never returns for a stopped job:
  # with these two ignored (they stay ignored through exec) the read fails instead
  trap '' TTIN TTOU
  cd "$RUN_DIR" || exit 2
  exec "$@"
) >"$WORK/cmd.fifo" 2>&1 </dev/null 4>&- &
CMD_PID=$!
CMD_PGID=$CMD_PID
beat 4>&- &
BEAT_PID=$!

rc=0
wait "$CMD_PID" || rc=$?
CMD_PID=''
# the command has ended; a child it left running may still hold its output, so the reader gets a bounded time
for _ in $(seq 1 $((DRAIN_S * 10))); do
  alive "$READER_PID" || break
  sleep 0.1
done
if alive "$READER_PID"; then
  echo "== the command ended, but something it started still held its output for ${DRAIN_S}s: ended it"
fi
end_group "$CMD_PGID"
CMD_PGID=''
for _ in $(seq 1 20); do
  alive "$READER_PID" || break
  sleep 0.1
done
{ alive "$READER_PID" && end_group "$READER_PID"; wait "$READER_PID" || true; } 2>/dev/null
READER_PID=''
exit "$rc"
