import { mayPress, type FlowConfig, type Press, type Presses } from '@credo/shared';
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

/** Whether this person may make this press under the company's statuses and lists (`mayPress`), else a 403.
 * Asked once the body is read, since the body says which step. */
export function mustPress(
  who: Who,
  { flow, presses }: { flow: FlowConfig; presses: Presses | undefined },
  press: Press,
): Asked {
  if (!mayPress(presses, flow, who, press)) throw forbidden();
  return new Asked('asked');
}

/** A driver's own press on their own delivery: no list is asked. */
export const ownDriver = () => new Asked('ownDriver');

/** A change that is no step's press (a correction, a return, goods received back, a day closed): it keeps
 * the right its route asks. */
export const byItself = () => new Asked('byItself');
