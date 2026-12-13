import { z } from 'zod';
import { type Language } from './config';

/** What a company's own field may hold, and how each kind is checked, kept and shown. The BFF
 * stores the field list and never reads a value: values live in a person's `extra`. */
export const FIELD_KINDS = ['text', 'number', 'date', 'choice'] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

/** The keys a stored setup's own field never took: the built-in keys of `extra`, and the names
 * `extra` refuses as a key. A setup holding one does not parse. */
const RESERVED_KEYS = ['phone', 'personalPhone', 'note', 'constructor', 'prototype'];
/** The keys of the start date, the birth date and the address. A write refuses them as an own
 * field's key; a setup stored before they were refused may hold one, which keeps its key and its
 * values, reads and saves again. */
const PERSONAL_KEYS = ['startDate', 'birthDate', 'address'];
/** The one key of a person's `extra` the BFF owns: set by the delete alone, never taken from a request, kept by every save. */
export const DELETED_KEY = 'isDeleted';
const FIELD_KEY = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

const keyIsReadable = (key: string) => FIELD_KEY.test(key) && !RESERVED_KEYS.includes(key);

/** 1 to 64 letters, digits and underscores, a letter first, and not a reserved key: the key a new
 * own field may take. `isDeleted` is refused too (the delete's flag lives in `extra`), yet a stored
 * setup holding it still reads. */
export const fieldKeyIsValid = (key: string) =>
  keyIsReadable(key) && !PERSONAL_KEYS.includes(key) && key !== DELETED_KEY;

const label = z.strictObject({
  vi: z.string().trim().min(1).max(200),
  en: z.string().trim().min(1).max(200),
}) satisfies z.ZodType<Record<Language, string>>;

const optionSchema = z.strictObject({
  value: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  label,
});

/** One of a company's own fields on a person: a key fixed once made, its name in each language,
 * its kind, the options of a choice, and whether the list shows it. */
export const customFieldSchema = z
  .strictObject({
    key: z.string().refine(keyIsReadable, 'a field key'),
    label,
    kind: z.enum(FIELD_KINDS),
    options: z.array(optionSchema).max(50).default([]),
    inList: z.boolean().default(false),
  })
  .refine(
    (field) =>
      field.kind === 'choice'
        ? field.options.length > 0 &&
          new Set(field.options.map((option) => option.value)).size === field.options.length
        : field.options.length === 0,
    { path: ['options'], error: 'a choice holds options, each once, and no other kind holds any' },
  );
export type CustomField = z.output<typeof customFieldSchema>;

/** The most own fields a company keeps: the save's own bound, read by the schema below and by the settings file. */
export const MAX_CUSTOM_FIELDS = 30;

/** Up to `MAX_CUSTOM_FIELDS` fields, each key once. */
export const customFieldsSchema = z
  .array(customFieldSchema)
  .max(MAX_CUSTOM_FIELDS)
  .refine((fields) => new Set(fields.map((field) => field.key)).size === fields.length, {
    error: 'each key once',
  });

/** The keys of the sent own fields that the stored list does not hold and a new field may not take:
 * a key already stored stays, whatever it is, so a setup made before the keys were refused saves again. */
export const refusedFieldKeys = (
  sent: readonly Pick<CustomField, 'key'>[],
  stored: readonly Pick<CustomField, 'key'>[],
): string[] =>
  sent
    .map((field) => field.key)
    .filter((key) => !stored.some((field) => field.key === key) && !fieldKeyIsValid(key));

/** The items credo's operator switches on for a company, each once: the photo (`avatar`), the second
 * phone, the short name, and the personal items. The one list the record, the setup's `fields` and the
 * operator's page all read. */
export const SWITCHES = [
  'avatar',
  'personalPhone',
  'shortName',
  'idCard',
  'licence',
  'birthDate',
  'startDate',
  'address',
] as const;

/** The operator's switches for one company, its own record: a boolean a key, an absent key read as
 * off, so a record saved before a key existed still reads. */
export const staffSwitchesSchema = z.strictObject({
  avatar: z.boolean().default(false),
  personalPhone: z.boolean().default(false),
  shortName: z.boolean().default(false),
  idCard: z.boolean().default(false),
  licence: z.boolean().default(false),
  birthDate: z.boolean().default(false),
  startDate: z.boolean().default(false),
  address: z.boolean().default(false),
});
export type StaffSwitches = z.output<typeof staffSwitchesSchema>;

/** A setup stored before the photo was named `avatar` holds `photo`: it reads as `avatar`. */
const photoAsAvatar = (fields: unknown) => {
  if (typeof fields !== 'object' || fields === null || !('photo' in fields)) return fields;
  const { photo, ...rest } = fields;
  return { avatar: photo, ...rest };
};

