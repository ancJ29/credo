import { z } from 'zod';
import { storedOf } from './stored';

/** A form's version: a date, a time and four random hex digits (`20261214-1432-7f3a`), typed by hand
 * in the source. The list's order counts, never the date's. */
export const SCHEMA_VERSION = /^\d{8}-\d{4}-[0-9a-f]{4}$/;
/** The field of a record that says its form, beside its `id`; `v` and `version` are the save's. */
export const schemaVersionSchema = z.string().regex(SCHEMA_VERSION);

/** One form of a kind of record. `migrate` is the conversion from the form before it: it reads its record
 * alone (no other record, no clock, no randomness) and gives only the fields it adds, which are laid over
 * the record, so it cannot take a field away. The first form has none. */
export type SchemaForm = {
  version: string;
  migrate: null | ((older: Readonly<Record<string, unknown>>) => Record<string, unknown>);
};

/** The forms of one kind of record, oldest first, and the kinds of the copies it holds (an order holds
 * its customer), each migrated by its own version. A form that was released is never changed, moved or
 * removed. */
export type RecordKind = { forms: readonly SchemaForm[]; holds?: Record<string, RecordKind> };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The newest form's version of a kind. */
export const newestOf = (kind: RecordKind) => kind.forms[kind.forms.length - 1].version;

/**
 * A record as the newest form has it, made in memory: the forms after the record's own run in the
 * list's order, then those of the copies it holds. A record with no version is the first form. A version
 * the list does not hold (a release taken back, a newer one) is returned as it is, version and all.
 */
export function upgraded(kind: RecordKind, record: unknown): unknown {
  if (!isObject(record)) return record;
  const at = record.schemaVersion === undefined ? 0 : forms(kind, record.schemaVersion);
  if (at < 0) return record;
  let next = record;
  for (const form of kind.forms.slice(at + 1)) {
    next = { ...next, ...form.migrate?.(next), schemaVersion: form.version };
  }
  for (const [key, held] of Object.entries(kind.holds ?? {})) {
    if (isObject(next[key])) next = { ...next, [key]: upgraded(held, next[key]) };
  }
  return next;
}

const forms = (kind: RecordKind, version: unknown) =>
  kind.forms.findIndex((form) => form.version === version);

/** A record as it is written: the newest version put on one that has none, and any other left. */
export function stamped<R extends object>(kind: RecordKind, record: R): R {
  return 'schemaVersion' in record && record.schemaVersion !== undefined
    ? record
    : { ...record, schemaVersion: newestOf(kind) };
}

/** What a record of a kind is read by when it comes from the store, a copy or an answer: migrated, then
 * read by `storedOf`. The type is the strict schema's. */
export const storedRecordOf = <S extends z.ZodType>(kind: RecordKind, schema: S): S =>
  z.preprocess((raw) => upgraded(kind, raw), storedOf(schema)) as unknown as S;
