import {
  clientCodeSchema,
  type FirstSetupView,
  SIGN_UP_WAITING,
  type UserView,
} from '@credo/shared';
import { type Api, ApiError } from './api';
import { clearCopies, type KeyValue } from './copies';
import type { DeviceStore } from './device';

export const SIGNED_OUT = 401;
const NOT_FOUND = 404;

/** The company's settings, then who is signed in. `unknown` when the address names no code, a
 * malformed one, or a client the BFF does not know; `unavailable` when the service cannot say. A
 * stored handle the BFF refuses is dropped, and the copies its session kept with it; any other failure is
 * not a sign-out. With no handle at all the session went with its tab (a sign-in not remembered), and the
 * copies it kept go too, before anything is asked. */
export async function boot(
  api: Api,
  device: DeviceStore,
  linked: string | null,
  copyStore: KeyValue | undefined,
) {
  if (!device.authId()) void clearCopies(copyStore);
  const named = clientCodeSchema.safeParse(linked ?? device.clientCode());
  if (!named.success) return { kind: 'unknown' } as const;
  // The device belongs to the client its latest link named.
  if (linked !== null) device.setClientCode(named.data);
  try {
    const doc = await api.getConfig();
    let user: UserView | null = null;
    let firstSetup: FirstSetupView | undefined;
    if (device.authId()) {
      try {
        ({ user, firstSetup } = await api.me());
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== SIGNED_OUT) throw error;
        device.clearAuthId();
        void clearCopies(copyStore);
      }
    }
    return { kind: 'ready', doc, user, firstSetup } as const;
  } catch (error) {
    if (error instanceof ApiError && error.status === NOT_FOUND) {
      return { kind: error.detail === SIGN_UP_WAITING ? 'waiting' : 'unknown' } as const;
    }
    return { kind: 'unavailable' } as const;
  }
}
