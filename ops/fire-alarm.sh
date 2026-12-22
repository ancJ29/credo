#!/usr/bin/env bash
# ops/fire-alarm.sh <env> calls|gate|lost-entry|watch
# Writes one test line, shaped as the back end's or the front gate's own line, into the matching log group of <env>, then waits for
# the alarm to change to ALARM after that line. It proves, on a real log group, the metric filter's pattern, the metric, the alarm and
# (by the human's eye) the message reaching the watch's Slack channel:
#   calls       a "request completed" line answered 503, in the function's group (BffCallErrorsFilter, AlarmCalls);
#   gate        an access-log line whose status is "429", in the API's group (ApiGateFilter, AlarmGate);
#   lost-entry  an "audit entry lost" line, in the function's group (BffLostEntryFilter, AlarmLostEntry);
#   watch       a "watch fault" line, in the function's group (WatchFaultFilter, AlarmWatch), whose alarm reads ten-minute periods.
# The line holds no company, no name and no person: a test word alone. A copy of one-off/20261209-1759-fire-lost-entry-alarm.sh
# (the lost-entry alarm's proof on ridge, 2026-12-09) with its changes: <env> and the alarm are arguments, the scripts' own log and
# steps (lib.sh) replace its own, and an alarm already in ALARM is refused before any line is written, as there.
# WHAT IT CHANGES: in <env>'s AWS account, one new log stream <alarm>-test-<stamp> in the group, holding one line (it expires with the
#   group's 14 days); the alarm's state, ALARM and then OK by itself some 15 to 20 minutes after the line, each sent to the channel.
#   A refused run writes nothing in AWS. Locally: its log under the credo root's logs/. Nothing else. Safe on an environment that may
#   hold real data: it reads and writes no company's records.
# NEEDS: a terminal holding an AWS session for the environment's account; aws and jq.
# EXIT: 0 the alarm changed to ALARM after the test line; 1 it did not within 8 minutes (16 for watch), or a call failed (the line says which);
#   2 usage; a refusal before any line was written (no tool, no session, no alarm, or the alarm already in ALARM: run again once it
#   reads OK) is exit 1 with "error:" and writes nothing.
# LOOK FOR: "== verdict:" and the last line "== exit <code>".
# EXPECTED LENGTH: about 2 minutes, at most 9 (watch: about 8, at most 17). Before the wait it prints how long it may wait and until what clock time, then a
#   line every 30 seconds.
set -uo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

usage() {
  echo "usage: ops/fire-alarm.sh <env> calls|gate|lost-entry|watch" >&2
  exit 2
}
[ $# -eq 2 ] || usage
ENVNAME=$1
WHICH=$2
LIMIT=${FIRE_ALARM_LIMIT:-}
TICK=${FIRE_ALARM_TICK:-30}
case $WHICH in
  calls)
    GROUP=/aws/lambda/credo-$ENVNAME-bff
    ALARM_PREFIX=$ENVNAME-AlarmCalls
    TEST_LINE='{"msg":"request completed","res":{"statusCode":503},"test":"fired by hand to prove the alarm"}'
    ;;
  gate)
    GROUP=/aws/apigateway/credo-$ENVNAME
    ALARM_PREFIX=$ENVNAME-AlarmGate
    TEST_LINE='{"status":"429","test":"fired by hand to prove the alarm"}'
    ;;
  lost-entry)
    GROUP=/aws/lambda/credo-$ENVNAME-bff
    ALARM_PREFIX=$ENVNAME-AlarmLostEntry
    TEST_LINE='{"msg":"audit entry lost","test":"fired by hand to prove the alarm"}'
    ;;
  watch)
    GROUP=/aws/lambda/credo-$ENVNAME-bff
    ALARM_PREFIX=$ENVNAME-AlarmWatch-
    TEST_LINE='{"msg":"watch fault","test":"fired by hand to prove the alarm"}'
    # AlarmWatch reads ten-minute periods, and the one holding the line closes up to ten minutes after it
    LIMIT=${LIMIT:-960}
    ;;
  *) usage ;;
esac
LIMIT=${LIMIT:-480}
STEPS=3

log_start fire-alarm "$ENVNAME-$WHICH"
real_ok "$ENVNAME" "it writes one test line to a stream of its own and changes nothing else"
command -v aws >/dev/null 2>&1 || die "aws is not installed"
command -v jq >/dev/null 2>&1 || die "jq is not installed"
main_synced

