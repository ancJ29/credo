/** The address key a list keeps its whole state under: `?f=<base64url of the state's minified JSON>`, so a copied link opens the same result. Nothing is saved on a server. */
export const STATE_KEY = 'f';

/** A state as a value for the address: its minified JSON through UTF-8 (a search holds Vietnamese letters, which `btoa` alone refuses), base64url without padding. */
export function encodeState(state: object): string {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** The state an address value holds, or `null` where it is not base64url, not UTF-8, not JSON or not an object: a bad link reads as nothing set. */
export function decodeState(value: string): Record<string, unknown> | null {
  try {
    if (!/^[A-Za-z0-9_-]*$/.test(value)) return null;
    const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'));
    const text = new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(binary, (char) => char.charCodeAt(0)),
    );
    const state: unknown = JSON.parse(text);
    return typeof state === 'object' && state !== null && !Array.isArray(state)
      ? (state as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** A list's address with its state written in `f`, or no `f` at all for an empty state (a list with nothing set has a bare address). */
export function writeState(state: Record<string, unknown>): URLSearchParams {
  const params = new URLSearchParams();
  if (Object.keys(state).length > 0) params.set(STATE_KEY, encodeState(state));
  return params;
}

/** The state an address holds in `f`: `{}` where there is no `f` or a bad one. */
export const readState = (params: URLSearchParams): Record<string, unknown> =>
  decodeState(params.get(STATE_KEY) ?? '') ?? {};

/** The strings of a state's part: `undefined` where it is not a string. */
export const textOf = (part: unknown): string | undefined =>
  typeof part === 'string' ? part : undefined;

/** The statuses a state's `s` holds: a text is the one status (an old address), a list of texts several; anything else is none. */
export const statusesOf = (part: unknown): string[] =>
  Array.isArray(part)
    ? part.filter((one): one is string => typeof one === 'string' && one !== '')
    : [textOf(part) ?? ''].filter((one) => one !== '');
