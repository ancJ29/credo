import { type Presses, type PressesDoc, settledPresses } from '@credo/shared';
import type { TenantStorage } from './records';
import { readSettings, writePart } from './settings';

/** Who presses each step, as the company saved it, with the version it was read at: no step and no version
 * for a company that saved none. */
export async function readPresses(storage: TenantStorage): Promise<PressesDoc> {
  const held = (await readSettings(storage))?.part('presses');
  return held ? { presses: held.record, version: held.v } : { presses: {}, version: null };
}

/** A save of the lists over the version read (`null`: none saved yet): `moved` where they have changed
 * since. The route has checked them; nobody is kept both named and left out. */
export async function writePresses(
  storage: TenantStorage,
  presses: Presses,
  version: string | null,
) {
  return await writePart(storage, 'presses', settledPresses(presses), version);
}
