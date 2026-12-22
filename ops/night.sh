#!/usr/bin/env bash
# ops/night.sh <env> stop|start
# Ridge asleep from 22:00 to 9:00 by one command each way (docs/plans/2026-11-18-ridge-night-stop.md). The box stops itself
# at 22:00 (night-stop.timer) and AWS starts it at 9:00 (the stack's start schedule); these two do the same at any hour,
# and the deploy job's first act on the box is `start`, so a push that finds the box asleep wakes it before it releases.
#   stop:  the proof first, over the tunnel (ops/night-stop.sh, sent from here, so it works before any release ships it):
#          c-storage's last write against the newest object of the box's copy in the bucket; the box powers off only when the
#          copy holds the last write, and this run reads the box stopped. A refused proof ends red, the box running.
#          The last line says what starts the box again: the stack's schedule at 9:00 when its NightStop output reads on, and when it
#          does not (off, or a stack made before the parameter) that nothing does: only `ops/night.sh <env> start`.
#   start: a stopped box is started and this run waits for c-storage's /health; a running box gets no start call.
# Every box of the stack (the home box, then each box added) in turn. On any environment: real_ok. `start` works anywhere. On an
# environment that may hold real data `stop` is refused, box by box, while that box's records hold a company, one being deleted or a
# waiting sign-up (lib.sh's store_holdings, read on the box, no key leaving it), so a real company is never put to sleep by it;
# an empty store (production before its first client) is stopped, and its box is the parked one. Ridge is stopped as before.
# The stack's alarm on the box reads a stopped box as down: one message to the stack's channel at the stop and one at the start.
# While the box sleeps the BFF answers 503 and the app shows its unavailable screen (nothing here changes a screen).
# Run from a worktree whose ops/ is origin/main's. Expected length: stop about 2 minutes, start about 2 to 3 minutes.
# NIGHT_TRIES and NIGHT_PAUSE (the waits for the tunnel and /health after a start) are the tests'.
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

usage() {
  echo "usage: ops/night.sh <env> stop|start" >&2
  exit 2
}
[ $# -eq 2 ] || usage
ENVNAME=$1
ACTION=$2
case $ACTION in
  stop) STEPS=4 ;;
  start) STEPS=3 ;;
  *) usage ;;
esac
TRIES=${NIGHT_TRIES:-30}
PAUSE=${NIGHT_PAUSE:-10}

log_start night "$ENVNAME"
mkwork

step "the environment, main synced"
real_ok "$ENVNAME" "start is anywhere; stop is refused on a box whose records hold a company or a waiting sign-up"
main_synced

step "the stack, and each box's state"
stack_load "$ENVNAME"
[ -n "$STACK_JSON" ] || die "stack $ENVNAME does not exist: ops/stack.sh env $ENVNAME"
boxes=(home)
while IFS= read -r other; do
  if [ -n "$other" ]; then boxes+=("$other"); fi
done <<<"$(stack_boxes)"
# box_state <name> → the box's state in EC2 (running, stopped, stopping, pending, ...)
box_state() {
  BOX_NAME=$1
  aws ec2 describe-instances --instance-ids "$(box_out BoxId)" --query 'Reservations[0].Instances[0].State.Name' --output text
}
for name in "${boxes[@]}"; do
  state=$(box_state "$name")
  echo "box $name: $state"
done

if [ "$ACTION" = stop ]; then
  step "the proof on each running box, then the power-off"
  proved=()
  for name in "${boxes[@]}"; do
    state=$(box_state "$name")
    if [ "$state" != running ]; then
      echo "box $name: $state, so there is nothing to stop"
      continue
    fi
    box_open "$ENVNAME" "" "$name" || die "box $name does not answer through the endpoint"
    if [ "$REAL" = 1 ]; then
      held=$(store_holdings) || {
        box_close
        red "box $name was not stopped: its records could not be read, so a company's cannot be ruled out"
        continue
      }
      if [ "$held" != none ]; then
        box_close
        red "box $name was not stopped: its records hold ${held#holds: }, and a box with a company's records is never put to sleep by this script"
        continue
      fi
      ok "box $name's records hold no company and no waiting sign-up"
    fi
    rc=0
    out=$(box sudo bash -s <"$OPS_DIR/night-stop.sh" 2>&1) || rc=$?
    printf '%s\n' "$out"
    box_close
    # The box's own power-off drops the connection (ssh ends 255 then), so the proof's own line is what is read.
    line=$(grep '^night-stop: ' <<<"$out" | tail -n 1 || true)
    case $line in
      "night-stop: proved: "*)
        ok "box $name: ${line#night-stop: }"
        proved+=("$name")
        ;;
      *) red "box $name did not stop, and is still running: ${line:-the proof said nothing (exit $rc)}" ;;
    esac
  done
  step "each proved box reads stopped"
  for name in ${proved[@]+"${proved[@]}"}; do
    BOX_NAME=$name
    aws ec2 wait instance-stopped --instance-ids "$(box_out BoxId)" || red "box $name did not read stopped"
    expect "box $name's state" stopped "$(box_state "$name")"
  done
  if [ "$(out NightStop)" = on ]; then
    echo "the way back: ops/night.sh $ENVNAME start, or the stack's schedule at 9:00 (+07), starts it; the app shows its unavailable screen meanwhile"
  else
    echo "the way back: nothing starts it (the stack's night is off, so no schedule at 9:00): ops/night.sh $ENVNAME start; the app shows its unavailable screen meanwhile"
  fi
  if [ "$REAL" = 1 ] && [ "${#proved[@]}" -gt 0 ]; then
    echo "the stack's box alarm reads a stopped box as down: one message in the environment's channel now, and one when it is started again"
  fi
else
  step "each stopped box started, and c-storage answering"
  for name in "${boxes[@]}"; do
    BOX_NAME=$name
    id=$(box_out BoxId)
    state=$(box_state "$name")
    case $state in
      running)
        ok "box $name is running: no start call made"
        continue
        ;;
      stopping)
        echo "box $name is stopping: waiting for it to stop before it is started"
        aws ec2 wait instance-stopped --instance-ids "$id" || die "box $name did not finish stopping"
        state=stopped
        ;;
    esac
    if [ "$state" = stopped ]; then
      aws ec2 start-instances --instance-ids "$id" --query 'StartingInstances[0].CurrentState.Name' --output text >/dev/null || die "box $name could not be started"
    fi
    aws ec2 wait instance-running --instance-ids "$id" || die "box $name did not reach running"
    up=0
    for _ in $(seq 1 "$TRIES"); do
      if box_open "$ENVNAME" "" "$name" 2>/dev/null; then
        up=1
        break
      fi
      echo "box $name does not answer through the endpoint yet; trying again in ${PAUSE}s"
      sleep "$PAUSE"
    done
    [ "$up" = 1 ] || die "box $name did not answer through the endpoint after its start"
    healthy=0
    for _ in $(seq 1 "$TRIES"); do
      body=$(box curl -fsS -m 5 "http://$BOX_LISTEN_ADDR:$BOX_PORT/health" 2>/dev/null || true)
      if [ -n "$(build_of "$body")" ]; then
        healthy=1
        break
      fi
      echo "box $name: c-storage does not answer yet; trying again in ${PAUSE}s"
      sleep "$PAUSE"
    done
    box_close
    [ "$healthy" = 1 ] || die "box $name is running, c-storage did not answer /health in time"
    ok "box $name started; c-storage answers, naming $(build_of "$body")"
  done
fi
verdict
