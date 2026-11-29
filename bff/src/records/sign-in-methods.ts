import { recordKeys, type SignInMethods, signInMethodsSchema } from '@credo/shared';
import type { RecordStore } from './records';

/** A company's sign-in methods as the operator saved them, with the tag they were read at; none for
 * a company with no record, whose methods are the stand-in (`signInMethodsOf`). A record that does
 * not parse is a fault. */
export async function readSignInMethods(
  storage: RecordStore,
  tenantId: string,
): Promise<{ methods: SignInMethods; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).signInMethods);
  if (!found) return null;
  const parsed = signInMethodsSchema.safeParse(found.data);
  if (!parsed.success) throw new Error('the sign-in methods do not parse');
  return { methods: parsed.data, tag: found.tag };
}

/** The operator's save of a company's methods over the tag read (`null`: none saved yet), and a
 * company's making, which writes its first: the record's only writers. */
export async function writeSignInMethods(
  storage: RecordStore,
  tenantId: string,
  methods: SignInMethods,
  tag: string | null,
) {
  return await storage.putRecord(recordKeys.tenant(tenantId).signInMethods, methods, tag);
}
