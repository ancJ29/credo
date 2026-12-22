import { z } from 'zod';
import { SHOWN_GROUPS, settingsShownSchema, type ShownGroup } from './config';
import { ROUTES, tagSchema } from './wire';

// The groups of its Settings a company is shown, as credo's operator chooses them: a part of the
// company's settings record at a version of its own, so the root's save of the settings and the
// operator's of the groups never meet a false conflict.

/** The route of a client's groups shown, by the client's code: the operator's alone. */
export const clientSettingsShownRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/settings-shown`;

/** The groups a company is shown and the tag they were read at: `null` for a company with no record,
 * which is shown all of them. */
export const clientSettingsShownReplySchema = z.strictObject({
  shown: settingsShownSchema,
  version: z.string().nullable(),
});
export type ClientSettingsShownReply = z.infer<typeof clientSettingsShownReplySchema>;

/** Saving the ticks it names over the tag read, `null` where none were saved yet: a section it leaves out
 * keeps its tick, so a page left open across a release does not close the sections it never showed. */
export const saveClientSettingsShownRequestSchema = z.strictObject({
  shown: z.strictObject(
    Object.fromEntries(SHOWN_GROUPS.map((group) => [group, z.boolean().optional()])) as Record<
      ShownGroup,
      z.ZodOptional<z.ZodBoolean>
    >,
  ),
  version: tagSchema.nullable(),
});
export type SaveClientSettingsShownRequest = z.input<typeof saveClientSettingsShownRequestSchema>;
