import { type SignInMethods } from '@credo/shared';
import type { TenantStorage } from './records';
import { readSettings, writePart } from './settings';

/** A company's sign-in methods with the version they were read at. Every company is made with them,
 * so none, or a part that does not parse, is a fault. */
export async function readSignInMethods(
  storage: TenantStorage,
): Promise<{ methods: SignInMethods; version: string }> {
  const held = (await readSettings(storage))?.part('signin-methods');
  if (!held) throw new Error('the sign-in methods do not parse');
  return { methods: held.record, version: held.v };
}

/** The operator's save of a company's methods over the version read: `moved` where they have changed
 * since. */
export async function writeSignInMethods(
  storage: TenantStorage,
  methods: SignInMethods,
  version: string,
) {
  return await writePart(storage, 'signin-methods', methods, version);
}
