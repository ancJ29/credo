#!/usr/bin/env bash
# THE TEMPLATE FOR A ONE-OFF: copy it to <credo root>/one-off/<YYYYMMDD-HHMM>-<stem>.sh (the stamp from `date` in the command that
# copies it), fill in the lines marked FILL, delete this paragraph. Never `exec` a command while this script holds the
# lock: the EXIT trap that releases it would be lost; call the command, read its exit code, go on. The rule is
# docs/conventions/qa.md "The gate lock" and docs/conventions/collaboration.md "A step the human runs is one command".
#
# FILL: <stem>: <what it does, in one line>, in YOUR terminal on the Mac.
# FILL: WHAT IT CHANGES: <the files, branches or commits it writes; "nothing" if it only reads>.
# Run it:
#
#   bash <this file's absolute path>
#
# Add --check to see the refusals and the plan without running anything (no lock is taken), and whether --now is open.
# Add --now, where QUICK=yes below, to start at once whoever holds the machine's locks: none is taken or waited for, and
# another run may be going on beside this one. The human's word alone: no session, coder, queue or gate adds it.
# It holds the machine's one lock (<credo root>/.gate-lock) under its own id, ONE_OFF_ID below, for its whole run: another
# script of yours that starts meanwhile waits for it and says so every 30 seconds; a lock left behind by a run that was
# killed is named in the log and cleared by the next run.
# A one-off of the walks (a piece's full run) calls ops/full-run.sh and carries no package check of its own: the run does the
# walk and visual checks itself, or skips them with one line when a whole green gate (`pnpm check`) just passed this tree.
# FILL: TIME: about <n> minutes, at most <m>.
# FILL: WHAT MUST BE TRUE: <each step's exit 0, and what else makes it green>.
# FILL: WHAT TO READ: the first lines ("== one-off <id> started", "== lock … taken by <id>"), each "== step" line, the verdict
# line, then "== exit <n> after <time>". Its log is <credo root>/logs/<stamp>-<stem>-one-off.log.
set -uo pipefail
export ONE_OFF_ID=REPLACE_ME # FILL: eight hex characters: head -c 4 /dev/urandom | od -An -tx1 | tr -d ' \n' ; not in any other script of one-off/
STEM=REPLACE_ME       # FILL: the log's name
TREE=REPLACE_ME       # FILL: the worktree whose ops/lib.sh and code this runs against, an absolute path
BRANCH=REPLACE_ME     # FILL: the branch the worktree must be on
QUICK=no              # FILL: yes only for a script of about 5 minutes or less that writes in no tree another check reads: it opens --now
CREDO=$(dirname "$(git -C "$TREE" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)")
CHECK=no
NOW=no
refuse() { echo "== refused: $1"; exit 2; }
for a in "$@"; do
  case "$a" in --check) CHECK=yes ;; --now) NOW=yes ;; *) refuse "unknown argument '$a' (only --check and --now are understood)" ;; esac
done
[ "$NOW" = no ] || [ "$QUICK" = yes ] || refuse "--now is not open for this script: its QUICK is not yes (only a script of about 5 minutes or less that writes in no tree another check reads)"
case $ONE_OFF_ID in [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]) ;; *) refuse "ONE_OFF_ID is not eight hex characters" ;; esac
[ "$(grep -lE "^(export )?ONE_OFF_ID=$ONE_OFF_ID( |\$)" "$CREDO"/one-off/*.sh 2>/dev/null | wc -l | tr -d ' ')" -le 1 ] || refuse "ONE_OFF_ID $ONE_OFF_ID is in another script of $CREDO/one-off: draw another"
[ -f "$TREE/ops/lib.sh" ] || refuse "$TREE/ops/lib.sh is not there"
[ "$(git -C "$TREE" rev-parse --abbrev-ref HEAD 2>/dev/null)" = "$BRANCH" ] || refuse "HEAD in $TREE is not on $BRANCH"
[ -z "$(git -C "$TREE" status --porcelain 2>&1)" ] || refuse "the worktree $TREE is not clean"
# FILL: any other refusal, each one line: refuse "<why>"

# the plan, as one printed line per step: what --check shows and what the run does
# shellcheck disable=SC2034 # read by lib.sh's step
STEPS=1
PLAN1="FILL: the command of step 1, as it is run"
echo "== plan: $STEPS step(s); step 1: $PLAN1"
if [ "$QUICK" = yes ]; then echo "== --now: open (QUICK=yes)"; else echo "== --now: not open (QUICK=$QUICK)"; fi
if [ "$CHECK" = yes ]; then
  echo "== refusals passed; --check: nothing ran, no lock taken"
  exit 0
fi

# shellcheck source=/dev/null
. "$TREE/ops/lib.sh"
log_start "$STEM" one-off
# shellcheck disable=SC2034 # read by lib.sh's one_off_lock, for the owner line
ONE_OFF_LOG=$LOG
cleanup_extra() { one_off_unlock; } # lib.sh's on_exit calls it on every way out; a lock goes back only while it is this script's
# shellcheck disable=SC2034 # read by lib.sh's one_off_lock and one_off_test_lock; set after lib.sh, which drops it
ONE_OFF_NOW=$NOW
one_off_lock || exit $? # waits for a live holder (a line every 30 seconds), clears an orphan, exits 2 after 30 minutes
# FILL: a script that runs long tests also takes the test lock every project shares: one_off_test_lock || exit $?

step "$PLAN1"
# FILL: step 1. A long command goes through ops/logged.sh, its own log and beat; its verdict is its own exit code:
#   bash "$TREE/ops/logged.sh" --name "$STEM-1" --expect <minutes> --quiet <minutes> --dir "$TREE" -- <command> <args>
#   rc=$?
#   expect "step 1 exit code" 0 "$rc"
rc=0
expect "step 1 exit code" 0 "$rc"

verdict
