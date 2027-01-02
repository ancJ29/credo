import {
  type AddCustomerRequest,
  type FirstSaveOrderRequest,
  type ImportPersonRow,
  type AddProductRequest,
  type ImportCustomerRow,
  type ImportProductRow,
  type AddEmployeeReply,
  addEmployeeReplySchema,
  type AddEmployeeRequest,
  type AddOperatorReply,
  addOperatorReplySchema,
  type AddOperatorRequest,
  type DeleteClientReply,
  type MoveClientReply,
  type MoveClientRequest,
  type DeleteClientRequest,
  type DeleteOperatorRequest,
  type OperatorLinkReply,
  operatorLinkReplySchema,
  type OperatorLinkRequest,
  operatorRoutes,
  AUTH_HEADER,
  type BoxItem,
  boxesReplySchema,
  type ClientListItem,
  clientListReplySchema,
  CLIENT_HEADER,
  type ConfigDoc,
  configDocSchema,
  type PictureKind,
  type CopyName,
  type CopyMoved,
  COPIES_ROUTE,
  type CopiesReply,
  copiesReplySchema,
  type CopiesRequest,
  type UserView,
  HELD_COPIES_MAX,
  type HeldCopies,
  deletedRecordSchema,
  savedCustomerSchema,
  savedProductSchema,
  type CustomerDoc,
  customerDocSchema,
  type CustomerLinkReply,
  customerLinkReplySchema,
  type TrackedReply,
  trackedReplySchema,
  type CustomersCopy,
  type ListFieldsCopy,
  listFieldsCopySchema,
  type DocumentSetupDoc,
  type DocumentSetupKind,
  documentSetupDocSchema,
  type ListSetupDoc,
  listSetupDocSchema,
  type SaveListSetupRequest,
  customersCopySchema,
  customerRoutes,
  type DeliverSentRequest,
  type DeliveryDoc,
  dayCopy,
  type ClosedDaysCopy,
  closedDaysCopySchema,
  type DeliveriesCopy,
  deliveriesCopySchema,
  deliveryDocSchema,
  savedDeliverySchema,
  deliveryRoutes,
  type CancelRequest,
  type ChangeDayDriverReply,
  changeDayDriverReplySchema,
  type ChangeDayDriverRequest,
  type ChangeDriverRequest,
  type ReopenOrderRequest,
  type FailDeliveryRequest,
  type ReceivedBackRequest,
  type CorrectOrderRequest,
  type CountOrderRequest,
  type AnswerShortRequest,
  type SeenRequest,
  type UrgentOrderRequest,
  type PaymentRequest,
  type CancelPaymentRequest,
  type OutsideOrderRequest,
  type MemoRequest,
  type MendCarrierRequest,
  type OfficeDeliveredRequest,
  type OutsideDoneRequest,
  type ReturnRequest,
  type MoveDeliveryRequest,
  type DriverNoteRequest,
  type PointRequest,
  type MoveStatusRequest,
  type CloseDayRequest,
  type CreateClientReply,
  createClientReplySchema,
  DEVICE_HEADER,
  PAGE_BEHIND,
  PAGE_FORMS_HEADER,
  pageForms,
  type EmployeeDoc,
  employeeDocSchema,
  RECORD_DELETED,
  employeeRoutes,
  IMPORT_ROUTE,
  type ImportCustomersReply,
  importCustomersReplySchema,
  type ImportEmployeesReply,
  importEmployeesReplySchema,
  firstSetupQuietRoute,
  type FirstSetupQuiet,
  type FirstSetupReply,
  type FirstSetupRequest,
  firstSetupReplySchema,
  nameStaffReplySchema,
  type NameStaffReply,
  STAFF_NAMES_ROUTE,
  type ImportProductsReply,
  importProductsReplySchema,
  listImportRoute,
  meReplySchema,
  type MeReply,
  type OrderDoc,
  orderDocSchema,
  type OrdersCopy,
  ordersCopySchema,
  orderRoutes,
  type IssueQrReply,
  issueQrReplySchema,
  OWN_QR_OFF,
  type JoinOptionsReply,
  joinOptionsReplySchema,
  type JoinRequest,
  type DeliveryPhotoReply,
  deliveryPhotoReplySchema,
  photoAddressReplySchema,
  messagePhotosReplySchema,
  type MessagePhotosReply,
  type OrderPhotoAddressRequest,
  type PhotoAddressRequest,
  type PhotoSentRequest,
  photoAddressRequestOf,
  type PhotoReply,
  photoReplySchema,
  type ProductDoc,
  productDocSchema,
  productRoutes,
  type CountRequest,
  type ReceiveRequest,
  type StockFigures,
  stockFiguresSchema,
  type StockReply,
  stockReplySchema,
  type OrderRoundRequest,
  roundRoutes,
  type RoundsCopy,
  roundsCopySchema,
  type OperatorMeReply,
  type OperatorItem,
  operatorListReplySchema,
  operatorMeReplySchema,
  type OperatorSessionReply,
  operatorSessionReplySchema,
  bffErrorSchema,
  NO_RENEW_QUERY,
  type OptionsReply,
  optionsReplySchema,
  signInMethodsReplySchema,
  type SignInMethodsReply,
  type ConfirmAct,
  type Confirmation,
  type PasskeyAddRequest,
  type PasskeyItem,
  passkeyListReplySchema,
  type OwnPasskeyAddRequest,
  ownPasskeyListReplySchema,
  type OwnPasskeyRemovedReply,
  type OrderHistoryReply,
  orderHistoryReplySchema,
  type OwnActsReply,
  type OwnPasswordReply,
  ownPasswordReplySchema,
  ownActsReplySchema,
  type OwnHistoryReply,
  ownHistoryReplySchema,
  type PersonHistoryReply,
  personHistoryReplySchema,
  personPasskeysReplySchema,
  ownPasskeyRemovedReplySchema,
  type PasskeySignInRequest,
  passkeyRoutes,
  type RootPasswordReply,
  rootPasswordReplySchema,
  clientDeleteRoute,
  moveClientReplySchema,
  moveClientRoute,
  deleteClientReplySchema,
  rootPasswordRoute,
  ownerPhoneReplySchema,
  type OwnerPhoneReply,
  type SetRootPasswordRequest,
  clientFlowReplySchema,
  type PressesDoc,
  type ClientPressesDoc,
  clientPressesDocSchema,
  type SaveClientPressesRequest,
  pressesDocSchema,
  type SavePressesRequest,
  clientFlowRoute,
  clientPressesRoute,
  type ClientFlowReply,
  clientSettingsShownReplySchema,
  clientSettingsShownRoute,
  type ClientSettingsShownReply,
  type SaveClientFlowRequest,
  type SaveClientSettingsShownRequest,
  clientSignInMethodsReplySchema,
  clientPictureRoute,
  clientSettingsRoute,
  clientSignInMethodsRoute,
  type ClientSignInMethodsReply,
  type SaveClientSignInMethodsRequest,
  clientStaffSetupReplySchema,
  clientCustomerSetupRoute,
  clientDeliverySetupRoute,
  clientOrderSetupRoute,
  clientProductSetupRoute,
  clientOrderFieldsRoute,
  clientDeliveryFieldsRoute,
  type SaveDeliveryFieldsRequest,
  type SaveOrderFieldsRequest,
  type SetupList,
  clientStaffSetupRoute,
  clientStaffSwitchesRoute,
  type ClientStaffSetupReply,
  type SaveConfigRequest,
  type SaveStaffSwitchesRequest,
  type StaffSwitchesReply,
  staffSwitchesReplySchema,
  type Reconciliation,
  reconciliationRoutes,
  closedDaySchema,
  CALL_WAIT_MS,
  ROUTES,
  type SaveCustomerRequest,
  type SavedEmployee,
  savedEmployeeSchema,
  type SaveEmployeeRequest,
  type SaveProductRequest,
  type SavedDelivery,
  type SavedOrder,
  savedOrderSchema,
  type SaveOrderRequest,
  type SendOrderRequest,
  type ConfirmAloneRequest,
  type SavePhotoRequest,
  type SaveStaffSetupRequest,
  type ServicesReply,
  servicesReplySchema,
  type SessionReply,
  sessionReplySchema,
  type SetEmailRequest,
  type SignUpRequest,
  signUpApprovedReplySchema,
  signUpListReplySchema,
  type WaitingSignUp,
  signUpReplySchema,
  signUpRoutes,
  signInRoutes,
  type SetPasswordReply,
  setPasswordReplySchema,
  type StaffSetupDoc,
  type ProductsCopy,
  productsCopySchema,
  type StockCopy,
  stockCopySchema,
  type StaffCopy,
  type SchemaOf,
  staffCopySchema,
  storedOf,
  staffSetupDocSchema,
  type TenantConfig,
  waitReplySchema,
} from '@credo/shared';

/** A call that did not give the answer its route promises. `status` is the HTTP status, or null
 * when no answer came or it was not the shape promised. Only a 401 means "signed out". */
export class ApiError extends Error {
  /** `bff` is set where the answer came in the BFF's own error shape: the BFF answered, and the
   * status is its. A 503 of that shape is c-storage silent; the same status of any other shape
   * (the edge's own error) or no answer at all is the BFF not answering. */
  constructor(
    readonly status: number | null,
    readonly bff = false,
    /** The seconds a 429 in the back end's wait shape asks to wait; null for every other answer. */
    readonly waitSeconds: number | null = null,
    /** What a refusal of the BFF's own shape marks in its `details`, as `SIGN_UP_WAITING` marks a company that waits for approval and `LIST_FULL` a list that takes no more; null for none. */
    readonly detail: string | null = null,
  ) {
    super(status === null ? 'no usable answer' : `answered ${status}`);
    this.name = 'ApiError';
  }
}

/** The hop a failure of the BFF's own calls names, since the session lives in c-storage: the BFF
 * answered and its storage did not (`storage`), or the BFF itself did not (`bff`). */
export type Hop = 'storage' | 'bff';

export function hopOf(error: unknown): Hop {
  return error instanceof ApiError && error.bff && error.status === 503 ? 'storage' : 'bff';
}

/** The one thing a reply is checked with: any zod schema fits. */
type Schema<T> = SchemaOf<T>;

export type SaveResult = { kind: 'saved'; doc: ConfigDoc } | { kind: 'conflict' };

/** A picture saved, with the settings' doc as it stands, or a moved tag, which is a result: the doc
 * as it now stands, none if it is gone. */
export type PictureResult =
  { kind: 'saved'; doc: ConfigDoc } | { kind: 'conflict'; doc: ConfigDoc | null };

/** A client made, or the code was already taken: the answer 409 is not an error to the form. */
export type MakeResult = { kind: 'made'; client: CreateClientReply } | { kind: 'taken' };

/** An operator added, with the join link to send, or the name was already there: a 409 is a result. */
export type AddOperatorResult = ({ kind: 'made' } & AddOperatorReply) | { kind: 'taken' };

/** A passkey removed, with those left, or it was the operator's last: a 409 is a result. */
export type RemovePasskeyResult = { kind: 'removed'; passkeys: PasskeyItem[] } | { kind: 'last' };

