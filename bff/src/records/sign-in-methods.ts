import { recordKeys, type SignInMethods, signInMethodsSchema, storedOf } from '@credo/shared';
import type { TenantStorage } from './records';

const storedSignInMethodsSchema = storedOf(signInMethodsSchema);

/** A company's sign-in methods with the tag they were read at. Every company is made with them, so
 * none, or a record that does not parse, is a fault. */
export async function readSignInMethods(
  storage: TenantStorage,
): Promise<{ methods: SignInMethods; tag: string }> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).signInMethods);
  const methods = storedSignInMethodsSchema.safeParse(found?.data);
  if (!found || !methods.success) throw new Error('the sign-in methods do not parse');
  return { methods: methods.data, tag: found.tag };
}

/** The operator's save of a company's methods over the tag read. */
export async function writeSignInMethods(
  storage: TenantStorage,
  methods: SignInMethods,
  tag: string,
) {
  return await storage.putRecord(recordKeys.tenant(storage.tenantId).signInMethods, methods, tag);
}
