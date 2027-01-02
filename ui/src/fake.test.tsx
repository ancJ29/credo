import { firstMade } from '../tests/made';
import { driversIn, employeesOf, personOf, versionOf } from '../tests/staff';
import {
  baseSetup,
  type Line,
  PARTS_MAX,
  stockReplySchema,
  copySentTo,
  type StoredDeliveries,
  dayCopy,
  codeCandidates,
  passwordIsValid,
  assignColourSlot,
  addDays,
  DAY_CLOSED,
  GONE_CUSTOMER,
  goneProduct,
  addEmployeeReplySchema,
  PERMISSIONS,
  clientListReplySchema,
  closeRequestFor,
  ORDER_DATE_REFUSED,
  DELIVER_DATE_REFUSED,
  driverDay,
  RECONCILE_OFF,
  importEmployeesReplySchema,
  firstSetupReplySchema,
  nameStaffReplySchema,
  importCustomersReplySchema,
  importProductsReplySchema,
  savedDeliverySchema,
  savedOrderSchema,
  ordersCopySchema,
  closedDaysCopySchema,
  deliveriesCopySchema,
  reconciliationSchema,
  TOTAL_MAX,
  configDocSchema,
  createClientReplySchema,
  savedEmployeeSchema,
  copiesReplySchema,
  staffCopySchema,
  customersCopySchema,
  listFieldsCopySchema,
  documentSetupDocSchema,
  listSetupDocSchema,
  productsCopySchema,
  stockCopySchema,
  savedCustomerSchema,
  savedProductSchema,
  authenticationResponseSchema,
  issueQrReplySchema,
  joinOptionsReplySchema,
  meReplySchema,
  ownPasskeyListReplySchema,
  ownPasskeyRemovedReplySchema,
  OWN_ACTS,
  ownActsReplySchema,
  ownPasswordReplySchema,
  ownHistoryReplySchema,
  personActorId,
  orderHistoryReplySchema,
  personHistoryReplySchema,
  personPasskeysReplySchema,
  clientLinkPath,
  SIGN_UP_WAITING,
  SIGN_UPS_WAITING_MAX,
  signUpListReplySchema,
  operatorMeReplySchema,
  operatorSessionReplySchema,
  servicesReplySchema,
  optionsReplySchema,
  signInMethodsReplySchema,
  passkeyListReplySchema,
  photoAddressReplySchema,
  messagePhotosReplySchema,
  deliveryPhotoReplySchema,
  photoAddressRequestOf,
  photoReplySchema,
  registrationResponseSchema,
  sessionReplySchema,
  deleteClientReplySchema,
  rootPasswordReplySchema,
  addOperatorReplySchema,
  operatorLinkReplySchema,
  ownerPhoneReplySchema,
  operatorListReplySchema,
  setPasswordReplySchema,
  newestOrdersFirst,
  dayCode,
  ORDER_NUMBERING,
  REQUEST_NUMBERING,
  clientStaffSetupReplySchema,
  staffSetupDocSchema,
  staffSwitchesReplySchema,
  clientFlowReplySchema,
  pressesDocSchema,
  clientPressesDocSchema,
  settingsFileOf,
  clientSettingsShownReplySchema,
  DEFAULT_LINE,
  clientSignInMethodsReplySchema,
  CREDO_COLOUR,
  NO_FIELDS,
  STARTING_SHOWN,
  STARTING_SIGN_IN_METHODS,
  STARTING_SWITCHES,
  NO_SWITCHES,
  idSchema,
  ULID,
  newFiledId,
  customerIdOf,
  NOTE_MAX,
  WRONG_DATE,
  madeOn,
  PREFIX_TAKEN,
  priceSightOf,
  paymentShown,
  paymentStateOf,
  withheldFrom,
  customerLinkReplySchema,
  trackedReplySchema,
} from '@credo/shared';
import {
  DEMO_RECONCILIATIONS,
  DEMO_CLIENTS,
  DEMO_CODE,
  DEMO_COLLEAGUE_ID,
  DEMO_CONFIG,
  DEMO_LOGO,
  DEMO_CUSTOMER_FIELDS,
  DEMO_PRODUCT_FIELDS,
  DEMO_DELIVERIES,
  DEMO_DELIVERY_PHOTOS,
  DEMO_DRIVER_QR_SECRET,
  DEMO_CUSTOMERS,
  DEMO_EMPLOYEES,
  DEMO_INVITED_NAME,
  DEMO_JOIN_TOKEN,
  DEMO_MADE_TAG,
  DEMO_STAFF_SWITCHES,
  DEMO_OPERATOR_ID,
  DEMO_PASSKEYS,
  DEMO_PERSON_PASSKEYS,
  DEMO_SIGN_UPS,
  DEMO_ORDERS,
  OWN_LINE_STATUSES_STORIES,
  OWN_STOCK_QUANTITY,
  OWN_LINE_STOCK_STORIES,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  DEMO_PHOTOS,
  DEMO_QR_SECRET,
  DEMO_ROOT_NAME,
  DEMO_SERVICES,
  DEMO_STAFF_SETUP,
  DEMO_WALK_PROOF,
  OPERATOR_NAME,
  demoId,
} from '@credo/shared/demo';
import { closedOn, dayOf, deliveryAt, mineOn, requestsOn, versionAt } from '../tests/deliveries';
import { screen } from '@testing-library/react';
import { confirmThenSend } from '../tests/give';
import userEvent from '@testing-library/user-event';
import { parseQr } from '@credo/shared';
import { describe, expect, it, vi } from 'vitest';
import { docIn, docsIn, recordsIn } from '../tests/lists';
import { orderAt, orderDocsOn, weekOf } from '../tests/orders';
import { drawApp } from '../tests/render';
import { type Api, ApiError } from './api';
import { newId } from './ids';

/** A delivery's id as a page makes it at the press, from its own date. */
const deliveryId = () => newFiledId('deliveries', DEMO_TODAY, newId());
/** The code the data set's next order of a day is given, `after` more having been made since, and the next request's. */
const nextOrderCode = (day: string, after = 0) =>
  dayCode(ORDER_NUMBERING, day, DEMO_ORDERS.filter((one) => one.day === day).length + 1 + after);
const nextRequestCode = (day: string, after = 0) =>
  dayCode(
    REQUEST_NUMBERING,
    day,
    DEMO_DELIVERIES.filter((one) => madeOn(one.id) === day).length + 1 + after,
  );
import { App } from './App';
import { DICTIONARIES } from './i18n';
import { createFakeApi, createFakePasskeys, fakeParts, parseCue } from './fake';
import { CALL_RIGHTS } from './fakeRights';
import { PasskeyNotGiven } from './passkeys';
import {
  DEMO_OWN_LINE,
  DEMO_PREPARED_LINE,
  DEMO_TURNS,
  DEMO_WAREHOUSE_LINE,
} from '@credo/shared/demo';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
/** A version no record of the fake was ever at. */
const OLD = demoId(9999);
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

const memory = (initial: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

/** A fake whose device holds the handles `held` names. */
const fake = (cue = '', held: { client?: string; operator?: string } = {}, drift = false) =>
  createFakeApi({
    device: { authId: () => held.client ?? null, operatorAuthId: () => held.operator ?? null },
    cue: parseCue(cue || null),
    drift,
  });

const CREDENTIAL = {
  id: 'k',
  rawId: 'k',
  type: 'public-key' as const,
  response: {},
  clientExtensionResults: {},
};
const CONFIRM = { token: 'fake.token', response: CREDENTIAL };
const DEMO_PHOTO = Object.values(DEMO_PHOTOS)[0];

/** What the operator does to a company's methods on the page: reads them and saves them with
 * `change` laid over, as a fake whose device holds the operator's handle. */
const operatorSets = async (
  api: ReturnType<typeof fake>,
  change: Partial<Record<'code' | 'email' | 'qr' | 'passkey', boolean>>,
) => {
  const now = await api.getClientSignInMethods(DEMO_CODE);
  const saved = await api.setClientSignInMethods(DEMO_CODE, {
    methods: { ...now.methods, ...change },
    version: now.version,
  });
  expect(saved.kind).toBe('saved');
};
/** The handles of a root's tab that is also the operator's: the console and the app share it. */
const BOTH = { client: 'fake.session', operator: 'fake.operator' };

const status = async (answer: Promise<unknown>) =>
  await answer.then(
    () => 'answered',
    (error: unknown) => (error instanceof ApiError ? error.status : 'not an ApiError'),
  );

describe('the fake’s customer links, refused as the server refuses them', () => {
  const owed = DEMO_CUSTOMERS[0].id;

  it('gives none while the company has not ticked it, to nobody unnamed, and keeps the phone from a stranger', async () => {
    const api = fake('', { client: 'fake.session' });
    expect(await status(api.giveTrackingLink(owed))).toBe(400);
    const { config, version } = await api.getConfig();
    await api.saveConfig(
      { ...config, customerTracking: { on: false, phone: '0907500001' } },
      version,
    );
    expect((await api.getTrackedShop('demo')).config.customerTracking).toEqual({ on: false });
    const off = await api.getConfig();
    await api.saveConfig({ ...off.config, customerTracking: { on: true } }, off.version);
    expect(await status(api.giveTrackingLink('missing'))).toBe(404);
    expect(await status(api.removeTrackingLink('missing'))).toBe(404);
    expect(await status(api.getTracked('demo', 'no link'))).toBe(401);
  });

  it('asks both rights of whoever makes one', async () => {
    const clerk = DEMO_EMPLOYEES[3];
    const staff = fake('', { client: `fake.session.${clerk.id}` });
    const may = (await staff.me()).user.permissions;
    const both = may['customers.canEdit'] && may['orders.canView'];
    expect(await status(staff.giveTrackingLink(owed))).toBe(both ? 400 : 403);
  });
});

describe('the fake Api', () => {
  it('Every answer of the fake `Api` parses under the shared schema the real answer is read with', async () => {
    const api = fake('', { client: 'fake.session', operator: 'fake.operator' });
    const staff = fake('', { client: `fake.session.${DEMO_EMPLOYEES[3]?.id}` });
    const id = DEMO_EMPLOYEES[3]?.id;
    const checked: Record<string, boolean> = {};
    const parses = (
      name: string,
      schema: { safeParse: (v: unknown) => { success: boolean } },
      answer: unknown,
    ) => {
      checked[name] = schema.safeParse(answer).success;
    };
    parses('getConfig', configDocSchema, await api.getConfig());
    parses('signIn', sessionReplySchema, await api.signIn(DEMO_ROOT_NAME, 'pw'));
    parses(
      'signIn staff',
      sessionReplySchema,
      await api.signIn(DEMO_EMPLOYEES[0]?.code ?? '', 'pw'),
    );
    parses('me', meReplySchema, await api.me());
    parses('me staff', meReplySchema, await staff.me());
    parses('signInMethods', signInMethodsReplySchema, await api.signInMethods());
    parses('passkeyOptions', optionsReplySchema, await api.passkeyOptions());
    const offered = await api.ownPasskeyOptions('pw');
    parses('ownPasskeyOptions', optionsReplySchema, offered.kind === 'options' && offered.reply);
    parses('personPasskeys', personPasskeysReplySchema, {
      count: await api.personPasskeys(DEMO_EMPLOYEES[0]?.id ?? ''),
    });
    parses('removePersonPasskeys', personPasskeysReplySchema, {
      count: await api.removePersonPasskeys(DEMO_EMPLOYEES[0]?.id ?? ''),
    });
    parses(
      'personHistory',
      personHistoryReplySchema,
      await api.personHistory(DEMO_EMPLOYEES[0]?.id ?? ''),
    );
    parses('ownActs', ownActsReplySchema, await api.ownActs());
    parses('ownPassword', ownPasswordReplySchema, await api.ownPassword());
    parses(
      'personHistoryBy',
      ownHistoryReplySchema,
      await api.personHistoryBy(DEMO_EMPLOYEES[0]?.id ?? ''),
    );
    const lan = fake('', { client: `fake.session.${DEMO_EMPLOYEES[0]?.id}` });
    parses('ownPasskeys', ownPasskeyListReplySchema, { passkeys: await lan.ownPasskeys() });
    parses('ownPasskeyRename', ownPasskeyListReplySchema, {
      passkeys: await lan.ownPasskeyRename(DEMO_PERSON_PASSKEYS[0]?.id ?? '', 'Mine'),
    });
    parses(
      'ownPasskeyRemove',
      ownPasskeyRemovedReplySchema,
      await lan.ownPasskeyRemove(DEMO_PERSON_PASSKEYS[1]?.id ?? ''),
    );
    parses('operatorPasskeyOptions', optionsReplySchema, await api.operatorPasskeyOptions());
    parses(
      'operatorPasskeySignIn',
      operatorSessionReplySchema,
      await api.operatorPasskeySignIn({ token: 'fake.token', response: CREDENTIAL }),
    );
    parses('operatorMe', operatorMeReplySchema, await api.operatorMe());
    parses(
      'operatorJoinOptions',
      joinOptionsReplySchema,
      await api.operatorJoinOptions(DEMO_JOIN_TOKEN),
    );
    parses('operatorPasskeys', passkeyListReplySchema, {
      passkeys: await api.operatorPasskeys(),
    });
    parses(
      'operatorPasskeyConfirmOptions',
      optionsReplySchema,
      await api.operatorPasskeyConfirmOptions('add'),
    );
    parses('operatorPasskeyAddOptions', optionsReplySchema, await api.operatorPasskeyAddOptions());
    parses('operatorPasskeyRename', passkeyListReplySchema, {
      passkeys: await api.operatorPasskeyRename(DEMO_PASSKEYS[1]?.id ?? '', 'Spare'),
    });
    parses('operatorPasskeyAdd', passkeyListReplySchema, {
      passkeys: await api.operatorPasskeyAdd({
        token: 'fake.token',
        response: CREDENTIAL,
        confirm: CONFIRM,
      }),
    });
    const removed = await api.operatorPasskeyRemove(DEMO_PASSKEYS[0]?.id ?? '', CONFIRM);
    parses(
      'operatorPasskeyRemove',
      passkeyListReplySchema,
      removed.kind === 'removed' ? { passkeys: removed.passkeys } : null,
    );
    parses(
      'operatorJoin',
      operatorSessionReplySchema,
      await api.operatorJoin({ link: DEMO_JOIN_TOKEN, token: 'fake.token', response: CREDENTIAL }),
    );
    const setup = await api.getStaffSetup();
    parses('getStaffSetup', staffSetupDocSchema, setup);
    const savedSetup = await api.saveStaffSetup(
      {
        departments: [...setup.setup.departments, { name: 'Mới', permissions: {}, extra: {} }],
        positions: setup.setup.positions,
        extra: {},
      },
      setup.version,
    );
    parses(
      'saveStaffSetup',
      staffSetupDocSchema,
      savedSetup.kind === 'saved' ? savedSetup.doc : null,
    );
    const customerSetup = await api.getCustomerSetup();
    parses('getCustomerSetup', listSetupDocSchema, customerSetup);
    const savedCustomers = await api.saveCustomerSetup(
      { customFields: [OWN_FIELD] },
      customerSetup.version,
    );
    parses(
      'saveCustomerSetup',
      listSetupDocSchema,
      savedCustomers.kind === 'saved' ? savedCustomers.doc : null,
    );
    const productSetup = await api.getProductSetup();
    parses('getProductSetup', listSetupDocSchema, productSetup);
    const savedProducts = await api.saveProductSetup(
      { customFields: [OWN_FIELD] },
      productSetup.version,
    );
    parses(
      'saveProductSetup',
      listSetupDocSchema,
      savedProducts.kind === 'saved' ? savedProducts.doc : null,
    );
    const orderFields = await api.getDocumentFields('orders');
    parses('getDocumentFields', listSetupDocSchema, orderFields);
    const savedFields = await api.saveDocumentFields(
      'orders',
      { customFields: [OWN_FIELD] },
      orderFields.version,
    );
    parses(
      'saveDocumentFields',
      listSetupDocSchema,
      savedFields.kind === 'saved' ? savedFields.doc : null,
    );
    const clientFields = await api.getClientDocumentFields(DEMO_CODE, 'orders');
    parses('getClientDocumentFields', listSetupDocSchema, clientFields);
    const clientSaved = await api.setClientDocumentFields(
      DEMO_CODE,
      'orders',
      clientFields.setup,
      clientFields.version,
    );
    parses(
      'setClientDocumentFields',
      listSetupDocSchema,
      clientSaved.kind === 'saved' ? clientSaved.doc : null,
    );
    const orderSetup = await api.getDocumentSetup('orders');
    parses('getDocumentSetup', documentSetupDocSchema, orderSetup);
    const savedOrders = await api.saveDocumentSetup(
      'orders',
      { numbering: { prefix: 'SO-', digits: 4 } },
      orderSetup.version,
    );
    parses(
      'saveDocumentSetup',
      documentSetupDocSchema,
      savedOrders.kind === 'saved' ? savedOrders.doc : null,
    );
    const flowSetup = await api.getFlowSetup();
    parses('getFlowSetup', clientFlowReplySchema, flowSetup);
    const flowSaved = await api.saveFlowSetup({ line: flowSetup.line, version: flowSetup.version });
    parses(
      'saveFlowSetup',
      clientFlowReplySchema,
      flowSaved.kind === 'saved' ? flowSaved.doc : null,
    );
    const lists = await api.getPresses();
    parses('getPresses', pressesDocSchema, lists);
    const listsSaved = await api.savePresses(lists);
    parses('savePresses', pressesDocSchema, listsSaved.kind === 'saved' ? listsSaved.doc : null);
    const whole = await api.staffCopy('');
    parses('staffCopy', staffCopySchema, whole);
    parses('staffCopy', staffCopySchema, await api.staffCopy(whole.version));
    checked['staffCopy'] &&= whole.changed;
    const added = await api.addEmployee({ name: 'Mới', code: 'new-1', extra: {} });
    parses('addEmployee', addEmployeeReplySchema, added.kind === 'added' ? added.reply : null);
    parses(
      'importEmployees',
      importEmployeesReplySchema,
      await api.importEmployees([{ name: 'Nhập', extra: {} }]),
    );
    parses(
      'nameStaff',
      nameStaffReplySchema,
      await api.nameStaff(
        added.kind === 'added' ? [{ id: added.reply.employee.employee.id, name: 'Mới' }] : [],
      ),
    );
    const fresh = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: null,
      firstSetup: 'open',
    });
    parses(
      'firstSetup',
      firstSetupReplySchema,
      await fresh.firstSetup({
        plan: {
          departments: [{ name: 'Kho', people: 1 }],
          numbering: { prefix: 'NV-', digits: 3 },
        },
      }),
    );
    const customersWhole = await api.customersCopy('');
    parses('customersCopy', customersCopySchema, customersWhole);
    parses('customersCopy', customersCopySchema, await api.customersCopy(customersWhole.version));
    checked['customersCopy'] &&= customersWhole.changed;
    const productsWhole = await api.productsCopy('');
    parses('productsCopy', productsCopySchema, productsWhole);
    parses('productsCopy', productsCopySchema, await api.productsCopy(productsWhole.version));
    checked['productsCopy'] &&= productsWhole.changed;
    const stockWhole = await api.stockCopy('');
    parses('stockCopy', stockCopySchema, stockWhole);
    parses('stockCopy', stockCopySchema, await api.stockCopy(stockWhole.version));
    checked['stockCopy'] &&= stockWhole.changed;
    const fieldsWhole = await api.listFieldsCopy('');
    parses('listFieldsCopy', listFieldsCopySchema, fieldsWhole);
    parses('listFieldsCopy', listFieldsCopySchema, await api.listFieldsCopy(fieldsWhole.version));
    checked['listFieldsCopy'] &&= fieldsWhole.changed;
    parses('checkCopies', copiesReplySchema, {
      ...(await api.checkCopies({ customers: customersWhole.version, staff: null })),
      left: [],
      failed: [],
    });
    const firstCustomer = (await docsIn(api, 'customers'))[0];
    const savedCustomer = await api.saveCustomer(firstCustomer.record.id, {
      version: firstCustomer.v,
      name: 'Đổi',
      extra: {},
    });
    parses(
      'saveCustomer',
      savedCustomerSchema,
      savedCustomer.kind === 'saved' ? { ...savedCustomer.doc, copy: savedCustomer.copy } : null,
    );
    const addedCustomer = await api.addCustomer({ code: 'kh-91', name: 'Thêm', extra: {} });
    parses(
      'addCustomer',
      savedCustomerSchema,
      addedCustomer.kind === 'added' ? { ...addedCustomer.doc, copy: addedCustomer.copy } : null,
    );
    const firstProduct = (await docsIn(api, 'products'))[0];
    const savedProduct = await api.saveProduct(firstProduct.record.id, {
      version: firstProduct.v,
      name: 'Đổi',
      unit: 'bao',
      price: 1000,
      stocked: false,
      extra: {},
    });
    parses(
      'saveProduct',
      savedProductSchema,
      savedProduct.kind === 'saved' ? { ...savedProduct.doc, copy: savedProduct.copy } : null,
    );
    const addedProduct = await api.addProduct({
      code: 'vt-91',
      name: 'Thêm',
      unit: 'bao',
      price: 5000,
      stocked: false,
      extra: {},
    });
    parses(
      'addProduct',
      savedProductSchema,
      addedProduct.kind === 'added' ? { ...addedProduct.doc, copy: addedProduct.copy } : null,
    );
    parses(
      'importCustomers',
      importCustomersReplySchema,
      await api.importCustomers([{ code: 'kh-90', name: 'Nhập', extra: {} }]),
    );
    parses(
      'importProducts',
      importProductsReplySchema,
      await api.importProducts([
        {
          code: 'vt-90',
          name: 'Nhập',
          unit: 'bao',
          price: 5000,
          stocked: true,
          extra: {},
        },
      ]),
    );
    // the orders, on a fake whose setup is the data set's
    const shop = fake('', { client: 'fake.session' });
    const week = await weekOf(shop, DEMO_TODAY);
    parses('ordersCopy', ordersCopySchema, await shop.ordersCopy(DEMO_TODAY, ''));
    const draft = week.find((one) => one.state === 'draft')!;
    const customer = DEMO_CUSTOMERS[0];
    const line = { productId: DEMO_PRODUCTS[1].id, quantity: 2 };
    const made0 = await firstMade(
      shop.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: customer.id,
        lines: [line],
        extra: {},
      }),
    );
    parses('createOrder', savedOrderSchema, made0);
    const saved0 = await shop.saveOrder(made0.record.id, {
      customerId: customer.id,
      lines: [line, { productId: DEMO_PRODUCTS[2].id, quantity: 1 }],
      extra: {},
      version: made0.v,
    });
    parses('saveOrder', savedOrderSchema, saved0.kind === 'done' ? saved0.doc : null);
    const drivers = await driversIn(shop);
    const confirmed0 = await confirmThenSend(shop, made0.record.id, {
      id: deliveryId(),
      version: saved0.kind === 'done' ? saved0.doc.v : '',
      driverId: drivers[0].id,
      day: DEMO_TODAY,
    });
    parses('confirmOrder', savedOrderSchema, confirmed0.kind === 'done' ? confirmed0.doc : null);
    const todays = await requestsOn(shop, DEMO_TODAY);
    parses('deliveriesCopy', deliveriesCopySchema, await shop.deliveriesCopy(DEMO_TODAY, ''));
    parses('closedDaysCopy', closedDaysCopySchema, await shop.closedDaysCopy(DEMO_TODAY, ''));
    const waiting = todays.find((one) => one.state === 'waiting')!;
    const request0 = await deliveryAt(shop, DEMO_TODAY, waiting.id);
    const cancelled0 = await shop.cancelDelivery(waiting.id, {
      version: request0.v,
    });
    parses(
      'cancelDelivery',
      savedDeliverySchema,
      cancelled0.kind === 'done' ? cancelled0.doc : null,
    );
    const sent0 = await shop.sendOrder(waiting.order.id, {
      id: deliveryId(),
      version: (await orderAt(shop, waiting.order.day, waiting.order.id)).v,
      driverId: drivers[0].id,
      day: DEMO_TODAY,
    });
    parses('sendOrder', savedOrderSchema, sent0.kind === 'done' ? sent0.doc : null);
    const history0 = await shop.orderHistory(made0.record.id);
    expect(history0.lines.length).toBeGreaterThan(0);
    parses('orderHistory', orderHistoryReplySchema, history0);
    const mine = fake('', { client: `fake.session.${DEMO_EMPLOYEES[4]?.id}` });
    const listedMine = await mineOn(mine, DEMO_TODAY);
    const toDeliver = listedMine.find((one) => one.state === 'waiting')!;
    const address0 = await mine.askPhotoAddress(
      toDeliver.id,
      photoAddressRequestOf(DEMO_WALK_PROOF),
    );
    parses(
      'askPhotoAddress',
      photoAddressReplySchema,
      address0.kind === 'address' ? { url: address0.url } : null,
    );
    await mine.putPhoto(address0.kind === 'address' ? address0.url : '', DEMO_WALK_PROOF);
    // the arrival answers nothing to read
    await mine.photoSent(toDeliver.id, {
      id: (address0.kind === 'address' ? address0.url : '').split('/').at(-1)!,
    });
    checked['photoSent'] = true;
    const delivered0 = await mine.deliver(toDeliver.id, {
      version: await versionAt(mine, DEMO_TODAY, toDeliver.id),
    });
    parses('deliver', savedDeliverySchema, delivered0.kind === 'done' ? delivered0.doc : null);
    parses('getDeliveryPhoto', deliveryPhotoReplySchema, await mine.getDeliveryPhoto(toDeliver.id));
    // an order by what the customer sent, its photos asked, sent and read
    const telling = fake('', { client: 'fake.session' });
    const { config: told, version: toldAt } = await telling.getConfig();
    await telling.saveConfig({ ...told, orderByMessage: true }, toldAt);
    const [shot, unsent] = [newId(), newId()];
    const bare = (id: string, photos: string[]) => ({
      id,
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [],
      noLines: true as const,
      message: { photos },
      extra: {},
    });
    const pictured = newFiledId('orders', DEMO_TODAY, newId());
    const madePictured = await telling.createOrder(bare(pictured, [shot]));
    const other = newFiledId('orders', DEMO_TODAY, newId());
    const madeOther = await telling.createOrder(bare(other, [shot, unsent]));
    if (madePictured.kind !== 'done' || madeOther.kind !== 'done') throw new Error('not made');
    const ask = { type: 'image/jpeg' as const, bytes: 10 };
    const given = await telling.askOrderPhotoAddress(pictured, { id: shot, ...ask });
    const address1 = given.kind === 'address' ? given.url : '';
    parses('askOrderPhotoAddress', photoAddressReplySchema, { url: address1 });
    expect(await status(telling.confirmOrder(pictured, { version: madePictured.doc.v }))).toBe(400);
    expect(await status(telling.putPhoto(address1, 'no picture'))).toBe(400);
    expect(await status(telling.putPhoto(`${address1}x`, DEMO_WALK_PROOF))).toBe(403);
    await telling.putPhoto(address1, DEMO_WALK_PROOF);
    expect((await telling.getOrderPhotos(pictured)).photos).toEqual([]);
    await telling.orderPhotoSent(pictured, { id: shot });
    checked['orderPhotoSent'] = true;
    checked['pictureIsGone'] = (await telling.pictureIsGone(address1)) === false;
    expect(await telling.askOrderPhotoAddress(pictured, { id: shot, ...ask })).toEqual({
      kind: 'arrived',
    });
    expect(await status(telling.askOrderPhotoAddress(other, { id: shot, ...ask }))).toBe(404);
    expect(await status(telling.orderPhotoSent(other, { id: shot }))).toBe(404);
    expect(await status(telling.orderPhotoSent(other, { id: unsent }))).toBe(400);
    expect(await status(telling.askOrderPhotoAddress(other, { id: newId(), ...ask }))).toBe(400);
    expect(await status(telling.askOrderPhotoAddress(other, { id: 'x', ...ask }))).toBe(400);
    parses('getOrderPhotos', messagePhotosReplySchema, await telling.getOrderPhotos(pictured));
    expect((await telling.getOrderPhotos(other)).photos).toEqual([]);
    expect((await telling.getOrderPhotos(DEMO_ORDERS[0].id)).photos).toEqual([]);
    const confirmedPictured = await telling.confirmOrder(pictured, {
      version: madePictured.doc.v,
    });
    if (confirmedPictured.kind !== 'done') throw new Error('not confirmed');
    const note = newFiledId('deliveries', DEMO_TODAY, newId());
    await telling.sendOrder(pictured, {
      id: note,
      version: confirmedPictured.doc.v,
      driverId: DEMO_DELIVERIES[0].driver.id,
      day: DEMO_TODAY,
    });
    parses('getNotePhotos', messagePhotosReplySchema, await telling.getNotePhotos(note));
    expect((await telling.getNotePhotos(toDeliver.id)).photos).toEqual([]);
    const settling = fake('', { client: 'fake.session' });
    const tungId = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id;
    const closing = await settling.closeDay(
      DEMO_TODAY,
      tungId,
      closeRequestFor(driverDay(await requestsOn(settling, DEMO_TODAY), tungId), 1),
    );
    parses(
      'closeDay',
      reconciliationSchema,
      closing.kind === 'closed' ? closing.reconciliation : null,
    );
    // a company that counts its goods, at its first step
    const counting = fake('', { client: 'fake.session' });
    const step = (key: string) => ({ key, word: { vi: key, en: key } });
    await counting.saveFlowSetup({
      line: {
        steps: [step('found'), { ...step('short'), aside: true }, step('counted')],
        count: 'found',
      },
      version: (await counting.getFlowSetup()).version,
    });
    const asked = await counting.createOrder({
      id: newFiledId('orders', DEMO_TODAY, newId()),
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 2 }],
      extra: {},
    });
    if (asked.kind !== 'done') throw new Error('not made');
    const at = asked.doc.record.id;
    const sure = await counting.confirmOrder(at, { version: asked.doc.v });
    if (sure.kind !== 'done') throw new Error('not confirmed');
    const found = await counting.moveOrderStatus(at, { version: sure.doc.v, status: 'found' });
    if (found.kind !== 'done') throw new Error('not moved');
    const counted0 = await counting.countOrder(at, {
      version: found.doc.v,
      short: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }],
    });
    parses('countOrder', savedOrderSchema, counted0.kind === 'done' ? counted0.doc : null);
    const answered0 = await counting.answerShort(at, {
      version: counted0.kind === 'done' ? counted0.doc.v : '',
      answer: 'part',
    });
    parses('answerShort', savedOrderSchema, answered0.kind === 'done' ? answered0.doc : null);
    const { v: draftAt } = await orderAt(shop, draft.day, draft.id);
    const cancelledOrder = await shop.cancelOrder(draft.id, { version: draftAt });
    parses(
      'cancelOrder',
      savedOrderSchema,
      cancelledOrder.kind === 'done' ? cancelledOrder.doc : null,
    );
    const read = await personOf(api, id);
    const saved = await api.saveEmployee(id, {
      version: read.version,
      name: 'Đổi',
      extra: {},
      permissions: { 'staff.canEdit': true },
    });
    parses('saveEmployee', savedEmployeeSchema, saved.kind === 'saved' ? saved.doc : null);
    parses('setPassword', setPasswordReplySchema, await api.setPassword(id, null));
    parses('getPhoto', photoReplySchema, await api.getPhoto(id));
    parses('ownPhoto', photoReplySchema, await api.ownPhoto());
    const photo = await api.savePhoto(id, { photo: DEMO_PHOTO, version: '' });
    parses('savePhoto', photoReplySchema, photo.kind === 'saved' ? photo.reply : null);
    const archived = await api.archiveEmployee(id, saved.kind === 'saved' ? saved.doc.version : '');
    parses(
      'archiveEmployee',
      savedEmployeeSchema,
      archived.kind === 'archived' ? archived.doc : null,
    );
    const restored = await api.restoreEmployee(
      id,
      archived.kind === 'archived' ? archived.doc.version : '',
    );
    parses(
      'restoreEmployee',
      savedEmployeeSchema,
      restored.kind === 'restored' ? restored.doc : null,
    );
    const on = fake('', { client: 'fake.session' });
    const onDoc = await personOf(on, id);
    const emailed = await on.setEmail(id, {
      version: onDoc.version,
      email: 'Hung@Minh-Phat.Example',
    });
    parses('setEmail', savedEmployeeSchema, emailed.kind === 'set' ? emailed.doc : null);
    const bao = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!;
    parses('signInQr', sessionReplySchema, await on.signInQr(bao.id, DEMO_QR_SECRET));
    parses('issueQr', issueQrReplySchema, await on.issueQr(id));
    parses('issueInvite', issueQrReplySchema, await on.issueInvite(id));
    const changed = await on.changePassword('Old-password-1!', 'New-password-2@');
    parses(
      'changePassword',
      sessionReplySchema,
      changed.kind === 'changed' ? changed.session : null,
    );
    const savedConfig = await api.saveConfig(DEMO_CONFIG, 'v1');
    parses('saveConfig', configDocSchema, savedConfig.kind === 'saved' ? savedConfig.doc : null);
    parses('listClients', clientListReplySchema, { clients: await api.listClients() });
    const { build, storage } = await api.operatorServices();
    parses('operatorServices', servicesReplySchema, { build, storage });
    const made = await api.makeClient('another-one', 'Another One', 'Nguyễn Thị Hoa');
    parses('makeClient', createClientReplySchema, made.kind === 'made' ? made.client : null);
    parses('listOperators', operatorListReplySchema, { operators: await api.listOperators() });
    const colleague = await api.addOperator({ name: 'Thu Hà', confirm: CONFIRM });
    parses(
      'addOperator',
      addOperatorReplySchema,
      colleague.kind === 'made' ? { id: colleague.id, link: colleague.link } : null,
    );
    parses(
      'newOperatorLink',
      operatorLinkReplySchema,
      await api.newOperatorLink(DEMO_COLLEAGUE_ID, { confirm: CONFIRM }),
    );
    await api.deleteOperator(DEMO_COLLEAGUE_ID, { confirm: CONFIRM });
    checked['deleteOperator'] = true;
    parses('companiesOfPhone', ownerPhoneReplySchema, await api.companiesOfPhone('0901234567'));
    parses(
      'setRootPassword',
      rootPasswordReplySchema,
      await api.setRootPassword('hoa-sen', { password: null, confirm: CONFIRM }),
    );
    const switches = await api.getStaffSwitches('hoa-sen');
    parses('getStaffSwitches', staffSwitchesReplySchema, switches);
    const switched = await api.setStaffSwitches('hoa-sen', {
      switches: switches.switches,
      version: DEMO_MADE_TAG,
    });
    parses(
      'setStaffSwitches',
      staffSwitchesReplySchema,
      switched.kind === 'saved' ? switched.doc : null,
    );
    const hoaSen = await api.getClientSettings('hoa-sen');
    parses('getClientSettings', configDocSchema, hoaSen);
    expect(hoaSen.config.name).toBe(DEMO_CLIENTS.find((one) => one.code === 'hoa-sen')?.name);
    expect(hoaSen.config.colour).toBe(CREDO_COLOUR);
    // read again, it is the one the tab holds
    expect(await api.getClientSettings('hoa-sen')).toEqual(hoaSen);
    expect(await api.getClientSettings(DEMO_CODE)).toEqual(await api.getConfig());
    const settingsSet = await api.setClientSettings('hoa-sen', {
      config: { ...hoaSen.config, name: 'Hoa Sen Mới' },
      version: hoaSen.version,
    });
    parses(
      'setClientSettings',
      configDocSchema,
      settingsSet.kind === 'saved' ? settingsSet.doc : null,
    );
    const pictureSet = await api.setClientPicture(
      'hoa-sen',
      'logo',
      'data:image/png;base64,iVBORw0KGgo=',
      hoaSen.pictures.logo?.version ?? null,
    );
    parses(
      'setClientPicture',
      configDocSchema,
      pictureSet.kind === 'saved' ? pictureSet.doc : null,
    );
    const copied = await api.copyClientPicture(
      'hoa-sen',
      'logo',
      {
        code: 'hoa-sen',
        version: pictureSet.kind === 'saved' ? pictureSet.doc.pictures.logo!.version : '',
      },
      pictureSet.kind === 'saved' ? pictureSet.doc.pictures.logo!.version : null,
    );
    parses('copyClientPicture', configDocSchema, copied.kind === 'saved' ? copied.doc : null);
    const hoaSenStaff = await api.getClientStaffSetup('hoa-sen');
    parses('getClientStaffSetup', clientStaffSetupReplySchema, hoaSenStaff);
    const staffSet = await api.setClientStaffSetup(
      'hoa-sen',
      hoaSenStaff.setup,
      hoaSenStaff.version,
    );
    parses(
      'setClientStaffSetup',
      clientStaffSetupReplySchema,
      staffSet.kind === 'saved' ? staffSet.doc : null,
    );
    const hoaSenCustomers = await api.getClientCustomerSetup('hoa-sen');
    parses('getClientCustomerSetup', listSetupDocSchema, hoaSenCustomers);
    const customersSet = await api.setClientCustomerSetup(
      'hoa-sen',
      { customFields: [OWN_FIELD] },
      hoaSenCustomers.version,
    );
    parses(
      'setClientCustomerSetup',
      listSetupDocSchema,
      customersSet.kind === 'saved' ? customersSet.doc : null,
    );
    const hoaSenProducts = await api.getClientProductSetup('hoa-sen');
    parses('getClientProductSetup', listSetupDocSchema, hoaSenProducts);
    const productsSet = await api.setClientProductSetup(
      'hoa-sen',
      { customFields: [OWN_FIELD] },
      hoaSenProducts.version,
    );
    parses(
      'setClientProductSetup',
      listSetupDocSchema,
      productsSet.kind === 'saved' ? productsSet.doc : null,
    );
    const hoaSenOrders = await api.getClientDocumentSetup('hoa-sen', 'orders');
    parses('getClientDocumentSetup', documentSetupDocSchema, hoaSenOrders);
    const ordersSet = await api.setClientDocumentSetup(
      'hoa-sen',
      'orders',
      { numbering: { prefix: 'SO-', digits: 4 } },
      hoaSenOrders.version,
    );
    parses(
      'setClientDocumentSetup',
      documentSetupDocSchema,
      ordersSet.kind === 'saved' ? ordersSet.doc : null,
    );
    const methods = await api.getClientSignInMethods('hoa-sen');
    parses('getClientSignInMethods', clientSignInMethodsReplySchema, methods);
    const methodsSet = await api.setClientSignInMethods('hoa-sen', {
      methods: methods.methods,
      version: methods.version,
    });
    parses(
      'setClientSignInMethods',
      clientSignInMethodsReplySchema,
      methodsSet.kind === 'saved' ? methodsSet.doc : null,
    );
    const shownNow = await api.getSettingsShown('hoa-sen');
    parses('getSettingsShown', clientSettingsShownReplySchema, shownNow);
    const shownSet = await api.setSettingsShown('hoa-sen', {
      shown: shownNow.shown,
      version: shownNow.version,
    });
    parses(
      'setSettingsShown',
      clientSettingsShownReplySchema,
      shownSet.kind === 'saved' ? shownSet.doc : null,
    );
    const flowNow = await api.getFlow('hoa-sen');
    parses('getFlow', clientFlowReplySchema, flowNow);
    parses('getStock', stockReplySchema, await api.getStock(DEMO_PRODUCTS[1].id));
    const counted = await api.countStock(DEMO_PRODUCTS[1].id, { counted: 1_000, version: '' });
    parses('countStock', stockReplySchema, counted.kind === 'counted' ? counted.reply : null);
    const received = await api.receiveStock(DEMO_PRODUCTS[1].id, {
      received: 1_000,
      version: counted.kind === 'counted' ? counted.reply.version : '',
    });
    parses('receiveStock', stockReplySchema, received.kind === 'received' ? received.reply : null);
    const flowSet = await api.setFlow('hoa-sen', { line: flowNow.line, version: flowNow.version });
    parses('setFlow', clientFlowReplySchema, flowSet.kind === 'saved' ? flowSet.doc : null);
    const listsNow = await api.getClientPresses('hoa-sen');
    parses('getClientPresses', clientPressesDocSchema, listsNow);
    const listsSet = await api.setClientPresses('hoa-sen', {
      presses: {},
      version: listsNow.version,
    });
    parses(
      'setClientPresses',
      clientPressesDocSchema,
      listsSet.kind === 'saved' ? listsSet.doc : null,
    );
    parses(
      'deleteClient',
      deleteClientReplySchema,
      await api.deleteClient('hoa-sen', { confirm: CONFIRM }),
    );

    // a customer's link, in a company that gives them
    const { config: asHeld, version: heldAt } = await api.getConfig();
    await api.saveConfig({ ...asHeld, customerTracking: { on: true } }, heldAt);
    const owed = DEMO_CUSTOMERS[0].id;
    const linked = await api.giveTrackingLink(owed);
    parses('giveTrackingLink', customerLinkReplySchema, linked);
    const handle = linked.link.split('#')[1];
    parses('getTrackedShop', configDocSchema, await api.getTrackedShop('demo'));
    parses('getTracked', trackedReplySchema, await api.getTracked('demo', handle));
    await api.removeTrackingLink(owed);
    checked['removeTrackingLink'] = (await status(api.getTracked('demo', handle))) === 401;

    expect(Object.entries(checked).filter(([, ok]) => !ok)).toEqual([]);
    // a method with no check above would answer unchecked
    expect(Object.keys(api).sort()).toEqual(
      [
        'getStock',
        'countStock',
        'receiveStock',
        'getConfig',
        'getClientSettings',
        'setClientSettings',
        'setClientPicture',
        'copyClientPicture',
        'getClientStaffSetup',
        'setClientStaffSetup',
        'getClientCustomerSetup',
        'setClientCustomerSetup',
        'getClientProductSetup',
        'setClientProductSetup',
        'getClientDocumentSetup',
        'setClientDocumentSetup',
        'signIn',
        'me',
        'passkeyOptions',
        'passkeySignIn',
        'ownPasskeyOptions',
        'ownPasskeyAdd',
        'ownPasskeys',
        'ownPasskeyRemove',
        'ownPasskeyRename',
        'personPasskeys',
        'personHistory',
        'personHistoryBy',
        'ownActs',
        'ownPassword',
        'removePersonPasskeys',
        'signUp',
        'listSignUps',
        'approveSignUp',
        'refuseSignUp',
        'operatorPasskeyOptions',
        'operatorPasskeySignIn',
        'operatorJoinOptions',
        'operatorJoin',
        'operatorPasskeys',
        'operatorPasskeyConfirmOptions',
        'operatorPasskeyAddOptions',
        'operatorPasskeyAdd',
        'operatorPasskeyRemove',
        'operatorPasskeyRename',
        'operatorServices',
        'operatorBoxes',
        'companiesOfPhone',
        'operatorMe',
        'getStaffSetup',
        'saveStaffSetup',
        'getCustomerSetup',
        'saveCustomerSetup',
        'getProductSetup',
        'saveProductSetup',
        'getDocumentFields',
        'saveDocumentFields',
        'getClientDocumentFields',
        'setClientDocumentFields',
        'saveOrderFields',
        'saveDeliveryFields',
        'getDocumentSetup',
        'saveDocumentSetup',
        'getFlowSetup',
        'saveFlowSetup',
        'getPresses',
        'savePresses',
        'checkCopies',
        'staffCopy',
        'addEmployee',
        'importEmployees',
        'nameStaff',
        'firstSetup',
        'quietFirstSetup',
        'customersCopy',
        'productsCopy',
        'stockCopy',
        'listFieldsCopy',
        'addCustomer',
        'saveCustomer',
        'deleteCustomer',
        'addProduct',
        'saveProduct',
        'deleteProduct',
        'importCustomers',
        'importProducts',
        'ordersCopy',
        'orderHistory',
        'createOrder',
        'saveOrder',
        'confirmOrder',
        'sendOrder',
        'cancelOrder',
        'reopenOrder',
        'markOrderUrgent',
        'addOrderMemo',
        'deleteOrderMemo',
        'recordPayment',
        'cancelPayment',
        'sendOrderOutside',
        'mendCarrier',
        'outsideDelivered',
        'markDelivered',
        'moveOrderStatus',
        'countOrder',
        'answerShort',
        'moveDeliveryStatus',
        'deliveriesCopy',
        'closedDaysCopy',
        'cancelDelivery',
        'failDelivery',
        'receiveOrderBack',
        'correctOrder',
        'seenOrder',
        'seenDelivery',
        'returnOrder',
        'moveDelivery',
        'changeDriver',
        'changeDayDriver',
        'setDriverNote',
        'orderRound',
        'roundsCopy',
        'setPoint',
        'closeDay',
        'deliver',
        'askPhotoAddress',
        'putPhoto',
        'photoSent',
        'pictureIsGone',
        'getDeliveryPhoto',
        'askOrderPhotoAddress',
        'orderPhotoSent',
        'getOrderPhotos',
        'getNotePhotos',
        'saveEmployee',
        'setPassword',
        'setEmail',
        'issueQr',
        'issueOwnQr',
        'issueInvite',
        'giveTrackingLink',
        'removeTrackingLink',
        'getTrackedShop',
        'getTracked',
        'signInQr',
        'signInMethods',
        'changePassword',
        'getPhoto',
        'ownPhoto',
        'savePhoto',
        'removePhoto',
        'savePicture',
        'archiveEmployee',
        'restoreEmployee',
        'deleteEmployee',
        'saveConfig',
        'makeClient',
        'setRootPassword',
        'getStaffSwitches',
        'setStaffSwitches',
        'getClientSignInMethods',
        'setClientSignInMethods',
        'getSettingsShown',
        'setSettingsShown',
        'getFlow',
        'setFlow',
        'getClientPresses',
        'setClientPresses',
        'deleteClient',
        'moveClient',
        'listOperators',
        'addOperator',
        'newOperatorLink',
        'deleteOperator',
        'listClients',
        'signOut',
        'operatorSignOut',
      ].sort(),
    );
  });

  it('keeps the phone a company is made with: the lookup names the company, a new password answers the number, and a delete forgets it', async () => {
    const api = fake('', { operator: 'fake.operator' });
    await api.makeClient('phu-quy', 'Phú Quý', 'An', undefined, undefined, '0901 234 567');
    await api.makeClient('van-loc', 'Vạn Lộc', 'An', undefined, undefined, '0901234567');
    await api.makeClient('khong-so', 'Không Số', 'An');

    const both = { companies: expect.any(Array) as unknown, whole: true };
    expect(await api.companiesOfPhone('0901234567')).toEqual(both);
    expect((await api.companiesOfPhone('0901234567')).companies).toEqual([
      { code: 'phu-quy', name: 'Phú Quý' },
      { code: 'van-loc', name: 'Vạn Lộc' },
    ]);
    expect(await api.setRootPassword('phu-quy', { password: null, confirm: CONFIRM })).toEqual({
      made: 'Tbnkhmvrqc!4827',
      ownerPhone: '0901234567',
    });
    await api.deleteClient('phu-quy', { confirm: CONFIRM });
    expect((await api.companiesOfPhone('0901234567')).companies).toEqual([
      { code: 'van-loc', name: 'Vạn Lộc' },
    ]);
    expect(await status(fake().companiesOfPhone('0901234567'))).toBe(401);
  });

  it('D: The fake makes the data set’s invented password when none is typed, answers a typed one with none, and refuses as the BFF does', async () => {
    const api = fake('', { operator: 'fake.operator' });
    const typed = 'Abcdef1!';

    expect(await api.setRootPassword('hoa-sen', { password: null, confirm: CONFIRM })).toEqual({
      made: 'Tbnkhmvrqc!4827',
    });
    expect(await api.setRootPassword('hoa-sen', { password: typed, confirm: CONFIRM })).toEqual({
      made: null,
    });
    expect(
      await status(api.setRootPassword('hoa-sen', { password: 'weak', confirm: CONFIRM })),
    ).toBe(400);
    expect(await status(api.setRootPassword('nobody', { password: null, confirm: CONFIRM }))).toBe(
      404,
    );
    expect(
      await status(fake().setRootPassword('hoa-sen', { password: null, confirm: CONFIRM })),
    ).toBe(401);
    for (const cue of ['setRootPassword:401', 'setRootPassword:403', 'setRootPassword:503']) {
      const cued = fake(cue, { operator: 'fake.operator' });
      const expected = Number(cue.split(':')[1]);
      expect(
        await status(cued.setRootPassword('hoa-sen', { password: null, confirm: CONFIRM })),
      ).toBe(expected);
      expect(
        (await cued.setRootPassword('hoa-sen', { password: null, confirm: CONFIRM })).made,
      ).toBe('Tbnkhmvrqc!4827');
    }
  });

  it('The fake deletes a client from its own list, refusing as the BFF orders: the session, the client, the body', async () => {
    const api = fake('', { operator: 'fake.operator' });

    expect(await status(fake().deleteClient('hoa-sen', { confirm: CONFIRM }))).toBe(401);
    expect(await status(api.deleteClient('nobody', {} as never))).toBe(404);
    expect(await status(api.deleteClient('hoa-sen', {} as never))).toBe(400);
    expect(await status(api.deleteClient('hoa-sen', null))).toBe(400);
    expect((await api.listClients()).map((one) => one.code)).toContain('hoa-sen');
    expect(await api.deleteClient('hoa-sen', { confirm: CONFIRM })).toEqual({ left: 0 });
    expect((await api.listClients()).map((one) => one.code)).not.toContain('hoa-sen');
    expect(await status(api.deleteClient('hoa-sen', { confirm: CONFIRM }))).toBe(404);
    // the code is free again
    expect(await api.makeClient('hoa-sen', 'Hoa Sen', 'Nguyễn Thị Hoa')).toMatchObject({
      kind: 'made',
    });
  });

  it('The fake lists the data set’s operators with the reader marked, and adds one by a name, invited, the name taken refused whatever its capitals', async () => {
    const api = fake('', { operator: 'fake.operator' });
    const first = await api.listOperators();
    expect(first.map((one) => [one.name, one.state, one.you])).toEqual([
      ['Lan Anh', 'invited', false],
      ['Minh Quân', 'active', false],
      ['operator', 'active', true],
    ]);

    const made = await api.addOperator({ name: ' Thu Hà ', confirm: CONFIRM });
    const second = await api.addOperator({ name: 'Kim Ngân', confirm: CONFIRM });
    expect(made).toMatchObject({ kind: 'made' });
    expect(second).toMatchObject({ kind: 'made' });
    expect(made.kind === 'made' && made.link).not.toBe(second.kind === 'made' && second.link);
    const listed = await api.listOperators();
    expect(listed).toHaveLength(5);
    expect(listed.find((one) => one.name === 'Thu Hà')).toMatchObject({
      state: 'invited',
      addedBy: 'operator',
      addedByTerminal: false,
      passkeys: 0,
      signedInAt: null,
    });
    expect(await api.addOperator({ name: 'THU hà', confirm: CONFIRM })).toEqual({ kind: 'taken' });
    expect(await api.listOperators()).toHaveLength(5);
    expect(await status(api.addOperator({ name: ' ', confirm: CONFIRM }))).toBe(400);
    expect(await status(fake().listOperators())).toBe(401);
    expect(await status(fake().addOperator({ name: 'Zed', confirm: CONFIRM }))).toBe(401);
  });

  it('The fake makes a colleague’s new link, the same for an invited one, and deletes one: gone from the roster, the ones they added reading no adder, their name free; never oneself, never one not there', async () => {
    const api = fake('', { operator: 'fake.operator' });
    const invited = demoId(202);
    const first = await api.newOperatorLink(DEMO_COLLEAGUE_ID, { confirm: CONFIRM });
    const second = await api.newOperatorLink(invited, { confirm: CONFIRM });
    expect(first.link).toMatch(/^\/operator\/join#.{43}$/);
    expect(second.link).not.toBe(first.link);
    expect(await status(api.newOperatorLink(DEMO_OPERATOR_ID, { confirm: CONFIRM }))).toBe(403);
    expect(await status(api.newOperatorLink('nobody', { confirm: CONFIRM }))).toBe(404);
    expect(await status(api.deleteOperator(DEMO_OPERATOR_ID, { confirm: CONFIRM }))).toBe(403);
    expect(await status(api.deleteOperator('nobody', { confirm: CONFIRM }))).toBe(404);
    expect(await status(api.newOperatorLink(invited, {} as never))).toBe(400);
    expect(await status(api.deleteOperator(invited, {} as never))).toBe(400);
    expect(await status(fake().deleteOperator(invited, { confirm: CONFIRM }))).toBe(401);
    expect(await status(fake().newOperatorLink(invited, { confirm: CONFIRM }))).toBe(401);

    await api.addOperator({ name: 'Thu Hà', confirm: CONFIRM });
    await api.deleteOperator(DEMO_COLLEAGUE_ID, { confirm: CONFIRM });
    expect((await api.listOperators()).map((one) => one.name)).not.toContain('Minh Quân');
    expect(await status(api.deleteOperator(DEMO_COLLEAGUE_ID, { confirm: CONFIRM }))).toBe(404);
    expect(await api.addOperator({ name: 'minh quân', confirm: CONFIRM })).toMatchObject({
      kind: 'made',
    });
  });

  it('the operators an operator deleted added read no adder; the fake’s joined operator deletes the data set’s first, whom Lan Anh was added by', async () => {
    const api = fake('', { operator: 'fake.operator.joined' });
    // the joined operator is Lan Anh: never their own link or delete, a colleague's yes
    expect(await status(api.newOperatorLink(demoId(202), { confirm: CONFIRM }))).toBe(403);
    expect(await status(api.deleteOperator(demoId(202), { confirm: CONFIRM }))).toBe(403);
    expect(await api.newOperatorLink(DEMO_OPERATOR_ID, { confirm: CONFIRM })).toHaveProperty(
      'link',
    );
    await api.deleteOperator(DEMO_OPERATOR_ID, { confirm: CONFIRM });
    const listed = await api.listOperators();
    expect(listed.find((one) => one.name === 'Lan Anh')).toMatchObject({
      addedBy: null,
      addedByTerminal: false,
    });
  });

  it('A cue makes the roster’s calls answer once as asked, then the fake goes on; the joined operator reads active, themselves', async () => {
    for (const cue of ['listOperators:401', 'listOperators:503']) {
      const cued = fake(cue, { operator: 'fake.operator' });
      expect(await status(cued.listOperators())).toBe(Number(cue.split(':')[1]));
      expect(await cued.listOperators()).toHaveLength(3);
    }
    const cued = fake('addOperator:409', { operator: 'fake.operator' });
    expect(await cued.addOperator({ name: 'Zed', confirm: CONFIRM })).toEqual({ kind: 'taken' });
    expect(await cued.addOperator({ name: 'Zed', confirm: CONFIRM })).toMatchObject({
      kind: 'made',
    });

    // an operator who joined by the link adds one under their own name
    const lanAnh = fake('', { operator: 'fake.operator.joined' });
    await lanAnh.addOperator({ name: 'Zed', confirm: CONFIRM });
    expect((await lanAnh.listOperators()).find((one) => one.name === 'Zed')?.addedBy).toBe(
      'Lan Anh',
    );

    const joined = fake('', { operator: 'fake.operator' });
    await joined.operatorJoin({ link: DEMO_JOIN_TOKEN, token: 'fake.token', response: CREDENTIAL });
    const handle = fake('', { operator: 'fake.operator.joined' });
    const lan = (await handle.listOperators()).find((one) => one.name === 'Lan Anh');
    expect(lan).toMatchObject({ you: true });
    const after = (await joined.listOperators()).find((one) => one.name === 'Lan Anh');
    expect(after).toMatchObject({ state: 'active', passkeys: 1, you: false });
    expect(after?.signedInAt).not.toBeNull();
    expect((await joined.listOperators()).find((one) => one.name === 'Minh Quân')).toMatchObject({
      state: 'active',
      passkeys: 1,
    });
  });

  it('C: The fake answers a name’s sixth wrong try with a wait of 30 seconds, refuses a try within it with what is left, and doubles the next', async () => {
    vi.useFakeTimers();
    try {
      const api = fake('', { client: 'fake.session' });
      for (let tries = 1; tries <= 5; tries += 1) {
        expect(await status(api.signIn('nobody', 'pw'))).toBe(401);
      }
      await expect(api.signIn('NOBODY', 'pw')).rejects.toMatchObject({
        status: 429,
        waitSeconds: 30,
      });
      vi.advanceTimersByTime(10_000);
      await expect(api.signIn('nobody', 'pw')).rejects.toMatchObject({ waitSeconds: 20 });
      vi.advanceTimersByTime(20_000);
      await expect(api.signIn('nobody', 'pw')).rejects.toMatchObject({ waitSeconds: 60 });
      expect((await api.signIn(DEMO_ROOT_NAME, 'pw')).user.root).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('C: The fake signs in by email where the company never set the email switch, and not where the operator turned it off', async () => {
    const api = fake('', BOTH);
    const hung = DEMO_EMPLOYEES[1];
    const read = await personOf(api, hung.id);
    const given = await api.setEmail(hung.id, {
      version: read.version,
      email: 'hung@minh-phat.example',
    });
    expect(given.kind).toBe('set');
    expect((await api.signIn('hung@minh-phat.example', 'pw')).user.name).toBe(hung.name);

    await operatorSets(api, { email: false });
    expect(await status(api.signIn('hung@minh-phat.example', 'pw'))).toBe(401);
  });

  it('C: The fake marks a person added as never signed in, and the first sign-in by code or by QR clears it, as the BFF does', async () => {
    const api = fake('', BOTH);
    const marked = async (id: string) => (await personOf(api, id)).employee.signedIn;
    const first = await api.addEmployee({ name: 'Mới', code: 'new-1', extra: {} });
    const second = await api.addEmployee({ name: 'Nữa', code: 'new-2', extra: {} });
    const ids = [first, second].map((one) =>
      one.kind === 'added' ? one.reply.employee.employee.id : '',
    );
    expect(await marked(ids[0])).toBe(false);

    await api.signIn('new-1', 'pw');
    expect(await marked(ids[0])).toBe(true);
    await api.signIn('new-1', 'pw');
    expect(await marked(ids[0])).toBe(true);

    expect(await marked(ids[1])).toBe(false);
    const issued = await api.issueQr(ids[1]);
    const { secret } = parseQr(new URL(issued.link, 'http://x').searchParams.get('qr'))!;
    await api.signInQr(ids[1], secret);
    expect(await marked(ids[1])).toBe(true);
    expect(await marked(DEMO_EMPLOYEES[1].id)).toBeUndefined();
  });

  it('C: The fake signs no one in by email while the company has the email sign-in off', async () => {
    const api = fake('', BOTH);
    const hung = DEMO_EMPLOYEES[1];
    const read = await personOf(api, hung.id);
    await api.setEmail(hung.id, { version: read.version, email: 'hung@minh-phat.example' });
    const switchEmail = (email: boolean) => operatorSets(api, { email });

    await switchEmail(false);
    expect(await status(api.signIn('hung@minh-phat.example', 'pw'))).toBe(401);
    expect((await api.signIn(hung.code, 'pw')).user.name).toBe(hung.name);
    expect((await personOf(api, hung.id)).employee.email).toBe('hung@minh-phat.example');
    // The email is set only while the company has the sign-in on, as the BFF has it: a 403.
    const held = await personOf(api, hung.id);
    expect(await status(api.setEmail(hung.id, { version: held.version, email: null }))).toBe(403);
    expect((await personOf(api, hung.id)).employee.email).toBe('hung@minh-phat.example');
    await switchEmail(true);
    expect((await api.signIn('hung@minh-phat.example', 'pw')).user.name).toBe(hung.name);
  });

  it('C: A person given an email signs in with it or with the code, in any case, until it is taken back, and a second person’s same email is refused', async () => {
    const api = fake('', { client: 'fake.session' });
    const [lan, hung] = [DEMO_EMPLOYEES[0], DEMO_EMPLOYEES[1]];
    const read = await personOf(api, hung.id);

    const given = await api.setEmail(hung.id, {
      version: read.version,
      email: ' Hung@Minh-Phat.Example ',
    });
    expect(given.kind === 'set' && given.doc.employee.email).toBe('hung@minh-phat.example');
    expect((await api.signIn('HUNG@minh-phat.example', 'pw')).user.name).toBe(hung.name);
    expect((await api.signIn(hung.code, 'pw')).user.name).toBe(hung.name);

    // a second person's same email is a taken email; the version moved is a conflict
    const lanRead = await personOf(api, lan.id);
    expect(
      await api.setEmail(lan.id, { version: lanRead.version, email: 'hung@minh-phat.example' }),
    ).toEqual({ kind: 'taken' });
    expect(await api.setEmail(lan.id, { version: 'e99', email: 'lan@minh-phat.example' })).toEqual({
      kind: 'conflict',
      current: lanRead,
    });
    expect(await status(api.setEmail('missing', { version: 'e1', email: null }))).toBe(404);
    // the cue makes the save a conflict once
    const cued = fake('setEmail:409', { client: 'fake.session' });
    expect(await cued.setEmail(lan.id, { version: lanRead.version, email: null })).toEqual({
      kind: 'conflict',
      current: await personOf(cued, lan.id),
    });

    // the person's own email is not taken against themselves; taking it back signs it out
    const same = given.kind === 'set' ? given.doc : null;
    const again = await api.setEmail(hung.id, {
      version: same!.version,
      email: 'hung@minh-phat.example',
    });
    expect(again.kind).toBe('set');
    const removed = await api.setEmail(hung.id, {
      version: again.kind === 'set' ? again.doc.version : '',
      email: null,
    });
    expect(removed.kind === 'set' && removed.doc.employee.email).toBeUndefined();
    expect(await status(api.signIn('hung@minh-phat.example', 'pw'))).toBe(401);

    // someone who left, or who was given no password yet, does not sign in by email either
    const noPassword = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0007')!;
    const noRead = await personOf(api, noPassword.id);
    await api.setEmail(noPassword.id, { version: noRead.version, email: 'anh@minh-phat.example' });
    expect(await status(api.signIn('anh@minh-phat.example', 'pw'))).toBe(401);
    const left = DEMO_EMPLOYEES.find((person) => person.archived)!;
    const leftRead = await personOf(api, left.id);
    await api.setEmail(left.id, { version: leftRead.version, email: 'huy@minh-phat.example' });
    expect(await status(api.signIn('huy@minh-phat.example', 'pw'))).toBe(401);
  });

  it('C: The door’s passkey options come where the company has passkeys on, and are none where it switched them off; no passkey is held yet, so a sign-in by one is refused', async () => {
    const api = fake('', BOTH);

    expect(await api.passkeyOptions()).toEqual({
      options: { challenge: 'fake-challenge' },
      token: 'fake.token',
    });
    expect(await status(api.passkeySignIn({ token: 'fake.token', response: CREDENTIAL }))).toBe(
      401,
    );
    await operatorSets(api, { passkey: false });
    expect(await api.passkeyOptions()).toBeNull();
  });

  it('The fake adds a passkey for whoever is signed in and signs in by it as them, refuses where none was added, and answers 404 where passkeys are off', async () => {
    const staffId = DEMO_EMPLOYEES[3]?.id ?? '';
    const response = { token: 'fake.token', response: CREDENTIAL };

    const root = fake('', BOTH);
    expect(await status(root.passkeySignIn(response))).toBe(401);
    expect(await root.ownPasskeyOptions('pw')).toEqual({
      kind: 'options',
      reply: { options: { challenge: 'fake-challenge' }, token: 'fake.token' },
    });
    // as the server: who holds a password gives it, and an empty one is no body it takes
    expect(await status(root.ownPasskeyOptions())).toBe(403);
    expect(await status(root.ownPasskeyOptions(''))).toBe(400);
    const cued = fake('ownPasskeyOptions:403', BOTH);
    expect(await cued.ownPasskeyOptions('pw')).toEqual({ kind: 'wrong' });
    const unheld = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0007')!;
    const bare = fake('', { client: `fake.session.${unheld.id}` });
    expect((await bare.ownPasskeyOptions()).kind).toBe('options');
    await root.ownPasskeyAdd(response);
    expect((await root.passkeySignIn(response)).user).toEqual({
      name: DEMO_ROOT_NAME,
      root: true,
      permissions: {},
    });

    const staff = fake('', { client: `fake.session.${staffId}` });
    await staff.ownPasskeyAdd(response);
    const signedIn = await staff.passkeySignIn(response);
    expect(signedIn.authId).toBe(`fake.session.${staffId}`);
    expect(signedIn.user.root).toBe(false);

    const out = fake('');
    expect(await status(out.ownPasskeyOptions())).toBe(401);
    expect(await status(out.ownPasskeyAdd(response))).toBe(401);

    await operatorSets(root, { passkey: false });
    expect(await status(root.ownPasskeyOptions())).toBe(404);
    expect(await status(root.ownPasskeyAdd(response))).toBe(404);
    expect(await status(root.passkeySignIn(response))).toBe(401);
  });

  it('The fake lists a person’s passkeys, names the device an add was made on, removes one, and then refuses its sign-in while the other still signs in', async () => {
    const lanId = DEMO_EMPLOYEES[0]?.id ?? '';
    const lan = fake('', { client: `fake.session.${lanId}` });
    expect((await lan.ownPasskeys()).map((one) => one.id)).toEqual(
      DEMO_PERSON_PASSKEYS.map((one) => one.id),
    );
    // another person holds none, and each list is the person's own
    const other = fake('', { client: `fake.session.${DEMO_EMPLOYEES[3]?.id}` });
    expect(await other.ownPasskeys()).toEqual([]);

    // an add names the browser's device, or none; the passkey is listed and signs in
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    );
    await other.ownPasskeyAdd({ token: 'fake.token', response: CREDENTIAL });
    expect(await other.ownPasskeys()).toEqual([
      {
        id: CREDENTIAL.id,
        name: 'Windows · Chrome',
        addedAt: expect.any(Number) as number,
        lastUsedAt: null,
        current: false,
      },
    ]);
    expect((await other.passkeySignIn(CONFIRM)).user.root).toBe(false);
    // the key that signed this session in is the one marked, until a password signs in again
    expect((await other.ownPasskeys()).map((one) => one.current)).toEqual([true]);
    // the same credential added again is the one passkey
    await other.ownPasskeyAdd({ token: 'fake.token', response: CREDENTIAL });
    expect(await other.ownPasskeys()).toHaveLength(1);
    vi.restoreAllMocks();

    // a removal answers the list left and the session that replaces the held one
    const removed = await other.ownPasskeyRemove(CREDENTIAL.id);
    expect(removed.passkeys).toEqual([]);
    expect(removed.session.authId).toBe(`fake.session.${DEMO_EMPLOYEES[3]?.id}`);
    expect(await status(other.passkeySignIn(CONFIRM))).toBe(401);
    expect(await status(other.ownPasskeyRemove(CREDENTIAL.id))).toBe(404);

    // one of two removed leaves the other, and a person’s list is untouched by another’s removal
    const left = await lan.ownPasskeyRemove(DEMO_PERSON_PASSKEYS[1]?.id ?? '');
    expect(left.passkeys.map((one) => one.id)).toEqual([DEMO_PERSON_PASSKEYS[0]?.id]);
    expect(await status(lan.ownPasskeyRemove('someone-elses'))).toBe(404);

    // signed out, and where passkeys are off, the list and the removal are refused
    const out = fake('');
    expect(await status(out.ownPasskeys())).toBe(401);
    expect(await status(out.ownPasskeyRemove('x'))).toBe(401);
    const root = fake('', BOTH);
    await operatorSets(root, { passkey: false });
    expect(await status(root.ownPasskeys())).toBe(404);
    expect(await status(root.ownPasskeyRemove('x'))).toBe(404);
  });

  it('The fake counts a person’s passkeys for the root, removes them all so none signs in, and refuses anyone else, an unknown person and a company with passkeys off', async () => {
    const lanId = DEMO_EMPLOYEES[0]?.id ?? '';
    const baoId = DEMO_EMPLOYEES[3]?.id ?? '';
    // one fake, signed in as whoever `held` says, as a tab is
    const held: { client?: string; operator?: string } = { ...BOTH };
    const api = fake('', held);
    expect(await api.personPasskeys(lanId)).toBe(DEMO_PERSON_PASSKEYS.length);
    expect(await api.personPasskeys(baoId)).toBe(0);

    // only the root counts and removes; the removal empties the person's list
    held.client = `fake.session.${lanId}`;
    expect(await status(api.personPasskeys(lanId))).toBe(403);
    expect(await status(api.removePersonPasskeys(lanId))).toBe(403);
    held.client = 'fake.session';
    expect(await api.removePersonPasskeys(lanId)).toBe(0);
    expect(await api.personPasskeys(lanId)).toBe(0);

    // a sign-in by a credential removed this way is refused
    held.client = `fake.session.${baoId}`;
    await api.ownPasskeyAdd({ token: 'fake.token', response: CREDENTIAL });
    expect((await api.passkeySignIn(CONFIRM)).user.root).toBe(false);
    held.client = 'fake.session';
    expect(await api.personPasskeys(baoId)).toBe(1);
    expect(await api.removePersonPasskeys(baoId)).toBe(0);
    expect(await status(api.passkeySignIn(CONFIRM))).toBe(401);

    expect(await status(api.personPasskeys('no-one'))).toBe(404);
    expect(await status(api.removePersonPasskeys('no-one'))).toBe(404);
    expect(await status(fake('').personPasskeys(lanId))).toBe(401);
    expect(await status(fake('').removePersonPasskeys(lanId))).toBe(401);
    await operatorSets(api, { passkey: false });
    expect(await status(api.personPasskeys(lanId))).toBe(404);
    expect(await status(api.removePersonPasskeys(lanId))).toBe(404);
  });

  it('A person’s own acts name a customer or an order by its code only to a viewer who may open that kind’s page, each by its own see', async () => {
    const lan = DEMO_EMPLOYEES[0];
    const viewer = DEMO_EMPLOYEES[6];
    const held = { client: `fake.session.${lan.id}` };
    const api = fake('', held);
    const customer = DEMO_CUSTOMERS[0];
    const order = DEMO_ORDERS.find((one) => one.state === 'draft' && one.day === DEMO_TODAY)!;
    const { v } = await docIn(api, 'customers', customer.id);
    await api.saveCustomer(customer.id, {
      name: `${customer.name} Jr`,
      extra: customer.extra,
      version: v,
    });
    const { v: version } = await orderAt(api, order.day, order.id);
    await api.cancelOrder(order.id, { version });
    // one's own read names every code, whatever the person may open: the page decides the links
    expect((await api.ownActs()).lines.map((line) => line.ref?.kind).sort()).toEqual([
      'customer',
      'order',
    ]);
    const refs = async (...rights: string[]) => {
      held.client = 'fake.session';
      const doc = await personOf(api, viewer.id);
      await api.saveEmployee(viewer.id, {
        version: doc.version,
        name: viewer.name,
        extra: {},
        permissions: Object.fromEntries(rights.map((id) => [id, true])),
      });
      held.client = `fake.session.${viewer.id}`;
      return (await api.personHistoryBy(lan.id)).lines
        .filter((line) => 'ref' in line)
        .map((line) => line.ref?.kind);
    };

    expect(await refs('staff.canView')).toEqual([]);
    expect(await refs('staff.canView', 'products.canView', 'orders.canView')).toEqual(['order']);
    expect(await refs('staff.canView', 'customers.canView')).toEqual(['customer']);
    held.client = 'fake.session';
    expect((await api.personHistoryBy(lan.id)).lines.map((line) => line.ref?.kind).sort()).toEqual([
      'customer',
      'order',
    ]);
  });

  it('The fake tells one’s own password as held, set a week before the data set’s day until the person changes it, and refuses no one signed in', async () => {
    const api = fake('', { client: `fake.session.${DEMO_EMPLOYEES[0]?.id}` });
    const before = await api.ownPassword();

    await api.changePassword('Old-password-1!', 'New-password-2@');
    const after = await api.ownPassword();

    expect(before.held).toBe(true);
    expect(after.setAt ?? 0).toBeGreaterThan(before.setAt ?? Infinity);
    expect(await status(fake('').ownPassword())).toBe(401);
  });

  it('The fake tells a person with no password as not held, refuses their change as the server does, and holds one once the root gives it', async () => {
    const none = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0007')!;
    const held: { client?: string } = { client: `fake.session.${none.id}` };
    const api = fake('', held);

    expect(await api.ownPassword()).toEqual({ held: false, setAt: null });
    expect(await api.changePassword('Old-password-1!', 'New-password-2@')).toEqual({
      kind: 'wrong',
    });
    expect(await api.ownPassword()).toEqual({ held: false, setAt: null });
    await expect(api.changePassword('Old-password-1!', 'short')).rejects.toMatchObject({
      status: 400,
    });

    held.client = 'fake.session';
    await api.setPassword(none.id, null);
    held.client = `fake.session.${none.id}`;
    expect((await api.ownPassword()).held).toBe(true);
  });

  it('The fake answers the signed-in person’s own last ten acts, newest first, their own alone, the QR act to the root alone, and refuses no one signed in', async () => {
    const lan = DEMO_EMPLOYEES[0];
    const hung = DEMO_EMPLOYEES[1];
    const held: { client?: string } = { client: `fake.session.${lan.id}` };
    const api = fake('', held);

    expect(await api.ownActs()).toEqual({ lines: [] });
    held.client = 'fake.session';
    await api.issueQr(hung.id);
    held.client = `fake.session.${lan.id}`;
    for (let n = 0; n < 11; n += 1) {
      await api.addEmployee({ name: `Mới ${n}`, code: `EMP-02${n}`, extra: {} });
    }
    const own = await api.ownActs();
    expect(own.lines).toHaveLength(OWN_ACTS);
    expect(own.lines.every((line) => line.action === 'employee.create')).toBe(true);
    held.client = 'fake.session';
    await api.addEmployee({ name: 'Của gốc', code: 'EMP-0300', extra: {} });
    const root = await api.ownActs();
    expect(root.lines.map((line) => line.action)).toEqual(['employee.create', 'employee.qr']);
    expect(root.lines[0]?.id).not.toBe(own.lines[0]?.id);
    held.client = `fake.session.${lan.id}`;
    expect((await api.ownActs()).lines).toEqual(own.lines);
    expect(await status(fake('').ownActs())).toBe(401);
  });

  it('The fake answers a person’s history from its own writes alone: each act of a person, one’s own acts, newest first, a page at a time, and a refused read as the real one refuses', async () => {
    const lanId = DEMO_EMPLOYEES[0]?.id ?? '';
    const hungId = DEMO_EMPLOYEES[1]?.id ?? '';
    const baoId = DEMO_EMPLOYEES[3]?.id ?? '';
    const held: { client?: string; operator?: string } = { ...BOTH };
    const api = fake('', held);
    const actions = async (id: string) =>
      (await api.personHistory(id)).lines.map((line) => line.action);

    // the data set's own past is no one's history: only what was written here
    expect(await api.personHistory(hungId)).toEqual({ lines: [], next: null });

    const doc = (await personOf(api, hungId)).employee;
    const now = () => versionOf(api, hungId);
    const saved = await api.saveEmployee(hungId, {
      version: await now(),
      name: `${doc.name} Jr`,
      extra: { ...doc.extra, phone: '0900' },
    });
    if (saved.kind !== 'saved') throw new Error('a save at the version read is saved');
    await api.setPassword(hungId, null);
    const coded = await api.saveEmployee(hungId, {
      version: await now(),
      name: `${doc.name} Jr`,
      extra: { ...doc.extra, phone: '0900' },
      code: 'EMP-0099',
    });
    if (coded.kind !== 'saved') throw new Error('a free code is taken');
    const mailed = await api.setEmail(hungId, { version: await now(), email: 'hung@example.test' });
    if (mailed.kind !== 'set') throw new Error('a free email is taken');
    await api.issueQr(hungId);
    await api.savePhoto(hungId, { photo: DEMO_PHOTO ?? '', version: '' });
    await api.archiveEmployee(hungId, await now());
    await api.restoreEmployee(hungId, await now());
    await api.removePersonPasskeys(hungId);
    const added = await api.addEmployee({ name: 'Mới', code: 'EMP-0100', extra: {} });
    if (added.kind !== 'added') throw new Error('a free code is added');
    const imported = await api.importEmployees([{ name: 'Nhập', code: 'EMP-0101', extra: {} }]);
    const [one] = imported.results;
    if (one?.kind !== 'added') throw new Error('a free code is imported');

    expect(await actions(hungId)).toEqual([
      'employee.passkeysRemove',
      'employee.restore',
      'employee.archive',
      'employee.photo',
      'employee.qr',
      'employee.email',
      'employee.save',
      'employee.password',
      'employee.save',
    ]);
    expect((await api.personHistory(hungId)).lines.at(-1)).toMatchObject({
      by: DEMO_ROOT_NAME,
      changed: ['name', 'phone'],
    });
    expect(await actions(added.reply.employee.employee.id)).toEqual(['employee.create']);
    expect(await actions(one.employee.id)).toEqual(['employee.import']);

    // the operator switches the QR sign-in off: the act it made no longer shows
    await operatorSets(api, { qr: false });
    expect(await actions(hungId)).not.toContain('employee.qr');
    expect(await actions(hungId)).toContain('employee.photo');

    // one's own acts are entered under oneself; the root has no person to enter them under
    held.client = `fake.session.${baoId}`;
    await api.changePassword('old', 'Valid-pass-1!');
    await api.ownPasskeyAdd({ token: 'fake.token', response: CREDENTIAL });
    held.client = `fake.session.${lanId}`;
    await api.ownPasskeyRemove(DEMO_PERSON_PASSKEYS[0]?.id ?? '');
    held.client = 'fake.session';
    await api.changePassword('old', 'Valid-pass-1!');
    expect(await actions(baoId)).toEqual(['employee.passkey', 'employee.password']);
    expect(await actions(lanId)).toEqual(['employee.passkeyRemove']);
    expect((await api.personHistory(baoId)).lines[1]).toMatchObject({
      by: DEMO_EMPLOYEES[3]?.name,
    });

    // twenty to a page, the cursor the last line's
    for (let n = 0; n < 20; n++) await api.setPassword(lanId, null);
    const first = await api.personHistory(lanId);
    expect(first.lines).toHaveLength(20);
    expect(first.next).toBe(first.lines.at(-1)?.id);
    const second = await api.personHistory(lanId, first.next ?? '');
    expect(second.lines.map((line) => line.action)).toEqual(['employee.passkeyRemove']);
    expect(second.next).toBeNull();
    expect(await status(api.personHistory(lanId, 'not-a-line'))).toBe(400);

    // a page of the log with no line the viewer sees is read past: 21 QR acts, which only the root sees,
    // sit between a person's visible act and a viewer who is not the root
    held.client = 'fake.session';
    await operatorSets(api, { qr: true });
    await api.setPassword(baoId, null);
    for (let n = 0; n < 21; n++) await api.issueQr(baoId);
    expect((await api.personHistory(baoId)).lines).toHaveLength(20);
    held.client = `fake.session.${lanId}`;
    const viewed = await api.personHistory(baoId);
    expect(viewed.lines.map((line) => line.action)).not.toContain('employee.qr');
    expect(viewed.lines.length).toBeGreaterThan(0);
    expect(viewed.next).toBeNull();
    held.client = 'fake.session';

    // refused as the BFF refuses
    expect(await status(fake('').personHistory(lanId))).toBe(401);
    held.client = `fake.session.${DEMO_EMPLOYEES[4]?.id}`;
    expect(await status(api.personHistory(lanId))).toBe(403);
    held.client = 'fake.session';
    expect(await status(api.personHistory('no-one'))).toBe(404);
  });

  it('The fake enters every act a person’s writes make under their own name, and reads them back newest first, with the other person an act was on', async () => {
    const lanId = DEMO_EMPLOYEES[0]?.id ?? '';
    const driverId = DEMO_EMPLOYEES[4]?.id ?? '';
    const held: { client?: string } = { client: `fake.session.${lanId}` };
    const api = fake('', held);
    const actions = async (id: string, after?: string) =>
      (await api.personHistoryBy(id, after)).lines.map((line) => line.action);

    // nothing yet: the data set's own past is no one's history, and the root has none to read
    expect(await api.personHistoryBy(lanId)).toEqual({ lines: [], next: null });

    const customer = (await docsIn(api, 'customers'))[0];
    await api.addCustomer({ code: 'kh-91', name: 'Thêm', extra: {} });
    await api.saveCustomer(customer.record.id, { version: customer.v, name: 'Đổi', extra: {} });
    const product = (await docsIn(api, 'products'))[0];
    await api.addProduct({
      code: 'vt-91',
      name: 'Thêm',
      unit: 'bao',
      price: 5000,
      stocked: false,
      extra: {},
    });
    await api.saveProduct(product.record.id, {
      version: product.v,
      name: 'Đổi',
      unit: 'bao',
      price: 1000,
      stocked: false,
      extra: {},
    });
    const week = await weekOf(api, DEMO_TODAY);
    const draft = week.find((one) => one.state === 'draft')!;
    const read = await orderAt(api, draft.day, draft.id);
    const line = { productId: DEMO_PRODUCTS[1].id, quantity: 2 };
    const made = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [line],
        extra: {},
      }),
    );
    const saved = await api.saveOrder(made.record.id, {
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [line, { productId: DEMO_PRODUCTS[2].id, quantity: 1 }],
      extra: {},
      version: made.v,
    });
    const drivers = await driversIn(api);
    await confirmThenSend(api, made.record.id, {
      id: deliveryId(),
      version: saved.kind === 'done' ? saved.doc.v : '',
      driverId: drivers[0].id,
      day: DEMO_TODAY,
    });
    const waiting = (await requestsOn(api, DEMO_TODAY)).find((one) => one.state === 'waiting')!;
    await api.cancelDelivery(waiting.id, {
      version: (await deliveryAt(api, DEMO_TODAY, waiting.id)).v,
    });
    await api.sendOrder(waiting.order.id, {
      id: deliveryId(),
      version: (await orderAt(api, waiting.order.day, waiting.order.id)).v,
      driverId: drivers[0].id,
      day: DEMO_TODAY,
    });
    await api.cancelOrder(draft.id, { version: read.v });
    // the settings and the setup are the root's here, so its saves stand in no person's history
    held.client = 'fake.session';
    await api.saveConfig(DEMO_CONFIG, 'v1');
    await api.savePicture('logo-on-colour', 'data:image/png;base64,iVBORw0KGgo=', null);
    const config = await api.getStaffSetup();
    await api.saveStaffSetup(config.setup, config.version);
    held.client = `fake.session.${lanId}`;
    const added = await api.addEmployee({ name: 'Mới', code: 'EMP-0100', extra: {} });
    if (added.kind !== 'added') throw new Error('a free code is added');
    const newcomer = added.reply.employee.employee;
    const { version } = added.reply.employee;
    await api.saveEmployee(newcomer.id, { version, name: 'Mới Hơn', extra: {} });
    const own = await personOf(api, lanId);
    await api.saveEmployee(lanId, {
      version: own.version,
      name: 'Lan Mới',
      extra: own.employee.extra,
    });

    held.client = 'fake.session';
    const acts = [
      'customer.create',
      'customer.save',
      'product.create',
      'product.save',
      'order.create',
      'order.save',
      'order.confirm',
      'order.send',
      'delivery.cancel',
      'order.send',
      'order.cancel',
      'employee.create',
      'employee.save',
      'employee.save',
    ];
    // newest first, a page of twenty, and the acts of a person on others carry the other's id
    const mine = await api.personHistoryBy(lanId);
    expect(mine.lines.map((one) => one.action)).toEqual([...acts].reverse());
    expect(mine.next).toBeNull();
    expect(mine.lines[0]).toMatchObject({ action: 'employee.save', changed: ['name'] });
    expect(mine.lines[0]).not.toHaveProperty('target');
    expect(mine.lines[1]).toMatchObject({ action: 'employee.save', target: newcomer.id });
    expect(mine.lines[2]).toMatchObject({ action: 'employee.create', target: newcomer.id });
    expect(await actions(newcomer.id)).toEqual([]);

    // the day's close, and a driver's photo and delivery, are entered under their own person
    const closer = { client: `fake.session.${lanId}` };
    const settling = fake('', closer);
    const tungId = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id;
    const closing = await settling.closeDay(
      DEMO_TODAY,
      tungId,
      closeRequestFor(driverDay(await requestsOn(settling, DEMO_TODAY), tungId), 1),
    );
    expect(closing.kind).toBe('closed');
    closer.client = 'fake.session';
    expect((await settling.personHistoryBy(lanId)).lines.map((one) => one.action)).toEqual([
      'reconciliation.close',
    ]);

    const drove = { client: `fake.session.${driverId}` };
    const driving = fake('', drove);
    const toDeliver = (await mineOn(driving, DEMO_TODAY)).find((one) => one.state === 'waiting')!;
    const address = await driving.askPhotoAddress(
      toDeliver.id,
      photoAddressRequestOf(DEMO_WALK_PROOF),
    );
    await driving.putPhoto(address.kind === 'address' ? address.url : '', DEMO_WALK_PROOF);
    await driving.deliver(toDeliver.id, {
      version: await versionAt(driving, DEMO_TODAY, toDeliver.id),
    });
    drove.client = 'fake.session';
    expect((await driving.personHistoryBy(driverId)).lines.map((one) => one.action)).toEqual([
      'delivery.deliver',
      'delivery.photo',
    ]);
  });

  it('The fake pages what a person did twenty at a time, drops the lines the viewer’s page does not show, and refuses a read as the real one does', async () => {
    const lanId = DEMO_EMPLOYEES[0]?.id ?? '';
    const hungId = DEMO_EMPLOYEES[1]?.id ?? '';
    const held: { client?: string; operator?: string } = { client: `fake.session.${lanId}` };
    const api = fake('', held);
    for (let n = 0; n < 21; n++) {
      const [{ v, record }] = await docsIn(api, 'customers');
      await api.saveCustomer(record.id, { version: v, name: `N${n}`, extra: {} });
    }
    // an act on an item the company keeps, then switches off, is no line
    const { version } = await api.getPhoto(hungId);
    await api.savePhoto(hungId, { version, photo: DEMO_PHOTO ?? '' });
    held.client = 'fake.session';
    expect((await api.personHistoryBy(lanId)).lines[0]?.action).toBe('employee.photo');
    const first = await api.personHistoryBy(lanId);
    expect(first.lines).toHaveLength(20);
    expect(first.next).toBe(first.lines.at(-1)?.id);
    const second = await api.personHistoryBy(lanId, first.next ?? '');
    expect(second.lines).toHaveLength(2);
    expect(second.next).toBeNull();
    expect(await status(api.personHistoryBy(lanId, 'not-a-line'))).toBe(400);

    held.operator = 'fake.operator';
    const switches = await api.getStaffSwitches(DEMO_CODE);
    await api.setStaffSwitches(DEMO_CODE, {
      switches: { ...switches.switches, avatar: false },
      version: switches.version,
    });
    expect((await api.personHistoryBy(lanId)).lines[0]?.action).toBe('customer.save');
    expect((await api.personHistoryBy(lanId)).lines.map((one) => one.action)).not.toContain(
      'employee.photo',
    );
    // nor among the person’s own acts
    held.client = `fake.session.${lanId}`;
    expect((await api.ownActs()).lines.map((one) => one.action)).not.toContain('employee.photo');
    held.client = 'fake.session';

    expect(await status(fake('').personHistoryBy(lanId))).toBe(401);
    held.client = `fake.session.${DEMO_EMPLOYEES[4]?.id}`;
    expect(await status(api.personHistoryBy(lanId))).toBe(403);
    held.client = 'fake.session';
    expect(await status(api.personHistoryBy('no-one'))).toBe(404);
    expect(personActorId(lanId)).toBe(`employee.${lanId}`);
  });

  it('The fake takes a sign-up and shows its address waiting, refuses a taken, a kept and a waiting address, and a full queue', async () => {
    const held: { client?: string } = {};
    const code = { current: null as string | null };
    const api = createFakeApi({
      device: {
        authId: () => held.client ?? null,
        operatorAuthId: () => null,
        clientCode: () => code.current,
      },
      cue: null,
    });
    const request = { name: 'Phú Quý', contactName: 'An', contactPhone: '0901 234' };

    // the data set's waiting address is waiting, and an address nobody asked for is the demo's own
    code.current = DEMO_SIGN_UPS[0]?.code ?? '';
    await expect(api.getConfig()).rejects.toMatchObject({ status: 404, detail: SIGN_UP_WAITING });
    code.current = null;
    expect((await api.getConfig()).config.name).toBe(DEMO_CONFIG.name);

    expect(await api.signUp(request)).toEqual({ kind: 'sent', code: 'phu-quy' });
    code.current = 'phu-quy';
    await expect(api.getConfig()).rejects.toMatchObject({ status: 404, detail: SIGN_UP_WAITING });
    code.current = null;

    // a name whose address is held goes to the next: the demo's own, a kept one, the data set's waiting one
    for (const [name, made] of [
      ['Hoa Sen', 'hoa-sen-2'],
      ['WWW', 'www-2'],
      ['Operator', 'operator-2'],
      ['Son Ha', 'son-ha-2'],
    ] as const) {
      expect(await api.signUp({ ...request, name }), name).toEqual({ kind: 'sent', code: made });
    }
    // every address a name makes held is taken
    for (const held of codeCandidates('hung-thinh')) {
      await api.makeClient(held, 'Held', 'Nguyễn Thị Hoa');
    }
    expect(await api.signUp({ ...request, name: 'Hung Thinh' })).toEqual({ kind: 'taken' });

    // the queue holds 20: the data set's one, this one and the four above, then as many more, and the next is refused
    const waiting = 1 + 1 + 4;
    for (let index = 0; index < SIGN_UPS_WAITING_MAX - waiting; index += 1) {
      const name = `Co ${String.fromCharCode(97 + index)}`;
      expect(await api.signUp({ ...request, name })).toEqual({
        kind: 'sent',
        code: `co-${String.fromCharCode(97 + index)}`,
      });
    }
    expect(await status(api.signUp({ ...request, name: 'One More' }))).toBe(503);
  });

  it('The fake lists the waiting companies for an operator, approves one into a company whose address then opens, and refuses one so its address is free again', async () => {
    const held: { operator?: string } = { operator: 'fake.operator' };
    const code = { current: null as string | null };
    const api = createFakeApi({
      device: {
        authId: () => null,
        operatorAuthId: () => held.operator ?? null,
        clientCode: () => code.current,
      },
      cue: null,
    });
    const first = DEMO_SIGN_UPS[0];
    const request = { name: 'Phú Quý', contactName: 'An', contactPhone: '0901 234' };

    expect((await api.listSignUps()).map((one) => one.code)).toEqual([first.code]);
    expect(signUpListReplySchema.safeParse({ signUps: await api.listSignUps() }).success).toBe(
      true,
    );
    await api.signUp(request);
    expect((await api.listSignUps()).map((one) => one.code)).toEqual([first.code, 'phu-quy']);

    // approval makes the company, listed and no longer waiting, its address no longer marked
    const approved = await api.approveSignUp(first.code);
    expect(approved).toEqual({
      kind: 'approved',
      link: clientLinkPath(first.code),
      password: expect.any(String) as string,
    });
    expect(passwordIsValid((approved as { password: string }).password)).toBe(true);
    // an approved company starts with Branding alone, as a company the console makes
    expect((await api.getSettingsShown(first.code)).shown).toEqual(STARTING_SHOWN);
    expect((await api.listClients()).map((one) => one.code)).toContain(first.code);
    expect((await api.listSignUps()).map((one) => one.code)).toEqual(['phu-quy']);
    code.current = first.code;
    expect((await api.getConfig()).config.name).toBe(DEMO_CONFIG.name);

    // a refusal removes the request and frees the address, and the same address may ask again
    await api.refuseSignUp('phu-quy');
    expect(await api.listSignUps()).toEqual([]);
    expect(await api.signUp(request)).toEqual({ kind: 'sent', code: 'phu-quy' });

    // an address made meanwhile is taken: the approval says so and the request stays
    await api.makeClient('phu-quy', 'Made first', 'Nguyễn Thị Hoa');
    expect(await api.approveSignUp('phu-quy')).toEqual({ kind: 'taken' });
    expect((await api.listSignUps()).map((one) => one.code)).toEqual(['phu-quy']);

    expect(await status(api.approveSignUp('no-one'))).toBe(404);
    expect(await status(api.refuseSignUp('no-one'))).toBe(404);
    held.operator = undefined;
    expect(await status(api.listSignUps())).toBe(401);
    expect(await status(api.approveSignUp('phu-quy'))).toBe(401);
    expect(await status(api.refuseSignUp('phu-quy'))).toBe(401);
  });

  it('The fake makes the address from the name, answers the same request pressed again with it, and answers a cued 409 as a name taken', async () => {
    const code = { current: null as string | null };
    const device = {
      authId: () => null,
      operatorAuthId: () => 'fake.operator',
      clientCode: () => code.current,
    };
    const api = createFakeApi({ device, cue: null });
    const asking = (name: string, contactName = 'Hoa') => ({
      name,
      contactName,
      contactPhone: '0901234567',
    });

    const first = await api.signUp(asking('Công ty TNHH Vật liệu Hưng Thịnh'));
    const again = await api.signUp(asking('Công ty TNHH Vật liệu Hưng Thịnh'));
    const rival = await api.signUp(asking('Vật liệu Hưng Thịnh'));

    expect(first).toEqual({ kind: 'sent', code: 'vat-lieu-hung-thinh' });
    expect(
      (await api.listSignUps()).find((one) => one.code === 'vat-lieu-hung-thinh'),
    ).toMatchObject({
      contactName: 'Hoa',
    });
    expect(again).toEqual(first);
    expect(rival).toEqual({ kind: 'sent', code: 'vat-lieu-hung-thinh-2' });
    expect(await status(api.signUp(asking('公司')))).toBe(400);

    // The approval opens the company, and nothing trades: the owner signs in with the password.
    code.current = 'vat-lieu-hung-thinh';
    await expect(api.getConfig()).rejects.toMatchObject({ status: 404, detail: SIGN_UP_WAITING });
    await api.approveSignUp('vat-lieu-hung-thinh');
    expect((await api.getConfig()).config.name).toBe(DEMO_CONFIG.name);
    code.current = null;

    // A refused request leaves an address nobody is at, and the same address may be asked again.
    await api.refuseSignUp('vat-lieu-hung-thinh-2');
    code.current = 'vat-lieu-hung-thinh-2';
    await expect(api.getConfig()).rejects.toMatchObject({ status: 404, detail: null });
    await api.signUp(asking('Vật liệu Hưng Thịnh'));
    await expect(api.getConfig()).rejects.toMatchObject({ status: 404, detail: SIGN_UP_WAITING });

    // A cued 409 is the name taken, whatever the name.
    const cued = createFakeApi({ device, cue: parseCue('signUp:409') });
    expect(await cued.signUp(asking('Anything Co'))).toEqual({ kind: 'taken' });
  });

  it('C: Two fresh fakes mint the same QR link for the same person, so a screen that shows it reads the same on every build', async () => {
    const bao = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!;
    const first = await fake('', { client: 'fake.session' }).issueQr(bao.id);
    const second = await fake('', { client: 'fake.session' }).issueQr(bao.id);

    expect(second.link).toBe(first.link);
  });

  it('C: A QR code signs in once as the person it was shown for, a new code cancels the last, and a company whose operator turned the QR sign-in off shows and accepts none', async () => {
    const api = fake('', BOTH);
    const bao = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!;

    // the data set holds one for the phone's walk, and spending it uses it up
    expect((await api.signInQr(bao.id, DEMO_QR_SECRET)).user.name).toBe(bao.name);
    expect(await status(api.signInQr(bao.id, DEMO_QR_SECRET))).toBe(401);

    const first = await api.issueQr(bao.id);
    const second = await api.issueQr(bao.id);
    const secretOf = (link: string) => link.split('.').pop()!;
    expect(first.link).toBe(`/login?client-code=${DEMO_CODE}&qr=${bao.id}.${secretOf(first.link)}`);
    expect(second.expiresAt - Date.now()).toBeGreaterThan(14 * 60_000);
    expect(second.expiresAt - Date.now()).toBeLessThanOrEqual(15 * 60_000);
    expect(await status(api.signInQr(bao.id, secretOf(first.link)))).toBe(401);
    expect((await api.signInQr(bao.id, secretOf(second.link))).authId).toBe(
      `fake.session.${bao.id}`,
    );
    expect(await status(api.signInQr(bao.id, secretOf(second.link)))).toBe(401);
    expect(await status(api.signInQr('missing', secretOf(second.link)))).toBe(401);
    expect(await status(api.issueQr('missing'))).toBe(404);

    // someone who left is refused whatever the code says
    const left = DEMO_EMPLOYEES.find((person) => person.archived)!;
    const issued = await api.issueQr(left.id);
    const archivedRead = await personOf(api, left.id);
    expect(archivedRead.employee.archived).toBe(true);
    expect(await status(api.signInQr(left.id, secretOf(issued.link)))).toBe(401);
  });

  it('An invitation is a link of its own with three days, signs the person in once, replaces a QR code and is replaced by one', async () => {
    const api = fake('', BOTH);
    const bao = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!;
    const secretOf = (link: string) =>
      new URL(link, 'http://x').searchParams.get('invite')!.split('.')[1];

    const invite = await api.issueInvite(bao.id);

    expect(invite.link).toBe(
      `/login?invite=${bao.id}.${secretOf(invite.link)}&client-code=${DEMO_CODE}`,
    );
    expect(invite.expiresAt - Date.now()).toBeGreaterThan(2.9 * 86_400_000);
    // the data set's own code was sent to nobody; a press's is said to be replaced by the next
    expect(invite.replaced).toBeUndefined();
    const qr = await api.issueQr(bao.id);
    expect(qr.replaced).toBe(true);
    expect(await status(api.signInQr(bao.id, secretOf(invite.link)))).toBe(401);
    const again = await api.issueInvite(bao.id);
    expect(again.replaced).toBe(true);
    expect(await status(api.signInQr(bao.id, qr.link.split('.').pop()!))).toBe(401);
    expect((await api.signInQr(bao.id, secretOf(again.link))).user.name).toBe(bao.name);
    expect(await status(api.signInQr(bao.id, secretOf(again.link)))).toBe(401);
    expect(await status(api.issueInvite('missing'))).toBe(404);
  });

  it('An invitation sent is closed by every act that gives the person’s sign-in a new generation (a new code is none), as on the server, and a QR code is closed by none', async () => {
    const held = { client: 'fake.session' };
    const api = fake('', held);
    const bao = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!;
    const secretOf = (link: string) =>
      new URL(link, 'http://x').searchParams.get('invite')!.split('.')[1];
    const closed = async (act: () => Promise<unknown>) => {
      const acting = held.client;
      held.client = 'fake.session';
      const sent = await api.issueInvite(bao.id);
      held.client = acting;
      await act();
      return await status(api.signInQr(bao.id, secretOf(sent.link)));
    };
    const version = async () => (await personOf(api, bao.id)).version;

    expect(await closed(() => api.setPassword(bao.id, null))).toBe(401);
    expect(
      await closed(async () => {
        const off = await api.archiveEmployee(bao.id, await version());
        if (off.kind === 'archived') await api.restoreEmployee(bao.id, off.doc.version);
      }),
    ).toBe(401);
    // a new code is no new generation: the invitation stands, and opens once
    expect(
      await closed(async () =>
        api.saveEmployee(bao.id, {
          version: await version(),
          name: bao.name,
          extra: {},
          code: 'EMP-0099',
        }),
      ),
    ).toBe('answered');
    expect(await closed(() => api.removePersonPasskeys(bao.id))).toBe(401);
    held.client = `fake.session.${bao.id}`;
    expect(await closed(() => api.changePassword('Old-password-1!', 'New-password-2@'))).toBe(401);
    await api.ownPasskeyAdd({ token: 'fake.token', response: CREDENTIAL });
    expect(await closed(() => api.ownPasskeyRemove(CREDENTIAL.id))).toBe(401);

    // untouched, it opens once; a QR code, never an invitation, is left alone by the same acts
    held.client = 'fake.session';
    const sent = await api.issueInvite(bao.id);
    expect((await api.signInQr(bao.id, secretOf(sent.link))).user.name).toBe(bao.name);
    const code = await api.issueQr(bao.id);
    await api.setPassword(bao.id, null);
    expect((await api.signInQr(bao.id, code.link.split('.').pop()!)).user.name).toBe(bao.name);
  });

  it('an approved sign-up’s phone number is its owner’s sign-in name, and the door says it', async () => {
    const api = createFakeApi({
      device: {
        authId: () => null,
        operatorAuthId: () => 'fake.operator',
        clientCode: () => null,
      },
      cue: null,
    });
    const first = DEMO_SIGN_UPS[0];
    expect((await api.signInMethods()).ownerPhone).toBe(false);
    await expect(api.signIn('0903-555-012', 'pw')).rejects.toMatchObject({ status: 401 });

    await api.approveSignUp(first.code);

    expect((await api.signInMethods()).ownerPhone).toBe(true);
    for (const typed of ['0903 555 012', '0903-555-012', '+84 903 555 012']) {
      expect((await api.signIn(typed, 'pw')).user.name, typed).toBe(DEMO_ROOT_NAME);
    }
    // a phone that is not hers and a name with a letter in it open nothing
    await expect(api.signIn('0903555013', 'pw')).rejects.toMatchObject({ status: 401 });
    await expect(api.signIn('0903555012x', 'pw')).rejects.toMatchObject({ status: 401 });

    // a request whose phone is no real phone keeps no owner name
    const other = createFakeApi({
      device: { authId: () => null, operatorAuthId: () => 'fake.operator', clientCode: () => null },
      cue: null,
    });
    await other.signUp({ name: 'Phú Quý', contactName: 'An', contactPhone: '12 34' });
    await other.approveSignUp('phu-quy');
    expect((await other.signInMethods()).ownerPhone).toBe(false);
  });

  it('the door’s read names the four methods, on until the operator turns one off', async () => {
    const api = fake('', BOTH);
    expect(await api.signInMethods()).toEqual({
      code: true,
      email: true,
      qr: true,
      passkey: true,
      ownerPhone: false,
    });
    await operatorSets(api, { qr: false });
    expect(await api.signInMethods()).toEqual({
      code: true,
      email: true,
      qr: false,
      passkey: true,
      ownerPhone: false,
    });
  });

  it('C: Anyone signed in changes their own password, a wrong current one is said and not an error, and a password off the rule is a 400', async () => {
    const staff = fake('', { client: `fake.session.${DEMO_EMPLOYEES[0]?.id}` });
    const changed = await staff.changePassword('Old-password-1!', 'New-password-2@');

    expect(changed.kind === 'changed' && changed.session.user.name).toBe(DEMO_EMPLOYEES[0]?.name);
    expect(changed.kind === 'changed' && changed.session.authId).toBe(
      `fake.session.${DEMO_EMPLOYEES[0]?.id}`,
    );
    const root = fake('', { client: 'fake.session' });
    const rootChanged = await root.changePassword('Old-password-1!', 'New-password-2@');
    expect(rootChanged.kind === 'changed' && rootChanged.session.user.root).toBe(true);
    expect(await status(root.changePassword('Old-password-1!', 'weak'))).toBe(400);
    expect(await status(fake().changePassword('Old-password-1!', 'New-password-2@'))).toBe(401);

    // the cue makes the current password wrong, once
    const cued = fake('changePassword:403', { client: 'fake.session' });
    expect(await cued.changePassword('x', 'New-password-2@')).toEqual({ kind: 'wrong' });
    expect((await cued.changePassword('x', 'New-password-2@')).kind).toBe('changed');
  });

  it('C: The demo company keeps every item of a person and uses every way to sign in', async () => {
    const { api } = fakeParts('?fake', memory())!;
    expect((await api.getStaffSetup()).setup.fields).toEqual({
      ...DEMO_STAFF_SWITCHES,
      email: true,
      qr: true,
      passkey: true,
    });
  });

  it('The demo company answers as its data set holds it, and a save moves its version', async () => {
    const api = fake();
    expect(await api.getConfig()).toMatchObject({ config: DEMO_CONFIG, version: 'v1' });

    const renamed = { ...DEMO_CONFIG, name: 'Renamed' };
    expect(await api.saveConfig(renamed, 'v1')).toEqual({
      kind: 'saved',
      doc: { config: renamed, version: 'v2', pictures: expect.anything() as unknown },
    });
    expect(await api.getConfig()).toMatchObject({ config: renamed, version: 'v2' });
    expect(await api.saveConfig(DEMO_CONFIG, 'v1')).toEqual({ kind: 'conflict' });
    expect((await api.getConfig()).config.name).toBe('Renamed');
  });

  it('the fake serves each picture as its data URL and keeps a save, a removal and a conflict', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const api = fake();
    const first = await api.getConfig();
    expect(first.pictures.logo?.address).toBe(DEMO_LOGO);
    expect(first.pictures['logo-on-colour']).toBeNull();

    const saved = await api.savePicture('logo-on-colour', png, null);
    expect(saved.kind === 'saved' && saved.doc.pictures['logo-on-colour']?.address).toBe(png);
    // a picture moves nothing of the settings' version
    expect(saved.kind === 'saved' && saved.doc.version).toBe(first.version);
    const held = (await api.getConfig()).pictures['logo-on-colour']!;
    expect(held.address).toBe(png);

    const stale = await api.savePicture('logo-on-colour', null, 'old');
    expect(stale.kind === 'conflict' && stale.doc?.pictures['logo-on-colour']?.address).toBe(png);
    const gone = await api.savePicture('logo-on-colour', null, held.version);
    expect(gone.kind === 'saved' && gone.doc.pictures['logo-on-colour']).toBeNull();
    const again = await api.savePicture('logo-on-colour', png, null);
    expect(again.kind).toBe('saved');
    await expect(fake('savePicture:409').savePicture('logo', png, null)).resolves.toMatchObject({
      kind: 'conflict',
    });
  });

  it('the fake serves each icon as a data URL, the drawn one where none is saved, and keeps a save', async () => {
    const api = fake();
    const first = await api.getConfig();
    for (const kind of ['tab-icon', 'app-icon'] as const) {
      expect(first.pictures[kind]?.address).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
      expect(first.pictures[kind]?.version).toBe('');
    }
    // the same company draws the same icon, and a renamed one draws another
    expect((await api.getConfig()).pictures['tab-icon']).toEqual(first.pictures['tab-icon']);
    await api.saveConfig({ ...DEMO_CONFIG, name: 'Zed Trading' }, first.version);
    expect((await api.getConfig()).pictures['tab-icon']?.address).not.toBe(
      first.pictures['tab-icon']?.address,
    );

    // letters given to the company draw another icon, and taking them away draws the first again
    const named = await api.getConfig();
    await api.saveConfig({ ...DEMO_CONFIG, name: 'Zed Trading', markLetters: 'TH' }, named.version);
    const lettered = await api.getConfig();
    expect(lettered.pictures['tab-icon']?.address).not.toBe(named.pictures['tab-icon']?.address);
    expect(lettered.pictures['app-icon']?.address).not.toBe(named.pictures['app-icon']?.address);
    await api.saveConfig({ ...DEMO_CONFIG, name: 'Zed Trading' }, lettered.version);
    expect((await api.getConfig()).pictures['tab-icon']?.address).toBe(
      named.pictures['tab-icon']?.address,
    );

    const uploaded = 'data:image/png;base64,AAAA';
    const saved = await api.savePicture('app-icon', uploaded, null, 'data:image/png;base64,BBBB');
    expect(saved.kind === 'saved' && saved.doc.pictures['app-icon']?.address).toBe(uploaded);
    const held = (await api.getConfig()).pictures['app-icon']!;
    expect(held.version).not.toBe('');
    const stale = await api.savePicture('app-icon', null, null);
    expect(stale.kind).toBe('conflict');
    const gone = await api.savePicture('app-icon', null, held.version);
    expect(gone.kind === 'saved' && gone.doc.pictures['app-icon']?.version).toBe('');
  });

  it('Each load is seeded afresh: a save in one fake is not in the next', async () => {
    const [first, second] = [fake(), fake()];
    await first.saveConfig({ ...DEMO_CONFIG, name: 'Renamed' }, 'v1');

    expect((await second.getConfig()).config.name).toBe(DEMO_CONFIG.name);
    expect(DEMO_CONFIG.name).toBe('Minh Phát');
  });

  it('The data set’s root signs in under its name, in any case, and any other name is a 401', async () => {
    const api = fake();

    expect((await api.signIn(' Root ', 'any')).user).toEqual({
      name: DEMO_ROOT_NAME,
      root: true,
      permissions: {},
    });
    expect(await status(api.signIn('someone', 'any'))).toBe(401);
  });

  it('A device with no handle is a 401 on `me`, the client’s and the operator’s', async () => {
    const api = fake();

    expect(await status(api.me())).toBe(401);
    expect(await status(api.operatorMe())).toBe(401);
    await expect(api.signOut()).resolves.toBeUndefined();
    await expect(api.operatorSignOut()).resolves.toBeUndefined();
  });

  it('A code any listed client holds is taken, and any other makes a client with a link', async () => {
    const api = fake('', { operator: 'fake.operator' });

    for (const client of DEMO_CLIENTS) {
      expect(await api.makeClient(client.code, client.name, 'Nguyễn Thị Hoa'), client.code).toEqual(
        {
          kind: 'taken',
        },
      );
    }
    expect(await api.makeClient('another-one', 'Another One', 'Nguyễn Thị Hoa')).toMatchObject({
      kind: 'made',
      client: { link: '/login?client-code=another-one', rootName: DEMO_ROOT_NAME },
    });
    expect(await api.makeClient('another-one', 'Again', 'Nguyễn Thị Hoa')).toEqual({
      kind: 'taken',
    });
  });

  it('The client list answers the data set’s three newest first, then a client made since leads it, and a device without the operator’s handle is a 401', async () => {
    const api = fake('', { operator: 'fake.operator' });
    const first = await api.listClients();

    expect(first.map((client) => client.code)).toEqual(['binh-an', 'hoa-sen', DEMO_CODE]);
    expect(first[0]).toEqual({
      code: 'binh-an',
      name: 'Bình An',
      madeAt: Date.UTC(2026, 9, 21, 12),
      link: '/login?client-code=binh-an',
      box: 'home',
    });

    await api.makeClient('another-one', 'Another One', 'Nguyễn Thị Hoa');
    const second = await api.listClients();
    expect(second.map((client) => client.code)).toEqual([
      'another-one',
      'binh-an',
      'hoa-sen',
      DEMO_CODE,
    ]);
    expect(second[0]?.name).toBe('Another One');
    expect(second[0]?.madeAt).toBeGreaterThan(Date.UTC(2026, 9, 21, 12));

    expect(await status(fake().listClients())).toBe(401);
  });
});

describe('the fake Api’s staff', () => {
  const [lan, , , bao, , , noPassword, left] = DEMO_EMPLOYEES;

  it('A person signs in under their code, in any case, with the permissions their department, position and own settings resolve to; the root’s add, and a password, make a person able to', async () => {
    const api = fake();

    const signedIn = await api.signIn(' emp-0001 ', 'pw');
    expect(signedIn.authId).toBe(`fake.session.${lan?.id}`);
    // office: view, create, edit; manager: delete; nobody but the root deletes a customer or a product
    expect(signedIn.user).toEqual({
      name: lan?.name,
      root: false,
      person: lan?.id,
      permissions: {
        ...Object.fromEntries(PERMISSIONS.map((id) => [id, true])),
        'settings.canEdit': false,
        'deliveries.canDeliver': false,
        'deliveries.canArrange': false,
        'customers.canDelete': false,
        'products.canDelete': false,
      },
    });
    // the warehouse sees the staff, the products, the orders and the delivery requests, and changes nothing
    expect((await api.signIn(bao?.code ?? '', 'pw')).user.permissions).toEqual({
      ...Object.fromEntries(PERMISSIONS.map((id) => [id, false])),
      'staff.canView': true,
      'products.canView': true,
      'orders.canView': true,
      'deliveries.canView': true,
    });

    // a person who left, one with no password yet and one unknown are each a 401
    for (const code of [left?.code, noPassword?.code, 'EMP-9999']) {
      expect(await status(api.signIn(code ?? '', 'pw')), String(code)).toBe(401);
    }
    await api.setPassword(noPassword?.id ?? '', null);
    expect((await api.signIn(noPassword?.code ?? '', 'pw')).user.root).toBe(false);
  });

  it('`me` answers the person the handle names, and the root for the root’s own', async () => {
    const staff = fake('', { client: `fake.session.${lan?.id}` });
    const root = fake('', { client: 'fake.session' });
    const stranger = fake('', { client: 'fake.session.unknown' });

    expect((await staff.me()).user.name).toBe(lan?.name);
    expect((await root.me()).user.root).toBe(true);
    // a handle that names nobody in the data set is the root's: a fake keeps no other sessions
    expect((await stranger.me()).user.root).toBe(true);
  });

  it('The fake lists the staff in code order, as the BFF does, a person added later among the rest', async () => {
    const api = fake('', { client: 'fake.session' });
    await api.addEmployee({ name: 'Đầu', code: 'a-1', extra: {} });
    await api.addEmployee({ name: 'Giữa', code: 'emp-00005', extra: {} });

    const codes = (await employeesOf(api)).map((person) => person.code);

    expect(codes.slice(0, 3)).toEqual(['A-1', 'EMP-00005', 'EMP-0001']);
    expect(codes).toEqual([...codes].sort((a, b) => (a < b ? -1 : 1)));
  });

  it('Only the root’s add gives a department, a position and a first password; a code is taken in any case, those who left too', async () => {
    const held = { client: `fake.session.${lan?.id}` };
    const api = fake('', held);
    const request = { name: 'Mới', code: 'new-1', extra: {} };

    for (const link of [{ departmentId: lan?.department?.id }, { positionId: lan?.position?.id }]) {
      expect(await status(api.addEmployee({ ...request, ...link }))).toBe(403);
    }
    const given = await api.addEmployee(request);
    expect(given.kind === 'added' && given.reply.password).toBeNull();
    expect(given.kind === 'added' && given.reply.employee.employee).toMatchObject({
      department: null,
      position: null,
    });
    held.client = 'fake.session';
    expect(await api.addEmployee({ ...request, code: 'NEW-1' })).toEqual({ kind: 'taken' });
    expect(await api.addEmployee({ ...request, code: 'root' })).toEqual({ kind: 'taken' });
    expect(await api.addEmployee({ ...request, code: left?.code.toLowerCase() ?? '' })).toEqual({
      kind: 'taken',
    });
    const rooted = await api.addEmployee({
      name: 'Gốc',
      code: 'new-2',
      extra: {},
      departmentId: lan?.department?.id,
    });
    expect(rooted.kind === 'added' && rooted.reply.employee.employee.department?.name).toBe(
      'Văn phòng',
    );
    expect(rooted.kind === 'added' && rooted.reply.password).toMatch(/^Tbnkhmvrqc/);
  });

  it('A person who left is switched back on: the flag goes, the version moves, a stale version is a conflict and the record is as it was', async () => {
    const api = fake();
    const left = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0008')!;
    const read = await personOf(api, left.id);
    expect(read.employee.archived).toBe(true);

    expect(await api.restoreEmployee(left.id, 'e99')).toEqual({ kind: 'conflict', current: read });
    const restored = await api.restoreEmployee(left.id, read.version);
    expect(restored.kind).toBe('restored');
    if (restored.kind !== 'restored') return;
    expect(restored.doc.version).not.toBe(read.version);
    expect(restored.doc.employee).toEqual({ ...read.employee, archived: false });
    expect((await personOf(api, left.id)).employee.archived).toBe(false);
    // the version read before is now stale
    // pressed again after its answer was lost, it is a success that writes nothing
    const pressed = await api.restoreEmployee(left.id, read.version);
    expect(pressed.kind === 'restored' && pressed.doc.version).toBe(await versionOf(api, left.id));
    expect((await api.archiveEmployee(left.id, read.version)).kind).toBe('conflict');
  });

  it('A person is deleted by the root over the version read: gone from the list, the copy and the read, a second delete still deleted, their history and code kept', async () => {
    const api = fake('', { client: 'fake.session' });
    const target = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0006')!;
    const read = await personOf(api, target.id);

    expect(await api.deleteEmployee(target.id, 'e99')).toEqual({ kind: 'conflict', current: read });
    expect(await api.deleteEmployee(target.id, read.version)).toMatchObject({ kind: 'deleted' });

    expect((await employeesOf(api)).map((one) => one.id)).not.toContain(target.id);
    const copy = await api.staffCopy('');
    expect(copy.changed && copy.data.people.map((one) => one.employee.id)).not.toContain(target.id);
    expect(await personOf(api, target.id).catch((error: unknown) => error)).toMatchObject({
      status: 404,
    });
    // a second delete ends as the real client reads the BFF's marked 404: deleted, as one never there
    for (const id of [target.id, 'no-such-person']) {
      const again = await api.deleteEmployee(id, read.version);
      expect(again).toEqual({ kind: 'deleted', copy: null });
    }
    const lines = await api.personHistory(target.id);
    expect(lines.lines[0]?.action).toBe('employee.delete');
    // the code may be given to somebody else
    const again = await api.addEmployee({ name: 'Again', code: target.code, extra: {} });
    expect(again.kind === 'added' && again.reply.employee.employee.code).toBe(target.code);
  });

  it('A customer and a product are saved over the version read, in their place in the list; a save over an older version is a conflict that carries the record as it is, or saved with nothing written where the record already holds its values, and saving one not there is a 404', async () => {
    const api = fake();
    const customer = (await docsIn(api, 'customers'))[0];
    const product = (await docsIn(api, 'products'))[0];
    const saveCustomer = (id: string, name = 'Đổi') =>
      api.saveCustomer(id, { version: customer.v, name, extra: { phone: '0900' } });
    const values = {
      name: 'Đổi',
      unit: 'tấn',
      price: 120000,
      stocked: !product.record.stocked,
      extra: { note: 'x' },
    };
    const saveProduct = (id: string, name = values.name) =>
      api.saveProduct(id, { ...values, name, version: product.v });

    const before = (await api.customersCopy('')).version;
    const saved = await saveCustomer(customer.record.id);
    const made = await saveProduct(product.record.id);
    if (saved.kind !== 'saved' || made.kind !== 'saved') throw new Error('both are saved');
    expect(saved.doc.record).toEqual({
      ...customer.record,
      name: 'Đổi',
      extra: { phone: '0900' },
    });
    expect(made.doc.record).toEqual({ ...product.record, ...values });
    expect([saved.doc.v, made.doc.v]).not.toEqual([customer.v, product.v]);
    expect((await docsIn(api, 'customers'))[0]).toEqual(saved.doc);
    expect((await docsIn(api, 'products'))[0]).toEqual(made.doc);
    expect(saved.copy).toEqual({ before, after: (await api.customersCopy('')).version });

    const [customers, products] = [await api.customersCopy(''), await api.productsCopy('')];
    const still = ({ version }: { version: string }) => ({ before: version, after: version });
    expect(await saveCustomer(customer.record.id)).toEqual({ ...saved, copy: still(customers) });
    expect(await saveProduct(product.record.id)).toEqual({ ...made, copy: still(products) });
    expect(await saveCustomer(customer.record.id, 'Khác')).toEqual({
      kind: 'conflict',
      current: saved.doc,
    });
    expect(await saveProduct(product.record.id, 'Khác')).toEqual({
      kind: 'conflict',
      current: made.doc,
    });
    expect([await api.customersCopy(''), await api.productsCopy('')]).toEqual([
      customers,
      products,
    ]);
    expect(await status(saveCustomer('missing'))).toBe(404);
    expect(await status(saveProduct('missing'))).toBe(404);
  });

  it('The ask brings the copies that moved since the versions held, as each is read alone, and says who asks as `me` does; with no session it is refused', async () => {
    const api = fake('', { client: 'fake.session' });
    const at = async () => ({
      staff: (await api.staffCopy('')).version,
      customers: (await api.customersCopy('')).version,
      products: (await api.productsCopy('')).version,
    });
    const held = await at();
    expect(await api.checkCopies(held)).toEqual({ moved: {}, ...(await api.me()) });
    const { record } = (await docsIn(api, 'products'))[0];
    await api.deleteProduct(record.id, (await docsIn(api, 'products'))[0].v);
    await api.addEmployee({ name: 'Mới', code: 'new-1', extra: {} });
    const { changed: _staff, ...staff } = await api.staffCopy('');
    const { changed: _products, ...products } = await api.productsCopy('');
    expect((await api.checkCopies(held)).moved).toEqual({ staff, products });
    expect((await api.checkCopies(await at())).moved).toEqual({});
    expect(await status(fake('').checkCopies(held))).toBe(401);
  });

  it('A customer and a product are deleted for good over the version read: a newer version is a conflict, one already gone is the same end, and the list no longer holds the record', async () => {
    const api = fake();
    const customer = (await docsIn(api, 'customers'))[0];
    const product = (await docsIn(api, 'products'))[0];
    const [customerId, productId] = [customer.record.id, product.record.id];

    expect(await api.deleteCustomer(customerId, 'old')).toEqual({
      kind: 'conflict',
      current: customer,
    });
    expect(await api.deleteProduct(productId, 'old')).toEqual({
      kind: 'conflict',
      current: product,
    });
    const { version: before } = await api.customersCopy('');
    const gone = await api.deleteCustomer(customerId, customer.v);
    expect(gone).toEqual({
      kind: 'deleted',
      copy: { before, after: (await api.customersCopy('')).version },
    });
    expect((await api.deleteProduct(productId, product.v)).kind).toBe('deleted');
    expect(await docsIn(api, 'customers')).not.toContainEqual(customer);
    expect(await docsIn(api, 'products')).not.toContainEqual(product);
    const twice = { kind: 'deleted', copy: null };
    expect(await api.deleteCustomer(customerId, customer.v)).toEqual(twice);
    expect(await api.deleteProduct(productId, product.v)).toEqual(twice);
    // the code is free again
    const again = await api.addCustomer({ code: customer.record.code, name: 'Lại', extra: {} });
    expect(again.kind).toBe('added');
  });

  it('A person without the delete right is refused the delete with a 403 and the record stays', async () => {
    const office = fake('', { client: `fake.session.${DEMO_EMPLOYEES[0]?.id}` });
    const customer = (await docsIn(office, 'customers'))[0];
    const product = (await docsIn(office, 'products'))[0];

    expect(await status(office.deleteCustomer(customer.record.id, customer.v))).toBe(403);
    expect(await status(office.deleteProduct(product.record.id, product.v))).toBe(403);
    expect(await docsIn(office, 'customers')).toContainEqual(customer);
    expect(await docsIn(office, 'products')).toContainEqual(product);
  });

  it('A draft that names a deleted product or customer is refused its save and its confirm, 400, naming which is gone; an order already confirmed is sent again all the same', async () => {
    const api = fake();
    const [customer, other] = await recordsIn(api, 'customers');
    const [one, two] = await recordsIn(api, 'products');
    const versionOf = async (kind: 'customers' | 'products', id: string) =>
      (await docIn(api, kind, id)).v;
    const drivers = await driversIn(api);
    const draft = (lines: { productId: string; quantity: number }[], customerId = customer.id) =>
      firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId,
          lines,
          extra: {},
        }),
      );
    const made = await draft([
      { productId: one.id, quantity: 1 },
      { productId: two.id, quantity: 1 },
    ]);
    const kept = await draft([{ productId: two.id, quantity: 1 }], other.id);
    await api.deleteProduct(one.id, await versionOf('products', one.id));

    const asked = async (call: () => Promise<unknown>) =>
      await call().then(
        () => null,
        (error: unknown) => (error instanceof ApiError ? [error.status, error.detail] : 'other'),
      );
    const confirm = (doc: typeof made) =>
      confirmThenSend(api, doc.record.id, {
        id: deliveryId(),
        version: doc.v,
        driverId: drivers[0].id,
        day: DEMO_TODAY,
      });
    expect(await asked(() => confirm(made))).toEqual([400, goneProduct(one.id, one.code)]);
    // the confirm with the version alone is held the same way
    expect(await asked(() => api.confirmOrder(made.record.id, { version: made.v }))).toEqual([
      400,
      goneProduct(one.id, one.code),
    ]);
    expect(
      await asked(() =>
        api.saveOrder(made.record.id, {
          customerId: customer.id,
          lines: [{ productId: one.id, quantity: 2 }],
          extra: {},
          version: made.v,
        }),
      ),
    ).toEqual([400, goneProduct(one.id, one.code)]);
    expect(await asked(() => draft([{ productId: one.id, quantity: 1 }]))).toEqual([
      400,
      goneProduct(one.id),
    ]);
    await api.deleteCustomer(other.id, await versionOf('customers', other.id));
    expect(await asked(() => confirm(kept))).toEqual([400, GONE_CUSTOMER]);
    // a confirm of a draft over a version that moved, and of an order already confirmed, meets the order as it stands
    const stale = await api.confirmOrder(kept.record.id, { version: 'stale' });
    expect(stale.kind).toBe('conflict');
    expect(
      await asked(() =>
        api.saveOrder(kept.record.id, {
          customerId: other.id,
          lines: [{ productId: two.id, quantity: 1 }],
          extra: {},
          version: kept.v,
        }),
      ),
    ).toEqual([400, GONE_CUSTOMER]);
    // a total too large is a plain refusal, naming nothing gone
    await api.saveProduct(two.id, {
      version: await versionOf('products', two.id),
      name: two.name,
      unit: two.unit,
      price: 10 ** 12,
      stocked: true,
      extra: {},
    });
    expect(
      await asked(() =>
        api.saveOrder(made.record.id, {
          customerId: customer.id,
          lines: [{ productId: two.id, quantity: 100_000 }],
          extra: {},
          version: made.v,
        }),
      ),
    ).toEqual([400, null]);
    // a confirmed order keeps its customer and lines as written: past orders read as before
    const confirmed = (await weekOf(api, DEMO_TODAY)).find((order) => order.state === 'confirmed')!;
    expect((await orderAt(api, confirmed.day, confirmed.id)).record.customer.name).toBe(
      confirmed.customer.name,
    );
  });

  it('A save over a newer version is a conflict, and a person who is not there is a 404', async () => {
    const api = fake();
    const id = bao?.id ?? '';
    const read = await personOf(api, id);
    const save = (version: string) => api.saveEmployee(id, { version, name: 'Đổi', extra: {} });

    expect((await save(read.version)).kind).toBe('saved');
    const current = await personOf(api, id);
    // the same save pressed again is a success, and another the first's conflict
    const pressed = await save(read.version);
    expect(pressed.kind === 'saved' && pressed.doc).toMatchObject(current);
    const other = { version: read.version, name: 'Khác', extra: {} };
    expect(await api.saveEmployee(id, other)).toEqual({ kind: 'conflict', current });
    expect(await api.archiveEmployee(id, read.version)).toEqual({ kind: 'conflict', current });
    expect(await status(personOf(api, 'missing'))).toBe(404);
    expect(await api.saveStaffSetup({ departments: [], positions: [], extra: {} }, 's0')).toEqual({
      kind: 'conflict',
    });
  });
});

describe('the fake Api’s import', () => {
  it('The rows that hold are added as people without a sign-in, each through the same add as one by hand: a code left empty is numbered past every code given, one taken is refused, and the cue fails the call whole', async () => {
    const api = fake('', { client: 'fake.session' });
    const { results } = await api.importEmployees([
      { name: 'Một', extra: { phone: '0900' } },
      { name: 'Hai', code: 'usr-7', extra: {}, departmentId: DEMO_STAFF_SETUP.departments[0]?.id },
      { name: 'Ba', code: 'emp-0002', extra: {} },
      { name: 'Bốn', extra: {} },
    ]);

    expect(results.map((result) => result.kind)).toEqual(['added', 'added', 'refused', 'added']);
    expect(results[2]).toEqual({ kind: 'refused', reason: 'taken' });
    const added = results.flatMap((result) => (result.kind === 'added' ? [result.employee] : []));
    expect(added.map((person) => person.code)).toEqual(['EMP-0009', 'USR-7', 'EMP-0010']);
    expect(added[1]?.department?.name).toBe('Kho');
    for (const person of added) {
      expect((await personOf(api, person.id)).signIn.ready, person.code).toBe(false);
    }
    expect((await employeesOf(api)).map((person) => person.code)).toContain('USR-7');

    const failing = fake('importEmployees:503', { client: 'fake.session' });
    expect(await status(failing.importEmployees([{ name: 'Một', extra: {} }]))).toBe(503);
    expect(await employeesOf(failing)).toHaveLength(DEMO_EMPLOYEES.length);
  });
});

describe('the fake Api’s customers and products', () => {
  const root = { client: 'fake.session' };

  it('The fake answers as the BFF does: both lists in the order added, the rows that hold added as records under a minted id with the code in capitals, one whose code is in the list or was given by an earlier row refused as taken, one the add would refuse as invalid, and the list then holding what was added', async () => {
    const api = fake('', root);

    expect((await recordsIn(api, 'customers')).map((one) => one.code)).toEqual(
      DEMO_CUSTOMERS.map((one) => one.code),
    );
    const { version } = await api.customersCopy('');
    const customers = await api.importCustomers([
      { code: 'kh-90', name: 'Một', extra: { phone: '0900' } },
      { code: 'KH-002', name: 'Đã có', extra: {} },
      { code: 'KH-90', name: 'Lặp', extra: {} },
      { code: 'a b', name: 'Mã sai', extra: {} },
      { code: 'KH-91', name: '', extra: {} },
    ] as Parameters<typeof api.importCustomers>[0]);
    expect(
      customers.results.map((result) => (result.kind === 'added' ? 'added' : result.reason)),
    ).toEqual(['added', 'taken', 'taken', 'invalid', 'invalid']);
    const added = customers.results[0];
    expect(added?.kind === 'added' && added.record).toMatchObject({
      code: 'KH-90',
      name: 'Một',
      extra: { phone: '0900' },
    });
    expect((await api.customersCopy(version)).changed).toBe(true);
    expect((await recordsIn(api, 'customers')).map((one) => one.code)).toEqual([
      ...DEMO_CUSTOMERS.map((one) => one.code),
      'KH-90',
    ]);

    const products = await api.importProducts([
      {
        code: 'vt-90',
        name: 'Một',
        unit: 'bao',
        price: 5000,
        stocked: true,
        extra: {},
      },
      {
        code: 'VT-91',
        name: 'Giá sai',
        unit: 'bao',
        price: 0,
        stocked: true,
        extra: {},
      },
      {
        code: 'VT-001',
        name: 'Đã có',
        unit: 'bao',
        price: 5000,
        stocked: true,
        extra: {},
      },
    ]);
    expect(
      products.results.map((result) => (result.kind === 'added' ? 'added' : result.reason)),
    ).toEqual(['added', 'invalid', 'taken']);
    expect((await recordsIn(api, 'products')).map((one) => [one.code, one.price]).at(-1)).toEqual([
      'VT-90',
      5000,
    ]);
    expect((await recordsIn(api, 'products')).map((one) => one.code)).toEqual([
      ...DEMO_PRODUCTS.map((one) => one.code),
      'VT-90',
    ]);
  });

  it('An add puts in the record the import would: a version of its own, the code in capitals, a code the list holds in either case refused as taken and nothing written, a body the import would refuse a 400, for whoever may edit orders alone', async () => {
    const api = fake('', root);

    const customer = await api.addCustomer({
      code: 'kh-90',
      name: 'Một',
      extra: { phone: '0900' },
    });
    expect(customer).toMatchObject({
      kind: 'added',
      doc: { record: { code: 'KH-90', name: 'Một', extra: { phone: '0900' } } },
    });
    if (customer.kind !== 'added') throw new Error('it is added');
    const { v, record } = customer.doc;
    const { id } = record;
    expect((await docsIn(api, 'customers')).at(-1)).toEqual(customer.doc);
    expect(await api.addCustomer({ code: 'Kh-90', name: 'Lặp', extra: {} })).toEqual({
      kind: 'taken',
    });
    expect(await api.addCustomer({ code: 'kh-001', name: 'Lặp', extra: {} })).toEqual({
      kind: 'taken',
    });
    expect(await status(api.addCustomer({ code: 'a b', name: 'x', extra: {} }))).toBe(400);
    expect(await status(api.addCustomer({ id: 'not-an-id', name: 'x', extra: {} }))).toBe(400);
    // the id sent again: the record where it holds what was sent, else it is `already`, and none is written
    expect(
      await api.addCustomer({ id, code: 'kh-90', name: 'Một', extra: { phone: '0900' } }),
    ).toEqual({ kind: 'added', doc: customer.doc, copy: expect.anything() as never });
    expect(await api.addCustomer({ id, code: 'KH-92', name: 'x', extra: {} })).toEqual({
      kind: 'already',
      current: customer.doc,
    });
    expect((await recordsIn(api, 'customers')).length).toBe(DEMO_CUSTOMERS.length + 1);
    // a save over the version the add gave is accepted, and moves it
    expect(await api.saveCustomer(id, { version: v, name: 'Hai', extra: {} })).toMatchObject({
      kind: 'saved',
      doc: { record: { code: 'KH-90', name: 'Hai' } },
    });
    expect((await docIn(api, 'customers', id)).v).not.toBe(v);

    const product = await api.addProduct({
      code: 'vt-90',
      name: 'Một',
      unit: 'bao',
      price: 5000,
      stocked: false,
      extra: {},
    });
    expect(product).toMatchObject({
      kind: 'added',
      doc: { record: { code: 'VT-90', stocked: false, price: 5000 } },
    });
    expect(
      await api.addProduct({
        code: 'VT-90',
        name: 'Lặp',
        unit: 'bao',
        price: 5000,
        stocked: false,
        extra: {},
      }),
    ).toEqual({ kind: 'taken' });
    expect(
      await status(
        api.addProduct({
          code: 'VT-93',
          name: 'x',
          unit: 'bao',
          price: 0,
          stocked: false,
          extra: {},
        }),
      ),
    ).toBe(400);
    expect((await recordsIn(api, 'products')).length).toBe(DEMO_PRODUCTS.length + 1);

    // the warehouse may not see orders: refused before the body is read, even a bad one
    const staff = fake('', { client: `fake.session.${DEMO_EMPLOYEES[3]?.id}` });
    expect(await status(staff.addCustomer({ code: 'KH-95', name: 'x', extra: {} }))).toBe(403);
    expect(await status(staff.addProduct({} as never))).toBe(403);
    // the office may edit orders
    const office = fake('', { client: `fake.session.${DEMO_EMPLOYEES[0]?.id}` });
    expect(await office.addCustomer({ code: 'KH-95', name: 'x', extra: {} })).toMatchObject({
      kind: 'added',
    });
  });

  it('An add with no code gets the next one, as the BFF makes it: KH-001 and SP-001 in an empty company, after the highest in a list, never again one that was deleted, and the import still asks a code', async () => {
    const empty = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: null,
      empty: true,
    });
    expect(await recordsIn(empty, 'customers')).toEqual([]);
    expect(await recordsIn(empty, 'products')).toEqual([]);
    expect(await orderDocsOn(empty, DEMO_TODAY)).toEqual([]);

    const first = await empty.addCustomer({ name: 'Hưng Thịnh', extra: {} });
    expect(first).toMatchObject({
      kind: 'added',
      doc: { record: { code: 'KH-001' } },
      copy: { before: '' },
    });
    const [{ v, record }] = await docsIn(empty, 'customers');
    expect((await empty.deleteCustomer(record.id, v)).kind).toBe('deleted');
    expect(await empty.addCustomer({ name: 'Hai', extra: {} })).toMatchObject({
      doc: { record: { code: 'KH-002' } },
    });
    expect(await empty.customersCopy('')).toMatchObject({ data: { numbering: { 'KH-': 2 } } });
    expect(
      await empty.addProduct({
        name: 'Xi măng',
        unit: 'bao',
        price: 95000,
        stocked: true,
        extra: {},
      }),
    ).toMatchObject({ kind: 'added', doc: { record: { code: 'SP-001' } } });
    const rows = await empty.importCustomers([{ name: 'Không mã', extra: {} }] as never);
    expect(
      rows.results.map((result) => (result.kind === 'added' ? 'added' : result.reason)),
    ).toEqual(['invalid']);

    // after the highest code of a list that already has some
    const api = fake('', root);
    await api.addCustomer({ code: 'KH-040', name: 'Bốn mươi', extra: {} });
    expect(await api.addCustomer({ name: 'Kế', extra: {} })).toMatchObject({
      doc: { record: { code: 'KH-041' } },
    });
  });

  it('A cue on an add: 409 answers the code as taken once, 503 and 403 raise, and the add then goes on', async () => {
    const taken = fake('addCustomer:409', root);
    expect(await taken.addCustomer({ code: 'KH-90', name: 'x', extra: {} })).toEqual({
      kind: 'taken',
    });
    expect(await taken.addCustomer({ code: 'KH-90', name: 'x', extra: {} })).toMatchObject({
      kind: 'added',
    });
    const product = {
      code: 'VT-90',
      name: 'x',
      unit: 'bao',
      price: 5000,
      stocked: false,
      extra: {},
    };
    expect(await fake('addProduct:409', root).addProduct(product)).toEqual({ kind: 'taken' });
    expect(await status(fake('addProduct:503', root).addProduct(product))).toBe(503);
    expect(await status(fake('addCustomer:403', root).addCustomer(product))).toBe(403);
  });

  it('Each list’s copy is the same for everybody it is sent to, the customers’ empty to a driver, and the two imports answer 403 to anyone but the root; a cue’s 403, 409 or 503 comes once, the call then answering as the data set does', async () => {
    // the driver's department holds only the right to deliver; the warehouse sees products and not customers; the office both
    const staff = fake('', { client: `fake.session.${DEMO_EMPLOYEES[4]?.id}` });
    const store = fake('', { client: `fake.session.${DEMO_EMPLOYEES[3]?.id}` });
    const office = fake('', { client: `fake.session.${DEMO_EMPLOYEES[0]?.id}` });
    const row = { code: 'KH-90', name: 'Một', extra: {} };
    const product = {
      code: 'VT-90',
      name: 'Một',
      unit: 'bao',
      price: 5000,
      stocked: true,
      extra: {},
    };

    for (const person of [staff, store, office]) {
      // the driver neither sees customers nor orders
      expect(await recordsIn(person, 'customers')).toEqual(person === staff ? [] : DEMO_CUSTOMERS);
      // the products come without a price to who holds no right to prices (the office does)
      expect(await recordsIn(person, 'products')).toEqual(
        withheldFrom(DEMO_PRODUCTS, priceSightOf((await person.me()).user)),
      );
      expect(await status(person.importCustomers([row]))).toBe(403);
      expect(await status(person.importProducts([product]))).toBe(403);
    }

    for (const code of [403, 409, 503]) {
      for (const name of ['customersCopy', 'productsCopy', 'importCustomers', 'importProducts']) {
        const cued = fake(`${name}:${code}`, root) as unknown as Record<
          string,
          (rows?: unknown[]) => Promise<unknown>
        >;
        const rows =
          name === 'importCustomers'
            ? [row]
            : name === 'importProducts'
              ? [product]
              : name.endsWith('Copy')
                ? ('' as unknown as unknown[])
                : undefined;
        expect(await status(cued[name](rows)), `${name} ${code}`).toBe(code);
        expect(await status(cued[name](rows)), `${name} again`).toBe('answered');
      }
    }
  });
});

describe('the fake Api’s naming of many people', () => {
  it('names the people who have none, counts one who already holds the name, skips one named, deleted or unknown, enters one line a person named, and refuses a call that is no naming', async () => {
    const api = fake('', { client: 'fake.session' });
    const added = async (name: string, code: string) => {
      const reply = await api.addEmployee({ name, code, extra: {} });
      if (reply.kind !== 'added') throw new Error('added');
      return reply.reply.employee.employee;
    };
    const [one, two, three] = [
      await added('USR-1', 'usr-1'),
      await added('USR-2', 'usr-2'),
      await added('Lan', 'usr-3'),
    ];

    const reply = await api.nameStaff([
      { id: one.id, name: 'Hùng' },
      { id: two.id, name: 'USR-2' },
      { id: three.id, name: 'Mai' },
      { id: newId(), name: 'Không ai' },
    ]);

    expect(reply).toEqual({ named: 2, skipped: 2 });
    const names = Object.fromEntries((await employeesOf(api)).map((p) => [p.code, p.name]));
    expect(names).toMatchObject({ 'USR-1': 'Hùng', 'USR-2': 'USR-2', 'USR-3': 'Lan' });
    expect(await status(api.nameStaff([]))).toBe(400);
  });
});

describe('the fake Api’s first setup', () => {
  const fresh = (state: 'open' | 'off' | 'begun', cue = '') =>
    createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: parseCue(cue || null),
      firstSetup: state,
    });
  const plan = (people: number, prefix = 'NV-', digits = 3) => ({
    plan: {
      departments: [
        { name: 'Kho', people },
        { name: 'Kế toán', people: 0 },
      ],
      numbering: { prefix, digits },
    },
  });
  const staffOf = async (api: ReturnType<typeof fresh>) => {
    const read = await api.staffCopy('');
    if (!read.changed) throw new Error('changed');
    return read.data;
  };

  it('tells the owner alone, asked while open, never after it is put off, asked while begun, and not asked once done', async () => {
    const open = fresh('open');
    expect((await open.me()).firstSetup).toEqual({ state: 'open', ask: true, quiet: [] });
    expect((await open.signIn(DEMO_ROOT_NAME, 'pw')).firstSetup?.ask).toBe(true);
    await open.quietFirstSetup('ask');
    await open.quietFirstSetup('ask');
    expect((await open.me()).firstSetup).toEqual({ state: 'open', ask: false, quiet: ['ask'] });
    await open.quietFirstSetup('names');
    await open.quietFirstSetup('setup');
    expect((await open.me()).firstSetup?.quiet).toEqual(['ask', 'names', 'setup']);
    expect((await fresh('off').me()).firstSetup?.ask).toBe(false);
    expect((await fresh('begun').me()).firstSetup).toEqual({
      state: 'begun',
      ask: true,
      quiet: [],
    });
    const begun = fresh('begun');
    await begun.firstSetup({});
    expect((await begun.me()).firstSetup).toEqual({ state: 'done', ask: false, quiet: [] });
    const demo = fake('', { client: 'fake.session' });
    expect((await demo.me()).firstSetup).toBeUndefined();
    const colleague = createFakeApi({
      device: { authId: () => `fake.session.${DEMO_EMPLOYEES[3]?.id}`, operatorAuthId: () => null },
      cue: null,
    });
    expect((await colleague.me()).firstSetup).toBeUndefined();
  });

  it('starts with the person’s picture on, and the other switches off, as a company made by its sign-up or the operator does', async () => {
    const served = (await staffOf(fresh('open'))).setup.fields;
    expect(served?.avatar).toBe(true);
    expect(served?.address).toBe(false);
  });

  it('makes the departments and the people, the owner keeping the first code, and answers the same on a press again', async () => {
    const api = fresh('open');

    const first = await api.firstSetup(plan(3));
    const again = await api.firstSetup(plan(3));

    expect(first).toEqual({ made: { departments: 2, people: 3 } });
    expect(again).toEqual(first);
    const { people, setup } = await staffOf(api);
    expect(people.map(({ employee }) => employee.code)).toEqual([
      'NV-001',
      'NV-002',
      'NV-003',
      'NV-004',
    ]);
    expect(people.slice(1).every(({ employee }) => employee.name === employee.code)).toBe(true);
    expect(people[1].employee.department?.id).toBe(setup.departments[0].id);
  });

  it('puts the owner’s code in the new format while it is a number of the old one', async () => {
    const api = fresh('open');

    await api.firstSetup(plan(2, 'USR-', 4));

    const { people } = await staffOf(api);
    expect(people.map(({ employee }) => employee.code)).toEqual([
      'USR-0001',
      'USR-0002',
      'USR-0003',
    ]);
  });

  it('finishes a setup begun with no plan, and refuses a press with no plan, a plan the digits do not hold, and a call that is no press', async () => {
    const begun = fresh('begun');
    expect(await begun.firstSetup({})).toEqual({ made: { departments: 3, people: 10 } });
    expect(await status(fresh('open').firstSetup({}))).toBe(400);
    expect(await status(fresh('open').firstSetup(plan(20, 'USR-', 1)))).toBe(400);
    expect(await status(fresh('open').firstSetup({ plan: { departments: [] } } as never))).toBe(
      400,
    );
  });

  it('makes the setup around the people already there, who keep their codes and no department, the new ones going on after every code held', async () => {
    const api = fresh('open');
    await api.addEmployee({ name: 'Một', extra: {} });
    await api.addEmployee({ name: 'Hai', extra: {} });
    expect((await api.me()).firstSetup?.ask).toBe(false);

    expect(await api.firstSetup(plan(2, 'USR-', 4))).toEqual({
      made: { departments: 2, people: 2 },
    });

    const { people } = await staffOf(api);
    expect(people.map(({ employee }) => employee.code)).toEqual([
      'USR-0001',
      'NV-002',
      'NV-003',
      'USR-0002',
      'USR-0003',
    ]);
    expect(people[1].employee.department).toBeNull();
    expect(people[1].employee.name).toBe('Một');
  });

  it('leaves her code as it is where a colleague holds the one meant for her', async () => {
    const api = fresh('open');
    await api.addEmployee({ name: 'Một', code: 'USR-0001', extra: {} });

    await api.firstSetup(plan(1, 'USR-', 4));

    const { people } = await staffOf(api);
    expect(people.map(({ employee }) => employee.code)).toEqual(['NV-001', 'USR-0001', 'USR-0002']);
  });

  it('is told nothing was made where the company has a department, and is refused where the company holds no first setup or the caller is no owner', async () => {
    const api = fresh('open');
    const read = await api.getStaffSetup();
    await api.saveStaffSetup(
      { ...read.setup, departments: [{ id: newId(), name: 'Kho', permissions: {}, extra: {} }] },
      read.version,
    );
    expect(await api.firstSetup(plan(1))).toEqual({ made: null });
    expect(await status(fake('', { client: 'fake.session' }).firstSetup({}))).toBe(403);
    expect(await status(fake('', { client: 'fake.session' }).quietFirstSetup('ask'))).toBe(403);
    const colleague = createFakeApi({
      device: { authId: () => `fake.session.${DEMO_EMPLOYEES[3]?.id}`, operatorAuthId: () => null },
      cue: null,
      firstSetup: 'open',
    });
    expect(await status(colleague.firstSetup({}))).toBe(403);
  });

  it('a setup begun and put off asks again while nobody was added by hand since, and ends with nobody made once somebody was', async () => {
    const asked = fresh('begun');
    await asked.addEmployee({ name: 'Một', extra: {} });
    await asked.quietFirstSetup('ask');
    // the person came after the setup began (a company made in that state), so it counts as added "since": she is not asked again
    expect((await asked.me()).firstSetup?.ask).toBe(false);

    const cut = fresh('begun');
    await cut.quietFirstSetup('ask');
    expect((await cut.me()).firstSetup?.ask).toBe(true);
    expect(await cut.firstSetup({})).toEqual({ made: { departments: 3, people: 10 } });

    const added = fresh('begun');
    await added.quietFirstSetup('ask');
    await added.addEmployee({ name: 'Một', extra: {} });
    expect((await added.me()).firstSetup?.ask).toBe(false);
    expect(await added.firstSetup({})).toEqual({ made: { departments: 3, people: 0 } });
    expect((await staffOf(added)).people).toHaveLength(2);
  });

  it('answers the cue once, and the press after it makes', async () => {
    const api = fresh('open', 'firstSetup:503');

    expect(await status(api.firstSetup(plan(1)))).toBe(503);
    expect(await api.firstSetup(plan(1))).toEqual({ made: { departments: 2, people: 1 } });
  });
});

describe('the fake Api’s import, a row the system is busy on', () => {
  it('A row whose add fails with a 503 is its own result, busy, and the call goes on to the next row; any other failure fails the call', async () => {
    const api = fake('addEmployee:503', { client: 'fake.session' });
    const reply = await api.importEmployees([
      { name: 'Một', code: 'usr-1', extra: {} },
      { name: 'Hai', code: 'usr-2', extra: {} },
    ]);

    expect(
      reply.results.map((result) => (result.kind === 'added' ? 'added' : result.reason)),
    ).toEqual(['busy', 'added']);
    expect((await employeesOf(api)).map((person) => person.code)).toEqual(
      expect.arrayContaining(['USR-2']),
    );
    expect((await employeesOf(api)).map((person) => person.code)).not.toContain('USR-1');

    const forbidden = fake('addEmployee:403', { client: 'fake.session' });
    expect(await status(forbidden.importEmployees([{ name: 'Một', extra: {} }]))).toBe(403);
  });
});

describe('the fake Api’s record and list', () => {
  const [, hung, chau, , , , , left] = DEMO_EMPLOYEES;

  it('A code left empty is the next number under the company’s prefix and length, counted past every code ever given, people who left included', async () => {
    const api = fake();

    const first = await api.addEmployee({ name: 'Một', extra: {} });
    // the data set's highest code is the one who left, EMP-0008
    expect(first.kind === 'added' && first.reply.employee.employee.code).toBe('EMP-0009');
    const second = await api.addEmployee({ name: 'Hai', code: '', extra: {} });
    expect(second.kind === 'added' && second.reply.employee.employee.code).toBe('EMP-0010');
    // a numbering the root saved is the one used
    const setup = await api.getStaffSetup();
    await api.saveStaffSetup(
      { ...setup.setup, numbering: { prefix: 'NV', digits: 3 } },
      setup.version,
    );
    const third = await api.addEmployee({ name: 'Ba', extra: {} });
    expect(third.kind === 'added' && third.reply.employee.employee.code).toBe('NV001');
    // and a code given is kept as given, in capitals
    const given = await api.addEmployee({ name: 'Bốn', code: 'usr-7', extra: {} });
    expect(given.kind === 'added' && given.reply.employee.employee.code).toBe('USR-7');
  });

  it('A person’s save carries the code: the person is then found under the new one, a code taken or a version moved is a result, a deleted person’s code may be given, and a person who is not there is a 404', async () => {
    const api = fake();
    const id = chau?.id ?? '';
    const read = await personOf(api, id);
    const save = (code: string | undefined, version = read.version, who = id) =>
      api.saveEmployee(who, { version, name: read.employee.name, extra: {}, code });
    const taken = async (answer: Promise<unknown>) => {
      const refused = await answer.catch((error: unknown) => error);
      expect(refused).toMatchObject({ status: 409, detail: 'code-taken' });
    };

    expect(await save('NEW-9', 'e0')).toEqual({ kind: 'conflict', current: read });
    await taken(save(` ${hung?.code.toLowerCase()} `));
    await taken(save(left?.code ?? ''));
    // ROOT, in any case, is the owner's sign-in name and no person's
    await taken(save(' Root '));
    const changed = await save('new-9');
    expect(changed.kind === 'saved' && changed.doc).toMatchObject({
      employee: { code: 'NEW-9' },
      signIn: { name: 'NEW-9' },
    });
    // a save that leaves the code out keeps it
    const kept = await save(undefined, changed.kind === 'saved' ? changed.doc.version : '');
    expect(kept.kind === 'saved' && kept.doc.employee.code).toBe('NEW-9');
    expect(await status(save('NEW-8', 'e1', 'missing'))).toBe(404);
    // it signs in under the new code, and the old is free
    expect((await api.signIn('new-9', 'pw')).authId).toBe(`fake.session.${id}`);
    expect(await status(api.signIn(chau?.code ?? '', 'pw'))).toBe(401);
    // a person deleted gives their code to another, and the number is not drawn again
    const gone = await api.addEmployee({ name: 'Cũ', code: 'EMP-0500', extra: {} });
    if (gone.kind !== 'added') throw new Error('a free code is added');
    await api.deleteEmployee(gone.reply.employee.employee.id, gone.reply.employee.version);
    const reused = await save('emp-0500', kept.kind === 'saved' ? kept.doc.version : '');
    expect(reused.kind === 'saved' && reused.doc.employee.code).toBe('EMP-0500');
    const next = await api.addEmployee({ name: 'Mới', extra: {} });
    expect(next.kind === 'added' && next.reply.employee.employee.code).not.toBe('EMP-0500');
    const again = await api.addEmployee({ name: 'Mới nữa', code: 'EMP-0500', extra: {} });
    expect(again.kind).toBe('taken');
  });

  it('One’s own photo is the signed-in person’s record alone, read with no right to view the staff, and refused to no one signed in or where the company keeps no photos', async () => {
    const mine = fake('', { client: `fake.session.${chau?.id}` });
    const other = fake('', { client: `fake.session.${hung?.id}` });

    expect(await mine.ownPhoto()).toEqual({ photo: DEMO_PHOTO, version: 'p1' });
    expect(await other.ownPhoto()).toEqual({ photo: null, version: '' });
    expect(await status(fake('').ownPhoto())).toBe(401);
  });

  it('A photo is read with its version, saved over the version read, and a moved one is a conflict', async () => {
    const api = fake();
    const photo = DEMO_PHOTO;

    // the data set holds one photo, the others have none yet
    expect(await api.getPhoto(chau?.id ?? '')).toEqual({ photo, version: 'p1' });
    expect(await api.getPhoto(hung?.id ?? '')).toEqual({ photo: null, version: '' });
    // a conflict carries the photo as it is now, for the page to take
    expect(await api.savePhoto(hung?.id ?? '', { photo, version: 'p1' })).toEqual({
      kind: 'conflict',
      current: { photo: null, version: '' },
    });
    expect(await api.savePhoto(hung?.id ?? '', { photo, version: '' })).toEqual({
      kind: 'saved',
      reply: { photo, version: 'p1' },
    });
    expect(await api.savePhoto(hung?.id ?? '', { photo, version: 'p1' })).toEqual({
      kind: 'saved',
      reply: { photo, version: 'p2' },
    });
    expect(await status(api.getPhoto('missing'))).toBe(404);
    expect(await status(api.savePhoto('missing', { photo, version: '' }))).toBe(404);
    // taken away over the version read, a moved one a conflict, none staying none
    expect(await api.removePhoto(hung?.id ?? '', 'p1')).toEqual({
      kind: 'conflict',
      current: { photo, version: 'p2' },
    });
    for (const version of ['p2', 'p2']) {
      expect(await api.removePhoto(hung?.id ?? '', version)).toEqual({
        kind: 'saved',
        reply: { photo: null, version: '' },
      });
    }
    expect(await api.getPhoto(hung?.id ?? '')).toEqual({ photo: null, version: '' });
  });

  it('A saved staff setup keeps its fields, its own fields and its numbering, and one saved without them keeps the stored ones, as the BFF does', async () => {
    const api = fake();
    const { setup, version } = await api.getStaffSetup();
    expect(setup.fields).toEqual(DEMO_STAFF_SETUP.fields);
    expect(setup.customFields).toHaveLength(4);

    // the switches are credo's: a save sending them off leaves them on, and the sign-in
    // methods are the operator's: a save sending one (here QR) cannot set it
    const changed = {
      ...setup,
      fields: { ...NO_FIELDS, avatar: true },
      customFields: [],
      numbering: { prefix: 'X-', digits: 2 },
    };
    const kept = await api.saveStaffSetup(changed, version);
    expect(kept.kind === 'saved' && kept.doc.setup).toMatchObject({
      ...changed,
      fields: setup.fields,
    });

    const bare = await api.saveStaffSetup(
      { departments: setup.departments, positions: setup.positions, extra: {} },
      kept.kind === 'saved' ? kept.doc.version : '',
    );
    expect(bare.kind === 'saved' && bare.doc.setup).toEqual({
      departments: setup.departments,
      positions: setup.positions,
      fields: setup.fields,
      customFields: changed.customFields,
      numbering: changed.numbering,
      extra: {},
    });
  });
});

describe('the fake’s save gives a department its colour, as the BFF does', () => {
  it('keeps a department’s slot through a rename, gives a new one a free slot, ignores a slot sent and drops a position’s', async () => {
    const api = fake();
    const { setup, version } = await api.getStaffSetup();
    const [kho, office, delivery] = setup.departments;
    expect(setup.departments.map((unit) => unit.colourSlot)).toEqual([1, 7, 5]);
    const saved = await api.saveStaffSetup(
      {
        ...setup,
        departments: [
          { ...kho, name: 'Kho lớn', colourSlot: 9 },
          office,
          delivery,
          { name: 'Bán hàng', permissions: {}, extra: {}, colourSlot: 1 },
        ],
        positions: setup.positions.map((unit) => ({ ...unit, colourSlot: 3 })),
      },
      version,
    );
    expect(saved.kind).toBe('saved');
    const kept = saved.kind === 'saved' ? saved.doc.setup : null;
    expect(kept?.departments.map((unit) => unit.colourSlot)).toEqual([
      1,
      7,
      5,
      assignColourSlot('Bán hàng', [1, 7, 5]),
    ]);
    for (const position of kept?.positions ?? []) expect(position).not.toHaveProperty('colourSlot');
  });
});

describe('the fake’s short name and personal information', () => {
  const [lan, , chau, , tung] = DEMO_EMPLOYEES;
  /** The fake as a data-set person is signed in to it. */
  const as = (who: (typeof DEMO_EMPLOYEES)[number] | undefined) =>
    fake('', { client: `fake.session.${who?.id}` });

  it('sends a person whole to who may see personal items, and without them to who may not', async () => {
    const api = fake();
    const sent = await personOf(api, tung?.id ?? '');
    expect(sent.employee.shortName).toBe('Tùng');
    expect(sent.employee.personal?.licence).toEqual({
      number: 'C0054321',
      class: 'C',
      expires: '2029-08-21',
    });
    const office = await api.signIn('EMP-0001', 'pw');
    expect(office.user.permissions['staff.canSeePersonal']).toBe(true);

    // Châu is in the warehouse, without the right: her device is sent him without them
    const warehouse = await personOf(as(chau), tung?.id ?? '');
    const { personal: _personal, ...bare } = sent.employee;
    expect(warehouse.employee).toEqual(bare);
  });

  it('refuses a save or an add carrying `personal` from who lacks the right, 403, and a save without it keeps what is stored', async () => {
    const held = { client: 'fake.session' };
    const api = fake('', held);
    // Châu may add and change people, without the sight of their personal details
    const given = await personOf(api, chau?.id ?? '');
    await api.saveEmployee(chau?.id ?? '', {
      version: given.version,
      name: given.employee.name,
      extra: given.employee.extra,
      permissions: { 'staff.canCreate': true, 'staff.canEdit': true },
    });
    held.client = `fake.session.${chau?.id}`;
    const found = await personOf(api, tung?.id ?? '');
    const save = { version: found.version, name: found.employee.name, extra: found.employee.extra };
    expect(
      await status(
        api.saveEmployee(tung?.id ?? '', { ...save, personal: { idCard: '000999999999' } }),
      ),
    ).toBe(403);
    expect(await status(api.addEmployee({ name: 'Mai', extra: {}, personal: {} }))).toBe(403);

    const saved = await api.saveEmployee(tung?.id ?? '', { ...save, shortName: 'Tùng K.' });
    expect(saved.kind === 'saved' && saved.doc.employee.shortName).toBe('Tùng K.');
    // the office reads what was stored, nothing lost
    held.client = `fake.session.${lan?.id}`;
    expect((await personOf(api, tung?.id ?? '')).employee.personal?.idCard).toBe('000100000005');
  });

  it('writes the items sent and keeps one switched off or left out as the BFF does, and `shortName: null` empties it', async () => {
    const api = fake();
    const found = await personOf(api, chau?.id ?? '');
    const kept = await api.saveEmployee(chau?.id ?? '', {
      version: found.version,
      name: found.employee.name,
      extra: found.employee.extra,
      shortName: null,
      personal: { startDate: '2024-03-04', birthDate: '1991-11-23' },
    });
    const doc = kept.kind === 'saved' ? kept.doc : null;
    expect(doc?.employee).not.toHaveProperty('shortName');
    // an item left out is kept (the ID card), one sent is written
    expect(doc?.employee.personal).toEqual({
      idCard: '000100000003',
      birthDate: '1991-11-23',
      startDate: '2024-03-04',
    });
    // a null item is emptied
    const again = await api.saveEmployee(chau?.id ?? '', {
      version: doc?.version ?? '',
      name: found.employee.name,
      extra: {},
      personal: { idCard: null },
    });
    expect(again.kind === 'saved' && again.doc.employee.personal).toEqual({
      birthDate: '1991-11-23',
      startDate: '2024-03-04',
    });
    // the add carries both, and is sent them back
    const added = await api.addEmployee({
      name: 'Mai',
      extra: {},
      shortName: 'Linh',
      personal: { idCard: '000200000009' },
    });
    expect(added.kind === 'added' && added.reply.employee.employee).toMatchObject({
      shortName: 'Linh',
      personal: { idCard: '000200000009' },
    });
  });

  it('refuses the photo, read and saved, while the avatar is off', async () => {
    const storage = memory();
    const api = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => 'fake.operator' },
      cue: parseCue(null),
      storage,
    });
    await api.setStaffSwitches(DEMO_CODE, {
      switches: { ...(await api.getStaffSwitches(DEMO_CODE)).switches, avatar: false },
      version: DEMO_MADE_TAG,
    });
    expect(await status(api.getPhoto(lan?.id ?? ''))).toBe(403);
    expect(await status(api.ownPhoto())).toBe(403);
    expect(await status(api.savePhoto(lan?.id ?? '', { photo: DEMO_PHOTO, version: '' }))).toBe(
      403,
    );
    expect(await status(api.removePhoto(lan?.id ?? '', 'p1'))).toBe(403);
  });
});

describe('the sign-ins follow the operator’s methods in the fake', () => {
  it('a code name, the root’s too, is refused as an unknown name while code + password is off, an email still signs in, and the code name signs in again once it is on', async () => {
    const api = fake('', BOTH);
    const hung = DEMO_EMPLOYEES[1];
    const read = await personOf(api, hung.id);
    await api.setEmail(hung.id, { version: read.version, email: 'hung@minh-phat.example' });
    await operatorSets(api, { code: false });

    expect(await status(api.signIn(hung.code, 'pw'))).toBe(401);
    expect((await api.signIn('hung@minh-phat.example', 'pw')).user.name).toBe(hung.name);
    // the root's code name is refused as an unknown name too: the way back is the operator
    expect(await status(api.signIn(DEMO_ROOT_NAME, 'pw'))).toBe(401);
    await operatorSets(api, { code: true });
    expect((await api.signIn(DEMO_ROOT_NAME, 'pw')).user.root).toBe(true);
    expect((await api.signIn(hung.code, 'pw')).user.name).toBe(hung.name);
  });

  it('a passkey sign-in and an email the operator turned off are refused as the BFF refuses them', async () => {
    const api = fake('', BOTH);
    await api.ownPasskeyAdd(CONFIRM);
    await operatorSets(api, { passkey: false, email: false });

    expect(await status(api.passkeySignIn(CONFIRM))).toBe(401);
    expect(await status(api.ownPasskeyOptions())).toBe(404);
    const hung = DEMO_EMPLOYEES[1];
    const read = await personOf(api, hung.id);
    expect(
      await status(api.setEmail(hung.id, { version: read.version, email: 'a@b.example' })),
    ).toBe(403);
  });

  it('`noQr` keeps the demo company’s methods with QR off, and leaves the methods already kept', async () => {
    const kept = (noQr: boolean, storage = memory()) =>
      createFakeApi({
        device: { authId: () => null, operatorAuthId: () => 'fake.operator' },
        cue: null,
        noQr,
        storage,
      });

    expect(await kept(true).signInMethods()).toEqual({
      code: true,
      email: true,
      qr: false,
      passkey: true,
      ownerPhone: false,
    });
    expect((await kept(false).signInMethods()).qr).toBe(true);

    const storage = memory();
    const first = kept(false, storage);
    await first.setClientSignInMethods(DEMO_CODE, {
      methods: { code: true, email: false, qr: true, passkey: false },
      version: DEMO_MADE_TAG,
    });
    expect(await kept(true, storage).signInMethods()).toEqual({
      code: true,
      email: false,
      qr: true,
      passkey: false,
      ownerPhone: false,
    });
  });
});

describe('the sign-in methods in the fake', () => {
  const ALL = { code: true, email: true, qr: true, passkey: true };
  const ONLY_EMAIL = { code: false, email: true, qr: false, passkey: false };
  const NONE = { code: false, email: false, qr: false, passkey: false };
  const KEY = `credo.fake.signInMethods.${DEMO_CODE}`;
  const withStorage = (
    storage = memory(),
    cue = '',
    held = { operator: 'fake.operator', client: 'fake.session' },
  ) => ({
    storage,
    api: createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => held.operator },
      cue: parseCue(cue || null),
      storage,
    }),
  });

  it('a company opened as new takes none of what the tab kept of the demo company, and its own saves stay within the visit', async () => {
    const storage = memory({
      [`credo.fake.staffSwitches.${DEMO_CODE}`]: JSON.stringify({
        switches: NO_SWITCHES,
        version: 'old',
      }),
      [`credo.fake.signInMethods.${DEMO_CODE}`]: JSON.stringify({
        methods: { code: true, email: true, qr: false, passkey: false },
        version: 'old',
      }),
      [`credo.fake.settingsShown.${DEMO_CODE}`]: JSON.stringify({
        shown: ['orders'],
        version: 'old',
      }),
    });
    const open = () =>
      createFakeApi({
        device: { authId: () => 'fake.session', operatorAuthId: () => 'fake.operator' },
        cue: null,
        firstSetup: 'open',
        storage,
      });
    const api = open();
    expect(await api.getStaffSwitches(DEMO_CODE)).toEqual({
      switches: STARTING_SWITCHES,
      version: DEMO_MADE_TAG,
    });
    expect(await api.getClientSignInMethods(DEMO_CODE)).toEqual({
      methods: STARTING_SIGN_IN_METHODS,
      version: DEMO_MADE_TAG,
    });
    // its own save is read back within the visit, and the tab's keep is left as it was
    const saved = await api.setClientSignInMethods(DEMO_CODE, {
      methods: { code: true, email: true, qr: true, passkey: false },
      version: DEMO_MADE_TAG,
    });
    expect(saved.kind).toBe('saved');
    expect((await api.getClientSignInMethods(DEMO_CODE)).methods.email).toBe(true);
    expect(
      clientSignInMethodsReplySchema.parse(
        JSON.parse(storage.getItem(`credo.fake.signInMethods.${DEMO_CODE}`)!),
      ).version,
    ).toBe('old');
    // a fake not opened as new still reads the tab's keep
    const demo = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => 'fake.operator' },
      cue: null,
      storage,
    });
    expect((await demo.getClientSignInMethods(DEMO_CODE)).version).toBe('old');
  });

  it('reads the demo company as it was made, a company made since as code and password alone, and saves over the tag read', async () => {
    const { api } = withStorage();

    const first = await api.getClientSignInMethods(DEMO_CODE);
    expect(first).toEqual({ methods: ALL, version: DEMO_MADE_TAG });
    await api.makeClient('another-one', 'Another One', 'Nguyễn Thị Hoa');
    const made = await api.getClientSignInMethods('another-one');
    expect(made.methods).toEqual(STARTING_SIGN_IN_METHODS);
    expect(made.version).toMatch(ULID);

    const saved = await api.setClientSignInMethods(DEMO_CODE, {
      methods: ONLY_EMAIL,
      version: DEMO_MADE_TAG,
    });
    expect(saved.kind === 'saved' && saved.doc.version).toMatch(ULID);
    const doc = saved.kind === 'saved' ? saved.doc : null;
    expect(doc?.methods).toEqual(ONLY_EMAIL);
    expect(await api.getClientSignInMethods(DEMO_CODE)).toEqual(doc);
    const again = await api.setClientSignInMethods(DEMO_CODE, {
      methods: ALL,
      version: doc!.version,
    });
    expect(again.kind === 'saved' && again.doc.version).not.toBe(doc!.version);
    // an old tag, the one it was made with too, is a conflict with the methods as they are now
    for (const version of [doc!.version, DEMO_MADE_TAG]) {
      const stale = await api.setClientSignInMethods(DEMO_CODE, { methods: ONLY_EMAIL, version });
      expect(stale).toEqual({
        kind: 'conflict',
        current: again.kind === 'saved' ? again.doc : null,
      });
    }
  });

  it('a company a sign-up’s approval makes starts with code and password alone', async () => {
    const { api } = withStorage();
    const [waiting] = await api.listSignUps();
    expect(await api.approveSignUp(waiting.code)).toMatchObject({ kind: 'approved' });
    expect((await api.getClientSignInMethods(waiting.code)).methods).toEqual(
      STARTING_SIGN_IN_METHODS,
    );
  });

  it('keeps a save in the tab for a reload, serves it in the setup and the copy, and answers the door with it', async () => {
    const storage = memory();
    const { api } = withStorage(storage);
    const before = await api.getStaffSetup();
    await api.setClientSignInMethods(DEMO_CODE, { methods: ONLY_EMAIL, version: DEMO_MADE_TAG });

    // a reload of the tab: a new fake over the same storage
    const reloaded = withStorage(storage).api;
    expect(await reloaded.getClientSignInMethods(DEMO_CODE)).toMatchObject({ methods: ONLY_EMAIL });
    expect(await reloaded.signInMethods()).toEqual({ ...ONLY_EMAIL, ownerPhone: false });
    const served = await reloaded.getStaffSetup();
    expect(served.setup.fields).toMatchObject({ email: true, qr: false, passkey: false });
    expect(served.setup.fields).not.toHaveProperty('code');
    expect(served.version).toBe(before.version);
    const copy = await reloaded.staffCopy('');
    expect(copy.changed && copy.data.setup).toEqual(served.setup);
  });

  it('drops a value that does not read', async () => {
    const storage = memory();
    for (const bad of [
      'not json',
      '{"methods":{"fax":true},"version":"x"}',
      '{"methods":{"code":true,"email":true,"qr":true,"passkey":true},"version":null}',
    ]) {
      storage.setItem(KEY, bad);
      const read = await withStorage(storage).api.getClientSignInMethods(DEMO_CODE);
      expect(read, bad).toEqual({ methods: ALL, version: DEMO_MADE_TAG });
    }
  });

  it('refuses as the BFF does: 401 without the operator, 404 for an unknown client, 400 for none ticked or a malformed save', async () => {
    const noOperator = createFakeApi({
      device: { authId: () => null, operatorAuthId: () => null },
      cue: null,
    });
    const { api } = withStorage();

    expect(await status(noOperator.getClientSignInMethods(DEMO_CODE))).toBe(401);
    expect(
      await status(
        noOperator.setClientSignInMethods(DEMO_CODE, { methods: ALL, version: DEMO_MADE_TAG }),
      ),
    ).toBe(401);
    expect(await status(api.getClientSignInMethods('nobody'))).toBe(404);
    expect(
      await status(api.setClientSignInMethods('nobody', { methods: ALL, version: DEMO_MADE_TAG })),
    ).toBe(404);
    expect(
      await status(
        api.setClientSignInMethods(DEMO_CODE, { methods: NONE, version: DEMO_MADE_TAG }),
      ),
    ).toBe(400);
    expect(
      await status(api.setClientSignInMethods(DEMO_CODE, { methods: ALL, version: 'v1' })),
    ).toBe(400);
    expect((await api.getClientSignInMethods(DEMO_CODE)).version).toBe(DEMO_MADE_TAG);
  });

  it('answers a cue once: 503 on the read and on the save, and a 409 that holds the methods as they are', async () => {
    for (const cue of ['getClientSignInMethods:503', 'setClientSignInMethods:503']) {
      const { api } = withStorage(memory(), cue);
      const call = cue.startsWith('get')
        ? () => api.getClientSignInMethods(DEMO_CODE)
        : () => api.setClientSignInMethods(DEMO_CODE, { methods: ALL, version: DEMO_MADE_TAG });
      expect(await status(call()), cue).toBe(503);
      expect(await status(call()), cue).toBe('answered');
    }
    const { api } = withStorage(memory(), 'setClientSignInMethods:409');
    const stale = await api.setClientSignInMethods(DEMO_CODE, {
      methods: ALL,
      version: DEMO_MADE_TAG,
    });
    expect(stale).toEqual({ kind: 'conflict', current: { methods: ALL, version: DEMO_MADE_TAG } });
    expect(
      (await api.setClientSignInMethods(DEMO_CODE, { methods: ALL, version: DEMO_MADE_TAG })).kind,
    ).toBe('saved');
  });
});

describe('the statuses and rules in the fake', () => {
  const KEY = `credo.fake.flow.${DEMO_CODE}`;
  const withStorage = (storage = memory()) => ({
    storage,
    api: createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => 'fake.operator' },
      cue: null,
      storage,
    }),
  });

  it('own-statuses#17: reads the default whole with no tag, saves a config over the tag read, and answers the old tags and none as conflicts holding the config now', async () => {
    const { api } = withStorage();
    expect(await api.getFlow(DEMO_CODE)).toEqual({ line: DEFAULT_LINE, version: null });
    await api.makeClient('another-one', 'Another One', 'Nguyễn Thị Hoa');
    expect(await api.getFlow('another-one')).toEqual({ line: DEFAULT_LINE, version: null });

    const saved = await api.setFlow(DEMO_CODE, { line: DEMO_OWN_LINE, version: null });
    const doc = saved.kind === 'saved' ? saved.doc : null;
    expect(doc?.line).toEqual(DEMO_OWN_LINE);
    expect(doc?.version).toMatch(ULID);
    expect(await api.getFlow(DEMO_CODE)).toEqual(doc);
    const again = await api.setFlow(DEMO_CODE, { line: DEFAULT_LINE, version: doc!.version });
    expect(again.kind === 'saved' && again.doc.version).not.toBe(doc!.version);
    for (const version of [doc!.version, null]) {
      expect(await api.setFlow(DEMO_CODE, { line: DEMO_OWN_LINE, version })).toEqual({
        kind: 'conflict',
        current: again.kind === 'saved' ? again.doc : null,
      });
    }
  });

  it('own-statuses#9: refuses as the BFF does: 401 without the operator, 404 for an unknown client, 400 for a malformed save or a config the check refuses', async () => {
    const noOperator = createFakeApi({
      device: { authId: () => null, operatorAuthId: () => null },
      cue: null,
    });
    const { api } = withStorage();
    const save = (flow: unknown, version: string | null = null) =>
      api.setFlow(DEMO_CODE, { line: flow, version } as never);

    expect(await status(noOperator.getFlow(DEMO_CODE))).toBe(401);
    expect(await status(noOperator.setFlow(DEMO_CODE, { line: DEFAULT_LINE, version: null }))).toBe(
      401,
    );
    expect(await status(api.getFlow('nobody'))).toBe(404);
    expect(await status(api.setFlow('nobody', { line: DEFAULT_LINE, version: null }))).toBe(404);
    expect(await status(save(DEFAULT_LINE, 'v1'))).toBe(400);
    expect(await status(save({ steps: 'x' }))).toBe(400);
    expect(await status(save('x'))).toBe(400);
    expect((await api.getFlow(DEMO_CODE)).version).toBeNull();
  });

  it('flow-editor#11: answers the root’s two calls as the server does: the default with no tag, a save over the tag read, 400 for a config the check refuses, a conflict holding the config now, and what the operator saves', async () => {
    const { api } = withStorage();
    expect(await api.getFlowSetup()).toEqual({ line: DEFAULT_LINE, version: null });

    const saved = await api.saveFlowSetup({ line: DEMO_OWN_LINE, version: null });
    const doc = saved.kind === 'saved' ? saved.doc : null;
    expect(doc?.line).toEqual(DEMO_OWN_LINE);
    expect(doc?.version).toMatch(ULID);
    expect(await api.getFlowSetup()).toEqual(doc);
    // the operator reads the same config, and its save is the root's next read
    expect(await api.getFlow(DEMO_CODE)).toEqual(doc);
    const theirs = await api.setFlow(DEMO_CODE, { line: DEFAULT_LINE, version: doc!.version });
    expect(await api.getFlowSetup()).toEqual(theirs.kind === 'saved' ? theirs.doc : null);
    expect(await api.saveFlowSetup({ line: DEMO_OWN_LINE, version: doc!.version })).toEqual({
      kind: 'conflict',
      current: theirs.kind === 'saved' ? theirs.doc : null,
    });
    expect(
      await status(
        api.saveFlowSetup({
          line: { steps: [], stock: { hold: 'x', out: 'left' } },
          version: null,
        }),
      ),
    ).toBe(400);
    expect(await status(api.saveFlowSetup({ line: DEFAULT_LINE, version: 'v1' }))).toBe(400);
  });

  it('flow-editor#11: answers a save the cue stops with the config now, as a conflict', async () => {
    const api = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: parseCue('saveFlowSetup:409'),
    });
    expect(await api.saveFlowSetup({ line: DEMO_OWN_LINE, version: null })).toEqual({
      kind: 'conflict',
      current: { line: DEFAULT_LINE, version: null },
    });
  });

  it('answers a save the cue stops with the config now, as a conflict', async () => {
    const api = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => 'fake.operator' },
      cue: parseCue('setFlow:409'),
    });
    expect(await api.setFlow(DEMO_CODE, { line: DEMO_OWN_LINE, version: null })).toEqual({
      kind: 'conflict',
      current: { line: DEFAULT_LINE, version: null },
    });
  });

  it('follows a reload of the tab, and drops a value that does not read', async () => {
    const storage = memory();
    const saved = await withStorage(storage).api.setFlow(DEMO_CODE, {
      line: DEMO_OWN_LINE,
      version: null,
    });
    expect((await withStorage(storage).api.getFlow(DEMO_CODE)).line).toEqual(DEMO_OWN_LINE);
    expect(saved.kind).toBe('saved');
    for (const bad of ['not json', '{"line":{"steps":1},"version":"x"}']) {
      storage.setItem(KEY, bad);
      expect(await withStorage(storage).api.getFlow(DEMO_CODE), bad).toEqual({
        line: DEFAULT_LINE,
        version: null,
      });
    }
  });
});

describe('the groups shown in the fake', () => {
  const ALL = {
    branding: true,
    languages: true,
    staff: true,
    customers: true,
    orders: true,
    deliveries: true,
    reconcile: true,
    products: true,
    prices: true,
    stock: true,
    flow: true,
  };
  const NO_STAFF = {
    branding: true,
    languages: true,
    staff: false,
    customers: true,
    orders: true,
    deliveries: true,
    reconcile: true,
    products: true,
    prices: true,
    stock: true,
    flow: true,
  };
  const KEY = `credo.fake.settingsShown.${DEMO_CODE}`;
  const withStorage = (storage = memory(), cue = '') => ({
    storage,
    api: createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => 'fake.operator' },
      cue: parseCue(cue || null),
      storage,
    }),
  });

  it('reads every group with no tag, saves over the tag read, and answers the old tags and none as conflicts holding the groups now', async () => {
    const { api } = withStorage();
    expect(await api.getSettingsShown(DEMO_CODE)).toEqual({ shown: ALL, version: null });
    // A company made from now on starts with Branding alone, as the BFF writes it; the demo company, none.
    await api.makeClient('another-one', 'Another One', 'Nguyễn Thị Hoa');
    expect(await api.getSettingsShown('another-one')).toEqual({
      shown: STARTING_SHOWN,
      version: expect.stringMatching(ULID) as string,
    });
    // A save naming some ticks keeps the others as held.
    const started = await api.getSettingsShown('another-one');
    const widened = await api.setSettingsShown('another-one', {
      shown: { staff: true },
      version: started.version,
    });
    expect(widened.kind === 'saved' && widened.doc.shown).toEqual({
      ...STARTING_SHOWN,
      staff: true,
    });

    const saved = await api.setSettingsShown(DEMO_CODE, { shown: NO_STAFF, version: null });
    const doc = saved.kind === 'saved' ? saved.doc : null;
    expect(doc?.shown).toEqual(NO_STAFF);
    expect(doc?.version).toMatch(ULID);
    expect(await api.getSettingsShown(DEMO_CODE)).toEqual(doc);
    const again = await api.setSettingsShown(DEMO_CODE, { shown: ALL, version: doc!.version });
    expect(again.kind === 'saved' && again.doc.version).not.toBe(doc!.version);
    for (const version of [doc!.version, null]) {
      expect(await api.setSettingsShown(DEMO_CODE, { shown: NO_STAFF, version })).toEqual({
        kind: 'conflict',
        current: again.kind === 'saved' ? again.doc : null,
      });
    }
  });

  it('the demo company’s own settings name the groups only once saved, and follow a reload of the tab', async () => {
    const storage = memory();
    const { api } = withStorage(storage);
    expect(await api.getConfig()).not.toHaveProperty('shown');
    await api.setSettingsShown(DEMO_CODE, { shown: NO_STAFF, version: null });

    expect((await api.getConfig()).shown).toEqual(NO_STAFF);
    expect((await api.getClientSettings(DEMO_CODE)).shown).toEqual(NO_STAFF);
    expect((await withStorage(storage).api.getConfig()).shown).toEqual(NO_STAFF);
    // another client's settings carry none
    expect(await api.getClientSettings('hoa-sen')).not.toHaveProperty('shown');
  });

  it('drops a value that does not read', async () => {
    const storage = memory();
    for (const bad of [
      'not json',
      '{"shown":{"fax":true},"version":"x"}',
      '{"shown":{"branding":true,"languages":true,"staff":true},"version":null}',
    ]) {
      storage.setItem(KEY, bad);
      expect(await withStorage(storage).api.getSettingsShown(DEMO_CODE), bad).toEqual({
        shown: ALL,
        version: null,
      });
    }
  });

  it('refuses as the BFF does: 401 without the operator, 404 for an unknown client, 400 for a malformed save', async () => {
    const noOperator = createFakeApi({
      device: { authId: () => null, operatorAuthId: () => null },
      cue: null,
    });
    const { api } = withStorage();

    expect(await status(noOperator.getSettingsShown(DEMO_CODE))).toBe(401);
    expect(
      await status(noOperator.setSettingsShown(DEMO_CODE, { shown: ALL, version: null })),
    ).toBe(401);
    expect(await status(api.getSettingsShown('nobody'))).toBe(404);
    expect(await status(api.setSettingsShown('nobody', { shown: ALL, version: null }))).toBe(404);
    expect(await status(api.setSettingsShown(DEMO_CODE, { shown: ALL, version: 'v1' }))).toBe(400);
    expect((await api.getSettingsShown(DEMO_CODE)).version).toBeNull();
  });

  it('answers a cue once: 503 on the read and on the save, and a 409 that holds the groups as they are', async () => {
    for (const cue of ['getSettingsShown:503', 'setSettingsShown:503']) {
      const { api } = withStorage(memory(), cue);
      const call = cue.startsWith('get')
        ? () => api.getSettingsShown(DEMO_CODE)
        : () => api.setSettingsShown(DEMO_CODE, { shown: ALL, version: null });
      expect(await status(call()), cue).toBe(503);
      expect(await status(call()), cue).toBe('answered');
    }
    const { api } = withStorage(memory(), 'setSettingsShown:409');
    expect(await api.setSettingsShown(DEMO_CODE, { shown: ALL, version: null })).toEqual({
      kind: 'conflict',
      current: { shown: ALL, version: null },
    });
    expect((await api.setSettingsShown(DEMO_CODE, { shown: ALL, version: null })).kind).toBe(
      'saved',
    );
  });
});

describe('the staff switches in the fake', () => {
  const OFF = {
    avatar: false,
    personalPhone: false,
    shortName: false,
    idCard: false,
    licence: false,
    birthDate: false,
    startDate: false,
    address: false,
  };
  const KEY = `credo.fake.staffSwitches.${DEMO_CODE}`;
  const withStorage = (
    storage = memory(),
    cue = '',
    held = { operator: 'fake.operator', client: 'fake.session' },
  ) => ({
    storage,
    api: createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => held.operator },
      cue: parseCue(cue || null),
      storage,
    }),
  });

  it('reads the demo company as it was made, a company made since as all off, and saves over the tag read', async () => {
    const { api } = withStorage();

    const first = await api.getStaffSwitches(DEMO_CODE);
    expect(first).toEqual({
      switches: {
        personalPhone: true,
        avatar: true,
        shortName: true,
        idCard: true,
        licence: true,
        startDate: true,
        birthDate: true,
        address: true,
      },
      version: DEMO_MADE_TAG,
    });
    await api.makeClient('another-one', 'Another One', 'Nguyễn Thị Hoa');
    expect(await api.getStaffSwitches('another-one')).toEqual({
      switches: OFF,
      version: DEMO_MADE_TAG,
    });

    const saved = await api.setStaffSwitches(DEMO_CODE, {
      switches: { ...first.switches, avatar: false, address: false },
      version: DEMO_MADE_TAG,
    });
    expect(saved.kind === 'saved' && saved.doc.version).toMatch(ULID);
    const doc = saved.kind === 'saved' ? saved.doc : null;
    expect(await api.getStaffSwitches(DEMO_CODE)).toEqual(doc);
    const again = await api.setStaffSwitches(DEMO_CODE, { switches: OFF, version: doc!.version });
    expect(again.kind === 'saved' && again.doc.version).not.toBe(doc!.version);
    // an old tag, the one it was made with too, is a conflict with the switches as they are now
    for (const version of [doc!.version, DEMO_MADE_TAG]) {
      const stale = await api.setStaffSwitches(DEMO_CODE, { switches: first.switches, version });
      expect(stale).toEqual({
        kind: 'conflict',
        current: again.kind === 'saved' ? again.doc : null,
      });
    }
  });

  it('serves the company’s setup, its copy and a person’s history with credo’s switches, and keeps them against the root’s save', async () => {
    const { api } = withStorage();
    const before = await api.getStaffSetup();
    await api.setStaffSwitches(DEMO_CODE, {
      switches: { ...OFF, birthDate: true },
      version: DEMO_MADE_TAG,
    });

    const served = await api.getStaffSetup();
    expect(served.setup.fields).toMatchObject({ ...OFF, birthDate: true });
    expect(served.version).toBe(before.version);
    const copy = await api.staffCopy('');
    expect(copy.changed && copy.data.setup).toEqual(served.setup);
    const saved = await api.saveStaffSetup(
      { ...served.setup, fields: { ...served.setup.fields!, birthDate: false, qr: false } },
      served.version,
    );
    // the sign-in methods are the operator's too: the root's save cannot turn QR off
    expect(saved.kind === 'saved' && saved.doc.setup.fields).toMatchObject({
      birthDate: true,
      qr: true,
    });
    // the photo item reads in a person's history
    const history = await api.personHistory(DEMO_EMPLOYEES[3].id);
    expect(history.lines.some((line) => line.action === 'employee.photo')).toBe(false);
  });

  it('shares what the operator saved with the company’s app of the same tab, and drops a value that does not read', async () => {
    const storage = memory();
    await withStorage(storage).api.setStaffSwitches(DEMO_CODE, {
      switches: { ...OFF, address: true },
      version: DEMO_MADE_TAG,
    });

    const other = withStorage(storage).api;
    expect((await other.getStaffSetup()).setup.fields).toMatchObject({ ...OFF, address: true });

    for (const bad of [
      'not json',
      '{"switches":{"fax":true},"version":"x"}',
      '{"switches":{},"version":null}',
    ]) {
      storage.setItem(KEY, bad);
      const read = await withStorage(storage).api.getStaffSwitches(DEMO_CODE);
      expect(read.version, bad).toBe(DEMO_MADE_TAG);
      expect(read.switches.avatar, bad).toBe(true);
    }
  });

  it('refuses as the BFF does: 401 without the operator, 404 for an unknown client, 400 for a malformed save', async () => {
    const noOperator = createFakeApi({
      device: { authId: () => null, operatorAuthId: () => null },
      cue: null,
    });
    const { api } = withStorage();

    expect(await status(noOperator.getStaffSwitches(DEMO_CODE))).toBe(401);
    expect(
      await status(
        noOperator.setStaffSwitches(DEMO_CODE, { switches: OFF, version: DEMO_MADE_TAG }),
      ),
    ).toBe(401);
    expect(await status(api.getStaffSwitches('nobody'))).toBe(404);
    expect(await status(noOperator.getClientSettings(DEMO_CODE))).toBe(401);
    expect(await status(api.getClientSettings('nobody'))).toBe(404);
    expect(
      await status(api.setStaffSwitches('nobody', { switches: OFF, version: DEMO_MADE_TAG })),
    ).toBe(404);
    expect(await status(api.setStaffSwitches(DEMO_CODE, { switches: OFF, version: 'v1' }))).toBe(
      400,
    );
  });

  it('saves a client’s settings as the company’s own save does: the demo company’s app wears them, another client’s stand in its map, an old version is a conflict holding the settings now', async () => {
    const { api } = withStorage();
    const demo = await api.getClientSettings(DEMO_CODE);
    const next = {
      ...demo.config,
      name: '  Hoa Sen Mới  ',
      description: ' Imported ',
      colour: '#2f7d6d',
    };

    const saved = await api.setClientSettings(DEMO_CODE, { config: next, version: demo.version });

    expect(saved.kind).toBe('saved');
    const worn = await api.getConfig();
    expect(worn.config).toMatchObject({
      name: 'Hoa Sen Mới',
      description: 'Imported',
      colour: '#2f7d6d',
    });
    expect(worn.version).not.toBe(demo.version);
    expect(saved.kind === 'saved' && saved.doc).toEqual(worn);
    const stale = await api.setClientSettings(DEMO_CODE, { config: next, version: demo.version });
    expect(stale).toEqual({ kind: 'conflict', current: worn });

    const other = await api.getClientSettings('hoa-sen');
    const kept = await api.setClientSettings('hoa-sen', {
      config: { ...other.config, colour: '#2f7d6d' },
      version: other.version,
    });
    expect(kept.kind === 'saved' && kept.doc.version).not.toBe(other.version);
    expect((await api.getClientSettings('hoa-sen')).config.colour).toBe('#2f7d6d');
    expect((await api.getConfig()).config.name).toBe('Hoa Sen Mới');
    const late = await api.setClientSettings('hoa-sen', {
      config: other.config,
      version: other.version,
    });
    expect(late.kind).toBe('conflict');
  });

  it('saves a client’s picture over its tag: the demo company’s app wears it, another client’s stands in its settings, a removal brings back its icon’s drawn one, an old tag is a conflict holding the settings now', async () => {
    const { api } = withStorage();
    const png = 'data:image/png;base64,iVBORw0KGgo=';

    const saved = await api.setClientPicture(DEMO_CODE, 'tab-icon', png, null);

    expect(saved.kind === 'saved' && saved.doc).toEqual(await api.getConfig());
    expect((await api.getConfig()).pictures['tab-icon']?.address).toBe(png);
    const demo = await api.getClientSettings(DEMO_CODE);
    const savedLogo = await api.setClientPicture(
      DEMO_CODE,
      'logo',
      png,
      demo.pictures.logo!.version,
    );
    const wornLogo = savedLogo.kind === 'saved' ? savedLogo.doc.pictures.logo : null;
    expect(wornLogo?.address).toBe(png);
    const removedDemo = await api.setClientPicture(DEMO_CODE, 'logo', null, wornLogo!.version);
    expect(removedDemo.kind === 'saved' && removedDemo.doc.pictures.logo).toBeNull();
    const staleDemo = await api.setClientPicture(DEMO_CODE, 'logo', png, 'old');
    expect(staleDemo.kind).toBe('conflict');

    const logo = await api.setClientPicture('hoa-sen', 'logo', png, null);
    const logoVersion = logo.kind === 'saved' ? logo.doc.pictures.logo!.version : '';
    expect(logo.kind === 'saved' && logo.doc.pictures.logo).toEqual({
      address: png,
      version: logoVersion,
    });
    // one counter for every client: the version of the demo's last picture is never this one
    expect(logoVersion).not.toBe(wornLogo!.version);
    expect((await api.getClientSettings('hoa-sen')).pictures.logo?.address).toBe(png);
    expect((await api.getConfig()).pictures.logo).toBeNull();
    const icon = await api.setClientPicture('hoa-sen', 'app-icon', png, null);
    const iconVersion = icon.kind === 'saved' ? icon.doc.pictures['app-icon']?.version : null;
    expect(iconVersion).toMatch(ULID);
    expect(iconVersion).not.toBe(logoVersion);
    const iconRemoved = await api.setClientPicture('hoa-sen', 'app-icon', null, iconVersion!);
    expect(iconRemoved.kind === 'saved' && iconRemoved.doc.pictures['app-icon']?.version).toBe('');
    const logoRemoved = await api.setClientPicture('hoa-sen', 'logo', null, logoVersion);
    expect(logoRemoved.kind === 'saved' && logoRemoved.doc.pictures.logo).toBeNull();
    const stale = await api.setClientPicture('hoa-sen', 'logo', png, logoVersion);
    expect(stale.kind === 'conflict' && stale.doc?.pictures.logo).toBeNull();
  });

  it('refuses a client’s picture save as the BFF does (401 without the operator, 404 for an unknown client) and answers its cue once', async () => {
    const noOperator = createFakeApi({
      device: { authId: () => null, operatorAuthId: () => null },
      cue: null,
    });
    const { api } = withStorage();
    const png = 'data:image/png;base64,iVBORw0KGgo=';

    expect(await status(noOperator.setClientPicture(DEMO_CODE, 'logo', png, null))).toBe(401);
    expect(await status(api.setClientPicture('nobody', 'logo', png, null))).toBe(404);
    const down = withStorage(memory(), 'setClientPicture:503').api;
    expect(await status(down.setClientPicture('hoa-sen', 'logo', png, null))).toBe(503);
    const { api: stale } = withStorage(memory(), 'setClientPicture:409');
    const answer = await stale.setClientPicture('hoa-sen', 'logo', png, null);
    expect(answer.kind === 'conflict' && answer.doc?.config.name).toBe(
      DEMO_CLIENTS.find((one) => one.code === 'hoa-sen')?.name,
    );
  });

  it('copies a client’s picture from another client that holds it at that version: the demo company’s app wears it, another client’s stands in its settings, each copy at a version of its own', async () => {
    const { api } = withStorage();
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const other = 'data:image/png;base64,iVBORw0KGgoAAAA=';
    const hoaSen = await api.getClientSettings('hoa-sen');
    const made = await api.setClientPicture('hoa-sen', 'logo', png, hoaSen.pictures.logo!.version);
    const from = {
      code: 'hoa-sen',
      version: made.kind === 'saved' ? made.doc.pictures.logo!.version : '',
    };
    const demoNow = await api.getClientSettings(DEMO_CODE);

    const copied = await api.copyClientPicture(
      DEMO_CODE,
      'logo',
      from,
      demoNow.pictures.logo!.version,
    );

    const worn = copied.kind === 'saved' ? copied.doc.pictures.logo : null;
    expect(worn?.address).toBe(png);
    expect([from.version, demoNow.pictures.logo!.version]).not.toContain(worn?.version);
    expect((await api.getConfig()).pictures.logo?.address).toBe(png);
    const minhPhat = await api.makeClient('minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa');
    expect(minhPhat.kind).toBe('made');
    const startOfMinh = await api.getClientSettings('minh-phat');
    const second = await api.setClientPicture(
      'minh-phat',
      'logo',
      other,
      startOfMinh.pictures.logo!.version,
    );
    const secondVersion = second.kind === 'saved' ? second.doc.pictures.logo!.version : '';
    expect(secondVersion).not.toBe(from.version);
    const into = await api.copyClientPicture('minh-phat', 'logo', from, secondVersion);
    const stands = into.kind === 'saved' ? into.doc.pictures.logo : null;
    expect(stands?.address).toBe(png);
    expect([from.version, secondVersion, worn?.version]).not.toContain(stands?.version);
    expect((await api.getClientSettings('minh-phat')).pictures.logo).toEqual(stands);
  });

  it('refuses a picture copy as the BFF does: 401 without the operator, 404 for an unknown client, a conflict over a moved tag holding the settings now, 400 for a source that is no client, holds none or holds another version, and answers its cue once', async () => {
    const noOperator = createFakeApi({
      device: { authId: () => null, operatorAuthId: () => null },
      cue: null,
    });
    const { api } = withStorage();
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const hoaSen = await api.getClientSettings('hoa-sen');
    const made = await api.setClientPicture('hoa-sen', 'logo', png, hoaSen.pictures.logo!.version);
    const version = made.kind === 'saved' ? made.doc.pictures.logo!.version : '';
    const from = { code: 'hoa-sen', version };

    expect(await status(noOperator.copyClientPicture(DEMO_CODE, 'logo', from, null))).toBe(401);
    expect(await status(api.copyClientPicture('nobody', 'logo', from, null))).toBe(404);
    const moved = await api.copyClientPicture(DEMO_CODE, 'logo', from, 'old');
    expect(moved.kind === 'conflict' && moved.doc?.config.name).toBeTruthy();
    const demoLogo = (await api.getClientSettings(DEMO_CODE)).pictures.logo!.version;
    for (const bad of [
      { code: 'nobody', version },
      { code: 'hoa-sen', version: '00000000000000000000000999' },
      { code: DEMO_CODE, version: '00000000000000000000000001' },
    ]) {
      expect(await status(api.copyClientPicture('hoa-sen', 'tab-icon', bad, null))).toBe(400);
    }
    expect(await status(api.copyClientPicture(DEMO_CODE, 'tab-icon', from, null))).toBe(400);
    expect(demoLogo).toBeTruthy();
    const down = withStorage(memory(), 'copyClientPicture:503').api;
    expect(await status(down.copyClientPicture(DEMO_CODE, 'logo', from, null))).toBe(503);
    const { api: stale } = withStorage(memory(), 'copyClientPicture:409');
    const answer = await stale.copyClientPicture('hoa-sen', 'logo', from, null);
    expect(answer.kind).toBe('conflict');
  });

  it('refuses a client’s settings save as the BFF does: 401 without the operator, 404 for an unknown client, 400 for a malformed save', async () => {
    const noOperator = createFakeApi({
      device: { authId: () => null, operatorAuthId: () => null },
      cue: null,
    });
    const { api } = withStorage();
    const demo = await api.getClientSettings(DEMO_CODE);
    const ok = { config: demo.config, version: demo.version };

    expect(await status(noOperator.setClientSettings(DEMO_CODE, ok))).toBe(401);
    expect(await status(api.setClientSettings('nobody', ok))).toBe(404);
    expect(
      await status(
        api.setClientSettings(DEMO_CODE, {
          config: { ...demo.config, name: '' },
          version: demo.version,
        }),
      ),
    ).toBe(400);
  });

  it('answers the settings’ save cue once: 503, and a 409 that holds the settings as they are', async () => {
    const demo = await withStorage().api.getClientSettings(DEMO_CODE);
    const ok = { config: demo.config, version: demo.version };
    const down = withStorage(memory(), 'setClientSettings:503').api;
    expect(await status(down.setClientSettings(DEMO_CODE, ok))).toBe(503);
    expect(await status(down.setClientSettings(DEMO_CODE, ok))).toBe('answered');
    const { api } = withStorage(memory(), 'setClientSettings:409');
    expect((await api.setClientSettings(DEMO_CODE, ok)).kind).toBe('conflict');
    expect((await api.setClientSettings(DEMO_CODE, ok)).kind).toBe('saved');
  });

  it('answers the settings’ 409 cue for a client not read yet with that client’s own settings, not the demo company’s', async () => {
    const { api } = withStorage(memory(), 'setClientSettings:409');
    const ok = { config: (await api.getClientSettings(DEMO_CODE)).config, version: 'v1' };

    const answer = await api.setClientSettings('hoa-sen', ok);

    expect(answer.kind === 'conflict' && answer.current.config.name).toBe(
      DEMO_CLIENTS.find((one) => one.code === 'hoa-sen')?.name,
    );
  });

  it('answers a cue once: 503 on the read and on the save, and a 409 that holds the switches as they are', async () => {
    for (const cue of ['getStaffSwitches:503', 'setStaffSwitches:503']) {
      const { api } = withStorage(memory(), cue);
      const call = cue.startsWith('get')
        ? () => api.getStaffSwitches(DEMO_CODE)
        : () => api.setStaffSwitches(DEMO_CODE, { switches: OFF, version: DEMO_MADE_TAG });
      expect(await status(call()), cue).toBe(503);
      expect(await status(call()), cue).toBe('answered');
    }
    const { api } = withStorage(memory(), 'setStaffSwitches:409');
    const stale = await api.setStaffSwitches(DEMO_CODE, { switches: OFF, version: DEMO_MADE_TAG });
    expect(stale.kind).toBe('conflict');
    expect(
      (await api.setStaffSwitches(DEMO_CODE, { switches: OFF, version: DEMO_MADE_TAG })).kind,
    ).toBe('saved');
  });

  it('refuses a save that removes a unit a working person holds, as the BFF does', async () => {
    const { api } = withStorage();
    const { setup, version } = await api.getStaffSetup();
    const held = DEMO_EMPLOYEES.find((person) => person.department !== null && !person.archived)!;
    const without = (id: string) => setup.departments.filter((unit) => unit.id !== id);

    expect(
      await status(
        api.saveStaffSetup({ ...setup, departments: without(held.department!.id) }, version),
      ),
    ).toBe(400);
    expect(
      await status(
        api.saveStaffSetup(
          { ...setup, positions: setup.positions.filter((u) => u.id !== held.position?.id) },
          version,
        ),
      ),
    ).toBe(400);
    expect((await api.getStaffSetup()).version).toBe(version);
  });

  it('is refused by the fake as the BFF does: a department name or a position name held twice is a 400, and nothing is stored', async () => {
    const { api } = withStorage();
    const { setup, version } = await api.getStaffSetup();
    const [first] = setup.departments;
    const twin = { name: first.name, permissions: {}, extra: {} };
    const [position] = setup.positions;
    const posTwin = { name: position.name, permissions: {}, extra: {} };

    expect(
      await status(
        api.saveStaffSetup({ ...setup, departments: [...setup.departments, twin] }, version),
      ),
    ).toBe(400);
    expect(
      await status(
        api.saveStaffSetup({ ...setup, positions: [...setup.positions, posTwin] }, version),
      ),
    ).toBe(400);
    expect((await api.getStaffSetup()).version).toBe(version);
    expect(
      await status(api.setClientStaffSetup('hoa-sen', { ...setup, departments: [twin, twin] }, '')),
    ).toBe(400);
  });
});

describe('the cue', () => {
  it('The fake answers 403, 409 or 503 once, on the call its cue names, and otherwise from the data set', async () => {
    for (const code of [403, 503]) {
      const api = fake(`getConfig:${code}`);
      expect(await status(api.getConfig()), String(code)).toBe(code);
      await expect(api.getConfig(), String(code)).resolves.toMatchObject({
        config: { name: DEMO_CONFIG.name },
      });
    }

    // Each 409 is awaited under `resolves`, so a call that throws instead fails on the assertion.
    const api = fake('saveConfig:409');
    await expect(api.saveConfig(DEMO_CONFIG, 'v1')).resolves.toEqual({ kind: 'conflict' });
    await expect(api.saveConfig(DEMO_CONFIG, 'v1')).resolves.toMatchObject({ kind: 'saved' });

    const listed = fake('listClients:503', { operator: 'fake.operator' });
    expect(await status(listed.listClients())).toBe(503);
    await expect(listed.listClients()).resolves.toHaveLength(3);

    const failing = fake('makeClient:503');
    expect(await status(failing.makeClient('another-one', 'x', 'Nguyễn Thị Hoa'))).toBe(503);
    await expect(failing.makeClient('another-one', 'x', 'Nguyễn Thị Hoa')).resolves.toMatchObject({
      kind: 'made',
    });

    const clients = fake('makeClient:409');
    await expect(clients.makeClient('another-one', 'x', 'Nguyễn Thị Hoa')).resolves.toEqual({
      kind: 'taken',
    });
    await expect(clients.makeClient('another-one', 'x', 'Nguyễn Thị Hoa')).resolves.toMatchObject({
      kind: 'made',
    });

    for (const call of [
      'saveStaffSetup',
      'addEmployee',
      'saveEmployee',
      'saveCustomer',
      'deleteCustomer',
      'saveProduct',
      'deleteProduct',
      'archiveEmployee',
      'restoreEmployee',
      'deleteEmployee',
    ]) {
      const cued = fake(`${call}:409`) as unknown as Record<
        string,
        (...args: unknown[]) => Promise<unknown>
      >;
      const id = call.endsWith('Employee') ? DEMO_EMPLOYEES[0].id : 'x';
      await expect(cued[call]?.(id, 'x'), call).resolves.toMatchObject({
        kind: call === 'addEmployee' ? 'taken' : 'conflict',
      });
    }

    const other = fake('signIn:409');
    expect(await status(other.signIn(DEMO_ROOT_NAME, 'pw'))).toBe(409);
    await expect(other.signIn(DEMO_ROOT_NAME, 'pw')).resolves.toMatchObject({
      user: { root: true },
    });
  });

  it('A cue names one call: the others answer from the data set as if none were there', async () => {
    const api = fake('saveConfig:503');

    await expect(api.getConfig()).resolves.toMatchObject({ config: { name: DEMO_CONFIG.name } });
    expect(await status(api.saveConfig(DEMO_CONFIG, 'v1'))).toBe(503);
  });

  it('An address’s cue is a call and one of the five statuses, or the authenticator’s “not given”, or it is no cue', () => {
    expect(parseCue('saveConfig:409')).toEqual({ call: 'saveConfig', status: 409 });
    expect(parseCue('me:403')).toEqual({ call: 'me', status: 403 });
    expect(parseCue('me:401')).toEqual({ call: 'me', status: 401 });
    expect(parseCue('me:404')).toEqual({ call: 'me', status: 404 });
    expect(parseCue('passkey:notGiven')).toEqual({ call: 'passkey', status: 'notGiven' });
    expect(parseCue('operatorServices:silent')).toEqual({
      call: 'operatorServices',
      status: 'silent',
    });
    expect(parseCue('me:418')).toBeNull();
    expect(parseCue('me')).toBeNull();
    expect(parseCue(':503')).toBeNull();
    expect(parseCue(null)).toBeNull();
  });
});

async function signInAs() {
  await user.type(await screen.findByLabelText(labelled(words.auth.username)), DEMO_ROOT_NAME);
  await user.type(screen.getByLabelText(labelled(words.auth.password)), 'pw');
  await userEvent.click(screen.getByRole('button', { name: words.auth.submit }));
}

describe('?fake', () => {
  it('The app boots on the data set: the sign-in already wears the demo company’s name', async () => {
    const { api, device, passkeys } = fakeParts('?fake', memory())!;
    drawApp(<App api={api} device={device} passkeys={passkeys} build="dev" test />);

    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(DEMO_CONFIG.name);
    expect(device.clientCode()).toBe(DEMO_CODE);
  });

  it('A reload after signing in keeps the fake: the tab remembers the switch, so the address may lose `?fake`, and the cue is not repeated', async () => {
    const tab = memory({ 'credo.language': 'en' });
    expect(fakeParts('', tab)).toBeNull();

    fakeParts('?fake&cue=signIn:503', tab);
    const reloaded = fakeParts('', tab);

    expect(reloaded).not.toBeNull();
    drawApp(
      <App
        api={reloaded!.api}
        device={reloaded!.device}
        passkeys={reloaded!.passkeys}
        build="dev"
        test
      />,
    );
    await signInAs();
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.home })).toBeTruthy();
    expect(fakeParts('', memory())).toBeNull();
  });

  it('The root signs in on the fake and lands on the home page', async () => {
    const { api, device, passkeys } = fakeParts('?fake', memory({ 'credo.language': 'en' }))!;
    drawApp(<App api={api} device={device} passkeys={passkeys} build="dev" test />);

    await signInAs();

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.home })).toBeTruthy();
    expect(device.authId()).toBe('fake.session');
  });

  it('The address’s cue is read: the call it names answers its status, and the page says the service is unavailable', async () => {
    const { api, device, passkeys } = fakeParts(
      '?fake&cue=signIn:503',
      memory({ 'credo.language': 'en' }),
    )!;
    drawApp(<App api={api} device={device} passkeys={passkeys} build="dev" test />);

    await signInAs();

    expect((await screen.findByRole('alert')).textContent).toContain(
      DICTIONARIES.en.common.unavailable,
    );
    expect(device.authId()).toBeNull();
  });

  it('A sign-in that failed on the service can be sent again after "Try again", and signs in', async () => {
    const { api, device, passkeys } = fakeParts(
      '?fake&cue=signIn:503',
      memory({ 'credo.language': 'en' }),
    )!;
    drawApp(<App api={api} device={device} passkeys={passkeys} build="dev" test />);

    await signInAs();
    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));

    const button = await screen.findByRole('button', { name: words.auth.submit });
    expect(button.hasAttribute('disabled')).toBe(false);
    await signInAs();
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.home })).toBeTruthy();
    expect(device.authId()).toBe('fake.session');
  });
});

describe('the fake’s passkey calls', () => {
  const held = { operator: 'fake.operator' };

  it('A passkey sign-in answers the data set’s operator, with the id a later passkey names, whatever the device answered', async () => {
    const api = fake('');
    const reply = await api.operatorPasskeySignIn({ token: 'fake.token', response: CREDENTIAL });

    expect(reply.operator).toEqual({ id: DEMO_OPERATOR_ID, name: OPERATOR_NAME });
    expect(reply.authId).toBe('fake.operator');
    expect(reply.expiresAt).toBeGreaterThan(Date.now());
    await expect(fake('', held).operatorMe()).resolves.toEqual({
      operator: { id: DEMO_OPERATOR_ID, name: OPERATOR_NAME },
    });
  });

  it('A passkey the data set does not know opens nothing: the sign-in cue makes it a 401 once', async () => {
    const api = fake('operatorPasskeySignIn:401');

    expect(await status(api.operatorPasskeySignIn({ token: 't', response: CREDENTIAL }))).toBe(401);
    await expect(
      api.operatorPasskeySignIn({ token: 't', response: CREDENTIAL }),
    ).resolves.toMatchObject({ operator: { name: OPERATOR_NAME } });
  });

  it('The invited operator’s link names whose it is and who made it; any other, or a link already used, is a 404', async () => {
    const api = fake('');

    await expect(api.operatorJoinOptions(DEMO_JOIN_TOKEN)).resolves.toMatchObject({
      name: DEMO_INVITED_NAME,
      madeBy: OPERATOR_NAME,
    });
    expect(await status(api.operatorJoinOptions('x'.repeat(43)))).toBe(404);
    expect(
      await status(api.operatorJoin({ link: 'x'.repeat(43), token: 't', response: CREDENTIAL })),
    ).toBe(404);

    const joined = await api.operatorJoin({
      link: DEMO_JOIN_TOKEN,
      token: 't',
      response: CREDENTIAL,
    });
    expect(joined.operator.name).toBe(DEMO_INVITED_NAME);
    expect(joined.authId).not.toBe('fake.operator');
    expect(await status(api.operatorJoinOptions(DEMO_JOIN_TOKEN))).toBe(404);
    expect(
      await status(api.operatorJoin({ link: DEMO_JOIN_TOKEN, token: 't', response: CREDENTIAL })),
    ).toBe(404);
  });

  it('A dead link can be cued on the join’s options, once', async () => {
    const api = fake('operatorJoinOptions:404');

    expect(await status(api.operatorJoinOptions(DEMO_JOIN_TOKEN))).toBe(404);
    await expect(api.operatorJoinOptions(DEMO_JOIN_TOKEN)).resolves.toMatchObject({
      name: DEMO_INVITED_NAME,
    });
  });

  it('Once joined, `me` names the new operator, not the data set’s, and they hold the one passkey they made', async () => {
    const joined = fake('', { operator: 'fake.operator.joined' });
    await expect(joined.operatorMe()).resolves.toMatchObject({
      operator: { name: DEMO_INVITED_NAME },
    });

    const api = fake('', { operator: 'fake.operator.joined' });
    await api.operatorJoin({ link: DEMO_JOIN_TOKEN, token: 't', response: CREDENTIAL });
    expect(await api.operatorPasskeys()).toHaveLength(1);
  });

  it('The operator’s own passkeys are the data set’s two, a device with no handle is a 401, one is added and one is removed', async () => {
    expect(await status(fake('').operatorPasskeys())).toBe(401);
    expect(
      await status(
        fake('').operatorPasskeyAdd({ token: 't', response: CREDENTIAL, confirm: CONFIRM }),
      ),
    ).toBe(401);
    expect(await status(fake('').operatorPasskeyRemove('x', CONFIRM))).toBe(401);

    const api = fake('', held);
    expect(await api.operatorPasskeys()).toEqual(
      DEMO_PASSKEYS.map((passkey, index) => ({ ...passkey, current: index === 0 })),
    );
    const added = await api.operatorPasskeyAdd({
      token: 't',
      response: CREDENTIAL,
      confirm: CONFIRM,
    });
    expect(added).toHaveLength(3);
    expect(added[2]?.lastUsedAt).toBeNull();
    expect(added.map((passkey) => passkey.current)).toEqual([true, false, false]);
    expect(new Set(added.map((passkey) => passkey.id)).size).toBe(3);

    const removed = await api.operatorPasskeyRemove(DEMO_PASSKEYS[0]?.id ?? '', CONFIRM);
    expect(removed.kind === 'removed' && removed.passkeys.map((p) => p.id)).toEqual([
      DEMO_PASSKEYS[1]?.id,
      added[2]?.id,
    ]);
    expect(await status(api.operatorPasskeyRemove('missing', CONFIRM))).toBe(404);
  });

  it('A passkey is renamed by its owner, trimmed, in the operator’s list and a person’s; a name the rule refuses is a 400, a key not held a 404, no handle a 401', async () => {
    expect(await status(fake('').operatorPasskeyRename('x', 'a'))).toBe(401);
    const api = fake('', held);
    const renamed = await api.operatorPasskeyRename(DEMO_PASSKEYS[1]?.id ?? '', '  Spare phone ');
    expect(renamed.map((passkey) => passkey.name)).toEqual(['Mac · Chrome', 'Spare phone']);
    expect(renamed.map((passkey) => passkey.current)).toEqual([true, false]);
    expect(await status(api.operatorPasskeyRename(DEMO_PASSKEYS[1]?.id ?? '', ''))).toBe(400);
    expect(
      await status(api.operatorPasskeyRename(DEMO_PASSKEYS[1]?.id ?? '', 'x'.repeat(41))),
    ).toBe(400);
    expect(await status(api.operatorPasskeyRename('missing', 'a'))).toBe(404);

    const lanId = DEMO_EMPLOYEES[0]?.id ?? '';
    const lan = fake('', { client: `fake.session.${lanId}` });
    const mine = await lan.ownPasskeyRename(DEMO_PERSON_PASSKEYS[1]?.id ?? '', ' Office PC ');
    expect(mine.map((passkey) => passkey.name)).toEqual(['iPhone · Safari', 'Office PC']);
    expect(await status(lan.ownPasskeyRename(DEMO_PERSON_PASSKEYS[1]?.id ?? '', ' '))).toBe(400);
    expect(await status(lan.ownPasskeyRename('someone-elses', 'a'))).toBe(404);
    expect(await status(fake('').ownPasskeyRename('x', 'a'))).toBe(401);
    expect(await status(fake('', { client: 'fake.session' }).ownPasskeyRename('x', 'a'))).toBe(404);
    const off = fake('', BOTH);
    await operatorSets(off, { passkey: false });
    expect(await status(off.ownPasskeyRename('x', 'a'))).toBe(404);
  });

  it('The key in use is the data set’s first for the operator, and the one a join made for the joined operator, named from the browser', async () => {
    const joined = fake('', { operator: 'fake.operator.joined' });
    await joined.operatorJoin({ link: DEMO_JOIN_TOKEN, token: 't', response: CREDENTIAL });
    const [only] = await joined.operatorPasskeys();
    expect([only?.id, only?.current, only?.name]).toEqual(['fake-passkey-first', true, null]);
  });

  it('The last passkey is not removed: the answer is a result and the passkey stays', async () => {
    const api = fake('', held);
    await api.operatorPasskeyRemove(DEMO_PASSKEYS[0]?.id ?? '', CONFIRM);

    expect(await api.operatorPasskeyRemove(DEMO_PASSKEYS[1]?.id ?? '', CONFIRM)).toEqual({
      kind: 'last',
    });
    expect(await api.operatorPasskeys()).toHaveLength(1);
  });

  it('The options of a sign-in and of an add are asked of a device with no handle only for the sign-in', async () => {
    expect(await status(fake('').operatorPasskeyOptions())).toBe('answered');
    expect(await status(fake('').operatorPasskeyAddOptions())).toBe(401);
    expect(await status(fake('', held).operatorPasskeyAddOptions())).toBe('answered');
    expect(await status(fake('').operatorPasskeyConfirmOptions('add'))).toBe(401);
    expect(await status(fake('', held).operatorPasskeyConfirmOptions('remove'))).toBe('answered');
    // An act names what it is on exactly where it is on one thing, as the server holds it.
    expect(await status(fake('', held).operatorPasskeyConfirmOptions('remove', 'x'))).toBe(400);
    expect(await status(fake('', held).operatorPasskeyConfirmOptions('delete-client'))).toBe(400);
    expect(await status(fake('', held).operatorPasskeyConfirmOptions('delete-client', 'x'))).toBe(
      'answered',
    );
  });

  it('A “not given” cue touches no call of the Api', async () => {
    const api = fake('operatorMe:notGiven', held);

    await expect(api.operatorMe()).resolves.toMatchObject({ operator: { name: OPERATOR_NAME } });
  });
});

describe('the fake’s services call', () => {
  const held = { operator: 'fake.operator' };

  it('C: The services answer from the data set: one build, the times and the moment fixed at their source; a device with no handle is a 401', async () => {
    expect(await fake('', held).operatorServices()).toEqual({
      build: DEMO_SERVICES.build,
      storage: { build: DEMO_SERVICES.build, ms: DEMO_SERVICES.storageMs },
      bffMs: DEMO_SERVICES.bffMs,
      checkedAt: DEMO_SERVICES.checkedAt,
    });
    expect(await status(fake('').operatorServices())).toBe(401);
  });

  it('C: `drift` has c-storage a build ahead of the others, as a deploy half done leaves it', async () => {
    const reply = await fake('', held, true).operatorServices();

    expect(reply.build).toBe(DEMO_SERVICES.build);
    expect(reply.storage.build).toBe(DEMO_SERVICES.driftBuild);
  });

  it('C: The cue makes the call answer the BFF’s 503 once, or nothing at all, and then goes on from the data set', async () => {
    const down = fake('operatorServices:503', held);
    await expect(down.operatorServices()).rejects.toMatchObject({ status: 503, bff: true });
    await expect(down.operatorServices()).resolves.toMatchObject({ build: DEMO_SERVICES.build });

    const silent = fake('operatorServices:silent', held);
    await expect(silent.operatorServices()).rejects.toMatchObject({ status: null, bff: false });
    await expect(silent.operatorServices()).resolves.toMatchObject({ build: DEMO_SERVICES.build });
  });

  it('C: `&drift` on the address has the fake’s c-storage a build ahead, and the app is given the data set’s build', async () => {
    const parts = fakeParts('?fake&drift', memory({ 'credo.operator': 'x' }))!;

    expect(parts.build).toBe(DEMO_SERVICES.build);
    parts.device.setOperatorAuthId('fake.operator');
    expect((await parts.api.operatorServices()).storage.build).toBe(DEMO_SERVICES.driftBuild);
    const plain = fakeParts('?fake', memory())!;
    plain.device.setOperatorAuthId('fake.operator');
    expect((await plain.api.operatorServices()).storage.build).toBe(DEMO_SERVICES.build);
  });
});

describe('the fake authenticator', () => {
  const options = { challenge: 'fake' };

  it('Answers a registration and a sign-in with a credential the shared schemas take, after a tick', async () => {
    const passkeys = createFakePasskeys({ cue: null });
    let answered = false;
    const pending = passkeys.register(options).then((answer) => {
      answered = true;
      return answer;
    });

    expect(answered).toBe(false);
    expect(registrationResponseSchema.safeParse(await pending).success).toBe(true);
    expect(
      authenticationResponseSchema.safeParse(await passkeys.authenticate(options)).success,
    ).toBe(true);
  });

  it('The cue “passkey:notGiven” makes the first ceremony, of either kind, not given, once', async () => {
    const registering = createFakePasskeys({ cue: parseCue('passkey:notGiven') });
    await expect(registering.register(options)).rejects.toBeInstanceOf(PasskeyNotGiven);
    await expect(registering.register(options)).resolves.toMatchObject({ type: 'public-key' });

    const signing = createFakePasskeys({ cue: parseCue('passkey:notGiven') });
    await expect(signing.authenticate(options)).rejects.toBeInstanceOf(PasskeyNotGiven);
    await expect(signing.authenticate(options)).resolves.toMatchObject({ type: 'public-key' });
  });

  it('Another call’s cue, or none, is not the authenticator’s', async () => {
    for (const cue of [parseCue('operatorMe:503'), parseCue('operatorMe:notGiven'), null]) {
      await expect(createFakePasskeys({ cue }).register(options)).resolves.toBeDefined();
    }
  });

  it('The app is given the fake authenticator with the fake Api on `?fake`', async () => {
    const parts = fakeParts('?fake&cue=passkey:notGiven', memory())!;

    await expect(parts.passkeys.authenticate(options)).rejects.toBeInstanceOf(PasskeyNotGiven);
  });
});

describe('the fake Api’s orders and delivery requests', () => {
  const root = { client: 'fake.session' };
  const office = { client: `fake.session.${DEMO_EMPLOYEES[0]?.id}` };
  const warehouse = { client: `fake.session.${DEMO_EMPLOYEES[3]?.id}` };
  const order = DEMO_ORDERS.find((one) => one.state === 'draft' && one.day === DEMO_TODAY)!;
  const sent = DEMO_ORDERS.find((one) => one.request?.day === DEMO_TODAY)!;
  const driver = DEMO_DELIVERIES[0].driver;
  const lines = [{ productId: DEMO_PRODUCTS[1].id, quantity: 2 }];
  const save = { customerId: DEMO_CUSTOMERS[0].id, lines, extra: {} };
  /** A first save as the page sends it: the save with an id of its own, made on the order's day. */
  const adding = () => ({ ...save, id: newFiledId('orders', order.day, newId()) });

  it('The fake’s calls answer as the BFF does: a day’s orders, a record by its day and id, the drivers allowed to deliver who have not left', async () => {
    const api = fake('', office);

    const week = await weekOf(api, DEMO_TODAY);
    expect(week.map((one) => one.number)).toEqual(
      [...DEMO_ORDERS].sort(newestOrdersFirst).map((one) => one.number),
    );
    expect(
      (await orderDocsOn(api, DEMO_TODAY)).every(({ record }) => record.day === DEMO_TODAY),
    ).toBe(true);
    expect(await status(api.ordersCopy('2026-02-30', ''))).toBe(404);
    // an order is found by its id alone, which says its day: an id its day does not hold, a delivery's and a stray text name none
    const version = OLD;
    expect(await status(api.cancelOrder(order.id, { version }))).toBe('answered');
    const unmade = newFiledId('orders', order.day, newId());
    expect(await status(api.cancelOrder(unmade, { version }))).toBe(404);
    expect(await status(api.cancelOrder(DEMO_DELIVERIES[0].id, { version }))).toBe(404);
    expect(await status(api.cancelOrder('nope', { version }))).toBe(404);
    // the drivers: allowed to deliver by their layers, and not left
    expect((await driversIn(api)).map((one) => one.code)).toEqual(['EMP-0005', 'EMP-0006']);
    const left = fake('', root);
    const setup = await left.getStaffSetup();
    await left.saveStaffSetup(
      {
        ...setup.setup,
        departments: setup.setup.departments.map((unit) => ({ ...unit, extra: {} })),
        positions: setup.setup.positions.map((unit) => ({ ...unit, extra: {} })),
      },
      setup.version,
    );
    const archived = await personOf(left, DEMO_EMPLOYEES[5].id);
    await left.archiveEmployee(archived.employee.id, archived.version);
    expect((await driversIn(left)).map((one) => one.code)).toEqual(['EMP-0005']);
  });

  it('The fake leaves a person with no department out of the drivers where a department holds the right, and offers them where none does', async () => {
    const api = fake('', root);
    const loose = DEMO_EMPLOYEES[6];
    const found = await personOf(api, loose.id);
    await api.saveEmployee(loose.id, {
      version: found.version,
      name: loose.name,
      extra: found.employee.extra,
      permissions: { 'deliveries.canDeliver': true },
    });
    expect((await driversIn(api)).map((one) => one.code)).not.toContain(loose.code);
    const held = await api.getStaffSetup();
    await api.saveStaffSetup(
      {
        ...held.setup,
        departments: held.setup.departments.map((unit) => ({ ...unit, permissions: {} })),
      },
      held.version,
    );
    expect((await driversIn(api)).map((one) => one.code)).toContain(loose.code);
  });

  it('answer 403 to anyone who may not change orders, each act by its own right; a day’s copy is read as empty to who may not see orders', async () => {
    const blind = fake('', { client: `fake.session.${DEMO_EMPLOYEES[6]?.id}` });
    const seeing = fake('', warehouse);
    const numbers = async (api: typeof blind) =>
      (await orderDocsOn(api, DEMO_TODAY)).map(({ record }) => record.number);
    expect((await numbers(seeing)).length).toBeGreaterThan(0);
    expect(await numbers(blind)).toEqual([]);
    // the warehouse changes nothing
    expect((await requestsOn(seeing, DEMO_TODAY)).length).toBeGreaterThan(0);
    for (const answer of [
      seeing.createOrder(adding()),
      seeing.saveOrder(order.id, { ...save, version: OLD }),
      confirmThenSend(seeing, order.id, {
        id: deliveryId(),
        version: OLD,
        driverId: driver.id,
        day: order.day,
      }),
      seeing.sendOrder(order.id, {
        id: deliveryId(),
        version: OLD,
        driverId: driver.id,
        day: order.day,
      }),
      seeing.cancelOrder(order.id, { version: OLD }),
      seeing.cancelDelivery(DEMO_DELIVERIES[0].id, {
        version: await versionAt(seeing, DEMO_DELIVERIES[0].day, DEMO_DELIVERIES[0].id),
      }),
    ]) {
      expect(await status(answer)).toBe(403);
    }
  });

  it('Whoever changes orders may not cancel them and the other way round, whoever makes a draft may not change one, and a request’s cancel and a day’s close are each their own right', async () => {
    const held = { client: 'fake.session' };
    const api = fake('', held);
    const who = DEMO_EMPLOYEES[6];
    /** The person holds these rights and nothing else, and the call is theirs. */
    const holding = async (...rights: string[]) => {
      held.client = 'fake.session';
      const read = await personOf(api, who.id);
      await api.saveEmployee(who.id, {
        version: read.version,
        name: who.name,
        extra: {},
        permissions: Object.fromEntries(rights.map((id) => [id, true])),
      });
      held.client = `fake.session.${who.id}`;
    };
    const acts = {
      create: () => api.createOrder(adding()),
      change: () => api.saveOrder(order.id, { ...save, version: OLD }),
      cancel: () => api.cancelOrder(order.id, { version: OLD }),
      cancelRequest: async () =>
        await api.cancelDelivery(DEMO_DELIVERIES[0].id, {
          version: await versionAt(api, DEMO_DELIVERIES[0].day, DEMO_DELIVERIES[0].id),
        }),
      close: () => api.closeDay(DEMO_TODAY, driver.id, { delivered: [], waiting: [], handedIn: 0 }),
      moveRequest: async () =>
        await api.moveDelivery(DEMO_DELIVERIES[0].id, {
          version: await versionAt(api, DEMO_DELIVERIES[0].day, DEMO_DELIVERIES[0].id),
          day: DEMO_TODAY,
        }),
    };
    const refused = async (...names: (keyof typeof acts)[]) => {
      for (const name of Object.keys(acts) as (keyof typeof acts)[]) {
        const answer = await status(acts[name]());
        expect(answer === 403, `${name}: ${String(answer)}`).toBe(names.includes(name));
      }
    };

    await holding('orders.canView', 'orders.canEdit');
    await refused('create', 'cancel', 'cancelRequest', 'close');
    await holding('orders.canView', 'orders.canDelete');
    await refused('create', 'change', 'cancelRequest', 'close', 'moveRequest');
    await holding('orders.canView', 'orders.canCreate');
    await refused('change', 'cancel', 'cancelRequest', 'close', 'moveRequest');
    await holding('deliveries.canView', 'deliveries.canDelete');
    await refused('create', 'change', 'cancel', 'close', 'moveRequest');
    await holding('deliveries.canView', 'deliveries.canEdit');
    await refused('create', 'change', 'cancel', 'cancelRequest', 'moveRequest');
  });

  it('numbers the next order and request by the code format the root saved, the count going on, the codes made before untouched', async () => {
    const held = { client: office.client };
    const api = fake('', held);
    const before = await firstMade(api.createOrder(adding()));
    held.client = 'fake.session';
    const read = await api.getDocumentSetup('orders');
    await api.saveDocumentSetup(
      'orders',
      { numbering: { prefix: 'SO-', digits: 5 } },
      read.version,
    );
    const deliveries = await api.getDocumentSetup('deliveries');
    await api.saveDocumentSetup(
      'deliveries',
      { numbering: { prefix: 'GV-', digits: 2 } },
      deliveries.version,
    );
    held.client = office.client;

    const after = await firstMade(api.createOrder(adding()));
    const sent = await confirmThenSend(api, after.record.id, {
      version: after.v,
      id: deliveryId(),
      driverId: driver.id,
      day: DEMO_TODAY,
    });

    expect(before.record.number).toBe(nextOrderCode(order.day));
    const count = String(DEMO_ORDERS.filter((one) => one.day === order.day).length + 2);
    expect(after.record.number).toBe(
      `SO-${order.day.slice(2).replaceAll('-', '')}-${count.padStart(5, '0')}`,
    );
    expect(sent.kind === 'done' && sent.doc.record.request?.number).toMatch(/^GV-\d{6}-\d{2,}$/);
    expect((await orderAt(api, before.record.day, before.record.id)).record.number).toBe(
      before.record.number,
    );
  });

  it('Each save is priced by the fake as the BFF prices it; an order is numbered past every number its day holds, each day from 001, and a customer or a product the lists lack is a 400', async () => {
    const api = fake('', office);

    const made = await firstMade(api.createOrder(adding()));
    expect(made.record).toMatchObject({
      number: nextOrderCode(order.day),
      state: 'draft',
      day: order.day,
      total: DEMO_PRODUCTS[1].price! * 2,
      request: null,
    });
    expect((await firstMade(api.createOrder(adding()))).record.number).toBe(
      nextOrderCode(order.day, 1),
    );
    // each day counts from 001 on its own
    const tomorrow = addDays(order.day, 1);
    expect(
      (
        await firstMade(
          api.createOrder({ ...adding(), id: newFiledId('orders', tomorrow, newId()) }),
        )
      ).record.number,
    ).toBe(nextOrderCode(tomorrow));
    expect(await status(api.createOrder({ ...adding(), customerId: 'nobody' }))).toBe(400);
    expect(
      await status(
        api.createOrder({ ...adding(), lines: [{ productId: 'nothing', quantity: 1 }] }),
      ),
    ).toBe(400);
    // the draft is saved again over its version
    const again = await api.saveOrder(made.record.id, {
      ...save,
      lines: [{ productId: DEMO_PRODUCTS[2].id, quantity: 3 }],
      version: made.v,
    });
    expect(again).toMatchObject({ kind: 'done', doc: { record: { day: order.day } } });
    expect(
      again.kind === 'done' && again.doc.record.lines.map((one) => [one.code, one.amount]),
    ).toEqual([['VT-002', 960_000]]);
    // pressed again after its answer was lost, the save answers the order as it is and writes nothing
    const { version: before } = await api.ordersCopy(order.day, '');
    const pressed = await api.saveOrder(made.record.id, {
      ...save,
      lines: [{ productId: DEMO_PRODUCTS[2].id, quantity: 3 }],
      version: made.v,
    });
    expect(pressed).toMatchObject({
      kind: 'done',
      doc: { v: again.kind === 'done' && again.doc.v, copy: { before, after: before } },
    });
  });

  it('A draft saved again with no line and no `noLines` is refused, as the BFF refuses its shape, and the draft stands', async () => {
    const api = fake('', { client: 'fake.session' });
    const draft = (await weekOf(api, DEMO_TODAY)).find((one) => one.state === 'draft')!;
    const before = await orderAt(api, draft.day, draft.id);
    expect(
      await status(
        api.saveOrder(draft.id, {
          customerId: DEMO_CUSTOMERS[0].id,
          lines: [],
          extra: {},
          version: before.v,
        }),
      ),
    ).toBe(400);
    expect(await orderAt(api, draft.day, draft.id)).toEqual(before);
  });

  it('A write over a moved version, or a step the state does not allow, is a conflict that carries the order as it is', async () => {
    const api = fake('', office);
    const confirmAs = { id: deliveryId(), driverId: driver.id, day: DEMO_TODAY };

    const stale = await api.saveOrder(order.id, { ...save, version: OLD });
    expect(stale).toMatchObject({
      kind: 'conflict',
      current: { record: { number: order.number } },
    });
    expect(await confirmThenSend(api, order.id, { version: OLD, ...confirmAs })).toMatchObject({
      kind: 'conflict',
    });
    const at = async (one: { day: string; id: string }) => (await orderAt(api, one.day, one.id)).v;
    const live = await at(sent);
    // a confirmed order is not saved again, nor confirmed again, nor sent while it has a live request
    expect(await api.saveOrder(sent.id, { ...save, version: live })).toMatchObject({
      kind: 'conflict',
    });
    expect(await confirmThenSend(api, sent.id, { version: live, ...confirmAs })).toMatchObject({
      kind: 'conflict',
    });
    expect(await api.sendOrder(sent.id, { version: live, ...confirmAs })).toMatchObject({
      kind: 'conflict',
    });
    // a draft is not sent again
    expect(await api.sendOrder(order.id, { version: await at(order), ...confirmAs })).toMatchObject(
      { kind: 'conflict' },
    );
    // a cancelled order is not cancelled again
    const cancelled = DEMO_ORDERS.find((one) => one.state === 'cancelled')!;
    expect(await api.cancelOrder(cancelled.id, { version: await at(cancelled) })).toMatchObject({
      kind: 'conflict',
    });
    // a request is cancelled once
    const gone = DEMO_DELIVERIES.find((one) => one.state === 'cancelled')!;
    expect(
      await api.cancelDelivery(gone.id, {
        version: await versionAt(api, gone.day, gone.id),
      }),
    ).toMatchObject({
      kind: 'conflict',
    });
  });

  it('Confirm needs a driver who is allowed to deliver and has not left, and a day on or after the order’s: anything else is a 400', async () => {
    const api = fake('', office);
    const read = await orderAt(api, order.day, order.id);

    for (const bad of [
      { driverId: DEMO_EMPLOYEES[0].id, day: DEMO_TODAY },
      { driverId: 'nobody', day: DEMO_TODAY },
      { driverId: driver.id, day: addDays(order.day, -1) },
    ]) {
      expect(
        await status(confirmThenSend(api, order.id, { id: deliveryId(), version: read.v, ...bad })),
      ).toBe(400);
    }
    const done = await confirmThenSend(api, order.id, {
      id: deliveryId(),
      version: read.v,
      driverId: driver.id,
      day: addDays(DEMO_TODAY, 1),
    });
    expect(done).toMatchObject({
      kind: 'done',
      doc: {
        record: {
          state: 'confirmed',
          request: {
            number: nextRequestCode(DEMO_TODAY),
            day: addDays(DEMO_TODAY, 1),
          },
        },
      },
    });
    const next = await requestsOn(api, addDays(DEMO_TODAY, 1));
    const made = next.find((one) => one.order.id === order.id);
    expect(made).toMatchObject({
      state: 'waiting',
      total: order.total,
      order: { number: order.number },
    });
    expect(made?.customer).toEqual(order.customer);
  });

  it('A confirm and a send pressed again after their answer was lost answer the order and its request as they stand and write nothing; to another driver or for another day they are a conflict', async () => {
    const api = fake('', office);
    const versions = async () => [
      (await api.ordersCopy(order.day, '')).version,
      (await api.deliveriesCopy(DEMO_TODAY, '')).version,
    ];
    /** The same press twice: the second is answered as the first was, and neither day moved. */
    const twice = async (press: () => ReturnType<typeof api.confirmOrder>) => {
      const first = await press();
      const [orders, deliveries] = await versions();
      const { doc } = first as Extract<typeof first, { kind: 'done' }>;
      expect(await press()).toEqual({
        kind: 'done',
        doc: {
          ...doc,
          copy: { before: orders, after: orders },
          request: { ...doc.request, copy: { before: deliveries, after: deliveries } },
        },
      });
      expect(await versions()).toEqual([orders, deliveries]);
      return doc;
    };
    await api.confirmOrder(order.id, { version: (await orderAt(api, order.day, order.id)).v });
    const { v: version } = await orderAt(api, order.day, order.id);
    // the page makes the delivery's id at the first press, and the same one goes again
    const send = {
      id: newFiledId('deliveries', DEMO_TODAY, demoId(7001)),
      version,
      driverId: driver.id,
      day: DEMO_TODAY,
    };
    const other = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0006')!;

    const { request } = await twice(() => api.sendOrder(order.id, send));
    for (const moved of [{ driverId: other.id }, { day: addDays(DEMO_TODAY, 1) }]) {
      expect(await api.sendOrder(order.id, { ...send, ...moved })).toMatchObject({
        kind: 'conflict',
      });
    }
    await api.cancelDelivery(request!.record.id, { version: request!.v });
    expect(await api.sendOrder(order.id, send)).toMatchObject({ kind: 'conflict' });
    const freed = (await orderAt(api, order.day, order.id)).v;
    // sent again it is a new delivery: a new press, its own id
    const second = { ...send, id: newFiledId('deliveries', DEMO_TODAY, demoId(7002)) };
    await twice(() => api.sendOrder(order.id, { ...second, version: freed }));
  });

  it('repeat-press: a confirm with no driver and a correction pressed again over the version read are answered as the order stands', async () => {
    const alone = fake('', office);
    const { v: version } = await orderAt(alone, order.day, order.id);
    const first = await alone.confirmOrder(order.id, { version });
    const { doc } = first as Extract<typeof first, { kind: 'done' }>;
    expect(await alone.confirmOrder(order.id, { version })).toMatchObject({
      kind: 'done',
      doc: { v: doc.v, request: null },
    });
    expect(await alone.confirmOrder(order.id, { version: doc.v })).toMatchObject({
      kind: 'conflict',
    });

    const api = fake('', office);
    const given = await confirmThenSend(api, order.id, {
      id: deliveryId(),
      version: (await orderAt(api, order.day, order.id)).v,
      driverId: driver.id,
      day: DEMO_TODAY,
    });
    const read = (given as Extract<typeof given, { kind: 'done' }>).doc;
    const lines = read.record.lines.map(({ productId, quantity }) => ({ productId, quantity }));
    lines[0].quantity += 1;
    const asked = { version: read.v, lines, note: 'Gọi trước' };
    const corrected = await api.correctOrder(order.id, asked);
    const saved = (corrected as Extract<typeof corrected, { kind: 'done' }>).doc;
    expect(await api.correctOrder(order.id, asked)).toMatchObject({
      kind: 'done',
      doc: { v: saved.v, request: null },
    });
    expect(await api.correctOrder(order.id, { ...asked, note: 'Khác' })).toMatchObject({
      kind: 'conflict',
    });
  });

  it('A send names its delivery by an id the page made: the date is held against it one day either way and judged after the search for a press made before, and an id the list holds for another request is a conflict', async () => {
    const api = fake('', office);
    const { v: version } = await orderAt(api, order.day, order.id);
    const send = { id: deliveryId(), version, driverId: driver.id, day: DEMO_TODAY };
    const wrong = newFiledId('deliveries', addDays(DEMO_TODAY, -2), demoId(7003));

    const refused = await confirmThenSend(api, order.id, { ...send, id: wrong }).catch(
      (e: unknown) => e,
    );
    expect(refused).toMatchObject({ status: 400, detail: WRONG_DATE });
    const next = newFiledId('deliveries', addDays(DEMO_TODAY, 1), demoId(7004));
    expect(await confirmThenSend(api, order.id, { ...send, id: next })).toMatchObject({
      kind: 'done',
      doc: { record: { request: { id: next } } },
    });
    // an id the list holds for another request
    const again = DEMO_ORDERS.find((one) => one.state === 'draft')!;
    expect(
      await status(
        confirmThenSend(api, again.id, {
          ...send,
          id: next,
          version: (await orderAt(api, again.day, again.id)).v,
        }),
      ),
    ).toBe(409);
  });

  it('Cancelling a request leaves its order confirmed with none; sending it again makes a new request with a new number; cancelling an order cancels its request', async () => {
    const api = fake('', office);
    const live = sent.request!;
    const request = await deliveryAt(api, live.day, live.id);

    const cancelled = await api.cancelDelivery(live.id, { version: request.v });
    expect(cancelled).toMatchObject({ kind: 'done', doc: { record: { state: 'cancelled' } } });
    const orderNow = await orderAt(api, sent.day, sent.id);
    expect(orderNow.record).toMatchObject({ state: 'confirmed', request: null });
    const again = await api.sendOrder(sent.id, {
      id: deliveryId(),
      version: orderNow.v,
      driverId: driver.id,
      day: DEMO_TODAY,
    });
    expect(again).toMatchObject({
      kind: 'done',
      doc: { record: { request: { number: nextRequestCode(DEMO_TODAY) } } },
    });
    // the order cancelled takes its live request with it
    const sentAgain = again.kind === 'done' ? again.doc : null;
    const stopped = await api.cancelOrder(sent.id, { version: sentAgain?.v ?? '' });
    expect(stopped).toMatchObject({
      kind: 'done',
      doc: {
        record: { state: 'cancelled', request: null },
        request: { record: { state: 'cancelled' } },
      },
    });
    const all = await requestsOn(api, DEMO_TODAY);
    expect(all.filter((one) => one.order.id === sent.id).map((one) => one.state)).toEqual([
      'cancelled',
      'cancelled',
    ]);
    // pressed again after its answer was lost, the cancel answers the order as it is and writes nothing
    const before = (await api.ordersCopy(sent.day, '')).version;
    expect(await api.cancelOrder(sent.id, { version: sentAgain?.v ?? '' })).toMatchObject({
      kind: 'done',
      doc: { copy: { before, after: before }, request: null },
    });
    // a cancelled order with no live request is cancelled the same way (the draft has none)
    const { v: version } = await orderAt(api, order.day, order.id);
    expect(await api.cancelOrder(order.id, { version })).toMatchObject({ kind: 'done' });
  });

  it('answer a cue’s 403, 409 or 503 once, the call then answering as the data set does', async () => {
    const calls: Record<string, (api: ReturnType<typeof fake>) => Promise<unknown>> = {
      ordersCopy: (api) => api.ordersCopy(DEMO_TODAY, ''),
      createOrder: (api) => api.createOrder(adding()),
      saveOrder: (api) => api.saveOrder(order.id, { ...save, version: OLD }),
      confirmOrder: (api) =>
        confirmThenSend(api, order.id, {
          id: deliveryId(),
          version: OLD,
          driverId: driver.id,
          day: DEMO_TODAY,
        }),
      sendOrder: (api) =>
        api.sendOrder(sent.id, {
          id: deliveryId(),
          version: OLD,
          driverId: driver.id,
          day: DEMO_TODAY,
        }),
      cancelOrder: (api) => api.cancelOrder(order.id, { version: OLD }),
      reopenOrder: (api) => api.reopenOrder(sent.id, { version: OLD }),
      markOrderUrgent: (api) => api.markOrderUrgent(order.id, { version: OLD, urgent: true }),
      addOrderMemo: async (api) => {
        // the company ticks memos, once: a later save meets the version moved
        await api.saveConfig({ ...DEMO_CONFIG, orderMemos: true }, 'v1');
        return await api.addOrderMemo(order.id, { id: newId(), text: 'x' });
      },
      deleteOrderMemo: (api) => api.deleteOrderMemo(order.id, newId()),
      recordPayment: (api) =>
        api.recordPayment(sent.id, { id: newId(), amount: 1, day: DEMO_TODAY, method: 'cash' }),
      cancelPayment: async (api) => {
        const id = newId();
        await api.recordPayment(sent.id, { id, amount: 1, day: DEMO_TODAY, method: 'cash' });
        return await api.cancelPayment(sent.id, id, {});
      },
      sendOrderOutside: (api) =>
        api.sendOrderOutside(order.id, { version: OLD, outside: { how: 'counter' } }),
      mendCarrier: (api) =>
        api.mendCarrier(order.id, {
          version: OLD,
          outside: { how: 'carrier', carrier: 'GHN' },
        }),
      outsideDelivered: (api) => api.outsideDelivered(order.id, { version: OLD }),
      markDelivered: async (api) => {
        // the company names who may report one (the owner alone), so the press is read as any other
        const lists = await api.getPresses();
        await api.savePresses({
          presses: { 'request/delivered': { departments: [], people: [], without: [] } },
          version: lists.version,
        });
        return await api.markDelivered(sent.id, { version: OLD });
      },
      deliveriesCopy: (api) => api.deliveriesCopy(DEMO_TODAY, ''),
      closedDaysCopy: (api) => api.closedDaysCopy(DEMO_TODAY, ''),
      cancelDelivery: async (api) =>
        await api.cancelDelivery(sent.request!.id, {
          version: await versionAt(api, sent.request!.day, sent.request!.id),
        }),
      receiveOrderBack: (api) => api.receiveOrderBack(sent.id, { version: OLD }),
      returnOrder: (api) =>
        api.returnOrder(sent.id, {
          id: newId(),
          version: OLD,
          lines: [{ productId: sent.lines[0].productId, quantity: 1, good: 0 }],
        }),
    };
    const conflicting = [
      'saveOrder',
      'confirmOrder',
      'sendOrder',
      'cancelOrder',
      'reopenOrder',
      'markOrderUrgent',
      'recordPayment',
      'cancelPayment',
      'sendOrderOutside',
      'mendCarrier',
      'outsideDelivered',
      'markDelivered',
      'cancelDelivery',
      'receiveOrderBack',
      'returnOrder',
    ];

    for (const [name, call] of Object.entries(calls)) {
      for (const code of [403, 409, 503]) {
        const cued = fake(`${name}:${code}`, root);
        if (code === 409 && conflicting.includes(name)) {
          expect(await call(cued), `${name} ${code}`).toMatchObject({ kind: 'conflict' });
        } else {
          expect(await status(call(cued)), `${name} ${code}`).toBe(code);
        }
        expect(await status(call(cued)), `${name} again`).toBe('answered');
      }
    }
  });

  it('serves no one a driver while the data set’s drivers’ departments lack the right', async () => {
    const api = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: null,
      noDrivers: true,
    });

    expect(await driversIn(api)).toEqual([]);
  });

  it('`photo-lost` has the second driver’s waiting request delivered with no picture sent: its address leads nowhere', async () => {
    const signedIn = { 'credo.session': 'fake.session' };
    const parts = fakeParts('?fake&photo-lost', memory(signedIn));
    const plain = fakeParts('?fake', memory(signedIn));
    const lost = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0006',
    )!;

    expect((await deliveryAt(parts!.api, lost.day, lost.id)).record.state).toBe('delivered');
    expect(await parts!.api.getDeliveryPhoto(lost.id)).toEqual({
      photos: [
        {
          url: `https://photos.invalid/never-arrived/${lost.id}/1`,
          taken: { by: lost.driver.name, at: expect.any(Number) as number, source: 'camera' },
        },
      ],
    });
    expect((await deliveryAt(plain!.api, lost.day, lost.id)).record.state).toBe('waiting');
  });

  it('`empty` has the company with no customer, product or order yet, which the same address without it does not', async () => {
    const signedIn = { 'credo.session': 'fake.session' };
    const bare = fakeParts('?fake&empty', memory(signedIn));
    const plain = fakeParts('?fake', memory(signedIn));

    expect(await recordsIn(bare!.api, 'customers')).toEqual([]);
    expect((await recordsIn(plain!.api, 'customers')).length).toBeGreaterThan(0);
  });

  it('`no-staff` has the company with no person yet, which the same address without it does not', async () => {
    const signedIn = { 'credo.session': 'fake.session' };
    const empty = fakeParts('?fake&no-staff', memory(signedIn));
    const plain = fakeParts('?fake', memory(signedIn));

    expect(await employeesOf(empty!.api)).toEqual([]);
    expect((await employeesOf(plain!.api)).length).toBeGreaterThan(0);
  });

  it('?fake gives the pages the data set’s today, whatever day the page is opened on, and `no-drivers` takes the right away', async () => {
    const parts = fakeParts('?fake&no-drivers', memory());

    expect(parts?.today()).toBe(DEMO_TODAY);
    expect(await driversIn(parts!.api)).toEqual([]);
  });
});

describe('the fake Api’s deliveries', () => {
  const as = (code: string) => ({
    client: `fake.session.${DEMO_EMPLOYEES.find((one) => one.code === code)!.id}`,
  });
  const tung = as('EMP-0005');
  const nam = as('EMP-0006');
  const todays = (code: string) =>
    DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY && one.driver.code === code);
  const waiting = todays('EMP-0005').find((one) => one.state === 'waiting')!;
  const photo = DEMO_WALK_PROOF;
  const ask = photoAddressRequestOf(photo);
  /** What the driver's phone does before the delivery is marked: ask for the address, send the picture. */
  const sendPhoto = async (api: ReturnType<typeof fake>, id: string) => {
    const asked = await api.askPhotoAddress(id, ask);
    await api.putPhoto(asked.kind === 'address' ? asked.url : '', photo);
  };

  it('A photo taken before the years the company chose is answered as old, with no address, of a delivered request; one within them keeps its address', async () => {
    let held = tung.client;
    const api = createFakeApi({
      device: { authId: () => held, operatorAuthId: () => null },
      cue: null,
    });
    const send = async (takenAt: string) => {
      const asked = await api.askPhotoAddress(waiting.id, {
        ...ask,
        id: newId(),
        takenAt: Date.parse(takenAt),
      });
      await api.putPhoto(asked.kind === 'address' ? asked.url : '', photo);
    };
    await send('2020-01-01T00:00:00Z');
    await send(`${DEMO_TODAY}T00:00:00Z`);
    await api.deliver(waiting.id, { version: await versionAt(api, DEMO_TODAY, waiting.id) });
    held = 'fake.session';
    const before = (await api.getDeliveryPhoto(waiting.id)).photos;
    expect(before.map((one) => one.old)).toEqual([undefined, undefined]);

    const doc = await api.getConfig();
    await api.saveConfig({ ...doc.config, photoYears: 1 }, doc.version);

    const after = (await api.getDeliveryPhoto(waiting.id)).photos;
    expect(after[0]).toMatchObject({ old: true, taken: before[0].taken });
    expect(after[0]).not.toHaveProperty('url');
    expect(after[1]).toEqual(before[1]);
  });

  it('A person of the warehouse, who sees no price, is sent each order’s payment state and no sum; the office is sent the sums', async () => {
    const warehouse = as('EMP-0003');
    const ours = async (held: { client: string }) => {
      const read = await fake('', held).ordersCopy(DEMO_TODAY, '');
      if (!read.changed) throw new Error('a copy held at no version is sent');
      return read.data.records.map(({ record }) => record);
    };
    const sent = await ours(warehouse);
    expect(sent.length).toBeGreaterThan(0);
    expect(JSON.stringify(sent)).not.toMatch(/"(total|payments|price|amount)"/);
    const states = sent.map(({ paid }) => paid);
    expect(states).toEqual(
      (await ours(as('EMP-0001'))).map((order) =>
        paymentShown(order) ? paymentStateOf(order) : undefined,
      ),
    );
    expect(new Set(states)).toEqual(new Set(['paid', 'unpaid', undefined]));
    expect(JSON.stringify(await ours(as('EMP-0001')))).not.toContain('"paid"');
  });

  it.each([
    [
      'writes the customer’s place where the company ticked it and set its shop’s place',
      true,
      'camera',
    ],
    ['writes no place where the setting is off', false, 'camera'],
    ['writes no place from a file’s photo', true, 'file'],
  ] as const)('a driver’s delivery with a photo %s', async (_name, ticked, source) => {
    const held = { client: 'fake.session' };
    const api = createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => null },
      cue: null,
    });
    const read = await api.getConfig();
    const shopPlace = { address: 'Shop', lat: 10, lng: 106 };
    await api.saveConfig({ ...read.config, shopPlace, placeFromPhoto: ticked }, read.version);

    held.client = tung.client;
    const taken = Date.now();
    const address = await api.askPhotoAddress(waiting.id, {
      ...ask,
      id: newId(),
      source,
      takenAt: taken,
      place: { lat: 10.8, lng: 106.7, accuracy: 8, at: taken },
    });
    await api.putPhoto(address.kind === 'address' ? address.url : '', photo);
    await api.deliver(waiting.id, {
      version: await versionAt(api, DEMO_TODAY, waiting.id),
      photos: [address.kind === 'address' ? address.url.split('/').at(-1)! : ''],
    });

    // a driver is sent no customers: the root reads what was written
    held.client = 'fake.session';
    const copy = await api.customersCopy('');
    if (!copy.changed) throw new Error('a copy held at no version is sent');
    const customer = copy.data.records.find(
      ({ record }) => record.id === customerIdOf(waiting.customer),
    )!.record;
    const point = { lat: 10.8, lng: 106.7 };
    if (ticked && source === 'camera')
      expect(customer.extra).toMatchObject({ ...point, photoPins: [point] });
    else expect(customer.extra).not.toHaveProperty('lat');
  });

  it('once the words of an address a photo pinned change and its point is gone, the next photo of the new words sets the new place', async () => {
    const held = { client: 'fake.session' };
    const api = createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => null },
      cue: null,
    });
    const read = await api.getConfig();
    const shopPlace = { address: 'Shop', lat: 10, lng: 106 };
    await api.saveConfig({ ...read.config, shopPlace, placeFromPhoto: true }, read.version);
    const old = { lat: 10.8, lng: 106.7 };
    const copy = await api.customersCopy('');
    if (!copy.changed) throw new Error('a copy held at no version is sent');
    const { v, record } = copy.data.records.find(
      ({ record }) => record.id === DEMO_CUSTOMERS[0].id,
    )!;
    const { lat: _lat, lng: _lng, mapUrl: _url, addresses: _book, ...rest } = record.extra;
    // as the customer's page sends it: the new words, no point, the old point still listed
    await api.saveCustomer(record.id, {
      version: v,
      name: record.name,
      extra: { ...rest, address: '9 New St', photoPins: [old] },
    });
    const made = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: record.id,
        lines: [{ productId: DEMO_PRODUCTS[1].id, quantity: 1 }],
        extra: {},
      }),
    );
    const id = deliveryId();
    await confirmThenSend(api, made.record.id, {
      id,
      version: made.v,
      driverId: DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id,
      day: DEMO_TODAY,
    });

    held.client = tung.client;
    const taken = Date.now();
    const point = { lat: 10.9, lng: 106.8 };
    const address = await api.askPhotoAddress(id, {
      ...ask,
      id: newId(),
      source: 'camera',
      takenAt: taken,
      place: { ...point, accuracy: 8, at: taken },
    });
    await api.putPhoto(address.kind === 'address' ? address.url : '', photo);
    await api.deliver(id, {
      version: await versionAt(api, DEMO_TODAY, id),
      photos: [address.kind === 'address' ? address.url.split('/').at(-1)! : ''],
    });

    held.client = 'fake.session';
    const after = await api.customersCopy('');
    if (!after.changed) throw new Error('a copy held at no version is sent');
    const customer = after.data.records.find((one) => one.record.id === record.id)!.record;
    expect(customer.extra).toMatchObject({ address: '9 New St', ...point, photoPins: [point] });
  });

  it('an order and its delivery note keep the main address’s pin and none of the points photos gave the customer', async () => {
    const api = fake('', { client: 'fake.session' });
    const main = { lat: 10.8, lng: 106.7 };
    const other = { lat: 10.9, lng: 106.8 };
    const copy = await api.customersCopy('');
    if (!copy.changed) throw new Error('a copy held at no version is sent');
    const { v, record } = copy.data.records.find(
      ({ record }) => record.id === DEMO_CUSTOMERS[0].id,
    )!;
    await api.saveCustomer(record.id, {
      version: v,
      name: record.name,
      extra: {
        ...record.extra,
        ...main,
        addresses: [{ id: newId(), address: 'Kho', ...other }],
        photoPins: [main, other],
      },
    });

    const made = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: record.id,
        lines: [{ productId: DEMO_PRODUCTS[1].id, quantity: 1 }],
        extra: {},
      }),
    );
    const id = deliveryId();
    await confirmThenSend(api, made.record.id, {
      id,
      version: made.v,
      driverId: DEMO_DELIVERIES[0].driver.id,
      day: DEMO_TODAY,
    });
    const note = await deliveryAt(api, DEMO_TODAY, id);

    for (const extra of [made.record.customer.extra, note.record.customer.extra]) {
      expect(extra).toMatchObject(main);
      expect(extra).not.toHaveProperty('photoPins');
      expect(extra).not.toHaveProperty('addresses');
    }
  });

  it('A day’s copy is the same for who may see notes, a driver’s own notes to the driver, the requests made on it and the closed days for it; "no change" at the version it is at, until a write to that day', async () => {
    const yesterday = addDays(DEMO_TODAY, -1);
    for (const held of [tung, nam, as('EMP-0007'), { client: 'fake.session' }]) {
      // each is sent the money its sight holds: a driver the total of a delivery and no price of its lines
      const { user } = await fake('', held).me();
      const sight = priceSightOf(user);
      const day = await dayOf(fake('', held), yesterday);
      const whole = copySentTo(dayCopy('deliveries', yesterday), user);
      expect(day.records.map(({ record }) => record)).toEqual(
        withheldFrom(
          DEMO_DELIVERIES.filter(
            (one) => madeOn(one.id) === yesterday && (whole || one.driver.id === user.person),
          ),
          sight,
        ),
      );
      expect(await closedOn(fake('', held), yesterday)).toEqual(
        withheldFrom(
          DEMO_RECONCILIATIONS.filter(
            (one) => one.day === yesterday && (whole || one.driver.id === user.person),
          ),
          sight,
        ),
      );
    }
    const api = fake('', tung);
    // the minute's ask sends a driver the same part
    const { moved, user } = await api.checkCopies({ [dayCopy('deliveries', yesterday)]: '' });
    const asked = moved[dayCopy('deliveries', yesterday)]!.data as StoredDeliveries;
    expect(asked.records.map(({ record }) => record.driver.id)).toEqual(
      DEMO_DELIVERIES.filter(
        (one) => madeOn(one.id) === yesterday && one.driver.id === user.person,
      ).map(() => user.person),
    );
    expect(await api.deliveriesCopy('2026-01-01', '')).toEqual({
      changed: true,
      version: '',
      data: { records: [] },
    });
    expect(await status(api.deliveriesCopy('2026-02-30', ''))).toBe(404);
    expect(await status(api.closedDaysCopy('2026-02-30', ''))).toBe(404);

    // the request is kept in the list of the day it was made, which is the one a write to it moves
    const made = madeOn(waiting.id)!;
    const { version } = await api.deliveriesCopy(made, '');
    expect(await api.deliveriesCopy(made, version)).toEqual({ changed: false, version });
    const name = dayCopy('deliveries', made);
    const held = { [name]: version, [dayCopy('deliveries', '2026-01-01')]: '' };
    expect(await api.checkCopies(held)).toEqual({ moved: {}, ...(await api.me()) });
    await sendPhoto(api, waiting.id);
    const done = await api.deliver(waiting.id, {
      version: await versionAt(api, DEMO_TODAY, waiting.id),
    });
    expect(Object.keys((await api.checkCopies(held)).moved)).toEqual([name]);
    const after = (await api.deliveriesCopy(made, version)).version;
    // a driver's copy is told by a version that names its sight; a write's answer by the list's tags
    const tag = (held: string) => held.split('.')[0];
    expect(done).toMatchObject({ doc: { copy: { before: tag(version), after: tag(after) } } });
  });

  it('Delivered and a cancel pressed again after their answer was lost are the request as it is, with nothing written', async () => {
    let held = tung.client;
    const api = createFakeApi({
      device: { authId: () => held, operatorAuthId: () => null },
      cue: null,
    });
    const version = await versionAt(api, DEMO_TODAY, waiting.id);
    await sendPhoto(api, waiting.id);
    await api.deliver(waiting.id, { version });
    const delivered = await dayOf(api, DEMO_TODAY);
    expect(await api.deliver(waiting.id, { version })).toMatchObject({
      kind: 'done',
      doc: { record: { state: 'delivered' } },
    });
    expect(await dayOf(api, DEMO_TODAY)).toEqual(delivered);

    held = as('EMP-0001').client;
    const other = todays('EMP-0006').find((one) => one.state === 'waiting')!;
    const read = await versionAt(api, DEMO_TODAY, other.id);
    await api.cancelDelivery(other.id, { version: read });
    const cancelled = await dayOf(api, DEMO_TODAY);
    expect(await api.cancelDelivery(other.id, { version: read })).toMatchObject({
      kind: 'done',
      doc: { record: { state: 'cancelled' } },
    });
    expect(await dayOf(api, DEMO_TODAY)).toEqual(cancelled);
  });

  it('own-statuses#8: runs the company’s config through the one engine: Delivered fulfils the order as before', async () => {
    const held = { client: tung.client };
    const api = createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => null },
      cue: null,
      line: DEMO_OWN_LINE,
    });
    await sendPhoto(api, waiting.id);
    const done = await api.deliver(waiting.id, {
      version: await versionAt(api, DEMO_TODAY, waiting.id),
    });
    expect(done).toMatchObject({
      kind: 'done',
      // the driver may not see orders, so is answered none of the order the act fulfilled
      doc: { record: { state: 'delivered' }, order: null },
    });
    const order = await readBy(held, as('EMP-0001').client, () =>
      orderAt(api, waiting.order.day, waiting.order.id),
    );
    expect(order.record.state).toBe('fulfilled');
  });

  /** An order read by the office, who may see orders, the device then back with whoever held it. */
  async function readBy<T>(held: { client: string }, reader: string, read: () => Promise<T>) {
    const was = held.client;
    held.client = reader;
    try {
      return await read();
    } finally {
      held.client = was;
    }
  }

  /** The one table's stories, run through the fake: each press by who makes it, then where the order and the delivery stand. */
  describe('own-statuses#8: the second config, the one table of the BFF’s route test', () => {
    const standingOf = (record: { state: string; status?: string }) =>
      record.status ?? record.state;
    const office = as('EMP-0001');

    it.each(Object.entries(OWN_LINE_STATUSES_STORIES))('%s', async (_name, story) => {
      const held = { client: office.client };
      const api = createFakeApi({
        device: { authId: () => held.client, operatorAuthId: () => null },
        cue: null,
        line: DEMO_OWN_LINE,
      });
      const read = async () => ({
        order: await readBy(held, office.client, () =>
          orderAt(api, waiting.order.day, waiting.order.id),
        ),
        delivery: await deliveryAt(api, DEMO_TODAY, waiting.id),
      });
      for (const { press, order, delivery } of story) {
        const now = await read();
        // "confirm" is the data set's own confirmed order with its waiting delivery
        if (press !== 'confirm') {
          const call =
            press === 'deliver'
              ? async () => {
                  held.client = tung.client;
                  await sendPhoto(api, waiting.id);
                  return await api.deliver(waiting.id, { version: now.delivery.v });
                }
              : press === 'cancel-order'
                ? () => api.cancelOrder(waiting.order.id, { version: now.order.v })
                : press === 'cancel-delivery'
                  ? () => api.cancelDelivery(waiting.id, { version: now.delivery.v })
                  : () => {
                      held.client = tung.client;
                      return api.moveDeliveryStatus(waiting.id, {
                        version: now.delivery.v,
                        status: press.slice('move-delivery:'.length),
                      });
                    };
          if (press !== 'deliver' && !press.startsWith('move-')) held.client = office.client;
          expect(await call(), press).toMatchObject({ kind: 'done' });
        }
        const after = await read();
        expect(standingOf(after.order.record), `${press}: the order`).toBe(order);
        expect(standingOf(after.delivery.record), `${press}: the delivery`).toBe(delivery);
      }
    });

    it.each(Object.entries(OWN_LINE_STOCK_STORIES))(
      'own-stock#S3: %s, the order and the delivery standing as the table says after each press, and the product’s two figures with them',
      async (_name, { company, steps }) => {
        const held = { client: office.client };
        const api = createFakeApi({
          device: { authId: () => held.client, operatorAuthId: () => null },
          cue: null,
          line: company === 'own' ? DEMO_OWN_LINE : DEMO_PREPARED_LINE,
        });
        // an order of its own, made and confirmed after the table: the seeded ones were confirmed before it
        const product = DEMO_PRODUCTS[0].id;
        const made = await firstMade(
          api.createOrder({
            id: newFiledId('orders', DEMO_TODAY, newId()),
            customerId: DEMO_CUSTOMERS[0].id,
            lines: [{ productId: product, quantity: OWN_STOCK_QUANTITY }],
            extra: {},
          }),
        );
        const tungId = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id;
        await confirmThenSend(api, made.record.id, {
          id: deliveryId(),
          version: made.v,
          driverId: tungId,
          day: DEMO_TODAY,
        });
        const mine = (await requestsOn(api, DEMO_TODAY)).find(
          (one) => one.order.id === made.record.id,
        )!;
        const figures = async () => {
          held.client = office.client;
          const reply = await api.getStock(product);
          return [reply.hand / 1000, reply.held / 1000];
        };
        for (const { press, order, delivery, hand, held: setAside } of steps) {
          const now = {
            order: await orderAt(api, mine.order.day, mine.order.id),
            delivery: await deliveryAt(api, DEMO_TODAY, mine.id),
          };
          if (press !== 'confirm') {
            held.client =
              press === 'deliver' || press.startsWith('move-delivery')
                ? tung.client
                : office.client;
            const done =
              press === 'deliver'
                ? await (async () => {
                    await sendPhoto(api, mine.id);
                    return await api.deliver(mine.id, { version: now.delivery.v });
                  })()
                : press === 'cancel-order'
                  ? await api.cancelOrder(mine.order.id, { version: now.order.v })
                  : press === 'cancel-delivery'
                    ? await api.cancelDelivery(mine.id, { version: now.delivery.v })
                    : press.startsWith('move-order:')
                      ? await api.moveOrderStatus(mine.order.id, {
                          version: now.order.v,
                          status: press.slice('move-order:'.length),
                        })
                      : await api.moveDeliveryStatus(mine.id, {
                          version: now.delivery.v,
                          status: press.slice('move-delivery:'.length),
                        });
            expect(done, press).toMatchObject({ kind: 'done' });
          }
          held.client = office.client;
          const after = {
            order: await orderAt(api, mine.order.day, mine.order.id),
            delivery: await deliveryAt(api, DEMO_TODAY, mine.id),
          };
          expect(standingOf(after.order.record), `${press}: the order`).toBe(order);
          expect(standingOf(after.delivery.record), `${press}: the delivery`).toBe(delivery);
          expect(await figures(), `${press}: the figures`).toEqual([hand, setAside]);
        }
      },
    );

    it('failed-back: the cue 409 makes a driver’s fail meet their delivery as it stands', async () => {
      const api = fake('failDelivery:409', tung);
      const found = await deliveryAt(api, DEMO_TODAY, waiting.id);
      expect(
        await api.failDelivery(waiting.id, { version: found.v, reason: 'Khách vắng' }),
      ).toMatchObject({ kind: 'conflict', current: { record: { id: waiting.id } } });
    });

    it('driver-three: where the goods are taken first, no report is taken until then, and the report keeps the photos it names', async () => {
      const api = createFakeApi({
        device: { authId: () => tung.client, operatorAuthId: () => null },
        cue: null,
        line: { ...DEFAULT_LINE, left: { ...DEFAULT_LINE.left!, first: true } },
      });
      const { v } = await deliveryAt(api, DEMO_TODAY, waiting.id);
      const met = { kind: 'conflict', current: { record: { id: waiting.id, state: 'waiting' } } };
      expect(await api.deliver(waiting.id, { version: v })).toMatchObject(met);
      expect(
        await api.failDelivery(waiting.id, { version: v, reason: 'Khách vắng', photos: [] }),
      ).toMatchObject(met);
      await api.moveDeliveryStatus(waiting.id, { version: v, status: 'left' });
      const { v: taken } = await deliveryAt(api, DEMO_TODAY, waiting.id);
      const report = { version: taken, reason: 'Khách vắng' };
      // a photo named that was never asked for reports nothing
      expect(await status(api.failDelivery(waiting.id, { ...report, photos: [newId()] }))).toBe(
        400,
      );
      expect(await api.failDelivery(waiting.id, { ...report, photos: [] })).toMatchObject({
        kind: 'done',
      });
    });

    it('failed-back: a driver’s delivery that could not be made is cancelled with its reason, the goods stay out until the office receives them back, and each is as the BFF has it', async () => {
      const held = { client: office.client };
      const api = createFakeApi({
        device: { authId: () => held.client, operatorAuthId: () => null },
        cue: null,
        line: DEMO_PREPARED_LINE,
      });
      const product = DEMO_PRODUCTS[0].id;
      const made = await firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId: DEMO_CUSTOMERS[0].id,
          lines: [{ productId: product, quantity: OWN_STOCK_QUANTITY }],
          extra: {},
        }),
      );
      const tungId = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id;
      await confirmThenSend(api, made.record.id, {
        id: deliveryId(),
        version: made.v,
        driverId: tungId,
        day: DEMO_TODAY,
      });
      const mine = (await requestsOn(api, DEMO_TODAY)).find(
        (one) => one.order.id === made.record.id,
      )!;
      const figures = async () => {
        held.client = office.client;
        const reply = await api.getStock(product);
        return [reply.hand / 1000, reply.held / 1000];
      };
      const orderNow = () =>
        readBy(held, office.client, () => orderAt(api, mine.order.day, mine.order.id));
      expect(
        await api.moveOrderStatus(mine.order.id, {
          version: (await orderNow()).v,
          status: 'prepared',
        }),
      ).toMatchObject({ kind: 'done' });
      held.client = tung.client;
      expect(
        await api.moveDeliveryStatus(mine.id, {
          version: (await deliveryAt(api, DEMO_TODAY, mine.id)).v,
          status: 'left',
        }),
      ).toMatchObject({ kind: 'done' });
      expect(await figures()).toEqual([7, 0]);

      const version = (await deliveryAt(api, DEMO_TODAY, mine.id)).v;
      // a reason is asked, and the delivery is its own driver's: the office is refused
      held.client = tung.client;
      expect(await status(api.failDelivery(mine.id, { version } as never))).toBe(400);
      held.client = office.client;
      expect(await status(api.failDelivery(mine.id, { version, reason: 'Khách vắng' }))).toBe(403);
      // another driver's delivery is not theirs to fail
      held.client = nam.client;
      expect(await status(api.failDelivery(mine.id, { version, reason: 'Khách vắng' }))).toBe(403);
      held.client = tung.client;
      expect(await api.failDelivery(mine.id, { version, reason: 'Khách vắng' })).toMatchObject({
        kind: 'done',
      });
      expect((await deliveryAt(api, DEMO_TODAY, mine.id)).record).toMatchObject({
        state: 'cancelled',
        cancelReason: 'Khách vắng',
      });
      expect((await orderNow()).record).toMatchObject({
        goods: 'out',
        returning: true,
        request: null,
        dropped: { reason: 'Khách vắng' },
      });
      expect(await figures()).toEqual([7, 0]);
      // pressed again with the same reason it is answered as it stands, with another it is a conflict
      held.client = tung.client;
      expect(await api.failDelivery(mine.id, { version, reason: 'Khách vắng' })).toMatchObject({
        kind: 'done',
      });
      expect(await api.failDelivery(mine.id, { version, reason: 'Sai địa chỉ' })).toMatchObject({
        kind: 'conflict',
      });

      // received back by whoever counts stock, once
      held.client = tung.client;
      expect(await status(api.receiveOrderBack(mine.order.id, { version: 'x' }))).toBe(403);
      held.client = office.client;
      const stale = (await orderNow()).v;
      expect(await api.receiveOrderBack(mine.order.id, { version: 'old' })).toMatchObject({
        kind: 'conflict',
      });
      expect(await api.receiveOrderBack(mine.order.id, { version: stale })).toMatchObject({
        kind: 'done',
      });
      expect((await orderNow()).record).not.toHaveProperty('returning');
      expect(await figures()).toEqual([10, 3]);
      expect(await api.receiveOrderBack(mine.order.id, { version: stale })).toMatchObject({
        kind: 'done',
      });
      expect(
        await api.receiveOrderBack(mine.order.id, { version: (await orderNow()).v }),
      ).toMatchObject({ kind: 'conflict' });
      expect(await figures()).toEqual([10, 3]);
    });

    it('customer-return: a customer’s return of a delivered order keeps the return on the order, raises the good part of a kept product and only that, files one change naming the order, and is as the BFF has it', async () => {
      const held = { client: office.client };
      const api = createFakeApi({
        device: { authId: () => held.client, operatorAuthId: () => null },
        cue: null,
        line: DEMO_PREPARED_LINE,
      });
      const product = DEMO_PRODUCTS.find((one) => one.stocked)!.id;
      const fee = DEMO_PRODUCTS.find((one) => !one.stocked)!.id;
      const made = await firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId: DEMO_CUSTOMERS[0].id,
          lines: [
            { productId: product, quantity: OWN_STOCK_QUANTITY },
            { productId: fee, quantity: 1 },
          ],
          extra: {},
        }),
      );
      const orderId = made.record.id;
      await confirmThenSend(api, orderId, {
        id: deliveryId(),
        version: made.v,
        driverId: DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id,
        day: DEMO_TODAY,
      });
      const mine = (await requestsOn(api, DEMO_TODAY)).find((one) => one.order.id === orderId)!;
      const orderNow = () =>
        readBy(held, office.client, () => orderAt(api, mine.order.day, orderId));
      const figures = async () => {
        held.client = office.client;
        const reply = await api.getStock(product);
        return [reply.hand / 1000, reply.held / 1000];
      };
      const lines = (quantity: number, good: number) => [{ productId: product, quantity, good }];
      // not fulfilled yet: a conflict, nothing written
      expect(
        await api.returnOrder(orderId, {
          id: newId(),
          version: (await orderNow()).v,
          lines: lines(1, 1),
        }),
      ).toMatchObject({ kind: 'conflict' });
      await api.moveOrderStatus(orderId, { version: (await orderNow()).v, status: 'prepared' });
      held.client = tung.client;
      await api.moveDeliveryStatus(mine.id, {
        version: (await deliveryAt(api, DEMO_TODAY, mine.id)).v,
        status: 'left',
      });
      await sendPhoto(api, mine.id);
      await api.deliver(mine.id, { version: (await deliveryAt(api, DEMO_TODAY, mine.id)).v });
      expect((await orderNow()).record.state).toBe('fulfilled');
      expect(await figures()).toEqual([7, 0]);

      const version = (await orderNow()).v;
      // whoever may edit orders: a driver may not; more than was delivered, or more good than came back, is a 400
      held.client = tung.client;
      expect(
        await status(api.returnOrder(orderId, { id: newId(), version, lines: lines(1, 1) })),
      ).toBe(403);
      held.client = office.client;
      expect(
        await status(api.returnOrder(orderId, { id: newId(), version, lines: lines(4, 0) })),
      ).toBe(400);
      expect(
        await status(api.returnOrder(orderId, { id: newId(), version, lines: lines(1, 2) })),
      ).toBe(400);
      expect(await figures()).toEqual([7, 0]);
      const returned = newId();
      expect(
        await api.returnOrder(orderId, {
          id: returned,
          version,
          lines: [...lines(2, 1.5), { productId: fee, quantity: 1, good: 1 }],
        }),
      ).toMatchObject({ kind: 'done', doc: { record: { state: 'fulfilled' } } });
      expect((await orderNow()).record.returns).toHaveLength(1);
      expect(await figures()).toEqual([8.5, 0]);
      const filed = (await api.getStock(product)).moves.filter(
        ({ cause }) => cause.kind === 'return',
      );
      expect(filed).toHaveLength(1);
      expect(filed[0]).toMatchObject({ hand: 1500, handNow: 8500, cause: { id: orderId } });
      // the same return pressed again is answered as it stands
      expect(
        await api.returnOrder(orderId, { id: returned, version, lines: lines(1, 1) }),
      ).toMatchObject({ kind: 'done' });
      expect((await orderNow()).record.returns).toMatchObject([{ id: returned }]);
      expect(await figures()).toEqual([8.5, 0]);
      // read at the version before: a conflict; a return of nothing still good files no change and moves no figure
      expect(
        await api.returnOrder(orderId, { id: newId(), version, lines: lines(1, 1) }),
      ).toMatchObject({
        kind: 'conflict',
      });
      // a page from before the id sends none: its return is judged by its version, so the same body again is a conflict
      const unnamed = { version: (await orderNow()).v, lines: lines(1, 0) };
      expect(await api.returnOrder(orderId, unnamed)).toMatchObject({ kind: 'done' });
      expect(await api.returnOrder(orderId, unnamed)).toMatchObject({ kind: 'conflict' });
      expect(await figures()).toEqual([8.5, 0]);
      expect(
        (await api.getStock(product)).moves.filter(({ cause }) => cause.kind === 'return'),
      ).toHaveLength(1);
      // what is left is 0: no more may come back
      expect(
        await status(
          api.returnOrder(orderId, {
            id: newId(),
            version: (await orderNow()).v,
            lines: lines(1, 0),
          }),
        ),
      ).toBe(400);
    });

    it('own-stock#4: a press is filed under the person who pressed, and a count made after it stands first', async () => {
      const held = { client: office.client };
      const api = createFakeApi({
        device: { authId: () => held.client, operatorAuthId: () => null },
        cue: null,
        line: DEMO_OWN_LINE,
      });
      const product = DEMO_PRODUCTS.find((one) => one.stocked)!.id;
      const made = await firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId: DEMO_CUSTOMERS[0].id,
          lines: [{ productId: product, quantity: OWN_STOCK_QUANTITY }],
          extra: {},
        }),
      );
      const person = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0001')!;
      await confirmThenSend(api, made.record.id, {
        id: deliveryId(),
        version: made.v,
        driverId: DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id,
        day: DEMO_TODAY,
      });
      const first = await api.getStock(product);
      expect(first.moves).toHaveLength(1);
      expect(first.moves[0]).toMatchObject({
        by: { id: person.id, code: person.code, name: person.name },
        cause: { kind: 'order', number: expect.any(String) as string },
      });
      const counted = await api.countStock(product, { counted: 12_000, version: first.version });
      expect(counted).toMatchObject({ kind: 'counted' });
      // L5: the order that holds the goods is named on the product, and a count leaves it
      const holds = [
        {
          id: made.record.id,
          number: expect.any(String) as string,
          held: OWN_STOCK_QUANTITY * 1000,
        },
      ];
      expect(first.holds).toEqual(holds);
      expect((await api.getStock(product)).holds).toEqual(holds);
      const lines = (await api.getStock(product)).moves;
      expect(lines.map(({ cause }) => cause.kind)).toEqual(['count', 'order']);
      expect(lines[0].at).toBeGreaterThan(lines[1].at);
    });

    it('stock-columns#2: the stock copy holds the two figures of each product named, moves after a count, says no change at its version, and is the one the minute’s ask brings', async () => {
      const api = createFakeApi({
        device: { authId: () => office.client, operatorAuthId: () => null },
        cue: null,
        line: DEMO_OWN_LINE,
      });
      const product = DEMO_PRODUCTS.find((one) => one.stocked)!.id;
      const first = await api.stockCopy('');
      if (!first.changed) throw new Error('a read with no version is whole');
      const figures = (id: string) =>
        first.data.records.find(({ record }) => record.id === id)?.record;
      expect(figures(product)).toEqual({ id: product, hand: 10_000, held: 0 });
      expect(await api.stockCopy(first.version)).toEqual({
        changed: false,
        version: first.version,
      });

      const read = await api.getStock(product);
      await api.countStock(product, { counted: 4_500, version: read.version });
      const moved = await api.stockCopy(first.version);
      if (!moved.changed) throw new Error('the count moved the copy');
      expect(moved.data.records.find(({ record }) => record.id === product)?.record).toMatchObject({
        hand: 4_500,
      });
      const asked = await api.checkCopies({ stock: first.version });
      expect(Object.keys(asked.moved)).toEqual(['stock']);
    });

    it('own-stock#S3: the second company is the tab’s own-statuses=prepared', () => {
      expect(fakeParts('?fake&own-statuses=prepared', memory())).not.toBeNull();
      expect(fakeParts('?fake&own-statuses', memory())).not.toBeNull();
    });

    it('own-statuses#16: refuses a move the map lacks (409, nothing written), a move by anyone but the delivery’s own driver or the office (403), and answers one already made as it stands', async () => {
      const held = { client: tung.client };
      const api = createFakeApi({
        device: { authId: () => held.client, operatorAuthId: () => null },
        cue: null,
        line: DEMO_OWN_LINE,
      });
      const version = await versionAt(api, DEMO_TODAY, waiting.id);
      expect(
        await status(api.moveDeliveryStatus(waiting.id, { version, status: 'delivered' })),
      ).toBe(409);
      expect(await versionAt(api, DEMO_TODAY, waiting.id)).toBe(version);
      held.client = nam.client;
      expect(await status(api.moveDeliveryStatus(waiting.id, { version, status: 'left' }))).toBe(
        403,
      );
      held.client = tung.client;
      const body = { version, status: 'left' };
      const first = await api.moveDeliveryStatus(waiting.id, body);
      const again = await api.moveDeliveryStatus(waiting.id, body);
      expect(again).toMatchObject({ kind: 'done', doc: { record: { status: 'left' } } });
      expect(first).toMatchObject({ kind: 'done' });
      // over another version, and to another status, it is a conflict with the record as it is
      expect(
        await api.moveDeliveryStatus(waiting.id, { version, status: 'waiting' }),
      ).toMatchObject({ kind: 'conflict', current: { record: { status: 'left' } } });
    });

    it('own-statuses#16: a cue of 409 on a move answers the record as it stands, for an order and for a delivery', async () => {
      const held = { client: office.client };
      const cued = (call: string) =>
        createFakeApi({
          device: { authId: () => held.client, operatorAuthId: () => null },
          cue: { call, status: 409 },
          line: DEMO_OWN_LINE,
        });
      const orders = cued('moveOrderStatus');
      const { v } = await orderAt(orders, waiting.order.day, waiting.order.id);
      expect(
        await orders.moveOrderStatus(waiting.order.id, { version: v, status: 'left' }),
      ).toMatchObject({ kind: 'conflict', current: { record: { id: waiting.order.id } } });
      held.client = tung.client;
      const deliveries = cued('moveDeliveryStatus');
      const version = await versionAt(deliveries, DEMO_TODAY, waiting.id);
      expect(
        await deliveries.moveDeliveryStatus(waiting.id, { version, status: 'left' }),
      ).toMatchObject({ kind: 'conflict', current: { record: { id: waiting.id } } });
    });

    it('flow-editor#11: a status the root saves is offered on an order at once', async () => {
      const held = { client: office.client };
      const api = createFakeApi({
        device: { authId: () => held.client, operatorAuthId: () => null },
        cue: null,
      });
      const { v } = await orderAt(api, waiting.order.day, waiting.order.id);
      expect(
        await status(api.moveOrderStatus(waiting.order.id, { version: v, status: 'prepared' })),
      ).toBe(409);
      held.client = 'fake.session';
      expect(await api.saveFlowSetup({ line: DEMO_PREPARED_LINE, version: null })).toMatchObject({
        kind: 'saved',
      });
      held.client = office.client;
      expect(
        await api.moveOrderStatus(waiting.order.id, { version: v, status: 'prepared' }),
      ).toMatchObject({ kind: 'done', doc: { record: { status: 'prepared' } } });
    });

    it('own-statuses#16: an order is moved by whoever edits orders, over the version read, and the company that sets nothing has no move to make', async () => {
      const held = { client: office.client };
      const api = createFakeApi({
        device: { authId: () => held.client, operatorAuthId: () => null },
        cue: null,
        line: DEMO_PREPARED_LINE,
      });
      const { v } = await orderAt(api, waiting.order.day, waiting.order.id);
      held.client = tung.client;
      expect(
        await status(api.moveOrderStatus(waiting.order.id, { version: v, status: 'prepared' })),
      ).toBe(403);
      held.client = office.client;
      expect(
        await api.moveOrderStatus(waiting.order.id, { version: v, status: 'prepared' }),
      ).toMatchObject({ kind: 'done', doc: { record: { status: 'prepared' }, request: null } });
      expect(
        await api.moveOrderStatus(waiting.order.id, { version: v, status: 'prepared' }),
      ).toMatchObject({ kind: 'done', doc: { record: { status: 'prepared' } } });
      expect(
        await api.moveOrderStatus(waiting.order.id, { version: v, status: 'confirmed' }),
      ).toMatchObject({ kind: 'conflict' });
      const plain = createFakeApi({
        device: { authId: () => office.client, operatorAuthId: () => null },
        cue: null,
      });
      const at = await orderAt(plain, waiting.order.day, waiting.order.id);
      expect(
        await status(plain.moveOrderStatus(waiting.order.id, { version: at.v, status: 'draft' })),
      ).toBe(409);
    });

    it('own-statuses#15: a move enters the status it made and the rule that moved the order, as the order’s history reads them', async () => {
      const held = { client: office.client };
      const api = createFakeApi({
        device: { authId: () => held.client, operatorAuthId: () => null },
        cue: null,
        line: DEMO_OWN_LINE,
      });
      const draft = DEMO_ORDERS.find((one) => one.state === 'draft')!;
      const whom = DEMO_DELIVERIES[0].driver;
      const confirmed = await confirmThenSend(api, draft.id, {
        id: deliveryId(),
        version: (await orderAt(api, draft.day, draft.id)).v,
        driverId: whom.id,
        day: DEMO_TODAY,
      });
      if (confirmed.kind !== 'done') throw new Error('the draft is confirmed');
      const sent = confirmed.doc.request!;
      held.client = `fake.session.${whom.id}`;
      await api.moveDeliveryStatus(sent.record.id, { version: sent.v, status: 'left' });
      held.client = office.client;
      const { lines } = await api.orderHistory(draft.id);
      expect(lines.map((line) => [line.action, line.status, line.ruled?.rule])).toContainEqual([
        'delivery.status',
        'left',
        undefined,
      ]);
      expect(
        lines.map((line) => [line.action, line.ruled?.status, line.ruled?.rule]),
      ).toContainEqual(['delivery.status', 'left', 'on-its-way']);
    });

    it('own-statuses#9: the list-fields copy carries the config the fake runs, and none for one that sets nothing; `own-statuses` makes the fake run the second config', async () => {
      const signedIn = { 'credo.session': 'fake.session' };
      const own = fakeParts('?fake&own-statuses', memory(signedIn))!;
      const plain = fakeParts('?fake', memory(signedIn))!;
      const copy = await own.api.listFieldsCopy('');
      expect(copy).toMatchObject({ changed: true, data: { line: DEMO_OWN_LINE } });
      const none = await plain.api.listFieldsCopy('');
      expect(none.changed && none.data).not.toHaveProperty('flow');
    });
  });

  it('Only someone allowed to deliver, never the root, has deliveries: anyone else is a 403', async () => {
    const office = as('EMP-0001');
    const root = { client: 'fake.session' };
    for (const held of [root, office]) {
      const api = fake('', held);
      for (const answer of [
        api.deliver(waiting.id, {
          version: await versionAt(api, DEMO_TODAY, waiting.id),
        }),
        api.askPhotoAddress(waiting.id, ask),
      ]) {
        expect(await status(answer)).toBe(403);
      }
    }
  });

  it('Delivered is the whole request, once, by its own driver only: another driver, the office and the root are refused; an address is asked for first, by a request the shared schema reads, and the picture goes to that address alone', async () => {
    const api = fake('', tung);

    expect(
      await status(
        fake('', nam).deliver(waiting.id, {
          // another driver is not sent the note, and so holds no version of it but one they were told
          version: await versionAt(api, DEMO_TODAY, waiting.id),
        }),
      ),
    ).toBe(403);
    expect(await status(fake('', nam).askPhotoAddress(waiting.id, ask))).toBe(403);
    expect(await status(api.deliver('nope', { version: 'none' }))).toBe(404);
    expect(await status(api.askPhotoAddress('nope', ask))).toBe(404);
    expect(
      await status(api.askPhotoAddress(waiting.id, { type: 'image/gif', bytes: 5 } as never)),
    ).toBe(400);
    // no address asked for: nothing is delivered
    expect(
      await status(
        api.deliver(waiting.id, {
          version: await versionAt(api, DEMO_TODAY, waiting.id),
        }),
      ),
    ).toBe(400);
    expect(await status(api.putPhoto('https://photos.invalid/upload/' + waiting.id, photo))).toBe(
      403,
    );
    expect(await status(api.putPhoto('https://elsewhere.invalid/upload/x', photo))).toBe(403);
    const photoId = newId();
    const asked = await api.askPhotoAddress(waiting.id, { ...ask, id: photoId });
    expect(asked).toEqual({
      kind: 'address',
      url: `https://photos.invalid/upload/${waiting.id}/${photoId}`,
    });
    expect(await status(api.putPhoto((asked as { url: string }).url, 'not a photo'))).toBe(400);
    expect((await deliveryAt(api, DEMO_TODAY, waiting.id)).record.state).toBe('waiting');

    await api.putPhoto((asked as { url: string }).url, photo);
    const done = await api.deliver(waiting.id, {
      version: await versionAt(api, DEMO_TODAY, waiting.id),
    });
    expect(done).toMatchObject({ kind: 'done', doc: { record: { state: 'delivered' } } });
    expect(done.kind === 'done' && typeof done.doc.record.deliveredAt).toBe('number');
    // a second send finds it delivered: a conflict carrying it as it is, nothing written over
    const { v: version } = await deliveryAt(api, DEMO_TODAY, waiting.id);
    expect(await api.deliver(waiting.id, { version })).toMatchObject({
      kind: 'conflict',
      current: { record: { state: 'delivered' } },
    });
    // its own driver still sends what was forgotten, while the day is open: shown once it is said to
    // have arrived, up to the most a request holds, those already there counted
    const photos = async () => (await api.getDeliveryPhoto(waiting.id)).photos.length;
    const send = async (id: string) => {
      const late = await api.askPhotoAddress(waiting.id, { ...ask, id, confirm: true });
      await api.putPhoto((late as { url: string }).url, photo);
    };
    const held = await photos();
    const ids = ['A', 'B', 'C', 'D', 'E'].map((last) => `01ARZ3NDEKTSV4RRFFQ69G5FA${last}`);
    for (const id of ids) await send(id);
    expect(await photos()).toBe(held);
    for (const id of ids.slice(held)) await api.photoSent(waiting.id, { id });
    await api.photoSent(waiting.id, { id: ids.at(-1)! });
    expect(await photos()).toBe(5);
    await send(ids.at(-1)!);
    expect(await status(api.photoSent(waiting.id, { id: ids[0] }))).toBe(400);
    expect(await status(api.photoSent(waiting.id, { id: newId() }))).toBe(400);
    expect(await status(send('01ARZ3NDEKTSV4RRFFQ69G5FAF'))).toBe(400);
    expect(await status(fake('', nam).photoSent(waiting.id, { id: ids[0] }))).toBe(403);
  });

  it('A send over a version that moved is a conflict that carries the request as it is, and nothing is delivered', async () => {
    const api = fake('', tung);

    expect(await api.deliver(waiting.id, { version: 'none' })).toMatchObject({
      kind: 'conflict',
      current: { record: { id: waiting.id, state: 'waiting' } },
    });
    expect((await deliveryAt(api, DEMO_TODAY, waiting.id)).record.state).toBe('waiting');
  });

  it('The order is fulfilled when its request is delivered, and a delivered request and its order are not changed, sent again or cancelled after', async () => {
    // one fake whose person changes: the driver delivers, then the office reads and tries to change
    let held = tung.client;
    const api = createFakeApi({
      device: { authId: () => held, operatorAuthId: () => null },
      cue: null,
    });
    const order = DEMO_ORDERS.find((one) => one.id === waiting.order.id)!;
    const read = await deliveryAt(api, DEMO_TODAY, waiting.id);

    await sendPhoto(api, waiting.id);
    await api.deliver(waiting.id, { version: read.v });

    held = as('EMP-0001').client;
    const fulfilled = await orderAt(api, order.day, order.id);
    expect(fulfilled.record).toMatchObject({ state: 'fulfilled', request: { id: waiting.id } });
    expect(await api.cancelOrder(order.id, { version: fulfilled.v })).toMatchObject({
      kind: 'conflict',
      current: { record: { state: 'fulfilled' } },
    });
    expect(
      await api.cancelDelivery(waiting.id, {
        version: (await deliveryAt(api, DEMO_TODAY, waiting.id)).v,
      }),
    ).toMatchObject({ kind: 'conflict', current: { record: { state: 'delivered' } } });
    expect(
      await api.sendOrder(order.id, {
        id: deliveryId(),
        version: fulfilled.v,
        driverId: waiting.driver.id,
        day: DEMO_TODAY,
      }),
    ).toMatchObject({ kind: 'conflict' });
    // the office cannot mark it, whatever it sends
    expect(
      await status(
        api.deliver(waiting.id, {
          version: await versionAt(api, DEMO_TODAY, waiting.id),
        }),
      ),
    ).toBe(403);
  });

  it('A delivered request of a closed day takes no more photos, and its own driver alone is told the day is closed', async () => {
    const past = DEMO_DELIVERIES.find(
      (one) => one.state === 'delivered' && one.driver.code === 'EMP-0005' && one.day < DEMO_TODAY,
    )!;
    expect(await fake('', tung).getDeliveryPhoto(past.id)).toMatchObject({ closed: true });
    expect(await fake('', as('EMP-0001')).getDeliveryPhoto(past.id)).not.toHaveProperty('closed');
    expect(await status(fake('', tung).askPhotoAddress(past.id, ask))).toBe(400);
  });

  it('A delivery’s photo is read by those who may see orders and by its own driver, by no one else; the photo of a request not delivered is a 404', async () => {
    const delivered = DEMO_DELIVERIES.find(
      (one) => one.state === 'delivered' && one.driver.code === 'EMP-0005',
    )!;
    // the data set's last delivered request of a past day, not the first driver’s, never arrived
    const lost = DEMO_DELIVERIES.filter(
      (one) => one.state === 'delivered' && one.day < DEMO_TODAY && one.driver.code !== 'EMP-0005',
    ).at(-1)!;

    for (const held of [as('EMP-0001'), tung, { client: 'fake.session' }]) {
      // who took it and when: the request's driver, at the time the data set delivered it
      expect((await fake('', held).getDeliveryPhoto(delivered.id)).photos).toEqual(
        DEMO_DELIVERY_PHOTOS[delivered.id].map((url) => ({
          url,
          taken: { by: delivered.driver.name, at: delivered.deliveredAt, source: 'camera' },
        })),
      );
    }
    // a driver who is not its own and a person with no right to see delivery requests
    for (const held of [nam, as('EMP-0007')]) {
      expect(await status(fake('', held).getDeliveryPhoto(delivered.id))).toBe(403);
    }
    expect(await status(fake('', tung).getDeliveryPhoto(waiting.id))).toBe(404);
    // a photo sent is read back as sent
    const api = fake('', tung);
    await sendPhoto(api, waiting.id);
    await api.deliver(waiting.id, {
      version: await versionAt(api, DEMO_TODAY, waiting.id),
    });
    // an ask that names no time is the fake's own: the phone's time is the one the ask names
    expect(await api.getDeliveryPhoto(waiting.id)).toEqual({
      photos: [
        {
          url: photo,
          taken: { by: waiting.driver.name, at: expect.any(Number) as number, source: 'file' },
        },
      ],
    });
    // a photo asked with a place answers its point alone, to the office too
    const placed = fake('', tung);
    const where = { lat: 10.7769, lng: 106.7009 };
    const address = await placed.askPhotoAddress(waiting.id, {
      ...ask,
      source: 'camera',
      place: { ...where, accuracy: 18, at: 1 },
    });
    await placed.putPhoto((address as { url: string }).url, photo);
    await placed.deliver(waiting.id, {
      version: await versionAt(placed, DEMO_TODAY, waiting.id),
    });
    expect((await placed.getDeliveryPhoto(waiting.id)).photos[0].taken).toStrictEqual({
      by: waiting.driver.name,
      at: expect.any(Number) as number,
      source: 'camera',
      place: where,
    });
    // one sent after the delivery, and said to have arrived, answers its point too
    const late = newId();
    await placed.askPhotoAddress(waiting.id, {
      ...ask,
      id: late,
      confirm: true,
      place: { ...where, accuracy: 18, at: 1 },
    });
    await placed.photoSent(waiting.id, { id: late });
    expect((await placed.getDeliveryPhoto(waiting.id)).photos[1].taken!.place).toStrictEqual(where);
    // the data set’s lost one, and a delivery whose picture was asked for but never sent, lead nowhere
    expect(await fake('', as('EMP-0001')).getDeliveryPhoto(lost.id)).toEqual({
      photos: [
        {
          url: `https://photos.invalid/never-arrived/${lost.id}/1`,
          taken: { by: lost.driver.name, at: lost.deliveredAt, source: 'camera' },
        },
      ],
    });
    const again = fake('', tung);
    await again.askPhotoAddress(waiting.id, ask);
    await again.deliver(waiting.id, {
      version: await versionAt(again, DEMO_TODAY, waiting.id),
    });
    expect(await again.getDeliveryPhoto(waiting.id)).toEqual({
      photos: [
        {
          url: `https://photos.invalid/never-arrived/${waiting.id}/1`,
          taken: { by: waiting.driver.name, at: expect.any(Number) as number, source: 'file' },
        },
      ],
    });
  });

  it('A delivery keeps several photos: the ones named in the order named, the last five where none are named; an unasked one, a sixth, one twice or a past-20 ask is refused, and an id another delivery holds is a 409', async () => {
    const who = { client: tung.client };
    const api = fake('', who);
    const ids = Array.from({ length: 7 }, () => newId());
    const send = async (id: string, photoId: string, picture = photo) => {
      const asked = await api.askPhotoAddress(id, { ...ask, id: photoId });
      await api.putPhoto(asked.kind === 'address' ? asked.url : '', picture);
    };
    const version = async () => await versionAt(api, DEMO_TODAY, waiting.id);
    const second = Object.values(DEMO_PHOTOS)[0];
    for (const photoId of ids) await send(waiting.id, photoId);
    // an id held again overwrites, it is never a second copy
    await send(waiting.id, ids[0], second);
    // one that was never asked for, a sixth, one twice and none at all
    for (const photos of [[newId()], ids.slice(0, 6), [ids[0], ids[0]], []]) {
      expect(await status(api.deliver(waiting.id, { version: await version(), photos }))).toBe(400);
    }
    expect(
      await status(api.deliver(waiting.id, { version: await version(), photos: [ids[1], ids[0]] })),
    ).toBe('answered');
    expect((await deliveryAt(api, DEMO_TODAY, waiting.id)).record.state).toBe('delivered');
    const read = await api.getDeliveryPhoto(waiting.id);
    expect(read.photos.map(({ url }) => url)).toEqual([photo, second]);

    // none named: the last five asked, by the second driver on their own request; an id of another delivery's photo
    who.client = nam.client;
    const theirs = todays('EMP-0006').find((one) => one.state === 'waiting')!;
    expect(await status(api.askPhotoAddress(theirs.id, { ...ask, id: ids[0] }))).toBe(409);
    const more = Array.from({ length: 7 }, () => newId());
    for (const photoId of more) await send(theirs.id, photoId);
    await api.deliver(theirs.id, { version: await versionAt(api, DEMO_TODAY, theirs.id) });
    expect((await api.getDeliveryPhoto(theirs.id)).photos).toHaveLength(5);
  });

  it('A delivery asks for at most 20 addresses before it is delivered', async () => {
    const api = fake('', tung);
    for (let at = 0; at < 20; at++) await api.askPhotoAddress(waiting.id, ask);
    expect(await status(api.askPhotoAddress(waiting.id, ask))).toBe(400);
  });

  it('A photo is read back with the phone’s time that the ask named, as who took it and when', async () => {
    const api = fake('', tung);
    const shot = Date.UTC(2026, 11, 19, 3, 42);
    await api.askPhotoAddress(waiting.id, { ...ask, takenAt: shot });
    await api.deliver(waiting.id, {
      version: await versionAt(api, DEMO_TODAY, waiting.id),
    });

    expect((await api.getDeliveryPhoto(waiting.id)).photos[0].taken).toEqual({
      by: waiting.driver.name,
      at: shot,
      source: 'file',
    });
  });

  it('A photo is read back with how it was made, and an ask with a place out of range is a 400', async () => {
    const api = fake('', tung);
    const place = { lat: 10.7769, lng: 106.7009, accuracy: 18.5, at: 1 };
    expect(
      await status(
        api.askPhotoAddress(waiting.id, { ...ask, source: 'camera', place: { ...place, lat: 91 } }),
      ),
    ).toBe(400);
    // the place in words rides beside a place only
    expect(await status(api.askPhotoAddress(waiting.id, { ...ask, placeWords: 'a street' }))).toBe(
      400,
    );
    await api.askPhotoAddress(waiting.id, {
      ...ask,
      source: 'camera',
      place,
      placeWords: 'a street',
    });
    await api.deliver(waiting.id, {
      version: await versionAt(api, DEMO_TODAY, waiting.id),
    });

    const read = await api.getDeliveryPhoto(waiting.id);
    expect(read.photos[0].taken?.source).toBe('camera');
    expect(read.photos[0].taken?.place).toStrictEqual({ lat: 10.7769, lng: 106.7009 });
    expect(JSON.stringify(read)).not.toContain('a street');
  });

  it('answer a cue’s 403, 409 or 503 once; `deliver:409` has the office cancel the request first, so the driver meets it cancelled', async () => {
    const calls: Record<string, (api: ReturnType<typeof fake>) => Promise<unknown>> = {
      askPhotoAddress: (api) => api.askPhotoAddress(waiting.id, ask),
      putPhoto: (api) => sendPhoto(api, waiting.id),
      getDeliveryPhoto: (api) =>
        api.getDeliveryPhoto(
          DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'delivered')!.id,
        ),
    };
    for (const [name, call] of Object.entries(calls)) {
      for (const code of [403, 503]) {
        const cued = fake(`${name}:${code}`, tung);
        expect(await status(call(cued)), `${name} ${code}`).toBe(code);
        expect(await status(call(cued)), `${name} again`).toBe('answered');
      }
    }
    expect(
      await status(
        fake('deliver:503', tung).deliver(waiting.id, {
          version: await versionAt(fake('deliver:503', tung), DEMO_TODAY, waiting.id),
        }),
      ),
    ).toBe(503);
    expect(
      await status(
        fake('deliver:403', tung).deliver(waiting.id, {
          version: await versionAt(fake('deliver:403', tung), DEMO_TODAY, waiting.id),
        }),
      ),
    ).toBe(403);

    const api = fake('deliver:409', tung);
    const answer = await api.deliver(waiting.id, {
      version: await versionAt(api, DEMO_TODAY, waiting.id),
    });
    expect(answer).toMatchObject({
      kind: 'conflict',
      current: { record: { state: 'cancelled' } },
    });
    // the driver's list no longer holds it
    expect((await mineOn(api, DEMO_TODAY)).some((one) => one.id === waiting.id)).toBe(false);
    expect((await deliveryAt(api, DEMO_TODAY, waiting.id)).record.state).toBe('cancelled');
  });

  it('The data set holds a QR code for the driver, which signs them in once', async () => {
    const api = fake('', { client: 'fake.session' });
    const tungPerson = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;

    expect((await api.signInQr(tungPerson.id, DEMO_DRIVER_QR_SECRET)).user.name).toBe(
      tungPerson.name,
    );
    expect(await status(api.signInQr(tungPerson.id, DEMO_DRIVER_QR_SECRET))).toBe(401);
  });
});

describe('the fake Api’s days settled', () => {
  const as = (code: string) => ({
    client: `fake.session.${DEMO_EMPLOYEES.find((one) => one.code === code)!.id}`,
  });
  const office = as('EMP-0001');
  const tung = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
  const nam = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0006')!;
  const YESTERDAY = addDays(DEMO_TODAY, -1);
  /** The close a page makes of a driver's day as the fake now holds it. */
  const askFor = async (api: ReturnType<typeof fake>, driverId: string, handedIn: number) => {
    const day = driverDay(await requestsOn(api, DEMO_TODAY), driverId);
    // the page draws a cash box only for a day with money to collect
    return closeRequestFor(day, day.collects ? handedIn : undefined);
  };

  it('The fake’s move of a waiting request’s day answers as the BFF does: the day changes in place, its order reads it, the log says before and after; a day outside what a send allows, a day closed for its driver and a request that no longer waits are refused', async () => {
    const held = { client: office.client };
    const api = fake('', held);
    const TOMORROW = addDays(DEMO_TODAY, 1);
    const drivers = await driversIn(api);
    const sentOn = async (day: string) => {
      const draft = await firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId: DEMO_CUSTOMERS[0].id,
          lines: [{ productId: DEMO_PRODUCTS[1].id, quantity: 2 }],
          extra: {},
        }),
      );
      const sent = await confirmThenSend(api, draft.record.id, {
        id: deliveryId(),
        version: draft.v,
        driverId: drivers[0].id,
        day,
      });
      if (sent.kind !== 'done' || !sent.doc.request) throw new Error('the order was sent');
      return { order: sent.doc, request: sent.doc.request };
    };
    const one = await sentOn(DEMO_TODAY);
    const { id } = one.request.record;
    const { v } = one.request;

    // the day changes in place over the version, the order reads the request's day
    const moved = await api.moveDelivery(id, { version: v, day: TOMORROW });
    expect(moved).toMatchObject({
      kind: 'done',
      doc: { record: { id, day: TOMORROW, state: 'waiting' }, order: null },
    });
    expect((await deliveryAt(api, DEMO_TODAY, id)).record.day).toBe(TOMORROW);
    // pressed again over the version it read, it is the same answer; another day over it is a conflict
    expect(await api.moveDelivery(id, { version: v, day: TOMORROW })).toMatchObject({
      kind: 'done',
      doc: { record: { day: TOMORROW } },
    });
    expect(await api.moveDelivery(id, { version: v, day: DEMO_TODAY })).toMatchObject({
      kind: 'conflict',
      current: { record: { day: TOMORROW } },
    });
    // a day before the order's, one too far from the day it was made, a driver's closed day
    const now = () => versionAt(api, DEMO_TODAY, id);
    expect(
      await status(api.moveDelivery(id, { version: await now(), day: addDays(DEMO_TODAY, -1) })),
    ).toBe(400);
    expect(
      await status(api.moveDelivery(id, { version: await now(), day: addDays(DEMO_TODAY, 61) })),
    ).toBe(400);
    // a driver may not move it; delivered, it writes the last day into its order's link
    held.client = as('EMP-0005').client;
    expect(await status(api.moveDelivery(id, { version: await now(), day: DEMO_TODAY }))).toBe(403);
    const address = await api.askPhotoAddress(id, photoAddressRequestOf(DEMO_WALK_PROOF));
    if (address.kind !== 'address') throw new Error('the address was asked for');
    await api.putPhoto(address.url, DEMO_WALK_PROOF);
    await api.deliver(id, { version: await now() });
    held.client = office.client;
    expect((await orderAt(api, DEMO_TODAY, one.order.record.id)).record).toMatchObject({
      state: 'fulfilled',
      request: { day: TOMORROW },
    });
    await sentOn(TOMORROW);
    const askClose = closeRequestFor(driverDay(await requestsOn(api, TOMORROW), drivers[0].id), 0);
    expect((await api.closeDay(TOMORROW, drivers[0].id, askClose)).kind).toBe('closed');
    const later = await sentOn(DEMO_TODAY);
    await expect(
      api.moveDelivery(later.request.record.id, { version: later.request.v, day: TOMORROW }),
    ).rejects.toMatchObject({ status: 400, detail: DAY_CLOSED });
    // a request that no longer waits is shown as it is now
    const laterId = later.request.record.id;
    expect((await api.cancelDelivery(laterId, { version: later.request.v })).kind).toBe('done');
    expect(
      await api.moveDelivery(laterId, {
        version: await versionAt(api, DEMO_TODAY, laterId),
        day: DEMO_TODAY,
      }),
    ).toMatchObject({ kind: 'conflict', current: { record: { state: 'cancelled' } } });
  });

  it('The fake keeps a delivery’s memo for its driver as the BFF does: written at the give, changed, taken off, the same one writing nothing', async () => {
    const api = fake('', { client: 'fake.session' });
    const [customer] = await recordsIn(api, 'customers');
    const [product] = await recordsIn(api, 'products');
    const draft = await api.createOrder({
      id: newFiledId('orders', DEMO_TODAY, newId()),
      customerId: customer.id,
      lines: [{ productId: product.id, quantity: 1 }],
      note: 'Đơn gấp',
      extra: {},
    });
    if (draft.kind !== 'done') throw new Error('the order was made');
    const confirmed = await api.confirmOrder(draft.doc.record.id, { version: draft.doc.v });
    if (confirmed.kind !== 'done') throw new Error('the order was confirmed');
    const sent = await api.sendOrder(draft.doc.record.id, {
      id: newFiledId('deliveries', DEMO_TODAY, newId()),
      version: confirmed.doc.v,
      driverId: tung.id,
      day: DEMO_TODAY,
      driverNote: 'Đi cổng sau',
    });
    if (sent.kind !== 'done' || !sent.doc.request) throw new Error('the order was sent');
    const { id } = sent.doc.request.record;
    const { v } = sent.doc.request;
    expect(sent.doc.request.record).toMatchObject({ note: 'Đơn gấp', driverNote: 'Đi cổng sau' });

    const changed = await api.setDriverNote(id, { version: v, driverNote: ' Gọi trước ' });
    expect(changed).toMatchObject({ kind: 'done', doc: { record: { driverNote: 'Gọi trước' } } });
    // the same memo, over the version read before, is answered as it stands; another is a conflict
    const now = await versionAt(api, DEMO_TODAY, id);
    expect(await api.setDriverNote(id, { version: v, driverNote: 'Gọi trước' })).toMatchObject({
      kind: 'done',
      doc: { v: now },
    });
    expect(await api.setDriverNote(id, { version: v, driverNote: 'Khác' })).toMatchObject({
      kind: 'conflict',
    });
    const off = await api.setDriverNote(id, { version: now, driverNote: '' });
    if (off.kind !== 'done') throw new Error('the memo was taken off');
    expect(off.doc.record).not.toHaveProperty('driverNote');
    expect(off.doc.record.note).toBe('Đơn gấp');
    expect(off.doc.record).not.toHaveProperty('corrected');
    expect(
      await status(
        api.setDriverNote(id, { version: off.doc.v, driverNote: 'a'.repeat(NOTE_MAX + 1) }),
      ),
    ).toBe(400);
    const { lines } = await api.orderHistory(draft.doc.record.id);
    expect(lines.filter((line) => line.action === 'delivery.driverNote')).toHaveLength(2);
    // one that no longer waits is shown as it is now
    const cancelled = await api.cancelDelivery(id, { version: off.doc.v });
    expect(cancelled.kind).toBe('done');
    expect(
      await api.setDriverNote(id, {
        version: await versionAt(api, DEMO_TODAY, id),
        driverNote: 'Khác',
      }),
    ).toMatchObject({ kind: 'conflict', current: { record: { state: 'cancelled' } } });
    // a cue of 409 answers the delivery as it stands, once
    const cued = fake('setDriverNote:409', { client: 'fake.session' });
    const waiting = (await requestsOn(cued, DEMO_TODAY)).find((one) => one.state === 'waiting')!;
    expect(
      await cued.setDriverNote(waiting.id, {
        version: await versionAt(cued, DEMO_TODAY, waiting.id),
        driverNote: 'Khác',
      }),
    ).toMatchObject({ kind: 'conflict', current: { record: { id: waiting.id } } });
  });

  it('The fake keeps a waiting delivery’s pin as the BFF does: the office pins it, the same again writing nothing', async () => {
    const held = { client: 'fake.session' };
    const api = fake('', held);
    const waiting = (await requestsOn(api, DEMO_TODAY)).filter((one) => one.state === 'waiting');
    const mine = waiting.find((one) => one.driver.id === tung.id)!;
    const theirs = waiting.find((one) => one.driver.id !== tung.id)!;
    const at = (id: string) => versionAt(api, DEMO_TODAY, id);
    const before = await at(mine.id);
    const point = { lat: 10.86, lng: 106.63 };

    held.client = `fake.session.${tung.id}`;
    expect(await status(api.setPoint(mine.id, { version: before, point }))).toBe(403);
    held.client = 'fake.session';

    const pinned = await api.setPoint(mine.id, { version: before, point });
    if (pinned.kind !== 'done') throw new Error('the note was pinned');
    expect(pinned.doc.record.customer.extra).toMatchObject(point);
    expect(await api.setPoint(mine.id, { version: before, point })).toMatchObject({
      kind: 'done',
      doc: { v: pinned.doc.v },
    });
    expect(
      await status(api.setPoint(mine.id, { version: pinned.doc.v, point: { lat: 91, lng: 0 } })),
    ).toBe(400);

    await api.cancelDelivery(mine.id, { version: pinned.doc.v });
    expect(await api.setPoint(mine.id, { version: await at(mine.id), point })).toMatchObject({
      kind: 'conflict',
      current: { record: { state: 'cancelled' } },
    });
    const cued = fake('setPoint:409', { client: 'fake.session' });
    const version = await versionAt(cued, DEMO_TODAY, theirs.id);
    expect(await cued.setPoint(theirs.id, { version, point })).toMatchObject({
      kind: 'conflict',
      current: { record: { id: theirs.id } },
    });
  });

  it('The fake keeps the drivers’ stored orders as the BFF does: a day put in an order over the one seen, by whoever holds both rights alone', async () => {
    const who = { client: 'fake.session' };
    const api = fake('', who);
    const held = await api.getConfig();
    const stored = async () => {
      const copy = await api.roundsCopy('');
      if (!copy.changed) throw new Error('no version was sent');
      return copy.data.records.map(({ record }) => record);
    };
    const waiting = (await requestsOn(api, DEMO_TODAY)).filter(
      (one) => one.state === 'waiting' && one.driver.id === tung.id,
    );
    const asked = { driver: tung.id, stops: waiting.map(({ id }) => id), seen: null };
    expect(await stored()).toEqual([]);
    // no shop's place, no order
    expect(await status(api.orderRound(DEMO_TODAY, asked))).toBe(400);
    await api.saveConfig(
      { ...held.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
      held.version,
    );

    expect(await api.orderRound(DEMO_TODAY, asked)).toEqual({ kind: 'done' });
    const day = (await stored()).find((one) => one.id === tung.id)!.days[0];
    expect(day.stops).toEqual(asked.stops);
    const turned = { driver: tung.id, stops: [] };
    expect(await api.orderRound(DEMO_TODAY, { ...turned, seen: null })).toEqual({
      kind: 'conflict',
    });
    expect(await api.orderRound(DEMO_TODAY, { ...turned, seen: day.at })).toEqual({ kind: 'done' });

    // a driver who holds the right and does not see every note is refused their own day, and so is one who sees and may not
    const grant = async (permissions: Record<string, boolean>) => {
      who.client = 'fake.session';
      const { version, employee } = await personOf(api, tung.id);
      await api.saveEmployee(tung.id, {
        version,
        name: employee.name,
        extra: {},
        permissions: { ...employee.permissions, ...permissions },
      });
      who.client = `fake.session.${tung.id}`;
    };
    for (const rights of [
      { 'deliveries.canArrange': true, 'deliveries.canView': false },
      { 'deliveries.canArrange': false, 'deliveries.canView': true },
    ]) {
      await grant(rights);
      expect(await status(api.orderRound(DEMO_TODAY, asked))).toBe(403);
    }
    who.client = 'fake.session';
    expect(await status(api.orderRound('2020-01-01', asked))).toBe(400);
    expect(await status(api.orderRound(DEMO_TODAY, { ...turned, seen: 'x' as never }))).toBe(400);
    const cued = fake('orderRound:409', { client: 'fake.session' });
    expect(await cued.orderRound(DEMO_TODAY, { ...turned, seen: null })).toEqual({
      kind: 'conflict',
    });
  });

  it('The fake’s histories carry the ids the BFF’s do: who did the act and the driver given, and none for the owner with no person', async () => {
    const lan = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0001')!;
    const [customer] = await recordsIn(fake('', { client: 'fake.session' }), 'customers');
    const [product] = await recordsIn(fake('', { client: 'fake.session' }), 'products');
    for (const [client, byId] of [
      [`fake.session.${lan.id}`, lan.id],
      ['fake.session', undefined],
    ] as const) {
      const api = fake('', { client });
      const draft = await api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: customer.id,
        lines: [{ productId: product.id, quantity: 1 }],
        extra: {},
      });
      if (draft.kind !== 'done') throw new Error('the order was made');
      const confirmed = await api.confirmOrder(draft.doc.record.id, { version: draft.doc.v });
      if (confirmed.kind !== 'done') throw new Error('the order was confirmed');
      await api.sendOrder(draft.doc.record.id, {
        id: newFiledId('deliveries', DEMO_TODAY, newId()),
        version: confirmed.doc.v,
        driverId: tung.id,
        day: DEMO_TODAY,
      });
      const { lines } = await api.orderHistory(draft.doc.record.id);
      expect(lines.map((line) => line.byId)).toEqual(lines.map(() => byId));
      expect(lines.find((line) => line.action === 'order.send')?.toId).toBe(tung.id);
      // a person changes their own password, the owner sets somebody's: an act done to a person, each
      const done = byId ?? tung.id;
      if (byId) await api.changePassword('old', 'Valid-pass-1!');
      else await api.setPassword(done, null);
      const [newest] = (await api.personHistory(done)).lines;
      expect(newest?.byId).toBe(byId);
    }
  });

  it('The fake leaves a driver what payments by hand did not take, as the BFF does: at the payment, the next give and a correction, and at the close', async () => {
    const api = fake('', { client: 'fake.session' });
    const mine = (await requestsOn(api, DEMO_TODAY)).filter((one) => one.driver.id === tung.id);
    const done = mine.find((one) => one.state === 'delivered')!;
    // an order of its own, given today: the data set's waiting ones are paid by hand
    const [customer] = await recordsIn(api, 'customers');
    const [product] = await recordsIn(api, 'products');
    const draft = await api.createOrder({
      id: newFiledId('orders', DEMO_TODAY, newId()),
      customerId: customer.id,
      lines: [{ productId: product.id, quantity: 20 }],
      extra: {},
    });
    if (draft.kind !== 'done') throw new Error('the order was made');
    const sent = await confirmThenSend(api, draft.doc.record.id, {
      id: deliveryId(),
      version: draft.doc.v,
      driverId: tung.id,
      day: DEMO_TODAY,
    });
    if (sent.kind !== 'done') throw new Error('the order was given');
    const next = sent.doc.request!.record;
    const pay = (note: typeof done, amount: number, id = newId()) =>
      api.recordPayment(note.order.id, { id, amount, day: DEMO_TODAY, method: 'transfer' });
    const noteNow = async (id: string) => (await deliveryAt(api, DEMO_TODAY, id)).record;

    const held = newId();
    await pay(next, next.total! - 1000, held);
    expect(await noteNow(next.id)).toMatchObject({ collect: 1000 });
    // a correction works the figure out again from the new total
    const order = await orderAt(api, next.order.day, next.order.id);
    const lines = order.record.lines.map(({ productId, quantity }) => ({ productId, quantity }));
    lines[0].quantity += 1;
    const corrected = await api.correctOrder(next.order.id, { version: order.v, lines });
    expect(corrected.kind).toBe('done');
    const after = await noteNow(next.id);
    expect(after.collect).toBe(after.total! - (next.total! - 1000));
    // cancelled, what was taken lowers the next delivery
    const version = await versionAt(api, DEMO_TODAY, next.id);
    await api.cancelDelivery(next.id, { version });
    const freed = await orderAt(api, next.order.day, next.order.id);
    const again = deliveryId();
    await api.sendOrder(next.order.id, {
      id: again,
      version: freed.v,
      driverId: tung.id,
      day: DEMO_TODAY,
    });
    expect((await noteNow(again)).collect).toBe(after.collect);
    await api.cancelPayment(next.order.id, held, {});
    expect(await noteNow(again)).not.toHaveProperty('collect');

    // the delivered note paid in part: the close asks for and records the rest
    const before = await askFor(api, tung.id, 0);
    const part = newId();
    await pay(done, 400_000, part);
    expect(await api.closeDay(DEMO_TODAY, tung.id, before)).toEqual({ kind: 'moved' });
    const ask = await askFor(api, tung.id, 0);
    expect(ask.shown).toBe(before.shown! - 400_000);
    const closed = await api.closeDay(DEMO_TODAY, tung.id, ask);
    expect(closed).toMatchObject({ reconciliation: { toCollect: ask.shown } });
    expect(closed.kind === 'closed' && closed.reconciliation.requests[0].collect).toBe(
      done.total! - 400_000,
    );
    expect(await api.closeDay(DEMO_TODAY, tung.id, ask)).toEqual(closed);
    const { payments } = (await orderAt(api, done.order.day, done.order.id)).record;
    expect(payments?.map((one) => one.amount)).toEqual([400_000, done.total! - 400_000]);
    // cancelled after the close: the closed note keeps its figure
    await api.cancelPayment(done.order.id, part, {});
    expect((await noteNow(done.id)).collect).toBe(done.total! - 400_000);
  });

  it('The fake’s two calls answer as the BFF does: a day’s closed days by driver code, and a close that cancels what waits, frees its orders, and writes the closed day once, as the person or the root who closed it', async () => {
    const api = fake('', office);

    const past = await closedOn(api, YESTERDAY);
    expect(past.map((one) => [one.driver.code, one.difference])).toEqual([['EMP-0006', -20_000]]);
    expect(await closedOn(api, DEMO_TODAY)).toEqual([]);
    // two drivers closed on one day come in code order
    expect((await closedOn(api, addDays(DEMO_TODAY, -6))).map((one) => one.driver.code)).toEqual([
      'EMP-0005',
      'EMP-0006',
    ]);
    const waiting = (await requestsOn(api, DEMO_TODAY)).find(
      (one) => one.driver.id === tung.id && one.state === 'waiting',
    )!;

    const ask = await askFor(api, tung.id, 47_380_000);
    const closed = await api.closeDay(DEMO_TODAY, tung.id, ask);

    expect(closed).toMatchObject({
      kind: 'closed',
      reconciliation: {
        day: DEMO_TODAY,
        toCollect: 47_400_000,
        handedIn: 47_380_000,
        difference: -20_000,
        closedBy: { code: 'EMP-0001' },
        cancelled: [waiting.id],
      },
    });
    // each delivered note's total is recorded as a cash payment on its order, once
    const delivered = (await requestsOn(api, DEMO_TODAY)).filter(
      (one) => one.driver.id === tung.id && one.state === 'delivered',
    );
    expect(delivered.length).toBeGreaterThan(0);
    for (const note of delivered) {
      const { payments } = (await orderAt(api, note.order.day, note.order.id)).record;
      expect(payments?.filter(({ from }) => from?.id === note.id)).toMatchObject([
        { amount: note.total, method: 'cash', day: DEMO_TODAY, by: { code: 'EMP-0001' } },
      ]);
    }
    // the request that waited is cancelled over its tag, its order freed to be sent again
    expect((await deliveryAt(api, DEMO_TODAY, waiting.id)).record.state).toBe('cancelled');
    expect((await orderAt(api, waiting.order.day, waiting.order.id)).record.request).toBeNull();
    expect((await closedOn(api, DEMO_TODAY)).map((one) => one.driver.code)).toEqual(['EMP-0005']);
    // pressed again after its answer was lost, the close is the day as it was closed, and writes nothing
    const { version } = await api.deliveriesCopy(DEMO_TODAY, '');
    expect(await api.closeDay(DEMO_TODAY, tung.id, ask)).toEqual(closed);
    expect((await api.deliveriesCopy(DEMO_TODAY, '')).version).toBe(version);
    // closed once: a close with other cash closes nothing
    expect(await api.closeDay(DEMO_TODAY, tung.id, await askFor(api, tung.id, 47_400_000))).toEqual(
      {
        kind: 'moved',
      },
    );
    // the root closes without a person: its sign-in name stands in
    const root = fake('', { client: 'fake.session' });
    const byRoot = await root.closeDay(DEMO_TODAY, nam.id, await askFor(root, nam.id, 0));
    expect(byRoot).toMatchObject({
      kind: 'closed',
      reconciliation: { closedBy: { id: null, code: null, name: DEMO_ROOT_NAME } },
    });
    // a day with nothing delivered has no money: no sum, no cash, no difference
    expect(byRoot.kind === 'closed' && byRoot.reconciliation).not.toHaveProperty('toCollect');
  });

  it('words-details#13: a close enters the cancel of each request it made, as the order’s history reads it: by the closer, marked, once, and the closer’s own page keeps the close’s line alone', async () => {
    const api = fake('', office);
    const drafts = DEMO_ORDERS.filter((one) => one.state === 'draft').slice(0, 2);
    const sent = [];
    for (const draft of drafts) {
      const confirmed = await confirmThenSend(api, draft.id, {
        id: deliveryId(),
        version: (await orderAt(api, draft.day, draft.id)).v,
        driverId: nam.id,
        day: DEMO_TODAY,
      });
      if (confirmed.kind !== 'done') throw new Error('the draft is confirmed');
      sent.push(draft);
    }
    const ask = await askFor(api, nam.id, 0);

    expect((await api.closeDay(DEMO_TODAY, nam.id, ask)).kind).toBe('closed');
    // pressed again it writes nothing more
    expect((await api.closeDay(DEMO_TODAY, nam.id, ask)).kind).toBe('closed');

    for (const draft of sent) {
      const { lines } = await api.orderHistory(draft.id);
      const cancels = lines.filter((line) => line.action === 'delivery.cancel');
      expect(cancels).toHaveLength(1);
      expect(cancels[0]).toMatchObject({ byClose: true, by: DEMO_EMPLOYEES[0].name });
    }
    const mine = (await api.personHistoryBy(DEMO_EMPLOYEES[0].id)).lines.map((line) => line.action);
    expect(mine.filter((action) => action === 'reconciliation.close')).toHaveLength(1);
    expect(mine).not.toContain('delivery.cancel');
  });

  it('words-details#11: a close that frees an order standing at a step of its own enters the rule that moved it with that order’s cancel alone: the order’s history has the rule’s line and the close’s, and the other order of the day neither’s', async () => {
    const api = createFakeApi({
      device: { authId: () => office.client, operatorAuthId: () => null },
      cue: null,
      line: DEMO_PREPARED_LINE,
    });
    const [first, second] = DEMO_ORDERS.filter((one) => one.state === 'draft').slice(0, 2);
    for (const draft of [first, second]) {
      const confirmed = await confirmThenSend(api, draft.id, {
        id: deliveryId(),
        version: (await orderAt(api, draft.day, draft.id)).v,
        driverId: nam.id,
        day: DEMO_TODAY,
      });
      if (confirmed.kind !== 'done') throw new Error('the draft is confirmed');
    }
    // the first order's goods have left when its driver's day is closed
    const note = (await orderAt(api, first.day, first.id)).record.request!.id;
    const moved = await api.moveDeliveryStatus(note, {
      version: await versionAt(api, DEMO_TODAY, note),
      status: 'left',
    });
    expect(moved.kind).toBe('done');

    expect((await api.closeDay(DEMO_TODAY, nam.id, await askFor(api, nam.id, 0))).kind).toBe(
      'closed',
    );

    const linesOf = async (id: string) => (await api.orderHistory(id)).lines;
    const mine = await linesOf(first.id);
    expect(mine.filter((line) => line.byClose)).toHaveLength(1);
    expect(mine.filter((line) => line.ruled)).toMatchObject([
      {
        action: 'delivery.cancel',
        ruled: { status: 'confirmed', rule: 'cancelled-frees', kind: 'order' },
      },
      { action: 'delivery.status', ruled: { status: 'left', rule: 'on-its-way', kind: 'order' } },
    ]);
    const other = await linesOf(second.id);
    expect(other.filter((line) => line.byClose)).toHaveLength(1);
    expect(other.filter((line) => line.ruled)).toEqual([]);
  });

  it('Anyone who may not change delivery requests is refused the close; a driver with no request that day is a 404, and cash that is no whole đồng a 400', async () => {
    const request = { delivered: [], waiting: [], handedIn: 0 };
    const warehouse = fake('', as('EMP-0004'));

    // the warehouse sees the closed days and may not close one
    expect(await status(warehouse.closeDay(DEMO_TODAY, tung.id, request))).toBe(403);
    const api = fake('', office);
    expect(await status(api.closeDay(DEMO_TODAY, DEMO_EMPLOYEES[0].id, request))).toBe(404);
    expect(await status(api.closeDay(addDays(DEMO_TODAY, 1), tung.id, request))).toBe(404);
    for (const handedIn of [-1, 0.5, TOTAL_MAX + 1]) {
      expect(await status(api.closeDay(DEMO_TODAY, tung.id, { ...request, handedIn }))).toBe(400);
    }
    // the cash is asked of a day with money to collect
    const noCash = await askFor(api, tung.id, 0);
    expect(
      await status(api.closeDay(DEMO_TODAY, tung.id, { ...noCash, handedIn: undefined })),
    ).toBe(400);
  });

  it('A close that names another set of requests than the day holds closes nothing and cancels nothing', async () => {
    const api = fake('', office);
    const ask = await askFor(api, tung.id, 5);

    for (const wrong of [
      { ...ask, delivered: [] },
      { ...ask, waiting: [] },
      { ...ask, delivered: [...ask.delivered, ask.waiting[0]] },
    ]) {
      expect(await api.closeDay(DEMO_TODAY, tung.id, wrong)).toEqual({ kind: 'moved' });
    }
    expect(await closedOn(api, DEMO_TODAY)).toEqual([]);
    expect(
      (await requestsOn(api, DEMO_TODAY)).filter(
        (one) => one.driver.id === tung.id && one.state === 'waiting',
      ),
    ).toHaveLength(1);
  });

  it('A day past the most a day can hold cannot be closed: a 400, and nothing is cancelled', async () => {
    let who = office.client;
    const api = createFakeApi({
      device: { authId: () => who, operatorAuthId: () => null },
      cue: null,
    });
    const products = await recordsIn(api, 'products');
    const customer = (await recordsIn(api, 'customers'))[0];
    const lines = products.map((one) => ({ productId: one.id, quantity: 100_000 }));
    // the most an order of the data set's products comes to, delivered over and over
    for (let count = 0; count < 500; count += 1) {
      who = office.client;
      const made = await firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId: customer.id,
          lines,
          extra: {},
        }),
      );
      const sent = await confirmThenSend(api, made.record.id, {
        id: deliveryId(),
        version: made.v,
        driverId: nam.id,
        day: DEMO_TODAY,
      });
      const request = sent.kind === 'done' ? sent.doc.record.request! : null;
      who = as('EMP-0006').client;
      await api.askPhotoAddress(request!.id, photoAddressRequestOf(DEMO_WALK_PROOF));
      await api.deliver(request!.id, {
        version: await versionAt(api, DEMO_TODAY, request!.id),
      });
    }
    who = office.client;

    expect(await status(api.closeDay(DEMO_TODAY, nam.id, await askFor(api, nam.id, 0)))).toBe(400);
    // the two waiting requests it had are delivered or still waiting, but none cancelled by the refusal
    expect(await closedOn(api, DEMO_TODAY)).toEqual([]);
  }, 30_000);

  it('A driver whose day is closed is sent nothing more for it, and the driver’s phone no longer lists the requests the close cancelled', async () => {
    let who = office.client;
    const api = createFakeApi({
      device: { authId: () => who, operatorAuthId: () => null },
      cue: null,
    });
    const draft = DEMO_ORDERS.find((one) => one.state === 'draft' && one.day === DEMO_TODAY)!;
    const { v: version } = await orderAt(api, draft.day, draft.id);
    const send = { id: deliveryId(), version, driverId: tung.id, day: DEMO_TODAY };
    who = as('EMP-0005').client;
    expect((await mineOn(api, DEMO_TODAY)).map((one) => one.state)).toEqual([
      'waiting',
      'delivered',
    ]);
    who = office.client;
    await api.closeDay(DEMO_TODAY, tung.id, await askFor(api, tung.id, 47_400_000));

    // confirm refuses the closed driver and day, and still sends another day
    expect(await status(confirmThenSend(api, draft.id, send))).toBe(400);
    expect(
      await status(confirmThenSend(api, draft.id, { ...send, day: addDays(DEMO_TODAY, 1) })),
    ).toBe('answered');
    who = as('EMP-0005').client;
    expect((await mineOn(api, DEMO_TODAY)).map((one) => one.state)).toEqual(['delivered']);
  });

  it('The close answers a cue’s 403, 409 or 503 once, and `closeDay:409` has the driver deliver the waiting request first, as the full run does', async () => {
    for (const code of [403, 503]) {
      const cued = fake(`closeDay:${code}`, office);
      const call = async () =>
        await cued.closeDay(DEMO_TODAY, tung.id, await askFor(cued, tung.id, 5));
      expect(await status(call()), `${code}`).toBe(code);
      expect(await status(call()), `${code} again`).toBe('answered');
    }
    const api = fake('closeDay:409', office);
    const ask = await askFor(api, tung.id, 5);

    expect(await api.closeDay(DEMO_TODAY, tung.id, ask)).toEqual({ kind: 'moved' });
    // nothing is closed, the waiting request is delivered, its order fulfilled and its photo held
    expect(await closedOn(api, DEMO_TODAY)).toEqual([]);
    const now = driverDay(await requestsOn(api, DEMO_TODAY), tung.id);
    expect(now.waiting).toEqual([]);
    expect(now.delivered).toHaveLength(2);
    expect((await api.getDeliveryPhoto(ask.waiting[0])).photos[0].url).toBe(DEMO_WALK_PROOF);
    const freed = now.delivered.find((one) => one.id === ask.waiting[0])!;
    expect((await orderAt(api, freed.order.day, freed.order.id)).record.state).toBe('fulfilled');
    // the cue came once: the same close, over the new set, goes through
    expect((await api.closeDay(DEMO_TODAY, tung.id, closeRequestFor(now, 51_180_000))).kind).toBe(
      'closed',
    );
  });
});

describe('a client’s staff setup in the fake', () => {
  const withStorage = (cue = '', held = { operator: 'fake.operator', client: 'fake.session' }) => {
    const storage = memory();
    return createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => held.operator },
      cue: parseCue(cue || null),
      storage,
    });
  };
  const unit = (name: string, id?: string) => ({
    ...(id ? { id } : {}),
    name,
    permissions: {},
    extra: {},
  });

  it('reads the demo company’s own setup with the working people in each unit as counts, and saves it as the root’s save does: ids minted, a stranded unit a 400, an old version a conflict', async () => {
    const api = withStorage();

    const read = await api.getClientStaffSetup(DEMO_CODE);

    const own = await api.getStaffSetup();
    expect({ setup: read.setup, version: read.version }).toEqual(own);
    const working = DEMO_EMPLOYEES.filter((person) => !person.archived);
    const held = working.filter((person) => person.department).length;
    expect(Object.values(read.people.departments).reduce((a, b) => a + b, 0)).toBe(held);
    const [first] = read.setup.departments;
    expect(read.people.departments[first.id]).toBe(
      working.filter((person) => person.department?.id === first.id).length,
    );
    const stranded = await status(
      api.setClientStaffSetup(DEMO_CODE, { ...read.setup, departments: [] }, read.version),
    );
    expect(stranded).toBe(400);
    const saved = await api.setClientStaffSetup(
      DEMO_CODE,
      { ...read.setup, departments: [...read.setup.departments, unit('Night shift')] },
      read.version,
    );
    expect(
      idSchema.safeParse(saved.kind === 'saved' && saved.doc.setup.departments.at(-1)?.id).success,
    ).toBe(true);
    expect(saved.kind === 'saved' && saved.doc.version).not.toBe(read.version);
    expect(saved.kind === 'saved' && saved.doc.people).toEqual(read.people);
    expect((await api.getStaffSetup()).setup.departments).toHaveLength(
      read.setup.departments.length + 1,
    );
    expect(await api.setClientStaffSetup(DEMO_CODE, read.setup, read.version)).toEqual({
      kind: 'conflict',
    });
  });

  it('holds another client’s setup apart, empty with no version until a save, for the tab’s life', async () => {
    const api = withStorage();

    const empty = await api.getClientStaffSetup('hoa-sen');
    expect(empty).toEqual({
      setup: {
        departments: [],
        positions: [],
        extra: {},
        fields: { ...NO_FIELDS, email: true, qr: true, passkey: true },
      },
      version: '',
      people: { departments: {}, positions: {} },
      stepsSet: false,
    });
    const saved = await api.setClientStaffSetup(
      'hoa-sen',
      { ...empty.setup, departments: [unit('Sales')] },
      '',
    );
    expect(saved.kind === 'saved' && saved.doc.version).toBe('o1');
    expect((await api.getClientStaffSetup('hoa-sen')).setup.departments).toHaveLength(1);
    expect(
      (await api.getClientStaffSetup(DEMO_CODE)).setup.departments.map((d) => d.name),
    ).not.toContain('Sales');
    const again = await api.setClientStaffSetup('hoa-sen', empty.setup, 'o1');
    expect(again.kind === 'saved' && again.doc.setup.departments).toEqual([]);
    expect(again.kind === 'saved' && again.doc.version).toBe('o2');
    expect(await api.setClientStaffSetup('hoa-sen', empty.setup, '')).toEqual({ kind: 'conflict' });
  });

  it('refuses as the BFF does (401 without the operator, 404 for an unknown client) and answers its cue once', async () => {
    const noOperator = withStorage('', { operator: null as unknown as string, client: 'x' });
    const api = withStorage();

    expect(await status(noOperator.getClientStaffSetup(DEMO_CODE))).toBe(401);
    expect(
      await status(
        noOperator.setClientStaffSetup(
          DEMO_CODE,
          { departments: [], positions: [], extra: {} },
          '',
        ),
      ),
    ).toBe(401);
    expect(await status(api.getClientStaffSetup('nobody'))).toBe(404);
    expect(
      await status(withStorage('getClientStaffSetup:503').getClientStaffSetup('hoa-sen')),
    ).toBe(503);
    const stale = await withStorage('setClientStaffSetup:409').setClientStaffSetup(
      'hoa-sen',
      { departments: [], positions: [], extra: {} },
      '',
    );
    expect(stale).toEqual({ kind: 'conflict' });
  });
});

describe('the fake refuses the company a change to a group credo does not show it, as the BFF does', () => {
  const hide = async (
    api: ReturnType<typeof fake>,
    shown: {
      branding: boolean;
      languages: boolean;
      staff: boolean;
      customers?: boolean;
      orders?: boolean;
      deliveries?: boolean;
      reconcile?: boolean;
      products?: boolean;
      prices?: boolean;
      stock?: boolean;
      flow?: boolean;
    },
  ) => {
    const now = await api.getSettingsShown(DEMO_CODE);
    const saved = await api.setSettingsShown(DEMO_CODE, { shown, version: now.version });
    expect(saved.kind).toBe('saved');
  };

  it('refuses a changed field of a hidden group, 403, and passes the same save with it as stored', async () => {
    const api = fake('', BOTH);
    await hide(api, { branding: false, languages: true, staff: true });
    const read = await api.getConfig();

    expect(await status(api.saveConfig({ ...read.config, name: 'Renamed' }, read.version))).toBe(
      403,
    );
    expect((await api.getConfig()).config.name).toBe(read.config.name);
    const saved = await api.saveConfig(
      { ...read.config, languages: ['en'], defaultLanguage: 'en' },
      read.version,
    );
    expect(saved.kind).toBe('saved');
    // the operator's own save of that client passes whatever is shown
    expect(
      await status(
        api.setClientSettings(DEMO_CODE, {
          config: { ...read.config, name: 'By credo' },
          version: (await api.getConfig()).version,
        }),
      ),
    ).toBe('answered');
  });

  it('answers a conflict, not 403, where the version moved since it was read, the hidden group changed meanwhile', async () => {
    const api = fake('', BOTH);
    await hide(api, { branding: false, languages: true, staff: true });
    const read = await api.getConfig();
    // credo renames the company (a hidden group) after the page read the settings
    await api.setClientSettings(DEMO_CODE, {
      config: { ...read.config, name: 'By credo' },
      version: read.version,
    });

    expect(
      await api.saveConfig(
        { ...read.config, languages: ['en'], defaultLanguage: 'en' },
        read.version,
      ),
    ).toEqual({ kind: 'conflict' });
  });

  it('refuses the customers’ own fields while Customers is hidden, and reads them as before', async () => {
    const api = fake('', BOTH);
    const read = await api.getCustomerSetup();
    await hide(api, { branding: true, languages: true, staff: true, customers: false });

    expect(await status(api.saveCustomerSetup({ customFields: [OWN_FIELD] }, read.version))).toBe(
      403,
    );
    expect(await api.getCustomerSetup()).toEqual(read);
  });

  it('refuses the products’ own fields while Products is hidden alone, the customers’ still saving, and reads them as before', async () => {
    const api = fake('', BOTH);
    const read = await api.getProductSetup();
    const customers = await api.getCustomerSetup();
    await hide(api, {
      branding: true,
      languages: true,
      staff: true,
      customers: true,
      orders: false,
      deliveries: false,
      reconcile: false,
      products: false,
      prices: false,
      stock: false,
      flow: false,
    });

    expect(await status(api.saveProductSetup({ customFields: [OWN_FIELD] }, read.version))).toBe(
      403,
    );
    expect(await api.getProductSetup()).toEqual(read);
    expect(
      (await api.saveCustomerSetup({ customFields: [OWN_FIELD] }, customers.version)).kind,
    ).toBe('saved');
  });

  it('refuses the codes of a kind while its section is hidden, the other kind still saving, and the statuses and rules while theirs is, reading all as before', async () => {
    const api = fake('', BOTH);
    const orders = await api.getDocumentSetup('orders');
    const deliveries = await api.getDocumentSetup('deliveries');
    const flow = await api.getFlowSetup();
    await hide(api, { branding: true, languages: true, staff: true, orders: false, flow: false });

    expect(await status(api.saveDocumentSetup('orders', orders.setup, orders.version))).toBe(403);
    expect(await api.getDocumentSetup('orders')).toEqual(orders);
    expect(
      (await api.saveDocumentSetup('deliveries', deliveries.setup, deliveries.version)).kind,
    ).toBe('saved');
    expect(await status(api.saveFlowSetup({ line: flow.line, version: flow.version }))).toBe(403);
    expect(await api.getFlowSetup()).toEqual(flow);
  });

  it('refuses a picture while Branding is hidden and the staff setup while Staff is, reading both as ever', async () => {
    const api = fake('', BOTH);
    const setup = await api.getStaffSetup();
    const doc = await api.getConfig();
    await hide(api, { branding: false, languages: true, staff: false });

    expect(await status(api.savePicture('logo', 'data:image/png;base64,AAAA', null))).toBe(403);
    expect(await status(api.saveStaffSetup(setup.setup, setup.version))).toBe(403);
    expect((await api.getStaffSetup()).version).toBe(setup.version);
    expect((await api.getConfig()).version).toBe(doc.version);
  });
});

const OWN_FIELD = {
  key: 'region',
  label: { vi: 'Khu vực', en: 'Region' },
  kind: 'text' as const,
  options: [],
  inList: true,
};

describe('The customers’ own fields in the fake', () => {
  it('serve the demo’s two, save over the version read, and move the copy of the lists’ fields with each save', async () => {
    const api = fake('', BOTH);
    const read = await api.getCustomerSetup();
    expect(read.setup.customFields).toEqual(DEMO_CUSTOMER_FIELDS);
    expect(read.version).not.toBe('');
    const copy = await api.listFieldsCopy('');
    expect(copy).toMatchObject({
      changed: true,
      data: { customers: DEMO_CUSTOMER_FIELDS, products: DEMO_PRODUCT_FIELDS },
    });

    expect(await api.saveCustomerSetup({ customFields: [OWN_FIELD] }, 'old')).toEqual({
      kind: 'conflict',
    });
    const saved = await api.saveCustomerSetup({ customFields: [OWN_FIELD] }, read.version);
    if (saved.kind !== 'saved') throw new Error('not saved');
    expect(saved.doc.setup.customFields).toEqual([OWN_FIELD]);
    expect(await api.getCustomerSetup()).toEqual(saved.doc);

    const moved = await api.listFieldsCopy(copy.version);
    expect(moved).toMatchObject({ changed: true, data: { customers: [OWN_FIELD] } });
    expect(moved.version).not.toBe(copy.version);
    expect(await api.listFieldsCopy(moved.version)).toEqual({
      changed: false,
      version: moved.version,
    });
    const asked = await api.checkCopies({ 'list-fields': copy.version });
    expect(Object.keys(asked.moved)).toEqual(['list-fields']);
  });

  it('serve none at no version to a company with nothing yet, which saves from there, the products’ too', async () => {
    const api = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: null,
      empty: true,
    });
    const read = await api.getCustomerSetup();
    expect(read).toEqual({ setup: { customFields: [] }, version: '' });
    expect(await api.listFieldsCopy('')).toMatchObject({
      data: { customers: [], products: [] },
    });

    const saved = await api.saveCustomerSetup({ customFields: [OWN_FIELD] }, '');
    expect(saved.kind).toBe('saved');
    expect(await api.getProductSetup()).toEqual({ setup: { customFields: [] }, version: '' });
    expect((await api.saveProductSetup({ customFields: [OWN_FIELD] }, '')).kind).toBe('saved');
  });
});

describe('The fake keeps a company’s layer as the BFF does', () => {
  const fresh = () =>
    createFakeApi({
      device: {
        authId: () => 'fake.session',
        operatorAuthId: () => null,
        clientCode: () => null,
      },
      cue: null,
      empty: true,
      noStaff: true,
    });

  it('serves a new company with the layer, no department and a save that does not speak of the layer keeps it', async () => {
    const api = fresh();
    const read = await api.getStaffSetup();
    expect(read.setup.departments).toEqual([]);
    expect(read.setup.base).toEqual(baseSetup().base);
    expect(read.setup.extra).toEqual({});

    const saved = await api.saveStaffSetup(
      { departments: [], positions: [], extra: { note: 'kept' } },
      read.version,
    );
    if (saved.kind !== 'saved') throw new Error('not saved');
    expect(saved.doc.setup.base).toEqual(read.setup.base);
    expect(saved.doc.setup.extra).toEqual({ note: 'kept' });
  });

  it('gives a person added with no department every right but payments and personal items, and a place in the drivers’ list', async () => {
    const api = fresh();
    const added = await api.addEmployee({ name: 'Tuấn', extra: {} });
    if (added.kind !== 'added') throw new Error('not added');
    expect(added.reply.employee.employee.department).toBeNull();
    const session = await api.signIn(added.reply.employee.signIn.name, added.reply.password ?? '');
    expect(session.user.permissions['deliveries.canDeliver']).toBe(true);
    expect(session.user.permissions['payments.canEdit']).toBe(false);
    expect(session.user.permissions['staff.canSeePersonal']).toBe(false);
    expect((await driversIn(api)).map(({ name }) => name)).toContain('Tuấn');
  });
});

describe('the fake Api’s company whose owner is its first person', () => {
  const HER = 'Nguyễn Thị Hoa';
  const owned = (held = 'fake.session') =>
    createFakeApi({
      device: { authId: () => held, operatorAuthId: () => null },
      cue: null,
      empty: true,
      noStaff: true,
    });
  const herId = async (api: ReturnType<typeof owned>) => (await employeesOf(api))[0].id;

  it('keeps her phone, as the operator’s create does: on her person and as her sign-in name', async () => {
    const api = owned();

    expect((await employeesOf(api))[0].extra).toEqual({ phone: '0909123456' });
    expect(await api.signInMethods()).toMatchObject({ ownerPhone: true });
    expect((await api.signIn('0909 123 456', 'any')).user).toMatchObject({ root: true });
  });

  it('answers her as the root with a person: her name and her person’s id, and her person first, said to be the owner', async () => {
    const api = owned();

    expect((await api.me()).user).toEqual({
      name: HER,
      root: true,
      permissions: {},
      person: await herId(api),
    });
    const list = await employeesOf(api);
    expect(list.map((one) => [one.code, one.name, one.owner])).toEqual([['EMP-0001', HER, true]]);
    expect((await personOf(api, list[0].id)).employee.owner).toBe(true);
    // a root with no person is the data set's, as it was
    expect((await fake('', { client: 'fake.session' }).me()).user).toEqual({
      name: DEMO_ROOT_NAME,
      root: true,
      permissions: {},
    });
  });

  it('signs her in by "root" and by her code, as her, with no password written down', async () => {
    const api = owned();

    for (const name of ['root', 'emp-0001', ' EMP-0001 ']) {
      expect((await api.signIn(name, 'pw')).user.name, name).toBe(HER);
    }
  });

  it('a company whose operator turned the QR sign-in off is shown no QR code and no invitation, 403, and none signs in', async () => {
    const off = fake('', BOTH);
    const bao = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!;
    await operatorSets(off, { qr: false });

    expect(await status(off.issueQr(bao.id))).toBe(403);
    expect(await status(off.issueInvite(bao.id))).toBe(403);
    expect(await status(off.signInQr(bao.id, DEMO_QR_SECRET))).toBe(401);
  });

  it('the root’s own QR code signs in once as her, a new code or password closing the last, and none while the switch is off', async () => {
    const api = owned();
    await api.signIn('root', 'pw');
    const own = async () => {
      const issued = await api.issueOwnQr('pw');
      if (issued.kind !== 'issued') throw new Error(issued.kind);
      const [id = '', secret = ''] = issued.reply.link.split('qr=')[1].split('.');
      return { id, secret, replaced: issued.reply.replaced };
    };

    const first = await own();
    const second = await own();
    expect([first.replaced, second.replaced]).toEqual([undefined, true]);
    expect(await status(api.signInQr(first.id, first.secret))).toBe(401);
    expect((await api.signInQr(second.id, second.secret)).user).toMatchObject({
      name: HER,
      root: true,
    });
    expect(await status(api.signInQr(second.id, second.secret))).toBe(401);
    expect((await api.ownActs()).lines.map((line) => line.action)).toContain('employee.qr');

    const open = await own();
    await api.changePassword('pw', 'New-password-2@');
    expect(await status(api.signInQr(open.id, open.secret))).toBe(401);

    expect(await status(api.issueOwnQr(''))).toBe(400);
    const cued = fake('issueOwnQr:403', BOTH);
    expect(await cued.issueOwnQr('pw')).toEqual({ kind: 'wrong' });
  });

  it('a passkey the root removes closes the code of their own still on a screen', async () => {
    const api = fake('', BOTH);
    await api.ownPasskeyAdd({ token: 'fake.token', response: CREDENTIAL });
    const [key] = await api.ownPasskeys();
    const issued = await api.issueOwnQr('pw');
    if (issued.kind !== 'issued') throw new Error(issued.kind);
    const [id = '', secret = ''] = issued.reply.link.split('qr=')[1].split('.');

    await api.ownPasskeyRemove(key.id);

    expect(await status(api.signInQr(id, secret))).toBe(401);
  });

  it('a root with no person has a code of their own too, which the switch turned off closes', async () => {
    const api = fake('', BOTH);
    const issued = await api.issueOwnQr('pw');
    if (issued.kind !== 'issued') throw new Error(issued.kind);
    const [id = '', secret = ''] = issued.reply.link.split('qr=')[1].split('.');
    await operatorSets(api, { qr: false });

    expect(await status(api.issueOwnQr('pw'))).toBe(403);
    expect(await status(api.signInQr(id, secret))).toBe(401);
    await operatorSets(api, { qr: true });
    expect((await api.signInQr(id, secret)).user.root).toBe(true);
  });

  it('SECURITY: refuses her lock, delete, password, QR code, invitation and passkeys, 403, to herself too', async () => {
    const api = owned();
    const id = await herId(api);

    const refused = await Promise.all([
      status(api.setPassword(id, null)),
      status(api.issueQr(id)),
      status(api.issueInvite(id)),
      status(api.archiveEmployee(id, await versionOf(api, id))),
      status(api.deleteEmployee(id, await versionOf(api, id))),
      status(api.personPasskeys(id)),
      status(api.removePersonPasskeys(id)),
    ]);

    expect(refused).toEqual([403, 403, 403, 403, 403, 403, 403]);
    expect((await personOf(api, id)).employee.archived).toBe(false);
  });

  it('SECURITY: her code is hers and the root’s: a colleague’s new code on her person is a 403, the one she holds is saved', async () => {
    let held = 'fake.session';
    const api = createFakeApi({
      device: { authId: () => held, operatorAuthId: () => null },
      cue: null,
      empty: true,
      noStaff: true,
    });
    const id = await herId(api);
    const added = await api.addEmployee({ name: 'Tuấn', extra: {} });
    if (added.kind !== 'added') throw new Error('not added');
    held = `fake.session.${added.reply.employee.employee.id}`;
    const doc = await personOf(api, id);
    const body = { name: HER, extra: {}, version: doc.version };

    expect(await status(api.saveEmployee(id, { ...body, code: 'EMP-0077' }))).toBe(403);
    expect((await personOf(api, id)).employee.code).toBe('EMP-0001');
    await api.saveEmployee(id, { ...body, code: 'emp-0001' });
    held = 'fake.session';
    await api.saveEmployee(id, {
      ...body,
      code: 'EMP-0077',
      version: (await personOf(api, id)).version,
    });
    expect((await personOf(api, id)).employee.code).toBe('EMP-0077');
  });

  it('names her among the drivers whatever the layers say, lets her deliver, and enters her acts under her person and name', async () => {
    const api = owned();
    const id = await herId(api);

    expect((await driversIn(api)).map((one) => one.id)).toEqual([id]);
    expect(await mineOn(api, DEMO_TODAY)).toEqual([]);
    const doc = await personOf(api, id);
    await api.saveEmployee(id, { name: HER, extra: {}, version: doc.version });
    const history = await api.personHistory(id);
    expect(history.lines.map((line) => line.by)).toEqual([HER]);
    expect(history.lines).toHaveLength(1);
  });
});

describe('the fake Api’s add by who is sent no price', () => {
  it('A product added with a price by who may add but sees none is added, and answered without it', async () => {
    const held = { client: 'fake.session' };
    const api = fake('', held);
    const who = DEMO_EMPLOYEES[6];
    const read = await personOf(api, who.id);
    await api.saveEmployee(who.id, {
      version: read.version,
      name: who.name,
      extra: {},
      permissions: { 'products.canCreate': true },
    });
    held.client = `fake.session.${who.id}`;
    const row = { code: 'vt-91', name: 'Hai', unit: 'bao', price: 5000, stocked: true, extra: {} };

    const added = await api.addProduct(row);

    if (added.kind !== 'added') throw new Error('added');
    expect(added.doc.record).not.toHaveProperty('price');
  });
});

describe('the fake Api’s adds pressed again', () => {
  const root = { client: 'fake.session' };
  const id = demoId(777);
  const orderId = newFiledId('orders', DEMO_TODAY, id);
  const lines = [{ productId: DEMO_PRODUCTS[0].id, quantity: 2 }];
  const first = { customerId: DEMO_CUSTOMERS[0].id, lines, extra: {}, id: orderId };

  it('A product sent twice with its id is one product, and another content under the id is `already`, nothing written', async () => {
    const api = fake('', root);
    const row = {
      id,
      code: 'vt-90',
      name: 'Một',
      unit: 'bao',
      price: 5000,
      stocked: true,
      extra: {},
    };

    const one = await api.addProduct(row);
    const again = await api.addProduct(row);
    const other = await api.addProduct({ ...row, price: 6000 });

    if (one.kind !== 'added' || again.kind !== 'added' || other.kind !== 'already') {
      throw new Error('added, added, already');
    }
    expect(one.doc.record.id).toBe(id);
    expect(again.doc).toEqual(one.doc);
    expect(other.current).toEqual(one.doc);
    expect((await recordsIn(api, 'products')).length).toBe(DEMO_PRODUCTS.length + 1);
  });

  it('An order sent twice with its id is one order, on the day its id says; other content is `already`; an id made two days off the data set’s today is refused with the words for it, and one a day off is not', async () => {
    const api = fake('', root);

    const one = await firstMade(api.createOrder(first));
    const again = await firstMade(api.createOrder({ ...first }));
    const other = await api.createOrder({ ...first, lines: [{ ...lines[0], quantity: 3 }] });
    const made = (days: number) =>
      api.createOrder({ ...first, id: newFiledId('orders', addDays(DEMO_TODAY, days), newId()) });

    expect(again.record).toEqual(one.record);
    expect(one.record).toMatchObject({ id: orderId, day: DEMO_TODAY });
    expect(other).toMatchObject({ kind: 'already', current: { v: one.v, record: one.record } });
    await expect(made(2)).rejects.toMatchObject({ status: 400, detail: WRONG_DATE });
    await expect(made(-2)).rejects.toMatchObject({ status: 400, detail: WRONG_DATE });
    expect((await firstMade(made(1))).record.day).toBe(addDays(DEMO_TODAY, 1));
    expect((await firstMade(made(-1))).record.day).toBe(addDays(DEMO_TODAY, -1));
    await expect(api.createOrder({ ...first, id: demoId(5) })).rejects.toMatchObject({
      status: 400,
    });
    const orders = (await api.ordersCopy(DEMO_TODAY, '')) as { data: { records: unknown[] } };
    expect(
      orders.data.records.filter(
        (one) => (one as { record: { id: string } }).record.id === orderId,
      ),
    ).toHaveLength(1);
  });

  it('A person sent twice with their id is one person, the second answer with no password; other content is `already`; one deleted since is a 404; an import row with an id is invalid', async () => {
    const api = fake('', root);
    const row = { id, name: 'Mới', code: 'new-1', extra: {} };

    const one = await api.addEmployee(row);
    const again = await api.addEmployee(row);
    const other = await api.addEmployee({ ...row, name: 'Khác' });
    if (one.kind !== 'added' || again.kind !== 'added' || other.kind !== 'already') {
      throw new Error('added, added, already');
    }
    expect(one.reply.password).not.toBeNull();
    expect(again.reply.password).toBeNull();
    expect(again.reply.employee).toEqual(one.reply.employee);
    expect(other.current).toEqual(one.reply.employee);
    const imported = await api.importEmployees([
      { ...row, id } as never,
      { name: 'Nhập', extra: {} },
    ]);
    expect(imported.results.map((result) => result.kind)).toEqual(['refused', 'added']);
    expect(imported.results[0]).toEqual({ kind: 'refused', reason: 'invalid' });

    await api.deleteEmployee(id, one.reply.employee.version);
    expect(await status(api.addEmployee(row))).toBe(404);
  });
});

describe('The products’ own fields in the fake', () => {
  it('serve the demo’s two, save over the version read apart from the customers’, and move the copy of the lists’ fields with each save', async () => {
    const api = fake('', BOTH);
    const read = await api.getProductSetup();
    expect(read.setup.customFields).toEqual(DEMO_PRODUCT_FIELDS);
    expect(read.version).not.toBe('');
    const copy = await api.listFieldsCopy('');

    expect(await api.saveProductSetup({ customFields: [OWN_FIELD] }, 'old')).toEqual({
      kind: 'conflict',
    });
    const saved = await api.saveProductSetup({ customFields: [OWN_FIELD] }, read.version);
    if (saved.kind !== 'saved') throw new Error('not saved');
    expect(await api.getProductSetup()).toEqual(saved.doc);
    expect((await api.getCustomerSetup()).setup.customFields).toEqual(DEMO_CUSTOMER_FIELDS);
    expect(await api.listFieldsCopy(copy.version)).toMatchObject({
      changed: true,
      data: { customers: DEMO_CUSTOMER_FIELDS, products: [OWN_FIELD] },
    });
  });
});

describe('The code format of orders and of delivery requests in the fake', () => {
  const numbering = (prefix: string, digits: number) => ({ numbering: { prefix, digits } });

  it('start as DH- and GH- at no version, save over the version read apart from each other', async () => {
    const api = fake('', BOTH);
    expect(await api.getDocumentSetup('orders')).toEqual({
      setup: numbering('DH-', 3),
      version: '',
    });
    expect(await api.getDocumentSetup('deliveries')).toEqual({
      setup: numbering('GH-', 3),
      version: '',
    });

    expect(await api.saveDocumentSetup('orders', numbering('SO-', 4), 'old')).toEqual({
      kind: 'conflict',
    });
    const saved = await api.saveDocumentSetup('orders', numbering('SO-', 4), '');
    if (saved.kind !== 'saved') throw new Error('not saved');
    expect(saved.doc.version).not.toBe('');
    expect(await api.getDocumentSetup('orders')).toEqual(saved.doc);
    expect((await api.getDocumentSetup('deliveries')).version).toBe('');
    const second = await api.saveDocumentSetup('deliveries', numbering('GV-', 3), '');
    expect(second.kind).toBe('saved');
  });

  it('refuse, 400 marked as the prefix taken, the other kind’s prefix, and keep what was saved', async () => {
    const api = fake('', BOTH);
    const failure = await api
      .saveDocumentSetup('deliveries', numbering('DH-', 3), '')
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 400, detail: PREFIX_TAKEN });
    const saved = await api.saveDocumentSetup('orders', numbering('SO-', 3), '');
    if (saved.kind !== 'saved') throw new Error('not saved');
    // the orders let go of DH-, so the requests may take it
    expect((await api.saveDocumentSetup('deliveries', numbering('DH-', 3), '')).kind).toBe('saved');
    expect(
      await status(api.saveDocumentSetup('orders', numbering('DH-', 3), saved.doc.version)),
    ).toBe(400);
    expect(await api.getDocumentSetup('orders')).toEqual(saved.doc);
  });
});

describe('a client’s code formats in the fake', () => {
  const numbering = (prefix: string, digits: number) => ({ numbering: { prefix, digits } });
  const withStorage = (cue = '', operator: string | null = 'fake.operator') =>
    createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => operator },
      cue: parseCue(cue || null),
      storage: memory(),
    });

  it('reads the demo company’s own as the root does, and saves as the root’s save leaves it: the root reads it, an old version is a conflict', async () => {
    const api = withStorage();
    const read = await api.getClientDocumentSetup(DEMO_CODE, 'orders');
    expect(read).toEqual(await api.getDocumentSetup('orders'));
    expect(
      await api.setClientDocumentSetup(DEMO_CODE, 'orders', numbering('SO-', 4), 'old'),
    ).toEqual({ kind: 'conflict' });

    const saved = await api.setClientDocumentSetup(
      DEMO_CODE,
      'orders',
      numbering('SO-', 4),
      read.version,
    );

    if (saved.kind !== 'saved') throw new Error('not saved');
    expect(await api.getDocumentSetup('orders')).toEqual(saved.doc);
    expect(await api.getClientDocumentSetup(DEMO_CODE, 'deliveries')).toEqual(
      await api.getDocumentSetup('deliveries'),
    );
  });

  it('holds another client’s apart from the demo’s and from each other kind’s, the default with no version until a save', async () => {
    const api = withStorage();
    expect(await api.getClientDocumentSetup('hoa-sen', 'deliveries')).toEqual({
      setup: numbering('GH-', 3),
      version: '',
    });

    const saved = await api.setClientDocumentSetup(
      'hoa-sen',
      'deliveries',
      numbering('GV-', 2),
      '',
    );

    expect(saved.kind === 'saved' && saved.doc.setup).toEqual(numbering('GV-', 2));
    expect((await api.getClientDocumentSetup('hoa-sen', 'orders')).version).toBe('');
    expect((await api.getClientDocumentSetup(DEMO_CODE, 'deliveries')).version).toBe('');
    expect(
      await api.setClientDocumentSetup('hoa-sen', 'deliveries', numbering('GV-', 3), ''),
    ).toEqual({ kind: 'conflict' });
  });

  it('refuses the other kind’s prefix, 400 marked, saves whatever its section shows, 404 for an unknown client, 401 without the operator, and answers its cue once', async () => {
    const api = withStorage();
    const failure = await api
      .setClientDocumentSetup('hoa-sen', 'deliveries', numbering('DH-', 3), '')
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({ status: 400, detail: PREFIX_TAKEN });
    expect(await status(api.getClientDocumentSetup('nobody', 'orders'))).toBe(404);
    expect(
      await status(api.setClientDocumentSetup('nobody', 'orders', numbering('SO-', 3), '')),
    ).toBe(404);
    const alone = withStorage('', null);
    expect(await status(alone.getClientDocumentSetup(DEMO_CODE, 'orders'))).toBe(401);
    expect(
      await status(alone.setClientDocumentSetup(DEMO_CODE, 'orders', numbering('SO-', 3), '')),
    ).toBe(401);
    expect(
      await withStorage('setClientDocumentSetup:409').setClientDocumentSetup(
        'hoa-sen',
        'orders',
        numbering('SO-', 3),
        '',
      ),
    ).toEqual({ kind: 'conflict' });
  });
});

describe('a client’s customers’ own fields in the fake', () => {
  const withStorage = (cue = '', operator: string | null = 'fake.operator') =>
    createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => operator },
      cue: parseCue(cue || null),
      storage: memory(),
    });

  it('reads the demo company’s own fields as the root does, and saves them as the root’s save does: the copy moves, an old version is a conflict', async () => {
    const api = withStorage();
    const read = await api.getClientCustomerSetup(DEMO_CODE);
    expect(read).toEqual(await api.getCustomerSetup());
    const copy = await api.listFieldsCopy('');

    expect(
      await api.setClientCustomerSetup(DEMO_CODE, { customFields: [OWN_FIELD] }, 'old'),
    ).toEqual({ kind: 'conflict' });
    const saved = await api.setClientCustomerSetup(
      DEMO_CODE,
      { customFields: [OWN_FIELD] },
      read.version,
    );
    if (saved.kind !== 'saved') throw new Error('not saved');
    expect(await api.getCustomerSetup()).toEqual(saved.doc);
    expect((await api.listFieldsCopy(copy.version)).version).not.toBe(copy.version);
  });

  it('holds another client’s fields apart, none with no version until a save', async () => {
    const api = withStorage();
    expect(await api.getClientCustomerSetup('hoa-sen')).toEqual({
      setup: { customFields: [] },
      version: '',
    });

    const saved = await api.setClientCustomerSetup('hoa-sen', { customFields: [OWN_FIELD] }, '');

    expect(saved.kind === 'saved' && saved.doc.setup.customFields).toEqual([OWN_FIELD]);
    expect((await api.getClientCustomerSetup(DEMO_CODE)).setup.customFields).toEqual(
      DEMO_CUSTOMER_FIELDS,
    );
    expect(await api.setClientCustomerSetup('hoa-sen', { customFields: [] }, '')).toEqual({
      kind: 'conflict',
    });
  });

  it('does the same for the products: the demo company’s own as the root’s, another client’s apart, a conflict on an old version, 401 without the operator', async () => {
    const api = withStorage();
    const read = await api.getClientProductSetup(DEMO_CODE);
    expect(read).toEqual(await api.getProductSetup());
    expect(
      await api.setClientProductSetup(DEMO_CODE, { customFields: [OWN_FIELD] }, 'old'),
    ).toEqual({ kind: 'conflict' });
    const saved = await api.setClientProductSetup(
      DEMO_CODE,
      { customFields: [OWN_FIELD] },
      read.version,
    );
    if (saved.kind !== 'saved') throw new Error('not saved');
    expect(await api.getProductSetup()).toEqual(saved.doc);

    await api.setClientProductSetup('hoa-sen', { customFields: [OWN_FIELD] }, '');
    expect((await api.getClientProductSetup('hoa-sen')).setup.customFields).toEqual([OWN_FIELD]);
    expect((await api.getClientCustomerSetup('hoa-sen')).setup.customFields).toEqual([]);
    expect(await status(withStorage('', null).getClientProductSetup(DEMO_CODE))).toBe(401);
    expect(
      await status(
        withStorage('', null).setClientProductSetup(DEMO_CODE, { customFields: [] }, ''),
      ),
    ).toBe(401);
  });

  it('refuses without the operator, 401, and answers its cue once', async () => {
    expect(await status(withStorage('', null).getClientCustomerSetup(DEMO_CODE))).toBe(401);
    expect(
      await status(
        withStorage('', null).setClientCustomerSetup(DEMO_CODE, { customFields: [] }, ''),
      ),
    ).toBe(401);
    expect(
      await withStorage('setClientCustomerSetup:409').setClientCustomerSetup(
        'hoa-sen',
        { customFields: [] },
        '',
      ),
    ).toEqual({ kind: 'conflict' });
  });
});

describe('the fake Api’s stock figures', () => {
  const product = DEMO_PRODUCTS[1];
  const fee = DEMO_PRODUCTS[0];
  const root = () => fake('', { client: 'fake.session' });

  it('own-stock#13: counts as the BFF does: none yet is 0 and 0, a count sets the warehouse’s figure and leaves a line and an entry, the same number is a count too, a stale version meets the figure now, a stale one that already stands is answered as it stands', async () => {
    const api = root();
    const none = await api.getStock(product.id);
    expect(none).toEqual({
      id: product.id,
      kept: true,
      version: '',
      hand: 0,
      held: 0,
      moves: [],
      holds: [],
    });

    const first = await api.countStock(product.id, { counted: 10_000, version: '' });
    expect(first.kind).toBe('counted');
    if (first.kind !== 'counted') return;
    expect(first.reply).toMatchObject({ hand: 10_000, held: 0 });
    expect(first.reply.moves).toHaveLength(1);
    expect(first.reply.moves[0]).toMatchObject({
      cause: { kind: 'count' },
      hand: 10_000,
      handNow: 10_000,
    });
    expect(await api.getStock(product.id)).toEqual(first.reply);

    const again = await api.countStock(product.id, {
      counted: 10_000,
      version: first.reply.version,
    });
    expect(again.kind === 'counted' && again.reply.moves).toHaveLength(2);

    const late = await api.countStock(product.id, {
      counted: 12_000,
      version: first.reply.version,
    });
    expect(late).toMatchObject({ kind: 'moved', current: { hand: 10_000, held: 0 } });
    // the count pressed again after its answer was lost stands, and adds no line
    const lost = await api.countStock(product.id, {
      counted: 10_000,
      version: first.reply.version,
    });
    expect(lost.kind === 'counted' && lost.reply.moves).toHaveLength(2);
    expect(await api.getStock(product.id)).toMatchObject({ hand: 10_000 });
  });

  it('own-stock#13: refuses one who may not count (403), a product that is gone (404) and one whose stock is not kept (400); a cue 409 answers the figures now', async () => {
    const root = fake('', { client: 'fake.session' });
    const driver = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
    const tung = fake('', { client: `fake.session.${driver.id}` });
    expect(await status(tung.countStock(product.id, { counted: 1_000, version: '' }))).toBe(403);
    expect(await status(tung.getStock(product.id))).toBe(403);
    expect(await status(root.getStock('01ZZZZZZZZZZZZZZZZZZZZZZZZ'))).toBe(404);
    expect(
      await status(root.countStock('01ZZZZZZZZZZZZZZZZZZZZZZZZ', { counted: 1_000, version: '' })),
    ).toBe(404);
    expect(await status(root.countStock(fee.id, { counted: 1_000, version: '' }))).toBe(400);
    expect(await root.getStock(fee.id)).toMatchObject({ kept: false });

    const cued = fake('countStock:409', { client: 'fake.session' });
    expect(await cued.countStock(product.id, { counted: 1_000, version: '' })).toMatchObject({
      kind: 'moved',
      current: { hand: 0, held: 0 },
    });
  });

  it('goods-in: goods received raise the warehouse’s figure over the version read, add one line that says so, and a figure that moved answers the figures now', async () => {
    const api = fake('', { client: 'fake.session' });
    const first = await api.countStock(product.id, { counted: 10_000, version: '' });
    if (first.kind !== 'counted') throw new Error('not counted');

    const got = await api.receiveStock(product.id, {
      received: 2_500,
      version: first.reply.version,
    });
    expect(got.kind).toBe('received');
    if (got.kind !== 'received') return;
    expect(got.reply).toMatchObject({ hand: 12_500, held: 0 });
    expect(got.reply.moves[0]).toMatchObject({
      cause: { kind: 'received' },
      hand: 2_500,
      handNow: 12_500,
    });
    expect(await api.getStock(product.id)).toEqual(got.reply);

    const late = await api.receiveStock(product.id, {
      received: 1_000,
      version: first.reply.version,
    });
    expect(late).toMatchObject({ kind: 'moved', current: { hand: 12_500, held: 0 } });
    expect(await api.getStock(product.id)).toMatchObject({ hand: 12_500 });
  });

  it('goods-in: a receipt pressed again with its own id is taken in once, and the id for another quantity answers the figures now', async () => {
    const api = fake('', { client: 'fake.session' });
    const act = '01ARYZ6S41TSV4RRFFQ69G5FAV';
    await api.receiveStock(product.id, { id: act, received: 2_000, version: '' });
    const again = await api.receiveStock(product.id, { id: act, received: 2_000, version: '' });
    expect(again).toMatchObject({ kind: 'received', reply: { hand: 2_000 } });
    const other = await api.receiveStock(product.id, { id: act, received: 3_000, version: '' });
    expect(other).toMatchObject({ kind: 'moved', current: { hand: 2_000 } });
    expect((await api.getStock(product.id)).moves).toHaveLength(1);
  });

  it('goods-in: refuses one who may not edit products (403), a product that is gone (404) and one whose stock is not kept (400); a cue 409 answers the figures now', async () => {
    const root = fake('', { client: 'fake.session' });
    const driver = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
    const tung = fake('', { client: `fake.session.${driver.id}` });
    expect(await status(tung.receiveStock(product.id, { received: 1_000, version: '' }))).toBe(403);
    expect(
      await status(
        root.receiveStock('01ZZZZZZZZZZZZZZZZZZZZZZZZ', { received: 1_000, version: '' }),
      ),
    ).toBe(404);
    expect(await status(root.receiveStock(fee.id, { received: 1_000, version: '' }))).toBe(400);
    const cued = fake('receiveStock:409', { client: 'fake.session' });
    expect(await cued.receiveStock(product.id, { received: 1_000, version: '' })).toMatchObject({
      kind: 'moved',
      current: { hand: 0, held: 0 },
    });
  });

  it('goods-in: enters the receipt under the person, and the log of what the person did reads it', async () => {
    const lan = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0001')!;
    const api = fake('', { client: `fake.session.${lan.id}` });
    await api.receiveStock(product.id, { received: 5_000, version: '' });
    const done = await api.personHistoryBy(lan.id);
    expect(done.lines.map((one) => one.action)).toContain('product.receive');
  });

  it('own-stock#13: enters the count under the person, and the log of what the person did reads it', async () => {
    const lan = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0001')!;
    const api = fake('', { client: `fake.session.${lan.id}` });
    await api.countStock(product.id, { counted: 5_000, version: '' });
    const done = await api.personHistoryBy(lan.id);
    expect(done.lines.map((one) => one.action)).toContain('product.count');
    const counted = (await api.getStock(product.id)).moves[0];
    expect(counted.by).toEqual({ id: lan.id, code: lan.code, name: lan.name });
  });
});

describe('the fake Api’s orders given in parts', () => {
  /** The office's calls and a driver's, on one fake: whoever the held handle names. */
  const company = (line?: Line, prices?: 'some') => {
    const held = { client: 'fake.session' };
    const api = createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => null },
      cue: parseCue(null),
      ...(line ? { line } : {}),
      ...(prices ? { prices } : {}),
    });
    const driver = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
    const product = DEMO_PRODUCTS[1];
    const orderOf = async (id: string) => {
      const read = await api.ordersCopy(DEMO_TODAY, '');
      if (!read.changed) throw new Error('a copy held at no version is sent');
      return read.data.records.find((one) => one.record.id === id)!;
    };
    const draft = async (quantity: number) =>
      (await firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId: DEMO_CUSTOMERS[0].id,
          lines: [{ productId: product.id, quantity }],
          extra: {},
        }),
      )) as { v: string; record: { id: string } };
    /** The order given, a draft confirmed first, with the part asked. */
    const give = async (id: string, lines?: { productId: string; quantity: number }[]) => {
      const held = await orderOf(id);
      if (held.record.state === 'draft') await api.confirmOrder(id, { version: held.v });
      return await api.sendOrder(id, {
        id: deliveryId(),
        version: (await orderOf(id)).v,
        driverId: driver.id,
        day: DEMO_TODAY,
        ...(lines ? { lines } : {}),
      });
    };
    const asDriver = async <T,>(act: () => Promise<T>) => {
      held.client = `fake.session.${driver.id}`;
      try {
        return await act();
      } finally {
        held.client = 'fake.session';
      }
    };
    const deliver = async (id: string) => {
      const request = (await orderOf(id)).record.request!;
      await asDriver(async () => {
        const asked = await api.askPhotoAddress(request.id, photoAddressRequestOf(DEMO_WALK_PROOF));
        await api.putPhoto(asked.kind === 'address' ? asked.url : '', DEMO_WALK_PROOF);
        const read = await api.deliveriesCopy(DEMO_TODAY, '');
        if (!read.changed) throw new Error('a copy held at no version is sent');
        const held = read.data.records.find((one) => one.record.id === request.id)!;
        expect((await api.deliver(request.id, { version: held.v })).kind).toBe('done');
      });
    };
    const refused = async (call: () => Promise<unknown>) =>
      await call().then(
        () => null,
        (error: unknown) => (error instanceof ApiError ? [error.status, error.detail] : 'other'),
      );
    /** The office's press of the live note's "the goods left". */
    const pickUp = async (id: string) => {
      const live = (await orderOf(id)).record.request!.id;
      const copy = await api.deliveriesCopy(DEMO_TODAY, '');
      if (!copy.changed) throw new Error('a copy held at no version is sent');
      const { v } = copy.data.records.find((one) => one.record.id === live)!;
      return await api.moveDeliveryStatus(live, { version: v, status: 'left' });
    };
    return { api, product, draft, give, deliver, orderOf, refused, pickUp };
  };

  it('part-give#2: gives 6 of 10, delivers them, gives the rest, and the parts add to the order’s total; a part past the rest or of another product is refused', async () => {
    const { api, product, draft, give, deliver, orderOf, refused } = company();
    const made = await draft(10);
    const id = made.record.id;
    const asked = (quantity: number, productId = product.id) => [{ productId, quantity }];
    expect(await refused(() => give(id, asked(11)))).toEqual([400, null]);
    expect(await refused(() => give(id, asked(1, DEMO_PRODUCTS[2].id)))).toEqual([400, null]);

    const first = await give(id, asked(6));
    if (first.kind !== 'done') throw new Error('the give was made');
    expect(first.doc.request?.record.lines.map((one) => one.quantity)).toEqual([6]);
    await deliver(id);
    expect((await orderOf(id)).record).toMatchObject({ state: 'confirmed', request: null });
    expect((await orderOf(id)).record.delivered).toHaveLength(1);

    const second = await give(id);
    if (second.kind !== 'done') throw new Error('the give was made');
    expect(second.doc.request?.record.lines.map((one) => one.quantity)).toEqual([4]);
    await deliver(id);
    const done = (await orderOf(id)).record;
    expect(done.state).toBe('fulfilled');
    expect((first.doc.request?.record.total ?? 0) + (second.doc.request?.record.total ?? 0)).toBe(
      done.total,
    );
    expect(api).toBeTruthy();
  });

  it('no-prices: a part of an order that holds no total holds none, though its own lines are priced', async () => {
    const { api, give, orderOf } = company(undefined, 'some');
    const priced = DEMO_PRODUCTS[0];
    const made = (await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [
          { productId: priced.id, quantity: 2 },
          { productId: DEMO_PRODUCTS[1].id, quantity: 3 },
        ],
        extra: {},
      }),
    )) as { v: string; record: { id: string } };
    const id = made.record.id;
    expect((await orderOf(id)).record).not.toHaveProperty('total');
    const part = await give(id, [{ productId: priced.id, quantity: 2 }]);
    if (part.kind !== 'done') throw new Error('the give was made');
    expect(part.doc.request?.record.lines).toHaveLength(1);
    expect(part.doc.request?.record).not.toHaveProperty('total');
  });

  it('part-give#2: keeps at most PARTS_MAX parts: the next give is refused', async () => {
    const { product, draft, give, deliver, refused } = company();
    const made = await draft(100);
    const id = made.record.id;
    await give(id, [{ productId: product.id, quantity: 1 }]);
    await deliver(id);
    for (let part = 1; part < PARTS_MAX; part += 1) {
      await give(id, [{ productId: product.id, quantity: 1 }]);
      await deliver(id);
    }
    expect(await refused(() => give(id, [{ productId: product.id, quantity: 1 }]))).toEqual([
      400,
      null,
    ]);
  });

  it('part-give#2: cancels the rest of an order with a part delivered, once none of it is live', async () => {
    const { api, product, draft, give, deliver, orderOf } = company();
    const made = await draft(10);
    const id = made.record.id;
    await give(id, [{ productId: product.id, quantity: 6 }]);
    await deliver(id);
    await give(id, [{ productId: product.id, quantity: 1 }]);

    // a delivery of it is live: its rest is not cancelled over it
    const live = await api.cancelOrder(id, { version: (await orderOf(id)).v, reason: 'đổi ý' });
    expect(live.kind).toBe('conflict');
    expect((await orderOf(id)).record.state).toBe('confirmed');

    await deliver(id);
    const done = await api.cancelOrder(id, { version: (await orderOf(id)).v, reason: 'đổi ý' });
    expect(done.kind).toBe('done');
    expect((await orderOf(id)).record).toMatchObject({
      state: 'fulfilled',
      request: null,
      cancelReason: 'đổi ý',
      lines: [expect.objectContaining({ quantity: 7 })],
    });
  });

  it('the rest cancelled, pressed again after a lost answer, is answered as it stands; another reason is a conflict', async () => {
    const { api, product, draft, give, deliver, orderOf } = company();
    const made = await draft(10);
    const id = made.record.id;
    await give(id, [{ productId: product.id, quantity: 6 }]);
    await deliver(id);
    const cancel = { version: (await orderOf(id)).v, reason: 'đổi ý' };

    expect((await api.cancelOrder(id, cancel)).kind).toBe('done');
    expect((await api.cancelOrder(id, cancel)).kind).toBe('done');
    expect((await api.cancelOrder(id, { ...cancel, reason: 'hết hàng' })).kind).toBe('conflict');
  });

  it('part-goods#1: a company that keeps stock is given a part as any other, its link naming the part, and a whole give names none', async () => {
    const { product, draft, give, orderOf } = company(DEMO_PREPARED_LINE);
    const made = await draft(10);
    const id = made.record.id;
    expect((await give(id, [{ productId: product.id, quantity: 6 }])).kind).toBe('done');
    expect((await orderOf(id)).record.request).toMatchObject({
      part: [{ productId: product.id, quantity: 6 }],
    });
    const other = await draft(10);
    const whole = await give(other.record.id, [{ productId: product.id, quantity: 10 }]);
    expect(whole.kind).toBe('done');
    expect((await orderOf(other.record.id)).record.request).not.toHaveProperty('part');
  });

  it('part-goods#2: a company that sets goods aside when prepared holds only the part prepared, takes it out on its way and counts it out for good once delivered; the rest is set aside by the order’s own word', async () => {
    const { api, product, draft, give, deliver, orderOf, pickUp } = company(DEMO_PREPARED_LINE);
    const base = await api.getStock(product.id);
    const figures = async () => {
      const read = await api.getStock(product.id);
      return [read.hand - base.hand, read.held - base.held];
    };
    const made = await draft(10);
    const id = made.record.id;
    await give(id, [{ productId: product.id, quantity: 6 }]);
    expect(await figures()).toEqual([0, 0]);
    const to = async (status: string) =>
      await api.moveOrderStatus(id, { version: (await orderOf(id)).v, status });
    expect((await to('prepared')).kind).toBe('done');
    // the order stands prepared, so the rest held back is set aside with the part
    expect(await figures()).toEqual([0, 10_000]);
    expect((await pickUp(id)).kind).toBe('done');
    expect(await figures()).toEqual([-6000, 4000]);
    await deliver(id);
    expect(await figures()).toEqual([-6000, 4000]);
    expect((await orderOf(id)).record).toMatchObject({
      state: 'confirmed',
      request: null,
      goodsOut: [{ item: product.id, quantity: 6 }],
    });
    // the order is back where it stood, prepared: the rest is given and delivered, ten out in all
    expect(await figures()).toEqual([-6000, 4000]);
    await give(id, undefined);
    expect((await pickUp(id)).kind).toBe('done');
    expect(await figures()).toEqual([-10_000, 0]);
    await deliver(id);
    expect(await figures()).toEqual([-10_000, 0]);
    expect((await orderOf(id)).record).toMatchObject({ state: 'fulfilled', goods: 'out' });
  });

  it('failed-back: goods asked back stay asked back through a give, the rest cannot be cancelled while they are, and can once they are received back', async () => {
    const { api, product, draft, give, deliver, orderOf, pickUp } = company(DEMO_PREPARED_LINE);
    const base = await api.getStock(product.id);
    const figures = async () => {
      const read = await api.getStock(product.id);
      return [read.hand - base.hand, read.held - base.held];
    };
    const id = (await draft(10)).record.id;
    await give(id, [{ productId: product.id, quantity: 6 }]);
    const to = async (status: string) =>
      await api.moveOrderStatus(id, { version: (await orderOf(id)).v, status });
    await to('prepared');
    await pickUp(id);
    await deliver(id);
    await give(id);
    await pickUp(id);
    expect(await figures()).toEqual([-10_000, 0]);
    // the delivery of the rest is cancelled by the office: its four are asked back
    const live = (await orderOf(id)).record.request!;
    const read = await api.deliveriesCopy(DEMO_TODAY, '');
    if (!read.changed) throw new Error('a copy held at no version is sent');
    const delivery = read.data.records.find((one) => one.record.id === live.id)!;
    expect((await api.cancelDelivery(live.id, { version: delivery.v })).kind).toBe('done');
    expect((await orderOf(id)).record).toMatchObject({
      goods: 'out',
      returning: true,
      request: null,
    });
    expect(await figures()).toEqual([-10_000, 0]);
    // the rest is not cancelled over goods on their way back
    const refused = await api.cancelOrder(id, { version: (await orderOf(id)).v });
    expect(refused.kind).toBe('conflict');
    expect((await orderOf(id)).record).toMatchObject({ state: 'confirmed', returning: true });
    // a give keeps the mark and the figures
    expect((await give(id)).kind).toBe('done');
    expect((await orderOf(id)).record).toMatchObject({ goods: 'out', returning: true });
    expect(await figures()).toEqual([-10_000, 0]);
    // cancelled the live delivery again, received back, the goods count again and the rest may be cancelled
    const again = (await orderOf(id)).record.request!;
    const copy = await api.deliveriesCopy(DEMO_TODAY, '');
    if (!copy.changed) throw new Error('a copy held at no version is sent');
    const second = copy.data.records.find((one) => one.record.id === again.id)!;
    expect((await api.cancelDelivery(again.id, { version: second.v })).kind).toBe('done');
    expect((await api.receiveOrderBack(id, { version: (await orderOf(id)).v })).kind).toBe('done');
    expect((await orderOf(id)).record).not.toHaveProperty('returning');
    expect((await api.cancelOrder(id, { version: (await orderOf(id)).v })).kind).toBe('done');
    expect((await orderOf(id)).record).toMatchObject({ state: 'fulfilled', request: null });
    expect(await figures()).toEqual([-6000, 0]);
  });

  it('part-give#2: the status the order stood at when it was given is the one a part delivered puts it back to', async () => {
    const own = { ...DEMO_PREPARED_LINE, stock: undefined };
    const { api, product, draft, give, deliver, orderOf } = company(own);
    const made = await draft(10);
    const id = made.record.id;
    await api.confirmOrder(id, { version: made.v });
    await api.moveOrderStatus(id, { version: (await orderOf(id)).v, status: 'prepared' });
    await give(id, [{ productId: product.id, quantity: 4 }]);
    expect((await orderOf(id)).record.request).toMatchObject({ from: 'prepared' });
    await deliver(id);
    expect((await orderOf(id)).record).toMatchObject({
      state: 'confirmed',
      status: 'prepared',
      request: null,
    });
  });
});

describe('the fake Api’s copies, walk-in buyers, dates, places and reopened orders', () => {
  const held = { client: 'fake.session' };
  const driver = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
  const TODAY = DEMO_TODAY;
  const made = async (
    api: ReturnType<typeof fake>,
    more: Record<string, unknown> = {},
    customer: Record<string, unknown> = { customerId: DEMO_CUSTOMERS[0].id },
  ) =>
    await api.createOrder({
      id: newFiledId('orders', TODAY, newId()),
      ...customer,
      lines: [{ productId: DEMO_PRODUCTS[1].id, quantity: 2 }],
      extra: {},
      ...more,
    });
  const draftOf = async (
    api: ReturnType<typeof fake>,
    ...args: Parameters<typeof made> extends [unknown, ...infer R] ? R : never
  ) => await firstMade(made(api, ...args));
  const detailOf = async (answer: Promise<unknown>) =>
    await answer.then(
      () => null,
      (error: unknown) => (error instanceof ApiError ? [error.status, error.detail] : 'other'),
    );
  const give = (id: string, version: string, more: Record<string, unknown> = {}) => ({
    id: deliveryId(),
    version,
    driverId: driver.id,
    day: TODAY,
    ...more,
  });

  it('An order is copied from one of the company’s, its link kept; a link to none is a 400', async () => {
    const api = fake('', held);
    const [first] = await orderDocsOn(api, TODAY);
    const copy = await draftOf(api, { copiedFrom: first.record.id });

    expect(copy.record.copiedFrom).toEqual({ id: first.record.id, number: first.record.number });
    expect(await detailOf(made(api, { copiedFrom: newFiledId('orders', TODAY, newId()) }))).toEqual(
      [400, null],
    );
    expect((await draftOf(api)).record).not.toHaveProperty('copiedFrom');
    // a link that names no day is one of none
    expect(await detailOf(made(api, { copiedFrom: 'nope' }))).toEqual([400, null]);
    expect((await draftOf(api, { note: 'Giao sớm' })).record.note).toBe('Giao sớm');
  });

  it('An order’s own date and planned day are kept, and refused outside what the shared judges allow, at the add and at the save', async () => {
    const api = fake('', held);
    const behind = addDays(TODAY, -3);
    const dated = await draftOf(api, { orderedOn: behind, deliverOn: TODAY });

    expect(dated.record).toMatchObject({ day: TODAY, orderedOn: behind, deliverOn: TODAY });
    expect(await detailOf(made(api, { orderedOn: addDays(TODAY, -8) }))).toEqual([
      400,
      ORDER_DATE_REFUSED,
    ]);
    expect(await detailOf(made(api, { deliverOn: addDays(TODAY, 61) }))).toEqual([
      400,
      DELIVER_DATE_REFUSED,
    ]);
    expect(await detailOf(made(api, { orderedOn: behind, deliverOn: addDays(TODAY, -5) }))).toEqual(
      [400, DELIVER_DATE_REFUSED],
    );
    const again = (more: Record<string, unknown>, version = dated.v) => ({
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [{ productId: DEMO_PRODUCTS[1].id, quantity: 3 }],
      extra: {},
      version,
      ...more,
    });
    expect(
      await detailOf(api.saveOrder(dated.record.id, again({ orderedOn: addDays(TODAY, 2) }))),
    ).toEqual([400, ORDER_DATE_REFUSED]);
    // the planned day stored is judged against the date the save leaves
    expect(await detailOf(api.saveOrder(dated.record.id, again({ orderedOn: TODAY })))).toBeNull();
    const now = await orderAt(api, TODAY, dated.record.id);
    expect(now.record).toMatchObject({ deliverOn: TODAY, lines: [{ quantity: 3 }] });
    expect(now.record).not.toHaveProperty('orderedOn');
    expect(
      await detailOf(
        api.saveOrder(dated.record.id, again({ deliverOn: addDays(TODAY, 61) }, now.v)),
      ),
    ).toEqual([400, DELIVER_DATE_REFUSED]);
    expect(await api.saveOrder(dated.record.id, again({ deliverOn: '' }, now.v))).toMatchObject({
      kind: 'done',
    });
    expect((await orderAt(api, TODAY, dated.record.id)).record).not.toHaveProperty('deliverOn');
    // the unmoved planned day is the one judged when the save names none
    const planned = await draftOf(api, { orderedOn: behind, deliverOn: behind });
    expect(
      await detailOf(api.saveOrder(planned.record.id, again({ orderedOn: TODAY }, planned.v))),
    ).toEqual([400, DELIVER_DATE_REFUSED]);
  });

  it('A walk-in buyer is kept as a copy with no id, a body naming neither buyer is a 400, and the order is confirmed, sent and delivered with no customer record', async () => {
    const api = fake('', held);
    const draft = await draftOf(
      api,
      {},
      { walkIn: { name: 'Khách lẻ', phone: '0900000001', address: 'Số 1' } },
    );

    expect(draft.record.customer).toEqual({
      walkIn: true,
      name: 'Khách lẻ',
      extra: { phone: '0900000001', address: 'Số 1' },
    });
    expect(await status(made(api, {}, {}))).toBe(400);
    const sent = await confirmThenSend(api, draft.record.id, give('', draft.v));
    if (sent.kind !== 'done' || !sent.doc.request) throw new Error('the order was sent');
    const { id } = sent.doc.request.record;
    expect(sent.doc.request.record.customer).toMatchObject({ walkIn: true, name: 'Khách lẻ' });
    // a driver who may see and change customers has no record to fix a walk-in's delivery by
    const person = await personOf(api, driver.id);
    expect(
      await api.saveEmployee(driver.id, {
        version: person.version,
        name: person.employee.name,
        extra: person.employee.extra,
        permissions: { 'customers.canView': true, 'customers.canEdit': true },
      }),
    ).toMatchObject({ kind: 'saved' });
    held.client = `fake.session.${driver.id}`;
    try {
      const asked = await api.askPhotoAddress(id, photoAddressRequestOf(DEMO_WALK_PROOF));
      await api.putPhoto(asked.kind === 'address' ? asked.url : '', DEMO_WALK_PROOF);
      expect(await api.deliver(id, { version: await versionAt(api, TODAY, id) })).toMatchObject({
        kind: 'done',
      });
    } finally {
      held.client = 'fake.session';
    }
  });

  it('A customer’s book of other addresses stays in the book: the order’s and the delivery’s copies hold the main one only', async () => {
    const api = fake('', held);
    const added = await api.addCustomer({
      code: 'kh-77',
      name: 'Nhiều nơi',
      extra: { address: 'Chính', addresses: [{ address: 'Phụ' }] },
    });
    if (added.kind !== 'added') throw new Error('it is added');
    const draft = await draftOf(api, {}, { customerId: added.doc.record.id });

    expect(draft.record.customer).toMatchObject({ code: 'KH-77', extra: { address: 'Chính' } });
    expect(draft.record.customer.extra).not.toHaveProperty('addresses');
    expect((await docsIn(api, 'customers')).at(-1)?.record.extra).toHaveProperty('addresses');
  });

  it('A delivery goes to the place chosen at the send, with its map link, the order’s own copy unchanged; its order link carries the order’s own date', async () => {
    const api = fake('', held);
    const behind = addDays(TODAY, -2);
    const draft = await draftOf(api, { orderedOn: behind });
    const place = { address: 'Nơi khác 5', mapUrl: 'https://maps.google.com/?q=5' };
    const sent = await confirmThenSend(api, draft.record.id, give('', draft.v, { place }));
    if (sent.kind !== 'done' || !sent.doc.request) throw new Error('the order was sent');
    const { record } = sent.doc.request;

    expect(record.customer.extra).toMatchObject(place);
    expect(record.order).toMatchObject({ id: draft.record.id, orderedOn: behind });
    expect((await orderAt(api, TODAY, draft.record.id)).record.customer.extra).not.toMatchObject(
      place,
    );
    // a request is moved no earlier than the order’s own date
    expect(
      await status(
        api.moveDelivery(record.id, {
          version: await versionAt(api, TODAY, record.id),
          day: addDays(behind, -1),
        }),
      ),
    ).toBe(400);
    // a place with no link takes the copy’s link away; an order with no date of its own has no date in its link
    const plain = await draftOf(api);
    const sentPlain = await confirmThenSend(
      api,
      plain.record.id,
      give('', plain.v, { place: { address: 'Chỉ chữ' } }),
    );
    if (sentPlain.kind !== 'done' || !sentPlain.doc.request) throw new Error('the order was sent');
    expect(sentPlain.doc.request.record.order).not.toHaveProperty('orderedOn');
    expect(sentPlain.doc.request.record.customer.extra).not.toHaveProperty('mapUrl');
  });

  it('order-goods#5: an order by message whose driver has set off does not go back to draft, as at the BFF', async () => {
    const api = createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => null },
      cue: null,
      line: DEMO_WAREHOUSE_LINE,
    });
    const read = await api.getConfig();
    await api.saveConfig({ ...read.config, orderByMessage: true }, read.version);
    const bare = await draftOf(api, { lines: [], noLines: true, message: { text: '3 bao' } });
    const id = bare.record.id;
    const sent = await confirmThenSend(api, id, give(id, bare.v));
    if (sent.kind !== 'done' || !sent.doc.request) throw new Error('the order was given');
    const note = sent.doc.request.record.id;
    await api.moveDeliveryStatus(note, {
      version: await versionAt(api, TODAY, note),
      status: 'left',
    });
    const out = await orderAt(api, TODAY, id);
    expect(out.record).toMatchObject({ goods: 'out' });
    expect((await api.reopenOrder(id, { version: out.v })).kind).toBe('conflict');
  });

  it('A confirmed order goes back to draft over its version: with a request waiting it is cancelled, with none it stands alone, and an order that cannot go back, or a version that moved, is answered as the BFF does', async () => {
    const api = fake('', held);
    const alone = await draftOf(api);
    const confirmed = await api.confirmOrder(alone.record.id, { version: alone.v });
    if (confirmed.kind !== 'done') throw new Error('the order was confirmed');

    // a version that moved: an order already back at draft is answered as it stands, any other is a conflict
    expect(await api.reopenOrder(alone.record.id, { version: alone.v })).toMatchObject({
      kind: 'conflict',
    });
    const back = await api.reopenOrder(alone.record.id, { version: confirmed.doc.v });
    expect(back).toMatchObject({
      kind: 'done',
      doc: { record: { id: alone.record.id, state: 'draft', request: null } },
    });
    expect(back.kind === 'done' ? back.doc.record : null).not.toHaveProperty('confirmedOn');
    expect(await api.reopenOrder(alone.record.id, { version: confirmed.doc.v })).toMatchObject({
      kind: 'done',
      doc: { record: { state: 'draft', request: null } },
    });
    // a draft cannot go back again
    const read = await orderAt(api, TODAY, alone.record.id);
    expect(await api.reopenOrder(alone.record.id, { version: read.v })).toMatchObject({
      kind: 'conflict',
    });

    // sent: its waiting request is cancelled
    const draft = await draftOf(api);
    const sent = await confirmThenSend(api, draft.record.id, give('', draft.v));
    if (sent.kind !== 'done' || !sent.doc.request) throw new Error('the order was sent');
    const reopened = await api.reopenOrder(draft.record.id, { version: sent.doc.v });
    expect(reopened).toMatchObject({
      kind: 'done',
      doc: { record: { state: 'draft', request: null } },
    });
    expect((await deliveryAt(api, TODAY, sent.doc.request.record.id)).record.state).toBe(
      'cancelled',
    );

    // delivered in part: it cannot go back
    const part = await draftOf(api);
    const given = await confirmThenSend(api, part.record.id, give('', part.v));
    if (given.kind !== 'done' || !given.doc.request) throw new Error('the order was sent');
    const requestId = given.doc.request.record.id;
    held.client = `fake.session.${driver.id}`;
    try {
      const asked = await api.askPhotoAddress(requestId, photoAddressRequestOf(DEMO_WALK_PROOF));
      await api.putPhoto(asked.kind === 'address' ? asked.url : '', DEMO_WALK_PROOF);
      await api.deliver(requestId, { version: await versionAt(api, TODAY, requestId) });
    } finally {
      held.client = 'fake.session';
    }
    const delivered = await orderAt(api, TODAY, part.record.id);
    expect(await api.reopenOrder(part.record.id, { version: delivered.v })).toMatchObject({
      kind: 'conflict',
    });
    // a driver does not edit orders
    held.client = `fake.session.${driver.id}`;
    try {
      expect(await status(api.reopenOrder(part.record.id, { version: delivered.v }))).toBe(403);
    } finally {
      held.client = 'fake.session';
    }
  });

  it('A payment is recorded on a sent order and cancelled by its id: the state follows, a press again with the same id is answered as it stands, and a draft, a sum past what is left, a day not today or a week back, a driver and a payment not held are answered as the BFF does', async () => {
    const api = fake('', held);
    const draft = await draftOf(api);
    const other = await draftOf(api);
    const sent = await confirmThenSend(api, other.record.id, give('', other.v));
    if (sent.kind !== 'done') throw new Error('the order was sent');
    const total = sent.doc.record.total;
    const ask = (over: object = {}) => ({
      id: newId(),
      amount: 1,
      day: TODAY,
      method: 'transfer' as const,
      ...over,
    });

    // a draft takes none: a conflict with the order as it stands
    expect(await api.recordPayment(draft.record.id, ask())).toMatchObject({ kind: 'conflict' });

    // part, then the rest; the sums count
    const first = ask({ amount: 1, note: 'đợt 1' });
    const part = await api.recordPayment(sent.doc.record.id, first);
    if (part.kind !== 'done') throw new Error('the payment was recorded');
    expect(part.doc!.record.payments).toHaveLength(1);
    expect(part.doc!.record.payments?.[0]).toMatchObject({ amount: 1, note: 'đợt 1' });
    expect(part.doc!.request).toBeNull();
    // pressed again with the same id: as it stands
    const again = await api.recordPayment(sent.doc.record.id, first);
    if (again.kind !== 'done') throw new Error('the press was answered');
    expect(again.doc!.record.payments).toHaveLength(1);
    const rest = await api.recordPayment(sent.doc.record.id, ask({ amount: total! - 1 }));
    if (rest.kind !== 'done') throw new Error('the rest was recorded');
    expect(rest.doc!.record.payments).toHaveLength(2);

    // past what is left, another day than the window allows, no payment at all: a 400
    expect(await status(api.recordPayment(sent.doc.record.id, ask()))).toBe(400);
    const fresh = await draftOf(api);
    const freshSent = await confirmThenSend(api, fresh.record.id, give('', fresh.v));
    if (freshSent.kind !== 'done') throw new Error('the order was sent');
    expect(await status(api.recordPayment(fresh.record.id, ask({ day: addDays(TODAY, 2) })))).toBe(
      400,
    );
    expect(await status(api.recordPayment(fresh.record.id, ask({ day: addDays(TODAY, -8) })))).toBe(
      400,
    );
    expect(await status(api.recordPayment(fresh.record.id, { amount: 0 } as never))).toBe(400);

    // one is cancelled by its id, once, with its reason; the sum no longer counts it
    const [one] = rest.doc!.record.payments!;
    const cancelled = await api.cancelPayment(sent.doc.record.id, one.id, { reason: 'sai' });
    if (cancelled.kind !== 'done') throw new Error('the payment was cancelled');
    expect(cancelled.doc!.record.payments?.[0]?.cancelled).toMatchObject({ reason: 'sai' });
    const twice = await api.cancelPayment(sent.doc.record.id, one.id, { reason: 'khác' });
    if (twice.kind !== 'done') throw new Error('the press was answered');
    expect(twice.doc!.record.payments?.[0]?.cancelled?.reason).toBe('sai');
    expect(await status(api.cancelPayment(sent.doc.record.id, newId(), {}))).toBe(404);
    expect(await status(api.cancelPayment(draft.record.id, newId(), {}))).toBe(404);
    expect(await status(api.cancelPayment(sent.doc.record.id, one.id, { reason: ' ' }))).toBe(400);

    // the history says both acts, and a driver may do neither
    const lines = (await api.orderHistory(sent.doc.record.id)).lines.map((line) => line.action);
    expect(lines).toContain('order.payment');
    expect(lines).toContain('order.paymentCancel');
    held.client = `fake.session.${driver.id}`;
    try {
      expect(await status(api.recordPayment(sent.doc.record.id, ask()))).toBe(403);
      expect(await status(api.cancelPayment(sent.doc.record.id, one.id, {}))).toBe(403);
    } finally {
      held.client = 'fake.session';
    }
  });

  it('given-status#9: a give, a confirm with a driver and a carrier’s send land the order on the step the company named as given, as the BFF does; a company with none keeps the step', async () => {
    const api = fake('', { ...held, operator: 'fake.operator' });
    const given = {
      ...DEMO_PREPARED_LINE,
      stock: undefined,
      given: {
        ...DEMO_PREPARED_LINE.given,
        order: { word: { vi: 'Đã giao cho tài xế', en: 'Given' } },
      },
    };
    const saved = await api.setFlow(DEMO_CODE, { line: given, version: null });
    expect(saved.kind).toBe('saved');
    const stepOf = async (id: string) => (await orderAt(api, TODAY, id)).record.status;

    // the confirm with a driver and a day lands on it, and the request is as before
    const first = await draftOf(api);
    const confirmed = await confirmThenSend(api, first.record.id, give(first.record.id, first.v));
    if (confirmed.kind !== 'done') throw new Error('the order was confirmed and given');
    expect(confirmed.doc.record).toMatchObject({ state: 'confirmed', status: 'given' });
    expect(confirmed.doc.record.request).not.toHaveProperty('from');

    // a confirmed order at "Đã soạn hàng" is given from there, and the request names where it was given from
    const second = await draftOf(api);
    const alone = await api.confirmOrder(second.record.id, { version: second.v });
    if (alone.kind !== 'done') throw new Error('the order was confirmed');
    const prepared = await api.moveOrderStatus(second.record.id, {
      version: alone.doc.v,
      status: 'prepared',
    });
    if (prepared.kind !== 'done') throw new Error('the order was prepared');
    const sent = await api.sendOrder(second.record.id, give(second.record.id, prepared.doc.v));
    if (sent.kind !== 'done') throw new Error('the order was given');
    expect(sent.doc.record).toMatchObject({
      status: 'given',
      request: { from: 'prepared' },
    });

    // a carrier's send lands on the step where the goods have left
    const third = await draftOf(api);
    const kept = await api.confirmOrder(third.record.id, { version: third.v });
    if (kept.kind !== 'done') throw new Error('the order was confirmed');
    const out = await api.sendOrderOutside(third.record.id, {
      version: kept.doc.v,
      outside: { how: 'carrier', carrier: 'Bưu điện' },
    });
    if (out.kind !== 'done') throw new Error('the order was sent');
    expect(await stepOf(third.record.id)).toBe('left');

    // none given: the step stays
    await api.setFlow(DEMO_CODE, {
      line: DEMO_PREPARED_LINE,
      version: saved.kind === 'saved' ? saved.doc.version : null,
    });
    const fourth = await draftOf(api);
    const kept2 = await confirmThenSend(api, fourth.record.id, give(fourth.record.id, fourth.v));
    if (kept2.kind !== 'done') throw new Error('the order was confirmed and given');
    expect(kept2.doc.record.status).not.toBe('given');
  });

  it('given-status#10: a note cancelled puts an order its give landed on the given step back where it was given from, as the BFF does; no given step writes no mark', async () => {
    const api = fake('', { ...held, operator: 'fake.operator' });
    const own = {
      ...DEFAULT_LINE,
      given: { ...DEFAULT_LINE.given, order: { word: { vi: 'Đã giao cho tài xế', en: 'Given' } } },
    };
    const saved = await api.setFlow(DEMO_CODE, { line: own, version: null });
    expect(saved.kind).toBe('saved');
    const first = await draftOf(api);
    let doc = await api.confirmOrder(first.record.id, { version: first.v });
    if (doc.kind !== 'done') throw new Error('the order was confirmed');
    for (const status of ['accepted', 'ready']) {
      const moved = await api.moveOrderStatus(first.record.id, { version: doc.doc.v, status });
      if (moved.kind !== 'done') throw new Error('the order was moved');
      doc = moved;
    }
    const sent = await api.sendOrder(first.record.id, give(first.record.id, doc.doc.v));
    if (sent.kind !== 'done') throw new Error('the order was given');
    expect(sent.doc.record).toMatchObject({
      status: 'given',
      request: { from: 'ready', landed: true },
    });
    const note = await deliveryAt(api, TODAY, sent.doc.record.request!.id);
    const cancelled = await api.cancelDelivery(note.record.id, { version: note.v });
    if (cancelled.kind !== 'done') throw new Error('the note was cancelled');
    expect((await orderAt(api, TODAY, first.record.id)).record).toMatchObject({
      state: 'confirmed',
      status: 'ready',
      request: null,
    });

    await api.setFlow(DEMO_CODE, {
      line: DEFAULT_LINE,
      version: saved.kind === 'saved' ? saved.doc.version : null,
    });
    const second = await draftOf(api);
    const plain = await confirmThenSend(api, second.record.id, give(second.record.id, second.v));
    if (plain.kind !== 'done') throw new Error('the order was given');
    expect(plain.doc.record.request).not.toHaveProperty('landed');
  });

  it('An order is handed over outside over its version: at the counter it is delivered at once, with a carrier it is sent and later confirmed delivered, with no delivery made; a draft, a version that moved, an order already out, a driver and a request that is none are answered as the BFF does', async () => {
    const api = fake('', held);
    const confirmedOf = async () => {
      const draft = await draftOf(api);
      const confirmed = await api.confirmOrder(draft.record.id, { version: draft.v });
      if (confirmed.kind !== 'done') throw new Error('the order was confirmed');
      return { draft, confirmed: confirmed.doc };
    };
    const counter = { how: 'counter' } as const;
    const carrier = { how: 'carrier', carrier: 'Giao Hàng Nhanh', code: 'GHN-1' } as const;

    // a draft is not offered it
    const first = await draftOf(api);
    expect(
      await api.sendOrderOutside(first.record.id, { version: first.v, outside: counter }),
    ).toMatchObject({ kind: 'conflict' });

    // at the counter: delivered at once, no delivery; pressed again over the old version it is answered as it stands
    const { draft, confirmed } = await confirmedOf();
    const given = await api.sendOrderOutside(draft.record.id, {
      version: confirmed.v,
      outside: counter,
    });
    if (given.kind !== 'done') throw new Error('the order was handed over');
    expect(given.doc.record).toMatchObject({ state: 'fulfilled', outside: counter, request: null });
    expect(given.doc.request).toBeNull();
    expect(
      await api.sendOrderOutside(draft.record.id, { version: confirmed.v, outside: counter }),
    ).toMatchObject({ kind: 'done', doc: { record: { state: 'fulfilled' } } });
    expect(
      await api.sendOrderOutside(draft.record.id, { version: confirmed.v, outside: carrier }),
    ).toMatchObject({ kind: 'conflict' });
    expect(
      await api.sendOrderOutside(draft.record.id, { version: given.doc.v, outside: counter }),
    ).toMatchObject({ kind: 'conflict' });

    // with a carrier: sent ("Đã gửi"), the give refused, then confirmed delivered; again over the old version it stands
    const second = await confirmedOf();
    const sentOut = await api.sendOrderOutside(second.draft.record.id, {
      version: second.confirmed.v,
      outside: carrier,
    });
    if (sentOut.kind !== 'done') throw new Error('the order was sent');
    expect(sentOut.doc.record).toMatchObject({
      state: 'confirmed',
      status: 'left',
      outside: carrier,
      request: null,
    });
    expect(await api.sendOrder(second.draft.record.id, give('', sentOut.doc.v))).toMatchObject({
      kind: 'conflict',
    });
    expect(
      await api.outsideDelivered(second.draft.record.id, { version: second.confirmed.v }),
    ).toMatchObject({ kind: 'conflict' });
    const finished = await api.outsideDelivered(second.draft.record.id, {
      version: sentOut.doc.v,
    });
    if (finished.kind !== 'done') throw new Error('the order was delivered');
    expect(finished.doc.record).toMatchObject({ state: 'fulfilled', outside: carrier });
    expect(finished.doc.record).not.toHaveProperty('status');
    expect(
      await api.outsideDelivered(second.draft.record.id, { version: sentOut.doc.v }),
    ).toMatchObject({ kind: 'done', doc: { record: { state: 'fulfilled' } } });
    expect(
      await api.outsideDelivered(second.draft.record.id, { version: finished.doc.v }),
    ).toMatchObject({ kind: 'conflict' });

    // delivered with no carrier named (the counter) is no sent order: a conflict over the version that moved
    expect(await api.outsideDelivered(draft.record.id, { version: confirmed.v })).toMatchObject({
      kind: 'conflict',
    });

    // the history names how it left, never the code
    const lines = (await api.orderHistory(second.draft.record.id)).lines;
    expect(lines.find((line) => line.action === 'order.outside')).toMatchObject({
      outside: { how: 'carrier', carrier: 'Giao Hàng Nhanh' },
    });
    expect(JSON.stringify(lines)).not.toContain('GHN-1');
    expect(lines.some((line) => line.action === 'order.outside-done')).toBe(true);

    // the reopen takes it back to draft and drops the hand-over
    const third = await confirmedOf();
    const away = await api.sendOrderOutside(third.draft.record.id, {
      version: third.confirmed.v,
      outside: { how: 'carrier', carrier: 'Bưu điện' },
    });
    if (away.kind !== 'done') throw new Error('the order was sent');
    const back = await api.reopenOrder(third.draft.record.id, { version: away.doc.v });
    if (back.kind !== 'done') throw new Error('the order was reopened');
    expect(back.doc.record).toMatchObject({ state: 'draft' });
    expect(back.doc.record).not.toHaveProperty('outside');

    // an order with a waiting delivery is not offered it
    const fourth = await draftOf(api);
    const withRequest = await confirmThenSend(api, fourth.record.id, give('', fourth.v));
    if (withRequest.kind !== 'done') throw new Error('the order was given');
    expect(
      await api.sendOrderOutside(fourth.record.id, {
        version: withRequest.doc.v,
        outside: counter,
      }),
    ).toMatchObject({ kind: 'conflict' });

    // a request that is no request is a 400, and a driver does not edit orders
    expect(
      await status(
        api.sendOrderOutside(first.record.id, {
          version: first.v,
          outside: { how: 'car' } as never,
        }),
      ),
    ).toBe(400);
    expect(await status(api.outsideDelivered(first.record.id, { version: 1 as never }))).toBe(400);
    held.client = `fake.session.${driver.id}`;
    try {
      expect(
        await status(api.sendOrderOutside(first.record.id, { version: first.v, outside: counter })),
      ).toBe(403);
      expect(await status(api.outsideDelivered(first.record.id, { version: first.v }))).toBe(403);
    } finally {
      held.client = 'fake.session';
    }
  });

  it('puts the carrier and code of an order sent right over the version read, with a line saying from what to what', async () => {
    const api = fake('', held);
    const draft = await draftOf(api);
    const confirmed = await api.confirmOrder(draft.record.id, { version: draft.v });
    if (confirmed.kind !== 'done') throw new Error('the order was confirmed');
    const id = draft.record.id;
    const first = { how: 'carrier', carrier: 'Giao Hàng Nhanh', code: 'GHN-1' } as const;
    const right = { how: 'carrier', carrier: 'Chành xe' } as const;
    const mend = (version: string) => api.mendCarrier(id, { version, outside: right });
    // not sent yet: a conflict
    expect(await mend(confirmed.doc.v)).toMatchObject({ kind: 'conflict' });
    const sent = await api.sendOrderOutside(id, { version: confirmed.doc.v, outside: first });
    if (sent.kind !== 'done') throw new Error('the order was sent');
    expect(await mend(confirmed.doc.v)).toMatchObject({ kind: 'conflict' });
    const mended = await mend(sent.doc.v);
    if (mended.kind !== 'done') throw new Error('the carrier was changed');
    expect(mended.doc.record.outside).toEqual(right);
    // pressed again over the old version: as it stands, with no second line
    expect(await mend(sent.doc.v)).toMatchObject({ kind: 'done', doc: { v: mended.doc.v } });
    const lines = (await api.orderHistory(id)).lines.filter(
      (line) => line.action === 'order.carrier',
    );
    expect(lines.map((line) => line.mended)).toEqual([
      { carrier: { from: first.carrier, to: right.carrier }, code: { from: first.code } },
    ]);
  });

  it('An order’s waiting note is marked delivered by the office over the order’s version only where a list names who may: the note carries who marked it, the order follows; with none, the owner’s press too, a press again, a version that moved, an order with no note, a draft, a driver and a request that is none are answered as the BFF does', async () => {
    const api = fake('', held);
    const sentOf = async () => {
      const draft = await draftOf(api);
      const sent = await confirmThenSend(api, draft.record.id, give('', draft.v));
      if (sent.kind !== 'done') throw new Error('the order was given');
      return sent.doc;
    };
    const first = await sentOf();
    // no list: the note is its driver's alone, the owner's press refused too, the note and the order untouched
    expect(await status(api.markDelivered(first.record.id, { version: first.v }))).toBe(403);
    expect(
      (await orderDocsOn(api, TODAY)).find((one) => one.record.id === first.record.id),
    ).toMatchObject({ record: { state: 'confirmed' } });

    // named: the owner always may
    await api.savePresses({
      presses: { 'request/delivered': { departments: [], people: [], without: [] } },
      version: null,
    });

    // a version that moved, over a note still waiting, is a conflict
    expect(await api.markDelivered(first.record.id, { version: OLD })).toMatchObject({
      kind: 'conflict',
    });
    const done = await api.markDelivered(first.record.id, { version: first.v });
    if (done.kind !== 'done') throw new Error('the note was marked delivered');
    expect(done.doc.record).toMatchObject({ state: 'fulfilled' });
    expect(done.doc.request?.record).toMatchObject({
      id: first.record.request!.id,
      state: 'delivered',
      markedBy: { name: expect.any(String) as string },
    });
    // the office took no picture of it
    expect(await api.getDeliveryPhoto(first.record.request!.id)).toEqual({ photos: [] });
    // pressed again over the old version: as it stands; over the new one, nothing waits
    expect(await api.markDelivered(first.record.id, { version: first.v })).toMatchObject({
      kind: 'done',
      doc: { record: { state: 'fulfilled' } },
    });
    expect(await api.markDelivered(first.record.id, { version: done.doc.v })).toMatchObject({
      kind: 'conflict',
    });
    const lines = (await api.orderHistory(first.record.id)).lines;
    // one line for the press and one for the rule that finished the order
    expect(
      lines.filter((line) => line.action === 'order.delivered' && line.ruled === undefined),
    ).toHaveLength(1);
    expect(
      lines.filter((line) => line.action === 'order.delivered' && line.ruled !== undefined),
    ).toHaveLength(1);

    // a draft, and a confirmed order with no note, wait for nobody
    const draft = await draftOf(api);
    expect(await api.markDelivered(draft.record.id, { version: draft.v })).toMatchObject({
      kind: 'conflict',
    });
    const bare = await draftOf(api);
    const confirmed = await api.confirmOrder(bare.record.id, { version: bare.v });
    if (confirmed.kind !== 'done') throw new Error('the order was confirmed');
    expect(confirmed.doc.record.request).toBeNull();
    expect(await api.markDelivered(bare.record.id, { version: confirmed.doc.v })).toMatchObject({
      kind: 'conflict',
    });

    // a request that is no request is a 400, and a driver does not edit orders
    const last = await sentOf();
    expect(await status(api.markDelivered(last.record.id, { version: 1 as never }))).toBe(400);
    held.client = `fake.session.${driver.id}`;
    try {
      expect(await status(api.markDelivered(last.record.id, { version: last.v }))).toBe(403);
    } finally {
      held.client = 'fake.session';
    }
  });

  it('An order is marked urgent and taken off urgent over its version: a draft and a sent order alike, the waiting request carrying the flag in its copy; a version that moved, a finished order, a driver and a wrong request are answered as the BFF does', async () => {
    const api = fake('', held);
    const draft = await draftOf(api);

    // a draft: the flag is set, and taken off again
    const marked = await api.markOrderUrgent(draft.record.id, { version: draft.v, urgent: true });
    if (marked.kind !== 'done') throw new Error('the order was marked');
    expect(marked.doc.record.urgent).toBe(true);
    const off = await api.markOrderUrgent(draft.record.id, {
      version: marked.doc.v,
      urgent: false,
    });
    if (off.kind !== 'done') throw new Error('the mark was taken off');
    expect(off.doc.record).not.toHaveProperty('urgent');

    // a version that moved: one already as asked is answered as it stands, any other is a conflict
    expect(
      await api.markOrderUrgent(draft.record.id, { version: draft.v, urgent: false }),
    ).toMatchObject({ kind: 'done' });
    expect(
      await api.markOrderUrgent(draft.record.id, { version: draft.v, urgent: true }),
    ).toMatchObject({ kind: 'conflict' });

    // sent: its waiting request's copy of the order carries the flag, and loses it
    const other = await draftOf(api);
    const sent = await confirmThenSend(api, other.record.id, give('', other.v));
    if (sent.kind !== 'done' || !sent.doc.request) throw new Error('the order was sent');
    const flagged = await api.markOrderUrgent(other.record.id, {
      version: sent.doc.v,
      urgent: true,
    });
    if (flagged.kind !== 'done') throw new Error('the order was marked');
    expect(flagged.doc.request?.record.order.urgent).toBe(true);
    expect((await deliveryAt(api, TODAY, sent.doc.request.record.id)).record.order.urgent).toBe(
      true,
    );
    const unflagged = await api.markOrderUrgent(other.record.id, {
      version: flagged.doc.v,
      urgent: false,
    });
    if (unflagged.kind !== 'done') throw new Error('the mark was taken off');
    expect(
      (await deliveryAt(api, TODAY, sent.doc.request.record.id)).record.order,
    ).not.toHaveProperty('urgent');

    // a cancelled order is finished: a conflict
    const gone = await draftOf(api);
    const cancelled = await api.cancelOrder(gone.record.id, { version: gone.v });
    if (cancelled.kind !== 'done') throw new Error('the order was cancelled');
    expect(
      await api.markOrderUrgent(gone.record.id, { version: cancelled.doc.v, urgent: true }),
    ).toMatchObject({ kind: 'conflict' });

    // a request that is no request is a 400, and a driver does not edit orders
    expect(
      await status(
        api.markOrderUrgent(draft.record.id, { version: off.doc.v, urgent: 'yes' as never }),
      ),
    ).toBe(400);
    held.client = `fake.session.${driver.id}`;
    try {
      expect(
        await status(api.markOrderUrgent(draft.record.id, { version: off.doc.v, urgent: true })),
      ).toBe(403);
    } finally {
      held.client = 'fake.session';
    }
  });
});

describe('the fake Api’s inventory switch', () => {
  const root = { client: 'fake.session', operator: 'fake.operator' };
  const product = DEMO_PRODUCTS[1].id;

  it('stock-switch#3: a company that turned inventory off keeps no stock: its figures answer not kept, a count and goods taken in are a 400, and on again they are as left', async () => {
    const api = fake('', root);
    const counted = await api.countStock(product, { counted: 4_000, version: '' });
    expect(counted.kind).toBe('counted');
    const read = await api.getConfig();

    const off = await api.saveConfig({ ...read.config, stock: false }, read.version);
    expect(off.kind).toBe('saved');

    expect(await api.getStock(product)).toMatchObject({ kept: false, hand: 4_000 });
    expect(await status(api.countStock(product, { counted: 1_000, version: '' }))).toBe(400);
    expect(await status(api.receiveStock(product, { received: 1_000, version: '' }))).toBe(400);

    const now = await api.getConfig();
    await api.saveConfig({ ...now.config, stock: true }, now.version);
    expect(await api.getStock(product)).toMatchObject({ kept: true, hand: 4_000 });
  });

  it('stock-steps#1: with it off a confirm sets no goods aside, and on again the next confirm does', async () => {
    const held = { client: 'fake.session' };
    const api = createFakeApi({
      device: { authId: () => held.client, operatorAuthId: () => null },
      cue: null,
      line: DEMO_OWN_LINE,
    });
    const confirm = async () => {
      const made = await firstMade(
        api.createOrder({
          id: newFiledId('orders', DEMO_TODAY, newId()),
          customerId: DEMO_CUSTOMERS[0].id,
          lines: [{ productId: product, quantity: OWN_STOCK_QUANTITY }],
          extra: {},
        }),
      );
      const tungId = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id;
      await confirmThenSend(api, made.record.id, {
        id: deliveryId(),
        version: made.v,
        driverId: tungId,
        day: DEMO_TODAY,
      });
    };
    const read = await api.getConfig();
    await api.saveConfig({ ...read.config, stock: false }, read.version);
    await confirm();
    expect(await api.getStock(product)).toMatchObject({ held: 0 });

    const now = await api.getConfig();
    await api.saveConfig({ ...now.config, stock: true }, now.version);
    await confirm();
    expect((await api.getStock(product)).held).toBeGreaterThan(0);
  });

  it('stock-switch#3: a scene that turned it off opens with it off', async () => {
    const api = createFakeApi({
      device: { authId: () => root.client, operatorAuthId: () => null },
      cue: null,
      stock: 'off',
    });
    expect((await api.getConfig()).config.stock).toBe(false);
    expect(await status(api.countStock(product, { counted: 1_000, version: '' }))).toBe(400);
  });

  it('stock-switch#3: a company made in the console or approved from a sign-up starts with it off, and the data set’s own keep none chosen', async () => {
    const api = fake('', { operator: 'fake.operator' });
    const made = await api.makeClient('tin-phat', 'Tín Phát', 'Nguyễn Thị Hoa');
    expect(made.kind).toBe('made');
    expect((await api.getClientSettings('tin-phat')).config.stock).toBe(false);
    expect((await api.getClientSettings('hoa-sen')).config.stock).toBeUndefined();

    const waiting = DEMO_SIGN_UPS[0];
    expect((await api.approveSignUp(waiting.code)).kind).toBe('approved');
    expect((await api.getClientSettings(waiting.code)).config.stock).toBe(false);
  });
});

describe('the fake Api’s reconcile switch', () => {
  const root = { client: 'fake.session', operator: 'fake.operator' };
  const driver = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!.id;
  const asked = { delivered: [], waiting: [], handedIn: 0 };

  it('reconcile-toggle#9: a company that turned reconciling off is refused a close, nothing written, and on again closes', async () => {
    const api = fake('', root);
    const read = await api.getConfig();
    await api.saveConfig({ ...read.config, reconcile: false }, read.version);
    const before = await api.closedDaysCopy(DEMO_TODAY, '');
    const notes = await requestsOn(api, DEMO_TODAY);
    const request = closeRequestFor(driverDay(notes, driver), 0);

    await expect(api.closeDay(DEMO_TODAY, driver, request)).rejects.toMatchObject({
      status: 400,
      detail: RECONCILE_OFF,
    });
    expect(await api.closedDaysCopy(DEMO_TODAY, '')).toEqual(before);
    expect(await requestsOn(api, DEMO_TODAY)).toEqual(notes);

    const now = await api.getConfig();
    await api.saveConfig({ ...now.config, reconcile: true }, now.version);
    expect((await api.closeDay(DEMO_TODAY, driver, request)).kind).toBe('closed');
  });

  it('reconcile-toggle#9: a scene that turned it off opens with it off, a close refused', async () => {
    const api = createFakeApi({
      device: { authId: () => root.client, operatorAuthId: () => null },
      cue: null,
      reconcile: 'off',
    });
    expect((await api.getConfig()).config.reconcile).toBe(false);
    expect(await status(api.closeDay(DEMO_TODAY, driver, asked))).toBe(400);
  });
});

describe('the fake Api’s company as it is made', () => {
  it('starts with stock and reconciling off, as the server writes one, and keeps them on once its root turns them on', async () => {
    const api = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: null,
      firstSetup: 'open',
    });
    const made = await api.getConfig();
    expect(made.config.stock).toBe(false);
    expect(made.config.reconcile).toBe(false);

    await api.saveConfig({ ...made.config, stock: true, reconcile: true }, made.version);
    expect((await api.getConfig()).config).toMatchObject({ stock: true, reconcile: true });
  });
});

describe('the fake refuses what the server refuses', () => {
  const [lan, hung] = DEMO_EMPLOYEES;

  it('every call the server guards by a right is a 403 to a person who holds none', async () => {
    const held = { client: 'fake.session' };
    const api = fake('', held);
    const added = await api.addEmployee({ name: 'Mới', code: 'EMP-0400', extra: {} });
    if (added.kind !== 'added') throw new Error('a free code is added');
    held.client = `fake.session.${added.reply.employee.employee.id}`;

    for (const name of Object.keys(CALL_RIGHTS) as (keyof typeof CALL_RIGHTS)[]) {
      // refused before its arguments are read
      const calls = api as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
      expect(await status(calls[name]('x', {}, {})), name).toBe(403);
    }
  });

  it('a department, a position and a person’s own rights are the root’s to change', async () => {
    const held = { client: `fake.session.${lan.id}` };
    const api = fake('', held);
    const found = await personOf(api, hung.id);
    const save = { version: found.version, name: found.employee.name, extra: found.employee.extra };

    for (const change of [
      { departmentId: DEMO_STAFF_SETUP.departments[0].id },
      { positionId: null },
      { permissions: {} },
    ]) {
      expect(await status(api.saveEmployee(hung.id, { ...save, ...change }))).toBe(403);
    }
    // sent as they stand, they are no change
    const kept = await api.saveEmployee(hung.id, {
      ...save,
      departmentId: found.employee.department?.id,
      positionId: found.employee.position?.id,
      permissions: found.employee.permissions,
    });
    expect(kept.kind).toBe('saved');

    held.client = 'fake.session';
    const moved = await api.saveEmployee(hung.id, {
      ...save,
      version: (await personOf(api, hung.id)).version,
      departmentId: DEMO_STAFF_SETUP.departments[0].id,
      positionId: null,
      permissions: {},
    });
    expect(moved.kind === 'saved' && moved.doc.employee).toMatchObject({
      department: { id: DEMO_STAFF_SETUP.departments[0].id },
      position: null,
      permissions: {},
    });
    held.client = `fake.session.${lan.id}`;
    // to a person who holds no position, naming none is no change
    expect(
      await status(
        api.saveEmployee(hung.id, {
          ...save,
          version: (await personOf(api, hung.id)).version,
          positionId: null,
        }),
      ),
    ).toBe('answered');
  });

  it('an order cancelled by two people for two reasons is a conflict for the second', async () => {
    const api = fake('', { client: 'fake.session' });
    const draft = DEMO_ORDERS.find((one) => one.state === 'draft' && one.day === DEMO_TODAY)!;
    const { v } = await orderAt(api, draft.day, draft.id);

    expect((await api.cancelOrder(draft.id, { version: v, reason: 'đổi ý' })).kind).toBe('done');
    expect((await api.cancelOrder(draft.id, { version: v, reason: 'đổi ý' })).kind).toBe('done');
    expect((await api.cancelOrder(draft.id, { version: v, reason: 'hết hàng' })).kind).toBe(
      'conflict',
    );
  });

  it('a new order that is refused uses up no number', async () => {
    const api = fake('', { client: 'fake.session' });
    const order = () => ({
      id: newFiledId('orders', DEMO_TODAY, newId()),
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }],
      extra: {},
    });
    const before = await firstMade(api.createOrder(order()));

    expect(await status(api.createOrder({ ...order(), customerId: newId() }))).toBe(400);
    expect(await status(api.createOrder({ ...order(), lines: [] }))).toBe(400);

    // a save that names no buyer is refused too
    const buyerless = { version: before.v, lines: order().lines, extra: {} };
    expect(await status(api.saveOrder(before.record.id, buyerless))).toBe(400);

    const after = await firstMade(api.createOrder(order()));
    const count = (number: string) => Number(number.split('-').at(-1));
    expect(count(after.record.number)).toBe(count(before.record.number) + 1);
  });

  it('an import of customers or of products enters one line a record', async () => {
    const api = fake('', { client: 'fake.session' });
    await api.importCustomers([
      { code: 'kh-81', name: 'Một', extra: {} },
      { code: 'kh-82', name: 'Hai', extra: {} },
    ]);
    await api.importProducts([
      { code: 'vt-81', name: 'Ba', unit: 'bao', price: 1000, stocked: false, extra: {} },
    ]);
    // a file with no row that holds enters nothing
    await api.importCustomers([{ code: 'kh-81', name: 'Một', extra: {} }]);

    expect((await api.ownActs()).lines.map((line) => line.action)).toEqual([
      'product.import',
      'customer.import',
      'customer.import',
    ]);
  });

  it('a customer, a product or a person saved with an empty name is a 400, and stays as it was', async () => {
    const api = fake('', { client: 'fake.session' });
    const [customer] = await docsIn(api, 'customers');
    const [product] = await docsIn(api, 'products');
    const person = await personOf(api, hung.id);

    expect(
      await status(
        api.saveCustomer(customer.record.id, { version: customer.v, name: '', extra: {} }),
      ),
    ).toBe(400);
    expect(
      await status(
        api.saveProduct(product.record.id, {
          version: product.v,
          name: '',
          unit: 'bao',
          price: 1000,
          stocked: false,
          extra: {},
        }),
      ),
    ).toBe(400);
    expect(
      await status(api.saveEmployee(hung.id, { version: person.version, name: '', extra: {} })),
    ).toBe(400);

    expect((await docsIn(api, 'customers'))[0]).toEqual(customer);
    expect((await docsIn(api, 'products'))[0]).toEqual(product);
    expect((await personOf(api, hung.id)).employee.name).toBe(person.employee.name);
  });
});

describe('a company made from a group’s file in the fake', () => {
  const OWN_FIELD = {
    key: 'zone',
    label: { vi: 'Khu', en: 'Zone' },
    kind: 'text' as const,
    options: [],
    inList: false,
  };
  const SHOWN_ALL = { ...STARTING_SHOWN, flow: true };
  const api = () =>
    createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => 'fake.operator' },
      cue: null,
      storage: memory(),
    });
  const file = settingsFileOf(
    {
      settings: { ...DEMO_CONFIG, colour: '#2f7d6d' },
      shown: SHOWN_ALL,
      signInMethods: { code: true, email: true, qr: false, passkey: false },
      staffSwitches: DEMO_STAFF_SWITCHES,
      line: DEMO_OWN_LINE,
      departments: [{ name: 'Kho', permissions: { 'orders.canView': true } }],
      positions: [{ name: 'Trưởng kho', permissions: {} }],
      customFields: [OWN_FIELD],
      numbering: { prefix: 'NS', digits: 3 },
      customerFields: [OWN_FIELD],
      productFields: [OWN_FIELD],
      presses: { 'order/draft': ['Kho'] },
    },
    DEMO_CODE,
  );

  it('keeps the file’s departments, own fields and lists, under ids made there, as the server', async () => {
    const fake = api();

    await fake.makeClient('tu-tep', 'Hoa Sen', 'Hoa', undefined, file);

    const { setup } = await fake.getClientStaffSetup('tu-tep');
    expect(setup.departments.map(({ name }) => name)).toEqual(['Kho']);
    expect(setup.positions.map(({ name }) => name)).toEqual(['Trưởng kho']);
    expect(setup.customFields).toEqual([OWN_FIELD]);
    expect(setup.numbering).toEqual({ prefix: 'NS', digits: 3 });
    expect((await fake.getClientCustomerSetup('tu-tep')).setup.customFields).toEqual([OWN_FIELD]);
    expect((await fake.getClientProductSetup('tu-tep')).setup.customFields).toEqual([OWN_FIELD]);
    expect((await fake.getClientPresses('tu-tep')).presses).toEqual({
      'order/draft': { departments: [setup.departments[0].id], people: 0, without: 0 },
    });
  });

  it('starts with the parts the fake keeps by company', async () => {
    const fake = api();

    expect((await fake.makeClient('tu-tep', 'Hoa Sen', 'Hoa', undefined, file)).kind).toBe('made');

    expect((await fake.getClientSettings('tu-tep')).config).toMatchObject({
      name: 'Hoa Sen',
      colour: '#2f7d6d',
    });
    expect((await fake.getClientSignInMethods('tu-tep')).methods.email).toBe(true);
    expect((await fake.getStaffSwitches('tu-tep')).switches).toEqual(DEMO_STAFF_SWITCHES);
    expect((await fake.getFlow('tu-tep')).line).toEqual(DEMO_OWN_LINE);
    expect((await fake.getSettingsShown('tu-tep')).shown).toEqual(SHOWN_ALL);
  });

  it('a file with no part leaves the start as it is, and one refused makes nothing', async () => {
    const fake = api();

    await fake.makeClient('plain', 'Plain', 'Hoa', undefined, settingsFileOf({}, DEMO_CODE));
    expect((await fake.getFlow('plain')).version).toBeNull();

    await expect(fake.makeClient('bad', 'Bad', 'Hoa', undefined, '{')).rejects.toMatchObject({
      status: 400,
    });
    expect((await fake.listClients()).map(({ code }) => code)).not.toContain('bad');
  });
});

describe('a company’s lists of who presses, for the operator, in the fake', () => {
  const fakeOf = (operator: string | null) =>
    createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => operator },
      cue: null,
      storage: memory(),
    });

  it('saves over the version read, and refuses no operator, an unknown company and an unknown step', async () => {
    const api = fakeOf('fake.operator');
    const list = { departments: [] };
    const request = { presses: { 'order/draft': list }, version: null };

    const saved = await api.setClientPresses(DEMO_CODE, request);
    expect(saved.kind).toBe('saved');
    expect(await api.getClientPresses(DEMO_CODE)).toEqual(saved.kind === 'saved' && saved.doc);
    expect((await api.setClientPresses(DEMO_CODE, request)).kind).toBe('conflict');
    const nobody = { presses: {}, version: null };
    const { version } = await api.getClientPresses(DEMO_CODE);
    for (const [call, status] of [
      [() => api.getClientPresses('nobody'), 404],
      [() => api.setClientPresses('nobody', nobody), 404],
      [() => api.setClientPresses(DEMO_CODE, { presses: { x: list }, version }), 400],
      [() => api.setClientPresses(DEMO_CODE, { presses: { 'order/ghost': list }, version }), 400],
      [() => fakeOf(null).getClientPresses(DEMO_CODE), 401],
      [() => fakeOf(null).setClientPresses(DEMO_CODE, nobody), 401],
    ] as const) {
      await expect(call()).rejects.toMatchObject({ status });
    }
  });

  it('answers counts for people and keeps who the owner left out, over the operator’s save', async () => {
    const api = fakeOf('fake.operator');
    const [one, two] = [demoId(101), demoId(102)];
    const owners = { departments: [], people: [one], without: [] };
    await api.savePresses({ presses: { 'order/draft': owners }, version: null });
    const opened = await api.getClientPresses(DEMO_CODE);
    expect(opened.presses).toEqual({ 'order/draft': { departments: [], people: 1, without: 0 } });
    await api.savePresses({
      presses: { 'order/draft': { ...owners, without: [two] } },
      version: opened.version,
    });
    const mine = { 'order/draft': { departments: [] } };

    const late = await api.setClientPresses(DEMO_CODE, { presses: mine, version: opened.version });
    expect(late).toMatchObject({
      kind: 'conflict',
      current: { presses: { 'order/draft': { departments: [], people: 1, without: 1 } } },
    });
    const { version } = await api.getClientPresses(DEMO_CODE);
    await api.setClientPresses(DEMO_CODE, { presses: mine, version });

    expect((await api.getPresses()).presses).toEqual({
      'order/draft': { departments: [], people: [one], without: [two] },
    });
    await expect(
      api.setClientPresses(DEMO_CODE, { presses: { 'order/draft': owners }, version: null }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('answers a cued 409 with the lists now', async () => {
    const api = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => 'fake.operator' },
      cue: { call: 'setClientPresses', status: 409 },
      storage: memory(),
    });

    expect(await api.setClientPresses(DEMO_CODE, { presses: {}, version: null })).toEqual({
      kind: 'conflict',
      current: { presses: {}, version: null },
    });
  });
});

describe('the fake’s orders with fields of the company’s own', () => {
  const field = (key: string, onNote?: true) => ({
    key,
    label: { vi: key, en: key },
    kind: 'text' as const,
    options: [],
    inList: false,
    ...(onNote ? { onNote } : {}),
  });
  const VALUES = { channel: 'Zalo', memo: 'nội bộ' };
  const waiting = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;
  const of = async (api: Api, day: string, id: string) => {
    const read = await api.ordersCopy(day, '');
    if (!read.changed) throw new Error('a copy');
    return read.data.records.find(({ record }) => record.id === id)!;
  };
  const noteOf = async (api: Api) => {
    const read = await api.deliveriesCopy(madeOn(waiting.id)!, '');
    if (!read.changed) throw new Error('a copy');
    return read.data.records.find(({ record }) => record.id === waiting.id)!;
  };
  const ready = async () => {
    const device = { handle: 'fake.session' };
    const api = createFakeApi({
      device: { authId: () => device.handle, operatorAuthId: () => null },
      cue: parseCue(null),
    });
    await api.saveDocumentFields(
      'orders',
      { customFields: [field('channel', true), field('memo')] },
      '',
    );
    const order = await of(api, waiting.order.day, waiting.order.id);
    return { api, device, order };
  };

  it('writes the ticked values on the waiting note, answers the same values as they stand, and refuses a stale or cancelled order', async () => {
    const { api, order } = await ready();
    const { id, day } = order.record;
    const done = await api.saveOrderFields(id, { version: order.v, extra: VALUES });
    expect(done).toMatchObject({ kind: 'done' });
    expect((await noteOf(api)).record.order.extra).toEqual({ channel: 'Zalo' });
    const set = await of(api, day, id);
    expect(await api.saveOrderFields(id, { version: order.v, extra: VALUES })).toMatchObject({
      kind: 'done',
      doc: { v: set.v, request: null },
    });
    expect((await api.saveOrderFields(id, { version: order.v, extra: {} })).kind).toBe('conflict');
    expect(
      await api.saveOrderFields(id, { version: set.v, extra: { ...VALUES, memo: 'x' } }),
    ).toMatchObject({ kind: 'done', doc: { request: null } });
    const last = await of(api, day, id);
    await api.saveOrderFields(id, { version: last.v, extra: {} });
    expect((await noteOf(api)).record.order).not.toHaveProperty('extra');
    await expect(api.saveOrderFields(id, { version: last.v, extra: 1 as never })).rejects.toThrow();

    const bare = await of(api, day, id);
    await api.cancelOrder(id, { version: bare.v });
    const gone = await of(api, day, id);
    expect((await api.saveOrderFields(id, { version: gone.v, extra: VALUES })).kind).toBe(
      'conflict',
    );
  });

  it('changes a draft’s values, which has no note, and answers a cued conflict with the record', async () => {
    const { api } = await ready();
    const read = await api.ordersCopy(DEMO_TODAY, '');
    if (!read.changed) throw new Error('a copy');
    const draft = read.data.records.find(({ record }) => record.state === 'draft')!;
    expect(
      await api.saveOrderFields(draft.record.id, { version: draft.v, extra: VALUES }),
    ).toMatchObject({ kind: 'done', doc: { record: { extra: VALUES }, request: null } });
    for (const call of ['saveOrderFields', 'saveDeliveryFields'] as const) {
      const cued = createFakeApi({
        device: { authId: () => 'fake.session', operatorAuthId: () => null },
        cue: { call, status: 409 },
      });
      const answer =
        call === 'saveOrderFields'
          ? await cued.saveOrderFields(waiting.order.id, { version: draft.v, extra: {} })
          : await cued.saveDeliveryFields(waiting.id, { version: draft.v, extra: {} });
      expect(answer.kind).toBe('conflict');
    }
  });

  it('sends whoever has no right to orders none of the values, under a version of their own', async () => {
    const { api, device, order } = await ready();
    const { id, day } = order.record;
    await api.saveOrderFields(id, { version: order.v, extra: VALUES });
    const full = await api.ordersCopy(day, '');
    device.handle = `fake.session.${waiting.driver.id}`;
    const mine = await api.ordersCopy(day, '');
    expect(JSON.stringify(mine)).not.toContain('nội bộ');
    // a driver is sent no order: the sum to collect alone, no own field and the day read as empty, each said by its letter
    expect(mine).toMatchObject({ version: `${full.version}.c.f.w`, data: { records: [] } });
    expect((await api.ordersCopy(day, mine.version)).changed).toBe(false);
    expect((await api.ordersCopy(day, full.version)).changed).toBe(true);
    const moved = await api.checkCopies({ [dayCopy('orders', day)]: '' });
    expect(JSON.stringify(moved.moved)).not.toContain('nội bộ');
  });

  it('gives a note its own values, and changes them while it is not cancelled', async () => {
    const { api } = await ready();
    await api.saveDocumentFields('deliveries', { customFields: [field('crates')] }, '');
    const note = await noteOf(api);
    const done = await api.saveDeliveryFields(waiting.id, {
      version: note.v,
      extra: { crates: '4' },
    });
    expect(done).toMatchObject({ kind: 'done', doc: { record: { extra: { crates: '4' } } } });
    expect(
      await api.saveDeliveryFields(waiting.id, { version: note.v, extra: { crates: '4' } }),
    ).toMatchObject({ kind: 'done' });
    expect((await api.saveDeliveryFields(waiting.id, { version: note.v, extra: {} })).kind).toBe(
      'conflict',
    );
    await expect(
      api.saveDeliveryFields(waiting.id, { version: note.v, extra: 1 as never }),
    ).rejects.toThrow();
    const changed = await noteOf(api);
    await api.cancelDelivery(waiting.id, { version: changed.v, reason: 'x' });
    const gone = await noteOf(api);
    expect((await api.saveDeliveryFields(waiting.id, { version: gone.v, extra: {} })).kind).toBe(
      'conflict',
    );
  });

  it('gives a note the ticked values of the order as it is sent', async () => {
    const { api } = await ready();
    const made = await api.createOrder({
      id: newFiledId('orders', DEMO_TODAY, newId()),
      customerId: DEMO_CUSTOMERS[0].id,
      lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }],
      extra: VALUES,
    });
    if (made.kind !== 'done') throw new Error('made');
    const confirmed = await api.confirmOrder(made.doc.record.id, { version: made.doc.v });
    if (confirmed.kind !== 'done') throw new Error('confirmed');
    const given = await api.sendOrder(made.doc.record.id, {
      id: newFiledId('deliveries', DEMO_TODAY, newId()),
      version: confirmed.doc.v,
      driverId: waiting.driver.id,
      day: DEMO_TODAY,
      extra: { crates: '4' },
    });
    expect(given).toMatchObject({
      kind: 'done',
      doc: {
        request: { record: { order: { extra: { channel: 'Zalo' } }, extra: { crates: '4' } } },
      },
    });
  });
});

describe('the fake keeps what the BFF does at the edges of an act', () => {
  const tung = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
  const officeHandle = `fake.session.${DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0001')!.id}`;
  const driverHandle = `fake.session.${tung.id}`;
  const OLD = '01JABCDEFGHJKMNPQRSTVWXYZ0';
  const point = { lat: 10.86, lng: 106.63 };
  const waitingOfTung = async (api: ReturnType<typeof fake>) =>
    (await requestsOn(api, DEMO_TODAY)).filter(
      (one) => one.state === 'waiting' && one.driver.id === tung.id,
    );

  it('keeps a photo asked for and never arrived: listed on a cancelled note as an address that leads nowhere', async () => {
    const held = { client: driverHandle };
    const api = fake('', held);
    const [first] = await waitingOfTung(api);
    const ask = photoAddressRequestOf(DEMO_WALK_PROOF);
    const cancel = async (on: typeof api) => {
      const version = await versionAt(on, DEMO_TODAY, first.id);
      await on.cancelDelivery(first.id, { version });
    };

    // a photo never asked for cannot be said to have arrived
    expect(await status(api.photoSent(first.id, { id: newId() }))).toBe(400);
    const id = newId();
    await api.askPhotoAddress(first.id, { ...ask, id, place: { ...point, accuracy: 9, at: 1 } });
    held.client = officeHandle;
    await cancel(api);
    const shown = (await api.getDeliveryPhoto(first.id)).photos;
    expect(shown.map(({ url }) => url)).toEqual([
      `https://photos.invalid/never-arrived/${first.id}/${id}`,
    ]);
    // a cancelled note's photo answers its point alone too
    expect(shown[0].taken!.place).toStrictEqual(point);

    // a note cancelled before any photo was asked for takes its driver's first
    const other = { client: officeHandle };
    const second = fake('', other);
    await cancel(second);
    other.client = driverHandle;
    expect(await second.askPhotoAddress(first.id, { ...ask, id: newId() })).toMatchObject({
      kind: 'address',
    });
  });

  it('shows no photo of a note the office marked delivered until its driver sends one, and says where the day is closed', async () => {
    const marked = async () => {
      const held = { client: 'fake.session' };
      const api = fake('', held);
      const lists = await api.getPresses();
      await api.savePresses({
        presses: { 'request/delivered': { departments: [], people: [], without: [] } },
        version: lists.version,
      });
      const [note] = await waitingOfTung(api);
      const { v } = await orderAt(api, note.order.day, note.order.id);
      await api.markDelivered(note.order.id, { version: v });
      return { api, held, note };
    };

    const open = await marked();
    open.held.client = driverHandle;
    expect((await open.api.getDeliveryPhoto(open.note.id)).photos).toEqual([]);
    const id = newId();
    const ask = photoAddressRequestOf(DEMO_WALK_PROOF);
    await open.api.askPhotoAddress(open.note.id, { ...ask, id, confirm: true });
    await open.api.photoSent(open.note.id, { id });
    expect((await open.api.getDeliveryPhoto(open.note.id)).photos).toHaveLength(1);

    const closed = await marked();
    const day = driverDay(await requestsOn(closed.api, DEMO_TODAY), tung.id);
    const closing = closeRequestFor(day, day.collects ? 0 : undefined);
    expect((await closed.api.closeDay(DEMO_TODAY, tung.id, closing)).kind).toBe('closed');
    closed.held.client = driverHandle;
    expect(await closed.api.getDeliveryPhoto(closed.note.id)).toEqual({
      photos: [],
      closed: true,
    });
  });

  it('refuses the driver’s act to a root who is no person, and a carrier that says nothing', async () => {
    const api = fake('', { client: 'fake.session' });
    const [first] = await waitingOfTung(api);
    const [order] = DEMO_ORDERS;

    expect(await status(api.photoSent(first.id, { id: newId() }))).toBe(403);
    expect(
      await status(api.mendCarrier(order.id, { version: OLD, outside: { how: 'x' } } as never)),
    ).toBe(400);
  });

  it('meets a pin over a version that moved as a conflict, and keeps an order urgent as it is made', async () => {
    const api = fake('', { client: 'fake.session' });
    const [first] = await waitingOfTung(api);

    expect(await api.setPoint(first.id, { version: OLD, point })).toMatchObject({
      kind: 'conflict',
    });
    const made = await firstMade(
      api.createOrder({
        id: newFiledId('orders', DEMO_TODAY, newId()),
        customerId: DEMO_CUSTOMERS[0].id,
        lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }],
        urgent: true,
        extra: {},
      }),
    );
    expect(made.record.urgent).toBe(true);
  });

  it('counts the number a changed code frees as given', async () => {
    const api = fake('', { client: 'fake.session' });
    const [customer, other] = await docsIn(api, 'customers');
    const save = async (version: string, code: string) =>
      await api.saveCustomer(customer.record.id, {
        version,
        name: customer.record.name,
        code,
        extra: customer.record.extra,
      });

    const first = await save(customer.v, 'KH-090');
    if (first.kind !== 'saved') throw new Error('not saved');
    expect((await save(first.doc.v, 'KH-091')).kind).toBe('saved');
    expect(
      await status(save((await docIn(api, 'customers', customer.record.id)).v, other.record.code)),
    ).toBe(409);
  });

  it('names the person who arranged a day’s stops, and writes nothing for the order already stored', async () => {
    const held = { client: 'fake.session' };
    const api = fake('', held);
    const config = await api.getConfig();
    await api.saveConfig(
      { ...config.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
      config.version,
    );
    const { version, employee } = await personOf(api, tung.id);
    await api.saveEmployee(tung.id, {
      version,
      name: employee.name,
      extra: {},
      permissions: {
        ...employee.permissions,
        'deliveries.canArrange': true,
        'deliveries.canView': true,
      },
    });
    held.client = driverHandle;
    const stops = (await waitingOfTung(api)).map(({ id }) => id);
    const stored = async () => {
      const copy = await api.roundsCopy('');
      if (!copy.changed) throw new Error('no version was sent');
      return copy.data.records[0].record.days[0];
    };

    await api.orderRound(DEMO_TODAY, { driver: tung.id, stops, seen: null });
    const day = await stored();
    expect(day.by.id).toBe(tung.id);
    await api.orderRound(DEMO_TODAY, { driver: tung.id, stops, seen: day.at });
    expect((await stored()).at).toBe(day.at);
  });

  it('serves the own fields a delivery note is given, and takes the turning company’s presses from the address', async () => {
    const api = fake('', BOTH);
    await api.saveDocumentFields(
      'deliveries',
      {
        customFields: [
          {
            key: 'gate',
            label: { vi: 'Cổng', en: 'Gate' },
            kind: 'words',
            options: [],
            inList: false,
          },
        ],
      },
      '',
    );
    const copy = await api.listFieldsCopy('');
    expect(copy.changed && copy.data.deliveries).toHaveLength(1);

    const turns = fakeParts('?fake&own-statuses=turns', memory())!;
    expect((await turns.api.getPresses()).presses).toEqual(DEMO_TURNS.presses);
  });

  it('answers no order for a note that leaves where the company’s line moves no order with it', async () => {
    const api = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: null,
      line: { ...DEMO_OWN_LINE, left: { note: DEMO_OWN_LINE.left!.note } },
    });
    const [note] = await waitingOfTung(api);
    const version = await versionAt(api, DEMO_TODAY, note.id);

    expect(await api.moveDeliveryStatus(note.id, { version, status: 'left' })).toMatchObject({
      kind: 'done',
      doc: { order: null },
    });
  });

  it('lets the owner act as a driver, and answers a cued conflict on a note’s numbering', async () => {
    const owner = createFakeApi({
      device: { authId: () => 'fake.session', operatorAuthId: () => null },
      cue: null,
      empty: true,
      noStaff: true,
    });
    // past the driver's check: the note asked for is simply not there
    expect(await status(owner.photoSent(deliveryId(), { id: newId() }))).toBe(404);

    const cued = fake('saveDocumentSetup:409', BOTH);
    const { setup, version } = await cued.getDocumentSetup('deliveries');
    expect(await cued.saveDocumentSetup('deliveries', setup, version)).toEqual({
      kind: 'conflict',
    });
  });
});

describe('a picture the fake’s store does not have', () => {
  it('is gone at an address that leads nowhere, and not at a picture that was sent', async () => {
    const api = fake();
    const url = 'https://photos.invalid/never-arrived/x/1';
    await expect(api.pictureIsGone(url)).resolves.toBe(true);
    await expect(api.pictureIsGone(DEMO_PHOTO)).resolves.toBe(false);
  });
});
