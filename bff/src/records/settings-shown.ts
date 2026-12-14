import { type SettingsShown, type ShownGroup, settingsShownOf } from '@credo/shared';
import type { TenantStorage } from './records';
import { readSettings, writePart } from './settings';

/** The groups of its Settings a company is shown, as the operator saved them, with the version they
 * were read at; none for a company that saved none, which is shown all of them (`settingsShownOf`). A
 * part that does not parse is a fault, never another's default. */
export async function readSettingsShown(
  storage: TenantStorage,
): Promise<{ shown: SettingsShown; version: string } | null> {
  const held = (await readSettings(storage))?.part('settings-shown');
  return held ? { shown: held.record, version: held.v } : null;
}

/** The operator's save of the groups a company is shown over the version read (`null`: none saved
 * yet): `moved` where they have changed since. */
export async function writeSettingsShown(
  storage: TenantStorage,
  shown: SettingsShown,
  version: string | null,
) {
  return await writePart(storage, 'settings-shown', shown, version);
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
