import { recordKeys, type SettingsShown, settingsShownSchema } from '@credo/shared';
import type { RecordStore } from './records';

/** The groups of its Settings a company is shown, as the operator saved them, with the tag they were
 * read at; none for a company with no record, which is shown all of them (`settingsShownOf`). A
 * record that does not parse is a fault, never another's default. */
export async function readSettingsShown(
  storage: RecordStore,
  tenantId: string,
): Promise<{ shown: SettingsShown; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(tenantId).settingsShown);
  if (!found) return null;
  const parsed = settingsShownSchema.safeParse(found.data);
  if (!parsed.success) throw new Error('the groups shown do not parse');
  return { shown: parsed.data, tag: found.tag };
}

/** The operator's save of the groups a company is shown over the tag read (`null`: none saved yet):
 * the record's only writer. */
export async function writeSettingsShown(
  storage: RecordStore,
  tenantId: string,
  shown: SettingsShown,
  tag: string | null,
) {
  return await storage.putRecord(recordKeys.tenant(tenantId).settingsShown, shown, tag);
}
