// Types alone from the package: the setup's stand-in for it loads this file.
import type { FlowConfig } from '@credo/shared';

/** What a test has the company's line run in its place (`tests/setup.ts`): the pages and the fake still draw what
 * no line can say (a confirm that gives, a button's colour of its own, a step a rule alone reaches). */
export const bare: { change: ((flow: FlowConfig) => FlowConfig) | undefined } = {
  change: undefined,
};

/** The company runs its line's config as `change` leaves it, until the test ends. */
export const runsAs = (change: (flow: FlowConfig) => FlowConfig) => {
  bare.change = change;
};
