import { z } from 'zod';
import { lineSchema, runnableLineSchema } from './line';
import { ROUTES, tagSchema } from './wire';

// A company's order and delivery steps as one line: a part of its settings record at a version of its own,
// set by its root or by credo's operator.

/** The route of a client's line, by the client's code: the operator's alone. */
export const clientFlowRoute = (code: string) => `${ROUTES.operatorClients}/${code}/flow`;

/** The route of a client's lists of who presses each step, by the client's code: the operator's alone. */
export const clientPressesRoute = (code: string) => `${clientFlowRoute(code)}/presses`;

/** The company's whole line (credo's default where it saved none) and the version it was read at: `null`
 * for a company that saved none. */
export const clientFlowReplySchema = z.strictObject({
  line: lineSchema,
  version: z.string().nullable(),
  /** Why the check refuses the line held, where it does: the line is then given as it is held. */
  problem: z.string().optional(),
});
export type ClientFlowReply = z.infer<typeof clientFlowReplySchema>;

/** Saving the line over the version read, `null` where none was saved yet. */
export const saveClientFlowRequestSchema = z.strictObject({
  line: runnableLineSchema,
  version: tagSchema.nullable(),
});
export type SaveClientFlowRequest = z.input<typeof saveClientFlowRequestSchema>;
