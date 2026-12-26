import { isDeepStrictEqual } from 'node:util';
import {
  type ClientListItem,
  clientCodeSchema,
  clientLinkPath,
  CStorageError,
  baseSetup,
  type CompanyFile,
  DEFAULT_NUMBERING,
  mergePresses,
  withKeptPeople,
  savedColourSlots,
  type StoredStaffSetup,
  employeeSchema,
  EVERY_SIGN_IN_METHOD,
  HOME_BOX,
  isMoving,
  newestFirst,
  NO_SWITCHES,
  STARTING_SETTINGS,
  STARTING_SHOWN,
  STARTING_SWITCHES,
  nextCode,
  PERSON_KIND,
  stamped,
  type CStorageClient,
  type SettingsShown,
  type SignInMethods,
  type StaffSwitches,
  STARTING_SIGN_IN_METHODS,
  startingConfig,
  type StoredClient,
  recordKeys,
  ROOT_NAME,
  storedClientDeletionSchema,
  storedClientSchema,
  type StoredUser,
  type TenantConfig,
  tenantConfigSchema,
} from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { hashPassword, madePassword } from '../calling/password';
import { HttpError } from '../errors';
import { newId, newVersion } from '../ids';
import { newSettings, type PartName, plain } from './settings';
import { codeIsHeld } from './sign-ups';
import {
  type RecordStore,
  every,
  type StoreOfLine,
  type TenantStorage,
  tenantStorage,
} from './records';

export { ROOT_NAME, startingConfig };

/** A write that must find nothing there. The id is fresh, so a record already under it is a fault
 * of the store and not a caller's to settle: it surfaces as an unavailable store. */
export async function createRecord(storage: RecordStore, key: string, data: unknown) {
  if ((await storage.putRecord(key, data, null)) === 'moved') {
    throw new CStorageError(412, 'a record already sat under a fresh id');
  }
}

/** Whether a company's settings record holds what `createClient` leaves and nothing else: its settings
 * as `startingConfig` makes them under the index's name, whole, the sign-in methods as they are, and
 * the switches all off. A part of any other name (a staff setup, the groups shown, one this version
 * does not know) is the company's own, so the record is not as made. */
export function settingsAsMade(data: unknown, name: string) {
  if (!plain(data)) return false;
  // The parts it keeps as made, by the names of `PARTS`: one renamed there does not compile here.
  const config = 'config' satisfies PartName;
  const methods = 'signin-methods' satisfies PartName;
  const switches = 'staff-switches' satisfies PartName;
  return Object.entries(data).every(([part, held]) => {
    const record = plain(held) ? held.record : undefined;
    if (part === config)
      return isDeepStrictEqual(tenantConfigSchema.safeParse(record).data, startingConfig(name));
    if (part === methods) return true;
    if (part === switches) return isDeepStrictEqual(record, NO_SWITCHES);
    return false;
  });
}

type NewClient = {
  code: string;
  name: string;
  madeAt: number;
  settings?: Partial<TenantConfig>;
  /** The company's logo as a data URL, written as its `logo` picture: the operator's create gives none, the data set's does. */
  logo?: string;
  /** The box the company lives on: its settings and root are written there and its line names
   * it. None, they sit in `storage` and the line names no box. */
  box?: { name: string; storage: CStorageClient };
  /** The company's sign-in methods: the operator's create and a sign-up's approval give the starting
   * ones; none given is all four on. */
  methods?: SignInMethods;
  /** What the company keeps of a person besides the name and the code; none given is every item off. */
  switches?: StaffSwitches;
  /** Whether the company starts with the layer every person has (`baseSetup`), no department
   * and no position, written as its staff setup: the operator's create and a sign-up's approval
   * say so, the data set, the demo and the terminal's making do not. */
  base?: boolean;
  /** The sections of its Settings the company's root may set: the operator's create and a sign-up's
   * approval start with Branding alone; none given writes none, which is every section open. */
  shown?: SettingsShown;
  /** Whether the owner is asked the first setup when she signs in: the operator's create and a
   * sign-up's approval say so, the data set, the demo and the terminal's making do not. */
  firstSetup?: boolean;
  /** The phone number of a company that signed itself up, kept as its owner's sign-in name, in a
   * record of its own: the approval hands it, nothing else does. */
  ownerPhone?: string;
  /** The company's owner, who becomes its first person (NV-001, no department, position or right of
   * her own) and the one the root's record links to: the operator's create and a sign-up's approval
   * give her, the data set, the demo and the terminal's making none, which leaves a root with no
   * person. `phone` is her number, kept only where it is a real one. */
  owner?: { name: string; phone?: string };
  /** A group's settings file the company starts from, laid over what it starts with without one. */
  file?: CompanyFile;
};

