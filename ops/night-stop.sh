#!/usr/bin/env bash
# ops/night-stop.sh: runs ON the box, as root: proves that the copy in the bucket holds c-storage's last write,
# and powers the box off only when it does (docs/plans/2026-11-18-ridge-night-stop.md, "The proof, right before the stop").
# Two ways in: the box's timer (night-stop.timer, 22:00 +07, through night-stop.service, which runs the installed
# copy), and `ops/night.sh <env> stop`, which sends this file over the tunnel, so it works before any release ships it.
# The copy is continuous (Litestream, one second), so this makes no copy: it proves the copy current.
#   1. read c-storage's /api/status, as lib.sh's copy_status does (the internal key goes from its file into curl's
#      config on stdin and never leaves the box);
#   2. wait until the last write is SETTLE seconds old (NIGHT_SETTLE, five by default: five sync intervals), reading again;
#   3. list the box's path in the bucket with the box's role and take the newest object's time;
#   4. proved when that time, in whole seconds, is no earlier than the last write's; c-storage keeping no last write since
#      it started is said with its start time and counts as nothing new to copy;
#   5. read /api/status once more: a new last write runs steps 2 to 4 once again (a second new write refuses);
#   6. write one line, `night-stop: proved: ...` or `night-stop: refused: ...` (to the terminal or journal, to logger's
#      journal under the tag night-stop, and with the time to NIGHT_LAST on the system disk, which a stop keeps and
#      ops/check.sh reads), and power off only on the first.
# Exit 0 after a proved line and the power-off, 1 after a refused line (the box stays up).
# What the proof does not cover: a write inside the last second before the power-off rests on Litestream's own exit,
# as every release's restart does; a last write made before a release's restart, with none after, is not re-read.
# A release in progress is never cut off: ops/release.sh keeps /run/credo-release on the box (a tmpfs, gone at boot) from before
# c-storage is restarted to its end, green or red, and this refuses while that file stands and is under RELEASE_MIN minutes old (a release
# takes under 10; the marker of a release that died stops holding the night after RELEASE_MIN). The refusal names the release.
# The NIGHT_* variables are for the tests alone; each has the box's value as its default.
set -euo pipefail

ETC=${NIGHT_ETC:-/etc/c-storage}
UNIT=${NIGHT_UNIT:-/etc/systemd/system/c-storage.service}
SETTLE=${NIGHT_SETTLE:-5}
POWEROFF=${NIGHT_POWEROFF:-systemctl poweroff}
LAST=${NIGHT_LAST:-/var/log/night-stop.last}
RELEASE_MARK=${NIGHT_RELEASE:-/run/credo-release}
RELEASE_MIN=${NIGHT_RELEASE_MIN:-30}

# record <line>: the one line, everywhere it is kept
record() {
  printf '%s\n' "$1"
  printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" >"$LAST" || true
  if command -v logger >/dev/null 2>&1; then logger -t night-stop -- "$1" || true; fi
}

# refuse <why>: the refused line, and the box stays up
refuse() {
  record "night-stop: refused: $1"
  exit 1
}

# a release is running (its marker is fresh): nothing is read, nothing is stopped
if [ -e "$RELEASE_MARK" ] && [ -n "$(find "$RELEASE_MARK" -mmin "-$RELEASE_MIN" 2>/dev/null)" ]; then
  refuse "a release is running on this box (ops/release.sh keeps $RELEASE_MARK, under $RELEASE_MIN minutes old), so the box is not stopped under it; the stop is next night's, or ops/night.sh <env> stop once the release ends"
fi

# epoch_of <time> → seconds since 1970 (GNU date on the box; BSD's on the machine that tests this)
epoch_of() {
  local t
  if date -u -d "$1" +%s 2>/dev/null; then return 0; fi
  t=${1%%.*}
  t=${t%Z}
  t=${t%+00:00}
  date -j -u -f '%Y-%m-%dT%H:%M:%S' "$t" +%s
}

[ -r "$ETC/keys.env" ] && [ -r "$ETC/listen.env" ] && [ -r "$ETC/copy.env" ] && [ -r "$UNIT" ] ||
  refuse "the box's own files (keys.env, listen.env, copy.env, the c-storage unit) cannot be read"
