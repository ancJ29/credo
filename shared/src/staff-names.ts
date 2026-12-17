import { z } from 'zod';
import { idSchema } from './ids';
import { IMPORT_CALL_ROWS } from './import';
import { nameSchema } from './records';
import { ROUTES } from './wire';

/** The quick naming's route, under the employees. */
export const STAFF_NAMES_ROUTE = `${ROUTES.employees}/names`;

/** The most people one call names. */
export const STAFF_NAMES_MAX = IMPORT_CALL_ROWS;

/** Naming many people at once: a name for each person, one person once. */
export const nameStaffRequestSchema = z.strictObject({
  names: z
    .array(z.strictObject({ id: idSchema, name: nameSchema }))
    .min(1)
    .max(STAFF_NAMES_MAX)
    .refine((names) => new Set(names.map(({ id }) => id)).size === names.length, 'a person once'),
});
export type NameStaffRequest = z.infer<typeof nameStaffRequestSchema>;

/** What became of the call: how many people hold the name sent (named now, or already by it), and how
 * many were left as they are (named by somebody else meanwhile, or deleted). */
export const nameStaffReplySchema = z.strictObject({
  named: z.number().int().min(0),
  skipped: z.number().int().min(0),
});
export type NameStaffReply = z.infer<typeof nameStaffReplySchema>;
