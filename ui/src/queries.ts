import { type QueryKey, QueryClient } from '@tanstack/react-query';
import type { CopyName } from '@credo/shared';
import type { Api, DeliveryResult, OrderResult } from './api';
import { dropCopy } from './copies';

/** A new query client, its defaults keeping what the app did before it had one: no retry, no read on
 * the tab's focus or the network's return, and every mount reads again (`staleTime: 0`), the last
 * data drawn meanwhile. One per signed-in app, and one per test and per gallery scene, since each
 * draws its own app. */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        staleTime: 0,
      },
    },
  });
}

/** What the staff pages' other reads hold of a person: the setup and import pages and a
 * person's photo and passkeys. The staff copy itself, `['employees']`, is not here: a write the
 * page makes puts its answer into the copy, and the copy is checked by its own rules. */
const PEOPLE_READS: QueryKey[] = [
  ['employee-photo'],
  ['own-photo'],
  ['employee-passkeys'],
  ['import-staff'],
  ['staff-setup'],
  ['staff-setup-doc'],
];
/** The writes whose answer is not the person's doc: the copy is marked, and the next visit checks. */
const PEOPLE: QueryKey[] = [['employees'], ...PEOPLE_READS];
/** What the import pages read: the codes a list holds. */
const LIST_CODES: QueryKey[] = [['list-codes']];
/** What an order, its request or a day's close changes: every day held is marked, and the next visit
 * checks them all, so an act marks them only where it must (`ANSWERS_BOTH`). */
const DAYS: QueryKey[] = [['orders'], ['deliveries']];
const CLIENTS: QueryKey[] = [['clients'], ['clients-boxes']];
const OPERATORS: QueryKey[] = [['operators']];

/** A call that makes no read stale: a read, or a write whose answer no other screen holds. */
const NOTHING: QueryKey[] = [];

/** What an act that can move an order's goods leaves stale: the days, and the figures of a product, which the page of a product reads again at its next visit, and the copy of the figures, which the product list reads again at its next visit. */
const MOVES_GOODS: QueryKey[] = [...DAYS, ['product-stock'], ['stock']];

/** Which reads a call makes stale, by the call's name: what another screen shows after it. Every call
 * of the api is here, so a new one left off does not compile. */
