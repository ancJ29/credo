import { z } from 'zod';
import { settingsShownSchema } from './config';
import { ROUTES, tagSchema } from './wire';

// The groups of its Settings a company is shown, as credo's operator chooses them: its own record a
// company, so the root's save of the settings and the operator's of the groups never meet a false
// conflict.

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

/** Saving the groups over the tag read, `null` where none were saved yet. */
export const saveClientSettingsShownRequestSchema = z.strictObject({
  shown: settingsShownSchema,
  version: tagSchema.nullable(),
});
export type SaveClientSettingsShownRequest = z.input<typeof saveClientSettingsShownRequestSchema>;

/** A save over newer groups: the groups as they are now. */
export const clientSettingsShownConflictSchema = z.strictObject({
  error: z.string(),
  current: clientSettingsShownReplySchema,
});