# raised_since <UTC time>: the alarm's changes to ALARM since that time, from its own history, one line each
# ("<time> <summary>"); the summary reads "Alarm updated from OK to ALARM". Non-zero when the history could not be read
# (pipefail). Each call is bounded (10 s to connect, 20 s to read), so a stalled network cannot silence a tick for minutes.
raised_since() {
  aws cloudwatch describe-alarm-history --alarm-name "$ALARM" --history-item-type StateUpdate \
    --start-date "$1" --output json --cli-connect-timeout 10 --cli-read-timeout 20 2>>"$WORK/err" |
    jq -r '.AlarmHistoryItems[]? | select(.HistorySummary | test(" to ALARM$")) | "\(.Timestamp) \(.HistorySummary)"'
}
: >"$WORK/err"

step "the alarm, and that it can change (not already in ALARM)"
sts=0
aws sts get-caller-identity >/dev/null 2>&1 || sts=$?
[ "$sts" = 0 ] || die "no AWS session in this terminal (sign in for $ENVNAME's account, then run again)"
ALARM=$(aws cloudwatch describe-alarms --alarm-name-prefix "$ALARM_PREFIX" --query 'MetricAlarms[0].AlarmName' --output text 2>>"$WORK/err")
case "$ALARM" in '' | None) die "no alarm named $ALARM_PREFIX... in $ENVNAME's stack" ;; esac
BEFORE_LINE=$(aws cloudwatch describe-alarms --alarm-names "$ALARM" --query 'MetricAlarms[0].[StateValue,StateTransitionedTimestamp]' --output text 2>>"$WORK/err")
read -r BEFORE SINCE <<<"$BEFORE_LINE"
echo "the alarm: $ALARM, now ${BEFORE:-unread} (since ${SINCE:-unread})"
case "${BEFORE:-}" in
  ALARM) die "the alarm is already in ALARM (since $SINCE), so a new line could not change it: it turns OK by itself some 15 to 20 minutes after the last such line; run again once it reads OK" ;;
  OK | INSUFFICIENT_DATA) ;;
  *) die "the alarm's state could not be read ('${BEFORE:-}')" ;;
esac

step "one test line, in a log stream of its own in $GROUP"
STREAM=$WHICH-test-$(date '+%Y%m%d-%H%M%S')
NOW_MS=$(($(date +%s) * 1000))
jq -n --argjson t "$NOW_MS" --arg m "$TEST_LINE" '[{timestamp: $t, message: $m}]' >"$WORK/events.json" || die "cannot write the test line"
aws logs create-log-stream --log-group-name "$GROUP" --log-stream-name "$STREAM" || die "the log stream could not be made (see the lines above)"
echo "the test line: $TEST_LINE"
# the alarm's history is read from this second on (UTC, the CLI's ISO 8601 form): a change before it is not this line's
FIRED_AT=$(date -u '+%Y-%m-%dT%H:%M:%SZ')
aws logs put-log-events --log-group-name "$GROUP" --log-stream-name "$STREAM" --log-events "file://$WORK/events.json" ||
  die "the test line could not be written (see the lines above)"
echo "written at $(date '+%H:%M:%S') (the alarm's history read from $FIRED_AT)"

step "waiting for the alarm to change to ALARM"
START=$(date +%s)
DEADLINE=$((START + LIMIT))
echo "waiting at most $((LIMIT / 60)) minutes, until $(date -r "$DEADLINE" '+%H:%M:%S'); a line every $TICK seconds"
UNREAD=0
STATE=''
while :; do
  STATE=$(aws cloudwatch describe-alarms --alarm-names "$ALARM" --query 'MetricAlarms[0].StateValue' --output text \
    --cli-connect-timeout 10 --cli-read-timeout 20 2>>"$WORK/err") || STATE=''
  if RAISED=$(raised_since "$FIRED_AT"); then
    SEEN="its changes to ALARM since the line: $(grep -c . <<<"$RAISED" || true)"
  else
    RAISED=''
    UNREAD=$((UNREAD + 1))
    SEEN="its history unread (the call failed)"
  fi
  echo "$(date '+%H:%M:%S') the alarm is ${STATE:-unread}; $SEEN"
  if [ -n "$RAISED" ]; then
    echo "the change: $(head -n 1 <<<"$RAISED")"
    echo "== verdict: green: the alarm changed to ALARM after the test line; its message should be in the watch's Slack channel now, and an OK one some 15 to 20 minutes later"
    exit 0
  fi
  [ "$(date +%s)" -lt "$DEADLINE" ] || break
  sleep "$TICK"
done
if [ "$UNREAD" -gt 0 ]; then
  echo "== verdict: red: no change to ALARM was read within $((LIMIT / 60)) minutes of the test line, and the alarm's history could not be read on $UNREAD of the checks: the alarm may have changed unseen (now ${STATE:-unread})"
else
  echo "== verdict: red: the alarm did not change to ALARM within $((LIMIT / 60)) minutes of the test line (now ${STATE:-unread})"
fi
exit 1
