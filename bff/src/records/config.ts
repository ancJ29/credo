import {
  type ConfigDoc,
  isIconKind,
  PICTURE_KINDS,
  pictureAddress,
  type Pictures,
  pricesOn,
  reconcileOn,
  stockOn,
  type TenantConfig,
} from '@credo/shared';
import { readPicture } from './pictures';
import { readSettings, writePart } from './settings';
import type { TenantStorage } from './records';

/** Whether the company requires a price (`pricesOn` of its settings): one read of the settings record. A company holding no
 * settings is read as one that requires it. */
export async function readPricesRequired(storage: TenantStorage): Promise<boolean> {
  const config = (await readSettings(storage))?.part('config')?.record;
  return config === undefined || pricesOn(config);
}

/** Whether the company manages inventory (`stockOn` of its settings): one read of the settings record. A company holding no
 * settings is read as one that does. */
export async function readStockOn(storage: TenantStorage): Promise<boolean> {
  const config = (await readSettings(storage))?.part('config')?.record;
  return config === undefined || stockOn(config);
}

/** Whether the company's office reconciles drivers' days (`reconcileOn` of its settings): one read of the settings record. A
 * company holding no settings is read as one that does. */
export async function readReconcileOn(storage: TenantStorage): Promise<boolean> {
  const config = (await readSettings(storage))?.part('config')?.record;
  return config === undefined || reconcileOn(config);
}

/** The settings as they stand, with each picture named: one read of the settings record gives the
 * settings and the groups shown, which ride in the doc and are named one by one. */
export async function readConfig(storage: TenantStorage, code: string): Promise<ConfigDoc | null> {
  const settings = await readSettings(storage);
  // A config that does not parse throws: the boot stops with a 500, never on another's defaults.
  const found = settings?.part('config');
  if (!settings || !found) return null;
  const { record: config, v } = found;
  // Each picture is its own record: the reply names where it is served and the tag it is at.
  const views = await Promise.all(
    PICTURE_KINDS.map(async (kind) => {
      const held = await readPicture(storage, kind);
      // An icon none is stored for is the drawn one, at the settings' version, with no picture's version.
      if (!held)
        return [
          kind,
          isIconKind(kind) ? { address: pictureAddress(code, kind, v), version: '' } : null,
        ] as const;
      return [kind, { address: pictureAddress(code, kind, held.tag), version: held.tag }] as const;
    }),
  );
  // The groups shown ride in the doc only where the operator saved them, named one by one: a field a
  // later version added to the part is not sent to anyone.
  const shown = settings.part('settings-shown')?.record;
  return {
    config,
    version: v,
    // Named by kind, never by position: a kind inserted in the list moves no other's address.
    pictures: Object.fromEntries(views) as Pictures,
    ...(shown
      ? {
          shown: {
            branding: shown.branding,
            languages: shown.languages,
            staff: shown.staff,
            customers: shown.customers,
            orders: shown.orders,
            deliveries: shown.deliveries,
            reconcile: shown.reconcile,
            products: shown.products,
            prices: shown.prices,
            stock: shown.stock,
            flow: shown.flow,
          },
        }
      : {}),
  };
}

/** The company's settings written over the version read: the version they now hold, or `moved` where
 * the settings have changed since. The company's own save and the operator's both write through here. */
export async function writeConfig(
  storage: TenantStorage,
  config: TenantConfig,
  version: string | null,
) {
  return await writePart(storage, 'config', config, version);
}
