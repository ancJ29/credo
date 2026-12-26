import {
  limitsPresses,
  type ListSetupDoc,
  NO_LIST_SETUP,
  pressesSentTo,
  type SaveListSetupRequest,
  type SetupList,
} from '@credo/shared';
import { conflict } from '../errors';
import { lineOf } from './flow';
import type { TenantStorage } from './records';
import { type PartName, type PartRecord, readSettings, writePart } from './settings';

/** The version of a list's setup a company has never saved: it reads as no field. */
const NO_LIST_SETUP_VERSION = '';

/** The parts that hold a list's setup, by the list. */
const PART = {
  customers: 'customer-setup',
  products: 'product-setup',
  orders: 'order-fields',
  deliveries: 'delivery-fields',
} as const satisfies Record<SetupList, PartName>;

type Settings = NonNullable<Awaited<ReturnType<typeof readSettings>>>;
const docOf = (settings: Settings | null, list: SetupList): ListSetupDoc => {
  const held = settings?.part(PART[list]);
  return held
    ? { setup: held.record, version: held.v }
    : { setup: NO_LIST_SETUP, version: NO_LIST_SETUP_VERSION };
};

/** A list's setup as the company has it, with the version it was read at (`''`: none saved, no field).
 * A part that does not parse is a fault naming it. */
export async function readListSetup(
  storage: TenantStorage,
  list: SetupList,
): Promise<ListSetupDoc> {
  return docOf(await readSettings(storage), list);
}

/** The own fields of every list, the company's line of steps where it has saved one (none: the
 * page reads the default), and who presses each step where it limits any, as `reader` is sent it (of those
 * left out of a department, the reader alone; the owner all of them), from one read of the settings record. A line the check
 * refuses is a fault naming it, as a part that does not parse is. */
export async function readListFields(
  storage: TenantStorage,
  reader?: Parameters<typeof pressesSentTo>[1],
) {
  const settings = await readSettings(storage);
  const { line, version } = lineOf(settings);
  const presses = settings?.part('presses')?.record;
  const orders = docOf(settings, 'orders').setup.customFields;
  const deliveries = docOf(settings, 'deliveries').setup.customFields;
  return {
    customers: docOf(settings, 'customers').setup.customFields,
    products: docOf(settings, 'products').setup.customFields,
    ...(orders.length === 0 ? {} : { orders }),
    ...(deliveries.length === 0 ? {} : { deliveries }),
    ...(version === null ? {} : { line }),
    ...(limitsPresses(presses) ? { presses: pressesSentTo(presses, reader) } : {}),
  };
}

/**
 * The steps of a list setup's save after the caller's own check, one home for the root's route and
 * the operator's: the version (a 409 holding the setup now), one write of the part alone. Gives the
 * setup before and after, and the setup as served.
 */
export async function saveListSetup(
  storage: TenantStorage,
  list: SetupList,
  body: SaveListSetupRequest,
) {
  const current = await readListSetup(storage, list);
  if (current.version !== body.version) throw conflict(current);
  const after: PartRecord<(typeof PART)[SetupList]> = { customFields: body.setup.customFields };
  const saved = await writePart(
    storage,
    PART[list],
    after,
    body.version === NO_LIST_SETUP_VERSION ? null : body.version,
  );
  if (saved === 'moved') throw conflict(await readListSetup(storage, list));
  return { before: current.setup, after, served: await readListSetup(storage, list) };
}