/** A person added, or the code was already taken: the answer 409 is not an error to the form. */
export type AddResult =
  | { kind: 'added'; reply: AddEmployeeReply }
  /** The id sent was a person already added, with other content: the page opens what was saved. */
  | { kind: 'already'; current: EmployeeDoc }
  | { kind: 'taken' };

/** A person as the add form gives them: a code left out asks for the next number. */
export type NewPerson = Omit<AddEmployeeRequest, 'code'> & { code?: string };

/** An email given or removed, or one already signing someone in, or the version moved. */
export type SetEmailResult =
  { kind: 'set'; doc: SavedEmployee } | { kind: 'taken' } | Moved<EmployeeDoc>;

/** A waiting company made, with the path it signs in at and the first password the server made for its owner (null from an older BFF, which kept her own); or its address made meanwhile. */
export type ApproveSignUpResult =
  { kind: 'approved'; link: string; password: string | null } | { kind: 'taken' };

/** A company's sign-up sent, with the address its name made; or every address its name makes taken. */
export type SignUpResult = { kind: 'sent'; code: string } | { kind: 'taken' };

/** One's own password changed, with the session that replaces every other; or the current one wrong. */
export type ChangePasswordResult =
  | { kind: 'changed'; session: SessionReply }
  | { kind: 'wrong' }
  | { kind: 'wait'; seconds: number };

/** The options one's own passkey is made with, the current password wrong, or too many wrong tries. */
export type OwnPasskeyOptionsResult =
  { kind: 'options'; reply: OptionsReply } | { kind: 'wrong' } | { kind: 'wait'; seconds: number };

/** One's own QR code issued, the current password wrong, or too many wrong tries. */
export type OwnQrResult =
  { kind: 'issued'; reply: IssueQrReply } | { kind: 'wrong' } | { kind: 'wait'; seconds: number };

/** A photo saved, or the version moved: a conflict carries the photo as it is now, when the answer held one the shared schema reads. */
export type SavePhotoResult =
  { kind: 'saved'; reply: PhotoReply } | { kind: 'conflict'; current: PhotoReply | null };

/** An order saved, sent, confirmed or cancelled, or the version moved (or a step its state does not
 * allow): a conflict is a result, carrying the order as it is now. */
export type OrderResult = { kind: 'done'; doc: SavedOrder } | Moved<OrderDoc>;
/** The answer of an act whose right does not bring the orders with it: no order for who is not sent them. */
export type OrderActResult = { kind: 'done'; doc: SavedOrder | null } | Moved<OrderDoc>;
/** A request cancelled or delivered, or the version moved (or a step its state does not allow). */
export type DeliveryResult = { kind: 'done'; doc: SavedDelivery } | Moved<DeliveryDoc>;

/** An address to send a delivery's photo to, or the request no longer waiting (a 409), as it is now. */
export type PhotoAddressResult = { kind: 'address'; url: string } | Moved<DeliveryDoc>;
/** An address to send an order's photo to, or the word that it arrived already. */
export type OrderPhotoAddressResult = { kind: 'address'; url: string } | { kind: 'arrived' };
/** How long the picture's one try to its address may take at least, in milliseconds. */
const PHOTO_SEND_MS = 20_000;
/** The slowest line a picture is still given the time for, in bytes a millisecond: a larger one is given longer. */
const PHOTO_BYTES_PER_MS = 10;
/** A driver's day closed, or the day moved under the page (another set of requests, or closed
 * already): a 409 is a result, and the page reads the day again. */
export type CloseDayResult = { kind: 'closed'; reconciliation: Reconciliation } | { kind: 'moved' };

/** A day's order written, or refused over another written since: the screen reads the copy `rounds` again. */
export type RoundResult = { kind: 'done' } | { kind: 'conflict' };

/** A count made, with the product's stock as it now stands, or the figures it met (the version moved): a conflict is a result. */
export type CountResult =
  { kind: 'counted'; reply: StockReply } | { kind: 'moved'; current: StockFigures };

/** Goods received, with the product's stock as it now stands, or the figures it met (the version moved): a conflict is a result. */
export type ReceiveResult =
  { kind: 'received'; reply: StockReply } | { kind: 'moved'; current: StockFigures };

/** A staff setup or a person saved, or the version moved: a conflict is a result, not an error. */
export type SaveStaffSetupResult = { kind: 'saved'; doc: StaffSetupDoc } | { kind: 'conflict' };
/** A client's staff setup saved by the operator, or the version moved: a conflict is a result, and the page reads the setup anew. */
export type SaveClientStaffSetupResult =
  { kind: 'saved'; doc: ClientStaffSetupReply } | { kind: 'conflict' };
/** A list's own fields saved: the setup as stored, or that the page's version was no longer the stored one. */
export type SaveListSetupResult = { kind: 'saved'; doc: ListSetupDoc } | { kind: 'conflict' };
/** The code format of orders or of delivery requests saved, or the version moved. */
export type SaveDocumentSetupResult =
  { kind: 'saved'; doc: DocumentSetupDoc } | { kind: 'conflict' };

/** The kinds of transaction that have own fields. */
export type FieldsKind = Extract<SetupList, DocumentSetupKind>;
/** The root's route of a kind's own fields, and the operator's over a client's. */
const DOCUMENT_FIELDS_ROUTE = {
  orders: ROUTES.orderFields,
  deliveries: ROUTES.deliveryFields,
} as const satisfies Record<FieldsKind, string>;
const CLIENT_DOCUMENT_FIELDS_ROUTE = {
  orders: clientOrderFieldsRoute,
  deliveries: clientDeliveryFieldsRoute,
} as const satisfies Record<FieldsKind, (code: string) => string>;

/** The root's route of a kind's code format. */
const DOCUMENT_SETUP_ROUTE = {
  orders: ROUTES.orderSetup,
  deliveries: ROUTES.deliverySetup,
} as const satisfies Record<DocumentSetupKind, string>;
/** The operator's route of a client's kind's code format. */
const CLIENT_DOCUMENT_SETUP_ROUTE = {
  orders: clientOrderSetupRoute,
  deliveries: clientDeliverySetupRoute,
} as const satisfies Record<DocumentSetupKind, (code: string) => string>;
/** A company's staff switches saved by the operator, or the tag moved: a conflict is a result and
 * holds the switches as they are now. */
export type SaveStaffSwitchesResult =
  { kind: 'saved'; doc: StaffSwitchesReply } | { kind: 'conflict'; current: StaffSwitchesReply };
/** A client's settings saved by the operator from a file, or the version moved: a conflict is a
 * result and holds the settings as they are now. */
export type SaveClientSettingsResult =
  { kind: 'saved'; doc: ConfigDoc } | { kind: 'conflict'; current: ConfigDoc };
/** A company's sign-in methods saved by the operator, or the tag moved: a conflict is a result and
 * holds the methods as they are now. */
export type SaveClientSignInMethodsResult =
  | { kind: 'saved'; doc: ClientSignInMethodsReply }
  | { kind: 'conflict'; current: ClientSignInMethodsReply };
/** The groups a company is shown, saved by the operator, or the tag moved: a conflict is a result and
 * holds the groups as they are now. */
export type SaveSettingsShownResult =
  | { kind: 'saved'; doc: ClientSettingsShownReply }
  | { kind: 'conflict'; current: ClientSettingsShownReply };
/** A company's statuses and rules saved by the operator, or the tag moved: a conflict is a result and
 * holds the config as it is now. */
export type SaveFlowResult =
  { kind: 'saved'; doc: ClientFlowReply } | { kind: 'conflict'; current: ClientFlowReply };
export type SavePressesResult =
  { kind: 'saved'; doc: PressesDoc } | { kind: 'conflict'; current: PressesDoc };
export type SaveClientPressesResult =
  { kind: 'saved'; doc: ClientPressesDoc } | { kind: 'conflict'; current: ClientPressesDoc };
/** A customer or a product as a write left it, with how the write moved its list: what the list's copy
 * here takes. */
type Written<Doc> = { doc: Doc; copy: CopyMoved };
/** A write over a version that has moved: a result, not an error, with the record as it is now. */
type Moved<Doc> = { kind: 'conflict'; current: Doc };
export type RecordSaved<Doc> = { kind: 'saved' } & Written<Doc>;
export type SaveRecordResult<Doc> = RecordSaved<Doc> | Moved<Doc>;
/** A record added, or its code is already in the list: a result, not an error. `already`: the id sent was
 * a record added by an earlier press, with other content than this press sent; it is as it was saved. */
export type AddRecordResult<Doc> =
  ({ kind: 'added' } & Written<Doc>) | { kind: 'already'; current: Doc } | { kind: 'taken' };
/** An order's first save, or the id sent was an order saved by an earlier press with other content. */
export type CreateOrderResult =
  { kind: 'done'; doc: SavedOrder } | { kind: 'already'; current: OrderDoc };
/** A record deleted; one someone deleted first is the same end, and says nothing of its list. */
export type DeleteRecordResult<Doc> = { kind: 'deleted'; copy: CopyMoved | null } | Moved<Doc>;
export type SaveEmployeeResult = { kind: 'saved'; doc: SavedEmployee } | Moved<EmployeeDoc>;
export type ArchiveResult = { kind: 'archived'; doc: SavedEmployee } | Moved<EmployeeDoc>;
export type RestoreResult = { kind: 'restored'; doc: SavedEmployee } | Moved<EmployeeDoc>;
/** What a services check gives the page: the BFF's answer with the two times the page shows. The
 * BFF's is the round trip of the call, timed here; c-storage's is the BFF's own read of it. */
export type ServicesCheck = ServicesReply & { bffMs: number; checkedAt: number };

/** What a copy asked for is answered: it whole with its version now, or nothing where it stands as held. */
type CopyAnswer = CopiesReply['moved'][CopyName];
/** What the app's own ask brought: the copies that moved, and who the person is now. `missed` names those
 * the BFF could not read, and those no answer came for where a later call of it failed, with why; any other
 * that did not move stands. */
export type CopiesChecked = Pick<CopiesReply, 'moved' | 'user' | 'build'> & {
  missed?: { names: CopyName[]; error: Error } | undefined;
};
/** A copy asked for and not answered yet, with the version held, null for none. */
function wantedCopy(version: string | null) {
  let settle!: (answer: CopyAnswer) => void;
  let fail!: (error: unknown) => void;
  const answered = new Promise<CopyAnswer>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  return { version, answered, settle, fail };
}
/** How long the first read of a copy waits for others to go with, in milliseconds. */
const GATHER_MS = 20;

/** A call of the customer's page: the company its address names and, for their orders, the link's own handle. */
type LinkCall = { code: string; handle?: string };

type Options = {
  /** The device id now held, read at each call (as the handle and the client's code are): two tabs that minted at once then both send the id the storage holds last. */
  deviceId: () => string;
  /** The client this device is linked to, or null. Sent on every call of a client's. */
  clientCode: () => string | null;
  /** The client's session handle now held, or null. */
  authId: () => string | null;
  /** The operator's own handle now held, or null. */
  operatorAuthId: () => string | null;
  fetch?: typeof fetch;
  /** The clock a services check is timed and stamped with. */
  now?: () => number;
};

/** The BFF's routes as the UI calls them. A client's calls carry its code and its handle; the
 * operator's carry the operator's handle and no code, since its routes never read one. */