/** The person's optional fields: the switches credo's operator turns on (`staffConfig` reads an
 * absent one as off), and the sign-ins as the company stored them. The root's save keeps those
 * three as stored (`keptSetupParts`); the operator's methods record decides them
 * (`signInMethodsOf`). */
export const staffFieldsSchema = z.preprocess(
  photoAsAvatar,
  z.strictObject({
    personalPhone: z.boolean().default(false),
    avatar: z.boolean().default(false),
    /** The email is a second sign-in name; the QR switch lets the root show a person a QR code. The
     * operator decides them now; a stored one is read where the company has no methods record.
     * Absent from a setup saved before they existed, `staffConfig` reads email as on and QR as off;
     * a saved `false` is kept. */
    email: z.boolean().optional(),
    qr: z.boolean().optional(),
    /** The passkey sign-in; absent reads as on, and a saved `false` is kept. The operator decides it
     * now, as email and QR. */
    passkey: z.boolean().optional(),
    /** The short name, the ID card and the licence, kept typed and apart in `personal`. Absent from a
     * setup saved before they existed, and read as off. */
    shortName: z.boolean().optional(),
    idCard: z.boolean().optional(),
    licence: z.boolean().optional(),
    /** The start date, the birth date and the address, kept in `personal`. Absent from a setup saved
     * before they existed, and read as off. */
    startDate: z.boolean().optional(),
    birthDate: z.boolean().optional(),
    address: z.boolean().optional(),
  }),
);
export type StaffFields = z.output<typeof staffFieldsSchema>;

/** How a code is numbered when it is left empty: a prefix and the digits after it. */
export const numberingSchema = z
  .strictObject({
    prefix: z.string().regex(/^[A-Z0-9-]{0,10}$/),
    digits: z.number().int().min(1).max(8),
  })
  // a code is at least two characters
  .refine(({ prefix, digits }) => prefix.length + digits >= 2, { error: 'a code of 2 or more' });
export type Numbering = z.output<typeof numberingSchema>;
export const DEFAULT_NUMBERING: Numbering = { prefix: 'EMP-', digits: 4 };

/** The code after every code given: the highest number under the prefix, plus one. Codes of
 * people who left count, so a code is never issued twice. */
export function nextCode({ prefix, digits }: Numbering, codes: Iterable<string>) {
  const mine = new RegExp(`^${prefix}(\\d+)$`);
  let highest = 0;
  for (const code of codes) highest = Math.max(highest, Number(mine.exec(code)?.[1] ?? 0));
  return `${prefix}${String(highest + 1).padStart(digits, '0')}`;
}

/** The last number given under each prefix, kept so that a number freed by a code change or a delete
 * is never given again. */
export const numbersGivenSchema = z.record(z.string(), z.number().int().min(0));
/** The staff's, a record of its own; a list stored whole keeps its own inside it. */
export const storedNumberingSchema = z.strictObject({ given: numbersGivenSchema });
export type StoredNumbering = z.output<typeof storedNumberingSchema>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NUMBER = /^-?\d+([.,]\d+)?$/;
const MAX_TEXT = 500;

/** Whether a text is a real day, `YYYY-MM-DD`: the check of the company's own date field and of the
 * start and birth dates. */
export function dayIsValid(text: string) {
  const day = new Date(`${text}T00:00:00Z`);
  return DATE.test(text) && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(text);
}

/** Whether what was typed fits the field's kind. An empty field is fine: it is not kept. */
export function fieldValueIsValid(field: CustomField, raw: string) {
  const text = raw.trim();
  if (text === '') return true;
  if (field.kind === 'number') return NUMBER.test(text);
  if (field.kind === 'date') return dayIsValid(text);
  if (field.kind === 'choice') return field.options.some((option) => option.value === text);
  return text.length <= MAX_TEXT;
}

/** What goes into `extra` for what was typed: a number as a number, the rest as text; nothing for
 * an empty field, so an emptied field removes its key. Call it for a value that is valid. */
export function fieldValueToStore(field: CustomField, raw: string) {
  const text = raw.trim();
  if (text === '') return undefined;
  return field.kind === 'number' ? Number(text.replace(',', '.')) : text;
}

/** What the form shows for what `extra` holds. */
export const fieldValueToText = (stored: unknown) =>
  typeof stored === 'string' ? stored : typeof stored === 'number' ? String(stored) : '';

/** What the list and the person's page show: a choice by its name in the language, the rest as
 * kept. */
export function fieldValueShown(field: CustomField, stored: unknown, language: Language) {
  const text = fieldValueToText(stored);
  if (field.kind !== 'choice') return text;
  return field.options.find((option) => option.value === text)?.label[language] ?? text;
}
