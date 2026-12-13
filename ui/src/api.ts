import {
  type AddCustomerRequest,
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
  type ChangeCodeRequest,
  type ConfigDoc,
  configDocSchema,
  type PictureKind,
  type Customer,
  type CopyKind,
  type CustomerDoc,
  customerDocSchema,
  type CustomersCopy,
  customersCopySchema,
  customerListReplySchema,
  customerRoutes,
  type DeliverSentRequest,
  type DeliveryDoc,
  deliveryDocSchema,
  deliveryListReplySchema,
  deliveryRoutes,
  type DeliveryRequest,
  type Driver,
  driverListReplySchema,
  type CancelRequest,
  type CloseDayRequest,
  type CreateClientReply,
  createClientReplySchema,
  DEVICE_HEADER,
  type Employee,
  type EmployeeDoc,
  employeeDocSchema,
  employeeListReplySchema,
  RECORD_DELETED,
  copyRoute,
  employeeRoutes,
  IMPORT_ROUTE,
  type ImportCustomersReply,
  importCustomersReplySchema,
  type ImportEmployeesReply,
  importEmployeesReplySchema,
  type ImportProductsReply,
  importProductsReplySchema,
  listImportRoute,
  meReplySchema,
  type MeReply,
  type Order,
  type OrderDoc,
  orderDocSchema,
  orderListReplySchema,
  orderRoutes,
  type IssueQrReply,
  issueQrReplySchema,
  type JoinOptionsReply,
  joinOptionsReplySchema,
  type JoinRequest,
  type PhotoAddressReply,
  photoAddressReplySchema,
  type PhotoAddressRequest,
  photoAddressRequestOf,
  type PhotoReply,
  photoReplySchema,
  type Product,
  type ProductDoc,
  productDocSchema,
  productListReplySchema,
  productRoutes,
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
  type SetRootPasswordRequest,
  clientSettingsShownReplySchema,
  clientSettingsShownRoute,
  type ClientSettingsShownReply,
  type SaveClientSettingsShownRequest,
  clientSignInMethodsReplySchema,
  clientPictureRoute,
  clientSettingsRoute,
  clientSignInMethodsRoute,
  type ClientSignInMethodsReply,
  type SaveClientSignInMethodsRequest,
  clientStaffSetupReplySchema,
  clientStaffSetupRoute,
  clientStaffSwitchesRoute,
  type ClientStaffSetupReply,
  type SaveConfigRequest,
  type SaveStaffSwitchesRequest,
  type StaffSwitchesReply,
  staffSwitchesReplySchema,
  type Reconciliation,
  reconciliationListReplySchema,
  reconciliationRoutes,
  reconciliationSchema,
  CALL_WAIT_MS,
  ROUTES,
  type SaveCustomerRequest,
  type SaveEmployeeRequest,
  type SaveProductRequest,
  type SaveOrderRequest,
  type SendOrderRequest,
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
  type StaffCopy,
  staffCopySchema,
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
    /** What a 404 of the BFF's own shape marks, as `SIGN_UP_WAITING` marks a company that waits for approval; null for none. */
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
type Schema<T> = { safeParse: (value: unknown) => { success: true; data: T } | { success: false } };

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
export type AddResult = { kind: 'added'; reply: AddEmployeeReply } | { kind: 'taken' };

/** A person as the add form gives them: a code left out asks for the next number. */
export type NewPerson = Omit<AddEmployeeRequest, 'code'> & { code?: string };

/** A new code given, or one already taken, or the version moved: none is an error to the form. */
export type ChangeCodeResult =
  { kind: 'changed'; doc: EmployeeDoc } | { kind: 'taken' } | { kind: 'conflict' };

/** An email given or removed, or one already signing someone in, or the version moved. */
export type SetEmailResult =
  { kind: 'set'; doc: EmployeeDoc } | { kind: 'taken' } | { kind: 'conflict' };

/** A waiting company made, with the path it signs in at; or its address made meanwhile. */
export type ApproveSignUpResult = { kind: 'approved'; link: string } | { kind: 'taken' };

/** A company's sign-up sent, with the address it asked for; or that address taken. */
export type SignUpResult = { kind: 'sent'; code: string } | { kind: 'taken' };

/** One's own password changed, with the session that replaces every other; or the current one wrong. */
export type ChangePasswordResult =
  | { kind: 'changed'; session: SessionReply }
  | { kind: 'wrong' }
  | { kind: 'wait'; seconds: number };

/** A photo saved, or the version moved. */
/** A conflict carries the photo as it is now, when the answer held one the shared schema reads. */
export type SavePhotoResult =
  { kind: 'saved'; reply: PhotoReply } | { kind: 'conflict'; current: PhotoReply | null };

/** A staff setup or a person saved, or the version moved: a conflict is a result, not an error. */
/** An order saved, sent, confirmed or cancelled, or the version moved (or a step its state does not
 * allow): a conflict is a result, carrying the order as it is now when the answer held one. */
export type OrderResult =
  { kind: 'done'; doc: OrderDoc } | { kind: 'conflict'; current: OrderDoc | null };
/** A request cancelled or delivered, or the version moved (or a step its state does not allow). */
export type DeliveryResult =
  { kind: 'done'; doc: DeliveryDoc } | { kind: 'conflict'; current: DeliveryDoc | null };

/** An address to send a delivery's photo to, or the request no longer waiting (a 409), as it is now
 * when the answer held it. */
export type PhotoAddressResult =
  { kind: 'address'; url: string } | Extract<DeliveryResult, { kind: 'conflict' }>;
/** How long the picture's one try to its address may take, in milliseconds. */
const PHOTO_SEND_MS = 20_000;
/** How long a call to the back end may wait for its answer: past it the call reads as no answer, so a
 * screen shows "failed, try again" and never a spinner for as long as the network holds the call. */
const SEND_MS = CALL_WAIT_MS;
/** A call that carries a picture up: a company's logo, a person's photo. */
const UPLOAD_MS = CALL_WAIT_MS;
/** A call that carries a whole sheet of rows, each checked and written by the back end. */
const IMPORT_MS = CALL_WAIT_MS;

/** A driver's day closed, or the day moved under the page (another set of requests, or closed
 * already): a 409 is a result, and the page reads the day again. */
export type CloseDayResult = { kind: 'closed'; reconciliation: Reconciliation } | { kind: 'moved' };

/** A staff setup or a person saved, or the version moved: a conflict is a result, not an error. */
export type SaveStaffSetupResult = { kind: 'saved'; doc: StaffSetupDoc } | { kind: 'conflict' };
/** A client's staff setup saved by the operator, or the version moved: a conflict is a result, and the page reads the setup anew. */
export type SaveClientStaffSetupResult =
  { kind: 'saved'; doc: ClientStaffSetupReply } | { kind: 'conflict' };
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
/** A customer saved, or the version moved: a conflict is a result, not an error. */
export type SaveCustomerResult = { kind: 'saved'; doc: CustomerDoc } | { kind: 'conflict' };
/** A customer added with its version, or its code is already in the list: a result, not an error. */
export type AddCustomerResult = { kind: 'added'; doc: CustomerDoc } | { kind: 'taken' };
/** A product added with its version, or its code is already in the list. */
export type AddProductResult = { kind: 'added'; doc: ProductDoc } | { kind: 'taken' };
/** A product saved, or the version moved: a conflict is a result, not an error. */
export type SaveProductResult = { kind: 'saved'; doc: ProductDoc } | { kind: 'conflict' };
export type SaveEmployeeResult = { kind: 'saved'; doc: EmployeeDoc } | { kind: 'conflict' };
export type ArchiveResult = { kind: 'archived'; doc: EmployeeDoc } | { kind: 'conflict' };
export type RestoreResult = { kind: 'restored'; doc: EmployeeDoc } | { kind: 'conflict' };
/** A record deleted (the BFF's marked 404 is the same end: someone deleted it first), or the version moved: a conflict is a result, not an error. */
export type DeleteResult = { kind: 'deleted' } | { kind: 'conflict' };

/** What a services check gives the page: the BFF's answer with the two times the page shows. The
 * BFF's is the round trip of the call, timed here; c-storage's is the BFF's own read of it. */
export type ServicesCheck = ServicesReply & { bffMs: number; checkedAt: number };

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
    as: 'client' | 'operator' = 'client',
    limit = SEND_MS,
  ) {
    const text = body === undefined ? undefined : JSON.stringify(body);
    const code = as === 'client' ? clientCode() : null;
    const handle = as === 'client' ? authId() : operatorAuthId();
    const headers: Record<string, string> = {
      [DEVICE_HEADER]: deviceId(),
      ...(code ? { [CLIENT_HEADER]: code } : {}),
      ...(handle ? { [AUTH_HEADER]: handle } : {}),
      ...(text === undefined ? {} : { 'content-type': 'application/json' }),
    };
    try {
      return await call(path, {
        method,
        headers,
        body: text ?? null,
        signal: AbortSignal.timeout(limit),
      });
    } catch {
      throw new ApiError(null);
    }
  }

  /** A refusal of the calls whose failure names a hop: it keeps whether the BFF's own error shape
   * came back. */
  async function refused(response: Response) {
    const body: unknown = await response.json().catch(() => null);
    return new ApiError(response.status, bffErrorSchema.safeParse(body).success);
  }

  /** What a 404 of the BFF's own shape marks in its `details`, or null for none. */
  async function detailOf(response: Response) {
    const body = (await response.json().catch(() => null)) as { details?: unknown } | null;
    return typeof body?.details === 'string' ? body.details : null;
  }

  /** What a delete's answer is: a 409 a conflict, a 204 or the BFF's marked 404 (already deleted) the
   * end it wanted, anything else an error. */
  async function deleted(response: Response): Promise<DeleteResult> {
    if (response.status === 409) return { kind: 'conflict' };
    if (response.status === 404 && (await detailOf(response)) === RECORD_DELETED) {
      return { kind: 'deleted' };
    }
    if (!response.ok) throw new ApiError(response.status);
    return { kind: 'deleted' };
  }

  /** A 429 as the back end shapes it: the wait it asks, or null for any other answer. */
  async function waitOf(response: Response) {
    const parsed = waitReplySchema.safeParse(await response.json().catch(() => null));
    return parsed.success ? parsed.data.waitSeconds : null;
  }

  async function read<T>(response: Response, schema: Schema<T>) {
    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ApiError(null);
    return parsed.data;
  }

  /** A copy route's answer: the version held is sent in the query, none held sends none. */
  async function copyOf<T>(kind: CopyKind, version: string, schema: Schema<T>) {
    const sent = version === '' ? '' : `?version=${encodeURIComponent(version)}`;
    const response = await send('GET', `${copyRoute(kind)}${sent}`);
    if (!response.ok) throw new ApiError(response.status);
    return await read(response, schema);
  }

  /** The record a 409 carries as it is now, or null when the answer holds none the schema reads. */
  async function currentOf<T>(response: Response, schema: Schema<T>) {
    const body = (await response.json().catch(() => null)) as { current?: unknown } | null;
    const current = schema.safeParse(body?.current);
    return current.success ? current.data : null;
  }

  /** A write to an order: a 409 is a result and keeps the order as it is now. */
  async function orderWrite(method: string, path: string, body: unknown): Promise<OrderResult> {
    const response = await send(method, path, body);
    if (response.status === 409) {
      return { kind: 'conflict', current: await currentOf(response, orderDocSchema) };
    }
    if (response.status === 400) throw await refusedOrder(response);
    if (!response.ok) throw new ApiError(response.status);
    return { kind: 'done', doc: await read(response, orderDocSchema) };
  }

  /** A 400 of a draft's write: the BFF's `details` kept on the error, so the page can say a customer or a product is gone. */
  async function refusedOrder(response: Response) {
    return new ApiError(400, false, null, await detailOf(response));
  }

  return {
    async getConfig(): Promise<ConfigDoc> {
      const response = await send('GET', ROUTES.config);
      if (response.status === 404) throw new ApiError(404, false, null, await detailOf(response));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, configDocSchema);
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

    /** The options a person's own add starts from, with the token that binds their challenge; a 404
     * is passkeys switched off, a 401 no session. */
    async ownPasskeyOptions(): Promise<OptionsReply> {
      const response = await send('POST', signInRoutes.ownPasskeyOptions);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, optionsReplySchema);
    },

    /** Adds the passkey to the signed-in person; a 403 is a session issued too long ago for an add. */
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

    /** Removes every passkey of a person, for the root alone, and ends their sessions; the answer is
     * the count left, none. */
    async removePersonPasskeys(id: string): Promise<number> {
      const response = await send('DELETE', signInRoutes.employeePasskeys(id));
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, personPasskeysReplySchema)).count;
    },

    /** A company asks to start, with no session and no company: a 409 is an address she chose that is
     * taken, kept or already waiting; a 503 a full queue, for the page to say. The answer holds the
     * address the company was given. */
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

    /** Makes the waiting company, as the console's add does but with the root's chosen password; a
     * 409 is an address made meanwhile, and the request stays. */
    async approveSignUp(code: string): Promise<ApproveSignUpResult> {
      const response = await send('POST', signUpRoutes.approve(code), undefined, 'operator');
      if (response.status === 409) return { kind: 'taken' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'approved', link: (await read(response, signUpApprovedReplySchema)).link };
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
      const response = await send(
        'PUT',
        `${ROUTES.pictures}/${kind}`,
        { picture, version, small },
        'client',
        UPLOAD_MS,
      );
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

    /** The options of the fresh touch an add or a remove needs, made for that act. */
    async operatorPasskeyConfirmOptions(act: ConfirmAct): Promise<OptionsReply> {
      const response = await send('POST', passkeyRoutes.confirmOptions, { act }, 'operator');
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
    ): Promise<MakeResult> {
      const body = box === undefined ? { code, name, ownerName } : { code, name, ownerName, box };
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
        UPLOAD_MS,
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
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, staffSetupDocSchema) };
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
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, clientStaffSetupReplySchema) };
    },

    async listEmployees(): Promise<Employee[]> {
      const response = await send('GET', ROUTES.employees);
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, employeeListReplySchema)).employees;
    },

    async getEmployee(id: string): Promise<EmployeeDoc> {
      const response = await send('GET', employeeRoutes.one(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, employeeDocSchema);
    },

    /** The staff copy: the setup and every person when the version sent is not the BFF's, or "no
     * change" when it is. No version is none held. */
    async staffCopy(version: string): Promise<StaffCopy> {
      return await copyOf('staff', version, staffCopySchema);
    },

    /** The customers' copy, as the staff copy is: every customer with its version, or "no change". */
    async customersCopy(version: string): Promise<CustomersCopy> {
      return await copyOf('customers', version, customersCopySchema);
    },

    /** The products' copy, as the customers' is. */
    async productsCopy(version: string): Promise<ProductsCopy> {
      return await copyOf('products', version, productsCopySchema);
    },

    /** A code already taken is a result: the form says so and keeps what was typed. */
    async addEmployee(request: NewPerson): Promise<AddResult> {
      const response = await send('POST', ROUTES.employees, request);
      if (response.status === 409) return { kind: 'taken' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'added', reply: await read(response, addEmployeeReplySchema) };
    },

    /** The root's: up to a call's rows, each added as one add by hand but without a sign-in. One
     * result for each row, in order; a refused row is a result, not an error. */
    async importEmployees(rows: AddEmployeeRequest[]): Promise<ImportEmployeesReply> {
      const response = await send('POST', IMPORT_ROUTE, { rows }, 'client', IMPORT_MS);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, importEmployeesReplySchema);
    },

    /** Whoever may see customers: every customer of the company, in code order. */
    async listCustomers(): Promise<Customer[]> {
      const response = await send('GET', ROUTES.customers);
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, customerListReplySchema)).customers;
    },

    /** One customer with the version it was read at; `null` when the company holds none by that id. */
    async getCustomer(id: string): Promise<CustomerDoc | null> {
      const response = await send('GET', customerRoutes.one(id));
      if (response.status === 404) return null;
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, customerDocSchema);
    },

    /** A save over the version read; a 409 is a result, and the page offers to read it again. */
    async saveCustomer(id: string, request: SaveCustomerRequest): Promise<SaveCustomerResult> {
      const response = await send('PUT', customerRoutes.one(id), request);
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, customerDocSchema) };
    },

    /** Whoever may add customers adds one customer as the import's row would be: a code already in
     * the list is a result, and the page says so and keeps what was typed. */
    async addCustomer(request: AddCustomerRequest): Promise<AddCustomerResult> {
      const response = await send('POST', ROUTES.customers, request);
      if (response.status === 409) return { kind: 'taken' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'added', doc: await read(response, customerDocSchema) };
    },

    /** A delete for good over the version read: a 409 is a result, and so is the BFF's marked 404 (someone deleted it first); any other 404 is an error. */
    async deleteCustomer(id: string, version: string): Promise<DeleteResult> {
      return await deleted(await send('DELETE', customerRoutes.one(id), { version }));
    },

    /** Whoever may see products: every product of the company, in code order. */
    async listProducts(): Promise<Product[]> {
      const response = await send('GET', ROUTES.products);
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, productListReplySchema)).products;
    },

    /** One product with the version it was read at; `null` when the company holds none by that id. */
    async getProduct(id: string): Promise<ProductDoc | null> {
      const response = await send('GET', productRoutes.one(id));
      if (response.status === 404) return null;
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, productDocSchema);
    },

    /** A save over the version read; a 409 is a result, and the page offers to read it again. */
    async saveProduct(id: string, request: SaveProductRequest): Promise<SaveProductResult> {
      const response = await send('PUT', productRoutes.one(id), request);
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, productDocSchema) };
    },

    /** As the customers' delete is. */
    async deleteProduct(id: string, version: string): Promise<DeleteResult> {
      return await deleted(await send('DELETE', productRoutes.one(id), { version }));
    },

    /** As the customers' add is. */
    async addProduct(request: AddProductRequest): Promise<AddProductResult> {
      const response = await send('POST', ROUTES.products, request);
      if (response.status === 409) return { kind: 'taken' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'added', doc: await read(response, productDocSchema) };
    },

    /** The root's: up to a call's rows, one result for each in order; a refused row is a result,
     * not an error. */
    async importCustomers(rows: ImportCustomerRow[]): Promise<ImportCustomersReply> {
      const response = await send(
        'POST',
        listImportRoute('customers'),
        { rows },
        'client',
        IMPORT_MS,
      );
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, importCustomersReplySchema);
    },

    /** The root's, as the customers' import is. */
    async importProducts(rows: ImportProductRow[]): Promise<ImportProductsReply> {
      const response = await send(
        'POST',
        listImportRoute('products'),
        { rows },
        'client',
        IMPORT_MS,
      );
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, importProductsReplySchema);
    },

    /** The orders of the days `from` to `to` (at most a week), newest first. */
    async listOrders(from: string, to: string): Promise<Order[]> {
      const response = await send('GET', orderRoutes.list(from, to));
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, orderListReplySchema)).orders;
    },

    async getOrder(day: string, id: string): Promise<OrderDoc> {
      const response = await send('GET', orderRoutes.one(day, id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, orderDocSchema);
    },

    /** Who acted on an order and on each delivery it had, newest first, whole, for whoever may see
     * orders. A 503 is the log not answering. */
    async orderHistory(day: string, id: string): Promise<OrderHistoryReply> {
      const response = await send('GET', orderRoutes.history(day, id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, orderHistoryReplySchema);
    },

    /** A first save: the BFF gives the order its number. */
    async createOrder(request: SaveOrderRequest): Promise<OrderDoc> {
      const response = await send('POST', ROUTES.orders, request);
      if (response.status === 400) throw await refusedOrder(response);
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, orderDocSchema);
    },

    /** A draft saved again over the version read. */
    async saveOrder(day: string, id: string, request: SaveOrderRequest): Promise<OrderResult> {
      return await orderWrite('PUT', orderRoutes.one(day, id), request);
    },

    /** A draft confirmed with its driver and day: the order and its request are made together. */
    async confirmOrder(day: string, id: string, request: SendOrderRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.confirm(day, id), request);
    },

    /** A confirmed order whose request was cancelled, sent again as a new request. */
    async sendOrder(day: string, id: string, request: SendOrderRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.send(day, id), request);
    },

    async cancelOrder(day: string, id: string, request: CancelRequest): Promise<OrderResult> {
      return await orderWrite('POST', orderRoutes.cancel(day, id), request);
    },

    /** The requests of one day. */
    async listDeliveries(day: string): Promise<DeliveryRequest[]> {
      const response = await send('GET', deliveryRoutes.list(day));
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, deliveryListReplySchema)).deliveries;
    },

    async getDelivery(day: string, id: string): Promise<DeliveryDoc> {
      const response = await send('GET', deliveryRoutes.one(day, id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, deliveryDocSchema);
    },

    async cancelDelivery(day: string, id: string, request: CancelRequest): Promise<DeliveryResult> {
      const response = await send('POST', deliveryRoutes.cancel(day, id), request);
      if (response.status === 409) {
        return { kind: 'conflict', current: await currentOf(response, deliveryDocSchema) };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'done', doc: await read(response, deliveryDocSchema) };
    },

    /** The signed-in driver's own requests of one day. */
    async myDeliveries(day: string): Promise<DeliveryRequest[]> {
      const response = await send('GET', deliveryRoutes.mine(day));
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, deliveryListReplySchema)).deliveries;
    },

    /** A request marked delivered once its photo was sent, by its own driver; a 409 carries it as
     * it is now. */
    async deliver(day: string, id: string, request: DeliverSentRequest): Promise<DeliveryResult> {
      const response = await send('POST', deliveryRoutes.deliver(day, id), request);
      if (response.status === 409) {
        return { kind: 'conflict', current: await currentOf(response, deliveryDocSchema) };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'done', doc: await read(response, deliveryDocSchema) };
    },

    /** Where the photo of a waiting request may be sent; a 409 carries the request as it is now. */
    async askPhotoAddress(
      day: string,
      id: string,
      request: PhotoAddressRequest,
    ): Promise<PhotoAddressResult> {
      const response = await send('POST', deliveryRoutes.photoAddress(day, id), request);
      if (response.status === 409) {
        return { kind: 'conflict', current: await currentOf(response, deliveryDocSchema) };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'address', url: (await read(response, photoAddressReplySchema)).url };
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
          signal: AbortSignal.timeout(PHOTO_SEND_MS),
        });
      } catch {
        throw new ApiError(null);
      }
      if (!response.ok) throw new ApiError(response.status);
    },

    /** The address a delivered request's photo is read from. */
    async getDeliveryPhoto(day: string, id: string): Promise<PhotoAddressReply> {
      const response = await send('GET', deliveryRoutes.photo(day, id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, photoAddressReplySchema);
    },

    /** The drivers' days closed on one day. */
    async listReconciliations(day: string): Promise<Reconciliation[]> {
      const response = await send('GET', reconciliationRoutes.list(day));
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, reconciliationListReplySchema)).reconciliations;
    },

    /** A driver's day closed with the requests the page showed and the cash handed in. */
    async closeDay(
      day: string,
      driverId: string,
      request: CloseDayRequest,
    ): Promise<CloseDayResult> {
      const response = await send('POST', reconciliationRoutes.close(day, driverId), request);
      if (response.status === 409) return { kind: 'moved' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'closed', reconciliation: await read(response, reconciliationSchema) };
    },

    /** The people the office may name as a driver: active, and allowed to deliver. */
    async listDrivers(): Promise<Driver[]> {
      const response = await send('GET', ROUTES.drivers);
      if (!response.ok) throw new ApiError(response.status);
      return (await read(response, driverListReplySchema)).drivers;
    },

    async saveEmployee(id: string, request: SaveEmployeeRequest): Promise<SaveEmployeeResult> {
      const response = await send('PUT', employeeRoutes.one(id), request);
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', doc: await read(response, employeeDocSchema) };
    },

    /** The root's: `null` asks the BFF to make one. The answer is the password, shown once. */
    async setPassword(id: string, password: string | null): Promise<SetPasswordReply> {
      const response = await send('PUT', employeeRoutes.password(id), { password });
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, setPasswordReplySchema);
    },

    /** The root's. A 409 that carries the newer person is a moved version, any other is a code
     * already taken. */
    async changeCode(id: string, request: ChangeCodeRequest): Promise<ChangeCodeResult> {
      const response = await send('PUT', employeeRoutes.code(id), request);
      if (response.status === 409) {
        const body = (await response.json().catch(() => null)) as object | null;
        return body !== null && 'current' in body ? { kind: 'conflict' } : { kind: 'taken' };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'changed', doc: await read(response, employeeDocSchema) };
    },

    /** The root's. A 409 that carries the newer person is a moved version, any other is an email
     * already signing someone in. No mail is sent whatever the answer. */
    async setEmail(id: string, request: SetEmailRequest): Promise<SetEmailResult> {
      const response = await send('PUT', signInRoutes.email(id), request);
      if (response.status === 409) {
        const body = (await response.json().catch(() => null)) as object | null;
        return body !== null && 'current' in body ? { kind: 'conflict' } : { kind: 'taken' };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'set', doc: await read(response, employeeDocSchema) };
    },

    /** The root's: a QR code for one sign-in, which cancels the last. */
    async issueQr(id: string): Promise<IssueQrReply> {
      const response = await send('POST', signInRoutes.issueQr(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, issueQrReplySchema);
    },

    /** The root's: the invitation to a person, a message's link that signs them in once for three days,
     * which cancels the last QR code or invitation. */
    async issueInvite(id: string): Promise<IssueQrReply> {
      const response = await send('POST', signInRoutes.issueInvite(id));
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, issueQrReplySchema);
    },

    /** A phone opening a QR code's link: a 401 is a code used before, or past its time. */
    async signInQr(id: string, secret: string): Promise<SessionReply> {
      const response = await send('POST', signInRoutes.qr, { id, secret });
      if (!response.ok) throw new ApiError(response.status);
      return await read(response, sessionReplySchema);
    },

    /** The key a sign-up left on this phone, traded once for the owner's sign-in after the approval: a
     * 401 is a key spent, past its 7 days, or one the company does not hold, said one way for all. */
    async tradeSignUpKey(secret: string): Promise<SessionReply> {
      const response = await send('POST', signInRoutes.signUpKey, { secret });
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

    async savePhoto(id: string, request: SavePhotoRequest): Promise<SavePhotoResult> {
      const response = await send('PUT', employeeRoutes.photo(id), request, 'client', UPLOAD_MS);
      if (response.status === 409) {
        const body = (await response.json().catch(() => null)) as { current?: unknown } | null;
        const current = photoReplySchema.safeParse(body?.current);
        return { kind: 'conflict', current: current.success ? current.data : null };
      }
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'saved', reply: await read(response, photoReplySchema) };
    },

    async archiveEmployee(id: string, version: string): Promise<ArchiveResult> {
      const response = await send('POST', employeeRoutes.archive(id), { version });
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'archived', doc: await read(response, employeeDocSchema) };
    },

    async restoreEmployee(id: string, version: string): Promise<RestoreResult> {
      const response = await send('POST', employeeRoutes.restore(id), { version });
      if (response.status === 409) return { kind: 'conflict' };
      if (!response.ok) throw new ApiError(response.status);
      return { kind: 'restored', doc: await read(response, employeeDocSchema) };
    },

    // Only the BFF's marked 404 reads as deleted, a person already gone; any other 404 is an error.
    async deleteEmployee(id: string, version: string): Promise<DeleteResult> {
      return await deleted(await send('POST', employeeRoutes.delete(id), { version }));
    },
  };
}

export type Api = ReturnType<typeof createApi>;
