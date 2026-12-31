import { z } from 'zod';
import { type Language } from './config';
import { readNumberText, writeNumberText } from './numberText';

/** What a company's own field may hold, and how each kind is checked, kept and shown. The BFF
 * stores the field list and never reads a value: values live in a person's `extra`. */
export const FIELD_KINDS = ['text', 'number', 'date', 'choice', 'choices', 'words'] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];
/** The kinds the staff's own fields are offered: the lists' kinds less the two of many values. */
export const STAFF_FIELD_KINDS: readonly FieldKind[] = ['text', 'number', 'date', 'choice'];

/** The one key of a person's `extra` the BFF owns: set by the delete alone, never taken from a request, kept by every save. */
export const DELETED_KEY = 'isDeleted';
/** The keys no field of a company's own takes: the built-in keys of `extra`, the personal items that are
 * days and text, and the names `extra` refuses as a key. */
const RESERVED_KEYS = [
  'phone',
  'personalPhone',
  'note',
  'startDate',
  'birthDate',
  'address',
  'mapUrl',
  'lat',
  'lng',
  'addresses',
  'usualPlace',
  'photoPins',
  DELETED_KEY,
  'constructor',
  'prototype',
];
const FIELD_KEY = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
export const fieldKeyIsReserved = (key: string) => RESERVED_KEYS.includes(key);

/** 1 to 64 letters, digits and underscores, a letter first, and not a reserved key: the key an own
 * field may take. */
export const fieldKeyIsValid = (key: string) => FIELD_KEY.test(key) && !fieldKeyIsReserved(key);

const label = z.strictObject({
  vi: z.string().trim().min(1).max(200),
  en: z.string().trim().min(1).max(200),
}) satisfies z.ZodType<Record<Language, string>>;

/** The most letters, digits, "_" and "-" an option's value holds. */
export const OPTION_VALUE_MAX = 64;

const optionSchema = z.strictObject({
  value: z.string().regex(new RegExp(`^[A-Za-z0-9_-]{1,${OPTION_VALUE_MAX}}$`)),
  label,
});

/** One of a company's own fields on a person: a key fixed once made, its name in each language,
 * its kind, the options of a choice, and whether the list shows it. */
export const customFieldSchema = z
  .strictObject({
    key: z.string().refine(fieldKeyIsValid, 'a field key'),
    label,
    kind: z.enum(FIELD_KINDS),
    options: z.array(optionSchema).max(50).default([]),
    inList: z.boolean().default(false),
    /** An order's field alone: its value is read on the order's delivery notes too ("Trên phiếu"). Left out is not. */
    onNote: z.literal(true).optional(),
    /** A product's field of many values alone: its values are picked on an order's line, each with a figure ("Chọn trên đơn hàng"). Left out is not. */
    pickedOnOrder: z.literal(true).optional(),
  })
  .refine(
    (field) =>
      field.kind === 'choice' || field.kind === 'choices'
        ? field.options.length > 0 &&
          new Set(field.options.map((option) => option.value)).size === field.options.length
        : field.options.length === 0,
    { path: ['options'], error: 'a choice holds options, each once, and no other kind holds any' },
  )
  .refine((field) => !field.pickedOnOrder || field.kind === 'choices' || field.kind === 'words', {
    path: ['pickedOnOrder'],
    error: 'only a field of many values is picked on an order',
  });
export type CustomField = z.output<typeof customFieldSchema>;

/** The most own fields a company keeps: the save's own bound, read by the schema below and by the settings file. */
export const MAX_CUSTOM_FIELDS = 30;

/** What a delivery note keeps of its order's own values: those of the fields ticked "on the note" that the
 * order's `extra` holds; none where there is none, so that a note of an order with no such value holds no key. */
