import {
  type DocumentSetupDoc,
  type DocumentSetupKind,
  NO_DOCUMENT_SETUPS,
  type SaveDocumentSetupRequest,
} from '@credo/shared';
import { conflict, HttpError } from '../errors';
import type { TenantStorage } from './records';
import { type PartName, type PartRecord, readSettings, writePart } from './settings';

/** The version of a setup a company has never saved: it reads as the default code. */
const NO_DOCUMENT_SETUP_VERSION = '';

/** The parts that hold a kind's setup, by the kind. */
const PART = {
  orders: 'order-setup',
  deliveries: 'delivery-setup',
} as const satisfies Record<DocumentSetupKind, PartName>;

/** The other kind: the two codes' prefixes may not be the same. */
const OTHER = { orders: 'deliveries', deliveries: 'orders' } as const;

type Settings = NonNullable<Awaited<ReturnType<typeof readSettings>>>;
const docOf = (settings: Settings | null, kind: DocumentSetupKind): DocumentSetupDoc => {
  const held = settings?.part(PART[kind]);
  return held
    ? { setup: held.record, version: held.v }
    : { setup: NO_DOCUMENT_SETUPS[kind], version: NO_DOCUMENT_SETUP_VERSION };
};

/** A kind's setup as the company has it, with the version it was read at (`''`: none saved, the default
 * code). A part that does not parse is a fault naming it. */
export async function readDocumentSetup(
  storage: TenantStorage,
  kind: DocumentSetupKind,
): Promise<DocumentSetupDoc> {
  return docOf(await readSettings(storage), kind);
}

/** How an order's and a request's codes are made now, from one read of the settings record: what the add
 * and the confirm read before they write. */
export async function readDocumentSetups(storage: TenantStorage) {
  const settings = await readSettings(storage);
  return {
    orders: docOf(settings, 'orders').setup,
    deliveries: docOf(settings, 'deliveries').setup,
  };
}

/**
 * The steps of a setup's save after the caller's own check: the other kind's prefix refused (a 400 saying
 * where), the version (a 409 holding the setup now), one write of the part alone. Gives the setup before and
 * after, and the setup as served.
 */
export async function saveDocumentSetup(
  storage: TenantStorage,
  kind: DocumentSetupKind,
  body: SaveDocumentSetupRequest,
) {
  const settings = await readSettings(storage);
  const current = docOf(settings, kind);
  if (current.version !== body.version) throw conflict(current);
  if (docOf(settings, OTHER[kind]).setup.numbering.prefix === body.setup.numbering.prefix) {
    throw new HttpError(400, 'Bad request', {
      details: 'setup.numbering.prefix: the prefix is the other kind’s',
    });
  }
  const after: PartRecord<(typeof PART)[DocumentSetupKind]> = { numbering: body.setup.numbering };
  const saved = await writePart(
    storage,
    PART[kind],
    after,
    body.version === NO_DOCUMENT_SETUP_VERSION ? null : body.version,
  );
  if (saved === 'moved') throw conflict(await readDocumentSetup(storage, kind));
  return { before: current.setup, after, served: await readDocumentSetup(storage, kind) };
}
