import {
  dayIsValid,
  type LicenceClass,
  LICENCE_CLASSES,
  licenceSchema,
  type Personal,
  type SavedPersonal,
  personalSchema,
  type StaffFields,
} from '@credo/shared';
import { NO_PERSONAL, PERSONAL_BOXES, type PersonalKey, type PersonalTexts } from './sees';

/** Whether what was typed fits its item, by the schema the server checks it with. */
const FITS: Record<PersonalKey, (typed: string) => boolean> = {
  idCard: (typed) => personalSchema.shape.idCard.safeParse(typed).success,
  licenceNumber: (typed) => licenceSchema.shape.number.safeParse(typed).success,
  licenceClass: (typed) => LICENCE_CLASSES.some((each) => each === typed),
  licenceExpires: dayIsValid,
  birthDate: dayIsValid,
  startDate: dayIsValid,
  address: (typed) => personalSchema.shape.address.safeParse(typed).success,
};

/** The items, switched on, whose typed value does not fit. A value the person already holds is never
 * refused while it stands unchanged (`was`). */
export const refusedPersonal = (
  fields: Required<StaffFields>,
  texts: PersonalTexts,
  was: PersonalTexts = NO_PERSONAL,
): PersonalKey[] =>
  (Object.keys(FITS) as PersonalKey[]).filter((key) => {
    const kept = fields[PERSONAL_BOXES[key].item];
    const typed = texts[key].trim();
    return kept && texts[key] !== was[key] && typed !== '' && !FITS[key](typed);
  });

/** What a save sends as `personal`: every item the company keeps that the form drew with a value or
 * has one typed now, trimmed. An item drawn with a value and emptied is sent `null`, which empties it;
 * one drawn empty and left empty is left out, so the stored value stays (the page may have been drawn
 * before the item was switched on or shown to this viewer). `was` is what the form was drawn with. */
export function personalToSend(fields: Required<StaffFields>, texts: PersonalTexts): Personal;
export function personalToSend(
  fields: Required<StaffFields>,
  texts: PersonalTexts,
  was: PersonalTexts,
): SavedPersonal;
export function personalToSend(
  fields: Required<StaffFields>,
  texts: PersonalTexts,
  was: PersonalTexts = NO_PERSONAL,
): SavedPersonal {
  const typed = (key: PersonalKey) => texts[key].trim();
  const drew = (key: PersonalKey) => was[key].trim() !== '';
  const licence = {
    ...(typed('licenceNumber') ? { number: typed('licenceNumber') } : {}),
    ...(typed('licenceClass') ? { class: typed('licenceClass') as LicenceClass } : {}),
    ...(typed('licenceExpires') ? { expires: typed('licenceExpires') } : {}),
  };
  const drewLicence = drew('licenceNumber') || drew('licenceClass') || drew('licenceExpires');
  const item = <V>(on: boolean, key: PersonalKey, value: V) =>
    on && typed(key) ? { value } : on && drew(key) ? { value: null } : undefined;
  const idCard = item(fields.idCard, 'idCard', typed('idCard'));
  const birthDate = item(fields.birthDate, 'birthDate', typed('birthDate'));
  const startDate = item(fields.startDate, 'startDate', typed('startDate'));
  const address = item(fields.address, 'address', typed('address'));
  return {
    ...(idCard ? { idCard: idCard.value } : {}),
    ...(fields.licence && Object.keys(licence).length > 0
      ? { licence }
      : fields.licence && drewLicence
        ? { licence: null }
        : {}),
    ...(birthDate ? { birthDate: birthDate.value } : {}),
    ...(startDate ? { startDate: startDate.value } : {}),
    ...(address ? { address: address.value } : {}),
  };
}
