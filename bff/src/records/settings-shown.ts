import {
  recordKeys,
  type SettingsShown,
  type ShownGroup,
  settingsShownOf,
  settingsShownSchema,
  storedOf,
} from '@credo/shared';
import type { TenantStorage } from './records';

const storedSettingsShownSchema = storedOf(settingsShownSchema);

/** The groups of its Settings a company is shown, as the operator saved them, with the tag they were
 * read at; none for a company with no record, which is shown all of them (`settingsShownOf`). A
 * record that does not parse is a fault, never another's default. */
export async function readSettingsShown(
  storage: TenantStorage,
): Promise<{ shown: SettingsShown; tag: string } | null> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).settingsShown);
  if (!found) return null;
  const parsed = storedSettingsShownSchema.safeParse(found.data);
  if (!parsed.success) throw new Error('the groups shown do not parse');
  return { shown: parsed.data, tag: found.tag };
}

/** The operator's save of the groups a company is shown over the tag read (`null`: none saved yet):
 * the record's only writer. */
export async function writeSettingsShown(
  storage: TenantStorage,
  shown: SettingsShown,
  tag: string | null,
) {
  return await storage.putRecord(recordKeys.tenant(storage.tenantId).settingsShown, shown, tag);
}

/** The groups a company is shown now: the operator's record, or every group where it saved none. */
export async function shownGroupsOf(storage: TenantStorage) {
  return settingsShownOf((await readSettingsShown(storage))?.shown);
}

/** Whether the company is shown a group: its own routes refuse a change to one it is not, whoever
 * sends it. Reading stays open, and the operator's routes never ask. */
export async function groupIsShown(storage: TenantStorage, group: ShownGroup) {
  return (await shownGroupsOf(storage))[group];
}
