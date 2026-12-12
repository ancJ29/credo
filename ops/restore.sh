#!/usr/bin/env bash
# ops/restore.sh <env> [--log] [--at <time>] [--onto-live | --onto-blank] [--box <name>]
# Restores c-storage's records from the copy in the bucket, on the box, with the box's own role.
# By default it writes a NEW file beside the live one (restored-<stamp>.db on the records disk) and
# touches nothing live. --at <time> (RFC 3339, such as 2026-11-12T10:00:00Z) restores the records as
# they stood at that moment; without it, the newest copy. --onto-live then stops c-storage, moves the
# live file and its companions aside (names ending .aside-<stamp>, never deleted), puts the restored
# file on the live path and starts c-storage again. On an environment that may hold real data the
# default alone runs; --onto-live is refused there.
# --onto-blank is the one path onto a records disk that holds no c-storage.db (a replacement box, or a disk
# the release refused as blank while the bucket held a copy): it formats a disk with no filesystem, mounts it
# at the records path and restores onto it before c-storage ever starts, so Litestream never sees an empty
# database to copy over the newest one. Nothing live exists there, so it runs on any environment; it refuses
# a disk that holds a c-storage.db or a c-storage that is running. Then release again.
# --box <name> restores on a box added to the stack (its own instance, its own records disk, its own path in the
# bucket) instead of the home box; a name the stack does not hold is refused, naming the ones it does.
# --log restores the activity log's file instead of the records (its copy is the box's own <box>/activity path in the same
# bucket, made by the log's own Litestream): by default a NEW file beside the live one (restored-<stamp>.db in the log's
# folder), touching nothing live, printed with its count of entries and its newest entry's time; --onto-blank is the way back
# after a lost box, onto a log folder with no audit-backbone.db before the log's first start (the release refuses to start a
# log there while the bucket holds its copy, and sends the log's Litestream and address before it stops), after which the
# release is run again. --onto-live is the records' alone: a live log is swapped by hand, after looking at the restored file.
# Needs keys on the box and a copy in the bucket (a release made them). The runbook: ops/README.md,
# "Restoring the records".
# Expected length: about a minute, plus the tunnel (and up to 3 minutes if the box's memory is below its floor and settling).
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

usage() {
  echo "usage: ops/restore.sh <env> [--log] [--at <time>] [--onto-live | --onto-blank] [--box <name>]" >&2
  exit 2
}
[ $# -ge 1 ] || usage
ENVNAME=$1
shift
AT=-
LOG_FILE=0
ONTO_LIVE=0
ONTO_BLANK=0
BOX_WANTED=home
while [ $# -gt 0 ]; do
  case $1 in
    --onto-live)
      ONTO_LIVE=1
      shift
      ;;
    --onto-blank)
      ONTO_BLANK=1
      shift
      ;;
    --log)
      LOG_FILE=1
      shift
      ;;
    --box)
      [ $# -ge 2 ] || usage
      BOX_WANTED=$2
      shift 2
      ;;
    --at)
      [ $# -ge 2 ] || usage
      AT=$2
      shift 2
      ;;
    *) usage ;;
  esac
done
# The time goes to the box as one word, so it is nothing but an RFC 3339 time.
if [ "$AT" != - ] && ! [[ "$AT" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(Z|[+-][0-9]{2}:[0-9]{2})$ ]]; then usage; fi
[ "$ONTO_LIVE$ONTO_BLANK" != 11 ] || usage
[ "$LOG_FILE$ONTO_LIVE" != 11 ] || usage
STEPS=4

log_start restore "$ENVNAME$([ "$BOX_WANTED" = home ] || echo "-$BOX_WANTED")"
BOXARG=$([ "$BOX_WANTED" = home ] || echo " --box $BOX_WANTED")
mkwork
real_ok "$ENVNAME" "by default it writes a new file beside the live one and touches nothing live"
if [ "$REAL" = 1 ] && [ "$ONTO_LIVE" = 1 ]; then
  die "--onto-live is refused on $ENVNAME, which may hold real data: restore to the new file, look at it, and swap it in by hand from the runbook"
fi
main_synced

step "the tunnel to $ENVNAME's box"
box_open "$ENVNAME" "" "$BOX_WANTED" || die "the box does not answer through the endpoint"
echo "box: $BOX_ID"

step "the box's disk and memory, read first"
box_floor

WHERE='to a new file'
if [ "$ONTO_LIVE" = 1 ]; then WHERE='onto the live file'; fi
if [ "$ONTO_BLANK" = 1 ]; then WHERE='onto the blank records disk'; fi
WHAT=records
if [ "$LOG_FILE" = 1 ]; then
  WHAT='the activity log'
  if [ "$ONTO_BLANK" = 1 ]; then WHERE='onto the empty log folder'; fi
fi
step "restoring $WHAT ($([ "$AT" = - ] && echo 'the newest copy' || echo "as of $AT"), $WHERE)"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
if [ "$LOG_FILE" = 1 ]; then
  # the log's file: restored by its own Litestream and address, then read read-only for its count and newest entry
  got=$(box_restore_log "$AT" "$stamp" "$([ "$ONTO_BLANK" = 1 ] && echo blank || echo new)") || die "the activity log's restore failed on the box: the live log was not touched$([ "$ONTO_BLANK" = 1 ] && echo '; the log was not started, so nothing was copied over the bucket, and the same command can be run again') (read the box's last words above)"
  echo "$got"
  expect "the restored log file stands on the box" yes "$(grep -q '^restored=' <<<"$got" && echo yes || echo no)"
  expect "the restored log's entries were counted" yes "$(grep -qE '^entries=[0-9]+$' <<<"$got" && echo yes || echo no)"
  if [ "$ONTO_BLANK" = 1 ]; then
    echo "the log is not started: release again (the deploy, or ops/release.sh $ENVNAME$BOXARG) and it starts on the restored file"
  else
    echo "the live log is untouched; the restored file is beside it, to look at and to swap in by hand from the runbook"
  fi
elif [ "$ONTO_BLANK" = 1 ]; then
  records_volume=$(box_out RecordsVolumeId)
  [ -n "$records_volume" ] || die "stack $ENVNAME names no records disk (RecordsVolumeId)"
  got=$(box_restore_blank "$AT" "$records_volume") || die "the blank-disk restore failed on the box: c-storage was not started, so nothing was copied over the bucket; the disk may be formatted and mounted, empty, and the same command can be run again (read the box's last words above)"
  echo "$got"
  expect "the restored file stands on the records disk" yes "$(grep -q '^restored=' <<<"$got" && echo yes || echo no)"
  echo "c-storage is not started: release again (the deploy, or ops/release.sh $ENVNAME$BOXARG) and it starts on the restored file"
else
  got=$(box_restore "$AT" "$ONTO_LIVE" "$stamp") || die "the restore failed on the box. A restore to a new file touched nothing live; with --onto-live c-storage may be stopped and the live file moved aside (c-storage.db.aside-$stamp and its companions on the records disk): look before anything else"
  echo "$got"
  if [ "$ONTO_LIVE" = 1 ]; then
    expect "c-storage answers /health after the swap" answering=yes "$(grep -x 'answering=yes' <<<"$got" || echo no)"
    echo "the old file is kept beside the live one, named c-storage.db.aside-$stamp"
  else
    swap="ops/restore.sh $ENVNAME$BOXARG"
    if [ "$AT" != - ]; then swap="$swap --at $AT"; fi
    echo "the live file is untouched; to swap a fresh restore in: $swap --onto-live"
  fi
fi

step "the verdict"
verdict
