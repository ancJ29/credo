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