# shellcheck disable=SC1091 # the box's file
. "$ETC/keys.env"
# shellcheck disable=SC1091 # the box's file
. "$ETC/listen.env"
PORT=$(sed -n 's/^Environment=PORT=//p' "$UNIT")
COPY_URL=$(sed -n 's/^COPY_URL=//p' "$ETC/copy.env")
REGION=$(sed -n 's/^AWS_REGION=//p' "$ETC/copy.env")
[ -n "$PORT" ] && [ -n "${LISTEN_ADDR:-}" ] && [ -n "${INTERNAL_ACCESS_KEY:-}" ] && [ -n "$COPY_URL" ] ||
  refuse "c-storage's port, address, key or copy address is not in the box's files"
path=${COPY_URL#s3://}
path=${path%%\?*}
BUCKET=${path%%/*}
PREFIX=${path#*/}
[ -n "$BUCKET" ] && [ "$BUCKET" != "$path" ] && [ -n "$PREFIX" ] || refuse "the copy address is not s3://<bucket>/<path>"
if [ -n "$REGION" ]; then export AWS_DEFAULT_REGION=$REGION; fi

# status → c-storage's /api/status body, or nothing and a non-zero exit
status() {
  printf 'header = "X-Internal-Access-Key: %s"\n' "$INTERNAL_ACCESS_KEY" |
    curl -fsS -m 5 -K - "http://$LISTEN_ADDR:$PORT/api/status"
}

# status_read: STATUS, or the refusal
status_read() {
  STATUS=$(status 2>/dev/null) || refuse "c-storage's /api/status did not answer"
}

# last_write <status body> → the time of the last write, empty when c-storage has seen none since it started
last_write() {
  printf '%s' "$1" | sed -n 's/.*"lastWriteAt": *"\([^"]*\)".*/\1/p'
}

# newest_copy → the newest object's time under the box's path (empty when none), or a non-zero exit
# shellcheck disable=SC2016 # the backticks are a JMESPath literal for aws --query
newest_copy() {
  local t
  t=$(aws s3api list-objects-v2 --bucket "$BUCKET" --prefix "$PREFIX/" --query 'max(Contents[].LastModified || `[]`)' --output json) || return 1
  t=$(printf '%s' "$t" | tr -d '"')
  if [ "$t" = null ]; then t=''; fi
  printf '%s' "$t"
}

status_read
pass=0
while :; do
  pass=$((pass + 1))
  write=$(last_write "$STATUS")
  if [ -z "$write" ]; then
    started=$(systemctl show c-storage -p ActiveEnterTimestamp --value 2>/dev/null || true)
    PROVED="c-storage has seen no write since it started at ${started:-an unknown time}; there is nothing new to copy"
  else
    # step 2: the last write is old enough for the copy to have had its sync intervals
    while :; do
      age=$(($(date +%s) - $(epoch_of "$write")))
      if [ "$age" -ge "$SETTLE" ]; then break; fi
      echo "waiting: the last write is ${age}s old, the proof reads the bucket at ${SETTLE}s"
      sleep $((SETTLE - age > 0 ? SETTLE - age : 1))
      status_read
      write=$(last_write "$STATUS")
      [ -n "$write" ] || refuse "c-storage lost its last write (it restarted) while the proof waited"
    done
  fi
  if [ -n "$write" ]; then
    # step 3 and 4: the newest object's time, in whole seconds, no earlier than the last write's
    newest=$(newest_copy) || refuse "the bucket s3://$BUCKET/$PREFIX/ could not be listed"
    [ -n "$newest" ] || refuse "the bucket holds no copy under s3://$BUCKET/$PREFIX/, and c-storage's last write is $write"
    if [ "$(epoch_of "$newest")" -lt "$(epoch_of "$write")" ]; then
      refuse "the newest copy ($newest) is older than the last write ($write)"
    fi
    PROVED="the copy holds the last write of $write"
  fi
  # step 5: a write since the one proved runs the proof once more
  status_read
  if [ "$(last_write "$STATUS")" = "$write" ]; then break; fi
  [ "$pass" -lt 2 ] || refuse "c-storage was written to again while the proof ran twice, so no last write could be proved"
  echo "a write came while the proof ran: proving again"
done

record "night-stop: proved: $PROVED"
# shellcheck disable=SC2086 # the command is a word list
$POWEROFF
