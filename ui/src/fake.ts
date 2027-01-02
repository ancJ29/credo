import {
  heldTagFor,
  copySentTo,
  partSent,
  sentInPart,
  dayCopy,
  markedVersion,
  type PriceSight,
  priceSightOf,
  WITHHELD_DATA,
  withheldFrom,
  withheldVersion,
  personalSentTo,
  personalVersion,
  withoutPersonal,
  confirmOptionsRequestSchema,
  foldGoods,
  holdsOfProduct,
  movesOfProduct,
  newFiledId,
  type Stock,
  type StockFigures,
  stockAfter,
  type StockMove,
  type ConfigDoc,
  changesHiddenGroup,
  CREDO_COLOUR,
  codesFor,
  DEFAULT_NUMBERING,
  type FirstSetupPart,
  type FirstSetupPlan,
  firstSetupRequestSchema,
  type FirstSetupView,
  alone,
  maySetUp,
  startingConfig,
  STARTING_SWITCHES,
  drawIcon,
  type PictureKind,
  pngOf,
  storedDeflate,
  isIconKind,
  addCustomerRequestSchema,
  CODE_TAKEN,
  CUSTOMER_NUMBERING,
  importCustomerRowSchema,
  importProductRowSchema,
  PRODUCT_NUMBERING,
  type Numbering,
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
  can,
  REF_SEES,
  type Ref,
  type CancelRequest,
  type ReopenOrderRequest,
  asksByMessage,
  mayCancel,
  mayCancelRest,
  mayGive,
  mayReopen,
  sameValue,
  type FailDeliveryRequest,
  failDeliveryRequestSchema,
  type ReceivedBackRequest,
  correctable,
  correctedLines,
  correctOrderRequestSchema,
  correctionStands,
  correctionTo,
  handedNote,
  markedNote,
  messagedAs,
  NO_LINES_REFUSED,
  UNNAMED_REFUSED,
  isUnnamed,
  walksInUnnamed,
  type MessagePhotosReply,
  orderPhotoAddressRequestSchema,
  orderPhotoIsValid,
  PHOTOS_UNSENT,
  ordersByMessage,
  PICKS_REFUSED,
  type OrderLine,
  confirmedAlone,
  type CorrectOrderRequest,
  seenRequestSchema,
  type SeenRequest,
  type UrgentOrderRequest,
  urgentOrderRequestSchema,
  type PaymentRequest,
  type CancelPaymentRequest,
  paymentRequestSchema,
  cancelPaymentRequestSchema,
  paymentProblem,
  withPayment,
  byHandOf,
  freeOf,
  noteIdsOf,
  sharedOut,
  withToCollect,
  withPaymentCancelled,
  withClosePayments,
  type Payment,
  type OutsideOrderRequest,
  type MendCarrierRequest,
  outsideOrderRequestSchema,
  mendCarrierRequestSchema,
  type OfficeDeliveredRequest,
  officeDeliveredRequestSchema,
  awaitsOffice,
  type OutsideDoneRequest,
  outsideDoneRequestSchema,
  goesOutsideNow,
  awaitsOutside,
  givenAt,
  givesNow,
  reportsNow,
  outsideSentAt,
  orderOpen,
  requestOrderOf,
  noteFieldsOf,
  orderFieldsSentTo,
  orderFieldsVersion,
  withoutOrderFields,
  withoutMemos,
  keepsMemos,
  mayDelete,
  MEMO_LATE,
  type MemoRequest,
  memoRequestSchema,
  MEMOS_FULL,
  MEMOS_MAX,
  MEMOS_OFF,
  type OrderMemo,
  saveOrderFieldsRequestSchema,
  saveDeliveryFieldsRequestSchema,
  type SaveDeliveryFieldsRequest,
  type SaveOrderFieldsRequest,
  asShown,
  type ReturnRequest,
  returnRequestSchema,
  returnProblem,
  withReturn,
  thousandthsOf,
  type MoveDeliveryRequest,
  type DriverNoteRequest,
  type PointRequest,
  driverNotedAs,
  driverNoteRequestSchema,
  pointedAs,
  pointRequestSchema,
  withoutDriverNote,
  type MoveStatusRequest,
  statusOf,
  type ClientListItem,
  type CloseDayRequest,
  customerAddedAs,
  customerSchema,
  clientLinkPath,
  joinLinkPath,
  driverDay,
  type DeliveryRequest,
  type CopiesReply,
  type CopyName,
  copyPartsOf,
  daySchema,
  deliveryRequestSchema,
  customerIdOf,
  filledFrom,
  isWalkIn,
  deliveryIdsOf,
  orderActsOf,
  type Driver,
  driversOf,
  type ClientStaffSetupReply,
  type DocumentSetupDoc,
  type DocumentSetupKind,
  type ListSetupDoc,
  type SetupList,
  type Employee,
  type EmployeeDoc,
  gapOf,
  HISTORY_PAGE,
  OWN_ACTS,
  type OwnLine,
  handedInSchema,
  type ImportResult,
  keptSetupParts,
  savedColourSlots,
  type SaveStaffSetupRequest,
  layersOf,
  newestFirst,
  type OperatorItem,
  sameOperatorName,
  nextCode,
  nextDayNumber,
  dayCode,
  type Order,
  orderSchema,
  DELETED_KEY,
  importPersonRowSchema,
  isDeleted,
  keptPerson,
  notedAs,
  orderAddedAs,
  personAddedAs,
  productAddedAs,
  ownLineOf,
  personActorId,
  personLineOf,
  type ReadEntry,
  type PhotoReply,
  type PhotoSource,
  type PhotoPlace,
  photoPoint,
  pinnedByPhoto,
  placesFromPhoto,
  GONE_CUSTOMER,
  goneProduct,
  unpricedProduct,
  pricesOn,
  repacksOnCorrect,
  totalOf,
  PARTS_MAX,
  giveOf,
  answerLands,
  answersOf,
  answerShortRequestSchema,
  countOrderRequestSchema,
  countReplaces,
  mayCount,
  sameGoods,
  shortWithin,
  withoutShort,
  type AnswerShortRequest,
  type CountOrderRequest,
  partOfLink,
  priceLines,
  walkInCopyOf,
  withoutRest,
  photoAddressRequestSchema,
  proofIsValid,
  PROOF_ASKS_MAX,
  PROOF_MAX,
  deliverSentRequestSchema,
  normaliseEmployeeCode,
  baseSetup,
  normaliseSignInName,
  numberIn,
  ROOT_NAME,
  normalisePhone,
  phoneOfName,
  passwordIsValid,
  productSchema,
  INVITE_DAYS,
  inviteLink,
  QR_MINUTES,
  qrLink,
  type Reconciliation,
  reconciliationSchema,
  resolvePermissions,
  sameIds,
  type SaveOrderRequest,
  type SendOrderRequest,
  HOME_BOX,
  type MoveClientReply,
  sendableOn,
  withPlace,
  saveConfigRequestSchema,
  saveStaffSwitchesRequestSchema,
  clientFlowReplySchema,
  type ClientFlowReply,
  clientSettingsShownReplySchema,
  type ClientSettingsShownReply,
  saveClientFlowRequestSchema,
  saveClientSettingsShownRequestSchema,
  settingsShownOf,
  type CustomField,
  clientSignInMethodsReplySchema,
  type ClientSignInMethodsReply,
  saveClientSignInMethodsRequestSchema,
  type SignInMethods,
  EVERY_SIGN_IN_METHOD,
  NO_SWITCHES,
  servedSetupOf,
  STARTING_SETTINGS,
  STARTING_SHOWN,
  receivedBy,
  stockKept,
  stockOn,
  RECONCILE_OFF,
  reconcileOn,
  withoutGoods,
  STARTING_SIGN_IN_METHODS,
  type StaffSwitchesReply,
  staffSwitchesReplySchema,
  setRootPasswordRequestSchema,
  sha256Hex,
  namesHeldTwice,
  staffConfig,
  type StaffSetup,
  type StoredStaffSetup,
  type TenantConfig,
  type UserView,
  waitAfter,
  type StaffUnit,
  DAY_CLOSED,
  CHANGE_DRIVER_OFF,
  changesDriver,
  changeDayDriverRequestSchema,
  type ChangeDayDriverRequest,
  changeDriverRequestSchema,
  type ChangeDriverRequest,
  type ChangeDayDriverReply,
  PHOTOS_FULL,
  isWrongDate,
  madeOn,
  madeDaysFor,
  addDays,
  handedRound,
  mayArrange,
  orderRoundRequestSchema,
  type Point,
  type Round,
  type RoundDay,
  type RoundWrite,
  withRoundDay,
  WRONG_DATE,
  datedAs,
  orderableOn,
  orderDayOf,
  ORDER_DATE_REFUSED,
  DELIVER_DATE_REFUSED,
  plannableOn,
  withCodeName,
  nameStaffRequestSchema,
  notNamed,
  type CopyMoved,
  DEFAULT_LINE,
  flowOfLine,
  type Line,
  FLOW_KINDS,
  type FlowMoved,
  type FlowPress,
  type FlowRecord,
  flowKey,
  run,
  NO_DOCUMENT_SETUPS,
  PREFIX_TAKEN,
  firstSaveOrderRequestSchema,
  resaveOrderRequestSchema,
  saveCustomerRequestSchema,
  saveEmployeeRequestSchema,
  saveProductRequestSchema,
  PERMISSIONS,
  limitsPresses,
  mayPress,
  type PermissionId,
  type Press,
  type Presses,
  type PressesDoc,
  pressesDocSchema,
  readCompanyFile,
  type CompanyFile,
  pressesSentTo,
  settledPresses,
  mergePresses,
  type ClientPressesDoc,
  countedPresses,
  saveClientPressesRequestSchema,
  withKeptPeople,
  savePressesRequestSchema,
  stepsOf,
  LINK_MS,
  TRACKING_OFF,
  trackingAddress,
  trackingHandle,
  trackingOn,
  slipOn,
  sendOrderRequestSchema,
  cancelRequestSchema,
  moveDeliveryRequestSchema,
  trackedNoteId,
  trackedOrder,
  trackedNewestFirst,
  type Customer,
  type TrackedReply,
  photoTooOld,
  photoYearsOf,
  vietnamDay,
} from '@credo/shared';
import {
  DEMO_BOXES,
  DEMO_CLIENTS,
  DEMO_CODE,
  DEMO_CONFIG,
  DEMO_LOGO,
  DEMO_CUSTOMER_FIELDS,
  DEMO_PRODUCT_FIELDS,
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_DELIVERY_PHOTOS,
  DEMO_DRIVER_QR_SECRET,
  DEMO_ORDERS,
  companyLineOf,
  DEMO_PRESSES,
  DEMO_TURNS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
  DEMO_QR_SECRET,
  DEMO_EMPLOYEES,
  DEMO_INVITED_NAME,
  DEMO_JOIN_TOKEN,
  DEMO_MADE_TAG,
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
  DEMO_STAFF_SWITCHES,
  OPERATOR_NAME,
  DEMO_TEAM,
  demoId,
} from '@credo/shared/demo';
import {
  type Api,
  type SavePressesResult,
  type SaveClientPressesResult,
  ApiError,
  type ChangePasswordResult,
  type OwnPasskeyOptionsResult,
  type OwnQrResult,
  type CloseDayResult,
  type DeliveryResult,
  type RoundResult,
  type PhotoAddressResult,
  type OrderPhotoAddressResult,
  type OrderResult,
  type SaveClientSignInMethodsResult,
  type SaveFlowResult,
  type SaveSettingsShownResult,
  type PictureResult,
  type SaveClientSettingsResult,
  type SaveClientStaffSetupResult,
  type SaveDocumentSetupResult,
  type SaveListSetupResult,
  type SaveStaffSwitchesResult,
} from './api';
import { createDeviceStore } from './device';
import { newId, newVersion } from './ids';
import { type Passkeys, PasskeyAlreadyHere, PasskeyNotGiven } from './passkeys';
import { CALL_RIGHTS, type CallGuard, type CallRight } from './fakeRights';
import { sameWhateverTheKeyOrder } from './rightsParent';

/** The statuses the address may ask the fake to answer, once. */
const STATUSES = [401, 403, 404, 409, 503] as const;
type Status = (typeof STATUSES)[number];

/** The tag no list holds, asked of a list by a device whose copy was made for another sight: it is sent the list whole. */
const NO_TAG = '-';
/** The kinds of copy that hold money, told by a version that names the sight they were made for. */
const PRICED_COPIES: ReadonlySet<string> = new Set([
  'products',
  'orders',
  'deliveries',
  'closed-days',
]);
/** What the authenticator may be asked to answer instead of a passkey: it was not given. */
const NOT_GIVEN = 'notGiven';

/** What a call may be asked to do instead of an answer: nothing at all, as when the BFF is down. */
const SILENT = 'silent';

/** Where the fake's photo store would be: a name no one answers, so a picture that was not sent
 * leads nowhere. The pictures that were sent are their own data URLs. */
const PHOTO_STORE = 'https://photos.invalid';

/** A save that turns the slip's or the customers' link's setting off with no phone keeps the one stored, as the BFF
 * does: whoever read the settings before signing in was not told it, and a page saves back what it read. */
function withPhoneKept(next: TenantConfig, stored: TenantConfig): TenantConfig {
  const config = { ...next };
  for (const field of ['deliverySlip', 'customerTracking'] as const) {
    const phone = stored[field]?.phone;
    const setting = config[field];
    if (phone && setting && !setting.on && !setting.phone) config[field] = { ...setting, phone };
  }
  return config;
}

/** The phone of a setting that is off is told to whoever is signed in alone. */
function withoutOffPhones(config: TenantConfig): TenantConfig {
  return {
    ...config,
    ...(config.deliverySlip?.phone && !slipOn(config) ? { deliverySlip: { on: false } } : {}),
    ...(config.customerTracking?.phone && !trackingOn(config)
      ? { customerTracking: { on: false } }
      : {}),
  };
}

/** The phone another person's save gives a person when the cue `saveEmployee:409` makes the next save lose. */
const SOMEONE_FIRST_PHONE = '0903 111 999';

/** The name of a company as it is made in the fake: its owner's, and nothing of the data set's. */
const FRESH_COMPANY = 'Minh Phát';
/** The departments a begun setup holds in the fake, with the people each is to have. */
const BEGUN_PLAN = [
  { name: 'Văn phòng', people: 2 },
  { name: 'Kho', people: 4 },
  { name: 'Giao nhận', people: 4 },
] as const;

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
const INVITED_OPERATOR = { id: demoId(202), name: DEMO_INVITED_NAME };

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
const OWNER_ID = demoId(109);
/** The company's own id, which the root's own QR code is kept under. */
const COMPANY_ID = demoId(901);
const OWNER_NAME = 'Nguyễn Thị Hoa';
/** Her phone as digits, which the operator typed as the company was made: kept on her person, and her sign-in name. */
const OWNER_PHONE = '0909123456';
/** The root as the owner sees herself: a person's name, every right, and her id in the staff's list. */
const OWNER_ROOT: UserView = { name: OWNER_NAME, root: true, permissions: {}, person: OWNER_ID };
/** The password every fake sign-in hands out, since none is ever checked. */
const MADE_PASSWORD = 'Tbnkhmvrqc!4827';
/** A staff member's handle is this and their id; the root's is the bare prefix. */
const STAFF_HANDLE = 'fake.session.';

