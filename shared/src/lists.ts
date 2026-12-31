import { z } from 'zod';
import { sameValue } from './equal';
import { extraInputSchema, extraSchema } from './extra';
import { type Numbering } from './fields';
import { idSchema } from './ids';
import { importRefusedSchema } from './import';
import { ADDRESS_MAX, bothOrNeither, POINT_RULE, pointFields, pointOf } from './point';
import { type RecordKind, schemaVersionSchema, storedRecordOf } from './schema-forms';
import { nameSchema } from './records';
import { codeSchema, employeeCodeIsValid, normaliseEmployeeCode } from './staff';
import { storedOf } from './stored';
import { copyMovedSchema, copyReplyOf, recordDocOf, storedListOf, tagSchema } from './wire';

/** The forms a customer has had, oldest first (`schema-forms.ts`, `kinds.ts`). */
export const CUSTOMER_KIND: RecordKind = {
  forms: [
    { version: '20261214-1432-7f3a', migrate: null },
    // A customer and each place of their book may hold a point, and the customer their usual place: a page of
    // before skips such a place and would drop it on a save, or keep an old point beside a new address.
    { version: '20261228-1505-2b90', migrate: null },
  ],
};
/** The forms a product has had. A change of its `code`, `name`, `unit` or `price` is a change of the
 * orders' and the requests' forms too: a line holds the product's values as at the order. */
export const PRODUCT_KIND: RecordKind = {
  forms: [
    { version: '20261214-1433-b2c1', migrate: null },
    // A price is optional: a company may run with none (`config.prices`). Nothing stored changes.
    { version: '20261220-1612-9c3e', migrate: null },
  ],
};

/** The customers and the products the company sells to and sells: what the BFF reasons about is
 * typed, the rest (a phone, an address, a note) is in `extra`. A code is the employee's rule,
 * reused: 2 to 20 of A to Z, digits and hyphens, in capitals, unique in its list. */
export const customerSchema = z.strictObject({
  id: idSchema,
  code: codeSchema,
  name: nameSchema,
  extra: extraSchema,
  /** The form of this record, stamped when it is written (`schema-forms.ts`). */
  schemaVersion: schemaVersionSchema.optional(),
});
export type Customer = z.infer<typeof customerSchema>;

/** The most delivery addresses a customer's book holds besides the main one. */
export const ADDRESSES_MAX = 10;

/** The country part of a Google domain: `com`, a two-letter country (`de`), or `com`/`co` and a country (`com.vn`, `co.uk`). */
const GOOGLE_COUNTRY = '(?:com|[a-z]{2}|com?\\.[a-z]{2})';
const MAPS_HOST = new RegExp(`^maps\\.google\\.${GOOGLE_COUNTRY}$`);
const GOOGLE_HOST = new RegExp(`^(?:www\\.)?google\\.${GOOGLE_COUNTRY}$`);

/** Whether `url` is a Google Maps link: `https:` on `maps.app.goo.gl`, `goo.gl/maps`, `maps.google.<country>`, or
 * `google.<country>` (with or without `www.`) under `/maps`, at most `ADDRESS_MAX` characters. A host that only starts
 * like one (`maps.google.com.evil`) is refused. */
export const mapUrlIsValid = (url: string) => {
  if (url.length > ADDRESS_MAX) return false;
  const parsed = URL.canParse(url) ? new URL(url) : null;
  if (parsed?.protocol !== 'https:') return false;
  const { hostname: host, pathname: path } = parsed;
  const underMaps = path === '/maps' || path.startsWith('/maps/');
  return (
    host === 'maps.app.goo.gl' ||
    (host === 'goo.gl' && underMaps) ||
    MAPS_HOST.test(host) ||
    (GOOGLE_HOST.test(host) && underMaps)
  );
};

/** One delivery address of a customer's book: an id made on the page, the address and, where it has them, its map link
 * and its point. */
export const deliveryPlaceSchema = z
  .strictObject({
    id: idSchema,
    address: z.string().trim().min(1).max(ADDRESS_MAX),
    mapUrl: z.string().refine(mapUrlIsValid, 'a Google Maps link').optional(),
    ...pointFields,
  })
  .refine(bothOrNeither, POINT_RULE);
export type DeliveryPlace = z.infer<typeof deliveryPlaceSchema>;

