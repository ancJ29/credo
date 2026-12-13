import { z } from 'zod';
import { extraInputSchema, extraSchema } from './extra';
import { type Numbering, numbersGivenSchema } from './fields';
import { idSchema } from './ids';
import { importRefusedSchema } from './import';
import { codeSchema, employeeCodeIsValid, nameSchema } from './staff';
import { copyMovedSchema, copyReplyOf, tagSchema } from './wire';

/** The customers and the products the company sells to and sells: what the BFF reasons about is
 * typed, the rest (a phone, an address, a note) is in `extra`. A code is the employee's rule,
 * reused: 2 to 20 of A to Z, digits and hyphens, in capitals, unique in its list. */
export const customerSchema = z.strictObject({
  id: idSchema,
  code: codeSchema,
  name: nameSchema,
  extra: extraSchema,
});
export type Customer = z.infer<typeof customerSchema>;

/** The most a unit is: a bag, a tonne, a thousand bricks. */
export const UNIT_MAX = 20;
/** A price in whole đồng, above zero and no more than 10¹². */
export const PRICE_MAX = 10 ** 12;
export const unitSchema = z.string().trim().min(1).max(UNIT_MAX);
export const priceSchema = z.number().int().min(1).max(PRICE_MAX);

export const productSchema = z.strictObject({
  id: idSchema,
  code: codeSchema,
  name: nameSchema,
  unit: unitSchema,
  price: priceSchema,
  /** Whether its stock is kept (Quản lý tồn kho): typed, since the stock piece's BFF relies on it. */
  stocked: z.boolean(),
  extra: extraSchema,
});
export type Product = z.infer<typeof productSchema>;

/** A record as its list keeps it: beside it `v`, its version, which a save or a delete is sent over.
 * The back end makes `v` anew at each save of the record, and no other record's save moves it. */
const docOf = <T extends z.ZodType>(record: T) => z.strictObject({ v: tagSchema, record });
/** A list stored whole, one record of the company's: its records in the order they were added (a
 * reader sorts for itself) and the last number given under each prefix of its codes. The copy a
 * browser keeps is this same shape, untouched. */
const storedListOf = <T extends z.ZodType>(doc: T) =>
  z.strictObject({ numbering: numbersGivenSchema.optional(), records: z.array(doc) });
/** What an add or a save answers: the record as it is now, and how the write moved its list. */
const savedOf = <T extends z.ZodType>(record: T) => docOf(record).extend({ copy: copyMovedSchema });

export const customerDocSchema = docOf(customerSchema);
export type CustomerDoc = z.infer<typeof customerDocSchema>;
export const storedCustomersSchema = storedListOf(customerDocSchema);
export type StoredCustomers = z.infer<typeof storedCustomersSchema>;
export const savedCustomerSchema = savedOf(customerSchema);
export type SavedCustomer = z.infer<typeof savedCustomerSchema>;

export const productDocSchema = docOf(productSchema);
export type ProductDoc = z.infer<typeof productDocSchema>;
export const storedProductsSchema = storedListOf(productDocSchema);
export type StoredProducts = z.infer<typeof storedProductsSchema>;
export const savedProductSchema = savedOf(productSchema);
export type SavedProduct = z.infer<typeof savedProductSchema>;

/** What a delete answers: how it moved the list the record was in. */
export const deletedRecordSchema = z.strictObject({ copy: copyMovedSchema });
export type DeletedRecord = z.infer<typeof deletedRecordSchema>;

/** Saving a customer over the version read: the name and `extra`, each required since a save
 * replaces `extra` whole. The code is not here: a new code is its own act. */
export const saveCustomerRequestSchema = z.strictObject({
  version: tagSchema,
  name: nameSchema,
  extra: extraInputSchema,
});
export type SaveCustomerRequest = z.infer<typeof saveCustomerRequestSchema>;

/** Each list's copy: the list as it is stored, the same for everybody of the company. */
export const customersCopySchema = copyReplyOf(storedCustomersSchema);
export type CustomersCopy = z.infer<typeof customersCopySchema>;
export const productsCopySchema = copyReplyOf(storedProductsSchema);
export type ProductsCopy = z.infer<typeof productsCopySchema>;

/** Saving a product over the version read: every value a person may correct, each required since
 * a save replaces `extra` whole. The code is not here: a new code is its own act. */
export const saveProductRequestSchema = z.strictObject({
  version: tagSchema,
  name: nameSchema,
  unit: unitSchema,
  price: priceSchema,
  stocked: z.boolean(),
  extra: extraInputSchema,
});
export type SaveProductRequest = z.infer<typeof saveProductRequestSchema>;

/** How a code is made when an add leaves it out: `KH-001`, `SP-001`, more digits when they run out. */
export const CUSTOMER_NUMBERING: Numbering = { prefix: 'KH-', digits: 3 };
export const PRODUCT_NUMBERING: Numbering = { prefix: 'SP-', digits: 3 };

/** A code as typed, in any case. */
const typedCode = z.string().refine(employeeCodeIsValid, 'a code');
const customerRow = { name: nameSchema, extra: extraInputSchema };
const productRow = {
  name: nameSchema,
  unit: unitSchema,
  price: priceSchema,
  stocked: z.boolean(),
  extra: extraInputSchema,
};

/** An add by hand: the code may be left out, and the server makes one. */
export const addCustomerRequestSchema = z.strictObject({
  code: typedCode.optional(),
  ...customerRow,
});
export type AddCustomerRequest = z.infer<typeof addCustomerRequestSchema>;
export const addProductRequestSchema = z.strictObject({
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