export function createApi({
  deviceId,
  clientCode,
  authId,
  operatorAuthId,
  fetch: call = fetch,
  now = Date.now,
}: Options) {
  async function send(
    method: string,
    path: string,
    body?: unknown,
    // `LinkCall`: a customer's page, which sends the address's company and link and nothing the device holds.
    as: 'client' | 'operator' | LinkCall = 'client',
  ) {
    const text = body === undefined ? undefined : JSON.stringify(body);
    const linked = typeof as === 'object' ? as : null;
    const code = linked ? linked.code : as === 'client' ? clientCode() : null;
    const handle = linked ? linked.handle : as === 'client' ? authId() : operatorAuthId();
    const headers: Record<string, string> = {
      ...(linked ? {} : { [DEVICE_HEADER]: deviceId() }),
      ...(code ? { [CLIENT_HEADER]: code, [PAGE_FORMS_HEADER]: pageForms() } : {}),
      ...(handle ? { [AUTH_HEADER]: handle } : {}),
      ...(text === undefined ? {} : { 'content-type': 'application/json' }),
    };
    let response: Response;
    try {
      response = await call(path, {
        method,
        headers,
        body: text ?? null,
        // Past it the call reads as no answer, so a screen shows "failed, try again" and never a spinner for as long as the network holds the call.
        signal: AbortSignal.timeout(CALL_WAIT_MS),
      });
    } catch {
      throw new ApiError(null);
    }
    // A page older than the back end's forms: the one answer every call of the page reads the same way.
    if (response.status === 412 && (await detailOf(response.clone())) === PAGE_BEHIND) {
      throw new ApiError(412, true, null, PAGE_BEHIND);
    }
    return response;
  }

  /** A refusal of the calls whose failure names a hop: it keeps whether the BFF's own error shape
   * came back. */
  async function refused(response: Response) {
    const body: unknown = await response.json().catch(() => null);
    return new ApiError(response.status, bffErrorSchema.safeParse(body).success);
  }

  /** What a refusal of the BFF's own shape marks in its `details`, or null for none. */
  async function detailOf(response: Response) {
    const body = (await response.json().catch(() => null)) as { details?: unknown } | null;
    return typeof body?.details === 'string' ? body.details : null;
  }

  /** A failed add or a draft's failed write, what the BFF marked kept on the error: the page can then say
   * that the list is full, or which customer or product is gone. */
  async function marked(response: Response) {
    return new ApiError(response.status, false, null, await detailOf(response));
  }

  /** A 429 as the back end shapes it: the wait it asks, or null for any other answer. */
  async function waitOf(response: Response) {
    const parsed = waitReplySchema.safeParse(await response.json().catch(() => null));
    return parsed.success ? parsed.data.waitSeconds : null;
  }

  /** An answer, read as it came: by `storedOf`, so a field more, a new right or a new state of a newer back end
   * reads whole. The back end holds what an answer must not carry; a page draws only the names it has words for. */
  async function read<T>(response: Response, schema: Schema<T>) {
    const parsed = storedOf(schema).safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ApiError(null);
    return parsed.data;
  }

  /** Every copy of `held` asked for, as many a call as one may name; those an answer had no room for are
   * asked for again at once, before the rest. `take` is handed each answer with the copies it is of. */
  async function askCopies(
    held: HeldCopies,
    own: Pick<CopiesRequest, 'renew'>,
    take: (names: CopyName[], reply: CopiesReply) => void,
  ) {
    let names = Object.keys(held) as CopyName[];
    while (names.length > 0) {
      const asked = names.slice(0, HELD_COPIES_MAX);
      const response = await send('POST', COPIES_ROUTE, {
        held: Object.fromEntries(asked.map((name) => [name, held[name]])),
        ...own,
      });
      if (!response.ok) throw new ApiError(response.status);
      const reply = await read(response, copiesReplySchema);
      // One that answers none of them would have them asked for for ever.
      if (reply.left.length === asked.length) throw new ApiError(null);
      take(
        asked.filter((name) => !reply.left.includes(name)),
        reply,
      );
      names = [...reply.left, ...names.slice(HELD_COPIES_MAX)];
    }
  }

  /** The copies asked for and not sent yet: what a page opens on goes in one call, though it asks copy by
   * copy and the browser's own store answers for each a moment apart. */
  let gathered = new Map<CopyName, ReturnType<typeof wantedCopy>>();

  /** One copy, read in the call that gathers it. One asked for twice in a gather, at two versions, is
   * asked for whole, which answers both. */
  async function copyOf<T>(name: CopyName, held: string, schema: Schema<T>): Promise<T> {
    if (gathered.size === 0) setTimeout(() => void sendGathered(), GATHER_MS);
    const version = held === '' ? null : held;
    const wanted = gathered.get(name) ?? wantedCopy(version);
    if (wanted.version !== version) wanted.version = null;
    gathered.set(name, wanted);
    const moved = await wanted.answered;
    const reply = storedOf(schema).safeParse(
      moved ? { changed: true, ...moved } : { changed: false, version: held },
    );
    if (!reply.success) throw new ApiError(null);
    return reply.data;
  }

  async function sendGathered() {
    const all = gathered;
    gathered = new Map();
    const held = Object.fromEntries([...all].map(([name, { version }]) => [name, version]));
    try {
      await askCopies(held, {}, (names, { moved, failed }) => {
        for (const name of names) {
          if (failed.includes(name)) all.get(name)!.fail(new ApiError(null));
          else all.get(name)!.settle(moved[name]);
        }
      });
    } catch (error) {
      // Those an earlier answer settled stay as they are.
      for (const { fail } of all.values()) fail(error);
    }
  }

  /** The record a 409 carries as it is now, or null when the answer holds none the schema reads. */
  async function currentOf<T>(response: Response, schema: Schema<T>) {
    const body = (await response.json().catch(() => null)) as { current?: unknown } | null;
    const current = storedOf(schema).safeParse(body?.current);
    return current.success ? current.data : null;
  }

  /** A write over a version that has moved, read from its 409. */
  async function movedOf<Doc>(response: Response, schema: Schema<Doc>): Promise<Moved<Doc>> {
    // A 409 that carries no record refuses what was asked (a rule of the company's), with what it marked.
    const refusal = response.clone();
    const current = await currentOf(response, schema);
    if (!current) throw await marked(refusal);
    return { kind: 'conflict', current };
  }

  /** A customer or a product added; a code its list holds is a result, and the page says so and keeps
   * what was typed. A 409 that carries the record is the id pressed again with other content. */
  async function addRecord<R>(
    path: string,
    request: object,
    saved: Schema<{ v: string; record: R; copy: CopyMoved }>,
    current: Schema<{ v: string; record: R }>,
  ): Promise<AddRecordResult<{ v: string; record: R }>> {
    const response = await send('POST', path, request);
    if (response.status === 409) {
      const held = await currentOf(response, current);
      return held ? { kind: 'already', current: held } : { kind: 'taken' };
    }
    if (!response.ok) throw await marked(response);
    const { copy, ...doc } = await read(response, saved);
    return { kind: 'added', doc, copy };
  }

  /** A customer or a product saved over the version read. */
  async function saveRecord<R>(
    path: string,
    request: object,
    saved: Schema<{ v: string; record: R; copy: CopyMoved }>,
    current: Schema<{ v: string; record: R }>,
  ): Promise<SaveRecordResult<{ v: string; record: R }>> {
    const response = await send('PUT', path, request);
    if (response.status === 409) {
      // A 409 that carries no record is a code another holds: its detail goes with the error.
      const refusal = response.clone();
      const moved = await currentOf(response, current);
      if (!moved) throw await marked(refusal);
      return { kind: 'conflict', current: moved };
    }
    if (!response.ok) throw new ApiError(response.status);
    const { copy, ...doc } = await read(response, saved);
    return { kind: 'saved', doc, copy };
  }

  /** A delivery request cancelled, moved or delivered over the version read; a refusal keeps its mark (a day closed). */
  async function deliveryWrite(path: string, request: object): Promise<DeliveryResult> {
    const response = await send('POST', path, request);
    if (response.status === 409) return await movedOf(response, deliveryDocSchema);
    if (!response.ok) throw await marked(response);
    return { kind: 'done', doc: await read(response, savedDeliverySchema) };
  }

  /** A day's order written: the copy `rounds` says what it is now, so the answer is read for its status alone. */
  async function roundWrite(path: string, request: object): Promise<RoundResult> {
    const response = await send('POST', path, request);
    if (response.status === 409) return { kind: 'conflict' };
    if (!response.ok) throw await marked(response);
    return { kind: 'done' };
  }

  /** A record deleted over the version read: the BFF's marked 404 (someone deleted it first) is the same
   * end; any other 404 is an error. */
  async function removeRecord<Doc>(
    method: 'DELETE' | 'POST',
    path: string,
    version: string,
    current: Schema<Doc>,
  ): Promise<DeleteRecordResult<Doc>> {
    const response = await send(method, path, { version });
    if (response.status === 409) return await movedOf(response, current);
    if (response.status === 404 && (await detailOf(response)) === RECORD_DELETED) {
      return { kind: 'deleted', copy: null };
    }
    if (!response.ok) throw new ApiError(response.status);
    return { kind: 'deleted', copy: (await read(response, deletedRecordSchema)).copy };
  }

  /** A change to a person over the version read. A 409 that carries them as they are now is a version that
   * moved; one that carries none refuses what was asked (a code or an email that is someone's), with what
   * the BFF marked it by. */
  async function personWrite(
    method: 'PUT' | 'POST',
    path: string,
    request: object,
  ): Promise<
    | { kind: 'done'; doc: SavedEmployee }
    | Moved<EmployeeDoc>
    | { kind: 'refused'; detail: string | null }
  > {
    const response = await send(method, path, request);
    if (response.status === 409) {
      const refusal = response.clone();
      const current = await currentOf(response, employeeDocSchema);
      return current
        ? { kind: 'conflict', current }
        : { kind: 'refused', detail: await detailOf(refusal) };
    }
    if (!response.ok) throw new ApiError(response.status);
    return { kind: 'done', doc: await read(response, savedEmployeeSchema) };
  }

  /** The answer of a person's write named by its act; a refusal no such act has is a failure. */
  function over<Kind extends string>(
    kind: Kind,
    done: Awaited<ReturnType<typeof personWrite>>,
  ): { kind: Kind; doc: SavedEmployee } | Moved<EmployeeDoc> {
    if (done.kind === 'refused') throw new ApiError(409, false, null, done.detail);
    return done.kind === 'conflict' ? done : { kind, doc: done.doc };
  }

  /** A write to an order: a 409 is a result and keeps the order as it is now. */
  async function orderWrite(method: string, path: string, body: unknown): Promise<OrderResult> {
    const response = await send(method, path, body);
    if (response.status === 409) return await movedOf(response, orderDocSchema);
    if (!response.ok) throw await marked(response);
    return { kind: 'done', doc: await read(response, savedOrderSchema) };
  }

  /** {@link orderWrite} for an act whose answer is no order to who is not sent orders. */
  async function orderAct(path: string, body: unknown): Promise<OrderActResult> {
    const response = await send('POST', path, body);
    if (response.status === 409) return await movedOf(response, orderDocSchema);
    if (!response.ok) throw await marked(response);
    return { kind: 'done', doc: await read(response, savedOrderSchema.nullable()) };
  }

  return {
    async getConfig(): Promise<ConfigDoc> {
      const response = await send('GET', ROUTES.config);
      if (response.status === 404) throw await marked(response);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, configDocSchema);
    },

    /** The settings of the company a customer's link names, as a stranger is sent them. */
    async getTrackedShop(code: string): Promise<ConfigDoc> {
      const response = await send('GET', ROUTES.config, undefined, { code });
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, configDocSchema);
    },

    /** The unfinished orders of the customer a link names, by the link alone: a 401 is a link that opens nothing. */
    async getTracked(code: string, handle: string): Promise<TrackedReply> {
      const response = await send('GET', ROUTES.track, undefined, { code, handle });
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, trackedReplySchema);
    },

    async signIn(name: string, password: string): Promise<SessionReply> {
      const response = await send('POST', ROUTES.signIn, { name, password });
      if (response.status === 429) throw new ApiError(429, false, await waitOf(response));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, sessionReplySchema);
    },

    /** What the door may know before anyone signs in: whether the company has the QR sign-in on. */
    async signInMethods(): Promise<SignInMethodsReply> {
      const response = await send('GET', signInRoutes.methods);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, signInMethodsReplySchema);
    },

    /** The options a sign-in by this company's passkey starts from, with the token that binds their
     * challenge; null on a 404, where the company has passkeys off. */
    async passkeyOptions(): Promise<OptionsReply | null> {
      const response = await send('POST', signInRoutes.passkeyOptions);
      if (response.status === 404) return null;
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, optionsReplySchema);
    },

    /** A 401 means no one here holds that passkey; it does not say which part failed. */
    async passkeySignIn(request: PasskeySignInRequest): Promise<SessionReply> {
      const response = await send('POST', signInRoutes.passkeySignIn, request);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, sessionReplySchema);
    },

    /** The options a person's own add starts from, with the token that binds their challenge, asked
     * with the current password by who holds one. A 403 to a password is a wrong one; with none sent
     * it is a session issued too long ago; a 404 is passkeys switched off, a 401 no session. */
    async ownPasskeyOptions(current?: string): Promise<OwnPasskeyOptionsResult> {
      const response = await send(
        'POST',
        signInRoutes.ownPasskeyOptions,
        current === undefined ? undefined : { current },
      );
      if (response.status === 403 && current !== undefined) return { kind: 'wrong' };
      if (response.status === 429) {
        const seconds = await waitOf(response);
        if (seconds === null) throw new ApiError(429);
        return { kind: 'wait', seconds };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'options', reply: await read(response, optionsReplySchema) };
    },

    /** Adds the passkey to the signed-in person; a 403 is a session issued too long ago for an add, of
     * who holds no password. */
    async ownPasskeyAdd(request: OwnPasskeyAddRequest): Promise<void> {
      const response = await send('POST', signInRoutes.ownPasskeyAdd, request);
      if (!response.ok) throw new ApiError(response.status);
    },

    /** The signed-in person's own passkeys; a 404 is passkeys switched off, a 401 no session. */
    async ownPasskeys(): Promise<PasskeyItem[]> {
      const response = await send('GET', signInRoutes.ownPasskeys);
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, ownPasskeyListReplySchema)).passkeys;
    },

    /** Removes one of one's own by its id; the answer holds the list left and the session that
     * replaces the one held, since every other of the person's is signed out. A 404 is a passkey
     * not theirs, or gone. */
    async ownPasskeyRemove(id: string): Promise<OwnPasskeyRemovedReply> {
      const response = await send('DELETE', signInRoutes.ownPasskey(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, ownPasskeyRemovedReplySchema);
    },

    /** Renames one of one's own by its id; the answer is the list after it. A 400 is a name the rule
     * refuses, a 404 a passkey not theirs, or gone. */
    async ownPasskeyRename(id: string, name: string): Promise<PasskeyItem[]> {
      const response = await send('PUT', signInRoutes.ownPasskey(id), { name });
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, ownPasskeyListReplySchema)).passkeys;
    },

    /** How many passkeys a person holds, for the root alone; a 404 is passkeys switched off or no
     * such person here. */
    async personPasskeys(id: string): Promise<number> {
      const response = await send('GET', signInRoutes.employeePasskeys(id));
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, personPasskeysReplySchema)).count;
    },

    /** One page of what was done to a person, newest first, for whoever may see the staff; `after` is
     * the cursor the last page gave. A 503 is the log not answering, a 400 a cursor it refuses. */
    async personHistory(id: string, after?: string): Promise<PersonHistoryReply> {
      const query = after === undefined ? '' : `?after=${encodeURIComponent(after)}`;
      const response = await send('GET', `${employeeRoutes.history(id)}${query}`);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, personHistoryReplySchema);
    },

    /** One page of what a person did, newest first, as `personHistory` reads what was done to them. */
    async personHistoryBy(id: string, after?: string): Promise<OwnHistoryReply> {
      const query = after === undefined ? '' : `?after=${encodeURIComponent(after)}`;
      const response = await send('GET', `${employeeRoutes.historyBy(id)}${query}`);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, ownHistoryReplySchema);
    },

    /** The last acts the signed-in person did themselves, newest first, at most ten. */
    async ownActs(): Promise<OwnActsReply> {
      const response = await send('GET', ROUTES.ownActs);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, ownActsReplySchema);
    },

    /** Whether the signed-in person holds a password and when it was set; never the password. */
    async ownPassword(): Promise<OwnPasswordReply> {
      const response = await send('GET', signInRoutes.password);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, ownPasswordReplySchema);
    },

    /** Removes every passkey of a person, for the root alone, and ends their sessions; the answer is
     * the count left, none. */
    async removePersonPasskeys(id: string): Promise<number> {
      const response = await send('DELETE', signInRoutes.employeePasskeys(id));
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, personPasskeysReplySchema)).count;
    },

    /** A company asks to start, with no session and no company: a 409 is every address the name makes
     * held; a 503 a full queue, for the page to say. The answer holds the address the company was
     * given. */
    async signUp(request: SignUpRequest): Promise<SignUpResult> {
      const response = await send('POST', signUpRoutes.send, request);
      if (response.status === 409) return { kind: 'taken' };
      if (!response.ok) throw new ApiError(response.status, true);
      return { kind: 'sent', code: (await read(response, signUpReplySchema)).code };
    },

    /** The companies waiting for approval, as the operator is shown them, oldest first. */
    async listSignUps(): Promise<WaitingSignUp[]> {
      const response = await send('GET', signUpRoutes.list, undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, signUpListReplySchema)).signUps;
    },

    /** Makes the waiting company, as the console's add does, and answers the first password made for its
     * owner, shown once; a 409 is an address made meanwhile, and the request stays. */
    async approveSignUp(code: string): Promise<ApproveSignUpResult> {
      const response = await send('POST', signUpRoutes.approve(code), undefined, 'operator');
      if (response.status === 409) return { kind: 'taken' };
      if (!response.ok) throw new ApiError(response.status);
      const approved = await read(response, signUpApprovedReplySchema);
      return { kind: 'approved', link: approved.link, password: approved.password ?? null };
    },

    /** Removes a waiting request, freeing its address. */
    async refuseSignUp(code: string): Promise<void> {
      const response = await send('DELETE', signUpRoutes.one(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
    },

    async signOut() {
      const response = await send('POST', ROUTES.signOut);
      if (!response.ok) throw new ApiError(response.status);
    },

    /** Who is signed in and what they may do. `asked` is a read no person made: it does not lengthen
     * the session. */
    async me(): Promise<MeReply> {
      const response = await send('GET', ROUTES.me);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, meReplySchema);
    },

    /** `version` is the one the settings were read at; a moved one is a conflict, not an error. */
    async saveConfig(config: TenantConfig, version: string): Promise<SaveResult> {
      const response = await send('PUT', ROUTES.config, { config, version });
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, configDocSchema) };
    },

    /** A picture of the company saved at its choice (a data URL, or null to remove it), with the tag
     * it was read at, null where it has none, and the phone-app icon's 192-pixel size beside it; a
     * moved tag is a conflict, not an error. */
    async savePicture(
      kind: PictureKind,
      picture: string | null,
      version: string | null,
      small?: string,
    ): Promise<PictureResult> {
      const response = await send('PUT', `${ROUTES.pictures}/${kind}`, { picture, version, small });
      if (response.status === 409) {
        return { kind: 'conflict', doc: await currentOf(response, configDocSchema) };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, configDocSchema) };
    },

    /** The options a passkey sign-in starts from, with the token that binds their challenge. */
    async operatorPasskeyOptions(): Promise<OptionsReply> {
      const response = await send('POST', ROUTES.operatorPasskeyOptions, undefined, 'operator');
      if (!response.ok) throw await refused(response);
      return await read(response, optionsReplySchema);
    },

    /** A 401 means no operator here holds that passkey; it does not say which part failed. */
    async operatorPasskeySignIn(request: PasskeySignInRequest): Promise<OperatorSessionReply> {
      const response = await send('POST', ROUTES.operatorPasskeySignIn, request, 'operator');
      if (!response.ok) throw await refused(response);
      return await read(response, operatorSessionReplySchema);
    },

    /** Opens a join link: whose it is, who made it, and the options for its passkey. The token is
     * sent in the body; a 404 is a link used, old or replaced. */
    async operatorJoinOptions(link: string): Promise<JoinOptionsReply> {
      const response = await send('POST', ROUTES.operatorJoinOptions, { link }, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, joinOptionsReplySchema);
    },

    /** Makes the operator's first passkey, spends the link, and signs them in. */
    async operatorJoin(request: JoinRequest): Promise<OperatorSessionReply> {
      const response = await send('POST', ROUTES.operatorJoin, request, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, operatorSessionReplySchema);
    },

    async operatorSignOut() {
      const response = await send('POST', ROUTES.operatorSignOut, undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
    },

    async operatorMe(): Promise<OperatorMeReply> {
      const response = await send('GET', ROUTES.operatorMe, undefined, 'operator');
      if (!response.ok) throw await refused(response);
      return await read(response, operatorMeReplySchema);
    },

    /** One check of the three services. The read is marked as no use of the sign-in, so a page
     * left open does not hold it open; the round trip and the moment are the page's. A 503 in the
     * BFF's own shape is c-storage silent, and any other failure is the BFF silent. */
    async operatorServices(): Promise<ServicesCheck> {
      const began = now();
      const response = await send(
        'GET',
        `${ROUTES.operatorServices}?${NO_RENEW_QUERY}`,
        undefined,
        'operator',
      );
      if (!response.ok) throw await refused(response);
      const reply = await read(response, servicesReplySchema);
      const ended = now();
      return { ...reply, bffMs: ended - began, checkedAt: ended };
    },

    /** Which companies a phone is the owner's sign-in name of; the number goes in the body. */
    async companiesOfPhone(phone: string): Promise<OwnerPhoneReply> {
      const response = await send('POST', ROUTES.operatorOwnerPhone, { phone }, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, ownerPhoneReplySchema);
    },

    /** Every box a company may be put on, with its companies and its free disk. */
    async operatorBoxes(): Promise<BoxItem[]> {
      const response = await send('GET', ROUTES.operatorBoxes, undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, boxesReplySchema)).boxes;
    },

    /** The signed-in operator's own passkeys. */
    async operatorPasskeys(): Promise<PasskeyItem[]> {
      const response = await send('GET', ROUTES.operatorPasskeys, undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, passkeyListReplySchema)).passkeys;
    },

    /** The options of the fresh touch an act needs, made for that act and, where it is on one company
     * or colleague, for that one alone. */
    async operatorPasskeyConfirmOptions(act: ConfirmAct, on?: string): Promise<OptionsReply> {
      const body = on === undefined ? { act } : { act, on };
      const response = await send('POST', passkeyRoutes.confirmOptions, body, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, optionsReplySchema);
    },

    async operatorPasskeyAddOptions(): Promise<OptionsReply> {
      const response = await send('POST', passkeyRoutes.options, undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, optionsReplySchema);
    },

    /** Adds a passkey beside the ones held; the answer is the list after it. */
    async operatorPasskeyAdd(request: PasskeyAddRequest): Promise<PasskeyItem[]> {
      const response = await send('POST', ROUTES.operatorPasskeys, request, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, passkeyListReplySchema)).passkeys;
    },

    /** Renames a passkey by its id, by the session alone; the answer is the list after it. A 400 is a
     * name the rule refuses, a 404 a passkey not held, or gone. */
    async operatorPasskeyRename(id: string, name: string): Promise<PasskeyItem[]> {
      const response = await send(
        'PUT',
        passkeyRoutes.one(encodeURIComponent(id)),
        { name },
        'operator',
      );
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, passkeyListReplySchema)).passkeys;
    },

    /** The last passkey is never removed: that is a result the page words, not an error. */
    async operatorPasskeyRemove(id: string, confirm: Confirmation): Promise<RemovePasskeyResult> {
      const response = await send(
        'DELETE',
        passkeyRoutes.one(encodeURIComponent(id)),
        { confirm },
        'operator',
      );
      if (response.status === 409) return { kind: 'last' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'removed', passkeys: (await read(response, passkeyListReplySchema)).passkeys };
    },

    /** A code already taken is a result, not an error: the form says so and keeps what was typed. */
    async makeClient(
      code: string,
      name: string,
      ownerName: string,
      box?: string,
      file?: string,
      ownerPhone?: string,
    ): Promise<MakeResult> {
      // a box, a file or a phone not given is no key of the body
      const body = {
        code,
        name,
        ownerName,
        ...(box === undefined ? {} : { box }),
        ...(file === undefined ? {} : { file }),
        ...(ownerPhone === undefined ? {} : { ownerPhone }),
      };
      const response = await send('POST', ROUTES.operatorClients, body, 'operator');
      if (response.status === 409) return { kind: 'taken' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'made', client: await read(response, createClientReplySchema) };
    },

    /** Every operator who may sign in, the one added last first, as the operator is shown them. */
    async listOperators(): Promise<OperatorItem[]> {
      const response = await send('GET', ROUTES.operatorOperators, undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, operatorListReplySchema)).operators;
    },

    /** An operator added by a name, with the operator's fresh touch: the join link, once. A name
     * already there is a result, not an error: the form says so and keeps what was typed. */
    async addOperator(request: AddOperatorRequest): Promise<AddOperatorResult> {
      const response = await send('POST', ROUTES.operatorOperators, request, 'operator');
      if (response.status === 409) return { kind: 'taken' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'made', ...(await read(response, addOperatorReplySchema)) };
    },

    /** A colleague's new link, with the operator's fresh touch: its path, once. A 404 (they are
     * gone) or a 403 (oneself) is an error, as is any other refusal. */
    async newOperatorLink(id: string, request: OperatorLinkRequest): Promise<OperatorLinkReply> {
      const response = await send(
        'POST',
        operatorRoutes.link(encodeURIComponent(id)),
        request,
        'operator',
      );
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, operatorLinkReplySchema);
    },

    /** A colleague deleted, with the operator's fresh touch: nothing comes back. */
    async deleteOperator(id: string, request: DeleteOperatorRequest): Promise<void> {
      const response = await send(
        'DELETE',
        operatorRoutes.one(encodeURIComponent(id)),
        request,
        'operator',
      );
      if (!response.ok) throw new ApiError(response.status);
    },

    /** A client deleted whole, with the operator's fresh touch: the answer says how many of its
     * records are still to go, and zero is done. With no request, a deletion already begun is
     * continued on the session alone, or the answer is a 404 where none is. */
    async deleteClient(
      code: string,
      request: DeleteClientRequest | null,
    ): Promise<DeleteClientReply> {
      const response = await send(
        'DELETE',
        clientDeleteRoute(code),
        request ?? undefined,
        'operator',
      );
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, deleteClientReplySchema);
    },

    /** One press of a client's move to another box: `{ to, confirm }` begins it, `{}` goes on and
     * `{ stop: true }` stops it, the last two on the session alone. The answer says where it is. */
    async moveClient(code: string, request: MoveClientRequest): Promise<MoveClientReply> {
      const response = await send('POST', moveClientRoute(code), request, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, moveClientReplySchema);
    },

    /** A client's root password set anew, with the operator's fresh touch: the answer holds the
     * password the app made, or none for a typed one. */
    async setRootPassword(
      code: string,
      request: SetRootPasswordRequest,
    ): Promise<RootPasswordReply> {
      const response = await send('POST', rootPasswordRoute(code), request, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, rootPasswordReplySchema);
    },

    /** What credo has switched on for a client's people, with its tag (`null`: never saved). */
    async getStaffSwitches(code: string): Promise<StaffSwitchesReply> {
      const response = await send('GET', clientStaffSwitchesRoute(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, staffSwitchesReplySchema);
    },

    /** The operator's save of a client's switches over the tag read. */
    async setStaffSwitches(
      code: string,
      request: SaveStaffSwitchesRequest,
    ): Promise<SaveStaffSwitchesResult> {
      const response = await send('PUT', clientStaffSwitchesRoute(code), request, 'operator');
      if (response.status === 409) {
        // A conflict that does not hold the switches as they are now is no answer the page can show.
        const current = await currentOf(response, staffSwitchesReplySchema);
        if (!current) throw new ApiError(409);
        return { kind: 'conflict', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, staffSwitchesReplySchema) };
    },

    /** The sign-in methods credo has set for a client, with their tag (`null`: never saved, and the
     * methods are the stand-in). */
    async getClientSignInMethods(code: string): Promise<ClientSignInMethodsReply> {
      const response = await send('GET', clientSignInMethodsRoute(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, clientSignInMethodsReplySchema);
    },

    /** The operator's save of a client's sign-in methods over the tag read. */
    async setClientSignInMethods(
      code: string,
      request: SaveClientSignInMethodsRequest,
    ): Promise<SaveClientSignInMethodsResult> {
      const response = await send('PUT', clientSignInMethodsRoute(code), request, 'operator');
      if (response.status === 409) {
        // A conflict that does not hold the methods as they are now is no answer the page can show.
        const current = await currentOf(response, clientSignInMethodsReplySchema);
        if (!current) throw new ApiError(409);
        return { kind: 'conflict', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, clientSignInMethodsReplySchema) };
    },

    /** The groups of its Settings credo shows a client, with their tag (`null`: never saved, and all
     * are shown). */
    async getSettingsShown(code: string): Promise<ClientSettingsShownReply> {
      const response = await send('GET', clientSettingsShownRoute(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, clientSettingsShownReplySchema);
    },

    /** The operator's save of the groups a client is shown over the tag read. */
    async setSettingsShown(
      code: string,
      request: SaveClientSettingsShownRequest,
    ): Promise<SaveSettingsShownResult> {
      const response = await send('PUT', clientSettingsShownRoute(code), request, 'operator');
      if (response.status === 409) {
        // A conflict that does not hold the groups as they are now is no answer the page can show.
        const current = await currentOf(response, clientSettingsShownReplySchema);
        if (!current) throw new ApiError(409);
        return { kind: 'conflict', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, clientSettingsShownReplySchema) };
    },

    /** A client's statuses, moves and rules, whole (the default where it saved none), with their tag
     * (`null`: never saved). */
    async getFlow(code: string): Promise<ClientFlowReply> {
      const response = await send('GET', clientFlowRoute(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, clientFlowReplySchema);
    },

    /** The operator's save of a client's statuses and rules over the tag read; a config the server
     * refuses is a 400. */
    async setFlow(code: string, request: SaveClientFlowRequest): Promise<SaveFlowResult> {
      const response = await send('PUT', clientFlowRoute(code), request, 'operator');
      if (response.status === 409) {
        const current = await currentOf(response, clientFlowReplySchema);
        if (!current) throw new ApiError(409);
        return { kind: 'conflict', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, clientFlowReplySchema) };
    },

    /** A client's lists of who presses each step as credo's operator reads them: departments and counts. */
    async getClientPresses(code: string): Promise<ClientPressesDoc> {
      const response = await send('GET', clientPressesRoute(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, clientPressesDocSchema);
    },

    /** The operator's save of those lists' departments over the version read; a moved one is a conflict holding the lists now. */
    async setClientPresses(
      code: string,
      request: SaveClientPressesRequest,
    ): Promise<SaveClientPressesResult> {
      const response = await send('PUT', clientPressesRoute(code), request, 'operator');
      if (response.status === 409) {
        const current = await currentOf(response, clientPressesDocSchema);
        if (!current) throw new ApiError(409);
        return { kind: 'conflict', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, clientPressesDocSchema) };
    },

    /** A client's settings (its brand and languages) as the company is served them, for the operator to take away as a file. */
    async getClientSettings(code: string): Promise<ConfigDoc> {
      const response = await send('GET', clientSettingsRoute(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, configDocSchema);
    },

    /** The operator's save of a client's settings, all at once, over the version read. */
    async setClientSettings(
      code: string,
      request: SaveConfigRequest,
    ): Promise<SaveClientSettingsResult> {
      const response = await send('PUT', clientSettingsRoute(code), request, 'operator');
      if (response.status === 409) {
        // A conflict that does not hold the settings as they are now is no answer the page can show.
        const current = await currentOf(response, configDocSchema);
        if (!current) throw new ApiError(409);
        return { kind: 'conflict', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, configDocSchema) };
    },

    /** The operator's save of a client's picture (a data URL, or null to remove it), over the tag it was read at, null where it has none, and the phone-app icon's 192-pixel size beside it; a moved tag is a conflict, not an error. */
    async setClientPicture(
      code: string,
      kind: PictureKind,
      picture: string | null,
      version: string | null,
      small?: string,
    ): Promise<PictureResult> {
      const response = await send(
        'PUT',
        clientPictureRoute(code, kind),
        { picture, version, small },
        'operator',
      );
      if (response.status === 409) {
        return { kind: 'conflict', doc: await currentOf(response, configDocSchema) };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, configDocSchema) };
    },

    /** The operator's copy of another client's stored picture into a client, inside credo: the picture of this kind that `from.code` holds at `from.version`, saved over the tag read here (null where none is stored); a moved tag is a conflict, a source that changed or is gone a 400. */
    async copyClientPicture(
      code: string,
      kind: PictureKind,
      from: { code: string; version: string },
      version: string | null,
    ): Promise<PictureResult> {
      const response = await send(
        'PUT',
        clientPictureRoute(code, kind),
        { from, version },
        'operator',
      );
      if (response.status === 409) {
        return { kind: 'conflict', doc: await currentOf(response, configDocSchema) };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, configDocSchema) };
    },

    /** Every client on this stack, newest first, as the operator is shown them. */
    async listClients(): Promise<ClientListItem[]> {
      const response = await send('GET', ROUTES.operatorClients, undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, clientListReplySchema)).clients;
    },

    async getStaffSetup(): Promise<StaffSetupDoc> {
      const response = await send('GET', ROUTES.staffSetup);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, staffSetupDocSchema);
    },

    async saveStaffSetup(
      setup: SaveStaffSetupRequest['setup'],
      version: string,
    ): Promise<SaveStaffSetupResult> {
      const response = await send('PUT', ROUTES.staffSetup, { setup, version });
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw await marked(response);
      return { kind: 'saved', doc: await read(response, staffSetupDocSchema) };
    },

    /** The customers' own fields and their version, which the root alone reads. */
    async getCustomerSetup(): Promise<ListSetupDoc> {
      const response = await send('GET', ROUTES.customerSetup);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, listSetupDocSchema);
    },

    async saveCustomerSetup(
      setup: SaveListSetupRequest['setup'],
      version: string,
    ): Promise<SaveListSetupResult> {
      const response = await send('PUT', ROUTES.customerSetup, { setup, version });
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, listSetupDocSchema) };
    },

    /** How the code of orders (or of delivery requests) is made, and its version, which the root alone reads. */
    async getDocumentSetup(kind: DocumentSetupKind): Promise<DocumentSetupDoc> {
      const response = await send('GET', DOCUMENT_SETUP_ROUTE[kind]);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, documentSetupDocSchema);
    },

    /** A refusal of the prefix, the other kind's, is marked on the error (`PREFIX_TAKEN`). */
    async saveDocumentSetup(
      kind: DocumentSetupKind,
      setup: DocumentSetupDoc['setup'],
      version: string,
    ): Promise<SaveDocumentSetupResult> {
      const response = await send('PUT', DOCUMENT_SETUP_ROUTE[kind], { setup, version });
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw await marked(response);
      return { kind: 'saved', doc: await read(response, documentSetupDocSchema) };
    },

    /** The products' own fields and their version, as the customers' are. */
    async getProductSetup(): Promise<ListSetupDoc> {
      const response = await send('GET', ROUTES.productSetup);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, listSetupDocSchema);
    },

    async saveProductSetup(
      setup: SaveListSetupRequest['setup'],
      version: string,
    ): Promise<SaveListSetupResult> {
      const response = await send('PUT', ROUTES.productSetup, { setup, version });
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, listSetupDocSchema) };
    },

    /** A kind's own fields, as the company saved them: the root's alone. */
    async getDocumentFields(kind: FieldsKind): Promise<ListSetupDoc> {
      const response = await send('GET', DOCUMENT_FIELDS_ROUTE[kind]);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, listSetupDocSchema);
    },

    async saveDocumentFields(
      kind: FieldsKind,
      setup: SaveListSetupRequest['setup'],
      version: string,
    ): Promise<SaveListSetupResult> {
      const response = await send('PUT', DOCUMENT_FIELDS_ROUTE[kind], { setup, version });
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, listSetupDocSchema) };
    },

    /** A client's own fields of a kind, read by the operator. */
    async getClientDocumentFields(code: string, kind: FieldsKind): Promise<ListSetupDoc> {
      const response = await send(
        'GET',
        CLIENT_DOCUMENT_FIELDS_ROUTE[kind](code),
        undefined,
        'operator',
      );
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, listSetupDocSchema);
    },

    /** The operator's save of them over the version read, as a list's is. */
    async setClientDocumentFields(
      code: string,
      kind: FieldsKind,
      setup: SaveListSetupRequest['setup'],
      version: string,
    ): Promise<SaveListSetupResult> {
      const response = await send(
        'PUT',
        CLIENT_DOCUMENT_FIELDS_ROUTE[kind](code),
        { setup, version },
        'operator',
      );
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, listSetupDocSchema) };
    },

    /** The company's own statuses, which may follow which, and its rules, whole (the default where it saved none), with their version (`null`: never saved), which the root alone reads. A config the check refuses that is already held is given as held, with its reason, so that a save can mend it. */
    async getFlowSetup(): Promise<ClientFlowReply> {
      const response = await send('GET', ROUTES.flowSetup);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, clientFlowReplySchema);
    },

    /** The root's save of the config over the version read; a config the server refuses is a 400, a version that has moved a conflict holding the config now. */
    async saveFlowSetup(request: SaveClientFlowRequest): Promise<SaveFlowResult> {
      const response = await send('PUT', ROUTES.flowSetup, request);
      if (response.status === 409) {
        const current = await currentOf(response, clientFlowReplySchema);
        if (!current) throw new ApiError(409);
        return { kind: 'conflict', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, clientFlowReplySchema) };
    },

    /** Who presses each step, whole, with their version (`null`: never saved), which the root alone reads. */
    async getPresses(): Promise<PressesDoc> {
      const response = await send('GET', ROUTES.flowPresses);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, pressesDocSchema);
    },

    /** The root's save of the lists over the version read; a version that has moved is a conflict holding the lists now. */
    async savePresses(request: SavePressesRequest): Promise<SavePressesResult> {
      const response = await send('PUT', ROUTES.flowPresses, request);
      if (response.status === 409) {
        const current = await currentOf(response, pressesDocSchema);
        if (!current) throw new ApiError(409);
        return { kind: 'conflict', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, pressesDocSchema) };
    },

    /** A client's staff setup as credo's operator reads it: the setup and its version as the company is served them, with the working people in each unit as counts. */
    async getClientStaffSetup(code: string): Promise<ClientStaffSetupReply> {
      const response = await send('GET', clientStaffSetupRoute(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, clientStaffSetupReplySchema);
    },

    /** The operator's save of a client's staff setup over the version read; a moved version is a conflict, not an error. */
    async setClientStaffSetup(
      code: string,
      setup: SaveStaffSetupRequest['setup'],
      version: string,
    ): Promise<SaveClientStaffSetupResult> {
      const response = await send(
        'PUT',
        clientStaffSetupRoute(code),
        { setup, version },
        'operator',
      );
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw await marked(response);
      return { kind: 'saved', doc: await read(response, clientStaffSetupReplySchema) };
    },

    /** A client's customers' own fields as credo's operator reads them, in the root's place: the setup and its version. */
    async getClientCustomerSetup(code: string): Promise<ListSetupDoc> {
      const response = await send('GET', clientCustomerSetupRoute(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, listSetupDocSchema);
    },

    /** The operator's save of a client's customers' own fields over the version read; a moved version is a conflict, not an error. */
    async setClientCustomerSetup(
      code: string,
      setup: SaveListSetupRequest['setup'],
      version: string,
    ): Promise<SaveListSetupResult> {
      const response = await send(
        'PUT',
        clientCustomerSetupRoute(code),
        { setup, version },
        'operator',
      );
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, listSetupDocSchema) };
    },

    /** A client's products' own fields as credo's operator reads them, in the root's place. */
    async getClientProductSetup(code: string): Promise<ListSetupDoc> {
      const response = await send('GET', clientProductSetupRoute(code), undefined, 'operator');
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, listSetupDocSchema);
    },

    /** The operator's save of a client's products' own fields over the version read, as the customers' is. */
    async setClientProductSetup(
      code: string,
      setup: SaveListSetupRequest['setup'],
      version: string,
    ): Promise<SaveListSetupResult> {
      const response = await send(
        'PUT',
        clientProductSetupRoute(code),
        { setup, version },
        'operator',
      );
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, listSetupDocSchema) };
    },

    /** A client's code format of orders (or of delivery requests) as credo's operator reads it, in the root's place: the setup and its version. */
    async getClientDocumentSetup(code: string, kind: DocumentSetupKind): Promise<DocumentSetupDoc> {
      const response = await send(
        'GET',
        CLIENT_DOCUMENT_SETUP_ROUTE[kind](code),
        undefined,
        'operator',
      );
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, documentSetupDocSchema);
    },

    /** The operator's save of a client's code format over the version read; a moved version is a conflict, not an error, and the other kind's prefix is marked on the error (`PREFIX_TAKEN`). */
    async setClientDocumentSetup(
      code: string,
      kind: DocumentSetupKind,
      setup: DocumentSetupDoc['setup'],
      version: string,
    ): Promise<SaveDocumentSetupResult> {
      const response = await send(
        'PUT',
        CLIENT_DOCUMENT_SETUP_ROUTE[kind](code),
        { setup, version },
        'operator',
      );
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw await marked(response);
      return { kind: 'saved', doc: await read(response, documentSetupDocSchema) };
    },

    /** The app's own ask of every copy it holds, each sent with its version, which is no use of the
     * session: those that moved since, whole, their data as it came, and who the person is now. Where a
     * later call of it fails, or the BFF could not read one of them, what came stands; an ask whose first
     * call fails is an error. */
    async checkCopies(held: HeldCopies): Promise<CopiesChecked> {
      const moved: CopiesReply['moved'] = {};
      let user: UserView | undefined;
      let build: string | undefined;
      const unread = new Set(Object.keys(held) as CopyName[]);
      let error: Error = new ApiError(null);
      try {
        await askCopies(held, { renew: false }, (names, reply) => {
          Object.assign(moved, reply.moved);
          user = reply.user;
          build = reply.build;
          for (const name of names) if (!reply.failed.includes(name)) unread.delete(name);
        });
      } catch (thrown) {
        if (!user) throw thrown;
        error = thrown as Error;
      }
      const missed = unread.size > 0 ? { names: [...unread], error } : undefined;
      return { moved, user: user!, ...(build === undefined ? {} : { build }), missed };
    },

    /** The staff copy: the setup and every person when the version sent is not the BFF's, or "no
     * change" when it is. No version is none held. */
    async staffCopy(version: string): Promise<StaffCopy> {
      return await copyOf('staff', version, staffCopySchema);
    },

    /** The customers' copy, as the staff copy is: the list as it is stored, or "no change". */
    async customersCopy(version: string): Promise<CustomersCopy> {
      return await copyOf('customers', version, customersCopySchema);
    },

    /** The products' copy, as the customers' is. */
    async productsCopy(version: string): Promise<ProductsCopy> {
      return await copyOf('products', version, productsCopySchema);
    },

    /** The products' two figures, as the customers' copy is. */
    async stockCopy(version: string): Promise<StockCopy> {
      return await copyOf('stock', version, stockCopySchema);
    },

    /** Every driver's stored orders, as the customers' copy is. */
    async roundsCopy(version: string): Promise<RoundsCopy> {
      return await copyOf('rounds', version, roundsCopySchema);
    },

    /** The own fields of the lists, as the customers' copy is. */
    async listFieldsCopy(version: string): Promise<ListFieldsCopy> {
      return await copyOf('list-fields', version, listFieldsCopySchema);
    },

    /** One day's orders, as the customers' copy is. */
    async ordersCopy(day: string, version: string): Promise<OrdersCopy> {
      return await copyOf(dayCopy('orders', day), version, ordersCopySchema);
    },

    /** The deliveries made on one day (the day their id says, not the day they are for), as the customers' copy is. */
    async deliveriesCopy(day: string, version: string): Promise<DeliveriesCopy> {
      return await copyOf(dayCopy('deliveries', day), version, deliveriesCopySchema);
    },

    /** The drivers' days closed for a delivery day, as the customers' copy is. */
    async closedDaysCopy(day: string, version: string): Promise<ClosedDaysCopy> {
      return await copyOf(dayCopy('closed-days', day), version, closedDaysCopySchema);
    },

    /** A code already taken is a result: the form says so and keeps what was typed. */
    async addEmployee(request: NewPerson): Promise<AddResult> {
      const response = await send('POST', ROUTES.employees, request);
      if (response.status === 409) {
        const current = await currentOf(response, employeeDocSchema);
        return current ? { kind: 'already', current } : { kind: 'taken' };
      }
      if (!response.ok) throw await marked(response);
      return { kind: 'added', reply: await read(response, addEmployeeReplySchema) };
    },

    /** The root's: up to a call's rows, each added as one add by hand but without a sign-in. One
     * result for each row, in order; a refused row is a result, not an error. */
    async importEmployees(rows: ImportPersonRow[]): Promise<ImportEmployeesReply> {
      const response = await send('POST', IMPORT_ROUTE, { rows });
      if (!response.ok) throw await marked(response);
      return await read(response, importEmployeesReplySchema);
    },

    /** The names of up to a call's people who have none, in one write; whoever may edit a person. The
     * answer counts those who hold the name sent and those left as they are. */
    async nameStaff(names: { id: string; name: string }[]): Promise<NameStaffReply> {
      const response = await send('PUT', STAFF_NAMES_ROUTE, { names });
      if (!response.ok) throw await marked(response);
      return await read(response, nameStaffReplySchema);
    },

    /** The press of the first setup: the plan, or none where it finishes the one begun. It answers what was
     * made, or none where the company had a department already. */
    async firstSetup(request: FirstSetupRequest): Promise<FirstSetupReply> {
      const response = await send('POST', ROUTES.firstSetup, request);
      if (!response.ok) throw await marked(response);
      return await read(response, firstSetupReplySchema);
    },

    /** The owner puts a word off for good: the first question ("Để sau") or one of the two reminders on the staff list ("Không hiện lại"). */
    async quietFirstSetup(word: FirstSetupQuiet): Promise<void> {
      const response = await send('POST', firstSetupQuietRoute, { quiet: word });
      if (!response.ok) throw new ApiError(response.status);
    },

    async addCustomer(request: AddCustomerRequest): Promise<AddRecordResult<CustomerDoc>> {
      return await addRecord(ROUTES.customers, request, savedCustomerSchema, customerDocSchema);
    },

    async saveCustomer(
      id: string,
      request: SaveCustomerRequest,
    ): Promise<SaveRecordResult<CustomerDoc>> {
      const path = customerRoutes.one(id);
      return await saveRecord(path, request, savedCustomerSchema, customerDocSchema);
    },

    async deleteCustomer(id: string, version: string): Promise<DeleteRecordResult<CustomerDoc>> {
      return await removeRecord('DELETE', customerRoutes.one(id), version, customerDocSchema);
    },

    async addProduct(request: AddProductRequest): Promise<AddRecordResult<ProductDoc>> {
      return await addRecord(ROUTES.products, request, savedProductSchema, productDocSchema);
    },

    async saveProduct(
      id: string,
      request: SaveProductRequest,
    ): Promise<SaveRecordResult<ProductDoc>> {
      return await saveRecord(productRoutes.one(id), request, savedProductSchema, productDocSchema);
    },

    async deleteProduct(id: string, version: string): Promise<DeleteRecordResult<ProductDoc>> {
      return await removeRecord('DELETE', productRoutes.one(id), version, productDocSchema);
    },

    /** The root's: up to a call's rows, one result for each in order; a refused row is a result,
     * not an error. */
    async importCustomers(rows: ImportCustomerRow[]): Promise<ImportCustomersReply> {
      const response = await send('POST', listImportRoute('customers'), { rows });
      if (!response.ok) throw await marked(response);
      return await read(response, importCustomersReplySchema);
    },

    /** The root's, as the customers' import is. */
    async importProducts(rows: ImportProductRow[]): Promise<ImportProductsReply> {
      const response = await send('POST', listImportRoute('products'), { rows });
      if (!response.ok) throw await marked(response);
      return await read(response, importProductsReplySchema);
    },

    /** Who acted on an order and on each delivery it had, newest first, whole, for whoever may see
     * orders. A 503 is the log not answering. */
    async orderHistory(id: string): Promise<OrderHistoryReply> {
      const response = await send('GET', orderRoutes.history(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, orderHistoryReplySchema);
    },

    /** A first save: the BFF gives the order its number. A 409 that carries the order is the id pressed
     * again with other content than the first press sent: it is as it was saved. */
    async createOrder(request: FirstSaveOrderRequest): Promise<CreateOrderResult> {
      const response = await send('POST', ROUTES.orders, request);
      if (response.status === 409) {
        const current = await currentOf(response, orderDocSchema);
        if (current) return { kind: 'already', current };
      }
      if (!response.ok) throw await marked(response);
      return { kind: 'done', doc: await read(response, savedOrderSchema) };
    },

    /** A draft saved again over the version read. */
    async saveOrder(id: string, request: SaveOrderRequest): Promise<OrderResult> {
      return await orderWrite('PUT', orderRoutes.one(id), request);
    },

    /** A draft confirmed with the version alone, the order confirmed and nothing sent. */
    async confirmOrder(id: string, request: ConfirmAloneRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.confirm(id), request);
    },

    /** A confirmed order whose request was cancelled, sent again as a new request. */
    async sendOrder(id: string, request: SendOrderRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.send(id), request);
    },

    async cancelOrder(id: string, request: CancelRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.cancel(id), request);
    },

    /** A confirmed order taken back to draft, its waiting delivery cancelled with it. */
    async reopenOrder(id: string, request: ReopenOrderRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.reopen(id), request);
    },

    /** An order moved to another of the company's statuses inside its stage; a 409 that carries the order is a
     * version that moved, one that carries none is a move the company's map does not allow. */
    async moveOrderStatus(id: string, request: MoveStatusRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.status(id), request);
    },

    /** An order's goods counted, over the version read; a 409 carries the order as it is now. */
    async countOrder(id: string, request: CountOrderRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.count(id), request);
    },

    /** The customer's answer to what is short of an order, over the version read. */
    async answerShort(id: string, request: AnswerShortRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.short(id), request);
    },

    /** A delivery moved the same way, by its own driver or the office. */
    async moveDeliveryStatus(id: string, request: MoveStatusRequest): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.status(id), request);
    },

    async cancelDelivery(id: string, request: CancelRequest): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.cancel(id), request);
    },

    /** The driver's own waiting delivery that could not be made, with a reason; a 409 carries it as it is now. */
    async failDelivery(id: string, request: FailDeliveryRequest): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.fail(id), request);
    },

    /** The goods of an order that came back received in the warehouse; a 409 carries the order as it is now. */
    async receiveOrderBack(id: string, request: ReceivedBackRequest): Promise<OrderActResult> {
      return await orderAct(orderRoutes.receivedBack(id), request);
    },

    /** A confirmed order's lines and note put right before its goods are set aside, its waiting delivery with it; a 409 carries the order as it is now. */
    async correctOrder(id: string, request: CorrectOrderRequest): Promise<OrderResult> {
      return await orderWrite('PUT', orderRoutes.correct(id), request);
    },

    /** An order's corrected mark read and cleared. */
    async seenOrder(id: string, request: SeenRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.seen(id), request);
    },

    /** The values of an order's own fields changed, over the version read. */
    async saveOrderFields(id: string, request: SaveOrderFieldsRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.fields(id), request);
    },

    /** An order marked urgent, or taken off, over the version read. */
    async markOrderUrgent(id: string, request: UrgentOrderRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.urgent(id), request);
    },

    /** A memo written beside an order, by its own id (a press again is the same memo); no version. */
    async addOrderMemo(id: string, request: MemoRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.memos(id), request);
    },

    /** One's own memo of an order deleted, shortly after it was written. */
    async deleteOrderMemo(id: string, memoId: string): Promise<OrderResult> {
      return await orderWrite('DELETE', orderRoutes.memo(id, memoId), undefined);
    },

    /** A payment recorded against an order, by its own id (a press again is the same payment); no version. */
    async recordPayment(id: string, request: PaymentRequest): Promise<OrderActResult> {
      return await orderAct(orderRoutes.payments(id), request);
    },

    /** One of an order's payments cancelled, with a reason where one is given. */
    async cancelPayment(
      id: string,
      paymentId: string,
      request: CancelPaymentRequest,
    ): Promise<OrderActResult> {
      return await orderAct(orderRoutes.paymentCancel(id, paymentId), request);
    },

    /** An order handed over with no company delivery (at the counter, or sent with a carrier), over the version read. */
    async sendOrderOutside(id: string, request: OutsideOrderRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.outside(id), request);
    },

    /** The carrier's name and tracking code of an order sent and not delivered, put right. */
    async mendCarrier(id: string, request: MendCarrierRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.carrier(id), request);
    },

    /** An order sent with a carrier marked delivered, over the version read. */
    async outsideDelivered(id: string, request: OutsideDoneRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.outsideDone(id), request);
    },

    /** A waiting delivery note marked delivered by the office, in its driver's place, over the order's version read. */
    async markDelivered(id: string, request: OfficeDeliveredRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.delivered(id), request);
    },

    /** A delivery's corrected mark read and cleared by its driver. */
    async seenDelivery(id: string, request: SeenRequest): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.seen(id), request);
    },

    /** A customer's return of a fulfilled order, over the version read; a 409 carries the order as it is now. */
    async returnOrder(id: string, request: ReturnRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.return(id), request);
    },

    /** A waiting delivery's day changed in place, over the version read; a 409 carries it as it is now. */
    async moveDelivery(id: string, request: MoveDeliveryRequest): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.day(id), request);
    },

    /** A waiting delivery given to another driver over the version read; a 409 carries it as it is now. */
    async changeDriver(id: string, request: ChangeDriverRequest): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.driver(id), request);
    },

    /** A driver's named waiting notes of a day given to another driver: the answer names what moved. */
    async changeDayDriver(
      day: string,
      request: ChangeDayDriverRequest,
    ): Promise<ChangeDayDriverReply> {
      const response = await send('POST', roundRoutes.driver(day), request);
      if (!response.ok) throw await marked(response);
      return await read(response, changeDayDriverReplySchema);
    },

    /** A waiting delivery's memo for its driver changed or, with `''`, taken off, over the version read; a 409 carries it as it is now. */
    async setDriverNote(id: string, request: DriverNoteRequest): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.driverNote(id), request);
    },

    /** One driver's day put in an order; a 409 is another's order written since `seen`. */
    async orderRound(day: string, request: OrderRoundRequest): Promise<RoundResult> {
      return await roundWrite(roundRoutes.order(day), request);
    },

    /** The point of a waiting delivery's address, over the version read. */
    async setPoint(id: string, request: PointRequest): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.point(id), request);
    },

    /** A delivery note's own values changed, over the version read; a 409 carries it as it is now. */
    async saveDeliveryFields(
      id: string,
      request: SaveDeliveryFieldsRequest,
    ): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.fields(id), request);
    },

    /** A request marked delivered once its photo was sent, by its own driver; a 409 carries it as
     * it is now. */
    async deliver(id: string, request: DeliverSentRequest): Promise<DeliveryResult> {
      return await deliveryWrite(deliveryRoutes.deliver(id), request);
    },

    /** Where a request's photo may be sent; a 409 carries the request as it is now. */
    async askPhotoAddress(id: string, request: PhotoAddressRequest): Promise<PhotoAddressResult> {
      const response = await send('POST', deliveryRoutes.photoAddress(id), request);
      if (response.status === 409) return await movedOf(response, deliveryDocSchema);
      if (!response.ok) throw await marked(response);
      return { kind: 'address', url: (await read(response, photoAddressReplySchema)).url };
    },

    /** The picture of an asked photo arrived: the delivery shows it from now. */
    async photoSent(id: string, request: PhotoSentRequest): Promise<void> {
      const response = await send('POST', deliveryRoutes.photoSent(id), request);
      if (!response.ok) throw await marked(response);
    },

    /** Where one photo an order's draft names may be sent; one that arrived already is said so, and sent no more. */
    async askOrderPhotoAddress(
      id: string,
      request: OrderPhotoAddressRequest,
    ): Promise<OrderPhotoAddressResult> {
      const response = await send('POST', orderRoutes.photoAddress(id), request);
      // a 409 of this route says nothing else: the photo arrived by an earlier send
      if (response.status === 409) return { kind: 'arrived' };
      if (!response.ok) throw await marked(response);
      return { kind: 'address', url: (await read(response, photoAddressReplySchema)).url };
    },

    /** The picture of an order's asked photo arrived. */
    async orderPhotoSent(id: string, request: PhotoSentRequest): Promise<void> {
      const response = await send('POST', orderRoutes.photoSent(id), request);
      if (!response.ok) throw await marked(response);
    },

    /** The addresses an order's photos that arrived are read from. */
    async getOrderPhotos(id: string): Promise<MessagePhotosReply> {
      const response = await send('GET', orderRoutes.photos(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, messagePhotosReplySchema);
    },

    /** The addresses the photos of a delivery note's message are read from. */
    async getNotePhotos(id: string): Promise<MessagePhotosReply> {
      const response = await send('GET', deliveryRoutes.messagePhotos(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, messagePhotosReplySchema);
    },

    /** The picture itself to its address, in one try of `PHOTO_SEND_MS`. It goes to the photo store
     * and not to the back end, so it carries no handle. */
    async putPhoto(url: string, photo: string): Promise<void> {
      const bytes = Uint8Array.from(atob(photo.slice(photo.indexOf(',') + 1)), (c) =>
        c.charCodeAt(0),
      );
      let response: Response;
      try {
        response = await call(url, {
          method: 'PUT',
          headers: { 'content-type': photoAddressRequestOf(photo).type },
          body: bytes,
          signal: AbortSignal.timeout(
            Math.max(PHOTO_SEND_MS, Math.ceil(bytes.length / PHOTO_BYTES_PER_MS)),
          ),
        });
      } catch {
        throw new ApiError(null);
      }
      if (!response.ok) throw new ApiError(response.status);
    },

    /** Whether the photo store holds no picture at this address any more: asked once, after the picture failed to
     * draw, by a plain GET that carries no handle. True on a 404 alone: no answer, an address past its time and any
     * other refusal say nothing of the picture. */
    async pictureIsGone(url: string): Promise<boolean> {
      try {
        const response = await call(url, {
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(CALL_WAIT_MS),
        });
        return response.status === 404;
      } catch {
        return false;
      }
    },

    /** The address a delivered request's photo is read from, and who took it and when where it is known. */
    async getDeliveryPhoto(id: string): Promise<DeliveryPhotoReply> {
      const response = await send('GET', deliveryRoutes.photo(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, deliveryPhotoReplySchema);
    },

    /** A product's two figures and its changes of the last days. */
    async getStock(id: string): Promise<StockReply> {
      const response = await send('GET', productRoutes.stock(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, stockReplySchema);
    },

    /** What was counted on the shelf, over the version read; a 409 carries the figures as they are now. */
    async countStock(id: string, request: CountRequest): Promise<CountResult> {
      const response = await send('POST', productRoutes.count(id), request);
      if (response.status === 409) {
        const current = await currentOf(response, stockFiguresSchema);
        if (!current) throw new ApiError(409);
        return { kind: 'moved', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'counted', reply: await read(response, stockReplySchema) };
    },

    /** Goods that came in, over the version read; a 409 carries the figures as they are now. */
    async receiveStock(id: string, request: ReceiveRequest): Promise<ReceiveResult> {
      const response = await send('POST', productRoutes.received(id), request);
      if (response.status === 409) {
        const current = await currentOf(response, stockFiguresSchema);
        if (!current) throw new ApiError(409);
        return { kind: 'moved', current };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'received', reply: await read(response, stockReplySchema) };
    },

    /** A driver's day closed with the requests the page showed and the cash handed in. */
    async closeDay(
      day: string,
      driverId: string,
      request: CloseDayRequest,
    ): Promise<CloseDayResult> {
      const response = await send('POST', reconciliationRoutes.close(day, driverId), request);
      if (response.status === 409) return { kind: 'moved' };
      // The refusal keeps its mark: a company that stopped reconciling is said so.
      if (!response.ok) throw await marked(response);
      return { kind: 'closed', reconciliation: await read(response, closedDaySchema) };
    },

    async saveEmployee(id: string, request: SaveEmployeeRequest): Promise<SaveEmployeeResult> {
      return over('saved', await personWrite('PUT', employeeRoutes.one(id), request));
    },

    /** The root's: `null` asks the BFF to make one. The answer is the password, shown once. */
    async setPassword(id: string, password: string | null): Promise<SetPasswordReply> {
      const response = await send('PUT', employeeRoutes.password(id), { password });
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, setPasswordReplySchema);
    },

    /** The root's. A 409 that carries the newer person is a moved version, any other is an email
     * already signing someone in. No mail is sent whatever the answer. */
    async setEmail(id: string, request: SetEmailRequest): Promise<SetEmailResult> {
      const done = await personWrite('PUT', signInRoutes.email(id), request);
      return done.kind === 'refused' ? { kind: 'taken' } : over('set', done);
    },

    /** The root's: a QR code for one sign-in, which cancels the last. */
    async issueQr(id: string): Promise<IssueQrReply> {
      const response = await send('POST', signInRoutes.issueQr(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, issueQrReplySchema);
    },

    /** The root's own QR code, the current password asked. A 403 is a wrong password, but the one
     * marked as the company's QR sign-in being off, which fails as any refusal does. */
    async issueOwnQr(current: string): Promise<OwnQrResult> {
      const response = await send('POST', signInRoutes.ownQr, { current });
      if (response.status === 403 && (await detailOf(response.clone())) !== OWN_QR_OFF) {
        return { kind: 'wrong' };
      }
      if (response.status === 429) {
        const seconds = await waitOf(response);
        if (seconds === null) throw new ApiError(429);
        return { kind: 'wait', seconds };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'issued', reply: await read(response, issueQrReplySchema) };
    },

    /** The root's: the invitation to a person, a message's link that signs them in once for three days,
     * which cancels the last QR code or invitation. */
    async issueInvite(id: string): Promise<IssueQrReply> {
      const response = await send('POST', signInRoutes.issueInvite(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, issueQrReplySchema);
    },

    /** A customer's private link to their own orders: the same one again while it holds, or a new one. */
    async giveTrackingLink(customerId: string): Promise<CustomerLinkReply> {
      const response = await send('POST', customerRoutes.link(customerId));
      if (!response.ok) throw await marked(response);
      return await read(response, customerLinkReplySchema);
    },

    /** The customer's link turned off. */
    async removeTrackingLink(customerId: string): Promise<void> {
      const response = await send('DELETE', customerRoutes.link(customerId));
      if (!response.ok) throw new ApiError(response.status);
    },

    /** A phone opening a QR code's link: a 401 is a code used before, or past its time. */
    async signInQr(id: string, secret: string): Promise<SessionReply> {
      const response = await send('POST', signInRoutes.qr, { id, secret });
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, sessionReplySchema);
    },

    /** One's own: the current password first. A 403 is a current one that is wrong; the answer
     * holds the session that replaces the one held, since every other is signed out. */
    async changePassword(current: string, password: string): Promise<ChangePasswordResult> {
      const response = await send('PUT', signInRoutes.password, { current, password });
      if (response.status === 403) return { kind: 'wrong' };
      if (response.status === 429) {
        const seconds = await waitOf(response);
        if (seconds === null) throw new ApiError(429);
        return { kind: 'wait', seconds };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'changed', session: await read(response, sessionReplySchema) };
    },

    async getPhoto(id: string): Promise<PhotoReply> {
      const response = await send('GET', employeeRoutes.photo(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, photoReplySchema);
    },

    /** The signed-in person's own photo: the session's own record, whatever their rights. */
    async ownPhoto(): Promise<PhotoReply> {
      const response = await send('GET', ROUTES.ownPhoto);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, photoReplySchema);
    },

    async savePhoto(id: string, request: SavePhotoRequest): Promise<SavePhotoResult> {
      const response = await send('PUT', employeeRoutes.photo(id), request);
      if (response.status === 409) {
        const body = (await response.json().catch(() => null)) as { current?: unknown } | null;
        const current = photoReplySchema.safeParse(body?.current);
        return { kind: 'conflict', current: current.success ? current.data : null };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', reply: await read(response, photoReplySchema) };
    },

    async removePhoto(id: string, version: string): Promise<SavePhotoResult> {
      const response = await send('DELETE', employeeRoutes.photo(id), { version });
      if (response.status === 409) {
        const body = (await response.json().catch(() => null)) as { current?: unknown } | null;
        const current = photoReplySchema.safeParse(body?.current);
        return { kind: 'conflict', current: current.success ? current.data : null };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', reply: await read(response, photoReplySchema) };
    },

    async archiveEmployee(id: string, version: string): Promise<ArchiveResult> {
      return over('archived', await personWrite('POST', employeeRoutes.archive(id), { version }));
    },

    async restoreEmployee(id: string, version: string): Promise<RestoreResult> {
      return over('restored', await personWrite('POST', employeeRoutes.restore(id), { version }));
    },

    async deleteEmployee(id: string, version: string): Promise<DeleteRecordResult<EmployeeDoc>> {
      return await removeRecord('POST', employeeRoutes.delete(id), version, employeeDocSchema);
    },
  };
}

export type Api = ReturnType<typeof createApi>;