/** The staff setup of a company made from a file: its departments and positions with ids and colours made
 * here, over the new company's common layer, with its own fields and numbering. */
function setupOfFile({ departments, positions, customFields, numbering }: CompanyFile['staff']) {
  const made = <T extends object>(unit: T) => ({ ...unit, id: newId() });
  return {
    departments: savedColourSlots(departments.map(made), []),
    positions: positions.map(made),
    ...(customFields ? { customFields } : {}),
    ...(numbering ? { numbering } : {}),
    base: baseSetup().base,
    extra: {},
  } as StoredStaffSetup;
}

/** What a new company starts with, however it is made: by the operator's create or by a sign-up's approval. */
export const STARTING_COMPANY = {
  methods: STARTING_SIGN_IN_METHODS,
  base: true,
  shown: STARTING_SHOWN,
  settings: STARTING_SETTINGS,
  switches: STARTING_SWITCHES,
  firstSetup: true,
} satisfies Partial<NewClient>;

/** The records a company is made of, written in the one order: the settings, the root under the hash
 * `rootHash` makes, then the code's index, last and only if none. `ownRequest` is the approval of the
 * sign-up that waits on the code, which then does not hold it against itself. */
async function writeClient(
  storage: CStorageClient,
  {
    code,
    name,
    madeAt,
    settings = {},
    logo,
    box,
    methods = EVERY_SIGN_IN_METHOD,
    base,
    shown,
    firstSetup,
    switches = NO_SWITCHES,
    ownerPhone,
    owner,
    file,
  }: NewClient,
  rootHash: () => Promise<string>,
  ownRequest: boolean,
): Promise<{ id: string } | 'taken'> {
  // A code kept back, a client's, one a deletion still unfinished holds (or its records would be
  // left with no way to finish them), or one a sign-up waits on, is taken.
  if (await codeIsHeld(storage, code, !ownRequest)) return 'taken';
  const id = newId();
  const keys = recordKeys.tenant(id);
  const company = tenantStorage(box?.storage ?? storage, id);
  const config = startingConfig(name, { ...settings, ...file?.settings });
  const staff = file ? setupOfFile(file.staff) : base ? baseSetup() : null;
  // The owner is the first person: her number is the first the code's numbering gives.
  const person = owner
    ? employeeSchema.parse({
        id: newId(),
        code: nextCode(staff?.numbering ?? DEFAULT_NUMBERING, []),
        name: owner.name,
        department: null,
        position: null,
        permissions: {},
        archived: false,
        extra: owner.phone === undefined ? {} : { phone: owner.phone },
      })
    : null;
  const root: StoredUser = {
    passwordHash: await rootHash(),
    root: true,
    employeeId: person?.id ?? null,
    passwordAt: 0,
    generation: '',
  };
  // What a company is, its settings first: a stop after leaves a record no index names.
  await createRecord(
    company,
    keys.settings,
    newSettings({
      config,
      'signin-methods': file?.signInMethods ?? methods,
      'staff-switches': file?.staffSwitches ?? switches,
      ...(shown ? { 'settings-shown': { ...shown, ...file?.shown } } : {}),
      ...(staff ? { 'staff-setup': staff } : {}),
      // The first setup is asked of the owner of a company made so, never of the data set's or the terminal's.
      ...(firstSetup ? { 'first-setup': { made: { state: 'open' as const }, quiet: [] } } : {}),
      ...(file?.customerFields ? { 'customer-setup': { customFields: file.customerFields } } : {}),
      ...(file?.productFields ? { 'product-setup': { customFields: file.productFields } } : {}),
      ...(file?.orderFields ? { 'order-fields': { customFields: file.orderFields } } : {}),
      ...(file?.deliveryFields
        ? { 'delivery-fields': { customFields: file.deliveryFields } }
        : {}),
      ...(file?.line ? { line: file.line } : {}),
      ...(staff && file?.presses
        ? { presses: withKeptPeople(mergePresses(file.presses, {}, staff.departments), {}) }
        : {}),
    }),
  );
  // Her person, then the root's with the link: she signs in by the root's record, and no sign-in is
  // kept for her person. A stop after the person leaves records nobody can reach and a free address,
  // as a stop after the root does.
  if (person) {
    await createRecord(company, keys.employees, {
      records: [{ v: newVersion(), record: stamped(PERSON_KIND, person) }],
    });
  }
  await createRecord(company, keys.user(ROOT_NAME), root);
  if (logo !== undefined) await createRecord(company, keys.picture('logo'), { picture: logo });
  if (ownerPhone) await createRecord(company, keys.ownerPhone, { phone: ownerPhone });
  const index: StoredClient = { id, name, madeAt, ...(box ? { box: box.name } : {}) };
  const saved = await storage.putRecord(recordKeys.client(code), index, null);
  return saved === 'moved' ? 'taken' : { id };
}

