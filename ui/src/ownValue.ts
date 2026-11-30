import { type CustomField, dayIsValid, fieldValueShown, type Language } from '@credo/shared';
import { shownDay } from './day';

/** A company's own field as every screen shows it: a date as the language writes it (`04/03/2024`), a choice by its name, the rest as kept; what is empty is empty, and the screen says its dash. The list, the quick view, the profile and the search all read it, so a search matches what a row shows. */
export function ownValueShown(field: CustomField, stored: unknown, language: Language) {
  const text = fieldValueShown(field, stored, language);
  return field.kind === 'date' && dayIsValid(text) ? shownDay(text, language) : text;
}
