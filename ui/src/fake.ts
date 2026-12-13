import {
  type ConfigDoc,
  changesHiddenGroup,
  CREDO_COLOUR,
  drawIcon,
  type PictureKind,
  pngOf,
  storedDeflate,
  isIconKind,
  addCustomerRequestSchema,
  CUSTOMER_NUMBERING,
  importCustomerRowSchema,
  importProductRowSchema,
  PRODUCT_NUMBERING,
  type Numbering,
  addDays,
  deviceNameOf,
  codeCandidates,
  codeFromName,
  KEPT_CODES,
  SIGN_UP_WAITING,
  SIGN_UPS_WAITING_MAX,
  type PasskeyItem,
  passkeyNameSchema,
  type WaitingSignUp,
  type ActionId,
  addedNewestFirst,
  addOperatorRequestSchema,
  deleteClientRequestSchema,
  moveClientRequestSchema,
  deleteOperatorRequestSchema,
  operatorLinkRequestSchema,
  addProductRequestSchema,
  byCode,
  can,
  REF_SEES,
  type Ref,
  type CancelRequest,
  type ClientListItem,
  type CloseDayRequest,
  customerSchema,
  clientLinkPath,
  joinLinkPath,
  driverDay,
  type DeliveryRequest,
  deliveryRequestSchema,
  filledFrom,
  deliveryIdsOf,
  orderActsOf,
  type Customer,
  type CustomerDoc,
  type Driver,
  type ClientStaffSetupReply,
  type Employee,
  type EmployeeDoc,
  gapOf,
  HISTORY_PAGE,
  handedInSchema,
  type ImportResult,
  keptSetupParts,
  savedColourSlots,
  type SaveStaffSetupRequest,
  type StaffSetupDoc,
  layersOf,
  newestFirst,
  type OperatorItem,
  sameOperatorName,
  newestOrdersFirst,
  nextCode,
  numberText,
  type Order,
  ORDER_LIST_DAYS,
  ORDER_PREFIX,
  orderSchema,
  DELETED_KEY,
  isDeleted,
  keptPerson,
  ownLineOf,
  personActorId,
  personFor,
  personLineOf,
  type ReadEntry,
  type PermissionId,
  type PhotoReply,
  GONE_CUSTOMER,
  goneProduct,
  priceLines,
  photoAddressRequestSchema,
  proofIsValid,
  normaliseEmployeeCode,
  baseSetup,
  withoutBase,
  normaliseSignInName,
  normalisePhone,
  phoneOfName,
  passwordIsValid,
  type Product,
  type ProductDoc,
  productSchema,
  INVITE_DAYS,
  inviteLink,
  QR_MINUTES,
  qrLink,
  type Reconciliation,
  reconciliationSchema,
  REQUEST_PREFIX,
  resolvePermissions,
  sameIds,
  type SaveOrderRequest,
  type SendOrderRequest,
  HOME_BOX,
  type MoveClientReply,
  sendableOn,
  saveConfigRequestSchema,
  saveStaffSwitchesRequestSchema,
  clientSettingsShownReplySchema,
  type ClientSettingsShownReply,
  saveClientSettingsShownRequestSchema,
  settingsShownOf,
  clientSignInMethodsReplySchema,
  type ClientSignInMethodsReply,
  saveClientSignInMethodsRequestSchema,
  type SignInMethods,
  signInMethodsOf,
  STARTING_SIGN_IN_METHODS,
  withSignInMethods,
  type StaffSwitchesReply,
  staffSwitchesReplySchema,
  setRootPasswordRequestSchema,
  sha256Hex,
  namesHeldTwice,
  staffConfig,
  type StaffSetup,
  staffSwitchesOf,
  withSwitches,
  type TenantConfig,
  type UserView,
  waitAfter,
  type StaffUnit,
} from '@credo/shared';
import {
  DEMO_BOXES,
  DEMO_CLIENTS,
  DEMO_CODE,
  DEMO_CONFIG,
  DEMO_LOGO,
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_DELIVERY_PHOTOS,
  DEMO_DRIVER_QR_SECRET,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
  DEMO_QR_SECRET,
  DEMO_EMPLOYEES,
  DEMO_INVITED_NAME,
  DEMO_JOIN_TOKEN,
  DEMO_OPERATOR_ID,
  DEMO_PASSKEYS,
  DEMO_PERSON_PASSKEYS,
  DEMO_PERSON_PASSKEYS_CODE,
  DEMO_SIGN_UPS,
  DEMO_PHOTOS,
  DEMO_RECONCILIATIONS,
  DEMO_ROOT_NAME,
  DEMO_SERVICES,
  DEMO_STAFF_SETUP,
  OPERATOR_NAME,
  DEMO_TEAM,
} from '@credo/shared/demo';
import {
  type Api,
  ApiError,
  type ChangePasswordResult,
  type CloseDayResult,
  type DeliveryResult,
  type PhotoAddressResult,
  type OrderResult,
  type SaveClientSignInMethodsResult,
  type SaveSettingsShownResult,
  type PictureResult,
  type SaveClientSettingsResult,
  type SaveClientStaffSetupResult,
  type SaveStaffSwitchesResult,
} from './api';
import { createDeviceStore } from './device';
import { type Passkeys, PasskeyAlreadyHere, PasskeyNotGiven } from './passkeys';

/** The statuses the address may ask the fake to answer, once. */
const STATUSES = [401, 403, 404, 409, 503] as const;
type Status = (typeof STATUSES)[number];

/** What the authenticator may be asked to answer instead of a passkey: it was not given. */
const NOT_GIVEN = 'notGiven';

/** What a call may be asked to do instead of an answer: nothing at all, as when the BFF is down. */
const SILENT = 'silent';

/** Where the fake's photo store would be: a name no one answers, so a picture that was not sent
 * leads nowhere. The pictures that were sent are their own data URLs. */
const PHOTO_STORE = 'https://photos.invalid';

/** The phone another person's save gives a person when the cue `saveEmployee:409` makes the next save lose. */
const SOMEONE_FIRST_PHONE = '0903 111 999';

/** One call and the status it answers once: `?cue=saveConfig:409`. The authenticator's is
 * `passkey:notGiven`, and `operatorServices:silent` is a call nothing answers. */
export type Cue = { call: string; status: Status | typeof NOT_GIVEN | typeof SILENT };

/** The cue an address names, or null for none or one the fake does not know. */
export function parseCue(raw: string | null): Cue | null {
  const [call, status] = (raw ?? '').split(':');
  const found = ([...STATUSES, NOT_GIVEN, SILENT] as const).find(
    (known) => String(known) === status,
  );
  return call && found ? { call, status: found } : null;
}

const OPTIONS = { options: { challenge: 'fake-challenge' }, token: 'fake.token' };
const DEMO_OPERATOR = { id: DEMO_OPERATOR_ID, name: OPERATOR_NAME };
const INVITED_OPERATOR = { id: '00000000-0000-4000-8000-000000000202', name: DEMO_INVITED_NAME };

/** The credential the fake authenticator answers every ceremony with. */
const CREDENTIAL = {
  id: 'fake-credential',
  rawId: 'fake-credential',
  type: 'public-key' as const,
  response: {},
  clientExtensionResults: {},
};

/** The fake device, which a test may tell what it already holds, as a real one holds the passkeys
 * made on it. */
export type FakePasskeys = Passkeys & {
  /** The device now holds the credential with this id. */
  hold: (id: string) => void;
};

/** The device's passkeys, faked: each ceremony answers a fixed credential after a tick, as the
 * device would after a touch. The cue `passkey:notGiven` makes the first one not given. A device
 * that holds a credential the options exclude refuses a registration as a real one does, with
 * "already here"; a fake device holds none until a test says so. */
export function createFakePasskeys({ cue }: { cue: Cue | null }): FakePasskeys {
  let notGiven = cue?.call === 'passkey' && cue.status === NOT_GIVEN;
  const held = new Set<string>();
  const tick = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (notGiven) {
      notGiven = false;
      throw new PasskeyNotGiven();
    }
    return CREDENTIAL;
  };
  return {
    register: async (options) => {
      const excluded = Array.isArray(options.excludeCredentials) ? options.excludeCredentials : [];
      if (excluded.some((credential: { id?: unknown }) => held.has(String(credential.id)))) {
        // What the browser's own refusal (`InvalidStateError`) is read as.
        throw new PasskeyAlreadyHere();
      }
      return await tick();
    },
    authenticate: tick,
    hold: (id) => void held.add(id),
  };
}

const WEEK = 7 * 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
/** The handle of the operator who joined by the data set's link, apart from the data set's own. */
const JOINED_HANDLE = 'fake.operator.joined';
/** The key a join makes, which signs the joined operator in. */
const JOINED_PASSKEY = 'fake-passkey-first';
const ROOT: UserView = { name: DEMO_ROOT_NAME, root: true, permissions: {} };
/** The owner of a company's first day: its first person, whom the root's record links. Her id is fixed so a scene reads the same each time. */
const OWNER_ID = '0b7e9c52-6f3a-4d1e-9a40-3c1f8e2d7b65';
const OWNER_NAME = 'Nguyễn Thị Hoa';
/** The root as the owner sees herself: a person's name, every right, and `person` said. */
const OWNER_ROOT: UserView = { name: OWNER_NAME, root: true, permissions: {}, person: true };
/** The password every fake sign-in hands out, since none is ever checked. */
const MADE_PASSWORD = 'Fake-password-1!';
/** A staff member's handle is this and their id; the root's is the bare prefix. */
const STAFF_HANDLE = 'fake.session.';

type Options = {
  /** Where the fake finds out whether this device holds a handle. */
  device: Pick<ReturnType<typeof createDeviceStore>, 'authId' | 'operatorAuthId'> &
    Partial<Pick<ReturnType<typeof createDeviceStore>, 'clientCode'>>;
  cue: Cue | null;
  /** The company has turned on sign-in by QR code, which the data set leaves off, and saved the email's on. */
  signIns?: boolean;
  /** A deploy half done: c-storage runs the newer build the others have not reached. */
  drift?: boolean;
  /** No one is allowed to deliver yet: the data set's drivers' departments lack the right. */
  noDrivers?: boolean;
  /** The company has no person yet: the staff list is empty, to be seen on its own. */
  noStaff?: boolean;
  /** The company has no customer, no product and no order yet: a new company's first day. */
  empty?: boolean;
  /** The demo company's methods, where none are kept, are kept with QR code off: a scene's door
   * without its QR button. */
  noQr?: boolean;
  /** The week's waiting request of the second driver was delivered without its picture: the driver
   * asked where to send it and never sent, so its address leads nowhere. */
  photoLost?: boolean;
  /** Where the operator's saved staff switches are kept, so a save in the console reaches the
   * company's app in the same tab; the fake's own memory when none is given. */
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
};

/** The key under which the tab keeps the staff switches the operator saved, with the company's code
 * after it: the answer the operator's read gives, as the tab's own JSON. */
const SWITCHES_KEY = 'credo.fake.staffSwitches';
/** The key under which the tab keeps the sign-in methods the operator saved, with the company's code
 * after it: the answer the operator's read gives, as the tab's own JSON. */
const METHODS_KEY = 'credo.fake.signInMethods';
/** The key under which the tab keeps the groups of its Settings the operator chose to show, with the
 * company's code after it: the answer the operator's read gives, as the tab's own JSON. */
const SHOWN_KEY = 'credo.fake.settingsShown';
/** A tag as the BFF's are, 64 hex digits, here the number of saves. */
const switchesTag = (saves: number) => saves.toString(16).padStart(64, '0');

/** What a stored text holds: null for none, and for text that is not JSON. */
const jsonOf = (raw: string | null): unknown => {
  try {
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
};

/** A store that lives as long as the fake does. */
function memoryStore(): NonNullable<Options['storage']> {
  const held = new Map<string, string>();
  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
  };
}

/**
 * The `Api` over the demo data set, held in memory and seeded afresh at each load: the same
 * methods, the same answers' shapes, no network. Any password signs the data set's root in. A
 * cue makes the call it names answer one status once, then the fake goes on from the data set.
 */
