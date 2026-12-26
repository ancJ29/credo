import { z } from 'zod';
import { customFieldsSchema } from './fields';
import { lineSchema } from './line';
import { pressesSchema } from './presses';
import { storedOf } from './stored';
import { copyReplyOf, tagSchema } from './wire';

// The company's own fields of its lists, as its root sets them: a part of the settings record of its
// own for each list, so a save of one page never refuses another's, and a copy that carries the
// definitions of every list to whoever signs in. The values are in each record's `extra`.

/** The lists and the kinds of transaction that have a setup of their own fields: each is also a group of the
 * root's Settings. */
export const SETUP_LISTS = ['customers', 'products', 'orders', 'deliveries'] as const;
export type SetupList = (typeof SETUP_LISTS)[number];

/** One list's setup: the own fields of its records. */
export const listSetupSchema = z.strictObject({ customFields: customFieldsSchema });
export type ListSetup = z.infer<typeof listSetupSchema>;

/** A company that has saved none has no field. */
export const NO_LIST_SETUP: ListSetup = { customFields: [] };

/** A list's setup with the tag it was read at: `''` for a company that has never saved one. */
export const listSetupDocSchema = z.strictObject({ setup: listSetupSchema, version: z.string() });
export type ListSetupDoc = z.infer<typeof listSetupDocSchema>;

/** Saving a list's setup over the tag read (`''` for none saved yet): the fields replace the stored
 * ones whole. */
export const saveListSetupRequestSchema = z.strictObject({
  setup: listSetupSchema,
  version: tagSchema.or(z.literal('')),
});
export type SaveListSetupRequest = z.infer<typeof saveListSetupRequestSchema>;

/** The own fields of each list, as everybody who signs in gets them: the one small copy `list-fields`,
 * kept apart from the lists so that a new field does not send a list again, and from `GET /api/config`,
 * which anyone may read. */
export const listFieldsDataSchema = z.strictObject({
  customers: customFieldsSchema,
  products: customFieldsSchema,
  /** An order's own fields; sent only where there is one, so a company with none reads what it always did. */
  orders: customFieldsSchema.optional(),
  /** A delivery note's own fields, sent as the orders' are. */
  deliveries: customFieldsSchema.optional(),
  /** The company's own line of steps, where it has saved one: a page reads none as the default. */
  line: lineSchema.optional(),
  /** Who presses each step, where the company limits any; of those left out of a department, the reader alone. */
  presses: pressesSchema.optional(),
});
export type ListFieldsData = z.infer<typeof listFieldsDataSchema>;
/** The copy's data as a browser reads it back: tolerant, as every stored shape is. */
export const storedListFieldsSchema = storedOf(listFieldsDataSchema);
export const listFieldsCopySchema = copyReplyOf(storedListFieldsSchema);
export type ListFieldsCopy = z.infer<typeof listFieldsCopySchema>;