type Options = {
  /** Where the fake finds out whether this device holds a handle. */
  device: Pick<ReturnType<typeof createDeviceStore>, 'authId' | 'operatorAuthId'> &
    Partial<Pick<ReturnType<typeof createDeviceStore>, 'clientCode'>>;
  cue: Cue | null;
  /** The clock the fake stamps what it records with (a delivery, a photo, a close, a send): the real one unless a scene fixes it. Expiries and waits read the real clock. */
  now?: () => number;
  /** A deploy half done: c-storage runs the newer build the others have not reached. */
  drift?: boolean;
  /** No one is allowed to deliver yet: the data set's drivers' departments lack the right. */
  noDrivers?: boolean;
  /** The company has no person yet: the staff list is empty, to be seen on its own. */
  noStaff?: boolean;
  /** The company has no customer, no product and no order yet: a new company's first day. */
  empty?: boolean;
  /** A company as it is made, with its owner alone and the first setup in the state named: `open` (asked),
   * `off` (put off with "Để sau") or `begun` (the departments written, the people not yet). */
  firstSetup?: 'open' | 'off' | 'begun';
  /** The demo company's methods, where none are kept, are kept with QR code off: a scene's door
   * without its QR button. */
  noQr?: boolean;
  /** The week's waiting request of the second driver was delivered without its picture: the driver
   * asked where to send it and never sent, so its address leads nowhere. */
  photoLost?: boolean;
  /** The company's statuses and rules for orders and deliveries: the default where none is given. */
  line?: Line;
  /** Who presses each step: none where none is given. */
  presses?: Presses;
  /** A company that chose prices optional: `off` keeps the data set's prices, `some` leaves the first product its price and no other,
   * `none` takes every product's price away. */
  prices?: 'off' | 'some' | 'none';
  /** A company that turned inventory off: no product's stock is kept, whatever its tick. */
  stock?: 'off';
  /** A company that turned reconciling off: a close is refused. */
  reconcile?: 'off';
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
/** The key under which the tab keeps the statuses and rules the operator saved, with the company's code
 * after it: the answer the operator's read gives, as the tab's own JSON. */
const FLOW_KEY = 'credo.fake.flow';

/** The key under which the tab keeps who presses each step, as the root saved it, with the company's code
 * after it: the answer the root's read gives, as the tab's own JSON. */
const PRESSES_KEY = 'credo.fake.presses';

/** What a stored text holds: null for none, and for text that is not JSON. */
const jsonOf = (raw: string | null): unknown => {
  try {
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
};

/** One of the company's lists kept whole, as the BFF keeps it: its records in the order added, each with
 * its version, the last numbers given, and the version of the list, which every write moves. */
function wholeList<Held extends { id: string }>(seed: Held[]) {
  type Entry = { v: string; record: Held; memos?: OrderMemo[] };
  const docs = new Map<string, Entry>(
    seed.map((record) => [record.id, { v: newVersion(), record }]),
  );
  const numbering: Record<string, number> = {};
  let version = seed.length > 0 ? newVersion() : '';
  const moved = () => {
    const before = version;
    version = newVersion();
    return { before, after: version };
  };
  return {
    numbering,
    at: (id: string) => docs.get(id),
    /** How an act that wrote nothing moved the list. */
    unmoved: () => ({ before: version, after: version }),
    records: () => [...docs.values()].map(({ record }) => record),
    version: () => version,
    /** What the copy's route answers: the list whole, or "no change" to the version it is at. */
    copy: (held: string) =>
      held !== '' && held === version
        ? { changed: false as const, version }
        : {
            changed: true as const,
            version,
            data: structuredClone({
              ...(Object.keys(numbering).length > 0 ? { numbering } : {}),
              records: [...docs.values()],
            }),
          },
    /** One write: each record in the place of the one of its id, or after the last. */
    put: (records: Held[]) => {
      // what stands beside a record, an order's memos, stays through its save
      const made = records.map((record) => ({
        ...docs.get(record.id),
        v: newVersion(),
        record,
      }));
      for (const doc of made) docs.set(doc.record.id, doc);
      return { docs: structuredClone(made), copy: moved() };
    },
    /** An order's memos written beside it, its version as it was; none leaves no field. */
    memos: (id: string, memos: OrderMemo[]) => {
      const { memos: _was, ...rest } = docs.get(id)!;
      docs.set(id, memos.length === 0 ? rest : { ...rest, memos });
      return moved();
    },
    remove: (id: string) => {
      docs.delete(id);
      return moved();
    },
  };
}
type WholeList<Held extends { id: string }> = ReturnType<typeof wholeList<Held>>;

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
  now: stamp = () => Date.now(),
  drift = false,
  noDrivers = false,
  noStaff: noStaffAsked = false,
  empty: emptyAsked = false,
  firstSetup: firstSetupAsked,
  noQr = false,
  photoLost = false,
  line = DEFAULT_LINE,
  presses,
  prices: pricesAsked,
  stock: stockAsked,
  reconcile: reconcileAsked,
  storage: tabStorage = memoryStore(),
}: Options): Api {
  // A company opened as new is made now: what the tab kept of the demo company (its switches, sign-in
  // methods and shown groups) is not read, and its own saves live for this visit alone.
  const visit = memoryStore();
  const ofDemo = (key: string) =>
    key.endsWith(`.${DEMO_CODE}`) &&
    [SWITCHES_KEY, METHODS_KEY, SHOWN_KEY, FLOW_KEY, PRESSES_KEY].some((one) =>
      key.startsWith(one),
    );
  const storage: typeof tabStorage = {
    getItem: (key) =>
      (firstSetupAsked !== undefined && ofDemo(key) ? visit : tabStorage).getItem(key),
    setItem: (key, value) =>
      (firstSetupAsked !== undefined && ofDemo(key) ? visit : tabStorage).setItem(key, value),
  };
  // A company as it is made is a new company's first day, its owner alone in it.
  const fresh = firstSetupAsked !== undefined;
  const noStaff = noStaffAsked || fresh;
  const empty = emptyAsked || fresh;
  let config: TenantConfig = fresh
    ? startingConfig(FRESH_COMPANY, STARTING_SETTINGS)
    : structuredClone(DEMO_CONFIG);
  if (pricesAsked !== undefined) config = { ...config, prices: false };
  if (stockAsked !== undefined) config = { ...config, stock: false };
  if (reconcileAsked !== undefined) config = { ...config, reconcile: false };
  let version = 1;
  /** The company's pictures, each as the data URL itself, with the tick it was last saved at. */
  const held: Record<PictureKind, { picture: string | null; tick: number }> = {
    logo: { picture: fresh ? null : DEMO_LOGO, tick: 1 },
    'logo-on-colour': { picture: null, tick: 1 },
    'tab-icon': { picture: null, tick: 1 },
    'app-icon': { picture: null, tick: 1 },
  };
  /** The tick the last picture of any client was saved at: one counter for every client, so no two saves share a version, a copy's included, as the stack's tags do. */
  let pictureTick = 1;
  /** The drawn icon of the company as it is now, as a data URL, kept by name and colour: the tab's at 64, the phone's at 192. */
  const drawnIcons = new Map<string, string>();
  const drawnIcon = (kind: 'tab-icon' | 'app-icon') => {
    const key = `${kind}|${config.name}|${config.colour}|${config.markLetters ?? ''}`;
    if (!drawnIcons.has(key)) {
      const png = pngOf(
        drawIcon(
          {
            name: config.name,
            code: 'demo',
            colour: config.colour,
            markLetters: config.markLetters,
          },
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
    if (one.picture !== null) return { address: one.picture, version: demoId(one.tick) };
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
  let setup: StoredStaffSetup = empty && noStaff ? baseSetup() : structuredClone(DEMO_STAFF_SETUP);
  if (noDrivers) {
    setup.departments = setup.departments.map(({ permissions, ...rest }) => ({
      ...rest,
      permissions: { ...permissions, 'deliveries.canDeliver': false },
    }));
  }
  let setupVersion = 1;
  /** A company's switches and tag: the operator's save as the tab keeps it (a value that does not
   * read is dropped), or what it was made with. */
  const switchesOf = (code: string): StaffSwitchesReply => {
    const kept = staffSwitchesReplySchema.safeParse(
      jsonOf(storage.getItem(`${SWITCHES_KEY}.${code}`)),
    );
    if (kept.success) return kept.data;
    const made =
      code !== DEMO_CODE
        ? NO_SWITCHES
        : fresh
          ? STARTING_SWITCHES
          : empty && noStaff
            ? NO_SWITCHES
            : DEMO_STAFF_SWITCHES;
    return { switches: made, version: DEMO_MADE_TAG };
  };
  /** A company's sign-in methods and tag: the operator's save as the tab keeps it (a value that does
   * not read is dropped), or what it was made with. */
  const methodsOf = (code: string): ClientSignInMethodsReply => {
    const kept = clientSignInMethodsReplySchema.safeParse(
      jsonOf(storage.getItem(`${METHODS_KEY}.${code}`)),
    );
    if (kept.success) return kept.data;
    // As the stack: a company made by the operator starts with the code and the QR.
    const made = fresh && code === DEMO_CODE ? STARTING_SIGN_IN_METHODS : EVERY_SIGN_IN_METHOD;
    return { methods: made, version: DEMO_MADE_TAG };
  };
  /** Keeps a company's methods under a new tag, as the BFF's record is written. */
  const keepMethods = (code: string, methods: SignInMethods) => {
    const doc = { methods, version: newVersion() };
    storage.setItem(`${METHODS_KEY}.${code}`, JSON.stringify(doc));
    return doc;
  };
  /** A company made from now on starts with Branding alone, as the BFF writes it. */
  const keepShown = (code: string) =>
    storage.setItem(
      `${SHOWN_KEY}.${code}`,
      JSON.stringify({ shown: STARTING_SHOWN, version: newVersion() }),
    );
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
  /** A company's statuses and rules and their tag: the operator's save as the tab keeps it (a value that
   * does not read is dropped), else the config the fake was made with, with no tag. */
  const heldLine = (code: string): ClientFlowReply => {
    const kept = clientFlowReplySchema.safeParse(jsonOf(storage.getItem(`${FLOW_KEY}.${code}`)));
    return kept.success && kept.data.version !== null ? kept.data : { line, version: null };
  };
  /** The config the engine runs for a company's line. */
  const flowOf = (code: string) => flowOfLine(heldLine(code).line);
  /** Who presses each step and their tag: the root's save as the tab keeps it, else what the fake was made
   * with, with no tag. */
  const pressesOf = (code: string): PressesDoc => {
    const kept = pressesDocSchema.safeParse(jsonOf(storage.getItem(`${PRESSES_KEY}.${code}`)));
    return kept.success && kept.data.version !== null
      ? kept.data
      : { presses: (code === DEMO_CODE ? presses : undefined) ?? {}, version: null };
  };
  /** The same as credo's operator is answered them: departments and counts. */
  const clientPressesOf = (code: string): ClientPressesDoc => {
    const { presses, version } = pressesOf(code);
    return structuredClone({ presses: countedPresses(presses), version });
  };
  /** Whether the demo company runs a config of its own: one the operator saved, or the fake was made with. */
  const flowSaved = () => {
    const now = heldLine(DEMO_CODE);
    return now.version !== null || now.line !== DEFAULT_LINE;
  };
  /** The groups the demo company's own app is shown: those the operator saved, none before. */
  const shownNow = () => {
    const kept = shownOf(DEMO_CODE);
    return kept.version === null ? undefined : kept.shown;
  };
  /** A company's setup as it is served: what the operator set for it over its own. */
  const servedSetup = (code: string = DEMO_CODE, stored: StoredStaffSetup = setup) =>
    structuredClone(servedSetupOf(stored, switchesOf(code).switches, methodsOf(code).methods));
  /** The setup a save makes of the one stored: ids minted, the parts it leaves out kept as they were. A unit removed that a working person holds is a 400, as the BFF refuses it. */
  const settledSetup = (
    stored: StoredStaffSetup,
    next: SaveStaffSetupRequest['setup'],
    working: Employee[],
  ): StoredStaffSetup => {
    const mint = (units: typeof next.departments) =>
      units.map((unit) => ({ ...unit, id: unit.id ?? newId() }));
    const saved: StoredStaffSetup = structuredClone({
      // As the BFF: the server gives a department its colour (a slot sent is ignored) and a position none.
      departments: savedColourSlots(mint(next.departments), stored.departments),
      positions: mint(next.positions).map(({ colourSlot: _, ...position }) => position),
      ...keptSetupParts(next, stored),
      extra: next.extra,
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
  const otherSetups = new Map<string, { setup: StoredStaffSetup; version: string }>();
  /** The lists' own fields the operator set for a company that is not the demo's. */
  const otherListSetups = {
    customers: new Map<string, ListSetupDoc>(),
    products: new Map<string, ListSetupDoc>(),
    orders: new Map<string, ListSetupDoc>(),
    deliveries: new Map<string, ListSetupDoc>(),
  };
  const listSetupOf = (list: SetupList, code: string): ListSetupDoc =>
    code === DEMO_CODE
      ? {
          setup: { customFields: structuredClone(listFields[list]) },
          version: listFields.setupVersion[list],
        }
      : (otherListSetups[list].get(code) ?? { setup: { customFields: [] }, version: '' });
  /** A client's setup as the operator reads it, with the working people in each unit as counts: the demo company's own, or another client's, empty until a save. */
  const staffSetupOf = (code: string): ClientStaffSetupReply => {
    if (!clients.has(code)) throw notFound();
    if (code !== DEMO_CODE) {
      const doc = otherSetups.get(code) ?? {
        setup: { departments: [], positions: [], extra: {} },
        version: '',
      };
      return {
        setup: servedSetup(code, doc.setup),
        version: doc.version,
        people: { departments: {}, positions: {} },
        stepsSet: limitsPresses(pressesOf(code).presses),
      };
    }
    const counts: ClientStaffSetupReply['people'] = { departments: {}, positions: {} };
    for (const person of staff.records()) {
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
      stepsSet: limitsPresses(pressesOf(code).presses),
    };
  };
  if (noQr && methodsOf(DEMO_CODE).version === DEMO_MADE_TAG) {
    keepMethods(DEMO_CODE, { ...methodsOf(DEMO_CODE).methods, qr: false });
  }
  // A new company's first day (`empty` with no staff) holds its owner as its first person, as the operator's create writes her.
  const ownerOn = empty && noStaff;
  const ownerPerson = (): Employee => ({
    id: OWNER_ID,
    code: fresh ? 'NV-001' : 'EMP-0001',
    name: OWNER_NAME,
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra: { phone: OWNER_PHONE },
  });
  const company = ownerOn ? [ownerPerson()] : noStaff ? [] : DEMO_EMPLOYEES;
  /** The staff, kept whole as the BFF keeps them, the deleted too. */
  const staff = wholeList<Employee>(company.map((person) => structuredClone(person)));
  /** Each person's photo and the version it is at; a person with none is not here. */
  const photos = new Map(
    Object.entries(DEMO_PHOTOS).map(([owner, photo]) => [owner, { photo, version: 1 }]),
  );
  /** Who holds a password: the data set's people but one, and each one given a password since. */
  const ready = new Set(
    DEMO_EMPLOYEES.filter((person) => person.code !== 'EMP-0007').map((p) => p.id),
  );
  /** A product's figures as they stand: none yet is 0 and 0 over the version `''`. */
  const stockFiguresOf = (id: string, kept: boolean): StockFigures => {
    const doc = stock.at(id);
    return {
      id,
      kept,
      version: doc?.v ?? '',
      hand: doc?.record.hand ?? 0,
      held: doc?.record.held ?? 0,
    };
  };
  /** A product's figures with the changes that moved them, as its page reads them. */
  const stockReplyOf = (id: string, kept: boolean) => {
    const sees = isRoot() || can(signedInUser(device.authId()!), 'orders.canView');
    return {
      ...stockFiguresOf(id, kept),
      moves: movesOfProduct(stockMoves, id, sees),
      holds: holdsOfProduct(stock.at(id)?.record.holds, sees),
    };
  };
  /** The company's customers and products, read through the shared schemas as the BFF reads its
   * lists. */
  const seededCustomers = empty ? [] : DEMO_CUSTOMERS;
  const seededProducts = (empty ? [] : DEMO_PRODUCTS).map(({ price, ...rest }, at) =>
    pricesAsked === 'none' || (pricesAsked === 'some' && at > 0) ? rest : { ...rest, price },
  );
  const seededOrders = empty ? [] : DEMO_ORDERS;
  const customers = wholeList(seededCustomers.map((one) => customerSchema.parse(one)));
  const products = wholeList(seededProducts.map((one) => productSchema.parse(one)));
  /** The company's stock figures, one record a product the orders or a count named, and the changes that moved them, oldest first. A company with a
   * table of goods starts with its first three products counted, ten in the warehouse of each. */
  const stock = wholeList<Stock>(
    flowOfLine(line).kinds.order?.goods
      ? seededProducts.slice(0, 3).map((one) => ({ id: one.id, hand: 10_000, held: 0 }))
      : [],
  );
  const stockMoves: StockMove[] = [];
  /** The drivers' stored orders, one record a driver: none until somebody arranges a day. */
  const rounds = wholeList<Round>([]);
  /** The lists of who presses as this device's person is sent them, where the company limits any step. */
  const listsSent = () => {
    const held = pressesOf(DEMO_CODE).presses;
    if (!limitsPresses(held)) return {};
    const handle = device.authId();
    const user = handle === null ? undefined : signedInUser(handle);
    const reader = user && { root: user.root, employeeId: user.person };
    return { presses: structuredClone(pressesSentTo(held, reader)) };
  };
  /** The lists' own fields as the root saved them (the demo's two of each, none for a company with
   * nothing; each list's `setupVersion` `''` until it has saved), and the copy every page reads, at a version of its own that each save
   * moves. */
  const listFields = {
    customers: empty ? ([] as CustomField[]) : structuredClone(DEMO_CUSTOMER_FIELDS),
    products: empty ? ([] as CustomField[]) : structuredClone(DEMO_PRODUCT_FIELDS),
    // the demo company sets no field of its orders
    orders: [] as CustomField[],
    deliveries: [] as CustomField[],
    setupVersion: {
      orders: '',
      deliveries: '',
      customers: empty ? '' : newVersion(),
      products: empty ? '' : newVersion(),
    },
    version: newVersion(),
    copy: (held: string) =>
      held === listFields.version
        ? { changed: false as const, version: listFields.version }
        : {
            changed: true as const,
            version: listFields.version,
            data: {
              customers: structuredClone(listFields.customers),
              products: structuredClone(listFields.products),
              ...(listFields.orders.length === 0
                ? {}
                : { orders: structuredClone(listFields.orders) }),
              ...(listFields.deliveries.length === 0
                ? {}
                : { deliveries: structuredClone(listFields.deliveries) }),
              // a company that set nothing is sent none, and the page reads the default
              ...(flowSaved() ? { line: structuredClone(heldLine(DEMO_CODE).line) } : {}),
              ...listsSent(),
            },
          },
  };
  /** How the code of an order and of a request is made, as the root saved it: the default, at no version, until it saves. */
  const documentSetups: Record<DocumentSetupKind, DocumentSetupDoc> = {
    orders: { setup: structuredClone(NO_DOCUMENT_SETUPS.orders), version: '' },
    deliveries: { setup: structuredClone(NO_DOCUMENT_SETUPS.deliveries), version: '' },
  };
  /** The code formats the operator set for a company that is not the demo's. */
  const otherDocumentSetups = {
    orders: new Map<string, DocumentSetupDoc>(),
    deliveries: new Map<string, DocumentSetupDoc>(),
  };
  const clientDocumentSetupOf = (kind: DocumentSetupKind, code: string): DocumentSetupDoc =>
    code === DEMO_CODE
      ? documentSetups[kind]
      : (otherDocumentSetups[kind].get(code) ?? {
          setup: structuredClone(NO_DOCUMENT_SETUPS[kind]),
          version: '',
        });
  /** The operator's save of a company's code format, in the root's place: whether or not its section is shown, the other kind's prefix refused as the root's is. The demo company's is the root's own. */
  const setClientDocumentSetup = (
    code: string,
    kind: DocumentSetupKind,
    next: DocumentSetupDoc['setup'],
    readAt: string,
  ): SaveDocumentSetupResult => {
    if (!device.operatorAuthId()) throw signedOut();
    if (!clients.has(code)) throw notFound();
    if (readAt !== clientDocumentSetupOf(kind, code).version) return { kind: 'conflict' };
    const other = clientDocumentSetupOf(kind === 'orders' ? 'deliveries' : 'orders', code);
    if (other.setup.numbering.prefix === next.numbering.prefix) {
      throw new ApiError(400, false, null, PREFIX_TAKEN);
    }
    const saved = { setup: structuredClone(next), version: newVersion() };
    if (code === DEMO_CODE) documentSetups[kind] = saved;
    else otherDocumentSetups[kind].set(code, saved);
    return { kind: 'saved', doc: structuredClone(saved) };
  };
  /** The root's save of a kind's code format: refused while its section is closed, the other kind's prefix refused, as the BFF refuses it. */
  const saveDocumentSetup = (
    kind: DocumentSetupKind,
    next: DocumentSetupDoc['setup'],
    readAt: string,
  ): SaveDocumentSetupResult => {
    // The codes are their kind's section: refused while credo shows the company no such section.
    if (!settingsShownOf(shownNow())[kind]) throw new ApiError(403);
    if (readAt !== documentSetups[kind].version) return { kind: 'conflict' };
    const other = documentSetups[kind === 'orders' ? 'deliveries' : 'orders'];
    if (other.setup.numbering.prefix === next.numbering.prefix) {
      throw new ApiError(400, false, null, PREFIX_TAKEN);
    }
    const before = documentSetups[kind].setup;
    documentSetups[kind] = { setup: structuredClone(next), version: newVersion() };
    enter(kind === 'orders' ? 'order.setup' : 'delivery.setup', null, before, next);
    return { kind: 'saved', doc: structuredClone(documentSetups[kind]) };
  };
  const conflicted = (): SaveListSetupResult => ({ kind: 'conflict' });
  const SETUP_ACTS = {
    customers: 'customer.setup',
    products: 'product.setup',
    orders: 'order.fieldSetup',
    deliveries: 'delivery.fieldSetup',
  } as const satisfies Record<SetupList, string>;
  /** The root's save of a list's own fields: refused while credo shows the company no such group. */
  const saveListSetup = (
    list: SetupList,
    next: ListSetupDoc['setup'],
    readAt: string,
  ): SaveListSetupResult => {
    if (!settingsShownOf(shownNow())[list]) throw new ApiError(403);
    if (readAt !== listFields.setupVersion[list]) return conflicted();
    const before = listFields[list];
    listFields[list] = structuredClone(next.customFields);
    listFields.setupVersion[list] = newVersion();
    listFields.version = newVersion();
    enter(SETUP_ACTS[list], null, { customFields: before }, next);
    return {
      kind: 'saved',
      doc: { setup: structuredClone(next), version: listFields.setupVersion[list] },
    };
  };
  const clientListSetup = (list: SetupList, code: string): ListSetupDoc => {
    if (!device.operatorAuthId()) throw signedOut();
    return structuredClone(listSetupOf(list, code));
  };
  const setClientListSetup = (
    list: SetupList,
    code: string,
    next: ListSetupDoc['setup'],
    readAt: string,
  ): SaveListSetupResult => {
    if (!device.operatorAuthId()) throw signedOut();
    if (readAt !== listSetupOf(list, code).version) return conflicted();
    if (code === DEMO_CODE) {
      // The demo company's own setup: its app reads it as the root's save leaves it.
      listFields[list] = structuredClone(next.customFields);
      listFields.setupVersion[list] = newVersion();
      listFields.version = newVersion();
    } else {
      otherListSetups[list].set(code, { setup: structuredClone(next), version: newVersion() });
    }
    return { kind: 'saved', doc: structuredClone(listSetupOf(list, code)) };
  };
  /** Each day's orders kept whole as the BFF keeps a day: the data set's, then any made since. */
  const orderDays = new Map<string, WholeList<Order>>();
  const ordersAt = (day: string) => {
    const seed = seededOrders.filter((one) => one.day === day);
    const held = orderDays.get(day) ?? wholeList(seed.map((one) => orderSchema.parse(one)));
    orderDays.set(day, held);
    return held;
  };
  /** Each day's delivery requests kept whole as the BFF keeps a day: those made on it (the day their id says),
   * the data set's, then any made since. */
  const deliveryDays = new Map<string, WholeList<DeliveryRequest>>();
  const dayAt = (madeDay: string) => {
    const day = madeDay;
    const held =
      deliveryDays.get(day) ??
      wholeList(
        DEMO_DELIVERIES.filter((one) => madeOn(one.id) === day).map((one) =>
          deliveryRequestSchema.parse(one),
        ),
      );
    deliveryDays.set(day, held);
    return held;
  };
  /** How many times each customer's link has been turned off, and whose is off now. The secret is no secret here:
   * it says the turn alone, so that an address opened afresh shows the data set's customer. */
  const linkTurns = new Map<string, number>();
  const linksOff = new Set<string>();
  const linkHandle = (customerId: string) =>
    `${customerId}.${`fake-link-${linkTurns.get(customerId) ?? 0}-`.padEnd(43, 'a')}`;
  /** A customer's unfinished orders, by the BFF's own rule, on the data set's day. */
  const trackedOf = (customer: Customer): TrackedReply => {
    const days = new Set([...seededOrders.map((one) => one.day), ...orderDays.keys()]);
    const orders = [...days]
      .flatMap((day) => ordersAt(day).records())
      .filter((order) => customerIdOf(order.customer) === customer.id)
      .flatMap((order) => {
        const noteId = trackedNoteId(order, DEMO_TODAY);
        const note = noteId === null ? undefined : dayAt(madeOn(noteId)!).at(noteId)?.record;
        return trackedOrder(order, note, DEMO_TODAY) ?? [];
      });
    return { customer: customer.name, orders: trackedNewestFirst(orders) };
  };
  /** Each delivery day's closed days kept whole, apart from its deliveries, one a driver under the driver's id. */
  const closedDays = new Map<string, WholeList<Reconciliation>>();
  const closedAt = (day: string) => {
    const held =
      closedDays.get(day) ??
      wholeList(
        DEMO_RECONCILIATIONS.filter((one) => one.day === day).map((one) =>
          reconciliationSchema.parse(one),
        ),
      );
    closedDays.set(day, held);
    return held;
  };
  const closedFor = (day: string, driverId: string) => closedAt(day).at(driverId)?.record;
  /** Each delivered request's photos in the order kept, by the request's id; the data set's, then any sent
   * since. A picture of `null` never arrived; `at`, `source` and `place` are the phone's where the photo was asked
   * for. */
  type Proof = {
    id?: string;
    picture: string | null;
    at?: number;
    source?: PhotoSource;
    place?: Point | undefined;
  };
  const proofs = new Map<string, Proof[]>(
    Object.entries(DEMO_DELIVERY_PHOTOS).map(([id, list]) => [
      id,
      list.map((picture) => ({ picture })),
    ]),
  );
  // The data set's last delivered request of a past day, not the first driver's, is the one whose
  // picture never arrived: its address leads nowhere, as the office's page must show.
  proofs.delete(
    DEMO_DELIVERIES.filter(
      (one) => one.state === 'delivered' && one.day < DEMO_TODAY && one.driver.code !== 'EMP-0005',
    ).at(-1)!.id,
  );
  /** The photos each request has had an address asked for, in the order asked, by the request's id: the photo's
   * id, the phone's time for it, how it was made and where. The pictures sent to those addresses are by the photo's id. */
  const asked = new Map<
    string,
    {
      id: string;
      at: number;
      source: PhotoSource;
      place?: Point | undefined;
      /** The place as the page sent it, how far off and when, for the rule of `placeFromPhoto`. */
      fix?: PhotoPlace | undefined;
      pending?: boolean;
    }[]
  >();
  const sent = new Map<string, string>();
  /** The photos of what customers sent that an address was asked for, by their id: whose order each is, the picture
   * once it came to the address and whether the page said it arrived. */
  const orderPhotos = new Map<string, { order: string; picture: string; sent: boolean }>();
  /** A photo asked under an id that is another order's is nobody's here. */
  const orderPhotoOf = (order: string, photo: string) => {
    const found = orderPhotos.get(photo);
    if (found && found.order !== order) throw notFound();
    return found;
  };
  /** Whether this person may send a photo of this order, as the BFF holds it; answers what holds the photo's id to
   * the order, asked once the right is. */
  const mustSendPhoto = (record: Order) => {
    const user = signedInUser(device.authId()!);
    const edits = isRoot() || can(user, 'orders.canEdit');
    if (record.state === 'draft') {
      if (!edits && !(user.person && record.madeBy === user.person)) throw new ApiError(403);
      return (photo: string) => {
        if (!record.message?.photos?.includes(photo)) throw new ApiError(400);
      };
    }
    if (!edits) throw new ApiError(403);
    const link = record.request;
    if (!correctable(record, link ? requestAt(link.id).record : undefined)) throw new ApiError(400);
    return () => undefined;
  };
  /** A photo named by this order that has not arrived as one of its own. */
  const unarrived = (order: string, photos: readonly string[] = []) =>
    photos.some((photo) => {
      const found = orderPhotos.get(photo);
      return found?.order !== order || !found.sent;
    });
  const arrivedOf = (order: string, ids: readonly string[]): MessagePhotosReply => ({
    photos: ids.flatMap((id) => {
      const found = orderPhotos.get(id);
      return found?.order === order && found.sent ? [{ id, url: found.picture }] : [];
    }),
  });
  /** Where a delivery's photo taken at `at` is read from, or `old`, past the years the company keeps photos: the
   * fake has no object's key, so the day it was taken stands for the day it was filed. An order's photo is filed as
   * it is sent here, so none of those is old. */
  const sourceOf = (url: string, at: number) =>
    photoTooOld(vietnamDay(at), DEMO_TODAY, photoYearsOf(config))
      ? { old: true as const }
      : { url };
  /** Refuses a photo past the most a request that no longer waits may hold, counting those that arrived. */
  const mustFitPhoto = ({ id, state }: DeliveryRequest, photo: string) => {
    if (state === 'waiting') return;
    const held: { id?: string; pending?: boolean }[] =
      (state === 'delivered' ? proofs.get(id) : asked.get(id)) ?? [];
    if (held.filter((one) => !one.pending && one.id !== photo).length >= PROOF_MAX)
      throw new ApiError(400, true, null, PHOTOS_FULL);
  };
  /** The next number of a kind in a day's list, past what the list holds, as the BFF draws it; the list keeps
   * the count of the kind. */
  const drawn = <Held extends { id: string; number: string }>(
    list: WholeList<Held>,
    kind: 'orders' | 'deliveries',
    day: string,
  ) => {
    const count = nextDayNumber(
      { numbering: list.numbering, records: list.records().map((record) => ({ record })) },
      kind,
      day,
    );
    list.numbering[kind] = count;
    return count;
  };
  /** How many QR codes have been minted: each one's secret is its number. */
  let minted = 0;
  /** The QR code each person was last shown, by the secret it signs in with; spending one removes it.
   * The data set holds two, a warehouse member's and the driver's, for the phone's walks. */
  const qrs = new Map<string, string>([
    [DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!.id, DEMO_QR_SECRET],
    [DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0005')!.id, DEMO_DRIVER_QR_SECRET],
  ]);

  /** Whether a press of this run gave the person the one they hold: the data set's two were sent to
   * nobody, so their replacing is not said. */
  const wasGiven = (id: string) => qrs.get(id)?.includes('-minted-') === true;
  /** The people whose live one-time sign-in is an invitation. As on the server, an act that gives the person's sign-in a new generation (a password, a lock or an unlock, passkeys removed, their own new password; a new code does not) closes it, and a QR code does not. */
  const invites = new Set<string>();
  const closeInvite = (id: string) => {
    if (invites.delete(id)) qrs.delete(id);
  };
  /** The person a session handle belongs to, for an act of their own that gives their sign-in a new
   * generation: it closes their invitation, and for the root their own QR code. */
  const closeInviteOf = (handle: string) => {
    if (handle.startsWith(STAFF_HANDLE)) closeInvite(handle.slice(STAFF_HANDLE.length));
    else qrs.delete(COMPANY_ID);
  };

  /** What the signed-in person is sent of the money in the records, as the BFF decides it; the whole where nobody is signed in. */
  const sightOf = (): PriceSight => {
    const handle = device.authId();
    return handle ? priceSightOf(signedInUser(handle)) : 'prices';
  };

  /** Whether the signed-in person is sent the personal items of the company's people. */
  const personalNow = () => {
    const handle = device.authId();
    return handle ? personalSentTo(signedInUser(handle)) : true;
  };
  /** Whether the signed-in person is sent the values of an order's own fields. */
  const orderFieldsNow = () => {
    const handle = device.authId();
    return handle ? orderFieldsSentTo(signedInUser(handle)) : true;
  };
  /** Whether the signed-in person is sent an order's memos. */
  const memosNow = () => {
    const handle = device.authId();
    return handle ? can(signedInUser(handle), 'orders.canView') : true;
  };
  /** An answer as the BFF sends it to the person signed in. */
  const asSentNow = <T>(value: T) =>
    withoutMemos(
      withoutOrderFields(
        withoutPersonal(withheldFrom(value, sightOf()), personalNow()),
        orderFieldsNow(),
      ),
      memosNow(),
    );

  /** A list's copy as the person is sent it: where a right keeps it from them (`COPY_RIGHTS`), the list read as
   * empty, or their own part of it (`partSent`), under a version that says so. */
  function sentByRight<Reply extends { version: string; data?: unknown }>(
    name: CopyName,
    held: string,
    read: (held: string) => Reply,
  ) {
    const handle = device.authId();
    if (!handle || copySentTo(name, signedInUser(handle))) return read(held);
    const all = read('');
    const version = withheldVersion(all.version);
    if (held !== '' && held === version) return { changed: false as const, version };
    // typed as no record, which every list is: a part holds some of this one's
    const part = partSent(
      name,
      sentInPart(name) ? (all.data as typeof WITHHELD_DATA) : WITHHELD_DATA,
      signedInUser(handle),
    );
    return { changed: true as const, version, data: structuredClone(part) };
  }

  /** The acts whose answer is an order alone, and those on a note that answer its order beside it. */
  const ORDER_ACTS = ['receiveOrderBack', 'recordPayment', 'cancelPayment'];
  const NOTE_ACTS = ['deliver', 'failDelivery', 'cancelDelivery', 'moveDeliveryStatus'];
  /** An act's answer holds its order only for who is sent orders (`copySentTo`), as the BFF's does. */
  const orderByRight = <T>(name: string, answered: T): T => {
    if (!ORDER_ACTS.includes(name) && !NOTE_ACTS.includes(name)) return answered;
    const handle = device.authId();
    const done = answered as { kind: string; doc: object };
    if (done.kind !== 'done' || !handle || copySentTo('orders', signedInUser(handle))) {
      return answered;
    }
    if (ORDER_ACTS.includes(name)) return { ...done, doc: null } as T;
    return { ...done, doc: { ...done.doc, order: null } } as T;
  };

  /** Runs `answer`, unless the cue names `call` and has not fired: then its status instead, as
   * the real call's own answer for it, or as the error every other call raises. What it answers
   * is what the BFF sends the person: the money their sight does not hold, and a person's personal items
   * where they may not see them, are taken off, in a copy, a write's answer and a conflict's current record
   * alike. */
  async function call<T>(
    name: string,
    answer: () => T | Promise<T>,
    onConflict?: () => T,
    onForbidden?: () => T,
  ): Promise<Awaited<T>> {
    // Refused before anything is read, as the server's guard refuses it.
    const guard = (CALL_RIGHTS as Partial<Record<string, CallGuard>>)[name];
    if (guard?.every) for (const one of [guard.right].flat()) mustMay(one);
    else if (guard) mustMay(guard.right, guard.sees);
    if (pending?.call === name && pending.status !== NOT_GIVEN) {
      const { status } = pending;
      pending = null;
      // Nothing answers: the request failed, or the edge's own error came back.
      if (status === SILENT) throw new ApiError(null);
      if (status === 409 && onConflict) return asSentNow(await onConflict());
      if (status === 403 && onForbidden) return asSentNow(await onForbidden());
      // The fake's BFF answered, in its own error shape.
      throw new ApiError(status, true);
    }
    return orderByRight(name, asSentNow(await answer()));
  }

  /** A copy of a list that holds money, as the BFF sends it: asked for by the tag the device's version names where
   * that was made for this person's sight, and told by a version that names it. */
  const sentFor = <Reply extends { version: string }>(
    held: string,
    ask: (tag: string) => Reply,
  ): Reply => {
    const sight = sightOf();
    const reply = ask(heldTagFor(held, sight) ?? NO_TAG);
    return { ...reply, version: markedVersion(reply.version, sight) };
  };

  /** A day's orders' copy, told by a version that says too whether their own fields are sent. */
  const ordersSentFor = <Reply extends { version: string }>(
    held: string,
    ask: (tag: string) => Reply,
  ): Reply => {
    // A version held needs no mark taken off: who is not sent the fields is not sent the copy either (`COPY_RIGHTS`),
    // so `sentByRight` reads it for them with no version.
    const reply = sentFor(held, ask);
    return { ...reply, version: orderFieldsVersion(reply.version, orderFieldsNow()) };
  };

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
  /** The addresses of requests an operator refused since the page loaded: nobody is there now, and the address is unknown. */
  const refusedCodes = new Set<string>();

  /** Another client's settings, held for the tab's life: read as credo starts a client, under its name. */
  const otherSettings = new Map<string, ConfigDoc>();
  /** A company made from now on is written with its starting settings, as the BFF writes them. */
  const keepStarting = (code: string, name: string) =>
    otherSettings.set(code, {
      config: { ...DEMO_CONFIG, name, colour: CREDO_COLOUR, ...STARTING_SETTINGS },
      version: 'v1',
      pictures: docNow().pictures,
    });
  /** What a company made from a group's file starts with, of the parts the fake keeps by company: as the BFF
   * writes it, its departments and positions under ids made here. */
  const keepFile = (code: string, file: CompanyFile) => {
    const held = settingsOf(code);
    otherSettings.set(code, { ...held, config: { ...held.config, ...file.settings } });
    if (file.signInMethods) keepMethods(code, file.signInMethods);
    const { departments, positions, customFields, numbering } = file.staff;
    const made = <T extends object>(unit: T) => ({ ...unit, id: newId() });
    const staffSetup: StoredStaffSetup = {
      departments: savedColourSlots(departments.map(made), []),
      positions: positions.map(made),
      ...(customFields ? { customFields } : {}),
      ...(numbering ? { numbering } : {}),
      base: baseSetup().base,
      extra: {},
    };
    otherSetups.set(code, { setup: staffSetup, version: newVersion() });
    for (const [list, fields] of [
      ['customers', file.customerFields],
      ['products', file.productFields],
      ['orders', file.orderFields],
      ['deliveries', file.deliveryFields],
    ] as const) {
      if (fields) {
        otherListSetups[list].set(code, {
          setup: { customFields: fields },
          version: newVersion(),
        });
      }
    }
    const parts = [
      [SHOWN_KEY, { shown: { ...shownOf(code).shown, ...file.shown } }],
      [SWITCHES_KEY, file.staffSwitches && { switches: file.staffSwitches }],
      [FLOW_KEY, file.line && { line: file.line }],
      [
        PRESSES_KEY,
        file.presses && {
          presses: withKeptPeople(mergePresses(file.presses, {}, staffSetup.departments), {}),
        },
      ],
    ] as const;
    for (const [key, part] of parts) {
      if (part)
        storage.setItem(`${key}.${code}`, JSON.stringify({ ...part, version: newVersion() }));
    }
  };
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
  /** When each person changed their password in this session, by handle. */
  const passwordSetAt = new Map<string, number>();
  /** Whether the signed-in handle holds a password: the root, a person who set one, and the people held with one. A person who holds none is refused a change, as the server refuses it (it asks for the current one). */
  const passwordHeld = (handle: string) =>
    isRoot() || passwordSetAt.has(handle) || ready.has(handle.slice(STAFF_HANDLE.length));
  const ownList = (handle: string) => {
    let held = ownLists.get(handle);
    if (!held) {
      const mine = staff.at(handle.slice(STAFF_HANDLE.length))?.record;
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

  /** A person's first sign-in makes the mark their add wrote (`signedIn: false`) `true`, as the BFF's `signInAs` does. */
  const firstSignIn = (person: Employee) => {
    if (person.signedIn === false) staff.put([{ ...person, signedIn: true }]);
  };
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
      person: person.id,
    };
  };
  /** The root as the company draws it: the owner, once she is its first person. */
  const rootView = () => (ownerOn ? OWNER_ROOT : ROOT);
  /** Who the device's handle names, the root when it names none of the data set's people. */
  const signedInUser = (handle: string): UserView => {
    const person = staff.at(handle.slice(STAFF_HANDLE.length))?.record;
    return handle.startsWith(STAFF_HANDLE) && person ? staffUser(person) : rootView();
  };
  const isRoot = () => !device.authId()?.startsWith(STAFF_HANDLE);
  /** Whoever the right lets, or for a step's press whoever `sees` where the company has a list, as the BFF
   * checks it on every call: a 403 for anybody else. */
  const mustMay = (right: CallRight, sees?: PermissionId) => {
    if (isRoot()) return;
    const user = signedInUser(device.authId()!);
    if (right !== 'root' && [right].flat().some((id) => can(user, id))) return;
    if (sees && can(user, sees) && limitsPresses(pressesOf(DEMO_CODE).presses)) return;
    throw new ApiError(403);
  };
  /** The person signed in, as a press is judged. */
  const pressingNow = () => {
    const user = signedInUser(device.authId()!);
    // the owner is judged for the report of a delivery alone, every list letting them
    const person = staff.at(user.person as string)?.record;
    return {
      root: user.root,
      permissions: user.permissions,
      employeeId: user.person,
      department: person?.department?.id,
    };
  };
  /** The step's list asked once the call says which step, as the BFF asks it: a 403 for who it does not let.
   * With the order as it stands (`at`), the steps the press takes it past are asked as well. */
  const mustPress = (press: Press, at?: Order, note?: DeliveryRequest) => {
    // the owner is let by every list; the report of a delivery with none is nobody's, the owner's neither
    if (isRoot() && press.press !== 'delivered') return;
    const held = pressesOf(DEMO_CODE).presses;
    if (!mayPress(held, flowOf(DEMO_CODE), pressingNow(), press, at, note)) {
      throw new ApiError(403);
    }
  };
  /** The same asked again of an order's press that may pass a step, on the version it was made on: on any
   * other the press's own answer stands. */
  const mustPass = (press: Press, id: string, version: string) => {
    mustPress(press);
    const { v, record } = orderAt(dayOfOrder(id), id);
    if (v === version) mustPress(press, record);
  };
  /** The signed-in driver: a staff member whom their layers allow to deliver, never the root (it
   * holds no employee, and no request names it). */
  const mayDeliver = () => {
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
        ? staff.at(OWNER_ID)?.record
        : undefined
      : staff.at(device.authId()!.slice(STAFF_HANDLE.length))?.record;
  /** Who a change of the figures is filed under: the person signed in, or the root. */
  const stockBy = (): StockMove['by'] => {
    const by = actor();
    return by
      ? { id: by.id, code: by.code, name: by.name }
      : { id: null, code: null, name: ROOT.name };
  };
  /** The minute of the demo's day a change of the figures is filed at: one a change that lands, in order. */
  const stockMinute = () => Date.parse(`${DEMO_TODAY}T09:00:00Z`) + stockMoves.length * 60_000;
  /** The people the office may name as a driver, as the BFF finds them. */
  const driversNow = (): Driver[] => driversOf(servedSetup(), staff.records().map(asOwner));
  /** A request its reader may see: the office (who may see delivery requests), or the request's own driver. */
  const readable = (id: string) => {
    const office = isRoot() || can(signedInUser(device.authId()!), 'deliveries.canView');
    // Anyone but the office must be allowed to deliver before the request is looked for.
    const driver = office ? null : mayDeliver();
    const found = requestAt(id).record;
    if (driver && found.driver.id !== driver.id) throw new ApiError(403);
    return found;
  };
  /** The day an order's id says it is filed under; an id that says none names no order. */
  const dayOfOrder = (id: string) => {
    const day = madeOn(id);
    if (day === null) throw notFound();
    return day;
  };
  const orderAt = (day: string, id: string) => {
    const found = ordersAt(day).at(id);
    if (!found) throw notFound();
    return found;
  };
  /** A request found by its id alone, in the list of the day its id says it was made. */
  const requestAt = (id: string) => {
    const found = dayAt(madeOn(id) ?? '').at(id);
    if (!found) throw notFound();
    return found;
  };
  /** One record written into its list: as the list now holds it, with how the list moved. */
  const putIn = <Held extends { id: string }>(list: WholeList<Held>, record: Held) => {
    const { docs, copy } = list.put([record]);
    return { ...docs[0], copy };
  };
  /** One record as its list holds it, for an act that wrote nothing. */
  const standing = <Held extends { id: string }>(list: WholeList<Held>, id: string) => ({
    ...structuredClone(list.at(id)!),
    copy: list.unmoved(),
  });
  /** An order's delivery notes and the ids a closed day names among them, what the money is shared over. */
  const notesOf = (order: Pick<Order, 'delivered' | 'request'>) => {
    const notes = noteIdsOf(order).map((id) => dayAt(madeOn(id)!).at(id)!.record);
    const closed = new Set(
      notes
        .filter(({ id, day, driver }) =>
          closedFor(day, driver.id)?.requests.some((one) => one.id === id),
        )
        .map(({ id }) => id),
    );
    return { notes, closed };
  };
  /** An order saved after a payment or its cancel, with the delivery notes it changes, as the BFF writes them together. */
  const putShared = (list: WholeList<Order>, next: Order) => {
    const { notes, closed } = notesOf(next);
    for (const note of sharedOut(next, notes, closed)) putIn(dayAt(madeOn(note.id)!), note);
    return putIn(list, next);
  };
  /** A request as a cancel and as its driver's Delivered leave it. */
  const cancelled = (found: DeliveryRequest, reason?: string): DeliveryRequest => ({
    ...found,
    state: 'cancelled',
    ...(reason === undefined ? {} : { cancelReason: reason }),
  });
  const delivered = (found: DeliveryRequest): DeliveryRequest => ({
    ...found,
    state: 'delivered',
    deliveredAt: found.deliveredAt ?? stamp(),
  });
  /** The presses an act makes, run through the shared engine over the lists they touch, and every record
   * it gives written, each list in one put, as the BFF writes them in one call. Each record written is
   * answered as its list holds it, by its id; what the engine moved besides is entered with the act. */
  const flowing = (presses: FlowPress[], orderDays: string[], requestDays: string[]) => {
    const world = new Map<string, { kind: string; record: FlowRecord }>();
    for (const day of new Set(orderDays)) {
      for (const record of ordersAt(day).records()) {
        world.set(flowKey('order', record.id), { kind: 'order', record: record });
      }
    }
    for (const day of new Set(requestDays)) {
      for (const record of dayAt(day).records()) {
        world.set(flowKey('request', record.id), { kind: 'request', record: record });
      }
    }
    // the statuses' goods table rests while the company keeps no stock, as the server's `readFlow` gives it
    const stored = flowOf(DEMO_CODE);
    const out = run(FLOW_KINDS, stockOn(config) ? stored : withoutGoods(stored), world, presses);
    if ('refused' in out) throw new ApiError(409, true, null, `flow:${out.refused.reason}`);
    // what the goods did to the figures, in the same act: the server's own folding, filed under the person who pressed
    const folded = foldGoods(
      stock.records(),
      out.goods,
      out.writes,
      { by: stockBy(), at: stockMinute(), day: DEMO_TODAY },
      newId,
    );
    if (folded.stock.length > 0) stock.put(folded.stock);
    stockMoves.push(...folded.moves);
    const docs = new Map<string, { v: string; record: unknown; copy: CopyMoved }>();
    const lists = new Map<string, { put: (records: never[]) => unknown; records: FlowRecord[] }>();
    for (const { kind, record } of out.writes) {
      const day = madeOn(record.id)!;
      const key = `${kind}/${day}`;
      const list = lists.get(key) ?? {
        put: (kind === 'order' ? ordersAt(day) : dayAt(day)).put,
        records: [],
      };
      list.records.push(record);
      lists.set(key, list);
    }
    for (const list of lists.values()) {
      const { docs: made, copy } = list.put(list.records as never[]) as {
        docs: { v: string; record: { id: string } }[];
        copy: CopyMoved;
      };
      for (const doc of made) docs.set(doc.record.id, { ...doc, copy });
    }
    return { docs, moved: out.moved, passed: out.passed };
  };
  /** The entry's memo gains what the press moved besides its own record, and the rules it passed. */
  const flowed = ({ moved, passed }: { moved: FlowMoved[]; passed: string[] }) =>
    moved.length || passed.length ? { moved, passed } : {};
  /** A delivery's customer given their place by its photos, by the rule the BFF writes by (`photo-pin.ts`). */
  const pinFromPhoto = (note: DeliveryRequest, named: readonly string[]) => {
    const id = customerIdOf(note.customer);
    const found = id === null ? undefined : customers.at(id);
    if (!placesFromPhoto(config) || !found) return;
    const point = photoPoint(
      asked
        .get(note.id)!
        .filter((one) => named.includes(one.id))
        .map(({ source, at, fix }) => ({ source, takenAt: at, place: fix })),
      config.shopPlace!,
    );
    const extra = point && pinnedByPhoto(found.record.extra, note.customer.extra, point);
    if (!extra) return;
    const next = { ...found.record, extra };
    customers.put([next]);
    enter('customer.place', next.id, found.record, next, { deliveryId: note.id });
  };
  /** A waiting request marked delivered by a driver the page is not, with the photo held for it, if any. */
  const deliverRequest = (found: DeliveryRequest, photo: string | null = null) => {
    if (photo !== null) proofs.set(found.id, [{ picture: photo }]);
    flowing(
      [{ kind: 'request', id: found.id, button: 'deliver', next: delivered(found) }],
      [found.order.day],
      [madeOn(found.id)!],
    );
  };
  // The walk's request delivered with no picture sent, as the stack's walk has its driver do.
  if (photoLost) {
    const lost = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0006',
    )!;
    deliverRequest(lost);
  }
  /** A product's `price` where it holds one: none is none, never a key with nothing in it. */
  const priceOf = (price: number | undefined) => (price === undefined ? {} : { price });
  const withoutPrice = <T extends { price?: number | undefined }>(record: T): Omit<T, 'price'> => {
    const { price: _price, ...rest } = record;
    return rest;
  };
  /** A record without its total: a save puts the total its lines come to, or none. */
  const withoutTotal = <T extends { total?: number | undefined }>(record: T): Omit<T, 'total'> => {
    const { total: _total, ...rest } = record;
    return rest;
  };
  /** A products' row schema that also asks the company's rule: a price, while the company requires one. */
  const priceHeld = <Row extends { price?: number | undefined }>(schema: {
    safeParse: (row: unknown) => { success: true; data: Row } | { success: false };
  }) => ({
    safeParse: (row: unknown) => {
      const read = schema.safeParse(row);
      return read.success && pricesOn(config) && read.data.price === undefined
        ? ({ success: false } as const)
        : read;
    },
  });
  /** A save's customer and lines as the BFF prices them: a customer or a product the lists lack
   * is a 400. */
  const priced = (request: SaveOrderRequest, held: readonly OrderLine[] = []) => {
    const customer = request.walkIn
      ? walkInCopyOf(request.walkIn)
      : // Every caller's body names a customer or a walk-in buyer, one of the two, as the schema holds it.
        customers.at(request.customerId as string)?.record;
    const lines = priceLines(
      request.lines,
      products.records(),
      pricesOn(config),
      listFields.products,
      held,
    );
    if (!customer) throw new ApiError(400, false, null, GONE_CUSTOMER);
    if (lines.kind === 'unknown')
      throw new ApiError(
        400,
        false,
        null,
        goneProduct(lines.productId, held.find((line) => line.productId === lines.productId)?.code),
      );
    if (lines.kind === 'unpriced') {
      throw new ApiError(
        400,
        false,
        null,
        unpricedProduct(
          lines.productId,
          held.find((line) => line.productId === lines.productId)?.code,
        ),
      );
    }
    if (lines.kind === 'picks') throw new ApiError(400, false, null, PICKS_REFUSED);
    if (lines.kind !== 'priced') throw new ApiError(400);
    // The total is none, never a 0, where a line holds no price.
    const total = lines.total === undefined ? {} : { total: lines.total };
    if (isWalkIn(customer)) return { customer, lines: lines.lines, ...total };
    // The customer's other addresses stay in their book, the usual one's id with them, and so do the points delivery
    // photos gave, the other addresses' among them: none of these travels in an order or a delivery.
    const {
      addresses: _book,
      usualPlace: _usual,
      photoPins: _pins,
      ...extra
    } = structuredClone(customer.extra);
    return {
      customer: { ...structuredClone(customer), extra },
      lines: lines.lines,
      ...total,
    };
  };
  /** A walk-in buyer with no name, as the BFF holds it: a 400 while the company has not turned that on, but for a
   * draft that is so already. */
  const mustTakeUnnamed = (request: Pick<SaveOrderRequest, 'walkIn'>, held?: Order) => {
    if (!request.walkIn?.unnamed || (held && isUnnamed(held.customer))) return;
    if (!walksInUnnamed(config)) throw new ApiError(400, false, null, UNNAMED_REFUSED);
  };
  /** A save that asks for an order with no products, or sends the customer's message, as the BFF holds it: a 400 while
   * the company has not turned that on, but what the order `held` already holds is saved again. */
  const mustTakeMessage = (
    request: Pick<SaveOrderRequest, 'noLines' | 'message'>,
    held?: Order,
  ) => {
    if (asksByMessage(request, held) && !ordersByMessage(config)) {
      throw new ApiError(400, false, null, NO_LINES_REFUSED);
    }
  };
  /** The office's cancel of an order over the version read: its request is cancelled first, then the
   * order, as the BFF writes them. One cancelled already as this act leaves it writes nothing. */
  const withdraw = (day: string, id: string, version: string, reason?: string): OrderResult => {
    const list = ordersAt(day);
    const found = orderAt(day, id);
    const { record } = found;
    const { request } = record;
    const resting = (record.delivered?.length ?? 0) > 0;
    const next: Order = resting
      ? withoutRest(record, reason)
      : {
          ...record,
          state: 'cancelled',
          request: null,
          ...(reason === undefined ? {} : { cancelReason: reason }),
        };
    // Over a version that moved, only an order that stands as this cancel would leave it is done.
    if (found.v !== version) {
      return sameWhateverTheKeyOrder(next, record)
        ? { kind: 'done', doc: { ...standing(list, id), request: null } }
        : metIn(list, id);
    }
    const live = request && requestAt(request.id).record;
    // an order with a part delivered keeps it: its rest is what is cancelled (`mayCancelRest`)
    if (live?.state === 'delivered' || !(mayCancel(record) || mayCancelRest(record)))
      return metIn(list, id);
    const { docs, moved, passed } = flowing(
      [
        {
          kind: 'order',
          id,
          button: resting ? 'fulfil' : 'cancel',
          next,
        },
      ],
      [day],
      request ? [madeOn(request.id)!] : [],
    );
    enter(
      'order.cancel',
      id,
      null,
      {
        number: record.number,
        day,
        state: next.state,
        ...(reason === undefined ? {} : { cancelReason: reason }),
      },
      flowed({ moved, passed }),
    );
    return {
      kind: 'done',
      doc: { ...docs.get(id)!, request: (request && docs.get(request.id)) ?? null } as never,
    };
  };
  /** A draft's customer and each product of its lines are still in the lists, else a 400, as the BFF holds it. */
  const mustStillHold = (order: Order) => {
    const customerId = customerIdOf(order.customer);
    if (customerId !== null && !customers.at(customerId))
      throw new ApiError(400, false, null, GONE_CUSTOMER);
    const gone = order.lines.find((line) => !products.at(line.productId));
    if (gone) throw new ApiError(400, false, null, goneProduct(gone.productId, gone.code));
  };
  /** A draft confirmed with no driver and day: it stands confirmed with no request, its goods as the company's
   * table says, and the day it was confirmed on. */
  const confirmAlone = (day: string, id: string, version: string): OrderResult => {
    const { v, record: found } = orderAt(day, id);
    // pressed again after its answer was lost: the order stands so already
    if (v !== version && confirmedAlone(found)) {
      return { kind: 'done', doc: { ...standing(ordersAt(day), id), request: null } };
    }
    if (v !== version || found.state !== 'draft') return metIn(ordersAt(day), id);
    mustStillHold(found);
    if (unarrived(id, found.message?.photos)) {
      throw new ApiError(400, false, null, PHOTOS_UNSENT);
    }
    const { docs, moved, passed } = flowing(
      [
        {
          kind: 'order',
          id,
          button: 'confirm',
          next: { ...found, state: 'confirmed', request: null, confirmedOn: DEMO_TODAY },
        },
      ],
      [day],
      [],
    );
    enter('order.confirm', id, null, { number: found.number, day }, flowed({ moved, passed }));
    return { kind: 'done', doc: { ...docs.get(id)!, request: null } as never };
  };
  /** A send makes a request. An order that moved and is already sent to that driver for that day is
   * answered as it stands, nothing written. */
  const issue = (day: string, id: string, request: SendOrderRequest): OrderResult => {
    const { v, record: found } = orderAt(day, id);
    const { request: live } = found;
    if (
      v !== request.version &&
      live?.id === request.id &&
      live.driver.id === request.driverId &&
      live.day === request.day
    ) {
      const doc = standing(ordersAt(day), id);
      return { kind: 'done', doc: { ...doc, request: standing(dayAt(madeOn(live.id)!), live.id) } };
    }
    // The fake's own date is the data set's today, as the page's is; judged after the search above.
    if (isWrongDate(request.id, DEMO_TODAY)) throw new ApiError(400, true, null, WRONG_DATE);
    const allowed = mayGive(found) && givesNow(flowOf(DEMO_CODE), found);
    if (v !== request.version || !allowed) return metIn(ordersAt(day), id);
    const driver = driversNow().find((one) => one.id === request.driverId);
    if (!driver || !sendableOn(orderDayOf(found), madeOn(request.id)!, request.day))
      throw new ApiError(400);
    // A driver whose day is closed is sent nothing more for it.
    if (closedFor(request.day, driver.id)) throw new ApiError(400, true, null, DAY_CLOSED);
    // The part this delivery carries: the whole rest, or the lines asked, each within its line's rest.
    const given = giveOf(flowOf(DEMO_CODE), found, request.lines);
    if (!given || (found.delivered?.length ?? 0) >= PARTS_MAX) throw new ApiError(400);
    // An id this list holds for another request is a conflict, as the BFF has it.
    const taken = dayAt(madeOn(request.id)!).at(request.id);
    if (taken) throw new ApiError(409, true);
    const madeDay = madeOn(request.id)!;
    // what was taken by hand and no earlier part holds lowers what this one has to collect
    const { notes, closed } = notesOf(found);
    const free = byHandOf(found) > 0 ? freeOf(found, notes, closed) : 0;
    const whole: DeliveryRequest = {
      id: request.id,
      number: dayCode(
        documentSetups.deliveries.setup.numbering,
        madeDay,
        drawn(dayAt(madeDay), 'deliveries', madeDay),
      ),
      day: request.day,
      state: 'waiting',
      driver,
      order: requestOrderOf(found, noteFieldsOf(found.extra, listFields.orders)),
      customer: structuredClone(withPlace(found.customer, request.place)),
      lines: structuredClone(given),
      // An order holds a total only where every line is priced, and so does each part of it.
      ...(found.total === undefined ? {} : { total: totalOf(given)! }),
      madeAt: stamp(),
      ...(found.note === undefined ? {} : { note: found.note }),
      // only a note with no lines carries the customer's words
      ...(given.length > 0 || !found.message ? {} : { message: found.message }),
      ...(request.driverNote === undefined ? {} : { driverNote: request.driverNote }),
      extra: structuredClone(request.extra ?? {}),
    };
    const made = withToCollect(whole, (whole.total ?? 0) - free);
    // the status the order stands at as it is given, which a part delivered brings it back to
    const from = statusOf(FLOW_KINDS, flowOf(DEMO_CODE), 'order', found);
    const givenStatus = givenAt(flowOf(DEMO_CODE));
    const after = flowOf(DEMO_CODE).kinds['order']?.rest;
    const link = {
      id: made.id,
      number: made.number,
      day: made.day,
      driver,
      ...(from === 'confirmed' ? {} : { from }),
      ...(after === undefined ? {} : { after }),
      ...partOfLink(found, given),
      ...(givenStatus === undefined ? {} : { landed: true as const }),
    };
    // a give keeps goods that were asked back as they stand: they count again only once the warehouse receives them
    const withoutDropped = ({ dropped: _dropped, ...rest }: Order): Order => rest;
    const { docs, moved, passed } = flowing(
      [
        {
          kind: 'order',
          id: found.id,
          button: 'send',
          next: {
            ...withoutDropped(found),
            state: 'confirmed',
            request: link,
          },
          made: [{ kind: 'request', record: made }],
          ...(givenStatus === undefined ? {} : { status: givenStatus }),
        },
      ],
      [day],
      [madeOn(made.id)!],
    );
    enter(
      'order.send',
      found.id,
      null,
      { number: found.number, day: found.day, request: { id: made.id, driver } },
      flowed({ moved, passed }),
    );
    return {
      kind: 'done',
      doc: { ...docs.get(found.id)!, request: docs.get(made.id)! } as never,
    };
  };
  /** A waiting request taken to what `next` makes of it over the version read, as the BFF takes it: one
   * that no longer waits, or that moved, is a conflict, unless it already stands as this act leaves it.
   * The press runs through the engine, which writes its order. */
  const settle = (
    action: ActionId,
    id: string,
    version: string,
    next: (found: DeliveryRequest) => DeliveryRequest,
    button: 'deliver' | 'cancel',
  ): DeliveryResult => {
    const list = dayAt(madeOn(id)!);
    const found = requestAt(id);
    const { record } = found;
    if (found.v !== version) {
      if (!sameWhateverTheKeyOrder(next(record), record)) return metIn(list, id);
      return { kind: 'done', doc: { ...standing(list, id), order: null } };
    }
    if (record.state !== 'waiting') return metIn(list, id);
    const { docs, moved, passed } = flowing(
      [{ kind: 'request', id, button, next: next(record) }],
      [record.order.day],
      [madeOn(id)!],
    );
    const why = next(record).cancelReason;
    enter(
      action,
      id,
      null,
      {
        number: record.number,
        day: record.day,
        driver: record.driver,
        ...(why === undefined ? {} : { cancelReason: why }),
      },
      flowed({ moved, passed }),
    );
    return {
      kind: 'done',
      // the engine wrote the order too: a waiting request's order names it
      doc: { ...docs.get(id)!, order: docs.get(record.order.id) } as never,
    };
  };
  /** An order or a delivery moved to another of the company's statuses inside its stage over the version
   * read, as the BFF moves it: the engine says whether the map allows it; one that stands there already
   * is answered as it stands. */
  const moveStatus = (
    kind: 'order' | 'request',
    id: string,
    { version, status }: MoveStatusRequest,
  ):
    | 'standing'
    | 'moved'
    | { docs: Map<string, { v: string; record: unknown; copy: CopyMoved }> } => {
    const config = flowOf(DEMO_CODE);
    const found = kind === 'order' ? orderAt(dayOfOrder(id), id) : requestAt(id);
    const { record } = found;
    if (found.v !== version) {
      return statusOf(FLOW_KINDS, config, kind, record) === status ? 'standing' : 'moved';
    }
    const linked = 'request' in record ? record.request : null;
    const presses: FlowPress[] = [{ kind, id, move: status }];
    if (kind === 'order') {
      if (countReplaces(config, record as Order, status)) {
        throw new ApiError(409, true, null, 'flow:count-first');
      }
      // back at the counting step by hand, the goods are counted anew
      const { count, ...uncounted } = record as Order;
      if (count && status === config.kinds['order']?.count?.at) {
        presses.unshift({ kind, id, touch: uncounted });
      }
    }
    const { docs, moved, passed } = flowing(
      presses,
      [kind === 'order' ? record.day : (record as DeliveryRequest).order.day],
      kind === 'order' ? (linked ? [madeOn((linked as { id: string }).id)!] : []) : [madeOn(id)!],
    );
    const after = docs.get(id)!.record as Order | DeliveryRequest;
    enter(
      kind === 'order' ? 'order.status' : 'delivery.status',
      id,
      null,
      {
        number: record.number,
        day: record.day,
        state: after.state,
        ...(after.status ? { status: after.status } : {}),
        // as the BFF's memo of a delivery holds its driver
        ...(kind === 'request' ? { driver: (after as DeliveryRequest).driver } : {}),
      },
      flowed({ moved, passed }),
    );
    return { docs };
  };
  /** A count or an answer written on its order, its step moved with it, and entered, as the BFF writes them. */
  const countWritten = (
    action: 'order.count' | 'order.short',
    next: Order,
    to: string,
  ): OrderResult => {
    const { docs, moved, passed } = flowing(
      [{ kind: 'order', id: next.id, touch: next, to: { status: to } }],
      [next.day],
      [],
    );
    const after = docs.get(next.id)!.record as Order;
    enter(action, next.id, null, after, flowed({ moved, passed }));
    return { kind: 'done', doc: { ...docs.get(next.id)!, request: null } as never };
  };
  /** The requests for a delivery day, from every list they may have been made in (`madeDaysFor`). */
  const dueOn = (day: string) =>
    madeDaysFor(day, addDays(DEMO_TODAY, 1)).flatMap((made) =>
      dayAt(made)
        .records()
        .filter((one) => one.day === day),
    );
  /** One driver's stored order of a day written, as the BFF writes it: refused to who may not sort, for a day before
   * yesterday and with no shop's place. */
  const writeRound = (
    day: string,
    driver: string,
    of: (mine: DeliveryRequest[], shop: Point, held: RoundDay | undefined) => RoundWrite,
  ): RoundResult => {
    const who = signedInUser(device.authId()!);
    if (!mayArrange(who)) throw new ApiError(403);
    const from = addDays(DEMO_TODAY, -1);
    const shop = config.shopPlace;
    if (day < from || !shop) throw new ApiError(400);
    const person = actor();
    const by = person ? { id: person.id, name: person.name } : { id: null, name: ROOT.name };
    const at = Date.parse(`${DEMO_TODAY}T09:00:00Z`) + logged.length * 60_000;
    const days = rounds.at(driver)?.record.days ?? [];
    const wrote = of(
      dueOn(day).filter((note) => note.driver.id === driver),
      shop,
      days.find((held) => held.day === day),
    );
    if (wrote === 'moved') return { kind: 'conflict' };
    if (wrote) {
      const put: Round[] = [
        { id: driver, days: withRoundDay(days, { day, ...wrote, by, at }, from) },
      ];
      rounds.put(put);
      enter('delivery.order', day, null, { day, rounds: put });
    }
    return { kind: 'done' };
  };

  /** The cash of the delivered notes recorded as payments on their orders, each note once, as the BFF's close records it; entered beside the close's own. */
  const recordCash = (notes: DeliveryRequest[], day: string, closer: Payment['by'], at: number) => {
    for (const orderDay of new Set(notes.map(({ order }) => order.day))) {
      const list = ordersAt(orderDay);
      for (const order of list.records()) {
        const mine = notes.filter((note) => note.order.id === order.id);
        const after = withClosePayments(order, mine, day, closer, at, newId);
        if (after === order) continue;
        putIn(list, after);
        enter('order.payment', order.id, order, after, { byClose: true });
      }
    }
  };
  /** A driver's day closed as the BFF closes it: the cash is whole đồng, the request has to name
   * the day as it is, and one write cancels those still waiting and adds the closed day. A day closed
   * already over the same requests and cash is answered as it stands. */
  const closeDay = (day: string, driverId: string, request: CloseDayRequest): CloseDayResult => {
    if (!reconcileOn(config)) throw new ApiError(400, true, null, RECONCILE_OFF);
    const lists = madeDaysFor(day, addDays(DEMO_TODAY, 1)).map(dayAt);
    const asked = dueOn(day);
    const driver = asked.find((one) => one.driver.id === driverId)?.driver;
    if (!driver) throw notFound();
    if (request.handedIn !== undefined && !handedInSchema.safeParse(request.handedIn).success)
      throw new ApiError(400);
    const already = closedFor(day, driverId);
    if (
      already !== undefined &&
      already.handedIn === request.handedIn &&
      sameIds(
        request.delivered,
        already.requests.map((one) => one.id),
      )
    ) {
      // pressed again: the cash of the notes it covers that no payment holds yet is recorded now, from the
      // closed day's own figures
      recordCash(
        asked
          .filter(({ id }) => already.requests.some((one) => one.id === id))
          .map((note) => {
            const { total, collect } = already.requests.find((one) => one.id === note.id)!;
            return { ...note, total, collect };
          }),
        day,
        already.closedBy,
        already.closedAt,
      );
      return { kind: 'closed', reconciliation: structuredClone(already) };
    }
    const seen = driverDay(asked, driverId);
    if (
      already ||
      !sameIds(
        request.delivered,
        seen.delivered.map((one) => one.id),
      ) ||
      seen.waiting.some((one) => !request.waiting.includes(one.id)) ||
      // the sum the page drew is not the day's: a payment landed since
      (request.shown !== undefined && request.shown !== seen.toCollect)
    ) {
      return { kind: 'moved' };
    }
    // The cash is asked of a day with money to collect and refused for one with none.
    if ((request.handedIn === undefined) === seen.collects) throw new ApiError(400);
    if (seen.tooLarge) throw new ApiError(400);
    // Three steps, as the BFF takes them: cancel the waiting, count from a read made after, close.
    const mine = lists.flatMap((list) =>
      list.records().filter((one) => seen.waiting.some(({ id }) => id === one.id)),
    );
    const { moved, passed } = flowing(
      mine.map((one) => ({
        kind: 'request',
        id: one.id,
        button: 'cancel',
        next: cancelled(one),
      })),
      mine.map(({ order }) => order.day),
      mine.map(({ id }) => madeOn(id)!),
    );
    const now = driverDay(dueOn(day), driverId);
    const by = actor() ?? null;
    const made: Reconciliation = {
      id: driverId,
      day,
      driver,
      requests: now.delivered.map(({ id, number, total, collect }) => ({
        id,
        number,
        total,
        collect,
      })),
      cancelled: mine.map(({ id }) => id),
      ...(request.handedIn === undefined
        ? {}
        : {
            toCollect: now.toCollect,
            handedIn: request.handedIn,
            difference: gapOf(now.toCollect, request.handedIn),
          }),
      closedBy: by
        ? { id: by.id, code: by.code, name: by.name }
        : { id: null, code: null, name: ROOT.name },
      closedAt: stamp(),
    };
    recordCash(now.delivered, day, made.closedBy, made.closedAt);
    closedAt(day).put([made]);
    enter(
      'reconciliation.close',
      made.driver.id,
      null,
      { day: made.day, driver: made.driver },
      flowed({ moved, passed }),
    );
    // Beside it, the cancel of each request, as a cancel by hand is entered, marked as the close's, with the
    // order it freed by a rule and none other: the order's history finds it where it looks.
    for (const one of mine) {
      const freed = moved.filter(({ kind, id }) => kind === 'order' && id === one.order.id);
      enter('delivery.cancel', one.id, structuredClone(one), cancelled(one), {
        byClose: true,
        ...flowed({ moved: freed, passed: [] }),
      });
    }
    return { kind: 'closed', reconciliation: structuredClone(made) };
  };
  /** Rows read into a list as the BFF reads them, against the list in hand: a row the add would refuse
   * is `invalid`, a code the list holds (or an earlier row gave) `taken`, else the record is added. A
   * row without a code (an add by hand) gets the next one under `numbering`, which a deleted record's is
   * not given again. The rows that hold are one write. */
  const importInto = <
    Request extends { code?: string | undefined },
    Held extends { id: string; code: string },
  >(
    list: WholeList<Held>,
    rows: readonly unknown[],
    schema: { safeParse: (row: unknown) => { success: true; data: Request } | { success: false } },
    make: (request: Request, code: string) => Held,
    { prefix, digits }: Numbering,
  ) => {
    const codes = new Set(list.records().map((one) => one.code));
    const added: Held[] = [];
    const results = rows.map((row) => {
      const parsed = schema.safeParse(row);
      if (!parsed.success) return { kind: 'refused' as const, reason: 'invalid' as const };
      let code = parsed.data.code && normaliseEmployeeCode(parsed.data.code);
      if (code === undefined) {
        const given = list.numbering[prefix] ?? 0;
        code = nextCode({ prefix, digits }, [...codes, `${prefix}${given}`]);
        list.numbering[prefix] = numberIn(code, prefix);
      }
      if (codes.has(code)) return { kind: 'refused' as const, reason: 'taken' as const };
      codes.add(code);
      const record = make(parsed.data, code);
      added.push(record);
      return { kind: 'added' as const, record: structuredClone(record) };
    });
    return { results, written: added.length > 0 ? list.put(added) : null };
  };

  /** One add to a list, by the import's own row rule: a code taken is a result, and a body it would
   * refuse as `invalid` a 400, as the BFF answers it. A row that sends an id the list holds is an add
   * pressed again: it writes and enters nothing, and is answered as the record where it holds what the
   * row sent, else as `already` with the record. */
  const addInto = <
    Request extends { id?: string | undefined; code?: string | undefined },
    Held extends { id: string; code: string },
  >(
    action: ActionId,
    list: WholeList<Held>,
    request: unknown,
    schema: { safeParse: (row: unknown) => { success: true; data: Request } | { success: false } },
    make: (request: Request, code: string) => Held,
    numbering: Numbering,
    addedAs: (request: Request, held: Held) => boolean,
  ) => {
    const row = schema.safeParse(request);
    const held = row.success && row.data.id !== undefined ? list.at(row.data.id) : undefined;
    if (row.success && held) {
      return addedAs(row.data, held.record)
        ? { kind: 'added' as const, doc: structuredClone(held), copy: list.unmoved() }
        : { kind: 'already' as const, current: structuredClone(held) };
    }
    const { results, written } = importInto(list, [request], schema, make, numbering);
    if (written) {
      const { docs, copy } = written;
      enter(action, docs[0].record.id, null, { code: docs[0].record.code });
      return { kind: 'added' as const, doc: docs[0], copy };
    }
    if ((results[0] as { reason: string }).reason === 'taken') return { kind: 'taken' as const };
    throw new ApiError(400);
  };

  /** A record of a list at the version a save or a delete was sent over, or the newer one in its way. */
  const heldAt = <Held extends { id: string; code: string }>(
    list: WholeList<Held>,
    id: string,
    version: string,
  ) => {
    const found = list.at(id);
    if (!found) throw notFound();
    return found.v === version ? { found } : { theirs: metIn(list, id) };
  };
  /** What a write answers that met a newer record: the record as it is now. */
  const metIn = <Held extends { id: string }>(list: WholeList<Held>, id: string) => ({
    kind: 'conflict' as const,
    current: structuredClone(list.at(id)!),
  });

  /** One save over the version read, as the BFF takes it: `next` gives the record from the one held. A
   * newer record that already stands as this save would leave it is answered as saved, nothing written. */
  const saveIn = <Held extends { id: string; code: string }>(
    action: ActionId,
    list: WholeList<Held>,
    id: string,
    version: string,
    next: (found: Held) => Held,
    { prefix }: Numbering,
  ) => {
    const { found, theirs } = heldAt(list, id, version);
    if (!found) {
      const { current } = theirs;
      return sameWhateverTheKeyOrder(next(current.record), current.record)
        ? { kind: 'saved' as const, doc: current, copy: list.unmoved() }
        : theirs;
    }
    const now = next(found.record);
    if (now.code !== found.record.code) {
      // Judged once the version has held, as the BFF does: a code another record holds carries no record.
      if (list.records().some((other) => other.id !== id && other.code === now.code)) {
        throw new ApiError(409, false, null, CODE_TAKEN);
      }
      // The number it frees is counted as given.
      list.numbering[prefix] = Math.max(
        list.numbering[prefix] ?? 0,
        numberIn(found.record.code, prefix),
      );
    }
    const { docs, copy } = list.put([now]);
    enter(action, id, null, { code: found.record.code });
    return { kind: 'saved' as const, doc: docs[0], copy };
  };

  /** One delete over the version read; a record already gone is the same end, as the api reads the
   * server's 404. */
  const deleteFrom = <Held extends { id: string; code: string }>(
    action: ActionId,
    list: WholeList<Held>,
    id: string,
    version: string,
    { prefix }: Numbering,
  ) => {
    if (!list.at(id)) return { kind: 'deleted' as const, copy: null };
    const { found, theirs } = heldAt(list, id, version);
    if (!found) return theirs;
    list.numbering[prefix] = Math.max(
      list.numbering[prefix] ?? 0,
      numberIn(found.record.code, prefix),
    );
    const copy = list.remove(id);
    enter(action, id, { code: found.record.code }, null);
    return { kind: 'deleted' as const, copy };
  };

  const person = (id: string) => {
    const found = staff.at(id)?.record;
    // A deleted person is gone to every caller, though the fake keeps them for their code and history.
    if (!found || isDeleted(found)) throw notFound();
    return found;
  };
  /** Whether the signed-in person may change personal information: the root, or a holder of the right. */
  const sees = personalNow;
  /** A person as an answer says them: the owner's says so, and no other's does. */
  const asOwner = (found: Employee): Employee =>
    ownerOn && found.id === OWNER_ID ? { ...found, owner: true } : found;
  /** A person as an answer holds them before what the one asking may not see is taken off (`call`). */
  const docOf = (found: Employee): EmployeeDoc => ({
    employee: structuredClone(asOwner(found)),
    version: staff.at(found.id)!.v,
    signIn: { name: found.code, ready: ready.has(found.id) },
  });
  /** The staff copy as it is now, its version as the BFF makes it: the list's first, then what stands for
   * the rest it is made from (the setup and who can sign in). */
  const staffNow = async () => {
    const people = staff.records().filter((one) => !isDeleted(one));
    const data = { setup: servedSetup(), people: people.map(docOf) };
    const rest = await sha256Hex(JSON.stringify([data.setup, [...ready].sort()]));
    return { version: `${staff.version()}.....${rest}`, data };
  };
  /** What a change to a person answers that met a newer one: them as they are now. */
  const metPerson = (id: string) => ({
    kind: 'conflict' as const,
    current: docOf(person(id)),
  });
  /** One change to a person over the version read, as the BFF takes it: `next` gives them from the one
   * held. One saved since who already stands as this change would leave them is answered as they are,
   * nothing written. */
  const changePerson = <Kind extends string>(
    kind: Kind,
    action: ActionId,
    id: string,
    version: string,
    next: (found: Employee) => Employee,
  ) => {
    const was = person(id);
    const now = withCodeName(was, next(was));
    if (staff.at(id)!.v !== version) {
      return sameWhateverTheKeyOrder(now, was)
        ? { kind, doc: { ...docOf(was), copy: staff.unmoved() } }
        : metPerson(id);
    }
    if (now.code !== was.code) {
      // Judged once the version has held, as the BFF does: a code another person who is not deleted
      // holds, or `ROOT`, carries no person; a deleted person's may be given to somebody else.
      if (
        now.code === normaliseEmployeeCode(ROOT_NAME) ||
        staff
          .records()
          .some((other) => other.id !== id && !isDeleted(other) && other.code === now.code)
      ) {
        throw new ApiError(409, false, null, CODE_TAKEN);
      }
      // The number it frees is counted as given.
      const { prefix } = staffConfig(setup).numbering;
      staff.numbering[prefix] = Math.max(staff.numbering[prefix] ?? 0, numberIn(was.code, prefix));
    }
    const { copy } = staff.put([now]);
    enter(action, id, was, now);
    return { kind, doc: { ...docOf(now), copy } };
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
    flows: object = {},
  ) => {
    const by = actor();
    logged.push({
      id: `fake-entry-${logged.length + 1}`,
      clientId: DEMO_CODE,
      actorId: by ? personActorId(by.id) : 'root',
      action,
      targetId,
      memo: {
        by: by?.name ?? ROOT.name,
        before: withoutDriverNote(before),
        after: withoutDriverNote(after),
        outcome: 'saved',
        ...flows,
      },
      // Counted minutes on the data set's day, so a scene reads the same each time it is drawn.
      createdAt: new Date(
        Date.parse(`${DEMO_TODAY}T09:00:00Z`) + logged.length * 60_000,
      ).toISOString(),
    });
  };
  /** A waiting note changed in place over the version read, as the BFF takes an act on its stop: one that no longer
   * waits is met as it is now, one that holds the value already is answered as it stands, whatever the version. */
  const stopSet = (
    action: 'delivery.point',
    id: string,
    version: string,
    next: (record: DeliveryRequest) => DeliveryRequest,
  ): DeliveryResult => {
    const list = dayAt(madeOn(id)!);
    const found = requestAt(id);
    const { record } = found;
    if (record.state !== 'waiting') return metIn(list, id);
    const after = next(record);
    if (after === record) return { kind: 'done', doc: { ...standing(list, id), order: null } };
    if (found.v !== version) return metIn(list, id);
    const saved = putIn(list, after);
    enter(action, id, record, after);
    return { kind: 'done', doc: { ...saved, order: null } };
  };
  /** A change of a note's driver: the company's setting, then whoever may give, as the BFF asks them. */
  const mustChangeDriver = () => {
    if (!changesDriver(config)) throw new ApiError(400, true, null, CHANGE_DRIVER_OFF);
    mustPress({ press: 'send' });
  };
  /** The driver a note of `day` is changed to: one who may be named, whose day is open. */
  const newDriver = (id: string, day: string) => {
    const driver = driversNow().find((one) => one.id === id);
    if (!driver) throw new ApiError(400);
    if (closedFor(day, id)) throw new ApiError(400, true, null, DAY_CLOSED);
    return driver;
  };
  /** The mark a correction leaves: the person signed in and the minute the act is entered at. */
  const correctedNow = () => ({
    at: Date.parse(`${DEMO_TODAY}T09:00:00Z`) + logged.length * 60_000,
    by: actor()?.name ?? ROOT.name,
  });
  /** One's own act, entered under one's own person. A root with no person has none, so the act is
   * left out unless `unlinked` says what it is entered on. */
  const ownAct = (action: ActionId, unlinked?: null) => {
    const by = actor();
    if (by) enter(action, by.id);
    else if (unlinked === null) enter(action, unlinked);
  };
  /** What a reply carries of the first setup: nothing for who is not told. */
  const told = (view: FirstSetupView | undefined) => (view ? { firstSetup: view } : {});
  /** The first setup as the BFF keeps it, one part: where it stands and what the owner put off. None for a company not made as a new one. */
  let first: FirstSetupPart | null = fresh
    ? { made: { state: 'open' }, quiet: firstSetupAsked === 'off' ? ['ask'] : [] }
    : null;
  /** Whether more living people besides her, the planned ones aside, stand in the list than when the setup began: somebody added by hand since a cut. */
  const addedSince = (begun: Extract<FirstSetupPart['made'], { state: 'begun' }>) => {
    const planned = new Set(begun.people.map(({ id }) => id));
    return (
      staff
        .records()
        .filter((one) => !isDeleted(one) && one.id !== OWNER_ID && !planned.has(one.id)).length >
      begun.others
    );
  };
  /** What the owner is told of it: asked while it is open and not put off, with no department and nobody besides her; a setup begun is asked until it is done, unless it was put off and people were added by hand since. */
  const firstSetupView = (root = isRoot()): FirstSetupView | undefined => {
    if (!first || !root) return undefined;
    const { made, quiet } = first;
    const view = (ask: boolean) => ({ state: made.state, ask, quiet });
    if (made.state === 'done') return view(false);
    if (made.state === 'begun') return view(!quiet.includes('ask') || !addedSince(made));
    return view(!quiet.includes('ask') && maySetUp(setup) && alone(staff.records()));
  };
  /** The first write: the departments, the format, and each planned person's id chosen. */
  const beginSetup = (plan: FirstSetupPlan) => {
    const owner = staff.at(OWNER_ID)!.record;
    const asked = plan.departments.reduce((sum, { people }) => sum + people, 0);
    const others = staff.records().filter((one) => one.id !== OWNER_ID && !isDeleted(one));
    const codes = codesFor(
      plan.numbering,
      staffConfig(setup).numbering,
      owner.code,
      asked,
      others.map((one) => one.code),
    );
    if (!codes.fits) throw new ApiError(400, true);
    const planned = plan.departments.map((department) => ({ ...department, id: newId() }));
    const departments = savedColourSlots(
      planned.map(({ id, name }) => ({ id, name, permissions: {}, extra: {} })),
      [],
    );
    const before = setup;
    setup = { ...setup, departments, numbering: plan.numbering };
    setupVersion += 1;
    enter('staff.setup', 'setup', before, setup);
    first = {
      ...first!,
      made: {
        state: 'begun',
        departments: departments.length,
        others: others.length,
        people: planned.flatMap(({ id: departmentId, people }) =>
          Array.from({ length: people }, () => ({ id: newId(), departmentId })),
        ),
        ...(codes.owner === owner.code ? {} : { ownerCode: { from: owner.code, to: codes.owner } }),
      },
    };
  };
  /** The second write: the owner's code where it follows the format, and every planned person not in the list yet. */
  const makeSetupPeople = () => {
    const { made } = first!;
    if (made.state !== 'begun') return;
    const { numbering } = staffConfig(setup);
    const { prefix } = numbering;
    const every = new Set(staff.records().map((one) => one.code));
    let top = staff.numbering[prefix] ?? 0;
    const owner = staff.at(OWNER_ID)!.record;
    const put: Employee[] = [];
    if (made.ownerCode && owner.code === made.ownerCode.from) {
      const after = { ...owner, code: made.ownerCode.to };
      put.push(after);
      every.add(after.code);
      top = Math.max(top, numberIn(after.code, prefix));
      enter('employee.code', owner.id, owner, after);
    }
    for (const planned of made.people) {
      const code = nextCode(numbering, [...every, `${prefix}${top}`]);
      every.add(code);
      top = Math.max(top, numberIn(code, prefix));
      const added: Employee = {
        id: planned.id,
        code,
        name: code,
        department: linkOf(setup.departments, planned.departmentId),
        position: null,
        permissions: {},
        archived: false,
        signedIn: false,
        extra: {},
      };
      put.push(added);
      enter('employee.create', added.id, null, added);
    }
    staff.numbering[prefix] = Math.max(staff.numbering[prefix] ?? 0, top);
    staff.put(put);
  };
  // A setup begun and not finished, to be seen as the app opens on it.
  if (firstSetupAsked === 'begun') {
    beginSetup({
      departments: BEGUN_PLAN.map((one) => ({ ...one })),
      numbering: DEFAULT_NUMBERING,
    });
  }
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
    // A deleted person's history is still read.
    if (!staff.at(id)) throw notFound();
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
  /** The owner's phone of each company made or approved with one, as digits, by its code: her
   * sign-in name. */
  const ownerPhones = new Map<string, string>();
  if (ownerOn) ownerPhones.set(DEMO_CODE, OWNER_PHONE);

  const fake: Api = {
    getConfig: () =>
      call('getConfig', () => {
        // An address a company asked for and waits on says so, as the BFF's 404 marks it.
        const code = device.clientCode?.();
        if (code && waitingSignUps.has(code)) {
          throw new ApiError(404, true, null, SIGN_UP_WAITING);
        }
        if (code && refusedCodes.has(code)) throw new ApiError(404, true);
        const doc = docNow();
        return device.authId() ? doc : { ...doc, config: withoutOffPhones(doc.config) };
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
          madeAt: stamp(),
          link: clientLinkPath(code),
        });
        keepMethods(code, STARTING_SIGN_IN_METHODS);
        keepShown(code);
        keepStarting(code, waiting.name);
        // The owner signs in by the phone she gave, as the back end keeps it; the fake serves one
        // company, so any made company's phone is the demo door's owner.
        const owner = phoneOfName(waiting.contactPhone);
        if (owner !== null) ownerPhones.set(code, owner);
        waitingSignUps.delete(code);
        return { kind: 'approved' as const, link: clientLinkPath(code), password: MADE_PASSWORD };
      }),

    refuseSignUp: (code) =>
      call('refuseSignUp', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!waitingSignUps.delete(code)) throw notFound();
        refusedCodes.add(code);
      }),

    signUp: (request) =>
      call(
        'signUp',
        () => {
          const taken = (code: string) =>
            KEPT_CODES.includes(code) || waitingSignUps.has(code) || clients.has(code);
          const phone = normalisePhone(request.contactPhone);
          // The same boxes pressed again are the request already sent, at the address it was given.
          const sentBefore = [...waitingSignUps.values()].find(
            (one) =>
              one.name === request.name &&
              one.contactName === request.contactName &&
              one.contactPhone === phone,
          );
          if (sentBefore) return { kind: 'sent' as const, code: sentBefore.code };
          const proposal = codeFromName(request.name);
          if (proposal === null) throw new ApiError(400, true);
          const code = codeCandidates(proposal).find((one) => !taken(one));
          if (code === undefined) return { kind: 'taken' as const };
          if (waitingSignUps.size >= SIGN_UPS_WAITING_MAX) throw new ApiError(503, true);
          waitingSignUps.set(code, {
            code,
            name: request.name,
            contactName: request.contactName,
            contactPhone: phone,
            sentAt: stamp(),
          });
          refusedCodes.delete(code);
          return { kind: 'sent' as const, code };
        },
        () => ({ kind: 'taken' as const }),
      ),

    signIn: (name) =>
      call('signIn', () => {
        const typed = normaliseSignInName(name);
        // Her phone number is the owner's name: it reads before any code and counts as "root".
        const phone = phoneOfName(typed);
        const entered =
          (phone !== null &&
            [...ownerPhones.values()].includes(phone) &&
            methodsOf(DEMO_CODE).methods.code) ||
          (ownerOn && typed === normaliseSignInName(ownerPerson().code))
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
          return {
            authId: 'fake.session',
            expiresAt: Date.now() + WEEK,
            user: rootView(),
            ...told(firstSetupView(true)),
          };
        }
        const entering = staff
          .records()
          .find(
            (candidate) =>
              ((codeOn && normaliseSignInName(candidate.code) === entered) ||
                (staffConfig(servedSetup()).fields.email && candidate.email === entered)) &&
              !candidate.archived &&
              ready.has(candidate.id),
          );
        if (!entering) {
          // Counted and waiting like any name, held or not, so a wait says nothing of who exists.
          const wrong = (waiting?.wrong ?? 0) + 1;
          const seconds = waitAfter(wrong);
          waits.set(entered, { wrong, until: Date.now() + seconds * 1000 });
          throw seconds > 0 ? new ApiError(429, true, seconds) : signedOut();
        }
        waits.delete(entered);
        inUse.delete(`${STAFF_HANDLE}${entering.id}`);
        firstSignIn(entering);
        return {
          authId: `${STAFF_HANDLE}${entering.id}`,
          expiresAt: Date.now() + WEEK,
          user: staffUser(entering),
        };
      }),

    signOut: () => call('signOut', () => undefined),

    me: () =>
      call('me', () => {
        const handle = device.authId();
        if (!handle) throw signedOut();
        return { user: signedInUser(handle), ...told(firstSetupView()) };
      }),

    saveConfig: (next, readAt) =>
      call(
        'saveConfig',
        () => {
          // (the config alone: the fake's own versions are no tags)
          if (!saveConfigRequestSchema.shape.config.safeParse(next).success) {
            throw new ApiError(400);
          }
          // A moved version is a conflict before anything else, as the back end answers it.
          if (readAt !== `v${version}`) return { kind: 'conflict' as const };
          const kept = withPhoneKept(structuredClone(next), config);
          // A group credo does not show the company is refused, as the back end refuses it.
          if (changesHiddenGroup(settingsShownOf(shownNow()), config, kept))
            throw new ApiError(403);
          // The back end trims the name and the description as the shared schema does.
          config = {
            ...kept,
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

    // As the server: who holds a password gives it, and one who holds none sends nothing (the fake keeps
    // no time of a sign-in, so the server's ten minutes are its cue). Any password typed is the right
    // one but to the cue, as at the password's change.
    ownPasskeyOptions: (current) =>
      call<OwnPasskeyOptionsResult>(
        'ownPasskeyOptions',
        () => {
          const handle = device.authId();
          if (!handle) throw signedOut();
          if (!staffConfig(servedSetup()).fields.passkey) throw notFound();
          if (current === '') throw new ApiError(400);
          if (passwordHeld(handle) && current === undefined) throw new ApiError(403);
          return { kind: 'options' as const, reply: OPTIONS };
        },
        undefined,
        // With nothing sent a 403 is a session too old, thrown as the app's own call throws it.
        current === undefined ? undefined : () => ({ kind: 'wrong' as const }),
      ),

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
            addedAt: stamp(),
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
        notTheOwner(id);
        if (!staffConfig(servedSetup()).fields.passkey) throw notFound();
        return ownList(`${STAFF_HANDLE}${person(id).id}`).length;
      }),

    removePersonPasskeys: (id) =>
      call('removePersonPasskeys', () => {
        if (!device.authId()) throw signedOut();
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
            addedAt: stamp(),
            lastUsedAt: null,
          },
        ];
        team = team.map((one) =>
          one.id === INVITED_OPERATOR.id
            ? { ...one, state: 'active', passkeys: 1, signedInAt: stamp() }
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

    operatorPasskeyConfirmOptions: (act, on) =>
      call('operatorPasskeyConfirmOptions', () => {
        if (!device.operatorAuthId()) throw signedOut();
        // As the server does: an act is on what it names, once, or on nothing.
        if (!confirmOptionsRequestSchema.safeParse({ act, on }).success) throw new ApiError(400);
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
            addedAt: stamp(),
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

    getCustomerSetup: () => call('getCustomerSetup', () => listSetupOf('customers', DEMO_CODE)),

    getProductSetup: () => call('getProductSetup', () => listSetupOf('products', DEMO_CODE)),
    getDocumentFields: (kind) => call('getDocumentFields', () => listSetupOf(kind, DEMO_CODE)),
    saveDocumentFields: (kind, next, readAt) =>
      call('saveDocumentFields', () => saveListSetup(kind, next, readAt), conflicted),
    getClientDocumentFields: (code, kind) =>
      call('getClientDocumentFields', () => clientListSetup(kind, code)),
    setClientDocumentFields: (code, kind, next, readAt) =>
      call(
        'setClientDocumentFields',
        () => setClientListSetup(kind, code, next, readAt),
        conflicted,
      ),
    getDocumentSetup: (kind) =>
      call('getDocumentSetup', () => structuredClone(documentSetups[kind])),
    getClientDocumentSetup: (code, kind) =>
      call('getClientDocumentSetup', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!clients.has(code)) throw notFound();
        return structuredClone(clientDocumentSetupOf(kind, code));
      }),
    setClientDocumentSetup: (code, kind, next, readAt) =>
      call(
        'setClientDocumentSetup',
        () => setClientDocumentSetup(code, kind, next, readAt),
        (): SaveDocumentSetupResult => ({ kind: 'conflict' }),
      ),
    getFlowSetup: () => call('getFlowSetup', () => structuredClone(heldLine(DEMO_CODE))),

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
          const doc = { switches: parsed.data.switches, version: newVersion() };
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
          return { kind: 'saved', doc: keepMethods(code, parsed.data.methods) };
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
          // The ticks it names over those held: a tick it leaves out keeps its value.
          const named = Object.fromEntries(
            Object.entries(parsed.data.shown).filter(([, on]) => on !== undefined),
          );
          const doc = { shown: { ...now.shown, ...named }, version: newVersion() };
          storage.setItem(`${SHOWN_KEY}.${code}`, JSON.stringify(doc));
          return { kind: 'saved', doc };
        },
        (): SaveSettingsShownResult => ({ kind: 'conflict', current: shownOf(code) }),
      ),

    getFlow: (code) =>
      call('getFlow', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!clients.has(code)) throw notFound();
        return structuredClone(heldLine(code));
      }),

    setFlow: (code, request) =>
      call(
        'setFlow',
        (): SaveFlowResult => {
          if (!device.operatorAuthId()) throw signedOut();
          if (!clients.has(code)) throw notFound();
          const parsed = saveClientFlowRequestSchema.safeParse(request);
          if (!parsed.success) throw new ApiError(400, true);
          const now = heldLine(code);
          if (parsed.data.version !== now.version) return { kind: 'conflict', current: now };
          const doc = { line: parsed.data.line, version: newVersion() };
          storage.setItem(`${FLOW_KEY}.${code}`, JSON.stringify(doc));
          // the company's pages read the config in a copy that this save sends again
          if (code === DEMO_CODE) listFields.version = newVersion();
          return { kind: 'saved', doc };
        },
        (): SaveFlowResult => ({ kind: 'conflict', current: heldLine(code) }),
      ),

    getClientPresses: (code) =>
      call('getClientPresses', () => {
        if (!device.operatorAuthId()) throw signedOut();
        if (!clients.has(code)) throw notFound();
        return clientPressesOf(code);
      }),

    setClientPresses: (code, request) =>
      call(
        'setClientPresses',
        (): SaveClientPressesResult => {
          if (!device.operatorAuthId()) throw signedOut();
          if (!clients.has(code)) throw notFound();
          const parsed = saveClientPressesRequestSchema.safeParse(request);
          if (!parsed.success) throw new ApiError(400, true);
          const now = pressesOf(code);
          if (parsed.data.version !== now.version) {
            return { kind: 'conflict', current: clientPressesOf(code) };
          }
          const steps = stepsOf(flowOf(code));
          const unknown = (step: string) => !steps.has(step) && !Object.hasOwn(now.presses, step);
          if (Object.keys(parsed.data.presses).some(unknown)) throw new ApiError(400, true);
          const doc = {
            presses: settledPresses(withKeptPeople(parsed.data.presses, now.presses)),
            version: newVersion(),
          };
          storage.setItem(`${PRESSES_KEY}.${code}`, JSON.stringify(doc));
          // the company's pages read the lists in a copy that this save sends again
          if (code === DEMO_CODE) listFields.version = newVersion();
          return { kind: 'saved', doc: clientPressesOf(code) };
        },
        (): SaveClientPressesResult => ({ kind: 'conflict', current: clientPressesOf(code) }),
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
              ? { address: picture, version: demoId(tick) }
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
            // The demo company's app wears it.
            held[kind] = { picture: source.address, tick: ++pictureTick };
            return { kind: 'saved', doc: docNow() };
          }
          const view = { address: source.address, version: demoId(++pictureTick) };
          const kept = { ...current, pictures: { ...current.pictures, [kind]: view } };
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
          setup = settledSetup(setup, next, staff.records());
          setupVersion += 1;
          enter('staff.setup', null);
          return {
            kind: 'saved' as const,
            doc: { setup: servedSetup(), version: `s${setupVersion}` },
          };
        },
        () => ({ kind: 'conflict' as const }),
      ),

    saveCustomerSetup: (next, readAt) =>
      call('saveCustomerSetup', () => saveListSetup('customers', next, readAt), conflicted),

    saveProductSetup: (next, readAt) =>
      call('saveProductSetup', () => saveListSetup('products', next, readAt), conflicted),

    saveDocumentSetup: (kind, next, readAt) =>
      call(
        'saveDocumentSetup',
        () => saveDocumentSetup(kind, next, readAt),
        () => ({ kind: 'conflict' as const }),
      ),

    getPresses: () =>
      call('getPresses', () => {
        if (!settingsShownOf(shownNow()).flow) throw new ApiError(403);
        return structuredClone(pressesOf(DEMO_CODE));
      }),

    savePresses: (request) =>
      call(
        'savePresses',
        (): SavePressesResult => {
          if (!settingsShownOf(shownNow()).flow) throw new ApiError(403);
          const parsed = savePressesRequestSchema.safeParse(request);
          if (!parsed.success) throw new ApiError(400, true);
          const now = pressesOf(DEMO_CODE);
          if (parsed.data.version !== now.version) return { kind: 'conflict', current: now };
          const steps = stepsOf(flowOf(DEMO_CODE));
          const unknown = Object.keys(parsed.data.presses).some(
            (step) => !steps.has(step) && !Object.hasOwn(now.presses, step),
          );
          if (unknown) throw new ApiError(400, true);
          const doc = { presses: settledPresses(parsed.data.presses), version: newVersion() };
          storage.setItem(`${PRESSES_KEY}.${DEMO_CODE}`, JSON.stringify(doc));
          // the company's pages read the lists in a copy that this save sends again
          listFields.version = newVersion();
          enter('flow.presses', null, now.presses, doc.presses);
          return { kind: 'saved', doc };
        },
        (): SavePressesResult => ({ kind: 'conflict', current: pressesOf(DEMO_CODE) }),
      ),

    saveFlowSetup: (request) =>
      call(
        'saveFlowSetup',
        (): SaveFlowResult => {
          // The statuses and rules are their own section: refused while credo shows the company none.
          if (!settingsShownOf(shownNow()).flow) throw new ApiError(403);
          const parsed = saveClientFlowRequestSchema.safeParse(request);
          if (!parsed.success) throw new ApiError(400, true);
          const now = heldLine(DEMO_CODE);
          if (parsed.data.version !== now.version) return { kind: 'conflict', current: now };
          const doc = { line: parsed.data.line, version: newVersion() };
          storage.setItem(`${FLOW_KEY}.${DEMO_CODE}`, JSON.stringify(doc));
          // the company's pages read the config in a copy that this save sends again
          listFields.version = newVersion();
          enter('flow.setup', null, now.line, doc.line);
          return { kind: 'saved', doc };
        },
        (): SaveFlowResult => ({ kind: 'conflict', current: heldLine(DEMO_CODE) }),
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
            setup = settledSetup(setup, next, staff.records());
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

    getClientCustomerSetup: (code) =>
      call('getClientCustomerSetup', () => clientListSetup('customers', code)),

    setClientCustomerSetup: (code, next, readAt) =>
      call(
        'setClientCustomerSetup',
        () => setClientListSetup('customers', code, next, readAt),
        conflicted,
      ),

    getClientProductSetup: (code) =>
      call('getClientProductSetup', () => clientListSetup('products', code)),

    setClientProductSetup: (code, next, readAt) =>
      call(
        'setClientProductSetup',
        () => setClientListSetup('products', code, next, readAt),
        conflicted,
      ),

    checkCopies: (held) =>
      call('checkCopies', async () => {
        const handle = device.authId();
        if (!handle) throw signedOut();
        const people = await staffNow();
        const toldPeople = { ...people, version: personalVersion(people.version, personalNow()) };
        const now = (name: CopyName) => {
          const { kind, day } = copyPartsOf(name);
          if (kind === 'staff') return toldPeople;
          if (kind === 'list-fields') return listFields.copy('');
          if (day === undefined) return { customers, products, stock, rounds }[kind].copy('');
          const lists = { orders: ordersAt, deliveries: dayAt, 'closed-days': closedAt };
          return lists[kind](day).copy('');
        };
        const moved: CopiesReply['moved'] = {};
        const sight = sightOf();
        for (const name of Object.keys(held) as CopyName[]) {
          const read = now(name) as { version: string; data: object };
          // The lists that hold money are told by a version that names the person's sight.
          const priceMarked = PRICED_COPIES.has(copyPartsOf(name).kind)
            ? markedVersion(read.version, sight)
            : read.version;
          const marked =
            copyPartsOf(name).kind === 'orders'
              ? orderFieldsVersion(priceMarked, orderFieldsNow())
              : priceMarked;
          // A copy kept from the person is read as empty, under a version that says so.
          const kept = !copySentTo(name, signedInUser(handle));
          const version = kept ? withheldVersion(marked) : marked;
          if (held[name] !== version) {
            const data = kept ? partSent(name, read.data, signedInUser(handle)) : read.data;
            moved[name] = { version, data };
          }
        }
        return { moved, user: signedInUser(handle) };
      }),

    staffCopy: (held) =>
      call('staffCopy', async () => {
        const { version: now, data } = await staffNow();
        const version = personalVersion(now, personalNow());
        return held === version
          ? { changed: false as const, version }
          : { changed: true as const, version, data };
      }),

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

    // What the signed-in person did, the last ten, read as the BFF reads them: their own actor, every
    // record's code kept (the page links only what they may open).
    // The people who are ready are held with a password set a week before the data set's day, and their own change sets now; a person still without one reads none, and the root's `setPassword` gives one (the fake's change refuses them, as the server does).
    ownPassword: () =>
      call('ownPassword', () => {
        const handle = device.authId();
        if (!handle) throw signedOut();
        // A person with no password (a new one, before the first) reads none and no date.
        return passwordHeld(handle)
          ? {
              held: true,
              setAt: passwordSetAt.get(handle) ?? Date.parse(`${DEMO_TODAY}T09:00:00Z`) - WEEK,
            }
          : { held: false, setAt: null };
      }),

    ownActs: () =>
      call('ownActs', () => {
        if (!device.authId()) throw signedOut();
        const by = actor();
        const mine = logged.filter(
          (entry) => entry.actorId === (by ? personActorId(by.id) : 'root'),
        );
        const viewer = {
          setup: servedSetup(),
          root: isRoot(),
          sees: sees(),
          opens: () => true,
          self: by?.id ?? '',
          own: true,
        };
        const lines: OwnLine[] = [];
        for (const entry of mine.reverse()) {
          const line = ownLineOf(entry, viewer);
          if (line !== null) lines.push(line);
        }
        return { lines: lines.slice(0, OWN_ACTS) };
      }),

    addEmployee: (request) =>
      call(
        'addEmployee',
        () => {
          const root = isRoot();
          // Only the root gives a department or a position, and personal items only from who sees
          // them, as the BFF refuses, an add pressed again too.
          if (!root && (request.departmentId != null || request.positionId != null))
            throw new ApiError(403);
          if (request.personal !== undefined && !sees()) throw new ApiError(403);
          // An id the list holds is an add pressed again: nothing is written, and no password is shown.
          const held = request.id === undefined ? undefined : staff.at(request.id)?.record;
          if (held) {
            if (isDeleted(held)) throw notFound();
            const context = { setup: servedSetup(), sees: sees() };
            return personAddedAs(request, held, context)
              ? {
                  kind: 'added' as const,
                  reply: { employee: docOf(held), password: null, copy: staff.unmoved() },
                }
              : { kind: 'already' as const, current: docOf(held) };
          }
          const { numbering } = staffConfig(setup);
          const { prefix } = numbering;
          const code = request.code
            ? normaliseEmployeeCode(request.code)
            : nextCode(numbering, [
                ...staff.records().map((existing) => existing.code),
                `${prefix}${staff.numbering[prefix] ?? 0}`,
              ]);
          // A deleted person's code may be given to somebody else.
          if (
            code === normaliseEmployeeCode(ROOT_NAME) ||
            staff.records().some((existing) => !isDeleted(existing) && existing.code === code)
          ) {
            return { kind: 'taken' as const };
          }
          const added: Employee = {
            id: request.id ?? newId(),
            code,
            name: request.name,
            department: linkOf(setup.departments, request.departmentId),
            position: linkOf(setup.positions, request.positionId),
            permissions: {},
            archived: false,
            signedIn: false,
            ...structuredClone(
              keptPerson(request, { extra: {} }, { setup: servedSetup(), sees: sees() }),
            ),
          };
          if (!request.code) staff.numbering[prefix] = Number(code.slice(prefix.length));
          const { copy } = staff.put([added]);
          if (root) ready.add(added.id);
          enter('employee.create', added.id, null, added);
          return {
            kind: 'added' as const,
            reply: { employee: docOf(added), password: root ? MADE_PASSWORD : null, copy },
          };
        },
        () => ({ kind: 'taken' as const }),
      ),

    // Each row is added as one add by hand; the people come without a sign-in, which the root gives.
    importEmployees: (rows) =>
      call('importEmployees', async () => {
        const results: ImportResult[] = [];
        for (const row of rows) {
          // A row the add would refuse, an id among its values too, is `invalid`, as the BFF reads it.
          if (!importPersonRowSchema.safeParse(row).success) {
            results.push({ kind: 'refused', reason: 'invalid' });
            continue;
          }
          // A row the system was busy on is its own result and the call goes on, as the BFF's does.
          const added = await fake.addEmployee(row).catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 503) return null;
            throw error;
          });
          if (!added) {
            results.push({ kind: 'refused', reason: 'busy' });
            continue;
          }
          // A row holds no id (the import refuses one), so none is an add pressed again: it is taken.
          if (added.kind !== 'added') {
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

    // Each person who has none and is named gets one entry, as the BFF writes them.
    nameStaff: (names) =>
      call('nameStaff', () => {
        const sent = nameStaffRequestSchema.safeParse({ names });
        if (!sent.success) throw new ApiError(400);
        let named = 0;
        for (const { id, name } of sent.data.names) {
          const found = staff.records().find((one) => one.id === id && !isDeleted(one));
          if (!found) continue;
          if (found.name === name) named += 1;
          else if (notNamed(found)) {
            named += 1;
            changePerson('saved', 'employee.save', id, staff.at(id)!.v, (one) => ({
              ...one,
              name,
            }));
          }
        }
        return { named, skipped: names.length - named };
      }),

    firstSetup: (request) =>
      call('firstSetup', () => {
        const sent = firstSetupRequestSchema.safeParse(request);
        if (!first || !isRoot() || !device.authId()) throw new ApiError(403);
        if (!sent.success) throw new ApiError(400);
        if (first.made.state === 'open') {
          if (!sent.data.plan) throw new ApiError(400);
          // A company that has a department already is told nothing was made; the people there stay as they are.
          if (!maySetUp(setup)) return { made: null };
          beginSetup(sent.data.plan);
        } else if (
          first.made.state === 'begun' &&
          first.quiet.includes('ask') &&
          addedSince(first.made)
        ) {
          // Found begun and put off, with people added by hand since: it ends with the people that are there, and makes nobody.
          const there = new Set(staff.records().map((one) => one.id));
          first = {
            ...first,
            made: {
              state: 'done',
              departments: first.made.departments,
              people: first.made.people.filter(({ id }) => there.has(id)).length,
            },
          };
        }
        makeSetupPeople();
        // Begun or done by now: the number of people is a count once done, the ids chosen until then.
        const made = first.made as Extract<FirstSetupPart['made'], { departments: number }>;
        const result = {
          departments: made.departments,
          people: typeof made.people === 'number' ? made.people : made.people.length,
        };
        first = { ...first, made: { state: 'done', ...result } };
        return { made: result };
      }),

    quietFirstSetup: (word) =>
      call('quietFirstSetup', () => {
        if (!first || !isRoot()) throw new ApiError(403);
        if (!first.quiet.includes(word)) first = { ...first, quiet: [...first.quiet, word] };
      }),

    customersCopy: (held) =>
      call('customersCopy', () => sentByRight('customers', held, (tag) => customers.copy(tag))),

    productsCopy: (held) => call('productsCopy', () => sentFor(held, (tag) => products.copy(tag))),

    stockCopy: (held) =>
      call('stockCopy', () => sentByRight('stock', held, (tag) => stock.copy(tag))),

    listFieldsCopy: (held) => call('listFieldsCopy', () => listFields.copy(held)),

    /** A day's orders, sent to who may see orders, and its deliveries and closed days, each whole to who holds its right
     * and in part to anybody else (`COPY_RIGHTS`). */
    ordersCopy: (day, held) =>
      call('ordersCopy', () => {
        if (!daySchema.safeParse(day).success) throw notFound();
        return sentByRight(dayCopy('orders', day), held, (mine) =>
          ordersSentFor(mine, (tag) => ordersAt(day).copy(tag)),
        );
      }),

    deliveriesCopy: (day, held) =>
      call('deliveriesCopy', () => {
        if (!daySchema.safeParse(day).success) throw notFound();
        return sentByRight(dayCopy('deliveries', day), held, (mine) =>
          sentFor(mine, (tag) => dayAt(day).copy(tag)),
        );
      }),

    roundsCopy: (held) => call('roundsCopy', () => rounds.copy(held)),
    orderRound: (day, request) =>
      call<RoundResult>(
        'orderRound',
        () => {
          const asked = orderRoundRequestSchema.safeParse(request);
          if (!asked.success) throw new ApiError(400);
          const { driver, stops, seen } = asked.data;
          return writeRound(day, driver, (mine, shop, held) =>
            handedRound(mine, shop, held, stops, seen),
          );
        },
        () => ({ kind: 'conflict' }),
      ),

    closedDaysCopy: (day, held) =>
      call('closedDaysCopy', () => {
        if (!daySchema.safeParse(day).success) throw notFound();
        return sentByRight(dayCopy('closed-days', day), held, (mine) =>
          sentFor(mine, (tag) => closedAt(day).copy(tag)),
        );
      }),

    addCustomer: (request) =>
      call(
        'addCustomer',
        () => {
          return addInto(
            'customer.create',
            customers,
            request,
            addCustomerRequestSchema,
            (row, code) =>
              customerSchema.parse({
                id: row.id ?? newId(),
                code,
                name: row.name,
                extra: row.extra,
              }),
            CUSTOMER_NUMBERING,
            customerAddedAs,
          );
        },
        () => ({ kind: 'taken' as const }),
      ),

    saveCustomer: (id, { version, code, name, extra }) =>
      call(
        'saveCustomer',
        () => {
          const body = { code, name, extra };
          if (!saveCustomerRequestSchema.omit({ version: true }).safeParse(body).success)
            throw new ApiError(400);
          return saveIn(
            'customer.save',
            customers,
            id,
            version,
            (found) =>
              structuredClone({
                ...found,
                code: code === undefined ? found.code : normaliseEmployeeCode(code),
                name,
                extra,
              }),
            CUSTOMER_NUMBERING,
          );
        },
        () => metIn(customers, id),
      ),

    giveTrackingLink: (customerId) =>
      call('giveTrackingLink', () => {
        if (!trackingOn(config)) throw new ApiError(400, false, null, TRACKING_OFF);
        if (!customers.at(customerId)) throw notFound();
        linksOff.delete(customerId);
        enter('customer.link', customerId);
        return {
          link: trackingAddress(DEMO_CODE, linkHandle(customerId)),
          endsAt: stamp() + LINK_MS,
        };
      }),

    removeTrackingLink: (customerId) =>
      call('removeTrackingLink', () => {
        if (!customers.at(customerId)) throw notFound();
        // the next link is another one
        linkTurns.set(customerId, (linkTurns.get(customerId) ?? 0) + 1);
        linksOff.add(customerId);
        enter('customer.linkOff', customerId);
      }),

    // The customer's page names its company itself and signs in as nobody: neither call reads the device.
    getTrackedShop: () =>
      call('getTrackedShop', () => {
        const doc = docNow();
        const off = doc.config.customerTracking;
        return off && !off.on
          ? { ...doc, config: { ...doc.config, customerTracking: { on: false } } }
          : doc;
      }),

    getTracked: (_code, handle) =>
      call('getTracked', () => {
        const id = trackingHandle(handle)?.customerId;
        const customer = id === undefined ? undefined : customers.at(id)?.record;
        if (!trackingOn(config) || !customer || linksOff.has(customer.id)) throw signedOut();
        if (handle !== linkHandle(customer.id)) throw signedOut();
        return trackedOf(customer);
      }),

    deleteCustomer: (id, version) =>
      call(
        'deleteCustomer',
        () => {
          return deleteFrom('customer.delete', customers, id, version, CUSTOMER_NUMBERING);
        },
        () => metIn(customers, id),
      ),

    addProduct: (request) =>
      call(
        'addProduct',
        () => {
          return addInto(
            'product.create',
            products,
            request,
            priceHeld(addProductRequestSchema),
            (row, code) =>
              productSchema.parse({
                id: row.id ?? newId(),
                code,
                name: row.name,
                unit: row.unit,
                ...priceOf(row.price),
                stocked: row.stocked,
                extra: row.extra,
              }),
            PRODUCT_NUMBERING,
            productAddedAs,
          );
        },
        () => ({ kind: 'taken' as const }),
      ),

    saveProduct: (id, { version, code, price, ...values }) =>
      call(
        'saveProduct',
        () => {
          const body = { code, price, ...values };
          if (!saveProductRequestSchema.omit({ version: true }).safeParse(body).success)
            throw new ApiError(400);
          // Who is sent no price names none and keeps the one stored, as the BFF has it.
          const keeps = sightOf() !== 'prices';
          if (keeps && price !== undefined) throw new ApiError(403);
          // A price is required while the company requires one, as the back end asks it.
          if (!keeps && pricesOn(config) && price === undefined) throw new ApiError(400);
          return saveIn(
            'product.save',
            products,
            id,
            version,
            (found) =>
              structuredClone({
                ...(keeps ? found : { ...withoutPrice(found), ...priceOf(price) }),
                ...values,
                code: code === undefined ? found.code : normaliseEmployeeCode(code),
              }),
            PRODUCT_NUMBERING,
          );
        },
        () => metIn(products, id),
      ),

    getStock: (id) =>
      call('getStock', () => {
        const product = products.at(id);
        if (!product) throw notFound();
        return stockReplyOf(id, stockKept(stockOn(config), product.record));
      }),

    countStock: (id, request) =>
      call(
        'countStock',
        () => {
          const product = products.at(id);
          if (!product) throw notFound();
          // Stock is kept for the product, or there is nothing to count.
          if (!stockKept(stockOn(config), product.record)) throw new ApiError(400);
          const was = stockFiguresOf(id, true);
          if (was.version === request.version) {
            const after = stockAfter(stock.records(), [
              { product: id, hand: request.counted - was.hand, held: 0 },
            ]);
            stock.put(after.stock);
            stockMoves.push({
              id: newFiledId('stockMoves', DEMO_TODAY, newId()),
              cause: { kind: 'count' },
              by: stockBy(),
              at: stockMinute(),
              from: null,
              to: null,
              items: after.items,
            });
            const named = { code: product.record.code, name: product.record.name };
            enter(
              'product.count',
              id,
              { ...named, hand: was.hand, held: was.held },
              { ...named, hand: request.counted, held: was.held },
            );
          } else if (stock.at(id)?.record.hand !== request.counted) {
            return { kind: 'moved' as const, current: was };
          }
          return { kind: 'counted' as const, reply: stockReplyOf(id, true) };
        },
        () => ({ kind: 'moved' as const, current: stockFiguresOf(id, true) }),
      ),

    receiveStock: (id, request) =>
      call(
        'receiveStock',
        () => {
          const product = products.at(id);
          if (!product) throw notFound();
          if (!stockKept(stockOn(config), product.record)) throw new ApiError(400);
          const was = stockFiguresOf(id, true);
          // pressed again after its answer was lost: the goods are in already
          const before = request.id === undefined ? undefined : receivedBy(stockMoves, request.id);
          if (before?.items.some((one) => one.product === id && one.hand === request.received))
            return { kind: 'received' as const, reply: stockReplyOf(id, true) };
          if (before || was.version !== request.version)
            return { kind: 'moved' as const, current: was };
          const after = stockAfter(stock.records(), [
            { product: id, hand: request.received, held: 0 },
          ]);
          stock.put(after.stock);
          stockMoves.push({
            id: newFiledId('stockMoves', DEMO_TODAY, request.id ?? newId()),
            cause: { kind: 'received' },
            by: stockBy(),
            at: stockMinute(),
            from: null,
            to: null,
            items: after.items,
          });
          const named = { code: product.record.code, name: product.record.name };
          enter(
            'product.receive',
            id,
            { ...named, hand: was.hand, held: was.held },
            { ...named, hand: was.hand + request.received, held: was.held },
          );
          return { kind: 'received' as const, reply: stockReplyOf(id, true) };
        },
        () => ({ kind: 'moved' as const, current: stockFiguresOf(id, true) }),
      ),

    deleteProduct: (id, version) =>
      call(
        'deleteProduct',
        () => {
          return deleteFrom('product.delete', products, id, version, PRODUCT_NUMBERING);
        },
        () => metIn(products, id),
      ),

    importCustomers: (rows) =>
      call('importCustomers', () => {
        const { results, written } = importInto(
          customers,
          rows,
          importCustomerRowSchema,
          (request, code) =>
            customerSchema.parse({
              id: newId(),
              code,
              name: request.name,
              extra: request.extra,
            }),
          CUSTOMER_NUMBERING,
        );
        for (const { record } of written?.docs ?? [])
          enter('customer.import', record.id, null, record);
        return { results };
      }),

    importProducts: (rows) =>
      call('importProducts', () => {
        const { results, written } = importInto(
          products,
          rows,
          priceHeld(importProductRowSchema),
          (request, code) =>
            productSchema.parse({
              id: newId(),
              code,
              name: request.name,
              unit: request.unit,
              ...priceOf(request.price),
              stocked: request.stocked,
              extra: request.extra,
            }),
          PRODUCT_NUMBERING,
        );
        for (const { record } of written?.docs ?? [])
          enter('product.import', record.id, null, record);
        return { results };
      }),

    createOrder: (request) =>
      call('createOrder', () => {
        if (!firstSaveOrderRequestSchema.safeParse(request).success) throw new ApiError(400);
        // An id sent before is an add pressed again: its order is on the day its id says, and nothing is
        // written or entered; the date is judged after that, as the BFF does.
        // The body's ids are filed ones, so each says its day.
        const day = madeOn(request.id)!;
        const held = ordersAt(day).at(request.id);
        if (held) {
          return orderAddedAs(request, held.record)
            ? {
                kind: 'done' as const,
                doc: { ...standing(ordersAt(held.record.day), held.record.id), request: null },
              }
            : { kind: 'already' as const, current: structuredClone(held) };
        }
        // The fake's own date is the data set's today, as the page's is.
        if (isWrongDate(request.id, DEMO_TODAY)) throw new ApiError(400, true, null, WRONG_DATE);
        // The order it is copied from is one of the company's, else a bad link.
        const original = request.copiedFrom
          ? ordersAt(madeOn(request.copiedFrom)!).at(request.copiedFrom)?.record
          : undefined;
        if (request.copiedFrom && !original) throw new ApiError(400);
        if (request.orderedOn !== undefined && !orderableOn(day, request.orderedOn))
          throw new ApiError(400, true, null, ORDER_DATE_REFUSED);
        if (
          request.deliverOn !== undefined &&
          request.deliverOn !== '' &&
          !plannableOn(day, request.orderedOn ?? day, request.deliverOn)
        )
          throw new ApiError(400, true, null, DELIVER_DATE_REFUSED);
        mustTakeMessage(request);
        mustTakeUnnamed(request);
        const madeBy = request.message?.photos ? signedInUser(device.authId()!).person : undefined;
        // Priced before a number is drawn: an order refused uses up none.
        const goods = priced(request);
        const made: Order = datedAs(
          {
            id: request.id,
            number: dayCode(
              documentSetups.orders.setup.numbering,
              day,
              drawn(ordersAt(day), 'orders', day),
            ),
            day,
            state: 'draft',
            ...goods,
            request: null,
            madeAt: stamp(),
            extra: structuredClone(request.extra),
            ...(request.note ? { note: request.note } : {}),
            ...(request.message ? { message: request.message } : {}),
            ...(madeBy ? { madeBy } : {}),
            ...(request.urgent ? { urgent: true as const } : {}),
            ...(original ? { copiedFrom: { id: original.id, number: original.number } } : {}),
          },
          request,
        );
        enter('order.create', made.id, null, { number: made.number, day: made.day });
        return {
          kind: 'done' as const,
          doc: { ...putIn(ordersAt(made.day), made), request: null },
        };
      }),

    // What the fake's own writes did to the order and to each delivery it had, as the BFF reads them.
    orderHistory: (id) =>
      call('orderHistory', () => {
        const own = logged
          .filter((entry) => entry.targetId === orderAt(dayOfOrder(id), id).record.id)
          .reverse();
        const deliveries = new Set<string | null>(deliveryIdsOf(own));
        const theirs = logged.filter((entry) => deliveries.has(entry.targetId)).reverse();
        return { lines: orderActsOf([...own, ...theirs]) };
      }),

    saveOrder: (id, request) =>
      call(
        'saveOrder',
        () => {
          if (!resaveOrderRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          if (found.record.state !== 'draft') return metIn(list, id);
          if (request.orderedOn !== undefined && !orderableOn(day, request.orderedOn))
            throw new ApiError(400, true, null, ORDER_DATE_REFUSED);
          const planned = request.deliverOn ?? found.record.deliverOn;
          if (
            planned !== undefined &&
            planned !== '' &&
            !plannableOn(day, request.orderedOn ?? orderDayOf(found.record), planned)
          )
            throw new ApiError(400, true, null, DELIVER_DATE_REFUSED);
          mustTakeMessage(request, found.record);
          mustTakeUnnamed(request, found.record);
          const next: Order = datedAs(
            messagedAs(
              notedAs(
                {
                  ...withoutTotal(found.record),
                  ...priced(request, found.record.lines),
                  extra: structuredClone(request.extra),
                },
                request.note,
              ),
              request.message,
            ),
            request,
          );
          if (found.v !== request.version) {
            if (!sameWhateverTheKeyOrder(next, found.record)) return metIn(list, id);
            return { kind: 'done', doc: { ...standing(list, id), request: null } };
          }
          const saved = putIn(list, next);
          enter('order.save', id, null, { number: next.number, day });
          return { kind: 'done', doc: { ...saved, request: null } };
        },
        // Someone else's save goes in first, each line's quantity 7, as the office's walk makes it on a stack: a
        // refusal that changed nothing would be answered by the page's own second save, and no screen would show it.
        () => {
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const { record } = orderAt(day, id);
          const lines = record.lines.map(({ productId }) => ({ productId, quantity: 7 }));
          // Only the goods are theirs: the customer stays the order's, not the one typed here.
          const { customer: _typed, ...goods } = priced({ ...request, lines }, record.lines);
          putIn(list, { ...withoutTotal(record), ...goods });
          return metIn(list, id);
        },
      ),

    confirmOrder: (id, request) =>
      call(
        'confirmOrder',
        () => {
          mustPass({ press: 'confirm' }, id, request.version);
          return confirmAlone(dayOfOrder(id), id, request.version);
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    sendOrder: (id, request) =>
      call(
        'sendOrder',
        () => {
          if (!sendOrderRequestSchema.safeParse(request).success) throw new ApiError(400);
          mustPass({ press: 'send' }, id, request.version);
          return issue(dayOfOrder(id), id, request);
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    cancelOrder: (id, request: CancelRequest) =>
      call(
        'cancelOrder',
        (): OrderResult => {
          if (!cancelRequestSchema.safeParse(request).success) throw new ApiError(400);
          mustPress({ press: 'cancel' });
          return withdraw(dayOfOrder(id), id, request.version, request.reason);
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    reopenOrder: (id, request: ReopenOrderRequest) =>
      call(
        'reopenOrder',
        (): OrderResult => {
          mustPress({ press: 'reopen' });
          const day = dayOfOrder(id);
          const found = orderAt(day, id);
          const { record } = found;
          if (found.v !== request.version) {
            if (record.state === 'draft') {
              return { kind: 'done', doc: { ...standing(ordersAt(day), id), request: null } };
            }
            return metIn(ordersAt(day), id);
          }
          if (!mayReopen(record)) return metIn(ordersAt(day), id);
          const { request: link } = record;
          const {
            status: _status,
            confirmedOn: _on,
            dropped: _dropped,
            corrected: _corrected,
            outside: _outside,
            count: _count,
            givenUp: _givenUp,
            ...rest
          } = record;
          const { docs, moved, passed } = flowing(
            [
              {
                kind: 'order',
                id,
                button: 'reopen',
                next: { ...rest, state: 'draft', request: null },
              },
            ],
            [day],
            link ? [madeOn(link.id)!] : [],
          );
          enter(
            'order.reopen',
            id,
            null,
            { number: record.number, day },
            flowed({ moved, passed }),
          );
          return {
            kind: 'done',
            doc: { ...docs.get(id)!, request: (link && docs.get(link.id)) ?? null } as never,
          };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    deliver: (id, request) =>
      call<DeliveryResult>(
        'deliver',
        () => {
          const driver = mayDeliver();
          const { v, record: found } = requestAt(id);
          if (found.driver.id !== driver.id) throw new ApiError(403);
          // a waiting note of a day closed for its driver is delivered by nobody
          if (found.state === 'waiting' && closedFor(found.day, driver.id)) {
            throw new ApiError(400, true, null, DAY_CLOSED);
          }
          // the goods not taken yet, where the driver takes them first
          if (found.state === 'waiting' && !reportsNow(flowOf(DEMO_CODE), found))
            return metIn(dayAt(madeOn(id)!), id);
          // No address asked for, or a photo kept that was never asked for: no photo was meant to be sent,
          // so nothing is delivered.
          if (!deliverSentRequestSchema.shape.photos.safeParse(request.photos).success)
            throw new ApiError(400);
          const held = asked.get(id) ?? [];
          const kept = request.photos
            ? request.photos.map((photo) => held.find((one) => one.id === photo))
            : held.slice(-PROOF_MAX);
          if (
            v === request.version &&
            found.state === 'waiting' &&
            (kept.length === 0 || kept.includes(undefined))
          )
            throw new ApiError(400);
          // A driver who may see and change customers fixes where the delivery went, as the BFF does.
          const user = signedInUser(device.authId()!);
          const fills = can(user, 'customers.canView') && can(user, 'customers.canEdit');
          const record = fills ? customers.at(customerIdOf(found.customer) ?? '')?.record : null;
          const deliver = (one: DeliveryRequest) => ({
            ...delivered(one),
            customer: filledFrom(one.customer, record),
          });
          const { version } = request;
          const done = settle('delivery.deliver', id, version, deliver, 'deliver');
          if (done.kind === 'done' && found.state === 'waiting') {
            pinFromPhoto(requestAt(id).record, request.photos ?? []);
            proofs.set(
              id,
              (kept as NonNullable<(typeof kept)[number]>[]).map(
                ({ id: photo, at, source, place }) => ({
                  id: photo,
                  picture: sent.get(photo) ?? null,
                  at,
                  source,
                  place,
                }),
              ),
            );
          }
          return done;
        },
        // The office cancels the order, and so the request, before the driver's send arrives.
        () => {
          const { order } = requestAt(id).record;
          withdraw(order.day, order.id, orderAt(order.day, order.id).v);
          return metIn(dayAt(madeOn(id)!), id);
        },
      ),

    askPhotoAddress: (id, request) =>
      call<PhotoAddressResult>('askPhotoAddress', () => {
        const driver = mayDeliver();
        if (!photoAddressRequestSchema.safeParse(request).success) throw new ApiError(400);
        const found = requestAt(id).record;
        if (found.driver.id !== driver.id) throw new ApiError(403);
        if (found.state === 'delivered' && closedFor(found.day, driver.id))
          throw new ApiError(400, true, null, DAY_CLOSED);
        const photo = request.id ?? newId();
        // a photo's id held by another delivery's photo is a conflict, and a delivery asks for so many addresses
        if (
          [...asked].some(([other, list]) => other !== id && list.some((one) => one.id === photo))
        )
          throw new ApiError(409);
        const list = asked.get(id) ?? [];
        const at = list.findIndex((one) => one.id === photo);
        if (at < 0 && list.length >= PROOF_ASKS_MAX) throw new ApiError(400);
        mustFitPhoto(found, photo);
        // the phone's time for the picture, as the back end keeps it: its own clock where the page sent none
        const entry = {
          id: photo,
          at: request.takenAt ?? stamp(),
          source: request.source ?? 'file',
          // of where it was taken only the point is ever answered
          place: request.place && { lat: request.place.lat, lng: request.place.lng },
          fix: request.place,
          // a photo that arrived stays shown while it is sent again
          pending: request.confirm === true && (at < 0 || list[at].pending === true),
        };
        asked.set(id, at < 0 ? [...list, entry] : list.map((one, i) => (i === at ? entry : one)));
        enter('delivery.photo', found.id, null, { number: found.number, day: found.day });
        return { kind: 'address', url: `${PHOTO_STORE}/upload/${id}/${photo}` };
      }),

    photoSent: (id, request) =>
      call('photoSent', () => {
        const driver = mayDeliver();
        const found = requestAt(id).record;
        if (found.driver.id !== driver.id) throw new ApiError(403);
        const list = asked.get(id) ?? [];
        const entry = list.find((one) => one.id === request.id);
        if (!entry) throw new ApiError(400);
        if (!entry.pending) return;
        mustFitPhoto(found, entry.id);
        asked.set(
          id,
          list.map((one) => (one === entry ? { ...one, pending: false } : one)),
        );
        if (found.state !== 'delivered') return;
        proofs.set(id, [
          ...(proofs.get(id) ?? []).filter((one) => one.id !== entry.id),
          {
            id: entry.id,
            picture: sent.get(entry.id) ?? null,
            at: entry.at,
            source: entry.source,
            place: entry.place,
          },
        ]);
      }),

    askOrderPhotoAddress: (id, request) =>
      call<OrderPhotoAddressResult>('askOrderPhotoAddress', () => {
        if (!orderPhotoAddressRequestSchema.safeParse(request).success) throw new ApiError(400);
        const { record } = orderAt(dayOfOrder(id), id);
        const mustName = mustSendPhoto(record);
        if (!record.message) mustTakeMessage({ message: { photos: [request.id] } }, record);
        const held = orderPhotoOf(id, request.id);
        if (held?.sent) return { kind: 'arrived' };
        mustName(request.id);
        orderPhotos.set(request.id, { order: id, picture: '', sent: false });
        enter('order.photo', id, null, { number: record.number, day: record.day });
        return { kind: 'address', url: `${PHOTO_STORE}/order/${request.id}` };
      }),

    putPhoto: (url, photo) =>
      call('putPhoto', () => {
        if (url.startsWith(`${PHOTO_STORE}/order/`)) {
          const found = orderPhotos.get(url.slice(`${PHOTO_STORE}/order/`.length));
          if (!found) throw new ApiError(403);
          if (!orderPhotoIsValid(photo)) throw new ApiError(400);
          found.picture = photo;
          return;
        }
        const [id, photoId] = url.slice(`${PHOTO_STORE}/upload/`.length).split('/');
        if (
          !url.startsWith(`${PHOTO_STORE}/upload/`) ||
          !asked.get(id)?.some((one) => one.id === photoId)
        )
          throw new ApiError(403);
        if (!proofIsValid(photo)) throw new ApiError(400);
        sent.set(photoId, photo);
      }),

    pictureIsGone: (url) =>
      call('pictureIsGone', () => url.startsWith(`${PHOTO_STORE}/never-arrived/`)),

    orderPhotoSent: (id, request) =>
      call('orderPhotoSent', () => {
        const { record } = orderAt(dayOfOrder(id), id);
        const found = orderPhotoOf(id, request.id);
        if (!found) throw new ApiError(400);
        mustSendPhoto(record)(request.id);
        found.sent = true;
      }),

    getOrderPhotos: (id) =>
      call('getOrderPhotos', () => {
        const { record } = orderAt(dayOfOrder(id), id);
        return arrivedOf(id, record.message?.photos ?? []);
      }),

    getNotePhotos: (id) =>
      call('getNotePhotos', () => {
        const { order, message } = readable(id);
        return arrivedOf(order.id, message?.photos ?? []);
      }),

    getDeliveryPhoto: (id) =>
      call('getDeliveryPhoto', () => {
        const found = readable(id);
        if (found.state === 'waiting') throw notFound();
        const mine = !isRoot() && device.authId() === STAFF_HANDLE + found.driver.id;
        const closed =
          found.state === 'delivered' &&
          mine &&
          closedFor(found.day, found.driver.id) !== undefined;
        const taken = (at: number, source: PhotoSource, place?: Point) => ({
          by: found.driver.name,
          at,
          source,
          ...(place ? { place } : {}),
        });
        // A cancelled one shows every photo its driver sent, before the cancel or after.
        if (found.state === 'cancelled') {
          return {
            photos: (asked.get(id) ?? [])
              .filter((one) => !one.pending)
              .map((one) => ({
                ...sourceOf(
                  sent.get(one.id) ?? `${PHOTO_STORE}/never-arrived/${id}/${one.id}`,
                  one.at,
                ),
                taken: taken(one.at, one.source, one.place),
              })),
          };
        }
        // The office took no picture of a note it marked delivered.
        if (found.markedBy && !proofs.has(found.id))
          return { photos: [], ...(closed ? { closed: true as const } : {}) };
        // A picture that never arrived leaves an address that leads nowhere. Who took it and when: the request's
        // driver, at the phone's time where one was asked for, else the time the delivery was made.
        const kept = proofs.get(found.id) ?? [{ picture: null }];
        return {
          photos: kept.map(({ picture, at, source, place }, number) => ({
            ...sourceOf(
              picture ?? `${PHOTO_STORE}/never-arrived/${found.id}/${number + 1}`,
              at ?? found.deliveredAt!,
            ),
            taken: taken(at ?? found.deliveredAt!, source ?? 'camera', place),
          })),
          ...(closed ? { closed: true as const } : {}),
        };
      }),

    moveOrderStatus: (id, request: MoveStatusRequest) =>
      call<OrderResult>(
        'moveOrderStatus',
        () => {
          mustPass({ press: 'move', kind: 'order', to: request.status }, id, request.version);
          const list = ordersAt(dayOfOrder(id));
          const moved = moveStatus('order', id, request);
          if (moved === 'moved') return metIn(list, id);
          if (moved === 'standing')
            return { kind: 'done', doc: { ...standing(list, id), request: null } };
          const { request: link } = orderAt(dayOfOrder(id), id).record;
          return {
            kind: 'done',
            doc: {
              ...moved.docs.get(id)!,
              request: (link && moved.docs.get(link.id)) ?? null,
            } as never,
          };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    countOrder: (id, request: CountOrderRequest) =>
      call<OrderResult>(
        'countOrder',
        () => {
          if (!countOrderRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          const flow = flowOf(DEMO_CODE);
          const count = flow.kinds['order']?.count;
          if (!count) return metIn(list, id);
          const to = request.short.length === 0 ? count.next : count.short;
          mustPass({ press: 'move', kind: 'order', to }, id, request.version);
          if (found.v !== request.version) {
            const stored = found.record.count;
            return stored && sameGoods(stored.short, request.short)
              ? { kind: 'done', doc: { ...standing(list, id), request: null } }
              : metIn(list, id);
          }
          if (!mayCount(flow, found.record)) return metIn(list, id);
          if (!shortWithin(found.record, request.short)) throw new ApiError(400);
          const by = actor();
          const counted: Order = {
            ...found.record,
            count: {
              at: stamp(),
              by: by ? { id: by.id, name: by.name } : { id: null, name: ROOT.name },
              short: request.short,
            },
          };
          return countWritten('order.count', counted, to);
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    answerShort: (id, request: AnswerShortRequest) =>
      call<OrderResult>(
        'answerShort',
        () => {
          if (!answerShortRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          const flow = flowOf(DEMO_CODE);
          const kind = flow.kinds['order'];
          if (!kind?.count || (request.answer === 'wait' && kind.rest === undefined)) {
            return metIn(list, id);
          }
          const to = answerLands(flow, request.answer);
          mustPass({ press: 'move', kind: 'order', to }, id, request.version);
          const { record } = found;
          if (found.v !== request.version) {
            return record.count?.answer === request.answer
              ? { kind: 'done', doc: { ...standing(list, id), request: null } }
              : metIn(list, id);
          }
          if (!answersOf(flow, record).includes(request.answer)) return metIn(list, id);
          const answered: Order =
            request.answer === 'drop'
              ? withoutShort(flow, record)
              : { ...record, count: { ...record.count!, answer: request.answer } };
          return countWritten('order.short', answered, to);
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    moveDeliveryStatus: (id, request: MoveStatusRequest) =>
      call<DeliveryResult>(
        'moveDeliveryStatus',
        () => {
          const user = signedInUser(device.authId()!);
          const { v, record: found } = requestAt(id);
          const own =
            user.person === found.driver.id &&
            (can(user, 'deliveries.canDeliver') || can(user, 'deliveries.canEdit'));
          if (!own) {
            // another's note to who is not sent the notes whole: refused, whatever right the move asks
            if (user.person !== found.driver.id && !copySentTo('deliveries', user)) {
              throw new ApiError(403);
            }
            const press = { press: 'move', kind: 'request', to: request.status } as const;
            mustPress(press);
            // the order's steps the move passes, asked of who is not the note's driver
            if (user.person !== found.driver.id && v === request.version) {
              const { id: of } = found.order;
              mustPress(press, orderAt(dayOfOrder(of), of).record, found);
            }
          }
          const list = dayAt(madeOn(id)!);
          const moved = moveStatus('request', id, request);
          if (moved === 'moved') return metIn(list, id);
          if (moved === 'standing')
            return { kind: 'done', doc: { ...standing(list, id), order: null } };
          return {
            kind: 'done',
            doc: { ...moved.docs.get(id)!, order: moved.docs.get(found.order.id) ?? null } as never,
          };
        },
        () => metIn(dayAt(madeOn(id)!), id),
      ),

    cancelDelivery: (id, request: CancelRequest) =>
      call<DeliveryResult>(
        'cancelDelivery',
        () => {
          if (!cancelRequestSchema.safeParse(request).success) throw new ApiError(400);
          mustPress({ press: 'cancelNote' });
          return settle(
            'delivery.cancel',
            id,
            request.version,
            (found) => cancelled(found, request.reason),
            'cancel',
          );
        },
        () => metIn(dayAt(madeOn(id)!), id),
      ),

    failDelivery: (id, request: FailDeliveryRequest) =>
      call<DeliveryResult>(
        'failDelivery',
        () => {
          const driver = mayDeliver();
          if (requestAt(id).record.driver.id !== driver.id) throw new ApiError(403);
          if (!failDeliveryRequestSchema.safeParse(request).success) throw new ApiError(400);
          const { record: found } = requestAt(id);
          if (found.state === 'waiting' && !reportsNow(flowOf(DEMO_CODE), found))
            return metIn(dayAt(madeOn(id)!), id);
          // the photos the report names are the ones it keeps
          const { photos } = request;
          if (photos !== undefined && found.state === 'waiting') {
            const held = asked.get(id) ?? [];
            const kept = photos.map((photo) => held.find((one) => one.id === photo));
            if (kept.includes(undefined)) throw new ApiError(400);
            asked.set(
              id,
              (kept as NonNullable<(typeof kept)[number]>[]).map((one) => ({
                ...one,
                pending: false,
              })),
            );
          }
          return settle(
            'delivery.cancel',
            id,
            request.version,
            (found) => ({ ...cancelled(found, request.reason), failed: true }),
            'cancel',
          );
        },
        () => metIn(dayAt(madeOn(id)!), id),
      ),

    receiveOrderBack: (id, request: ReceivedBackRequest) =>
      call<OrderResult>(
        'receiveOrderBack',
        () => {
          const list = ordersAt(dayOfOrder(id));
          const found = orderAt(dayOfOrder(id), id);
          const { returning: _back, ...next } = found.record;
          // asked for nothing back: as it stands over a version that moved, else a conflict
          if (found.record.returning !== true) {
            return found.v !== request.version
              ? { kind: 'done', doc: { ...standing(list, id), request: null } }
              : metIn(list, id);
          }
          if (found.v !== request.version) return metIn(list, id);
          const { docs, moved, passed } = flowing(
            [{ kind: 'order', id, touch: next }],
            [found.record.day],
            [],
          );
          enter(
            'order.received-back',
            id,
            null,
            { number: found.record.number, day: found.record.day },
            flowed({ moved, passed }),
          );
          return { kind: 'done', doc: { ...docs.get(id)!, request: null } as never };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    correctOrder: (id, request: CorrectOrderRequest) =>
      call<OrderResult>(
        'correctOrder',
        () => {
          if (!correctOrderRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          const link = found.record.request;
          const live = link ? requestAt(link.id).record : undefined;
          mustTakeMessage(request, found.record);
          if (unarrived(id, request.message?.photos)) {
            throw new ApiError(400, false, null, PHOTOS_UNSENT);
          }
          if (found.v !== request.version && correctionStands(found.record, request)) {
            return { kind: 'done', doc: { ...standing(list, id), request: null } };
          }
          if (found.v !== request.version || !correctable(found.record, live)) {
            return metIn(list, id);
          }
          // an order never loses its products: an empty list is saved only on one that has none
          if (request.lines.length === 0 && found.record.lines.length > 0) {
            throw new ApiError(400, false, null, NO_LINES_REFUSED);
          }
          const priced = correctedLines(
            found.record.lines,
            request.lines,
            products.records(),
            pricesOn(config),
            listFields.products,
          );
          if (priced.kind !== 'priced') {
            throw new ApiError(
              400,
              false,
              null,
              priced.kind === 'unknown'
                ? goneProduct(priced.productId)
                : priced.kind === 'unpriced'
                  ? unpricedProduct(priced.productId)
                  : priced.kind === 'picks'
                    ? PICKS_REFUSED
                    : null,
            );
          }
          const corrected = correctedNow();
          const { lines, total } = priced;
          const { corrected: _read, count, givenUp, ...rest } = withoutTotal(found.record);
          const held = total === undefined ? {} : { total };
          // other goods than were counted: counted anew
          const counted = sameGoods(found.record.lines, lines)
            ? { ...(count ? { count } : {}), ...(givenUp ? { givenUp } : {}) }
            : {};
          const next: Order = notedAs(
            messagedAs(
              { ...rest, ...counted, lines, ...held, ...(live ? {} : { corrected }) },
              request.message,
            ),
            request.note,
          );
          const to = correctionTo(
            flowOf(DEMO_CODE),
            found.record,
            lines,
            request.message,
            repacksOnCorrect(config),
          );
          const { docs, moved, passed } = flowing(
            [
              { kind: 'order', id, touch: next, to },
              ...(live
                ? [
                    {
                      kind: 'request' as const,
                      id: live.id,
                      // what is left to collect is worked out again from the new total
                      // the note takes the message only while the order has no line
                      touch: markedNote(
                        live,
                        notedAs(
                          withToCollect(
                            {
                              ...withoutTotal(
                                messagedAs(live, lines.length === 0 ? request.message : null),
                              ),
                              lines,
                              ...held,
                            },
                            // with no total nothing is kept, whatever the figure
                            total! - freeOf(found.record, [], new Set()),
                          ),
                          next.note ?? '',
                        ),
                        corrected.at,
                        corrected.by,
                      ),
                    },
                  ]
                : []),
            ],
            [day],
            link ? [madeOn(link.id)!] : [],
          );
          enter('order.correct', id, null, { number: next.number, day }, flowed({ moved, passed }));
          return {
            kind: 'done',
            doc: { ...docs.get(id)!, request: (link && docs.get(link.id)) ?? null } as never,
          };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    seenOrder: (id, request: SeenRequest) =>
      call<OrderResult>(
        'seenOrder',
        () => {
          if (!seenRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          const { corrected, ...rest } = found.record;
          // over a version that moved: one already read is answered as it stands, any other is a conflict
          if (found.v !== request.version) {
            if (corrected !== undefined) return metIn(list, id);
            return { kind: 'done', doc: { ...standing(list, id), request: null } };
          }
          const saved = putIn(list, rest);
          enter('order.seen', id, null, { number: rest.number, day });
          return { kind: 'done', doc: { ...saved, request: null } };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    saveOrderFields: (id, request: SaveOrderFieldsRequest) =>
      call<OrderResult>(
        'saveOrderFields',
        () => {
          if (!saveOrderFieldsRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          if (found.record.state === 'cancelled') return metIn(list, id);
          // the values it holds already: answered as it stands, whatever the version
          if (sameValue(found.record.extra, request.extra)) {
            return { kind: 'done', doc: { ...standing(list, id), request: null } };
          }
          if (found.v !== request.version) return metIn(list, id);
          const link = found.record.request;
          const live = link ? requestAt(link.id).record : undefined;
          const waiting = live?.state === 'waiting' ? live : undefined;
          const next: Order = { ...found.record, extra: structuredClone(request.extra) };
          const noted = noteFieldsOf(next.extra, listFields.orders);
          const rewritten = waiting !== undefined && !sameValue(waiting.order.extra, noted);
          const { extra: _was, ...kept } = waiting?.order ?? ({} as DeliveryRequest['order']);
          const { docs } = flowing(
            [
              { kind: 'order', id, touch: next },
              ...(rewritten
                ? [
                    {
                      kind: 'request' as const,
                      id: waiting.id,
                      touch: {
                        ...waiting,
                        order: noted === undefined ? kept : { ...kept, extra: noted },
                      },
                    },
                  ]
                : []),
            ],
            [day],
            link ? [madeOn(link.id)!] : [],
          );
          enter('order.fields', id, found.record, next);
          return {
            kind: 'done',
            doc: {
              ...docs.get(id)!,
              request: (rewritten && docs.get(waiting.id)) || null,
            } as never,
          };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    markOrderUrgent: (id, request: UrgentOrderRequest) =>
      call<OrderResult>(
        'markOrderUrgent',
        () => {
          if (!urgentOrderRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          const link = found.record.request;
          const live = link ? requestAt(link.id).record : undefined;
          // finished as it is shown: a conflict, as the BFF has it
          if (!orderOpen(asShown(found.record, live))) return metIn(list, id);
          const flagged = <R extends { urgent?: true }>(record: R): R => {
            const { urgent: _was, ...rest } = record;
            return (request.urgent ? { ...rest, urgent: true } : rest) as R;
          };
          const next = flagged(found.record);
          // over a version that moved: one already as asked is answered as it stands, any other is a conflict
          if (found.v !== request.version) {
            return (next.urgent ?? false) === (found.record.urgent ?? false)
              ? { kind: 'done', doc: { ...standing(list, id), request: null } }
              : metIn(list, id);
          }
          const waiting = live?.state === 'waiting' ? live : undefined;
          const { docs } = flowing(
            [
              { kind: 'order', id, touch: next },
              ...(waiting
                ? [
                    {
                      kind: 'request' as const,
                      id: waiting.id,
                      touch: { ...waiting, order: flagged(waiting.order) },
                    },
                  ]
                : []),
            ],
            [day],
            link ? [madeOn(link.id)!] : [],
          );
          enter('order.urgent', id, found.record, next);
          return {
            kind: 'done',
            doc: { ...docs.get(id)!, request: (waiting && docs.get(waiting.id)) ?? null } as never,
          };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    addOrderMemo: (id, request: MemoRequest) =>
      call<OrderResult>('addOrderMemo', () => {
        if (!memoRequestSchema.safeParse(request).success) throw new ApiError(400);
        const day = dayOfOrder(id);
        const list = ordersAt(day);
        const found = orderAt(day, id);
        const memos = found.memos ?? [];
        // a press again of the same memo is answered as it stands
        if (memos.some((one) => one.id === request.id)) {
          return { kind: 'done', doc: { ...standing(list, id), request: null } };
        }
        if (!keepsMemos(config)) throw new ApiError(400, true, null, MEMOS_OFF);
        if (memos.length >= MEMOS_MAX) throw new ApiError(400, true, null, MEMOS_FULL);
        const memo = { id: request.id, at: stamp(), by: stockBy(), text: request.text.trim() };
        const copy = list.memos(id, [...memos, memo]);
        enter('order.memo', id, found.record, found.record);
        return { kind: 'done', doc: { ...structuredClone(list.at(id)!), copy, request: null } };
      }),

    deleteOrderMemo: (id, memoId: string) =>
      call<OrderResult>('deleteOrderMemo', () => {
        const day = dayOfOrder(id);
        const list = ordersAt(day);
        const found = orderAt(day, id);
        const memos = found.memos ?? [];
        const held = memos.find((one) => one.id === memoId);
        if (!held) return { kind: 'done', doc: { ...standing(list, id), request: null } };
        const { id: mine } = stockBy();
        if (held.by.id !== mine) throw new ApiError(403);
        if (!mayDelete(held, mine, stamp())) throw new ApiError(400, true, null, MEMO_LATE);
        const copy = list.memos(
          id,
          memos.filter((one) => one !== held),
        );
        enter('order.memoDelete', id, found.record, found.record);
        return { kind: 'done', doc: { ...structuredClone(list.at(id)!), copy, request: null } };
      }),

    recordPayment: (id, request: PaymentRequest) =>
      call<OrderResult>(
        'recordPayment',
        () => {
          if (!paymentRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          // a press again of the same payment is answered as it stands
          if ((found.record.payments ?? []).some((one) => one.id === request.id)) {
            return { kind: 'done', doc: { ...standing(list, id), request: null } };
          }
          const problem = paymentProblem(found.record, request, DEMO_TODAY);
          if (problem === 'not-open') return metIn(list, id);
          if (problem) throw new ApiError(400);
          const { id: paymentId, note, ...rest } = request;
          const next = withPayment(found.record, {
            ...rest,
            id: paymentId,
            by: stockBy(),
            at: correctedNow().at,
            ...(note === undefined ? {} : { note }),
          });
          const saved = putShared(list, next);
          enter('order.payment', id, found.record, next);
          return { kind: 'done', doc: { ...saved, request: null } };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    sendOrderOutside: (id, request: OutsideOrderRequest) =>
      call<OrderResult>(
        'sendOrderOutside',
        () => {
          if (!outsideOrderRequestSchema.safeParse(request).success) throw new ApiError(400);
          mustPass({ press: 'outside', how: request.outside.how }, id, request.version);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          // over a version that moved: one already as asked is answered as it stands, any other is a conflict
          if (found.v !== request.version) {
            return sameValue(found.record.outside, request.outside)
              ? { kind: 'done', doc: { ...standing(list, id), request: null } }
              : metIn(list, id);
          }
          if (!goesOutsideNow(flowOf(DEMO_CODE), found.record)) return metIn(list, id);
          const { dropped: _dropped, ...rest } = found.record;
          const next: Order = { ...rest, outside: request.outside };
          const sentAt = outsideSentAt(flowOf(DEMO_CODE));
          const { docs, moved, passed } = flowing(
            [
              request.outside.how === 'counter'
                ? { kind: 'order', id, button: 'fulfil', next }
                : {
                    kind: 'order',
                    id,
                    button: 'send',
                    next,
                    ...(sentAt === undefined ? {} : { status: sentAt }),
                  },
            ],
            [day],
            [],
          );
          enter('order.outside', id, found.record, docs.get(id)!.record, flowed({ moved, passed }));
          return { kind: 'done', doc: { ...docs.get(id)!, request: null } as never };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    cancelPayment: (id, paymentId: string, request: CancelPaymentRequest) =>
      call<OrderResult>(
        'cancelPayment',
        () => {
          if (!cancelPaymentRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          const held = (found.record.payments ?? []).find((one) => one.id === paymentId);
          if (!held) throw notFound();
          if (held.cancelled)
            return { kind: 'done', doc: { ...standing(list, id), request: null } };
          const next = withPaymentCancelled(found.record, paymentId, {
            at: correctedNow().at,
            by: stockBy(),
            ...(request.reason === undefined ? {} : { reason: request.reason }),
          });
          const saved = putShared(list, next);
          enter('order.paymentCancel', id, found.record, next);
          return { kind: 'done', doc: { ...saved, request: null } };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    mendCarrier: (id, request: MendCarrierRequest) =>
      call<OrderResult>(
        'mendCarrier',
        () => {
          if (!mendCarrierRequestSchema.safeParse(request).success) throw new ApiError(400);
          mustPass({ press: 'outside', how: 'carrier' }, id, request.version);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          // one that already stands as asked is answered as it stands, with nothing written
          if (sameValue(found.record.outside, request.outside)) {
            return { kind: 'done', doc: { ...standing(list, id), request: null } };
          }
          if (found.v !== request.version || !awaitsOutside(found.record)) return metIn(list, id);
          const next: Order = { ...found.record, outside: request.outside };
          const saved = putShared(list, next);
          enter('order.carrier', id, found.record, next);
          return { kind: 'done', doc: { ...saved, request: null } };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    outsideDelivered: (id, request: OutsideDoneRequest) =>
      call<OrderResult>(
        'outsideDelivered',
        () => {
          if (!outsideDoneRequestSchema.safeParse(request).success) throw new ApiError(400);
          mustPress({ press: 'outsideDone' });
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          // over a version that moved: one already delivered so is answered as it stands, any other is a conflict
          if (found.v !== request.version) {
            return found.record.state === 'fulfilled' && found.record.outside?.how === 'carrier'
              ? { kind: 'done', doc: { ...standing(list, id), request: null } }
              : metIn(list, id);
          }
          if (!awaitsOutside(found.record)) return metIn(list, id);
          const { docs, moved, passed } = flowing(
            [{ kind: 'order', id, button: 'fulfil', next: found.record }],
            [day],
            [],
          );
          enter(
            'order.outside-done',
            id,
            found.record,
            docs.get(id)!.record,
            flowed({ moved, passed }),
          );
          return { kind: 'done', doc: { ...docs.get(id)!, request: null } as never };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    markDelivered: (id, request: OfficeDeliveredRequest) =>
      call<OrderResult>(
        'markDelivered',
        () => {
          if (!officeDeliveredRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const found = orderAt(day, id);
          // who no list names is refused before anything is read
          mustPress({ press: 'delivered' });
          const link = found.record.request;
          if (!link) return metIn(ordersAt(day), id);
          const note = requestAt(link.id);
          const { state, day: noteDay, driver: carrier } = note.record;
          // a day closed for the driver is delivered by nobody
          if (state === 'waiting' && closedFor(noteDay, carrier.id)) {
            throw new ApiError(400, true, null, DAY_CLOSED);
          }
          // over a version that moved: a note already marked delivered so is answered as it stands, any other is a conflict
          if (found.v !== request.version) {
            return note.record.state === 'delivered' && note.record.markedBy !== undefined
              ? {
                  kind: 'done',
                  doc: {
                    ...standing(ordersAt(day), id),
                    request: standing(dayAt(madeOn(link.id)!), link.id),
                  },
                }
              : metIn(ordersAt(day), id);
          }
          if (!awaitsOffice(found.record) || note.record.state !== 'waiting') {
            return metIn(ordersAt(day), id);
          }
          const by = stockBy();
          const { docs, moved, passed } = flowing(
            [
              {
                kind: 'request',
                id: link.id,
                button: 'deliver',
                next: {
                  ...delivered(note.record),
                  markedBy: { id: by.id, name: by.name },
                },
              },
            ],
            [day],
            [madeOn(link.id)!],
          );
          enter(
            'order.delivered',
            id,
            null,
            { number: found.record.number, day },
            flowed({ moved, passed }),
          );
          return {
            kind: 'done',
            doc: {
              ...docs.get(id)!,
              request: docs.get(link.id)!,
            } as never,
          };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    returnOrder: (id, request: ReturnRequest) =>
      call<OrderResult>(
        'returnOrder',
        () => {
          if (!returnRequestSchema.safeParse(request).success) throw new ApiError(400);
          const day = dayOfOrder(id);
          const list = ordersAt(day);
          const found = orderAt(day, id);
          // the same return pressed again is answered as it stands
          if (
            request.id !== undefined &&
            found.record.returns?.some((one) => one.id === request.id)
          ) {
            return { kind: 'done', doc: { ...standing(list, id), request: null } };
          }
          if (found.v !== request.version || found.record.state !== 'fulfilled') {
            return metIn(list, id);
          }
          if (returnProblem(found.record, request.lines) !== null) throw new ApiError(400);
          const by = stockBy();
          const at = stockMinute();
          const next = withReturn(found.record, {
            ...(request.id !== undefined && { id: request.id }),
            at,
            by,
            lines: request.lines,
          });
          // only the good part of a product whose stock is kept goes back on the shelf
          const changes = request.lines.flatMap(({ productId, good }) =>
            stockKept(stockOn(config), {
              stocked: products.at(productId)?.record.stocked === true,
            }) && good > 0
              ? [
                  {
                    product: productId,
                    hand: thousandthsOf(good),
                    held: 0,
                    order: { id, number: next.number },
                  },
                ]
              : [],
          );
          if (changes.length > 0) {
            const after = stockAfter(stock.records(), changes);
            stock.put(after.stock);
            stockMoves.push({
              id: newFiledId('stockMoves', DEMO_TODAY, newId()),
              cause: { kind: 'return', id, number: next.number },
              by,
              at,
              from: null,
              to: null,
              items: after.items,
            });
          }
          const saved = putIn(list, next);
          enter('order.return', id, null, { number: next.number, day: next.day });
          return { kind: 'done', doc: { ...saved, request: null } };
        },
        () => metIn(ordersAt(dayOfOrder(id)), id),
      ),

    seenDelivery: (id, request: SeenRequest) =>
      call<DeliveryResult>(
        'seenDelivery',
        () => {
          const driver = mayDeliver();
          if (!seenRequestSchema.safeParse(request).success) throw new ApiError(400);
          const list = dayAt(madeOn(id)!);
          const found = requestAt(id);
          if (found.record.driver.id !== driver.id) throw new ApiError(403);
          const { corrected, ...rest } = found.record;
          if (found.v !== request.version) {
            if (corrected !== undefined) return metIn(list, id);
            return { kind: 'done', doc: { ...standing(list, id), order: null } };
          }
          const saved = putIn(list, rest);
          enter('delivery.seen', id, null, { number: rest.number, day: rest.day });
          return { kind: 'done', doc: { ...saved, order: null } };
        },
        () => metIn(dayAt(madeOn(id)!), id),
      ),

    moveDelivery: (id, request: MoveDeliveryRequest) =>
      call<DeliveryResult>(
        'moveDelivery',
        () => {
          if (!moveDeliveryRequestSchema.safeParse(request).success) throw new ApiError(400);
          const list = dayAt(madeOn(id)!);
          const found = requestAt(id);
          const { record } = found;
          if (record.state !== 'waiting') return metIn(list, id);
          if (!sendableOn(orderDayOf(record.order), madeOn(id)!, request.day))
            throw new ApiError(400);
          if (closedFor(request.day, record.driver.id)) {
            throw new ApiError(400, true, null, DAY_CLOSED);
          }
          // Over a version that moved: one already as this move leaves it is answered, any other is a conflict.
          if (found.v !== request.version) {
            if (record.day !== request.day) return metIn(list, id);
            return { kind: 'done', doc: { ...standing(list, id), order: null } };
          }
          // the driver reads that the day moved; a move to the day it has leaves it as it is
          const saved = putIn(
            list,
            record.day === request.day
              ? record
              : markedNote(
                  record,
                  { ...record, day: request.day },
                  correctedNow().at,
                  correctedNow().by,
                ),
          );
          enter(
            'delivery.day',
            id,
            { number: record.number, day: record.day },
            { number: record.number, day: request.day, driver: record.driver },
          );
          return { kind: 'done', doc: { ...saved, order: null } };
        },
        () => metIn(dayAt(madeOn(id)!), id),
      ),

    changeDriver: (id, request: ChangeDriverRequest) =>
      call<DeliveryResult>(
        'changeDriver',
        () => {
          if (!changeDriverRequestSchema.safeParse(request).success) throw new ApiError(400);
          mustChangeDriver();
          const list = dayAt(madeOn(id)!);
          const found = requestAt(id);
          const { record } = found;
          if (record.state !== 'waiting') return metIn(list, id);
          // the driver it has already is answered as it stands, whatever the version
          if (record.driver.id === request.driverId) {
            return { kind: 'done', doc: { ...standing(list, id), order: null } };
          }
          const driver = newDriver(request.driverId, record.day);
          if (found.v !== request.version) return metIn(list, id);
          const after = handedNote(record, driver);
          const saved = putIn(list, after);
          enter('delivery.driver', id, record, after);
          return { kind: 'done', doc: { ...saved, order: null } };
        },
        () => metIn(dayAt(madeOn(id)!), id),
      ),
    changeDayDriver: (day, request: ChangeDayDriverRequest) =>
      call<ChangeDayDriverReply>('changeDayDriver', () => {
        const asked = changeDayDriverRequestSchema.safeParse(request);
        if (!asked.success || !daySchema.safeParse(day).success) throw new ApiError(400);
        mustChangeDriver();
        const driver = newDriver(request.to, day);
        const moved: string[] = [];
        for (const id of request.notes) {
          const list = dayAt(madeOn(id)!);
          const record = list.at(id)?.record;
          if (record?.state !== 'waiting' || record.day !== day) continue;
          if (record.driver.id === request.driver) {
            const after = handedNote(record, driver);
            putIn(list, after);
            enter('delivery.driver', id, record, after);
          } else if (record.driver.id !== driver.id) continue;
          moved.push(id);
        }
        return { moved };
      }),

    saveDeliveryFields: (id, request: SaveDeliveryFieldsRequest) =>
      call<DeliveryResult>(
        'saveDeliveryFields',
        () => {
          if (!saveDeliveryFieldsRequestSchema.safeParse(request).success) throw new ApiError(400);
          const list = dayAt(madeOn(id)!);
          const found = requestAt(id);
          const { record } = found;
          if (record.state === 'cancelled') return metIn(list, id);
          // the values it holds already: answered as it stands, whatever the version
          if (sameValue(record.extra, request.extra)) {
            return { kind: 'done', doc: { ...standing(list, id), order: null } };
          }
          if (found.v !== request.version) return metIn(list, id);
          const saved = putIn(list, { ...record, extra: structuredClone(request.extra) });
          const entered = { number: record.number, day: record.day, driver: record.driver };
          enter('delivery.fields', id, entered, entered);
          return { kind: 'done', doc: { ...saved, order: null } };
        },
        () => metIn(dayAt(madeOn(id)!), id),
      ),

    setDriverNote: (id, request: DriverNoteRequest) =>
      call<DeliveryResult>(
        'setDriverNote',
        () => {
          const asked = driverNoteRequestSchema.safeParse(request);
          if (!asked.success) throw new ApiError(400);
          const list = dayAt(madeOn(id)!);
          const found = requestAt(id);
          const { record } = found;
          if (record.state !== 'waiting') return metIn(list, id);
          const next = driverNotedAs(record, asked.data.driverNote);
          // one that says it already is answered as it stands, whatever the version
          if (next === record) {
            return { kind: 'done', doc: { ...standing(list, id), order: null } };
          }
          if (found.v !== request.version) return metIn(list, id);
          const saved = putIn(list, next);
          const entered = { number: record.number, day: record.day, driver: record.driver };
          enter('delivery.driverNote', id, entered, entered);
          return { kind: 'done', doc: { ...saved, order: null } };
        },
        () => metIn(dayAt(madeOn(id)!), id),
      ),

    setPoint: (id, request: PointRequest) =>
      call<DeliveryResult>(
        'setPoint',
        () => {
          const asked = pointRequestSchema.safeParse(request);
          if (!asked.success) throw new ApiError(400);
          return stopSet('delivery.point', id, request.version, (record) =>
            pointedAs(record, asked.data.point),
          );
        },
        () => metIn(dayAt(madeOn(id)!), id),
      ),

    closeDay: (day, driverId, request) =>
      call<CloseDayResult>(
        'closeDay',
        () => closeDay(day, driverId, request),
        // The driver delivers what still waits before the close arrives, as the full run does it.
        () => {
          for (const one of dueOn(day)) {
            if (one.driver.id === driverId && one.state === 'waiting') {
              deliverRequest(one, DEMO_WALK_PROOF);
            }
          }
          return { kind: 'moved' };
        },
      ),

    saveEmployee: (id, request) =>
      call(
        'saveEmployee',
        () => {
          const { version: _version, ...body } = request;
          if (!saveEmployeeRequestSchema.omit({ version: true }).safeParse(body).success)
            throw new ApiError(400);
          if (request.personal !== undefined && !sees()) throw new ApiError(403);
          // Her code is her sign-in name: the root's alone to change, her own change included.
          if (ownerOn && id === OWNER_ID && request.code !== undefined && !isRoot()) {
            if (normaliseEmployeeCode(request.code) !== staff.at(OWNER_ID)?.record.code) {
              throw new ApiError(403);
            }
          }
          const { departmentId, positionId, permissions } = request;
          return changePerson('saved', 'employee.save', id, request.version, (found) => {
            // what the save keeps is written whole: an item it does not keep is gone
            const { shortName: _name, personal: _personal, ...base } = found;
            const kept = keptPerson(request, found, { setup: servedSetup(), sees: sees() });
            const moves = (sent: string | null | undefined, linked: { id: string } | null) =>
              sent !== undefined && sent !== (linked?.id ?? null);
            const layered =
              permissions !== undefined &&
              PERMISSIONS.some((right) => permissions[right] !== found.permissions[right]);
            // Whoever is not the root changes a person's details alone.
            if (
              !isRoot() &&
              (moves(departmentId, found.department) ||
                moves(positionId, found.position) ||
                layered)
            )
              throw new ApiError(403);
            return {
              ...base,
              code: request.code === undefined ? found.code : normaliseEmployeeCode(request.code),
              name: request.name,
              ...structuredClone(kept),
              ...(moves(departmentId, found.department)
                ? { department: linkOf(setup.departments, departmentId) }
                : {}),
              ...(moves(positionId, found.position)
                ? { position: linkOf(setup.positions, positionId) }
                : {}),
              ...(permissions ? { permissions: { ...permissions } } : {}),
            };
          });
        },
        // Someone saved first: their phone is stored before the conflict is answered, as the stack's
        // walk does it through the real API, so the page can say what they changed it to.
        () => {
          const found = person(id);
          const extra = { ...found.extra, phone: SOMEONE_FIRST_PHONE };
          changePerson('saved', 'employee.save', id, staff.at(id)!.v, (one) => ({ ...one, extra }));
          return metPerson(id);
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

    setEmail: (id, request) =>
      call(
        'setEmail',
        () => {
          if (!staffConfig(servedSetup()).fields.email) throw new ApiError(403);
          const email = request.email === null ? null : normaliseSignInName(request.email);
          if (staff.records().some((other) => other.id !== id && email && other.email === email)) {
            return { kind: 'taken' as const };
          }
          return changePerson(
            'set',
            'employee.email',
            id,
            request.version,
            ({ email: _was, ...found }) => (email === null ? found : { ...found, email }),
          );
        },
        () => metPerson(id),
      ),

    issueQr: (id) =>
      call('issueQr', () => {
        notTheOwner(id);
        person(id);
        if (!staffConfig(servedSetup()).fields.qr) throw new ApiError(403);
        // Counted, not random: the same walk shows the same link on every build, so an answer
        // given to the screen keeps holding.
        const secret = `fake-qr-minted-${++minted}`;
        const replaced = wasGiven(id);
        qrs.set(id, secret);
        invites.delete(id);
        enter('employee.qr', id);
        return {
          link: qrLink(DEMO_CODE, id, secret),
          expiresAt: Date.now() + QR_MINUTES * 60_000,
          ...(replaced ? { replaced: true as const } : {}),
        };
      }),

    issueInvite: (id) =>
      call('issueInvite', () => {
        notTheOwner(id);
        person(id);
        if (!staffConfig(servedSetup()).fields.qr) throw new ApiError(403);
        // Counted as the QR codes are, and replacing the person's last one-time sign-in.
        const secret = `fake-invite-minted-${++minted}`;
        const replaced = wasGiven(id);
        qrs.set(id, secret);
        invites.add(id);
        enter('employee.invite', id);
        return {
          link: inviteLink(DEMO_CODE, id, secret),
          expiresAt: Date.now() + INVITE_DAYS * 24 * 60 * 60_000,
          ...(replaced ? { replaced: true as const } : {}),
        };
      }),

    issueOwnQr: (current) =>
      call<OwnQrResult>(
        'issueOwnQr',
        () => {
          if (current === '') throw new ApiError(400);
          if (!staffConfig(servedSetup()).fields.qr) throw new ApiError(403);
          const secret = `fake-qr-minted-${++minted}`;
          const replaced = wasGiven(COMPANY_ID);
          qrs.set(COMPANY_ID, secret);
          ownAct('employee.qr', null);
          return {
            kind: 'issued' as const,
            reply: {
              link: qrLink(DEMO_CODE, COMPANY_ID, secret),
              expiresAt: Date.now() + QR_MINUTES * 60_000,
              ...(replaced ? { replaced: true as const } : {}),
            },
          };
        },
        undefined,
        () => ({ kind: 'wrong' as const }),
      ),

    signInQr: (id, secret) =>
      call('signInQr', () => {
        // A code under the company's id is the root's own: her account, no person asked for.
        if (id === COMPANY_ID) {
          if (!staffConfig(servedSetup()).fields.qr || qrs.get(id) !== secret) throw signedOut();
          qrs.delete(id);
          inUse.delete('fake.session');
          return { authId: 'fake.session', expiresAt: Date.now() + WEEK, user: rootView() };
        }
        const opened = staff.at(id)?.record;
        if (
          !staffConfig(servedSetup()).fields.qr ||
          !opened ||
          opened.archived ||
          qrs.get(id) !== secret
        ) {
          throw signedOut();
        }
        // Spent: a second opening finds nothing.
        qrs.delete(id);
        invites.delete(id);
        inUse.delete(`${STAFF_HANDLE}${opened.id}`);
        firstSignIn(opened);
        return {
          authId: `${STAFF_HANDLE}${opened.id}`,
          expiresAt: Date.now() + WEEK,
          user: staffUser(opened),
        };
      }),

    changePassword: (_current, password) =>
      call<ChangePasswordResult>(
        'changePassword',
        () => {
          const handle = device.authId();
          if (!handle) throw signedOut();
          if (!passwordIsValid(password)) throw new ApiError(400);
          // As the server: a person who holds no password has none to give as the current one.
          if (!passwordHeld(handle)) return { kind: 'wrong' as const };
          closeInviteOf(handle);
          passwordSetAt.set(handle, stamp());
          ownAct('employee.password');
          return {
            kind: 'changed' as const,
            session: { authId: handle, expiresAt: Date.now() + WEEK, user: signedInUser(handle) },
          };
        },
        undefined,
        () => ({ kind: 'wrong' as const }),
      ),

    // One's own photo: the signed-in person's record alone, whatever their rights.
    ownPhoto: () =>
      call('ownPhoto', () => {
        if (!device.authId()) throw signedOut();
        if (!staffConfig(servedSetup()).fields.avatar) throw new ApiError(403);
        const by = actor();
        return by ? photoNow(by.id) : { photo: null, version: '' };
      }),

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

    removePhoto: (id, version) =>
      call(
        'removePhoto',
        () => {
          person(id);
          if (!staffConfig(servedSetup()).fields.avatar) throw new ApiError(403);
          const held = photos.get(id);
          if (held && version !== `p${held.version}`) {
            return { kind: 'conflict' as const, current: photoNow(id) };
          }
          if (held) {
            photos.delete(id);
            enter('employee.photoRemove', id);
          }
          return { kind: 'saved' as const, reply: { photo: null, version: '' } };
        },
        () => ({ kind: 'conflict' as const, current: photoNow(id) }),
      ),

    archiveEmployee: (id, readAt) =>
      call(
        'archiveEmployee',
        () => {
          notTheOwner(id);
          const done = changePerson('archived', 'employee.archive', id, readAt, (found) => ({
            ...found,
            archived: true,
          }));
          if (done.kind === 'archived') closeInvite(id);
          return done;
        },
        () => metPerson(id),
      ),

    restoreEmployee: (id, readAt) =>
      call(
        'restoreEmployee',
        () => {
          const done = changePerson('restored', 'employee.restore', id, readAt, (found) => ({
            ...found,
            archived: false,
          }));
          if (done.kind === 'restored') closeInvite(id);
          return done;
        },
        () => metPerson(id),
      ),

    deleteEmployee: (id, readAt) =>
      call(
        'deleteEmployee',
        () => {
          notTheOwner(id);
          // No one there, or deleted before: the BFF answers a 404 marked `RECORD_DELETED` and the real client reads it as the same end.
          const there = staff.at(id)?.record;
          if (!there || isDeleted(there)) return { kind: 'deleted' as const, copy: null };
          const done = changePerson('deleted', 'employee.delete', id, readAt, (found) => ({
            ...found,
            archived: true,
            extra: { ...found.extra, [DELETED_KEY]: true },
          }));
          return done.kind === 'deleted' ? { kind: done.kind, copy: done.doc.copy } : done;
        },
        () => metPerson(id),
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
          const id = newId();
          team = [
            ...team,
            {
              id,
              name,
              state: 'invited',
              addedBy: me.name,
              addedByTerminal: false,
              addedAt: stamp(),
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
        ownerPhones.delete(code);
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
        const ownerPhone = ownerPhones.get(code);
        return {
          made: parsed.data.password === null ? MADE_PASSWORD : null,
          ...(ownerPhone === undefined ? {} : { ownerPhone }),
        };
      }),

    companiesOfPhone: (phone) =>
      call('companiesOfPhone', () => {
        if (!device.operatorAuthId()) throw signedOut();
        const digits = normalisePhone(phone);
        const companies = [...clients.values()]
          .filter((client) => ownerPhones.get(client.code) === digits)
          .map(({ code, name }) => ({ code, name }));
        return { companies, whole: true };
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

    makeClient: (code, name, _ownerName, box, file, ownerPhone) =>
      call(
        'makeClient',
        () => {
          if (clients.has(code)) return { kind: 'taken' as const };
          const read = file === undefined ? null : readCompanyFile(file);
          if (read?.kind === 'refused') throw new ApiError(400, true);
          if (box !== undefined && box !== HOME_BOX) boxOf.set(code, box);
          if (ownerPhone !== undefined) ownerPhones.set(code, normalisePhone(ownerPhone));
          clients.set(code, { code, name, madeAt: stamp(), link: clientLinkPath(code) });
          keepMethods(code, STARTING_SIGN_IN_METHODS);
          keepShown(code);
          keepStarting(code, name);
          if (read) keepFile(code, read.company);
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

/** The state of the first setup an address asks for: `open`, `off` or `begun`; none for any other word. */
const firstSetupOf = (raw: string | null) =>
  (['open', 'off', 'begun'] as const).find((state) => state === raw);

/** What the app is given on `?fake`: the fake, and a device kept in the tab's own storage, linked
 * to the demo company, so a fake sign-in never touches what the device keeps for the real app.
 * The tab remembers the switch once read, so a reload without `?fake` is still the fake; null when
 * the address names no `?fake` and the tab never did. `&presses` has a company that limits who presses some steps; `&no-staff` has the company with no person yet, `&empty` no customer, product or order yet; `&drift` has c-storage a build ahead of the others. */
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
      drift: params.has('drift'),
      noDrivers: params.has('no-drivers'),
      noStaff: params.has('no-staff'),
      empty: params.has('empty'),
      firstSetup: firstSetupOf(params.get('first-setup')),
      photoLost: params.has('photo-lost'),
      // the second company: its own statuses and the rule between an order and its delivery
      ...(params.has('own-statuses') ? { line: companyLineOf(params.get('own-statuses')) } : {}),
      // a company that limits who presses some steps
      ...(params.has('presses')
        ? { presses: DEMO_PRESSES }
        : params.get('own-statuses') === 'turns'
          ? { presses: DEMO_TURNS.presses }
          : {}),
      storage,
    }),
    device,
    passkeys: createFakePasskeys({ cue }),
    build: DEMO_SERVICES.build,
    /** The fake build's today is the data set's, so the week of orders is the week shown. */
    today: () => DEMO_TODAY,
  };
}
