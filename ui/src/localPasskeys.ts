import {
  authenticationResponseSchema,
  LOCAL_PASSKEY_META,
  LOCAL_PASSKEY_PATH,
  type CeremonyOptions,
} from '@credo/shared';
import type { Passkeys } from './passkeys';

/** The ids of the credentials a ceremony names (a sign-in names none), or null when the list is not
 * a list of credentials. Anything else in the options is the library's own and is not read here. */
function allowedIds(options: CeremonyOptions) {
  const { allowCredentials } = options;
  if (allowCredentials === undefined) return [];
  if (!Array.isArray(allowCredentials)) return null;
  const ids: string[] = [];
  for (const credential of allowCredentials as unknown[]) {
    const id = (credential as { id?: unknown } | null)?.id;
    if (typeof id !== 'string') return null;
    ids.push(id);
  }
  return ids;
}

/**
 * The door to the device's passkeys on `pnpm local`, and the device's own door everywhere else.
 * The local front writes the meta `LOCAL_PASSKEY_META` into the page it serves, naming the data set
 * operator's passkey, and answers `POST LOCAL_PASSKEY_PATH` for it (the private key stays in the
 * front's process). The page asks the front, and the BFF still checks a real passkey answer, in two
 * cases: a sign-in (the options name no credential) and a touch that names the meta's id. Any
 * other call goes to the device: a touch for another operator's passkey, and every `register`.
 * The answer is the operator's door alone: the door keeps the device's own as `device`, which
 * a company's door signs in with, so a company's passkey is asked of the device, never of the front.
 *
 * The meta is believed only at `http://localhost`, the one address `pnpm local` serves: ridge and
 * production are `https` on their own names, so a page there never answers for itself, whatever its
 * bytes say. Off a local page, or with no meta, the device's own door is returned as it is.
 */
export function withLocalPasskey(
  page: Pick<Document, 'querySelector'>,
  at: Pick<Location, 'protocol' | 'hostname'>,
  device: Passkeys,
  send: typeof fetch = (input, init) => fetch(input, init),
): Passkeys {
  const id = page.querySelector(`meta[name="${LOCAL_PASSKEY_META}"]`)?.getAttribute('content');
  if (!id || at.protocol !== 'http:' || at.hostname !== 'localhost') return device;
  const ours = (options: CeremonyOptions) => {
    const allowed = allowedIds(options);
    return allowed !== null && (allowed.length === 0 || allowed.includes(id));
  };
  return {
    register: device.register,
    device,
    authenticate: async (options) => {
      if (!ours(options)) return await device.authenticate(options);
      const answer = await send(LOCAL_PASSKEY_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(options),
      });
      // A failure is a plain error, which the page words as the service being unavailable: never
      // "not given", which would read as the person saying no.
      if (!answer.ok) throw new Error(`the local passkey answered ${answer.status}`);
      return authenticationResponseSchema.parse(await answer.json());
    },
  };
}
