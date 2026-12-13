#!/usr/bin/env bash
# ops/plain-key.sh <env>
# Shows <env>'s plain key on this terminal once, never in the log: the key that, put in the page's local
# storage as `credo.plainKey` (or in Bruno as `plainKey`), lets a call to the back end go plain JSON where
# the body encoding is on. It is worked out from the environment's internal key, which this reads from the
# box, so it is the one the function holds; it writes nothing, anywhere. The key is written past the log to
# the terminal, then searched for in the log at the end. It opens the 406 gate and nothing else: the sign-in,
# the rights and the door are checked as before. A renewed internal key (ops/keys.sh <env> internal) makes a new one.
# The human's alone: it refuses to run in GitHub's job or without a terminal.
# Run from a worktree whose ops/ is origin/main's, with pnpm install done. Expected length: under a minute.
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

[ $# -eq 1 ] || {
  echo "usage: ops/plain-key.sh <env>" >&2
  exit 2
}
ENVNAME=$1
STEPS=3

[ "${GITHUB_ACTIONS:-}" != true ] || die "the plain key is shown on a terminal, never in a job's log: run this by hand"

log_start plain-key "$ENVNAME"
mkwork
real_ok "$ENVNAME" "it reads one key from the box and writes nothing"

step "main, and the terminal"
main_synced
# fd 3 is the terminal (log_start keeps it past the log). The ridge command's own fd 3 is a file
# in the scratch folder, for this run alone, so the script can mask the key before it shows it.
# OPS_TEST_NO_TTY is ops/test.sh's alone, on a machine that cannot open a pseudo-terminal.
[ -t 3 ] || [ "${OPS_TEST_NO_TTY:-}" = 1 ] || die "needs a terminal to show the key on"
command -v node >/dev/null || die "needs node on PATH, with pnpm install done"

step "the box's internal key"
box_open "$ENVNAME" || die "the box does not answer through the endpoint"
read_keys

step "the plain key"
: >"$WORK/shown"
# The key is in the environment, never an argument.
INTERNAL_ACCESS_KEY=$INTERNAL_KEY ridge_cli plain-key 3>"$WORK/shown" || die "the plain key could not be worked out"
shown=$(cat "$WORK/shown")
[[ "$shown" =~ ^[0-9a-f]{64}$ ]] || die "the command gave no key of 64 hex characters"
mask "$shown"
rm -f "$WORK/shown"
printf '%s\n' "$shown" >&3
echo "shown once on the terminal; it is in no log (searched for at the end of this run)"