/** Makes the root's first password, by the app's rule, and writes the client with its hash alone; `fromSignUp` is `writeClient`'s last flag. The password is returned here once. */
async function madeWithPassword(
  storage: CStorageClient,
  client: NewClient,
  fromSignUp: boolean,
): Promise<{ id: string; password: string } | 'taken'> {
  const password = madePassword();
  const made = await writeClient(storage, client, () => hashPassword(password), fromSignUp);
  return made === 'taken' ? 'taken' : { id: made.id, password };
}

/**
 * Makes a client: its settings and its root under a freshly minted id, then the code's index. The
 * index is written last, and with `If-None-Match: *`, so it alone makes the client: a failure
 * before it leaves the code free, and two operators racing for a code leave one winner. The
 * records of the loser stay unreachable, a few hundred bytes. The root's first password is
 * returned here and stored as its hash alone. `settings` replaces the starting settings, for the
 * local stack's demo client; the operator's route never passes any. `madeAt` is the time the
 * index records, from the caller's clock: the route's is the BFF's own, never a request's.
 * `'taken'` means the code names a client already, or is one kept back for the app's own address
 * (`KEPT_CODES`), and nothing was written.
 */
export async function createClient(
  storage: CStorageClient,
  client: NewClient,
): Promise<{ id: string; password: string } | 'taken'> {
  return madeWithPassword(storage, client, false);
}

/** The approval of a company's own sign-up: the root's first password is made here, by the app's rule,
 * returned once and stored as its hash alone. */
export async function createClientFromSignUp(
  storage: CStorageClient,
  client: NewClient,
): Promise<{ id: string; password: string } | 'taken'> {
  // Only the approval of a sign-up makes a company this way.
  return madeWithPassword(storage, { ...client, ...STARTING_COMPANY }, true);
}

/**
 * Every client on this stack, as the operator is shown them: the code, the name as made, the time
 * it was made (null for an index written before the time was kept) and the link's path, newest
 * first. It reads the index alone, never a client's own records. Never a short list that looks
 * whole: more than c-storage returns, or a record or key that does not parse, is an error that
 * names the kind and not the key.
 */
export async function listClients(storage: CStorageClient): Promise<ClientListItem[]> {
  const listed = await every(storage, recordKeys.clientPrefix, storedClientSchema, 'client index');
  return listed
    .map(({ key, record: index }) => {
      const code = clientCodeSchema.safeParse(key.slice(recordKeys.clientPrefix.length));
      if (!code.success) throw new Error('a client index key holds no client code');
      return {
        code: code.data,
        name: index.name,
        madeAt: index.madeAt ?? null,
        link: clientLinkPath(code.data),
        box: index.box ?? HOME_BOX,
        ...(index.move
          ? {
              move: {
                form: index.move.form,
                box: index.move.form === 'copying' ? index.move.to : index.move.box,
              },
            }
          : {}),
      };
    })
    .sort(newestFirst);
}

/**
 * The client an operator's call names by its code: the code parsed (400 if malformed), its index
 * read (404 if unknown) and its store for an act (409 while it moves). Gives the company's id and
 * the store that holds its records.
 */
export async function clientOfCode(
  { storage, storeOfLine }: { storage: CStorageClient; storeOfLine: StoreOfLine },
  request: FastifyRequest,
  code: string,
) {
  const parsed = clientCodeSchema.safeParse(code);
  if (!parsed.success) throw new HttpError(400, 'Bad request');
  const index = await storage.getRecord(recordKeys.client(parsed.data));
  if (!index) throw new HttpError(404, 'Unknown client');
  const line = storedClientSchema.parse(index.data);
  return { id: line.id, held: tenantStorage(storeOfLine(line, 'act', request.log), line.id) };
}

/** How many companies each box holds, by the box their line names (none is the home box). Boxes
 * with no company are absent; it reads the index alone, as `listClients` does. */
export async function companiesByBox(storage: CStorageClient): Promise<Map<string, number>> {
  const listed = await every(storage, recordKeys.clientPrefix, storedClientSchema, 'client index');
  const counts = new Map<string, number>();
  for (const { record } of listed) {
    const box = record.box ?? HOME_BOX;
    counts.set(box, (counts.get(box) ?? 0) + 1);
  }
  return counts;
}

