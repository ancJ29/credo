import {
  type FlowConfig,
  type FlowRecord,
  mayPass,
  mayPress,
  type Press,
  type Presses,
} from '@credo/shared';
import { forbidden } from '../errors';
import type { Who } from '../routes/request';

/** Why a press may go to the flow engine: the step's list or the right was asked, the driver presses their
 * own delivery, or the press moves no step a list could name. `flowAct` takes one, and this file alone makes
 * one, so a route that forgets to ask does not compile. */
class Asked {
  declare private readonly made: true;
  constructor(readonly by: 'asked' | 'ownDriver' | 'byItself') {}
}
export type { Asked };

type Rules = { flow: FlowConfig; presses: Presses | undefined };

/** A press that may take an order past steps, so it is asked twice: the steps it asks, then on the record
 * those it passes (`mustBegin`). A note's move is one: a rule takes its order along. */
type Passing = Extract<Press, { press: 'confirm' | 'send' | 'outside' | 'move' }>;

/** Whether this person may make this press under the company's statuses and lists (`mayPress`), else a 403.
 * Asked once the body is read, since the body says which step. */
export function mustPress(
  who: Who,
  { flow, presses }: Rules,
  press: Exclude<Press, Passing>,
): Asked {
  if (!mayPress(presses, flow, who, press)) throw forbidden();
  return new Asked('asked');
}

/** The first question of a press that may pass steps, before the record is read: the steps it asks. It
 * answers the second, asked on the order at the version read and before the engine, of the steps the press
 * takes it past (`mayPass`), told the note too where a note is moved; only that one gives what `flowAct`
 * takes. No record: the press was made on another version, which its route answers, or nothing is to ask. */
export function mustBegin(who: Who, { flow, presses }: Rules, press: Passing) {
  if (!mayPress(presses, flow, who, press)) throw forbidden();
  return (at: FlowRecord | undefined, note?: FlowRecord): Asked => {
    if (!mayPass(presses, flow, who, press, at, note)) throw forbidden();
    return new Asked('asked');
  };
}

/** A driver's own press on their own delivery: no list is asked. */
export const ownDriver = () => new Asked('ownDriver');

/** A change that is no step's press (a correction, a return, goods received back, a day closed): it keeps
 * the right its route asks. */
export const byItself = () => new Asked('byItself');