export function noteFieldsOf(
  extra: Record<string, unknown>,
  fields: readonly CustomField[],
): Record<string, unknown> | undefined {
  const noted = fields.flatMap((field) =>
    field.onNote === true && Object.hasOwn(extra, field.key) ? [[field.key, extra[field.key]]] : [],
  );
  return noted.length === 0 ? undefined : (Object.fromEntries(noted) as Record<string, unknown>);
}

/** The most fields picked on an order's line: a grid has two sides. */
export const PICKED_FIELDS_MAX = 2;

/** Up to `MAX_CUSTOM_FIELDS` fields, each key once, at most `PICKED_FIELDS_MAX` of them picked on orders. */
export const customFieldsSchema = z
  .array(customFieldSchema)
  .max(MAX_CUSTOM_FIELDS)
  .refine((fields) => new Set(fields.map((field) => field.key)).size === fields.length, {
    error: 'each key once',
  })
  .refine((fields) => fields.filter((field) => field.pickedOnOrder).length <= PICKED_FIELDS_MAX, {
    error: 'at most two fields picked on orders',
  });

/** The items credo's operator switches on for a company, each once: the photo (`avatar`), the second
 * phone, the short name, and the personal items. The one list the record, the setup's `fields` and the
 * operator's page all read: one more item is one more key here. */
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

/** The operator's switches for one company, a part of its settings record of its own, written as the
 * company is made. */
export const staffSwitchesSchema = z.strictObject(
  Object.fromEntries(SWITCHES.map((key) => [key, z.boolean()])) as Record<
    (typeof SWITCHES)[number],
    z.ZodBoolean
  >,
);
export type StaffSwitches = z.output<typeof staffSwitchesSchema>;
/** What a new company starts with: every item off. */
export const NO_SWITCHES = Object.fromEntries(SWITCHES.map((key) => [key, false])) as StaffSwitches;
/** What a company made by its sign-up or by credo's operator starts with: the person's picture ("Ảnh đại diện") on, the rest off. The data set, the demo and the terminal's companies keep `NO_SWITCHES`. */
export const STARTING_SWITCHES: StaffSwitches = { ...NO_SWITCHES, avatar: true };

/** What a company keeps of a person and how they may sign in besides a password, as its setup is served:
 * the operator's switches, and the email, the QR code and the passkey of the operator's methods. */
export const staffFieldsSchema = staffSwitchesSchema.extend({
  email: z.boolean(),
  qr: z.boolean(),
  passkey: z.boolean(),
});
export type StaffFields = z.output<typeof staffFieldsSchema>;
export const NO_FIELDS: StaffFields = { ...NO_SWITCHES, email: false, qr: false, passkey: false };

/** How a code is numbered when it is left empty: a prefix and the digits after it. */
export const numberingSchema = z
  .strictObject({
    prefix: z.string().regex(/^[A-Z0-9-]{0,10}$/),
    digits: z.number().int().min(1).max(8),
  })
  // a code is at least two characters
  .refine(({ prefix, digits }) => prefix.length + digits >= 2, { error: 'a code of 2 or more' });
export type Numbering = z.output<typeof numberingSchema>;
export const DEFAULT_NUMBERING: Numbering = { prefix: 'NV-', digits: 3 };

/** The most figures a number in a code may have to move the numbering: a longer one is a phone or an
 * identity card typed as a code, never a count, and leaves the numbering where it is. */
const NUMBER_FIGURES = 9;

/** The number a code counts as under a prefix: `NV-042` is 42 under `NV-`; a code of another
 * prefix, a code with more than nine figures after it, a code of nine nines, or none, counts for nothing. The one reading
 * of a code's number, for the next code, for the numbers given and for the fake. */
export function numberIn(code: string, prefix: string) {
  const figures = new RegExp(`^${prefix}(\\d{1,${NUMBER_FIGURES}})$`).exec(code)?.[1];
  // Nine nines is the largest a code could hold: the next would be of ten figures, which no number is, so it
  // counts as none (walk-in customers are typed as `KH-999999999`) and the automatic codes go on.
  return figures === undefined || figures === '9'.repeat(NUMBER_FIGURES) ? 0 : Number(figures);
}

