import {
  type CustomField,
  fieldValueIsValid,
  fieldValueToStore,
  type Language,
} from '@credo/shared';
import { DICTIONARIES } from './i18n';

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
  return {
    text: DICTIONARIES[language].import.sampleText,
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
  return { text: words.writeText, number: words.writeNumber, date: words.writeDate }[field.kind];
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

/** A field's cell as typed, read: the value to store, or null where the cell does not fit the field's kind (an empty cell is always a value, and stores nothing). */
export function ownRead(field: CustomField, typed: string): { value: unknown } | null {
  const value = field.kind === 'choice' ? choiceValue(field, typed) : typed;
  return fieldValueIsValid(field, value) ? { value: fieldValueToStore(field, value) } : null;
}
