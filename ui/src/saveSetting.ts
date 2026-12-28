import { type ConfigDoc, sameValue, type TenantConfig } from '@credo/shared';
import type { SettingsCalls } from './parts/SavedSettings';

/**
 * One key of a company's settings saved by a section of a page that has other sections saving the same record, one
 * after another under one bar: the settings are read again, and it is a conflict only where this key moved from what
 * the section was drawn from (`from`) to something else than what is wanted, so that a press again after a lost
 * answer goes through; else the value is laid on the settings as they stand and saved over their version, so what
 * another section has just saved stays. No value takes the key off.
 */
export async function saveSetting<Key extends keyof TenantConfig>(
  calls: { read: () => Promise<ConfigDoc>; save: SettingsCalls['save'] },
  key: Key,
  from: TenantConfig[Key],
  value: TenantConfig[Key] | undefined,
) {
  return saveSettings(calls, [{ key, from, value }]);
}

/**
 * Several keys of one section in one write, so that none is saved without the others, by `saveSetting`'s rule for each.
 */
export async function saveSettings(
  calls: { read: () => Promise<ConfigDoc>; save: SettingsCalls['save'] },
  changes: readonly { key: keyof TenantConfig; from: unknown; value: unknown }[],
) {
  const doc = await calls.read();
  const moved = changes.some(
    ({ key, from, value }) =>
      !sameValue(doc.config[key], from) && !sameValue(doc.config[key], value),
  );
  if (moved) return { kind: 'conflict' as const };
  const config = {
    ...doc.config,
    ...Object.fromEntries(changes.map(({ key, value }) => [key, value])),
  };
  for (const { key, value } of changes) if (value === undefined) delete config[key];
  return calls.save(config, doc.version);
}
