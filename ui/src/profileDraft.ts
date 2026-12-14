import {
  type CustomField,
  type EmployeeDoc,
  type StaffFields,
  normalisePhone,
  phoneIsValid,
} from '@credo/shared';
import { phoneOf, noteOf, personalPhoneOf } from './staffNames';
import { DEFAULT_NUMBER_LANGUAGE } from './ownColumns';
import { type OwnTexts, ownTextsOf, refusedFields } from './ownTexts';
import { refusedPersonal } from './personalTexts';
import { personalTextsOf, type PersonalTexts } from './sees';

/** What the profile's boxes hold, as typed: one text for each box. */
export type Draft = {
  name: string;
  shortName: string;
  phone: string;
  personalPhone: string;
  note: string;
  department: string;
  position: string;
  own: OwnTexts;
  personal: PersonalTexts;
};

/** The boxes as a person's doc fills them. */
export function draftOf(
  doc: EmployeeDoc,
  customFields: readonly CustomField[],
  language: string,
): Draft {
  const { employee } = doc;
  return {
    name: employee.name,
    shortName: employee.shortName ?? '',
    // an older stored form is boxed as its digits
    phone: normalisePhone(phoneOf(employee)),
    personalPhone: normalisePhone(personalPhoneOf(employee)),
    note: noteOf(employee),
    department: employee.department?.id ?? '',
    position: employee.position?.id ?? '',
    own: ownTextsOf(language, customFields, employee.extra),
    personal: personalTextsOf(employee),
  };
}

/** A draft as one text for each key: a company's own field as `own.<key>`, a personal item as
 * `personal.<key>`, the rest by their own name, in the order the cards draw them: the personal items come before the company's own fields. */
export const flatOf = (draft: Draft): Record<string, string> => {
  const { own, personal, ...plain } = draft;
  return {
    ...plain,
    ...Object.fromEntries(Object.entries(personal).map(([key, text]) => [`personal.${key}`, text])),
    ...Object.fromEntries(Object.entries(own).map(([key, text]) => [`own.${key}`, text])),
  };
};

/** The folded section of a person's page that holds a key, for the sections a save changed to stay open on a phone: the contacts, the note, the personal card, the company's own fields; a key of the basic card has none. */
export const sectionOf = (key: string): 'contacts' | 'note' | 'personal' | 'own' | null =>
  key === 'phone' || key === 'personalPhone'
    ? 'contacts'
    : key === 'note'
      ? 'note'
      : key.startsWith('personal.')
        ? 'personal'
        : key.startsWith('own.')
          ? 'own'
          : null;

/** Whether a save is refused before it is sent: a phone that does not fit, a company's own value or a
 * personal item that does not fit its kind. `was` is what the person held when the form was drawn,
 * whose unchanged values are never refused; the personal items count only for who sees them. */
export function staffDraftRefused(
  config: { fields: StaffFields; customFields: readonly CustomField[] },
  draft: Pick<Draft, 'phone' | 'personalPhone' | 'own' | 'personal'>,
  seesPersonal: boolean,
  was?: Pick<Draft, 'own' | 'personal'>,
  language: string = DEFAULT_NUMBER_LANGUAGE,
): boolean {
  return (
    (draft.phone !== '' && !phoneIsValid(draft.phone)) ||
    (config.fields.personalPhone &&
      draft.personalPhone !== '' &&
      !phoneIsValid(draft.personalPhone)) ||
    refusedFields(language, config.customFields, draft.own, was?.own).length > 0 ||
    (seesPersonal && refusedPersonal(config.fields, draft.personal, was?.personal).length > 0)
  );
}