const STALE_AFTER = {
  // These answer with the person's doc, which the page puts into the copy.
  addEmployee: PEOPLE_READS,
  saveEmployee: PEOPLE_READS,
  setEmail: PEOPLE_READS,
  archiveEmployee: PEOPLE_READS,
  restoreEmployee: PEOPLE_READS,
  deleteEmployee: PEOPLE_READS,
  importEmployees: PEOPLE,
  nameStaff: PEOPLE,
  firstSetup: PEOPLE,
  setPassword: PEOPLE,
  savePhoto: PEOPLE_READS,
  removePhoto: PEOPLE_READS,
  removePersonPasskeys: PEOPLE,
  saveStaffSetup: PEOPLE,
  // The own fields reach every list's page by the copy `list-fields`, which the save empties.
  saveCustomerSetup: [['list-fields']],
  saveProductSetup: [['list-fields']],
  saveDocumentFields: [['list-fields']],
  // read by its own page alone, which puts the saved doc in
  saveDocumentSetup: NOTHING,
  saveFlowSetup: [['list-fields']],
  savePresses: [['list-fields']],
  // An add or a save answers with the record's doc, which the page puts into the list's copy.
  importCustomers: LIST_CODES,
  importProducts: LIST_CODES,
  confirmOrder: MOVES_GOODS,
  sendOrder: MOVES_GOODS,
  cancelOrder: MOVES_GOODS,
  reopenOrder: MOVES_GOODS,
  moveOrderStatus: MOVES_GOODS,
  countOrder: MOVES_GOODS,
  answerShort: MOVES_GOODS,
  moveDeliveryStatus: MOVES_GOODS,
  cancelDelivery: MOVES_GOODS,
  failDelivery: MOVES_GOODS,
  receiveOrderBack: MOVES_GOODS,
  returnOrder: MOVES_GOODS,
  sendOrderOutside: MOVES_GOODS,
  outsideDelivered: MOVES_GOODS,
  mendCarrier: DAYS,
  markDelivered: MOVES_GOODS,
  moveDelivery: DAYS,
  changeDriver: DAYS,
  changeDayDriver: DAYS,
  setDriverNote: DAYS,
  orderRound: [['rounds']],
  setPoint: DAYS,
  saveDeliveryFields: DAYS,
  correctOrder: DAYS,
  seenOrder: DAYS,
  markOrderUrgent: DAYS,
  saveOrderFields: DAYS,
  addOrderMemo: DAYS,
  // the history gains a line with no version of the order moved
  deleteOrderMemo: [...DAYS, ['order-history']],
  recordPayment: DAYS,
  cancelPayment: DAYS,
  seenDelivery: DAYS,
  deliver: MOVES_GOODS,
  closeDay: MOVES_GOODS,
  countStock: [['product-stock'], ['stock']],
  receiveStock: [['product-stock'], ['stock']],
  putPhoto: [['delivery-photo']],
  photoSent: [['delivery-photo']],
  orderPhotoSent: [['order-photos']],
  ownPasskeyAdd: [['own-passkeys']],
  ownPasskeyRemove: [['own-passkeys']],
  makeClient: CLIENTS,
  deleteClient: CLIENTS,
  moveClient: CLIENTS,
  setRootPassword: CLIENTS,
  addOperator: OPERATORS,
  deleteOperator: OPERATORS,
  newOperatorLink: OPERATORS,
  operatorPasskeyAdd: [['operator-passkeys']],
  operatorPasskeyRemove: [['operator-passkeys']],
  // These make no read stale: a read, or a write no other screen reads.
  getConfig: NOTHING,
  signIn: NOTHING,
  signInMethods: NOTHING,
  passkeyOptions: NOTHING,
  passkeySignIn: NOTHING,
  ownPasskeyOptions: NOTHING,
  ownPasskeys: NOTHING,
  ownPasskeyRename: NOTHING,
  personPasskeys: NOTHING,
  personHistory: NOTHING,
  personHistoryBy: NOTHING,
  ownActs: NOTHING,
  ownPassword: NOTHING,
  ownPhoto: NOTHING,
  signUp: NOTHING,
  listSignUps: NOTHING,
  approveSignUp: NOTHING,
  refuseSignUp: NOTHING,
  signOut: NOTHING,
  quietFirstSetup: NOTHING,
  me: NOTHING,
  saveConfig: NOTHING,
  savePicture: NOTHING,
  operatorPasskeyOptions: NOTHING,
  operatorPasskeySignIn: NOTHING,
  operatorJoinOptions: NOTHING,
  operatorJoin: NOTHING,
  operatorSignOut: NOTHING,
  operatorMe: NOTHING,
  operatorServices: NOTHING,
  operatorBoxes: NOTHING,
  companiesOfPhone: NOTHING,
  operatorPasskeys: NOTHING,
  operatorPasskeyConfirmOptions: NOTHING,
  operatorPasskeyAddOptions: NOTHING,
  operatorPasskeyRename: NOTHING,
  listOperators: NOTHING,
  getStaffSwitches: NOTHING,
  setStaffSwitches: NOTHING,
  getClientSignInMethods: NOTHING,
  setClientSignInMethods: NOTHING,
  getSettingsShown: NOTHING,
  setSettingsShown: NOTHING,
  getFlow: NOTHING,
  getStock: NOTHING,
  setFlow: NOTHING,
  getClientPresses: NOTHING,
  setClientPresses: NOTHING,
  getClientSettings: NOTHING,
  setClientSettings: NOTHING,
  setClientPicture: NOTHING,
  copyClientPicture: NOTHING,
  getClientStaffSetup: NOTHING,
  getClientCustomerSetup: NOTHING,
  setClientCustomerSetup: NOTHING,
  getClientProductSetup: NOTHING,
  setClientProductSetup: NOTHING,
  getClientDocumentSetup: NOTHING,
  setClientDocumentSetup: NOTHING,
  getClientDocumentFields: NOTHING,
  setClientDocumentFields: NOTHING,
  setClientStaffSetup: NOTHING,
  listClients: NOTHING,
  getStaffSetup: NOTHING,
  getCustomerSetup: NOTHING,
  getProductSetup: NOTHING,
  getDocumentSetup: NOTHING,
  getDocumentFields: NOTHING,
  getFlowSetup: NOTHING,
  getPresses: NOTHING,
  checkCopies: NOTHING,
  staffCopy: NOTHING,
  customersCopy: NOTHING,
  productsCopy: NOTHING,
  stockCopy: NOTHING,
  roundsCopy: NOTHING,
  listFieldsCopy: NOTHING,
  saveCustomer: NOTHING,
  deleteCustomer: LIST_CODES,
  addCustomer: NOTHING,
  saveProduct: NOTHING,
  deleteProduct: LIST_CODES,
  addProduct: NOTHING,
  // A first save and a save answer with the order's doc, which the page puts into its day's copy.
  createOrder: NOTHING,
  saveOrder: NOTHING,
  orderHistory: NOTHING,
  ordersCopy: NOTHING,
  deliveriesCopy: NOTHING,
  closedDaysCopy: NOTHING,
  askPhotoAddress: NOTHING,
  askOrderPhotoAddress: NOTHING,
  getOrderPhotos: NOTHING,
  getNotePhotos: NOTHING,
  getDeliveryPhoto: NOTHING,
  pictureIsGone: NOTHING,
  issueQr: NOTHING,
  issueOwnQr: NOTHING,
  issueInvite: NOTHING,
  giveTrackingLink: NOTHING,
  removeTrackingLink: NOTHING,
  getTrackedShop: NOTHING,
  getTracked: NOTHING,
  signInQr: NOTHING,
  changePassword: NOTHING,
  getPhoto: NOTHING,
} satisfies Record<keyof Api, QueryKey[]>;

