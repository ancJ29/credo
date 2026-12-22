import { z } from 'zod';
import { numberingSchema } from './fields';
import { ORDER_NUMBERING, REQUEST_NUMBERING } from './orders';
import { ROUTES, tagSchema } from './wire';

// How an order's and a delivery request's code is made, as the company's root sets it: a part of the
// settings record of its own for each kind, so a save of one page never refuses the other's. The date
// is always in the code and the number starts again at 1 each day; the root sets the prefix and the
// digits of the day's number.

/** The kinds of record whose code the root sets: each is also a group of the root's Settings. */
export const DOCUMENT_SETUPS = ['orders', 'deliveries'] as const;
export type DocumentSetupKind = (typeof DOCUMENT_SETUPS)[number];

/** What a refused save marks in its `details` where the prefix is the other kind's: a code of an order and
 * of a request would then read the same. */
export const PREFIX_TAKEN = 'prefix-taken';

/** One kind's setup: how its code is numbered (the staff's rule: a prefix of up to 10 capitals, digits
 * or hyphens, and 1 to 8 digits). */
export const documentSetupSchema = z.strictObject({ numbering: numberingSchema });
export type DocumentSetup = z.infer<typeof documentSetupSchema>;

/** What a company that has saved none has: `DH-` and `GH-`, three digits. */
export const NO_DOCUMENT_SETUPS: Record<DocumentSetupKind, DocumentSetup> = {
  orders: { numbering: ORDER_NUMBERING },
  deliveries: { numbering: REQUEST_NUMBERING },
};

/** A kind's setup with the tag it was read at: `''` for a company that has never saved one. */
export const documentSetupDocSchema = z.strictObject({
  setup: documentSetupSchema,
  version: z.string(),
});
export type DocumentSetupDoc = z.infer<typeof documentSetupDocSchema>;

/** Saving a kind's setup over the tag read (`''` for none saved yet). */
export const saveDocumentSetupRequestSchema = z.strictObject({
  setup: documentSetupSchema,
  version: tagSchema.or(z.literal('')),
});
export type SaveDocumentSetupRequest = z.infer<typeof saveDocumentSetupRequestSchema>;

/** The route of a client's order code format, by the client's code: the operator's alone, in the root's place. Its reply is a `documentSetupDocSchema`, a save's body a `saveDocumentSetupRequestSchema`. */
export const clientOrderSetupRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/order-setup`;

/** The route of a client's delivery request code format, as `clientOrderSetupRoute`'s. */
export const clientDeliverySetupRoute = (code: string) =>
  `${ROUTES.operatorClients}/${code}/delivery-setup`;