export function createFakeApi({
  device,
  cue,
  signIns = false,
  drift = false,
  noDrivers = false,
  noStaff = false,
  empty = false,
  noQr = false,
  photoLost = false,
  storage = memoryStore(),
}: Options): Api {
  let config: TenantConfig = structuredClone(DEMO_CONFIG);
  let version = 1;
  /** The company's pictures, each as the data URL itself, with the tick it was last saved at. */
  const held: Record<PictureKind, { picture: string | null; tick: number }> = {
    logo: { picture: DEMO_LOGO, tick: 1 },
    'logo-on-colour': { picture: null, tick: 1 },
    'tab-icon': { picture: null, tick: 1 },
    'app-icon': { picture: null, tick: 1 },
  };
  /** The tick the last picture of any client was saved at: one counter for every client, so two different pictures never share a version and equal versions mean the same picture, as the stack's tags do. */
  let pictureTick = 1;
  /** The drawn icon of the company as it is now, as a data URL, kept by name and colour: the tab's at 64, the phone's at 192. */
  const drawnIcons = new Map<string, string>();
  const drawnIcon = (kind: 'tab-icon' | 'app-icon') => {
    const key = `${kind}|${config.name}|${config.colour}`;
    if (!drawnIcons.has(key)) {
      const png = pngOf(
        drawIcon(
          { name: config.name, code: 'demo', colour: config.colour },
          kind === 'tab-icon' ? 64 : 192,
        ),
        storedDeflate,
      );
      const text = png.reduce((so_far, byte) => so_far + String.fromCharCode(byte), '');
      drawnIcons.set(key, `data:image/png;base64,${btoa(text)}`);
    }
    return drawnIcons.get(key)!;
  };
  const viewOf = (kind: PictureKind) => {
    const one = held[kind];
    if (one.picture !== null) return { address: one.picture, version: `q${one.tick}` };
    // An icon none is saved for is the drawn one, with no version: nothing to save over.
    return isIconKind(kind) ? { address: drawnIcon(kind), version: '' } : null;
  };
  const docNow = (): ConfigDoc => ({
    config,
    version: `v${version}`,
    pictures: {
      logo: viewOf('logo'),
      'logo-on-colour': viewOf('logo-on-colour'),
      'tab-icon': viewOf('tab-icon'),
      'app-icon': viewOf('app-icon'),
    },
    // The groups ride in the doc only once the operator has saved them, as the BFF serves them.
    ...(shownNow() ? { shown: shownNow() } : {}),
  });
  let pending = cue;
  // A new company's first day (no person, nothing recorded) holds the layer every person has and no department, as the BFF writes it.
  let setup: StaffSetup = empty && noStaff ? baseSetup() : structuredClone(DEMO_STAFF_SETUP);
  if (signIns) setup.fields = { ...staffConfig(setup).fields, email: true, qr: true };
  // ...with the QR switch on, as a new company starts (it covers the owner's invitation link).
  else if (empty && noStaff) setup.fields = { ...staffConfig(setup).fields, qr: true };
  if (noDrivers) {
    setup.departments = setup.departments.map(({ permissions, ...rest }) => ({
      ...rest,
      permissions: { ...permissions, 'deliveries.canDeliver': false },
    }));
  }
  let setupVersion = 1;
  /** A company's switches and tag: the operator's save as the tab keeps it (a value that does not
   * read is dropped), or what the demo company's setup holds. */
  const switchesOf = (code: string): StaffSwitchesReply => {
    const kept = staffSwitchesReplySchema.safeParse(
      jsonOf(storage.getItem(`${SWITCHES_KEY}.${code}`)),
    );
    return kept.success && kept.data.version !== null
      ? kept.data
      : { switches: staffSwitchesOf(null, code === DEMO_CODE ? setup : {}), version: null };
  };
  /** A company's sign-in methods and tag: the operator's save as the tab keeps it (a value that does
   * not read is dropped), else the stand-in the demo company's setup gives, with no tag. */
  const methodsOf = (code: string): ClientSignInMethodsReply => {
    const kept = clientSignInMethodsReplySchema.safeParse(
      jsonOf(storage.getItem(`${METHODS_KEY}.${code}`)),
    );
    return kept.success && kept.data.version !== null
      ? kept.data
      : { methods: signInMethodsOf(null, code === DEMO_CODE ? setup : {}), version: null };
  };
  /** Keeps a company's methods under the tag after the one read, as the BFF's record is written. */
  const keepMethods = (code: string, methods: SignInMethods, read: string | null) => {
    const saves = read === null ? 1 : Number.parseInt(read, 16) + 1;
    const doc = { methods, version: switchesTag(saves) };
    storage.setItem(`${METHODS_KEY}.${code}`, JSON.stringify(doc));
    return doc;
  };
  /** A company's shown groups and tag: the operator's save as the tab keeps it (a value that does not
   * read is dropped), else every group, with no tag. */
  const shownOf = (code: string): ClientSettingsShownReply => {
    const kept = clientSettingsShownReplySchema.safeParse(
      jsonOf(storage.getItem(`${SHOWN_KEY}.${code}`)),
    );
    return kept.success && kept.data.version !== null
      ? kept.data
      : { shown: settingsShownOf(), version: null };
  };
  /** The groups the demo company's own app is shown: those the operator saved, none before. */
  const shownNow = () => {
    const kept = shownOf(DEMO_CODE);
    return kept.version === null ? undefined : kept.shown;
  };
  /** The demo company's setup as it is served: credo's switches over its own, then the operator's
   * methods once some are kept. */
  const servedSetup = () => {
    const served = withSwitches(structuredClone(setup), switchesOf(DEMO_CODE).switches);
    const kept = methodsOf(DEMO_CODE);
    return kept.version === null ? served : withSignInMethods(served, kept.methods);
  };
  /** The setup a save makes of the one stored: ids minted, the parts it leaves out kept as they were, credo's switches as stored. A unit removed that a working person holds is a 400, as the BFF refuses it. */
  const settledSetup = (
    stored: StaffSetup,
    next: SaveStaffSetupRequest['setup'],
    working: Employee[],
  ): StaffSetup => {
    const mint = (units: typeof next.departments) =>
      units.map((unit) => ({ ...unit, id: unit.id ?? crypto.randomUUID() }));
    const saved: StaffSetup = structuredClone({
      // As the BFF: the server gives a department its colour (a slot sent is ignored) and a position none.
      departments: savedColourSlots(mint(next.departments), stored.departments),
      positions: mint(next.positions).map(({ colourSlot: _, ...position }) => position),
      ...keptSetupParts(next, stored),
      // The layer's key is the BFF's: one a request carries is dropped.
      extra: withoutBase(next.extra),
    });
    if (namesHeldTwice(saved.departments).length > 0 || namesHeldTwice(saved.positions).length > 0)
      throw new ApiError(400, true);
    const kept = (units: readonly StaffUnit[]) => new Set(units.map((unit) => unit.id));
    const [departments, positions] = [kept(saved.departments), kept(saved.positions)];
    const stranded = working.some(
      (person) =>
        !person.archived &&
        ((person.department !== null && !departments.has(person.department.id)) ||
          (person.position !== null && !positions.has(person.position.id))),
    );
    if (stranded) throw new ApiError(400, true);
    return saved;
  };
  /** Another client's setup, held for the tab's life: an empty one with no version until a save. */
  const otherSetups = new Map<string, StaffSetupDoc>();
  /** A client's setup as the operator reads it, with the working people in each unit as counts: the demo company's own, or another client's, empty until a save. */
  const staffSetupOf = (code: string): ClientStaffSetupReply => {
    if (!clients.has(code)) throw notFound();
    if (code !== DEMO_CODE) {
      const doc = otherSetups.get(code) ?? {
        setup: { departments: [], positions: [], extra: {} },
        version: '',
      };
      return { ...structuredClone(doc), people: { departments: {}, positions: {} } };
    }
    const counts: ClientStaffSetupReply['people'] = { departments: {}, positions: {} };
    for (const person of people.values()) {
      if (person.archived) continue;
      for (const [kind, unit] of [
        ['departments', person.department],
        ['positions', person.position],
      ] as const) {
        if (unit) counts[kind][unit.id] = (counts[kind][unit.id] ?? 0) + 1;
      }
    }
    return {
      setup: servedSetup(),
      version: `s${setupVersion}`,
      people: counts,
    };
  };
  if (noQr && methodsOf(DEMO_CODE).version === null) {
    keepMethods(DEMO_CODE, { ...methodsOf(DEMO_CODE).methods, qr: false }, null);
  }
  // A new company's first day (`empty` with no staff) holds its owner as its first person, as the operator's create writes her.
  const ownerOn = empty && noStaff;
  const ownerPerson = (): Employee => ({
    id: OWNER_ID,
    code: 'EMP-0001',
    name: OWNER_NAME,
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra: {},
  });
  const company = ownerOn ? [ownerPerson()] : noStaff ? [] : DEMO_EMPLOYEES;
  const people = new Map<string, Employee>(
    company.map((person) => [person.id, structuredClone(person)]),
  );
  const versions = new Map<string, number>(company.map((person) => [person.id, 1]));
  /** Each person's photo and the version it is at; a person with none is not here. */
  const photos = new Map(
    Object.entries(DEMO_PHOTOS).map(([owner, photo]) => [owner, { photo, version: 1 }]),
  );
  /** Who holds a password: the data set's people but one, and each one given a password since. */
  const ready = new Set(
    DEMO_EMPLOYEES.filter((person) => person.code !== 'EMP-0007').map((p) => p.id),
  );
  /** The company's customers and products, read through the shared schemas as the BFF reads its
   * records, by minted id. */
  const seededCustomers = empty ? [] : DEMO_CUSTOMERS;
  const seededProducts = empty ? [] : DEMO_PRODUCTS;
  const seededOrders = empty ? [] : DEMO_ORDERS;
  const customers = new Map(seededCustomers.map((one) => [one.id, customerSchema.parse(one)]));
  const products = new Map(seededProducts.map((one) => [one.id, productSchema.parse(one)]));
  /** The version each customer is at, moved by a save. */
  const customerVersions = new Map(seededCustomers.map((one) => [one.id, 1]));
  /** The version each product is at, moved by a save. */
  const productVersions = new Map(seededProducts.map((one) => [one.id, 1]));
  /** The week of orders and requests, each at the version it is at, and the last number given. */
  const orders = new Map(seededOrders.map((one) => [one.id, orderSchema.parse(one)]));
  const requests = new Map(
    DEMO_DELIVERIES.map((one) => [one.id, deliveryRequestSchema.parse(one)]),
  );
  const orderVersions = new Map(seededOrders.map((one) => [one.id, 1]));
  const requestVersions = new Map(DEMO_DELIVERIES.map((one) => [one.id, 1]));
  /** Each delivered request's photo, by the request's id; the data set's, then any sent since. */
  const proofs = new Map(Object.entries(DEMO_DELIVERY_PHOTOS));
  // The data set's last delivered request of a past day, not the first driver's, is the one whose
  // picture never arrived: its address leads nowhere, as the office's page must show.
  proofs.delete(
    DEMO_DELIVERIES.filter(
      (one) => one.state === 'delivered' && one.day < DEMO_TODAY && one.driver.code !== 'EMP-0005',
    ).at(-1)!.id,
  );
  /** The requests whose photo's address was asked for, and the pictures sent to those addresses. */
  const asked = new Set<string>();
  const sent = new Map<string, string>();
  /** The drivers' days closed, by the day and the driver; the data set's past days, then any closed since. */
  const closed = new Map(
    DEMO_RECONCILIATIONS.map((one) => [
      `${one.day}.${one.driver.id}`,
      reconciliationSchema.parse(one),
    ]),
  );
  let lastOrder = seededOrders.length;
  let lastRequest = DEMO_DELIVERIES.length;
  /** How many QR codes have been minted: each one's secret is its number. */
  let minted = 0;
  /** The QR code each person was last shown, by the secret it signs in with; spending one removes it.
   * The data set holds two, a warehouse member's and the driver's, for the phone's walks. */
  const qrs = new Map<string, string>([
    [DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!.id, DEMO_QR_SECRET],
    [DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0005')!.id, DEMO_DRIVER_QR_SECRET],
  ]);

  /** The people whose live one-time sign-in is an invitation. As on the server, an act that gives the person's sign-in a new generation (a password, a lock or an unlock, a new code, passkeys removed, their own new password) closes it, and a QR code does not. */
  const invites = new Set<string>();
  const closeInvite = (id: string) => {
    if (invites.delete(id)) qrs.delete(id);
  };
  /** The person a session handle belongs to, for an act of their own. */
  const closeInviteOf = (handle: string) => {
    if (handle.startsWith(STAFF_HANDLE)) closeInvite(handle.slice(STAFF_HANDLE.length));
  };

  /** Runs `answer`, unless the cue names `call` and has not fired: then its status instead, as
   * the real call's own answer for it, or as the error every other call raises. */
  async function call<T>(
    name: string,
    answer: () => T | Promise<T>,
    onConflict?: () => T,
    onForbidden?: () => T,
  ) {
    if (pending?.call === name && pending.status !== NOT_GIVEN) {
      const { status } = pending;
      pending = null;
      // Nothing answers: the request failed, or the edge's own error came back.
      if (status === SILENT) throw new ApiError(null);
      if (status === 409 && onConflict) return onConflict();
      if (status === 403 && onForbidden) return onForbidden();
      // The fake's BFF answered, in its own error shape.
      throw new ApiError(status, true);
    }
    return await answer();
  }

  /** The box each company made since the page loaded was put on; the data set's are on the home box. */
  const boxOf = new Map<string, string>();

  /** The moves begun since the page loaded, by company: the box it left and the box it goes to, and
   * the answers the next presses give, in order. The wait is two seconds here, so a look at the
   * page is not a quarter of a minute of nothing. */
  const moves = new Map<
    string,
    {
      from: string;
      to: string;
      queue: MoveClientReply[];
      mark: 'copying' | 'sweeping';
      swept: string;
    }
  >();
  const COPY_PRESSES: MoveClientReply[] = [
    { phase: 'copying', left: 60 },
    { phase: 'switched', seconds: 2 },
    { phase: 'sweeping', left: 30 },
    { phase: 'done' },
  ];
  const STOP_PRESSES: MoveClientReply[] = [{ phase: 'sweeping', left: 30 }, { phase: 'done' }];

  /** The companies waiting for an operator's approval: the data set's one, then any asked for since
   * the page loaded, by the code asked. */
  const waitingSignUps = new Map<string, WaitingSignUp>(
    DEMO_SIGN_UPS.map((one) => [one.code, { ...one }]),
  );
  /** The hash of the key each waiting request was sent with, by its code. */
  const waitingKeys = new Map<string, string>();
  /** The key an approved company holds, by its code, until it is traded once or its 7 days end. */
  const approvedKeys = new Map<string, { hash: string; until: number }>();
  /** The addresses of requests an operator refused: nobody is there now, and the address is unknown. */
  const refusedCodes = new Set<string>();

  /** Another client's settings, held for the tab's life: read as credo starts a client, under its name. */
  const otherSettings = new Map<string, ConfigDoc>();
  /** A client's settings as the operator reads them: the demo company's own are the ones its app wears; another client's are credo's start, under its name, until a save. */
  const settingsOf = (code: string): ConfigDoc => {
    const client = clients.get(code);
    if (!client) throw notFound();
    if (code === DEMO_CODE) return docNow();
    const kept = otherSettings.get(code) ?? {
      config: { ...DEMO_CONFIG, name: client.name, colour: CREDO_COLOUR },
      version: 'v1',
      pictures: docNow().pictures,
    };
    otherSettings.set(code, kept);
    return kept;
  };

  /** Every client the operator's list shows: the data set's, then any made since the page loaded. */
  const clients = new Map<string, ClientListItem>(
    DEMO_CLIENTS.map((client) => [client.code, { ...client, link: clientLinkPath(client.code) }]),
  );

  /** Whose the fake's one credential is, by session handle, and its id: the last to add one; none
   * until then. A sign-in by it holds only while that person still lists it. */
  let signInCredential: { handle: string; id: string } | null = null;
  /** The key each session was signed in with, by session handle: a passkey sign-in sets it, a
   * password or a QR sign-in clears it, and a session of the page's own (`as`) holds none. */
  const inUse = new Map<string, string>();
  /** A passkey as the list shows it: the one that signed this session in marked. */
  type Held = Omit<PasskeyItem, 'current'>;
  const shown = (held: Held[], current: string | null): PasskeyItem[] =>
    held.map((one) => ({ ...one, current: one.id === current }));
  /** The name a rename gives, as the BFF reads it: a name the rule refuses is a 400. */
  const renamed = (name: string) => {
    const read = passkeyNameSchema.safeParse(name);
    if (!read.success) throw new ApiError(400);
    return read.data;
  };
  /** Each person's passkeys by session handle, the data set's manager holding hers as it opens. */
  const ownLists = new Map<string, Held[]>();
  const ownList = (handle: string) => {
    let held = ownLists.get(handle);
    if (!held) {
      const mine = people.get(handle.slice(STAFF_HANDLE.length));
      held =
        handle.startsWith(STAFF_HANDLE) && mine?.code === DEMO_PERSON_PASSKEYS_CODE
          ? DEMO_PERSON_PASSKEYS.map((one) => ({ ...one }))
          : [];
      ownLists.set(handle, held);
    }
    return held;
  };
  /** The operator's own passkeys, and whether the data set's join link has been used. */
  let passkeys: Held[] = DEMO_PASSKEYS.map((passkey) => ({ ...passkey }));
  /** The key the operator's session was signed in with: the data set's first, or the one a join made. */
  const operatorKey = () =>
    device.operatorAuthId() === JOINED_HANDLE ? JOINED_PASSKEY : DEMO_PASSKEYS[0].id;
  let added = 0;
  let joined = false;
  /** The operators the roster shows: the data set's, then any added since the page loaded. */
  let team: Omit<OperatorItem, 'you'>[] = DEMO_TEAM.map((one) => ({ ...one }));
  let addedOperators = 0;
  let addedLinks = 0;

  const signedOut = () => new ApiError(401);
  const notFound = () => new ApiError(404);

  /** What a staff member may do, resolved as the BFF resolves it: department, position, person. */
  const staffUser = (person: Employee): UserView => {
    return {
      name: person.name,
      root: false,
      permissions: resolvePermissions(
        layersOf(setup, {
          departmentId: person.department?.id,
          positionId: person.position?.id,
          own: person.permissions,
        }),
      ),
    };
  };
  /** The root as the company draws it: the owner, once she is its first person. */
  const rootView = () => (ownerOn ? OWNER_ROOT : ROOT);
  /** Who the device's handle names, the root when it names none of the data set's people. */
  const signedInUser = (handle: string): UserView => {
    const person = people.get(handle.slice(STAFF_HANDLE.length));
    return handle.startsWith(STAFF_HANDLE) && person ? staffUser(person) : rootView();
  };
  const isRoot = () => !device.authId()?.startsWith(STAFF_HANDLE);
  /** The imports are the root's alone, as the BFF checks. */
  const rootOnly = () => {
    if (!isRoot()) throw new ApiError(403);
  };
  /** Whoever the permission lets, as the BFF checks it on every call. */
  const mayOnly = (id: PermissionId) => {
    if (!isRoot() && !can(signedInUser(device.authId()!), id)) throw new ApiError(403);
  };
  /** Whoever any one of the permissions lets, as the BFF's copy routes check them. */
  const mayAny = (ids: readonly PermissionId[]) => {
    if (!isRoot() && !ids.some((id) => can(signedInUser(device.authId()!), id))) {
      throw new ApiError(403);
    }
  };
  /** The signed-in driver: a staff member whom their layers allow to deliver, never the root (it
   * holds no employee, and no request names it). */
  const mayDeliver = () => {
    mayOnly('deliveries.canDeliver');
    if (isRoot()) {
      // The owner is the root with a person: she delivers as herself.
      if (!ownerOn) throw new ApiError(403);
      return person(OWNER_ID);
    }
    return person(device.authId()!.slice(STAFF_HANDLE.length));
  };
  /** Nobody locks out or takes over the owner: a 403 for everybody, the root herself too. */
  const notTheOwner = (id: string) => {
    if (ownerOn && id === OWNER_ID) throw new ApiError(403);
  };
  /** The person the signed-in device acts as: whoever's handle it holds, the owner for the root of a company that has one, none for any other root. */
  const actor = () =>
    isRoot()
      ? ownerOn
        ? people.get(OWNER_ID)
        : undefined
      : people.get(device.authId()!.slice(STAFF_HANDLE.length));
  /** The people the office may name as a driver: not left, and allowed to deliver by their layers. */
  const driversNow = (): Driver[] =>
    [...people.values()]
      .filter(
        (one) =>
          !one.archived &&
          ((one.id === OWNER_ID && ownerOn) || staffUser(one).permissions['deliveries.canDeliver']),
      )
      .map(({ id, code, name }) => ({ id, code, name }))
      .sort(byCode);
  /** A request its reader may see: the office (who may see delivery requests), or the request's own driver. */
  const readable = (day: string, id: string) => {
    const office = isRoot() || can(signedInUser(device.authId()!), 'deliveries.canView');
    // Anyone but the office must be allowed to deliver before the request is looked for.
    const driver = office ? null : mayDeliver();
    const found = requestAt(day, id);
    if (driver && found.driver.id !== driver.id) throw new ApiError(403);
    return found;
  };
  const orderAt = (day: string, id: string) => {
    const found = orders.get(id);
    if (!found || found.day !== day) throw notFound();
    return found;
  };
  const requestAt = (day: string, id: string) => {
    const found = requests.get(id);
    if (!found || found.day !== day) throw notFound();
    return found;
  };
  const orderDoc = (found: Order) => ({
    order: structuredClone(found),
    version: `o${orderVersions.get(found.id)}`,
  });
  const requestDoc = (found: DeliveryRequest) => ({
    request: structuredClone(found),
    version: `g${requestVersions.get(found.id)}`,
  });
  /** An order whose request was delivered: its cancel is refused. */
  const deliveredOf = (found: Order) =>
    found.request !== null && requests.get(found.request.id)!.state === 'delivered';
  const orderMoved = (found: Order) => {
    orderVersions.set(found.id, (orderVersions.get(found.id) as number) + 1);
    return { kind: 'done' as const, doc: orderDoc(found) };
  };
  const requestMoved = (found: DeliveryRequest) => {
    requestVersions.set(found.id, (requestVersions.get(found.id) as number) + 1);
  };
  /** A waiting request cancelled, then its order freed of it, as the BFF writes them. */
  const cancelRequest = (found: DeliveryRequest) => {
    found.state = 'cancelled';
    requestMoved(found);
    const order = orders.get(found.order.id)!;
    order.request = null;
    orderMoved(order);
  };
  /** A waiting request marked delivered with the photo held for it, if any; its order is fulfilled
   * with it. */
  const deliverRequest = (found: DeliveryRequest, photo: string | null) => {
    if (photo !== null) proofs.set(found.id, photo);
    found.state = 'delivered';
    found.deliveredAt = Date.now();
    requestMoved(found);
    // A waiting request's order is confirmed and names it, so the order is fulfilled with it.
    const order = orders.get(found.order.id)!;
    order.state = 'fulfilled';
    orderMoved(order);
  };
  // The walk's request delivered with no picture sent, as the stack's walk has its driver do.
  if (photoLost) {
    const lost = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0006',
    )!;
    deliverRequest(requests.get(lost.id)!, null);
  }
  /** A save's customer and lines as the BFF prices them: a customer or a product the lists lack
   * is a 400. */
  const priced = (
    request: SaveOrderRequest,
    held: readonly { productId: string; code: string }[] = [],
  ) => {
    const customer = customers.get(request.customerId);
    const lines = priceLines(request.lines, [...products.values()]);
    if (!customer) throw new ApiError(400, false, null, GONE_CUSTOMER);
    if (lines.kind === 'unknown')
      throw new ApiError(
        400,
        false,
        null,
        goneProduct(lines.productId, held.find((line) => line.productId === lines.productId)?.code),
      );
    if (lines.kind !== 'priced') throw new ApiError(400);
    return { customer: structuredClone(customer), lines: lines.lines, total: lines.total };
  };
  /** A write that finds its order moved, or in a state the step does not allow, answers the order
   * as it is. */
  const orderStale = (found: Order, version: string | undefined, allowed: boolean) =>
    version !== `o${orderVersions.get(found.id)}` || !allowed
      ? { kind: 'conflict' as const, current: orderDoc(found) }
      : null;
  /** The office's cancel of an order: its request is cancelled first, then the order, as the BFF
   * writes them. */
  const withdraw = (found: Order): OrderResult => {
    const live = found.request && requests.get(found.request.id);
    if (live) {
      live.state = 'cancelled';
      requestMoved(live);
    }
    found.state = 'cancelled';
    found.request = null;
    return orderMoved(found);
  };
  /** Confirming a draft and sending a confirmed order again make a request the same way. */
  const issue = (
    day: string,
    id: string,
    request: SendOrderRequest,
    confirming: boolean,
  ): OrderResult => {
    mayOnly('orders.canEdit');
    const found = orderAt(day, id);
    const stale = orderStale(
      found,
      request.version,
      confirming ? found.state === 'draft' : found.state === 'confirmed' && found.request === null,
    );
    if (stale) return stale;
    // A draft is confirmed only with its customer and products still in the lists, as the BFF holds it.
    if (confirming) {
      if (!customers.has(found.customer.id)) throw new ApiError(400, false, null, GONE_CUSTOMER);
      const gone = found.lines.find((line) => !products.has(line.productId));
      if (gone) throw new ApiError(400, false, null, goneProduct(gone.productId, gone.code));
    }
    const driver = driversNow().find((one) => one.id === request.driverId);
    if (!driver || !sendableOn(found.day, request.day)) throw new ApiError(400);
    // A driver whose day is closed is sent nothing more for it.
    if (closed.has(`${request.day}.${driver.id}`)) throw new ApiError(400);
    lastRequest += 1;
    const made: DeliveryRequest = {
      id: crypto.randomUUID(),
      number: numberText(REQUEST_PREFIX, lastRequest),
      day: request.day,
      state: 'waiting',
      driver,
      order: { id: found.id, day: found.day, number: found.number },
      customer: structuredClone(found.customer),
      lines: structuredClone(found.lines),
      total: found.total,
      madeAt: Date.now(),
      extra: {},
    };
    requests.set(made.id, made);
    requestVersions.set(made.id, 1);
    found.state = 'confirmed';
    found.request = { id: made.id, number: made.number, day: made.day, driver };
    enter(confirming ? 'order.confirm' : 'order.send', found.id, null, {
      number: found.number,
      day: found.day,
      request: { id: made.id, driver },
    });
    return orderMoved(found);
  };
  /** A driver's day closed as the BFF closes it: the cash is whole đồng, the request has to name
   * the day as it is, and those still waiting are cancelled before the closed day is written. */
  const closeDay = (day: string, driverId: string, request: CloseDayRequest): CloseDayResult => {
    mayOnly('deliveries.canEdit');
    const asked = [...requests.values()].filter((one) => one.day === day);
    const driver = asked.find((one) => one.driver.id === driverId)?.driver;
    if (!driver) throw notFound();
    if (!handedInSchema.safeParse(request.handedIn).success) throw new ApiError(400);
    const key = `${day}.${driverId}`;
    const now = driverDay(asked, driverId);
    if (
      closed.has(key) ||
      !sameIds(
        request.delivered,
        now.delivered.map((one) => one.id),
      ) ||
      !sameIds(
        request.waiting,
        now.waiting.map((one) => one.id),
      )
    ) {
      return { kind: 'moved' };
    }
    if (now.tooLarge) throw new ApiError(400);
    for (const one of now.waiting) cancelRequest(one);
    const by = actor() ?? null;
    const made: Reconciliation = {
      day,
      driver,
      requests: now.delivered.map(({ id, number, total }) => ({ id, number, total })),
      toCollect: now.toCollect,
      handedIn: request.handedIn,
      difference: gapOf(now.toCollect, request.handedIn),
      closedBy: by
        ? { id: by.id, code: by.code, name: by.name }
        : { id: null, code: null, name: ROOT.name },
      closedAt: Date.now(),
    };
    closed.set(key, made);
    enter('reconciliation.close', made.driver.id, null, { day: made.day, driver: made.driver });
    return { kind: 'closed', reconciliation: structuredClone(made) };
  };
  const customerDocOf = (found: Customer): CustomerDoc => ({
    customer: structuredClone(found),
    version: `c${customerVersions.get(found.id)}`,
  });
  const productDocOf = (found: Product): ProductDoc => ({
    product: structuredClone(found),
    version: `p${productVersions.get(found.id)}`,
  });
  /** A list in code order, as the BFF answers it. */
  const inOrder = <T extends { code: string }>(held: Map<string, T>) =>
    [...held.values()].map((one) => structuredClone(one)).sort(byCode);
  /** The last number given to a made code, by prefix: a deleted record's code is not given again. */
  const given = new Map<string, number>();
  /** An import into a list, a row at a time as the BFF reads it: a row the add would refuse is
   * `invalid`, a code the list holds (or an earlier row gave) `taken`, else the record is added.
   * A row without a code (an add by hand) gets the next one under `numbering`. */
  const importInto = <
    Request extends { code?: string | undefined },
    Held extends { id: string; code: string },
  >(
    held: Map<string, Held>,
    rows: readonly unknown[],
    schema: { safeParse: (row: unknown) => { success: true; data: Request } | { success: false } },
    make: (request: Request, code: string) => Held,
    numbering: Numbering,
  ) => ({
    results: rows.map((row) => {
      const parsed = schema.safeParse(row);
      if (!parsed.success) return { kind: 'refused' as const, reason: 'invalid' as const };
      const code =
        parsed.data.code === undefined
          ? nextCode(numbering, [
              ...[...held.values()].map((existing) => existing.code),
              `${numbering.prefix}${given.get(numbering.prefix) ?? 0}`,
            ])
          : normaliseEmployeeCode(parsed.data.code);
      if (parsed.data.code === undefined) {
        given.set(numbering.prefix, Number(code.slice(numbering.prefix.length)));
      }
      if ([...held.values()].some((existing) => existing.code === code)) {
        return { kind: 'refused' as const, reason: 'taken' as const };
      }
      const record = make(parsed.data, code);
      held.set(record.id, record);
      return { kind: 'added' as const, record: structuredClone(record) };
    }),
  });

  /** One add to a list, by the import's own row rule: the same parse, the same capitals, the same
   * taken code; a body it would refuse as `invalid` is a 400, as the BFF answers it. */
  const addInto = <
    Request extends { code?: string | undefined },
    Held extends { id: string; code: string },
  >(
    right: PermissionId,
    held: Map<string, Held>,
    versions: Map<string, number>,
    request: unknown,
    schema: { safeParse: (row: unknown) => { success: true; data: Request } | { success: false } },
    make: (request: Request, code: string) => Held,
    numbering: Numbering,
  ) => {
    mayOnly(right);
    const [result] = importInto(held, [request], schema, make, numbering).results;
    if (result?.kind === 'added') {
      versions.set(result.record.id, 1);
      return result.record;
    }
    if (result?.reason === 'taken') return null;
    throw new ApiError(400);
  };

  const person = (id: string) => {
    const found = people.get(id);
    // A deleted person is gone to every caller, though the fake keeps them for their code and history.
    if (!found || isDeleted(found)) throw notFound();
    return found;
  };
  /** The people the lists, the copy and the pickers hold: everyone but the deleted. */
  const kept = () => [...people.values()].filter((one) => !isDeleted(one));
  /** Whether the signed-in person sees personal information: the root, or a holder of the right. */
  const sees = () => isRoot() || can(signedInUser(device.authId()!), 'staff.canSeePersonal');
  /** What the viewer is sent of a person: `personFor`, the BFF's one home of it. */
  const sentTo = (found: Employee) => {
    const sent = personFor(structuredClone(found), { setup: servedSetup(), sees: sees() });
    // The owner's answer says so, and no other's does.
    return ownerOn && found.id === OWNER_ID ? { ...sent, owner: true as const } : sent;
  };
  const docOf = (found: Employee): EmployeeDoc => ({
    employee: sentTo(found),
    version: `e${versions.get(found.id)}`,
    signIn: { name: found.code, ready: ready.has(found.id) },
  });
  const moved = (found: Employee) => {
    versions.set(found.id, (versions.get(found.id) as number) + 1);
    return docOf(found);
  };
  /** What the fake's own writes did to people, as the log would hold it, oldest first: the only
   * entries a history is read from, so the fake and the stack draw the same lines. */
  const logged: ReadEntry[] = [];
  /** Enters an act, by whoever the device is signed in as: on a record, or on none. */
  const enter = (
    action: ActionId,
    targetId: string | null,
    before: unknown = null,
    after: unknown = null,
  ) => {
    const by = actor();
    logged.push({
      id: `fake-entry-${logged.length + 1}`,
      clientId: DEMO_CODE,
      actorId: by ? personActorId(by.id) : 'root',
      action,
      targetId,
      memo: { by: by?.name ?? ROOT.name, before, after, outcome: 'saved' },
      // Counted minutes on the data set's day, so a scene reads the same each time it is drawn.
      createdAt: new Date(
        Date.parse(`${DEMO_TODAY}T09:00:00Z`) + logged.length * 60_000,
      ).toISOString(),
    });
  };
  /** One's own act, entered under one's own person: the root has none. */
  const ownAct = (action: ActionId) => {
    const by = actor();
    if (by) enter(action, by.id);
  };
  /** A page of a history, newest first, as the log answers it: the cursor is the last entry's id, one
   * the entries do not hold is a 400, and a line the viewer's page does not show is dropped, as the
   * BFF drops it. */
  const historyPage = <Line>(
    id: string,
    belongs: (entry: ReadEntry) => boolean,
    after: string | undefined,
    lineOf: (
      entry: ReadEntry,
      viewer: {
        setup: StaffSetup;
        root: boolean;
        sees: boolean;
        opens: (kind: Ref['kind']) => boolean;
        self: string;
      },
    ) => Line | null,
  ) => {
    if (!device.authId()) throw signedOut();
    mayOnly('staff.canView');
    // A deleted person's history is still read.
    if (!people.has(id)) throw notFound();
    const mine = logged.filter(belongs).reverse();
    let from = after === undefined ? 0 : mine.findIndex((entry) => entry.id === after) + 1;
    if (after !== undefined && from === 0) throw new ApiError(400);
    const viewer = {
      setup: servedSetup(),
      root: isRoot(),
      sees: sees(),
      opens: (kind: Ref['kind']) => isRoot() || can(signedInUser(device.authId()!), REF_SEES[kind]),
      self: id,
    };
    // As the BFF does: a page of the log that gives no line is read past, a few pages at most.
    const lines: Line[] = [];
    let next: string | null = null;
    let reached: string | undefined;
    for (let read = 0; read < 5; read += 1) {
      const page = mine.slice(from, from + HISTORY_PAGE);
      reached = page.at(-1)?.createdAt ?? reached;
      for (const entry of page) {
        const line = lineOf(entry, viewer);
        if (line !== null) lines.push(line);
      }
      from += HISTORY_PAGE;
      next = from < mine.length ? page.at(-1)!.id : null;
      if (lines.length > 0 || next === null) break;
    }
    return { lines, next, ...(reached === undefined ? {} : { reached }) };
  };
  const linkOf = (units: readonly StaffUnit[], id: string | null | undefined) => {
    const unit = units.find((candidate) => candidate.id === id);
    return unit ? { id: unit.id, name: unit.name } : null;
  };

  /** A person's photo as the fake holds it now, with its version. */
  const photoNow = (id: string): PhotoReply => {
    const held = photos.get(id);
    return held ? { photo: held.photo, version: `p${held.version}` } : { photo: null, version: '' };
  };

  /** Each sign-in name's wrong tries in a row and when its wait ends, as the back end will keep. */
  const waits = new Map<string, { wrong: number; until: number }>();
  /** The phones of the companies that signed themselves up and were approved, as digits: each is its
   * owner's sign-in name. */
  const ownerPhones = new Set<string>();

  const fake: Api = {
    getConfig: () =>
      call('getConfig', () => {
        // An address a company asked for and waits on says so, as the BFF's 404 marks it.
        const code = device.clientCode?.();
        if (code && waitingSignUps.has(code)) {
          throw new ApiError(404, true, null, SIGN_UP_WAITING);
        }
        if (code && refusedCodes.has(code)) throw new ApiError(404, true);
        return docNow();
      }),

    listSignUps: () =>
      call('listSignUps', () => {
        if (!device.operatorAuthId()) throw signedOut();
        return [...waitingSignUps.values()].map((one) => ({ ...one }));
      }),

    approveSignUp: (code) =>
      call('approveSignUp', () => {
        if (!device.operatorAuthId()) throw signedOut();
        const waiting = waitingSignUps.get(code);
        if (!waiting) throw notFound();
        if (clients.has(code)) return { kind: 'taken' as const };
        clients.set(code, {
          code,
          name: waiting.name,
          madeAt: Date.now(),
          link: clientLinkPath(code),
        });
        keepMethods(code, STARTING_SIGN_IN_METHODS, null);
        // The owner signs in by the phone she gave, as the back end keeps it; the fake serves one
        // company, so any approved company's phone is the demo door's owner.
        const owner = phoneOfName(waiting.contactPhone);
        if (owner !== null) ownerPhones.add(owner);
        const keyHash = waitingKeys.get(code);
        if (keyHash !== undefined)
          approvedKeys.set(code, { hash: keyHash, until: Date.now() + WEEK });
        waitingKeys.delete(code);
        waitingSignUps.delete(code);
        return { kind: 'approved' as const, link: clientLinkPath(code) };
      }),

    refuseSignUp: (code) =>
      call('refuseSignUp', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!waitingSignUps.delete(code)) throw notFound();
        waitingKeys.delete(code);
        refusedCodes.add(code);
      }),

    signUp: (request) =>
      call('signUp', () => {
        const taken = (code: string) =>
          KEPT_CODES.includes(code) || waitingSignUps.has(code) || clients.has(code);
        // The same boxes pressed again are the request already sent, at the address it was given.
        const sentBefore = [...waitingKeys].find(([, hash]) => hash === request.keyHash);
        if (sentBefore) return { kind: 'sent' as const, code: sentBefore[0] };
        const proposal = request.code ?? codeFromName(request.name);
        if (proposal === null) throw new ApiError(400, true);
        const code = (request.code === undefined ? codeCandidates(proposal) : [proposal]).find(
          (one) => !taken(one),
        );
        if (code === undefined) return { kind: 'taken' as const };
        if (waitingSignUps.size >= SIGN_UPS_WAITING_MAX) throw new ApiError(503, true);
        waitingSignUps.set(code, {
          code,
          name: request.name,
          contactName: request.contactName,
          contactPhone: normalisePhone(request.contactPhone),
          sentAt: Date.now(),
        });
        waitingKeys.set(code, request.keyHash);
        refusedCodes.delete(code);
        return { kind: 'sent' as const, code };
      }),

    tradeSignUpKey: (secret) =>
      call('tradeSignUpKey', async () => {
        const code = device.clientCode?.();
        const held = code ? approvedKeys.get(code) : undefined;
        if (!code || !held || held.until <= Date.now() || held.hash !== (await sha256Hex(secret))) {
          throw signedOut();
        }
        // Spent: a second trade finds nothing.
        approvedKeys.delete(code);
        inUse.delete('fake.session');
        return { authId: 'fake.session', expiresAt: Date.now() + WEEK, user: rootView() };
      }),

    signIn: (name) =>
      call('signIn', () => {
        const typed = normaliseSignInName(name);
        // Her phone number is the owner's name: it reads before any code and counts as "root".
        const phone = phoneOfName(typed);
        const entered =
          (phone !== null && ownerPhones.has(phone) && methodsOf(DEMO_CODE).methods.code) ||
          (ownerOn && typed === normaliseSignInName(people.get(OWNER_ID)?.code ?? ''))
            ? DEMO_ROOT_NAME
            : typed;
        const waiting = waits.get(entered);
        if (waiting && waiting.until > Date.now()) {
          throw new ApiError(429, true, Math.ceil((waiting.until - Date.now()) / 1000));
        }
        const codeOn = methodsOf(DEMO_CODE).methods.code;
        if (codeOn && entered === DEMO_ROOT_NAME) {
          waits.delete(entered);
          inUse.delete('fake.session');
          return { authId: 'fake.session', expiresAt: Date.now() + WEEK, user: rootView() };
        }
        const staff = [...people.values()].find(
          (candidate) =>
            ((codeOn && normaliseSignInName(candidate.code) === entered) ||
              (staffConfig(servedSetup()).fields.email && candidate.email === entered)) &&
            !candidate.archived &&
            ready.has(candidate.id),
        );
        if (!staff) {
          // Counted and waiting like any name, held or not, so a wait says nothing of who exists.
          const wrong = (waiting?.wrong ?? 0) + 1;
          const seconds = waitAfter(wrong);
          waits.set(entered, { wrong, until: Date.now() + seconds * 1000 });
          throw seconds > 0 ? new ApiError(429, true, seconds) : signedOut();
        }
        waits.delete(entered);
        inUse.delete(`${STAFF_HANDLE}${staff.id}`);
        return {
          authId: `${STAFF_HANDLE}${staff.id}`,
          expiresAt: Date.now() + WEEK,
          user: staffUser(staff),
        };
      }),

    signOut: () => call('signOut', () => undefined),

    me: () =>
      call('me', () => {
        const handle = device.authId();
        if (!handle) throw signedOut();
        return { user: signedInUser(handle) };
      }),

    saveConfig: (next, readAt) =>
      call(
        'saveConfig',
        () => {
          // A moved version is a conflict before anything else, as the back end answers it.
          if (readAt !== `v${version}`) return { kind: 'conflict' as const };
          // A group credo does not show the company is refused, as the back end refuses it.
          if (changesHiddenGroup(settingsShownOf(shownNow()), config, next))
            throw new ApiError(403);
          // The back end trims the name and the description as the shared schema does.
          config = {
            ...structuredClone(next),
            name: next.name.trim(),
            description: next.description.trim(),
          };
          version += 1;
          enter('config.save', null);
          return { kind: 'saved' as const, doc: docNow() };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    savePicture: (kind, picture, readAt) =>
      call(
        'savePicture',
        () => {
          if (!settingsShownOf(shownNow()).branding) throw new ApiError(403);
          if ((viewOf(kind)?.version || null) !== readAt) {
            return { kind: 'conflict' as const, doc: docNow() };
          }
          held[kind] = { picture, tick: ++pictureTick };
          enter('config.picture', null);
          return { kind: 'saved' as const, doc: docNow() };
        },
        () => ({ kind: 'conflict' as const, doc: docNow() }),
      ),

    signInMethods: () =>
      call('signInMethods', () => ({
        ...methodsOf(DEMO_CODE).methods,
        ownerPhone: ownerPhones.size > 0,
      })),

    passkeyOptions: () =>
      call('passkeyOptions', () => (staffConfig(servedSetup()).fields.passkey ? OPTIONS : null)),

    // The fake's one credential belongs to whoever added it last: a sign-in by it is theirs, and with
    // none added, or passkeys off, it is refused as a passkey no one holds is.
    passkeySignIn: () =>
      call('passkeySignIn', () => {
        const held = signInCredential;
        if (
          held === null ||
          !staffConfig(servedSetup()).fields.passkey ||
          !ownList(held.handle).some((one) => one.id === held.id)
        ) {
          throw signedOut();
        }
        inUse.set(held.handle, held.id);
        return {
          authId: held.handle,
          expiresAt: Date.now() + WEEK,
          user: signedInUser(held.handle),
        };
      }),

    ownPasskeyOptions: () =>
      call('ownPasskeyOptions', () => {
        if (!device.authId()) throw signedOut();
        if (!staffConfig(servedSetup()).fields.passkey) throw notFound();
        return OPTIONS;
      }),

    ownPasskeyAdd: ({ response }) =>
      call('ownPasskeyAdd', () => {
        const handle = device.authId();
        if (!handle) throw signedOut();
        if (!staffConfig(servedSetup()).fields.passkey) throw notFound();
        const held = ownList(handle);
        if (!held.some((one) => one.id === response.id)) {
          held.push({
            id: response.id,
            name: deviceNameOf(window.navigator.userAgent),
            addedAt: Date.now(),
            lastUsedAt: null,
          });
        }
        signInCredential = { handle, id: response.id };
        ownAct('employee.passkey');
      }),

    ownPasskeys: () =>
      call('ownPasskeys', () => {
        const handle = device.authId();
        if (!handle) throw signedOut();
        if (!staffConfig(servedSetup()).fields.passkey) throw notFound();
        return shown(ownList(handle), inUse.get(handle) ?? null);
      }),

    ownPasskeyRemove: (id) =>
      call('ownPasskeyRemove', () => {
        const handle = device.authId();
        if (!handle) throw signedOut();
        if (!staffConfig(servedSetup()).fields.passkey) throw notFound();
        const held = ownList(handle);
        if (!held.some((one) => one.id === id)) throw notFound();
        const left = held.filter((one) => one.id !== id);
        ownLists.set(handle, left);
        closeInviteOf(handle);
        ownAct('employee.passkeyRemove');
        return {
          passkeys: shown(left, inUse.get(handle) ?? null),
          session: { authId: handle, expiresAt: Date.now() + WEEK, user: signedInUser(handle) },
        };
      }),

    ownPasskeyRename: (id, name) =>
      call('ownPasskeyRename', () => {
        const handle = device.authId();
        if (!handle) throw signedOut();
        if (!staffConfig(servedSetup()).fields.passkey) throw notFound();
        const held = ownList(handle);
        const given = renamed(name);
        if (!held.some((one) => one.id === id)) throw notFound();
        const next = held.map((one) => (one.id === id ? { ...one, name: given } : one));
        ownLists.set(handle, next);
        ownAct('employee.passkeyRename');
        return shown(next, inUse.get(handle) ?? null);
      }),

    personPasskeys: (id) =>
      call('personPasskeys', () => {
        if (!device.authId()) throw signedOut();
        rootOnly();
        notTheOwner(id);
        if (!staffConfig(servedSetup()).fields.passkey) throw notFound();
        return ownList(`${STAFF_HANDLE}${person(id).id}`).length;
      }),

    removePersonPasskeys: (id) =>
      call('removePersonPasskeys', () => {
        if (!device.authId()) throw signedOut();
        rootOnly();
        notTheOwner(id);
        if (!staffConfig(servedSetup()).fields.passkey) throw notFound();
        ownLists.set(`${STAFF_HANDLE}${person(id).id}`, []);
        closeInvite(id);
        enter('employee.passkeysRemove', id);
        return 0;
      }),

    operatorPasskeyOptions: () => call('operatorPasskeyOptions', () => OPTIONS),

    operatorPasskeySignIn: () =>
      call('operatorPasskeySignIn', () => ({
        authId: 'fake.operator',
        expiresAt: Date.now() + HOUR,
        operator: DEMO_OPERATOR,
      })),

    operatorJoinOptions: (link) =>
      call('operatorJoinOptions', () => {
        if (link !== DEMO_JOIN_TOKEN || joined) throw notFound();
        return {
          ...OPTIONS,
          name: DEMO_INVITED_NAME,
          madeBy: OPERATOR_NAME,
          madeByTerminal: false,
        };
      }),

    operatorJoin: ({ link }) =>
      call('operatorJoin', () => {
        if (link !== DEMO_JOIN_TOKEN || joined) throw notFound();
        joined = true;
        passkeys = [
          {
            id: JOINED_PASSKEY,
            name: deviceNameOf(window.navigator.userAgent),
            addedAt: Date.now(),
            lastUsedAt: null,
          },
        ];
        team = team.map((one) =>
          one.id === INVITED_OPERATOR.id
            ? { ...one, state: 'active', passkeys: 1, signedInAt: Date.now() }
            : one,
        );
        return { authId: JOINED_HANDLE, expiresAt: Date.now() + HOUR, operator: INVITED_OPERATOR };
      }),

    operatorSignOut: () => call('operatorSignOut', () => undefined),

    operatorMe: () =>
      call('operatorMe', () => {
        const handle = device.operatorAuthId();
        if (!handle) throw signedOut();
        return { operator: handle === JOINED_HANDLE ? INVITED_OPERATOR : DEMO_OPERATOR };
      }),

    operatorServices: () =>
      call('operatorServices', () => {
        if (!device.operatorAuthId()) throw signedOut();
        return {
          build: DEMO_SERVICES.build,
          storage: {
            build: drift ? DEMO_SERVICES.driftBuild : DEMO_SERVICES.build,
            ms: DEMO_SERVICES.storageMs,
          },
          bffMs: DEMO_SERVICES.bffMs,
          checkedAt: DEMO_SERVICES.checkedAt,
        };
      }),

    operatorPasskeys: () =>
      call('operatorPasskeys', () => {
        if (!device.operatorAuthId()) throw signedOut();
        return shown(passkeys, operatorKey());
      }),

    operatorPasskeyConfirmOptions: () =>
      call('operatorPasskeyConfirmOptions', () => {
        if (!device.operatorAuthId()) throw signedOut();
        return OPTIONS;
      }),

    operatorPasskeyAddOptions: () =>
      call('operatorPasskeyAddOptions', () => {
        if (!device.operatorAuthId()) throw signedOut();
        // As the real options do: the passkeys held are excluded from another made on the device.
        return {
          ...OPTIONS,
          options: {
            ...OPTIONS.options,
            excludeCredentials: passkeys.map((passkey) => ({ id: passkey.id })),
          },
        };
      }),

    operatorPasskeyAdd: () =>
      call('operatorPasskeyAdd', () => {
        if (!device.operatorAuthId()) throw signedOut();
        added += 1;
        passkeys = [
          ...passkeys,
          {
            id: `fake-passkey-${added}`,
            name: deviceNameOf(window.navigator.userAgent),
            addedAt: Date.now(),
            lastUsedAt: null,
          },
        ];
        return shown(passkeys, operatorKey());
      }),

    operatorPasskeyRemove: (id) =>
      call('operatorPasskeyRemove', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!passkeys.some((passkey) => passkey.id === id)) throw notFound();
        if (passkeys.length === 1) return { kind: 'last' as const };
        passkeys = passkeys.filter((passkey) => passkey.id !== id);
        return { kind: 'removed' as const, passkeys: shown(passkeys, operatorKey()) };
      }),

    operatorPasskeyRename: (id, name) =>
      call('operatorPasskeyRename', () => {
        if (!device.operatorAuthId()) throw signedOut();
        const given = renamed(name);
        if (!passkeys.some((passkey) => passkey.id === id)) throw notFound();
        passkeys = passkeys.map((passkey) =>
          passkey.id === id ? { ...passkey, name: given } : passkey,
        );
        return shown(passkeys, operatorKey());
      }),

    getStaffSetup: () =>
      call('getStaffSetup', () => ({ setup: servedSetup(), version: `s${setupVersion}` })),

    getStaffSwitches: (code) =>
      call('getStaffSwitches', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!clients.has(code)) throw notFound();
        return structuredClone(switchesOf(code));
      }),

    setStaffSwitches: (code, request) =>
      call(
        'setStaffSwitches',
        (): SaveStaffSwitchesResult => {
          if (!device.operatorAuthId()) throw signedOut();
          if (!clients.has(code)) throw notFound();
          const parsed = saveStaffSwitchesRequestSchema.safeParse(request);
          if (!parsed.success) throw new ApiError(400, true);
          const now = switchesOf(code);
          if (parsed.data.version !== now.version) return { kind: 'conflict', current: now };
          const saves = now.version === null ? 1 : Number.parseInt(now.version, 16) + 1;
          const doc = { switches: parsed.data.switches, version: switchesTag(saves) };
          storage.setItem(`${SWITCHES_KEY}.${code}`, JSON.stringify(doc));
          return { kind: 'saved', doc };
        },
        (): SaveStaffSwitchesResult => ({ kind: 'conflict', current: switchesOf(code) }),
      ),

    getClientSignInMethods: (code) =>
      call('getClientSignInMethods', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!clients.has(code)) throw notFound();
        return structuredClone(methodsOf(code));
      }),

    setClientSignInMethods: (code, request) =>
      call(
        'setClientSignInMethods',
        (): SaveClientSignInMethodsResult => {
          if (!device.operatorAuthId()) throw signedOut();
          if (!clients.has(code)) throw notFound();
          const parsed = saveClientSignInMethodsRequestSchema.safeParse(request);
          if (!parsed.success) throw new ApiError(400, true);
          const now = methodsOf(code);
          if (parsed.data.version !== now.version) return { kind: 'conflict', current: now };
          return { kind: 'saved', doc: keepMethods(code, parsed.data.methods, now.version) };
        },
        (): SaveClientSignInMethodsResult => ({ kind: 'conflict', current: methodsOf(code) }),
      ),

    getSettingsShown: (code) =>
      call('getSettingsShown', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!clients.has(code)) throw notFound();
        return structuredClone(shownOf(code));
      }),

    setSettingsShown: (code, request) =>
      call(
        'setSettingsShown',
        (): SaveSettingsShownResult => {
          if (!device.operatorAuthId()) throw signedOut();
          if (!clients.has(code)) throw notFound();
          const parsed = saveClientSettingsShownRequestSchema.safeParse(request);
          if (!parsed.success) throw new ApiError(400, true);
          const now = shownOf(code);
          if (parsed.data.version !== now.version) return { kind: 'conflict', current: now };
          const saves = now.version === null ? 1 : Number.parseInt(now.version, 16) + 1;
          const doc = { shown: parsed.data.shown, version: switchesTag(saves) };
          storage.setItem(`${SHOWN_KEY}.${code}`, JSON.stringify(doc));
          return { kind: 'saved', doc };
        },
        (): SaveSettingsShownResult => ({ kind: 'conflict', current: shownOf(code) }),
      ),

    getClientSettings: (code) =>
      call('getClientSettings', () => {
        if (!device.operatorAuthId()) throw signedOut();
        return structuredClone(settingsOf(code));
      }),

    setClientSettings: (code, request) =>
      call(
        'setClientSettings',
        (): SaveClientSettingsResult => {
          if (!device.operatorAuthId()) throw signedOut();
          const current = settingsOf(code);
          // The settings are checked as the BFF checks them; the fake's versions are not tags, so the version is only compared.
          const parsed = saveConfigRequestSchema.shape.config.safeParse(request.config);
          if (!parsed.success) throw new ApiError(400, true);
          if (request.version !== current.version) {
            return { kind: 'conflict', current: structuredClone(current) };
          }
          // Saved as the company's own save saves them: the name and the description trimmed, a new version.
          const saved = {
            ...structuredClone(parsed.data),
            name: parsed.data.name.trim(),
            description: parsed.data.description.trim(),
          };
          if (code === DEMO_CODE) {
            // The demo company's app wears them.
            config = saved;
            version += 1;
            return { kind: 'saved', doc: docNow() };
          }
          const kept = {
            ...current,
            config: saved,
            version: `v${Number(current.version.slice(1)) + 1}`,
          };
          otherSettings.set(code, kept);
          return { kind: 'saved', doc: structuredClone(kept) };
        },
        (): SaveClientSettingsResult => ({
          kind: 'conflict',
          current: structuredClone(settingsOf(code)),
        }),
      ),

    setClientPicture: (code, kind, picture, readAt) =>
      call(
        'setClientPicture',
        (): PictureResult => {
          if (!device.operatorAuthId()) throw signedOut();
          const current = settingsOf(code);
          if ((current.pictures[kind]?.version || null) !== readAt) {
            return { kind: 'conflict', doc: structuredClone(current) };
          }
          if (code === DEMO_CODE) {
            // The demo company's app wears it.
            held[kind] = { picture, tick: ++pictureTick };
            return { kind: 'saved', doc: docNow() };
          }
          const tick = ++pictureTick;
          const view =
            picture !== null
              ? { address: picture, version: `q${tick}` }
              : isIconKind(kind)
                ? { ...docNow().pictures[kind]!, version: '' }
                : null;
          const kept = { ...current, pictures: { ...current.pictures, [kind]: view } };
          otherSettings.set(code, kept);
          return { kind: 'saved', doc: structuredClone(kept) };
        },
        (): PictureResult => ({ kind: 'conflict', doc: structuredClone(settingsOf(code)) }),
      ),

    copyClientPicture: (code, kind, from, readAt) =>
      call(
        'copyClientPicture',
        (): PictureResult => {
          if (!device.operatorAuthId()) throw signedOut();
          const current = settingsOf(code);
          if ((current.pictures[kind]?.version || null) !== readAt) {
            return { kind: 'conflict', doc: structuredClone(current) };
          }
          // The source is a picture another client stores at that very version: none, or another, is a 400.
          const source = clients.has(from.code) ? settingsOf(from.code).pictures[kind] : null;
          if (!source || source.version === '' || source.version !== from.version) {
            throw new ApiError(400, true);
          }
          if (code === DEMO_CODE) {
            // The demo company's app wears it, at the source's version.
            held[kind] = { picture: source.address, tick: Number(source.version.slice(1)) };
            return { kind: 'saved', doc: docNow() };
          }
          const kept = { ...current, pictures: { ...current.pictures, [kind]: { ...source } } };
          otherSettings.set(code, kept);
          return { kind: 'saved', doc: structuredClone(kept) };
        },
        (): PictureResult => ({ kind: 'conflict', doc: structuredClone(settingsOf(code)) }),
      ),

    saveStaffSetup: (next, readAt) =>
      call(
        'saveStaffSetup',
        () => {
          if (!settingsShownOf(shownNow()).staff) throw new ApiError(403);
          if (readAt !== `s${setupVersion}`) return { kind: 'conflict' as const };
          setup = settledSetup(setup, next, [...people.values()]);
          setupVersion += 1;
          enter('staff.setup', null);
          return {
            kind: 'saved' as const,
            doc: { setup: servedSetup(), version: `s${setupVersion}` },
          };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    getClientStaffSetup: (code) =>
      call('getClientStaffSetup', (): ClientStaffSetupReply => {
        if (!device.operatorAuthId()) throw signedOut();
        return staffSetupOf(code);
      }),

    setClientStaffSetup: (code, next, readAt) =>
      call(
        'setClientStaffSetup',
        (): SaveClientStaffSetupResult => {
          if (!device.operatorAuthId()) throw signedOut();
          const current = staffSetupOf(code);
          if (readAt !== current.version) return { kind: 'conflict' };
          if (code === DEMO_CODE) {
            // The demo company's own setup: its app reads it as the root's save leaves it.
            setup = settledSetup(setup, next, [...people.values()]);
            setupVersion += 1;
          } else {
            otherSetups.set(code, {
              setup: settledSetup(current.setup, next, []),
              version: `o${Number(current.version.slice(1) || 0) + 1}`,
            });
          }
          return { kind: 'saved', doc: staffSetupOf(code) };
        },
        (): SaveClientStaffSetupResult => ({ kind: 'conflict' }),
      ),

    // The version is whatever the copy is made of, read as text and folded to 64 hex digits: the same
    // state is the same version, so "no change" answers the version just given.
    staffCopy: (held) =>
      call('staffCopy', async () => {
        const data = {
          setup: servedSetup(),
          people: kept().sort(byCode).map(docOf),
        };
        const version = await sha256Hex(JSON.stringify([data, isRoot(), sees()]));
        return held === version
          ? { changed: false as const, version }
          : { changed: true as const, version, data };
      }),

    listEmployees: () => call('listEmployees', () => kept().map(sentTo).sort(byCode)),

    getEmployee: (id) => call('getEmployee', () => docOf(person(id))),

    // The acts the fake's own writes entered, newest first, a page at a time: the cursor is the
    // last line's id, as the log's is the last entry's.
    personHistory: (id, after) =>
      call('personHistory', () => {
        return historyPage(id, (entry) => entry.targetId === id, after, personLineOf);
      }),

    // What the person did: the entries made under their actor id, read as the BFF reads them.
    personHistoryBy: (id, after) =>
      call('personHistoryBy', () => {
        return historyPage(id, (entry) => entry.actorId === personActorId(id), after, ownLineOf);
      }),

    addEmployee: (request) =>
      call(
        'addEmployee',
        () => {
          const code = request.code
            ? normaliseEmployeeCode(request.code)
            : nextCode(
                staffConfig(setup).numbering,
                [...people.values()].map((existing) => existing.code),
              );
          if ([...people.values()].some((existing) => existing.code === code)) {
            return { kind: 'taken' as const };
          }
          const root = isRoot();
          // Personal items only from who sees them, as the BFF refuses.
          if (request.personal !== undefined && !sees()) throw new ApiError(403);
          const added: Employee = {
            id: crypto.randomUUID(),
            code,
            name: request.name,
            department: root ? linkOf(setup.departments, request.departmentId) : null,
            position: root ? linkOf(setup.positions, request.positionId) : null,
            permissions: {},
            archived: false,
            ...structuredClone(
              keptPerson(request, { extra: {} }, { setup: servedSetup(), sees: sees() }),
            ),
          };
          people.set(added.id, added);
          versions.set(added.id, 1);
          if (root) ready.add(added.id);
          enter('employee.create', added.id, null, added);
          return {
            kind: 'added' as const,
            reply: { employee: docOf(added), password: root ? MADE_PASSWORD : null },
          };
        },
        () => ({ kind: 'taken' as const }),
      ),

    // Each row is added as one add by hand; the people come without a sign-in, which the root gives.
    importEmployees: (rows) =>
      call('importEmployees', async () => {
        const results: ImportResult[] = [];
        for (const row of rows) {
          // A row the system was busy on is its own result and the call goes on, as the BFF's does.
          const added = await fake.addEmployee(row).catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 503) return null;
            throw error;
          });
          if (!added) {
            results.push({ kind: 'refused', reason: 'busy' });
            continue;
          }
          if (added.kind === 'taken') {
            results.push({ kind: 'refused', reason: 'taken' });
            continue;
          }
          const { employee } = added.reply.employee;
          ready.delete(employee.id);
          // The add by hand was entered as an add; the import's own entry is the one kept.
          logged.pop();
          enter('employee.import', employee.id, null, employee);
          results.push({ kind: 'added', employee });
        }
        return { results };
      }),

    // The version is whatever the copy is made of, as the staff copy's is.
    customersCopy: (held) =>
      call('customersCopy', async () => {
        mayAny(['customers.canView', 'orders.canCreate', 'orders.canEdit']);
        const data = { customers: [...customers.values()].sort(byCode).map(customerDocOf) };
        const version = await sha256Hex(JSON.stringify(data));
        return held === version
          ? { changed: false as const, version }
          : { changed: true as const, version, data };
      }),

    productsCopy: (held) =>
      call('productsCopy', async () => {
        mayAny(['products.canView', 'orders.canCreate', 'orders.canEdit']);
        const data = { products: [...products.values()].sort(byCode).map(productDocOf) };
        const version = await sha256Hex(JSON.stringify(data));
        return held === version
          ? { changed: false as const, version }
          : { changed: true as const, version, data };
      }),

    listCustomers: () =>
      call('listCustomers', () => {
        mayOnly('customers.canView');
        return inOrder(customers);
      }),

    getCustomer: (id) =>
      call('getCustomer', () => {
        mayOnly('customers.canView');
        const found = customers.get(id);
        return found ? customerDocOf(found) : null;
      }),

    addCustomer: (request) =>
      call(
        'addCustomer',
        () => {
          const record = addInto(
            'customers.canCreate',
            customers,
            customerVersions,
            request,
            addCustomerRequestSchema,
            (row, code) =>
              customerSchema.parse({
                id: crypto.randomUUID(),
                code,
                name: row.name,
                extra: row.extra,
              }),
            CUSTOMER_NUMBERING,
          );
          if (record) enter('customer.create', record.id, null, { code: record.code });
          return record
            ? { kind: 'added' as const, doc: customerDocOf(record) }
            : { kind: 'taken' as const };
        },
        () => ({ kind: 'taken' as const }),
      ),

    saveCustomer: (id, request) =>
      call(
        'saveCustomer',
        () => {
          mayOnly('customers.canEdit');
          const found = customers.get(id);
          if (!found) throw notFound();
          if (request.version !== `c${customerVersions.get(id)}`) {
            return { kind: 'conflict' as const };
          }
          found.name = request.name;
          found.extra = structuredClone(request.extra);
          customerVersions.set(id, (customerVersions.get(id) as number) + 1);
          enter('customer.save', id, null, { code: found.code });
          return { kind: 'saved' as const, doc: customerDocOf(found) };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    deleteCustomer: (id, version) =>
      call(
        'deleteCustomer',
        () => {
          mayOnly('customers.canDelete');
          const found = customers.get(id);
          // A record already gone is the same end, as the api reads the server's 404.
          if (!found) return { kind: 'deleted' as const };
          if (version !== `c${customerVersions.get(id)}`) return { kind: 'conflict' as const };
          customers.delete(id);
          customerVersions.delete(id);
          enter('customer.delete', id, { code: found.code }, null);
          return { kind: 'deleted' as const };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    listProducts: () =>
      call('listProducts', () => {
        mayOnly('products.canView');
        return inOrder(products);
      }),

    getProduct: (id) =>
      call('getProduct', () => {
        mayOnly('products.canView');
        const found = products.get(id);
        return found ? productDocOf(found) : null;
      }),

    addProduct: (request) =>
      call(
        'addProduct',
        () => {
          const record = addInto(
            'products.canCreate',
            products,
            productVersions,
            request,
            addProductRequestSchema,
            (row, code) =>
              productSchema.parse({
                id: crypto.randomUUID(),
                code,
                name: row.name,
                unit: row.unit,
                price: row.price,
                stocked: row.stocked,
                extra: row.extra,
              }),
            PRODUCT_NUMBERING,
          );
          if (record) enter('product.create', record.id, null, { code: record.code });
          return record
            ? { kind: 'added' as const, doc: productDocOf(record) }
            : { kind: 'taken' as const };
        },
        () => ({ kind: 'taken' as const }),
      ),

    saveProduct: (id, request) =>
      call(
        'saveProduct',
        () => {
          mayOnly('products.canEdit');
          const found = products.get(id);
          if (!found) throw notFound();
          if (request.version !== `p${productVersions.get(id)}`) {
            return { kind: 'conflict' as const };
          }
          found.name = request.name;
          found.unit = request.unit;
          found.price = request.price;
          found.stocked = request.stocked;
          found.extra = structuredClone(request.extra);
          productVersions.set(id, (productVersions.get(id) as number) + 1);
          enter('product.save', id, null, { code: found.code });
          return { kind: 'saved' as const, doc: productDocOf(found) };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    deleteProduct: (id, version) =>
      call(
        'deleteProduct',
        () => {
          mayOnly('products.canDelete');
          const found = products.get(id);
          if (!found) return { kind: 'deleted' as const };
          if (version !== `p${productVersions.get(id)}`) return { kind: 'conflict' as const };
          products.delete(id);
          productVersions.delete(id);
          enter('product.delete', id, { code: found.code }, null);
          return { kind: 'deleted' as const };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    importCustomers: (rows) =>
      call('importCustomers', () => {
        rootOnly();
        return importInto(
          customers,
          rows,
          importCustomerRowSchema,
          (request, code) =>
            customerSchema.parse({
              id: crypto.randomUUID(),
              code,
              name: request.name,
              extra: request.extra,
            }),
          CUSTOMER_NUMBERING,
        );
      }),

    importProducts: (rows) =>
      call('importProducts', () => {
        rootOnly();
        return importInto(
          products,
          rows,
          importProductRowSchema,
          (request, code) =>
            productSchema.parse({
              id: crypto.randomUUID(),
              code,
              name: request.name,
              unit: request.unit,
              price: request.price,
              stocked: request.stocked,
              extra: request.extra,
            }),
          PRODUCT_NUMBERING,
        );
      }),

    listOrders: (from, to) =>
      call('listOrders', () => {
        mayOnly('orders.canView');
        if (from > to || addDays(from, ORDER_LIST_DAYS - 1) < to) throw new ApiError(400);
        return [...orders.values()]
          .filter((one) => one.day >= from && one.day <= to)
          .map((one) => structuredClone(one))
          .sort(newestOrdersFirst);
      }),

    getOrder: (day, id) =>
      call('getOrder', () => {
        mayOnly('orders.canView');
        return orderDoc(orderAt(day, id));
      }),

    createOrder: (request) =>
      call('createOrder', () => {
        mayOnly('orders.canCreate');
        const made: Order = {
          id: crypto.randomUUID(),
          number: numberText(ORDER_PREFIX, lastOrder + 1),
          day: request.day,
          state: 'draft',
          ...priced(request),
          request: null,
          madeAt: Date.now(),
          extra: structuredClone(request.extra),
        };
        lastOrder += 1;
        orders.set(made.id, made);
        orderVersions.set(made.id, 1);
        enter('order.create', made.id, null, { number: made.number, day: made.day });
        return orderDoc(made);
      }),

    // What the fake's own writes did to the order and to each delivery it had, as the BFF reads them.
    orderHistory: (day, id) =>
      call('orderHistory', () => {
        mayOnly('orders.canView');
        const own = logged.filter((entry) => entry.targetId === orderAt(day, id).id).reverse();
        const deliveries = new Set(deliveryIdsOf(own));
        const theirs = logged.filter((entry) => deliveries.has(entry.targetId ?? '')).reverse();
        return { lines: orderActsOf([...own, ...theirs]) };
      }),

    saveOrder: (day, id, request) =>
      call(
        'saveOrder',
        () => {
          mayOnly('orders.canEdit');
          const found = orderAt(day, id);
          const stale = orderStale(found, request.version, found.state === 'draft');
          if (stale) return stale;
          if (request.day !== day) throw new ApiError(400);
          Object.assign(found, priced(request, found.lines), {
            extra: structuredClone(request.extra),
          });
          enter('order.save', found.id, null, { number: found.number, day: found.day });
          return orderMoved(found);
        },
        () => ({ kind: 'conflict' as const, current: orderDoc(orderAt(day, id)) }),
      ),

    confirmOrder: (day, id, request) =>
      call(
        'confirmOrder',
        () => issue(day, id, request, true),
        () => ({ kind: 'conflict' as const, current: orderDoc(orderAt(day, id)) }),
      ),

    sendOrder: (day, id, request) =>
      call(
        'sendOrder',
        () => issue(day, id, request, false),
        () => ({ kind: 'conflict' as const, current: orderDoc(orderAt(day, id)) }),
      ),

    cancelOrder: (day, id, request: CancelRequest) =>
      call(
        'cancelOrder',
        (): OrderResult => {
          mayOnly('orders.canDelete');
          const found = orderAt(day, id);
          const stale = orderStale(
            found,
            request.version,
            found.state === 'draft' || (found.state === 'confirmed' && !deliveredOf(found)),
          );
          if (stale) return stale;
          enter('order.cancel', found.id, null, { number: found.number, day: found.day });
          return withdraw(found);
        },
        () => ({ kind: 'conflict' as const, current: orderDoc(orderAt(day, id)) }),
      ),

    listDeliveries: (day) =>
      call('listDeliveries', () => {
        mayOnly('deliveries.canView');
        return [...requests.values()]
          .filter((one) => one.day === day)
          .map((one) => structuredClone(one))
          .sort(
            (a, b) =>
              a.driver.code.localeCompare(b.driver.code) || a.number.localeCompare(b.number),
          );
      }),

    getDelivery: (day, id) =>
      call('getDelivery', () => {
        const found = readable(day, id);
        return requestDoc(found);
      }),

    myDeliveries: (day) =>
      call('myDeliveries', () => {
        const driver = mayDeliver();
        const rank = (one: DeliveryRequest) => (one.state === 'waiting' ? 0 : 1);
        const mine = [...requests.values()].filter((one) => one.driver.id === driver.id);
        const earlier = mine
          .filter(
            (one) =>
              one.state === 'waiting' &&
              one.day < day &&
              one.day >= addDays(day, 1 - ORDER_LIST_DAYS),
          )
          .sort((a, b) => a.day.localeCompare(b.day) || a.number.localeCompare(b.number));
        const today = mine
          .filter((one) => one.day === day && one.state !== 'cancelled')
          .sort((a, b) => rank(a) - rank(b) || a.number.localeCompare(b.number));
        return [...earlier, ...today].map((one) => structuredClone(one));
      }),

    deliver: (day, id, request) =>
      call<DeliveryResult>(
        'deliver',
        () => {
          const driver = mayDeliver();
          const found = requestAt(day, id);
          if (found.driver.id !== driver.id) throw new ApiError(403);
          if (request.version !== `g${requestVersions.get(id)}` || found.state !== 'waiting') {
            return { kind: 'conflict', current: requestDoc(found) };
          }
          // No address asked for: no photo was meant to be sent, so nothing is delivered.
          if (!asked.has(id)) throw new ApiError(400);
          // A driver who may see and change customers fixes where the delivery went, as the BFF does.
          const user = signedInUser(device.authId()!);
          if (can(user, 'customers.canView') && can(user, 'customers.canEdit')) {
            found.customer = filledFrom(found.customer, customers.get(found.customer.id));
          }
          // The photo, then the request, then the order, as the BFF writes them.
          deliverRequest(found, sent.get(id) ?? null);
          enter('delivery.deliver', found.id, null, { number: found.number, day: found.day });
          return { kind: 'done', doc: requestDoc(found) };
        },
        // The office cancels the order, and so the request, before the driver's send arrives.
        () => {
          const found = requestAt(day, id);
          withdraw(orders.get(found.order.id)!);
          return { kind: 'conflict', current: requestDoc(found) };
        },
      ),

    askPhotoAddress: (day, id, request) =>
      call<PhotoAddressResult>('askPhotoAddress', () => {
        const driver = mayDeliver();
        if (!photoAddressRequestSchema.safeParse(request).success) throw new ApiError(400);
        const found = requestAt(day, id);
        if (found.driver.id !== driver.id) throw new ApiError(403);
        if (found.state !== 'waiting') return { kind: 'conflict', current: requestDoc(found) };
        asked.add(id);
        enter('delivery.photo', found.id, null, { number: found.number, day: found.day });
        return { kind: 'address', url: `${PHOTO_STORE}/upload/${id}` };
      }),

    putPhoto: (url, photo) =>
      call('putPhoto', () => {
        const id = url.slice(`${PHOTO_STORE}/upload/`.length);
        if (!url.startsWith(`${PHOTO_STORE}/upload/`) || !asked.has(id)) throw new ApiError(403);
        if (!proofIsValid(photo)) throw new ApiError(400);
        sent.set(id, photo);
      }),

    getDeliveryPhoto: (day, id) =>
      call('getDeliveryPhoto', () => {
        const found = readable(day, id);
        if (found.state !== 'delivered') throw notFound();
        // A picture that never arrived leaves an address that leads nowhere.
        return { url: proofs.get(found.id) ?? `${PHOTO_STORE}/never-arrived/${found.id}` };
      }),

    cancelDelivery: (day, id, request: CancelRequest) =>
      call<DeliveryResult>(
        'cancelDelivery',
        () => {
          mayOnly('deliveries.canDelete');
          const found = requestAt(day, id);
          if (request.version !== `g${requestVersions.get(id)}` || found.state !== 'waiting') {
            return { kind: 'conflict', current: requestDoc(found) };
          }
          // The request is cancelled first; the order then names no live request.
          cancelRequest(found);
          enter('delivery.cancel', found.id, null, { number: found.number, day: found.day });
          return { kind: 'done', doc: requestDoc(found) };
        },
        () => ({ kind: 'conflict', current: requestDoc(requestAt(day, id)) }),
      ),

    listReconciliations: (day) =>
      call('listReconciliations', () => {
        mayOnly('deliveries.canView');
        return [...closed.values()]
          .filter((one) => one.day === day)
          .map((one) => structuredClone(one))
          .sort((a, b) => a.driver.code.localeCompare(b.driver.code));
      }),

    closeDay: (day, driverId, request) =>
      call<CloseDayResult>(
        'closeDay',
        () => closeDay(day, driverId, request),
        // The driver delivers what still waits before the close arrives, as the full run does it.
        () => {
          for (const one of requests.values()) {
            if (one.day === day && one.driver.id === driverId && one.state === 'waiting') {
              deliverRequest(one, DEMO_WALK_PROOF);
            }
          }
          return { kind: 'moved' };
        },
      ),

    listDrivers: () =>
      call('listDrivers', () => {
        mayOnly('orders.canEdit');
        return driversNow();
      }),

    saveEmployee: (id, request) =>
      call(
        'saveEmployee',
        () => {
          const found = person(id);
          if (request.version !== `e${versions.get(id)}`) return { kind: 'conflict' as const };
          if (request.personal !== undefined && !sees()) throw new ApiError(403);
          const before = structuredClone(found);
          const kept = keptPerson(request, found, { setup: servedSetup(), sees: sees() });
          found.name = request.name;
          found.extra = structuredClone(kept.extra);
          // what the save keeps is written whole: an item it does not keep is gone
          delete found.shortName;
          delete found.personal;
          if (kept.shortName !== undefined) found.shortName = kept.shortName;
          if (kept.personal !== undefined) found.personal = structuredClone(kept.personal);
          if (request.departmentId !== undefined) {
            found.department = linkOf(setup.departments, request.departmentId);
          }
          if (request.positionId !== undefined) {
            found.position = linkOf(setup.positions, request.positionId);
          }
          if (request.permissions) found.permissions = { ...request.permissions };
          enter('employee.save', id, before, found);
          return { kind: 'saved' as const, doc: moved(found) };
        },
        // Someone saved first: their phone is stored before the conflict is answered, as the stack's
        // walk does it through the real API, so the page can say what they changed it to.
        () => {
          const found = people.get(id);
          // a person the fake does not hold has no newer save to show, as for the other cues
          if (found) {
            const before = structuredClone(found);
            found.extra = { ...found.extra, phone: SOMEONE_FIRST_PHONE };
            enter('employee.save', id, before, found);
            moved(found);
          }
          return { kind: 'conflict' as const };
        },
      ),

    setPassword: (id, password) =>
      call('setPassword', () => {
        notTheOwner(id);
        ready.add(person(id).id);
        closeInvite(id);
        enter('employee.password', id);
        return { password: password ?? MADE_PASSWORD };
      }),

    changeCode: (id, request) =>
      call(
        'changeCode',
        () => {
          const found = person(id);
          if (request.version !== `e${versions.get(id)}`) return { kind: 'conflict' as const };
          const code = normaliseEmployeeCode(request.code);
          if ([...people.values()].some((other) => other.id !== id && other.code === code)) {
            return { kind: 'taken' as const };
          }
          found.code = code;
          closeInvite(id);
          enter('employee.code', id);
          return { kind: 'changed' as const, doc: moved(found) };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    setEmail: (id, request) =>
      call(
        'setEmail',
        () => {
          const found = person(id);
          if (!staffConfig(servedSetup()).fields.email) throw new ApiError(403);
          if (request.version !== `e${versions.get(id)}`) return { kind: 'conflict' as const };
          const email = request.email === null ? null : normaliseSignInName(request.email);
          if ([...people.values()].some((other) => other.id !== id && other.email === email)) {
            return { kind: 'taken' as const };
          }
          if (email === null) delete found.email;
          else found.email = email;
          enter('employee.email', id);
          return { kind: 'set' as const, doc: moved(found) };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    issueQr: (id) =>
      call('issueQr', () => {
        notTheOwner(id);
        person(id);
        if (!staffConfig(servedSetup()).fields.qr) throw new ApiError(403);
        // Counted, not random: the same walk shows the same link on every build, so an answer
        // given to the screen keeps holding.
        const secret = `fake-qr-minted-${++minted}`;
        qrs.set(id, secret);
        invites.delete(id);
        enter('employee.qr', id);
        return { link: qrLink(DEMO_CODE, id, secret), expiresAt: Date.now() + QR_MINUTES * 60_000 };
      }),

    issueInvite: (id) =>
      call('issueInvite', () => {
        notTheOwner(id);
        person(id);
        if (!staffConfig(servedSetup()).fields.qr) throw new ApiError(403);
        // Counted as the QR codes are, and replacing the person's last one-time sign-in.
        const secret = `fake-invite-minted-${++minted}`;
        qrs.set(id, secret);
        invites.add(id);
        enter('employee.invite', id);
        return {
          link: inviteLink(DEMO_CODE, id, secret),
          expiresAt: Date.now() + INVITE_DAYS * 24 * 60 * 60_000,
        };
      }),

    signInQr: (id, secret) =>
      call('signInQr', () => {
        const staff = people.get(id);
        if (
          !staffConfig(servedSetup()).fields.qr ||
          !staff ||
          staff.archived ||
          qrs.get(id) !== secret
        ) {
          throw signedOut();
        }
        // Spent: a second opening finds nothing.
        qrs.delete(id);
        invites.delete(id);
        inUse.delete(`${STAFF_HANDLE}${staff.id}`);
        return {
          authId: `${STAFF_HANDLE}${staff.id}`,
          expiresAt: Date.now() + WEEK,
          user: staffUser(staff),
        };
      }),

    changePassword: (_current, password) =>
      call<ChangePasswordResult>(
        'changePassword',
        () => {
          const handle = device.authId();
          if (!handle) throw signedOut();
          if (!passwordIsValid(password)) throw new ApiError(400);
          closeInviteOf(handle);
          ownAct('employee.password');
          return {
            kind: 'changed' as const,
            session: { authId: handle, expiresAt: Date.now() + WEEK, user: signedInUser(handle) },
          };
        },
        undefined,
        () => ({ kind: 'wrong' as const }),
      ),

    getPhoto: (id) =>
      call('getPhoto', () => {
        person(id);
        if (!staffConfig(servedSetup()).fields.avatar) throw new ApiError(403);
        return photoNow(id);
      }),

    savePhoto: (id, request) =>
      call(
        'savePhoto',
        () => {
          person(id);
          if (!staffConfig(servedSetup()).fields.avatar) throw new ApiError(403);
          const held = photos.get(id);
          if (request.version !== (held ? `p${held.version}` : '')) {
            return { kind: 'conflict' as const, current: photoNow(id) };
          }
          const version = (held?.version ?? 0) + 1;
          photos.set(id, { photo: request.photo, version });
          enter('employee.photo', id);
          return {
            kind: 'saved' as const,
            reply: { photo: request.photo, version: `p${version}` },
          };
        },
        () => ({ kind: 'conflict' as const, current: photoNow(id) }),
      ),

    archiveEmployee: (id, readAt) =>
      call(
        'archiveEmployee',
        () => {
          notTheOwner(id);
          const found = person(id);
          if (readAt !== `e${versions.get(id)}`) return { kind: 'conflict' as const };
          enter('employee.archive', id, found, { ...found, archived: true });
          found.archived = true;
          closeInvite(id);
          return { kind: 'archived' as const, doc: moved(found) };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    restoreEmployee: (id, readAt) =>
      call(
        'restoreEmployee',
        () => {
          const found = person(id);
          if (readAt !== `e${versions.get(id)}`) return { kind: 'conflict' as const };
          enter('employee.restore', id, found, { ...found, archived: false });
          found.archived = false;
          closeInvite(id);
          return { kind: 'restored' as const, doc: moved(found) };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    deleteEmployee: (id, readAt) =>
      call(
        'deleteEmployee',
        () => {
          rootOnly();
          notTheOwner(id);
          // A second delete: the BFF answers a 404 marked `RECORD_DELETED` and the real client reads it as the same end.
          const there = people.get(id);
          if (there && isDeleted(there)) return { kind: 'deleted' as const };
          const found = person(id);
          if (readAt !== `e${versions.get(id)}`) return { kind: 'conflict' as const };
          const after = {
            ...found,
            archived: true,
            extra: { ...found.extra, [DELETED_KEY]: true },
          };
          enter('employee.delete', id, found, after);
          found.archived = true;
          found.extra = after.extra;
          moved(found);
          return { kind: 'deleted' as const };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    listClients: () =>
      call('listClients', () => {
        if (!device.operatorAuthId()) throw signedOut();
        return [...clients.values()]
          .map((client) => {
            const move = moves.get(client.code);
            return {
              ...client,
              box: boxOf.get(client.code) ?? HOME_BOX,
              ...(move ? { move: { form: move.mark, box: move.swept } } : {}),
            };
          })
          .sort(newestFirst);
      }),

    listOperators: () =>
      call('listOperators', () => {
        const handle = device.operatorAuthId();
        if (!handle) throw signedOut();
        const me = handle === JOINED_HANDLE ? INVITED_OPERATOR : DEMO_OPERATOR;
        return team.map((one) => ({ ...one, you: one.id === me.id })).sort(addedNewestFirst);
      }),

    addOperator: (request) =>
      call(
        'addOperator',
        () => {
          const handle = device.operatorAuthId();
          if (!handle) throw signedOut();
          const parsed = addOperatorRequestSchema.safeParse(request);
          if (!parsed.success) throw new ApiError(400, true);
          const { name } = parsed.data;
          if (team.some((one) => sameOperatorName(one.name, name)))
            return { kind: 'taken' as const };
          const me = handle === JOINED_HANDLE ? INVITED_OPERATOR : DEMO_OPERATOR;
          addedOperators += 1;
          const id = `00000000-0000-4000-8000-0000000003${String(addedOperators).padStart(2, '0')}`;
          team = [
            ...team,
            {
              id,
              name,
              state: 'invited',
              addedBy: me.name,
              addedByTerminal: false,
              addedAt: Date.now(),
              passkeys: 0,
              signedInAt: null,
            },
          ];
          return {
            kind: 'made' as const,
            id,
            link: joinLinkPath(
              `fake-join-link-${String(addedOperators).padStart(2, '0')}`.padEnd(43, '0'),
            ),
          };
        },
        () => ({ kind: 'taken' as const }),
      ),

    newOperatorLink: (id, request) =>
      call('newOperatorLink', () => {
        const handle = device.operatorAuthId();
        if (!handle) throw signedOut();
        if (!operatorLinkRequestSchema.safeParse(request).success) throw new ApiError(400, true);
        const me = handle === JOINED_HANDLE ? INVITED_OPERATOR : DEMO_OPERATOR;
        if (!team.some((one) => one.id === id)) throw notFound();
        if (id === me.id) throw new ApiError(403, true);
        addedLinks += 1;
        return {
          link: joinLinkPath(
            `fake-new-link-${String(addedLinks).padStart(2, '0')}`.padEnd(43, '0'),
          ),
        };
      }),

    deleteOperator: (id, request) =>
      call('deleteOperator', () => {
        const handle = device.operatorAuthId();
        if (!handle) throw signedOut();
        if (!deleteOperatorRequestSchema.safeParse(request).success) throw new ApiError(400, true);
        const me = handle === JOINED_HANDLE ? INVITED_OPERATOR : DEMO_OPERATOR;
        const gone = team.find((one) => one.id === id);
        if (!gone) throw notFound();
        if (id === me.id) throw new ApiError(403, true);
        // The ones they added read no adder, as the BFF's roster reads a deleted one's name.
        team = team
          .filter((one) => one.id !== id)
          .map((one) =>
            one.addedBy === gone.name && !one.addedByTerminal ? { ...one, addedBy: null } : one,
          );
      }),

    deleteClient: (code, request) =>
      call('deleteClient', () => {
        if (!device.operatorAuthId()) throw signedOut();
        // As the BFF orders it: the client, then the body, and only then a write.
        if (!clients.has(code)) throw notFound();
        if (!deleteClientRequestSchema.safeParse(request).success) throw new ApiError(400, true);
        clients.delete(code);
        return { left: 0 };
      }),

    moveClient: (code, request) =>
      call('moveClient', () => {
        if (!device.operatorAuthId()) throw signedOut();
        // As the route orders it: the client, then the body, then the line's state.
        if (!clients.has(code)) throw notFound();
        const parsed = moveClientRequestSchema.safeParse(request);
        if (!parsed.success) throw new ApiError(400, true);
        const move = moves.get(code);
        const here = boxOf.get(code) ?? HOME_BOX;
        if ('to' in parsed.data) {
          const { to } = parsed.data;
          if (!DEMO_BOXES.some((box) => box.name === to) || to === here) {
            throw new ApiError(400, true);
          }
          if (move) throw new ApiError(409, true);
          moves.set(code, { from: here, to, queue: [...COPY_PRESSES], mark: 'copying', swept: to });
          return { phase: 'waiting' as const, seconds: 2 };
        }
        if (!move) throw notFound();
        if ('stop' in parsed.data) {
          if (move.mark === 'sweeping') throw new ApiError(409, true);
          move.queue = [...STOP_PRESSES];
          move.mark = 'sweeping';
          return { phase: 'stopped' as const, seconds: 2 };
        }
        const reply = move.queue.shift()!;
        if (reply.phase === 'switched') {
          boxOf.set(code, move.to);
          move.mark = 'sweeping';
          move.swept = move.from;
        }
        if (reply.phase === 'done') {
          moves.delete(code);
          if (boxOf.get(code) === HOME_BOX) boxOf.delete(code);
        }
        return reply;
      }),

    setRootPassword: (code, request) =>
      call('setRootPassword', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!clients.has(code)) throw notFound();
        const parsed = setRootPasswordRequestSchema.safeParse(request);
        if (!parsed.success) throw new ApiError(400, true);
        return { made: parsed.data.password === null ? MADE_PASSWORD : null };
      }),

    operatorBoxes: () =>
      call('operatorBoxes', () => {
        if (!device.operatorAuthId()) throw signedOut();
        const onBox = (name: string) =>
          name === HOME_BOX
            ? clients.size - boxOf.size
            : [...boxOf.values()].filter((box) => box === name).length;
        return DEMO_BOXES.map(({ name, freeBytes }) => ({
          name,
          companies: onBox(name),
          freeBytes,
        }));
      }),

    makeClient: (code, name, _ownerName, box) =>
      call(
        'makeClient',
        () => {
          if (clients.has(code)) return { kind: 'taken' as const };
          if (box !== undefined && box !== HOME_BOX) boxOf.set(code, box);
          clients.set(code, { code, name, madeAt: Date.now(), link: clientLinkPath(code) });
          keepMethods(code, STARTING_SIGN_IN_METHODS, null);
          return {
            kind: 'made' as const,
            client: {
              link: clientLinkPath(code),
              rootName: DEMO_ROOT_NAME,
              password: MADE_PASSWORD,
            },
          };
        },
        () => ({ kind: 'taken' as const }),
      ),
  };
  return fake;
}

/** The tab's own mark that it runs the fake: a reload, or a page the app navigates to, loses the
 * address's search, and must not turn into the real app. */
const FAKE_KEY = 'credo.fake';

/** What the app is given on `?fake`: the fake, and a device kept in the tab's own storage, linked
 * to the demo company, so a fake sign-in never touches what the device keeps for the real app.
 * The tab remembers the switch once read, so a reload without `?fake` is still the fake; null when
 * the address names no `?fake` and the tab never did. `&no-staff` has the company with no person yet, `&empty` no customer, product or order yet, `&sign-ins` has the company use sign-in by
 * email and by QR code; `&drift` has c-storage a build ahead of the others. */
export function fakeParts(search: string, storage: Parameters<typeof createDeviceStore>[0]) {
  const params = new URLSearchParams(search);
  if (!params.has('fake') && storage.getItem(FAKE_KEY) === null) return null;
  storage.setItem(FAKE_KEY, '1');
  const device = createDeviceStore(storage, storage);
  device.setClientCode(DEMO_CODE);
  const cue = parseCue(params.get('cue'));
  return {
    api: createFakeApi({
      device,
      cue,
      signIns: params.has('sign-ins'),
      drift: params.has('drift'),
      noDrivers: params.has('no-drivers'),
      noStaff: params.has('no-staff'),
      empty: params.has('empty'),
      photoLost: params.has('photo-lost'),
      storage,
    }),
    device,
    passkeys: createFakePasskeys({ cue }),
    build: DEMO_SERVICES.build,
    /** The fake build's today is the data set's, so the week of orders is the week shown. */
    today: () => DEMO_TODAY,
  };
}
