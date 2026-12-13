/** The most digits a phone number holds, and the fewest. */
export const PHONE_MAX = 11;
export const PHONE_MIN = 10;

/** A phone as the app keeps it: the digits alone, however many (a number too long is not valid, never cut to look valid). A leading "+84" reads as the trunk 0 (a "0" typed after it is the same 0, not a second one); every other sign, a dash, a space, a dot, a bracket or a "+" with no 84 after it, is dropped. */
export function normalisePhone(text: string) {
  const abroad = /^\s*\+\s*84/.test(text);
  const rest = abroad ? text.replace(/^\s*\+\s*84/, '') : text;
  const digits = rest.replace(/\D/g, '');
  return (abroad ? '0' : '') + (abroad ? digits.replace(/^0/, '') : digits);
}

/** What a phone's box holds after a change: the digits, stopped at 11, except while "+84" is being typed out by hand (a lone "+", or "+8"), which stays as typed until it is whole. */
export const phoneTyped = (text: string) =>
  /^\s*\+\s*8?\s*$/.test(text) ? text.trim() : normalisePhone(text).slice(0, PHONE_MAX);

/** Whether a phone is one a person can be called on: from 0, 10 or 11 digits. */
export const phoneIsValid = (text: string) =>
  new RegExp(`^0\\d{${PHONE_MIN - 1},${PHONE_MAX - 1}}$`).test(text);

/** What a form sends for a phone: the stored phone as it was where the box still holds its digits (an older form is not rewritten by a save that never touched it), the box's digits otherwise. */
export const phoneKept = (typed: string, stored: string) =>
  typed === normalisePhone(stored) ? stored : typed;

/** A phone as every screen shows it, `0912-345-678` (11 digits read `0243-456-7890`); one that is not valid is shown as its digits, with no dashes. Any older form of a stored phone is read by the same rule. */
export function phoneShown(text: string) {
  const digits = normalisePhone(text);
  return phoneIsValid(digits)
    ? `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`
    : digits;
}

/** The phone a sign-in name reads as: the digits of something typed with no letter in it (dashes, spaces, a dot, a bracket and "+84" are allowed, as the sign-up's box takes them) that is a valid phone, or null for anything else. The one reading of a company owner's sign-in name, so a code is never taken for a phone and a phone never for a code that holds a letter. */
export function phoneOfName(typed: string) {
  if (/\p{L}/u.test(typed)) return null;
  const digits = normalisePhone(typed);
  return phoneIsValid(digits) ? digits : null;
}
