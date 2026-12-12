import {
  dayIsValid,
  type Employee,
  type LicenceClass,
  LICENCE_CLASSES,
  licenceSchema,
  type Personal,
  type SavedPersonal,
  personalSchema,
  type StaffFields,
} from '@credo/shared';

/** What a form holds of the personal items, as typed: the ID card, the licence's three parts, the
 * two dates and the address. */
export type PersonalTexts = {
  idCard: string;
  licenceNumber: string;
  licenceClass: string;
  licenceExpires: string;
  birthDate: string;
  startDate: string;
  address: string;
};
export type PersonalKey = keyof PersonalTexts;
type Key = PersonalKey;

export const NO_PERSONAL: PersonalTexts = {
  idCard: '',
  licenceNumber: '',
  licenceClass: '',
  licenceExpires: '',
  birthDate: '',
  startDate: '',
  address: '',
};

/** The form's start: what the person already holds. Every person the UI holds came through
 * `personFor`, which has folded an old record's items into `personal`. */
export function personalTextsOf(employee: Pick<Employee, 'personal'>): PersonalTexts {
  const held = employee.personal ?? {};
  return {
    idCard: held.idCard ?? '',
    licenceNumber: held.licence?.number ?? '',
    licenceClass: held.licence?.class ?? '',
    licenceExpires: held.licence?.expires ?? '',
    birthDate: held.birthDate ?? '',
    startDate: held.startDate ?? '',
    address: held.address ?? '',
  };
}

/** Whether the company keeps any personal item: the card is drawn only then. */
export const keepsPersonal = (fields: Required<StaffFields>) =>
  fields.idCard || fields.licence || fields.birthDate || fields.startDate || fields.address;

/** Whether what was typed fits its item, by the schema the server checks it with. */
const FITS: Record<Key, (typed: string) => boolean> = {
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
): Key[] =>
  (Object.keys(FITS) as Key[]).filter((key) => {
    const kept = key.startsWith('licence') ? fields.licence : fields[key as 'idCard'];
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
  const typed = (key: Key) => texts[key].trim();
  const drew = (key: Key) => was[key].trim() !== '';
  const licence = {
    ...(typed('licenceNumber') ? { number: typed('licenceNumber') } : {}),
    ...(typed('licenceClass') ? { class: typed('licenceClass') as LicenceClass } : {}),
    ...(typed('licenceExpires') ? { expires: typed('licenceExpires') } : {}),
  };
  const drewLicence = drew('licenceNumber') || drew('licenceClass') || drew('licenceExpires');
  const item = <V>(on: boolean, key: Key, value: V) =>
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
