import {
  type ConfigDoc,
  isIconKind,
  PICTURE_KINDS,
  pictureAddress,
  type Pictures,
  recordKeys,
  storedOf,
  type TenantConfig,
  tenantConfigSchema,
} from '@credo/shared';
import { readPicture } from './pictures';
import { readSettingsShown } from './settings-shown';
import type { TenantStorage } from './records';

/** The settings as the store holds them: a field this version does not know is kept, a limit tightened
 * since is not checked again, so that the company's whole app never closes on one record. */
const storedConfigSchema = storedOf(tenantConfigSchema);

/** The settings as they stand, with each picture named. */
export async function readConfig(storage: TenantStorage, code: string): Promise<ConfigDoc | null> {
  const found = await storage.getRecord(recordKeys.tenant(storage.tenantId).config);
  if (!found) return null;
  // A config that does not parse throws: the boot stops with a 500, never on another's defaults.
  const config = storedConfigSchema.parse(found.data);
  // Each picture is its own record: the reply names where it is served and the tag it is at.
  const views = await Promise.all(
    PICTURE_KINDS.map(async (kind) => {
      const held = await readPicture(storage, kind);
      // An icon none is stored for is the drawn one, at the settings' version, with no picture's version.
      if (!held)
        return [
          kind,
          isIconKind(kind) ? { address: pictureAddress(code, kind, found.tag), version: '' } : null,
        ] as const;
      return [kind, { address: pictureAddress(code, kind, held.tag), version: held.tag }] as const;
    }),
  );
  // The groups shown ride in the doc only where the operator saved them.
  const shown = await readSettingsShown(storage);
  return {
    config,
    version: found.tag,
    // Named by kind, never by position: a kind inserted in the list moves no other's address.
    pictures: Object.fromEntries(views) as Pictures,
    ...(shown ? { shown: shown.shown } : {}),
  };
}

/** The company's settings written over the version read: `saved`, or `moved` where the settings
 * have changed since. The company's own save and the operator's both write through here. */
export async function writeConfig(
  storage: TenantStorage,
  config: TenantConfig,
  version: string | null,
) {
  return await storage.putRecord(recordKeys.tenant(storage.tenantId).config, config, version);
}
