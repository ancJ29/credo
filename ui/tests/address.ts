import { decodeState } from '../src/addressState';

/** An address with its `f` state read out as the minified JSON it holds (`?f=eyJ…` becomes `?{"q":"lan"}`), so a test says what the address holds in words; an address with no `f` stays as it is. */
export const readable = (address: string) =>
  address.replace(/([?&])f=([^&#]*)/, (whole, lead: string, value: string) => {
    const state = decodeState(value);
    return state ? `${lead}${JSON.stringify(state)}` : whole;
  });

/** An address as the list writes it for a state: `?f=<base64url JSON>`. */
export { encodeState } from '../src/addressState';
