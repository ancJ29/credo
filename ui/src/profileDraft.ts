import { type CustomField, type EmployeeDoc, normalizePhone } from '@credo/shared';
import { phoneOf, noteOf, personalPhoneOf } from './staffNames';
import { type OwnTexts, ownTextsOf } from './parts/ownFields';
import { type PersonalTexts, personalTextsOf } from './parts/personalFields';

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
export function draftOf(doc: EmployeeDoc, customFields: readonly CustomField[]): Draft {
  const { employee } = doc;
  return {
    name: employee.name,
    shortName: employee.shortName ?? '',
    // an older stored form is boxed as its digits
    phone: normalizePhone(phoneOf(employee)),
    personalPhone: normalizePhone(personalPhoneOf(employee)),
    note: noteOf(employee),
    department: employee.department?.id ?? '',
    position: employee.position?.id ?? '',
    own: ownTextsOf(customFields, employee.extra),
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