/** The acts that write an order and its request. One that is done answers both, which the page puts into
 * their days' copies, so no day is marked; one that failed may have written the first, and one refused over
 * a newer record found the copies behind. (A day's close answers neither record: it always marks.) */
const ANSWERS_BOTH: ReadonlySet<string> = new Set<keyof Api>([
  'confirmOrder',
  'sendOrder',
  'cancelOrder',
  'reopenOrder',
  'moveOrderStatus',
  'countOrder',
  'answerShort',
  'moveDeliveryStatus',
  'cancelDelivery',
  'failDelivery',
  'receiveOrderBack',
  'returnOrder',
  'sendOrderOutside',
  'outsideDelivered',
  'mendCarrier',
  'markDelivered',
  'moveDelivery',
  'changeDriver',
  'setDriverNote',
  'setPoint',
  'saveDeliveryFields',
  'correctOrder',
  'seenOrder',
  'markOrderUrgent',
  'saveOrderFields',
  'addOrderMemo',
  'deleteOrderMemo',
  'recordPayment',
  'cancelPayment',
  'seenDelivery',
  'deliver',
]);
const isDone = (answer: unknown) =>
  (answer as OrderResult | DeliveryResult | undefined)?.kind === 'done';

/** The writes made away from a list that change what it draws and answer none of its docs: the staff
 * setup, the own fields of the lists and the three imports. The copy is emptied, not marked, so the list never draws the old one
 * while it reads the new. */
const DROPS_COPY: Partial<Record<keyof Api, CopyName>> = {
  saveStaffSetup: 'staff',
  saveCustomerSetup: 'list-fields',
  saveProductSetup: 'list-fields',
  saveDocumentFields: 'list-fields',
  saveFlowSetup: 'list-fields',
  savePresses: 'list-fields',
  importEmployees: 'staff',
  nameStaff: 'staff',
  firstSetup: 'staff',
  importCustomers: 'customers',
  importProducts: 'products',
};

/** The writes of a driver's day (its order, its change of driver), which answer no record and are pressed on the page
 * that draws them: it reads again at once, and the call ends when it has. */
const READ_AT_ONCE: ReadonlySet<string> = new Set<keyof Api>(['orderRound', 'changeDayDriver']);

/** The api, each write followed by marking the reads it changes stale, failed or not, so a screen that holds them
 * reads again at its next visit. Marked only: a page open now reads again when it says so. */
export function withStaleMarks(api: Api, client: QueryClient): Api {
  return new Proxy(api, {
    get(target, name: string, receiver) {
      const call = Reflect.get(target, name, receiver) as (...args: unknown[]) => unknown;
      const keys = STALE_AFTER[name as keyof Api] as readonly unknown[][] | undefined;
      if (!keys?.length) return call;
      return async (...args: unknown[]) => {
        let answer: unknown;
        try {
          answer = await call.apply(target, args);
          return answer;
        } finally {
          const drops = DROPS_COPY[name as keyof Api];
          if (drops) void dropCopy(client, drops);
          // a done act answers its days, which the page puts into their copies; the product's figures it does not answer
          const marked =
            ANSWERS_BOTH.has(name) && isDone(answer)
              ? keys.filter((key) => !DAYS.includes(key as QueryKey))
              : keys;
          for (const queryKey of marked) {
            if (READ_AT_ONCE.has(name)) await client.invalidateQueries({ queryKey });
            else void client.invalidateQueries({ queryKey, refetchType: 'none' });
          }
        }
      };
    },
  });
}
