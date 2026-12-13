import { decodeState } from '../src/addressState';
import { type Criteria, criteriaOf, paramsOf } from '../src/staffFilter';

/** An address with its `f` state read out as the minified JSON it holds (`?f=eyJ…` becomes `?{"q":"lan"}`), so a test says what the address holds in words; an address with no `f` stays as it is. */
export const readable = (address: string) =>
  address.replace(/([?&])f=([^&#]*)/, (whole, lead: string, value: string) => {
    const state = decodeState(value);
    return state ? `${lead}${JSON.stringify(state)}` : whole;
  });

/** The staff list's address narrowed so, as the list itself writes it: a test's and a walk's one way to open it narrowed. */
export const staffAt = (criteria: Partial<Criteria>) =>
  `/staff?${paramsOf({ ...criteriaOf(new URLSearchParams()), ...criteria })}`;

/** An address as the list writes it for a state: `?f=<base64url JSON>`. */
export { encodeState } from '../src/addressState';
