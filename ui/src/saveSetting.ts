import { type ConfigDoc, sameValue, type TenantConfig } from '@credo/shared';
import type { SettingsCalls } from './parts/SavedSettings';

/**
 * One key of a company's settings saved by a section of a page that has other sections saving the same record, one
 * after another under one bar: the settings are read again, and it is a conflict only where this key moved from what
 * the section was drawn from (`from`); else the value is laid on the settings as they stand and saved over their
 * version, so what another section has just saved stays. No value takes the key off.
 */
export async function saveSetting<Key extends keyof TenantConfig>(
  calls: { read: () => Promise<ConfigDoc>; save: SettingsCalls['save'] },
  key: Key,
  from: TenantConfig[Key],
  value: TenantConfig[Key] | undefined,
) {
  const doc = await calls.read();
  if (!sameValue(doc.config[key], from)) return { kind: 'conflict' as const };
  const config = { ...doc.config, [key]: value };
  if (value === undefined) delete config[key];
  return calls.save(config, doc.version);
}

/**
 * Several keys of one section in one write, so that none is saved without the others: as `saveSetting`, but a key that
 * holds the wanted value already is no conflict, so that a press again after a lost answer goes through.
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
  return calls.save(config, doc.version);
}
