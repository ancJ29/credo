import { z } from 'zod';
import { checkFlow, flowConfigSchema } from './flow-config';
import { FLOW_KINDS } from './kinds';
import { ROUTES, tagSchema } from './wire';

// A company's own statuses, moves and rules: a part of its settings record at a version of its own, set
// by credo's operator through the company's settings file.

/** The route of a client's flow, by the client's code: the operator's alone. */
export const clientFlowRoute = (code: string) => `${ROUTES.operatorClients}/${code}/flow`;

/** The route of a client's lists of who presses each step, by the client's code: the operator's alone. */
export const clientPressesRoute = (code: string) => `${clientFlowRoute(code)}/presses`;

/** The company's whole config (the default where it saved none) and the version it was read at: `null`
 * for a company that saved none. */
export const clientFlowReplySchema = z.strictObject({
  flow: flowConfigSchema,
  version: z.string().nullable(),
  /** Why the check refuses the config held, where it does: the config is then given as it is held. */
  problem: z.string().optional(),
});
export type ClientFlowReply = z.infer<typeof clientFlowReplySchema>;

/** A config the kinds can run, or the reason the check refuses it and where. */
const runnable = flowConfigSchema.superRefine((flow, ctx) => {
  const checked = checkFlow(FLOW_KINDS, flow);
  if ('problem' in checked) {
    ctx.addIssue({ code: 'custom', message: `${checked.problem} at ${checked.at}` });
  }
});

/** Saving the config over the version read, `null` where none was saved yet. */
export const saveClientFlowRequestSchema = z.strictObject({
  flow: runnable,
  version: tagSchema.nullable(),
});
export type SaveClientFlowRequest = z.input<typeof saveClientFlowRequestSchema>;
