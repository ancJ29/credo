import { type ListSetupDoc, NO_LIST_SETUP, type SaveListSetupRequest } from '@credo/shared';
import { conflict } from '../errors';
import type { TenantStorage } from './records';
import { type PartName, type PartRecord, readSettings, writePart } from './settings';

/** The version of a list's setup a company has never saved: it reads as no field. */
const NO_LIST_SETUP_VERSION = '';

/** The parts that hold a list's setup, by the list. */
const PART = { customers: 'customer-setup' } as const satisfies Record<string, PartName>;
export type SetupList = keyof typeof PART;

/** A list's setup as the company has it, with the version it was read at (`''`: none saved, no field).
 * A part that does not parse is a fault naming it. */
export async function readListSetup(
  storage: TenantStorage,
  list: SetupList,
): Promise<ListSetupDoc> {
  const held = (await readSettings(storage))?.part(PART[list]);
  return held
    ? { setup: held.record, version: held.v }
    : { setup: NO_LIST_SETUP, version: NO_LIST_SETUP_VERSION };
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
