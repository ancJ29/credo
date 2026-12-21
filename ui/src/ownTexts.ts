import {
  type CustomField,
  fieldValueIsValid,
  fieldValueToStore,
  fieldValueToText,
} from '@credo/shared';

/** What a form holds for each of the company's own fields, as typed, by key. */
export type OwnTexts = Record<string, string>;

/** The words each kind's refusal is said in. */
export const INVALID = {
  text: 'fields.invalidText',
  number: 'fields.invalidNumber',
  date: 'fields.invalidDate',
  choice: 'fields.invalidChoice',
  choices: 'fields.invalidChoices',
  words: 'fields.invalidWords',
} as const;

/** The form's start: what the person already holds under each field's key. */
export const ownTextsOf = (
  language: string,
  fields: readonly CustomField[],
  extra: Record<string, unknown>,
) =>
  Object.fromEntries(
    fields.map((field) => [field.key, fieldValueToText(extra[field.key], language)]),
  );

/** The fields whose typed value does not fit their kind. A value the person already holds is
 * never refused while it stands unchanged (`was`): a choice whose option was since removed, or a
 * value saved before the field changed kind, is theirs until someone types another. */
export const refusedFields = (
  language: string,
  fields: readonly CustomField[],
  texts: OwnTexts,
  was: OwnTexts = {},
) =>
  fields
    .filter((field) => {
      const typed = texts[field.key] ?? '';
      return typed !== (was[field.key] ?? '') && !fieldValueIsValid(field, typed, language);
    })
    .map((f) => f.key);

/** `extra` with what the form shows put in its place: every key the form shows is first taken
 * out, then kept when filled, so an emptied field removes its key and a key the form does not
 * show survives. A `null` is kept as sent: it tells the server to empty what it holds. */
export function mergeExtra(
  extra: Record<string, unknown>,
  shown: Record<string, string | number | null | undefined>,
) {
  const kept = Object.entries(extra).filter(([key]) => !(key in shown));
  const filled = Object.entries(shown).filter(([, value]) => value !== undefined);
  return Object.fromEntries([...kept, ...filled]);
}

/** What `extra` takes for the company's own fields as typed. A field left as it was keeps the
 * stored value itself (`held`): a value that no longer fits is not turned into something else. */
export const ownStored = (
  language: string,
  fields: readonly CustomField[],
  texts: OwnTexts,
  held?: { was: OwnTexts; extra: Record<string, unknown> },
) =>
  Object.fromEntries(
    fields.map((field) => [
      field.key,
      held && texts[field.key] === held.was[field.key]
        ? held.extra[field.key]
        : fieldValueToStore(field, texts[field.key] ?? '', language),
    ]),
  );
