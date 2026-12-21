import {
  type CustomField,
  fieldValueIsValid,
  fieldValueToStore,
  type Language,
  wordsOf,
} from '@credo/shared';
import { readDay } from './day';
import { DICTIONARIES } from './i18n';

/** The language a number is read in where a caller does not say: the app's own. Every screen passes the language it shows. */
export const DEFAULT_NUMBER_LANGUAGE = 'vi';

/** A cell as the text a person typed: a date as year-month-day, empty as nothing. */
export const textOf = (cell: string | number | boolean | Date | null | undefined) =>
  cell === null || cell === undefined
    ? ''
    : cell instanceof Date
      ? cell.toISOString().slice(0, 10)
      : String(cell).trim();

/** Headings and choices compared as a person types them: without accents, case, spacing or a required star. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s*\*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Where a company's own field is looked up in a file's headings: apart from a built-in column of its key (a field keyed `name` or `code` is allowed). */
export const ownSlot = (key: string) => `own:${key}`;

/** What a sample row of the template holds under a field: its first option, a word, a number or a day. */
export function ownSample(field: CustomField, row: number, language: Language): string {
  if (field.kind === 'choice') return (field.options[row] ?? field.options[0]).label[language];
  if (field.kind === 'choices') {
    return field.options
      .slice(0, 2)
      .map((option) => option.label[language])
      .join(', ');
  }
  return {
    text: DICTIONARIES[language].import.sampleText,
    words: DICTIONARIES[language].import.sampleWords,
    number: String(row + 1),
    date: `2026-0${row + 1}-15`,
  }[field.kind];
}

/** What the template's notes say a field takes. */
export function ownWrite(field: CustomField, language: Language): string {
  const words = DICTIONARIES[language].import;
  if (field.kind === 'choice') {
    return words.writeChoice.replaceAll(
      '{{names}}',
      field.options.map((option) => option.label[language]).join(', '),
    );
  }
  if (field.kind === 'choices') {
    return words.writeChoices.replaceAll(
      '{{names}}',
      field.options.map((option) => option.label[language]).join(', '),
    );
  }
  return {
    text: words.writeText,
    number: words.writeNumber,
    date: words.writeDate,
    words: words.writeWords,
  }[field.kind];
}

/** What a choice cell holds as the option it names, by its key or its name in either language;
 * what names none stays as typed, and fails the field's check. */
function choiceValue(field: CustomField, typed: string) {
  const found = field.options.find(
    (option) =>
      plain(option.value) === plain(typed) ||
      plain(option.label.vi) === plain(typed) ||
      plain(option.label.en) === plain(typed),
  );
  return found?.value ?? typed;
}

/** A field's cell, read: the value to store, or null where the cell does not fit the field's kind (an empty cell is always a value, and stores nothing). A cell Excel holds as a number is that number, never read through its text; a typed number is read as the form reads it, by the language shown, and a date typed as the form takes it (`29/10/2026`) is that day. */
export function ownRead(
  field: CustomField,
  cell: string | number | boolean | Date | null | undefined,
  language: string = DEFAULT_NUMBER_LANGUAGE,
): { value: unknown } | null {
  if (field.kind === 'number' && typeof cell === 'number') {
    return Number.isFinite(cell) ? { value: cell } : null;
  }
  const typed = textOf(cell);
  const value =
    field.kind === 'choice'
      ? choiceValue(field, typed)
      : field.kind === 'choices'
        ? wordsOf(typed)
            .map((word) => choiceValue(field, word))
            .join(', ')
        : field.kind === 'date'
          ? (readDay(typed) ?? typed)
          : typed;
  return fieldValueIsValid(field, value, language)
    ? { value: fieldValueToStore(field, value, language) }
    : null;
}