/** A customer's addresses, the main one first (`extra.address`, with `extra.mapUrl`, `extra.lat` and `extra.lng`), then
 * its book (`extra.addresses`), a malformed entry skipped; a point that does not read is none, its address kept. */
export const customerPlaces = (customer: {
  extra: Record<string, unknown>;
}): { address: string; mapUrl?: string; lat?: number; lng?: number; id?: string }[] => {
  const { address, mapUrl, addresses } = customer.extra;
  const main =
    typeof address === 'string' && address.trim() !== ''
      ? [
          {
            address: address.trim(),
            ...(typeof mapUrl === 'string' && mapUrl ? { mapUrl } : {}),
            ...pointOf(customer.extra),
          },
        ]
      : [];
  const book = Array.isArray(addresses)
    ? addresses.flatMap((entry: unknown) => {
        const { lat, lng, ...rest } = Object(entry) as Record<string, unknown>;
        const read = deliveryPlaceSchema.safeParse(rest);
        return read.success ? [{ ...read.data, ...pointOf({ lat, lng }) }] : [];
      })
    : [];
  return [...main, ...book.slice(0, ADDRESSES_MAX)];
};

/** The entry of a customer's book that `extra.usualPlace` names (their usual delivery address); none where it names
 * none. The main address has no id and is never one. Read it only where `keepsUsualPlaces`. */
export const usualPlaceOf = (customer: { extra: Record<string, unknown> }) => {
  const { usualPlace } = customer.extra;
  return typeof usualPlace === 'string'
    ? customerPlaces(customer).find((place) => place.id === usualPlace)
    : undefined;
};

/** The most a unit is: a bag, a tonne, a thousand bricks. */
export const UNIT_MAX = 20;
/** A price in whole đồng, above zero and no more than 10¹². None is none, never 0. */
export const PRICE_MAX = 10 ** 12;
export const unitSchema = z.string().trim().min(1).max(UNIT_MAX);
export const priceSchema = z.number().int().min(1).max(PRICE_MAX);

export const productSchema = z.strictObject({
  id: idSchema,
  code: codeSchema,
  name: nameSchema,
  unit: unitSchema,
  /** None where the company holds no price for it. */
  price: priceSchema.optional(),
  /** Whether its stock is kept (Quản lý tồn kho): what the tick says is whether its two figures are shown and
   * counted; they are kept for every product an order names, ticked or not (`stock.ts`). */
  stocked: z.boolean(),
  extra: extraSchema,
  schemaVersion: schemaVersionSchema.optional(),
});
export type Product = z.infer<typeof productSchema>;

/** What an add or a save answers: the record as it is now, and how the write moved its list. */
const savedOf = <T extends z.ZodType>(record: T) =>
  recordDocOf(record).extend({ copy: copyMovedSchema });

/** The customers and the products as they are stored, each a list whole (`storedListOf`): the copy a
 * browser keeps is the same shape, untouched. */
const customerRecord = storedRecordOf(CUSTOMER_KIND, customerSchema);
export const customerDocSchema = recordDocOf(customerRecord);
export type CustomerDoc = z.infer<typeof customerDocSchema>;
export const storedCustomersSchema = storedOf(storedListOf(customerDocSchema));
export type StoredCustomers = z.infer<typeof storedCustomersSchema>;
export const savedCustomerSchema = savedOf(customerRecord);
export type SavedCustomer = z.infer<typeof savedCustomerSchema>;

const productRecord = storedRecordOf(PRODUCT_KIND, productSchema);
export const productDocSchema = recordDocOf(productRecord);
export type ProductDoc = z.infer<typeof productDocSchema>;
export const storedProductsSchema = storedOf(storedListOf(productDocSchema));
export type StoredProducts = z.infer<typeof storedProductsSchema>;
export const savedProductSchema = savedOf(productRecord);
export type SavedProduct = z.infer<typeof savedProductSchema>;

/** What a delete answers: how it moved the list the record was in. */
export const deletedRecordSchema = z.strictObject({ copy: copyMovedSchema });
export type DeletedRecord = z.infer<typeof deletedRecordSchema>;

/** A code as typed, in any case. */
const typedCode = z.string().refine(employeeCodeIsValid, 'a code');

/** Saving a customer over the version read: the name and `extra`, each required since a save
 * replaces `extra` whole. The code may be left out, and then it stays; typed, in any case, it is the
 * record's new one. */
