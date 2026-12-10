import {
  type ConfigDoc,
  isIconKind,
  PICTURE_KINDS,
  pictureAddress,
  type Pictures,
  recordKeys,
  storedConfigSchema,
  type TenantConfig,
  tenantConfigSchema,
} from '@credo/shared';
import { HttpError } from '../errors';
import { readPicture, writePicture } from './pictures';
import { readSettingsShown } from './settings-shown';
import type { TenantStorage } from './records';

/** How often a read finishes the move of an inline logo before it gives up: the settings moving under
 * it (another read's finish, a save) is read again, and three such moves in a row is a fault. */
const MOVE_READS = 3;

/**
 * The settings as they stand, with each picture named. A company's logo stored inline (before the
 * pictures were records of their own) is moved here, under every boot, save and conflict that reads:
 * the picture is written first and create-only, so one already there (a newer upload, or another
 * read's move) is kept; then the settings are rewritten without the field, on the tag read. An
 * interruption between the two writes leaves the inline logo and the next read finishes the move.
 * No activity entry: no person changed anything.
 */
export async function readConfig(storage: TenantStorage, code: string): Promise<ConfigDoc | null> {
  const key = recordKeys.tenant(storage.tenantId).config;
  for (let read = 0; read < MOVE_READS; read += 1) {
    const found = await storage.getRecord(key);
    // A config that does not parse throws: the boot stops with a 500, never on another's defaults.
    if (!found) return null;
    const { logo, ...stored } = storedConfigSchema.parse(found.data);
    if (!('logo' in (found.data as object))) {
      // Each picture is its own record: the reply names where it is served and the tag it is at.
      const views = await Promise.all(
        PICTURE_KINDS.map(async (kind) => {
          const held = await readPicture(storage, kind);
          // An icon none is stored for is the drawn one, at the settings' version, with no picture's version.
          if (!held)
            return [
              kind,
              isIconKind(kind)
                ? { address: pictureAddress(code, kind, found.tag), version: '' }
                : null,
            ] as const;
          return [
            kind,
            { address: pictureAddress(code, kind, held.tag), version: held.tag },
          ] as const;
        }),
      );
      // The groups shown ride in the doc only where the operator saved them.
      const shown = await readSettingsShown(storage, storage.tenantId);
      return {
        config: tenantConfigSchema.parse(stored),
        version: found.tag,
        // Named by kind, never by position: a kind inserted in the list moves no other's address.
        pictures: Object.fromEntries(views) as Pictures,
        ...(shown ? { shown: shown.shown } : {}),
      };
    }
    // A logo of null is dropped alike: nothing to keep. A picture there is kept over this one.
    if (logo) await writePicture(storage, 'logo', { picture: logo }, null);
    await storage.putRecord(key, stored, found.tag);
  }
  throw new HttpError(503, 'Service unavailable');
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