/** The most records one press of a deletion removes, so one request ends well inside the BFF's
 * time and the page presses again for the rest. */
export const DELETE_BOUND = 200;
/** How many of a press's removals run at once. */
const DELETE_AT_ONCE = 20;

/** A caller that hands no box sweeps `storage` alone, so a company named on another box is refused
 * by name, before any write: its records would stay on that box, named by nothing. */
function refuseOtherBox(
  code: string,
  named: string | undefined,
  handed: CStorageClient | undefined,
) {
  if (!handed && named && named !== HOME_BOX) {
    throw new Error(
      `the company ${code} is on the box ${named}, not the one this was handed: nothing was deleted`,
    );
  }
}

/**
 * Deletes a client whole, as the mirror of `createClient`. With the client's index in hand (read
 * with its tag), it writes the deletion record first, then removes the index only if it is still as
 * it was read: the one door into the client, so from that write the client is out of the list and
 * every session of it is refused at its next step. An index that changed in the meantime (the code
 * deleted and made again by another operator) is another client, which nobody confirmed:
 * `'moved'`, and nothing is swept. An earlier deletion of another tenant under this code, still
 * unfinished, is `'busy'`, and the deletion record is written only over what was read. With no
 * index (`null`) it resumes from the deletion record a press before left, or answers `'unknown'`
 * where there is none. Then it removes up to `DELETE_BOUND` of the records under the tenant's
 * prefix and answers how many are left; the deletion record goes only when a list of the prefix
 * comes back empty. The caller has checked everything before this writes.
 */
export async function deleteClient(
  storage: CStorageClient,
  {
    code,
    index,
    by,
    now,
    box,
  }: {
    code: string;
    index: (StoredClient & { tag: string }) | null;
    by: string;
    now: () => number;
    /** The box the company sits on, as the caller read it from the line (or the deletion record):
     * its store, which every record of the company is listed and removed in. None, `storage`, and
     * a line or a deletion record naming another box is then refused (an Error), nothing written. */
    box?: CStorageClient;
  },
): Promise<{ left: number } | 'unknown' | 'busy' | 'moved'> {
  const key = recordKeys.clientDeletion(code);
  let deletion;
  if (index) {
    // Whatever store is handed: a company that is moving has records on two boxes, and a sweep of
    // one would leave the other named by nothing.
    if (isMoving(index)) {
      throw new Error(
        `the company ${code} is moving to another box: nothing was deleted, stop or finish the move first`,
      );
    }
    refuseOtherBox(code, index.box, box);
    const prior = await storage.getRecord(key);
    if (prior && storedClientDeletionSchema.parse(prior.data).id !== index.id) return 'busy';
    deletion = {
      id: index.id,
      name: index.name,
      by,
      startedAt: now(),
      ...(index.box && index.box !== HOME_BOX ? { box: index.box } : {}),
    };
    if ((await storage.putRecord(key, deletion, prior?.tag ?? null)) === 'moved') return 'busy';
    if ((await storage.removeRecord(recordKeys.client(code), index.tag)) === 'moved') {
      if (!prior) await storage.removeRecord(key);
      return 'moved';
    }
  } else {
    const held = await storage.getRecord(key);
    if (!held) return 'unknown';
    deletion = storedClientDeletionSchema.parse(held.data);
    refuseOtherBox(code, deletion.box, box);
  }
  const swept = await sweepCompany(tenantStorage(box ?? storage, deletion.id));
  if (swept.empty) {
    await storage.removeRecord(key);
    return { left: 0 };
  }
  return { left: swept.left };
}

/**
 * One press of a sweep: removes up to `DELETE_BOUND` of the records under the company's prefix on
 * the box `company` is over, and answers how many are left, and whether a list of the prefix came
 * back empty (the only sign the sweep is done). The delete and the move's sweep of a box both call
 * it; what ends the act (the deletion record, the line's mark) is the caller's.
 */
export async function sweepCompany(company: TenantStorage) {
  const prefix = recordKeys.tenant(company.tenantId).all;
  const listed = await company.listRecords(prefix);
  const batch = listed.records.slice(0, DELETE_BOUND);
  for (let from = 0; from < batch.length; from += DELETE_AT_ONCE) {
    await Promise.all(
      batch.slice(from, from + DELETE_AT_ONCE).map((record) => company.removeRecord(record.key)),
    );
  }
  const rest = await company.listRecords(prefix);
  return { left: rest.records.length, empty: rest.records.length === 0 && !rest.more };
}