/** The code after every code given: the highest number under the prefix, plus one. Codes of
 * people who left count, so a code is never issued twice. */
export function nextCode({ prefix, digits }: Numbering, codes: Iterable<string>) {
  let highest = 0;
  for (const code of codes) highest = Math.max(highest, numberIn(code, prefix));
  return `${prefix}${String(highest + 1).padStart(digits, '0')}`;
}

/** The last number given under each prefix, kept so that a number freed by a code change or a delete
 * is never given again. */
export const numbersGivenSchema = z.record(z.string(), z.number().int().min(0));

/** The most words a list of one's own words holds, and the most characters of one. */
export const WORDS_MAX = 20;
export const WORD_LENGTH_MAX = 40;

/** The words of a list as typed: split on commas, trimmed, the empty dropped, each once. */
export const wordsOf = (text: string) => [
  ...new Set(
    text
      .split(',')
      .map((word) => word.trim())
      .filter((word) => word !== ''),
  ),
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_TEXT = 500;

/** Whether a text is a real day, `YYYY-MM-DD`: the check of the company's own date field and of the
 * start and birth dates. */
export function dayIsValid(text: string) {
  const day = new Date(`${text}T00:00:00Z`);
  return DATE.test(text) && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(text);
}

/** A number as the app reads one: a minus and zero allowed, as many figures after the mark as typed. */
const OWN_NUMBER = { minus: true, decimals: Infinity } as const;

/** Whether what was typed fits the field's kind. An empty field is fine: it is not kept. A number is read as a quantity is, by the language shown: "1.500" is 1500 in Vietnamese and 1.5 in English. */
export function fieldValueIsValid(field: CustomField, raw: string, language: string) {
  const text = raw.trim();
  if (text === '') return true;
  if (field.kind === 'number') return readNumberText(text, language, OWN_NUMBER).kind === 'number';
  if (field.kind === 'date') return dayIsValid(text);
  if (field.kind === 'choice') return field.options.some((option) => option.value === text);
  if (field.kind === 'choices') {
    return wordsOf(text).every((word) => field.options.some((option) => option.value === word));
  }
  if (field.kind === 'words') {
    const words = wordsOf(text);
    return words.length <= WORDS_MAX && words.every((word) => word.length <= WORD_LENGTH_MAX);
  }
  return text.length <= MAX_TEXT;
}

/** What goes into `extra` for what was typed: a number as a number, the rest as text; nothing for
 * an empty field, so an emptied field removes its key. Call it for a value that is valid. */
export function fieldValueToStore(field: CustomField, raw: string, language: string) {
  const text = raw.trim();
  if (text === '') return undefined;
  if (field.kind === 'choices' || field.kind === 'words') return wordsOf(text);
  if (field.kind !== 'number') return text;
  const read = readNumberText(text, language, OWN_NUMBER);
  return read.kind === 'number' ? read.value : undefined;
}

/** What the form shows for what `extra` holds: a number as the language writes it back (a decimal mark, no thousands mark), so the box read again is the same number. */
export const fieldValueToText = (stored: unknown, language: string) =>
  typeof stored === 'string'
    ? stored
    : typeof stored === 'number'
      ? writeNumberText(stored, language)
      : Array.isArray(stored)
        ? stored.filter((word) => typeof word === 'string').join(', ')
        : '';

/** What the list and the person's page show: a choice by its name in the language, a list of choices by the names of its options, joined by ", ", the rest as
 * kept. */
export function fieldValueShown(field: CustomField, stored: unknown, language: Language) {
  const text = fieldValueToText(stored, language);
  if (field.kind === 'choices') {
    return wordsOf(text)
      .map((word) => field.options.find((option) => option.value === word)?.label[language] ?? word)
      .join(', ');
  }
  if (field.kind !== 'choice') return text;
  return field.options.find((option) => option.value === text)?.label[language] ?? text;
}