export const saveCustomerRequestSchema = z.strictObject({
  version: tagSchema,
  code: typedCode.optional(),
  name: nameSchema,
  extra: extraInputSchema,
});
export type SaveCustomerRequest = z.infer<typeof saveCustomerRequestSchema>;

/** Each list's copy: the list as it is stored, for whoever it is sent to (`COPY_RIGHTS`). */
export const customersCopySchema = copyReplyOf(storedCustomersSchema);
export type CustomersCopy = z.infer<typeof customersCopySchema>;
export const productsCopySchema = copyReplyOf(storedProductsSchema);
export type ProductsCopy = z.infer<typeof productsCopySchema>;

/** Saving a product over the version read: every value a person may correct, each required since
 * a save replaces `extra` whole. The code may be left out, and then it stays. */
export const saveProductRequestSchema = z.strictObject({
  version: tagSchema,
  code: typedCode.optional(),
  name: nameSchema,
  unit: unitSchema,
  price: priceSchema.optional(),
  stocked: z.boolean(),
  extra: extraInputSchema,
});
export type SaveProductRequest = z.infer<typeof saveProductRequestSchema>;

/** How a code is made when an add leaves it out: `KH-001`, `SP-001`, more digits when they run out. */
export const CUSTOMER_NUMBERING: Numbering = { prefix: 'KH-', digits: 3 };
export const PRODUCT_NUMBERING: Numbering = { prefix: 'SP-', digits: 3 };

const customerRow = { name: nameSchema, extra: extraInputSchema };
const productRow = {
  name: nameSchema,
  unit: unitSchema,
  price: priceSchema.optional(),
  stocked: z.boolean(),
  extra: extraInputSchema,
};

/** An add by hand: the code may be left out, and the server makes one. The `id` is the page's own, made
 * once as its form opens: the same one sent again is the same add, pressed again after its answer was
 * lost. Left out, the server makes it, and a press again is a second record. */
export const addCustomerRequestSchema = z.strictObject({
  id: idSchema.optional(),
  code: typedCode.optional(),
  ...customerRow,
});
export type AddCustomerRequest = z.infer<typeof addCustomerRequestSchema>;
export const addProductRequestSchema = z.strictObject({
  id: idSchema.optional(),
  code: typedCode.optional(),
  ...productRow,
});
export type AddProductRequest = z.infer<typeof addProductRequestSchema>;

/** A row of the Excel import: the code stays required, so that no file can double a list. */
export const importCustomerRowSchema = z.strictObject({ code: typedCode, ...customerRow });
export const importProductRowSchema = z.strictObject({ code: typedCode, ...productRow });
export type ImportCustomerRow = z.infer<typeof importCustomerRowSchema>;
export type ImportProductRow = z.infer<typeof importProductRowSchema>;

/** One result for each row sent, in the order sent: the record added, or why it was not, as the
 * staff import's results are. Both lists' imports use it, each with its own record. */
export const importReplyOf = <T extends z.ZodType>(record: T) =>
  z.strictObject({
    results: z.array(
      z.discriminatedUnion('kind', [
        z.strictObject({ kind: z.literal('added'), record }),
        importRefusedSchema,
      ]),
    ),
  });
export const importCustomersReplySchema = importReplyOf(customerSchema);
export type ImportCustomersReply = z.infer<typeof importCustomersReplySchema>;
export const importProductsReplySchema = importReplyOf(productSchema);
export type ImportProductsReply = z.infer<typeof importProductsReplySchema>;

/** Whether a customer holds what an add sent: the code only where one was typed, the name and `extra`.
 * What the server made (a code left out) is never compared. */
export const customerAddedAs = (row: AddCustomerRequest, record: Customer) =>
  (row.code === undefined || normaliseEmployeeCode(row.code) === record.code) &&
  row.name === record.name &&
  sameValue(row.extra, record.extra);

/** Whether a product holds what an add sent: the code only where one was typed, and every value. */
export const productAddedAs = (row: AddProductRequest, record: Product) =>
  (row.code === undefined || normaliseEmployeeCode(row.code) === record.code) &&
  row.name === record.name &&
  row.unit === record.unit &&
  row.price === record.price &&
  row.stocked === record.stocked &&
  sameValue(row.extra, record.extra);
