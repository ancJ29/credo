import {
  addDays,
  COPIES_ROUTE,
  type CopiesRequest,
  type CopyName,
  customerIdOf,
  dayCopy,
  DEFAULT_LINE,
  flowOfLine,
  deliveryRoutes,
  isWalkIn,
  type Language,
  orderRoutes,
  photoAddressRequestOf,
  SEED_DEVICE,
  statusAct,
  statusWord,
  STACK_ENV,
} from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_EMPLOYEES,
  DEMO_NEXT_REQUEST_NUMBER,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
} from '@credo/shared/demo';
import { DICTIONARIES } from '@credo/ui/words';
import { expect, type Locator, type Page, type Response, test } from '@playwright/test';
import {
  allDaysRead,
  deliveriesOf,
  openRecord,
  ordersOf,
  pickFrom,
  required,
  shot,
  steadyLine,
  unfold,
  WIDTHS,
} from '../support';

/**
 * An order, sent to a driver: the office's walk of sixteen screens and a warehouse person's five, each in Vietnamese and in English at
 * the three widths (21 × 2 × 3 = 126, less orders-21, which is shot from 768 only: 124). The `orders-fake` project runs it on `pnpm fake -- …` and the
 * `orders-full` project on the stack (`pnpm stack -- …`); both write their pictures for `walk/run.sh`
 * to compare, raw. Each screen opens on a client of its own, signed in as the office's manager of the
 * data set (the last five as a person of the warehouse, who sees products, orders and delivery requests and changes none), and the browser's clock is fixed at the data set's today, so the day an order is filed
 * under is the same on both. Words come from the app's own dictionaries.
 */

const FULL = () => test.info().project.name === 'orders-full';
const OFFICE = 'EMP-0001';
/** A person of the warehouse department with no right of his own: it sees products, orders and delivery requests, and changes none. */
const WAREHOUSE = 'EMP-0004';
/** The driver of the waiting request the photo walk's driver delivers without sending its picture. */
const LOST_DRIVER = 'EMP-0006';
const DRIVER = 'Võ Thanh Tùng';
/** A customer or a product as the order form lists it in its choice. */
const customerChoice = (code: string) =>
  DEMO_CUSTOMERS.find((candidate) => candidate.code === code)!.name;
const productChoice = (code: string) =>
  DEMO_PRODUCTS.find((candidate) => candidate.code === code)!.name;
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
/** The draft taken yesterday, one of whose lines was priced before its product's price moved. */
const yesterdays = DEMO_ORDERS.find(
  (one) => one.day === addDays(DEMO_TODAY, -1) && one.state === 'draft',
)!;
/** An order of the customer the walk's search finds, among the weeks shown (a walk-in buyer has no code). */
const searched = DEMO_ORDERS.find(
  (one) => !isWalkIn(one.customer) && one.customer.code === 'KH-004',
)!;
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0006',
)!;
/** The request the data set delivered today, and the order it fulfilled. */
const delivered = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'delivered',
)!;
/** The first product with a note: the product the warehouse person reads, the page the lists walk opens too. */
const readProduct = DEMO_PRODUCTS.find(
  (one) => typeof one.extra['note'] === 'string' && one.extra['note'] !== '',
)!;
/** The data set's today at ten in the morning, in this Mac's time zone. */
const [YEAR, MONTH, DAY] = DEMO_TODAY.split('-').map(Number) as [number, number, number];
const CLOCK = new Date(YEAR, MONTH - 1, DAY, 10, 0, 0);

/** A field's whole label, the star Mantine adds to a required one allowed. */
const exactly = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`);

/** An option by its whole name: the name alone or the name and the grey line after it (never a longer name that begins with it, as `visual/src/steps.ts`' `option`). */
const optionNamed = (name: string) =>
  new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);

/** What the stack's seed door answers: a client made from the data set, with its first passwords. */
type Seeded = { code: string; rootPassword: string; people: Record<string, string> };

async function seed(): Promise<Seeded> {
  const reply = await fetch(required(STACK_ENV.CREDO_SEED_URL), { method: 'POST' });
  if (!reply.ok) throw new Error(`the stack's seed door answered ${reply.status}`);
  return (await reply.json()) as Seeded;
}

/** The init script of each page's latest opening, to be removed by the next. */
const setups = new WeakMap<Page, Awaited<ReturnType<Page['addInitScript']>>>();

/** The pages whose lost-photo address already fails at once, so a route is never stacked. */
const photoRouted = new WeakSet<Page>();

type Opening = {
  path: string;
  /** Who is signed in, by code: the office's manager when none. */
  as?: string;
  /** The failure the fake answers once; the full run provokes it in its own way. */
  cue?: string;
  /** No one is allowed to deliver yet: the fake leaves the right out, the full run saves the setup so. */
  noDrivers?: true;
  /** The waiting request delivered with no picture sent: the fake is told so, the full run does it. */
  photoLost?: true;
};

/** What the office person holds on a client of the stack: the headers of a call as they are. */
type Office = { code: string; authId: string };

/** Opens a screen as the office's manager, or as the person `opening.as` names. On the fake: the address with `?fake`, the cue, and the
 * language and the handle kept in the tab. On the stack: a client of its own, the person signed in
 * through the real API, the language and the handle kept on the device. The clock is the data set's
 * today on both. */
async function open(page: Page, language: Language, opening: Opening): Promise<Office | null> {
  await setups.get(page)?.dispose();
  await page.clock.setFixedTime(CLOCK);
  const who = opening.as ?? OFFICE;
  if (!FULL()) {
    const handle = `fake.session.${DEMO_EMPLOYEES.find((one) => one.code === who)!.id}`;
    setups.set(
      page,
      await page.addInitScript(
        ([chosen, kept]) => {
          sessionStorage.setItem('credo.language', chosen);
          sessionStorage.setItem('credo.session', kept);
        },
        [language, handle],
      ),
    );
    if (!photoRouted.has(page)) {
      photoRouted.add(page);
      // The fake's lost photo must fail at once, whatever the machine's network.
      await page.route('https://photos.invalid/**', (route) => route.abort());
    }
    const { path, cue, noDrivers, photoLost } = opening;
    const glue = path.includes('?') ? '&' : '?';
    await page.goto(
      `${path}${glue}fake${cue ? `&cue=${cue}` : ''}${noDrivers ? '&no-drivers' : ''}${photoLost ? '&photo-lost' : ''}`,
    );
    return null;
  }
  const client = await seed();
  const root = await signIn(page, client.code, 'root', client.rootPassword);
  if (opening.noDrivers) await withoutDriversAllowed(page, client.code, root);
  if (opening.photoLost) await deliveredUnsent(page, client);
  const authId = await signIn(page, client.code, who, client.people[who]);
  setups.set(
    page,
    await page.addInitScript(
      ([chosen, code, kept, device]) => {
        localStorage.setItem('credo.language', chosen);
        localStorage.setItem('credo.client', code);
        localStorage.setItem('credo.device', device);
        localStorage.setItem('credo.session', kept);
      },
      [language, client.code, authId, SEED_DEVICE],
    ),
  );
  await page.goto(opening.path);
  return { code: client.code, authId };
}

async function signIn(page: Page, code: string, name: string, password: string) {
  const reply = await page.request.post('/api/auth/sign-in', {
    headers: { 'x-client-code': code, 'x-device-id': SEED_DEVICE },
    data: { name, password },
  });
  expect(reply.ok(), `${name} signs in on ${code}`).toBe(true);
  return ((await reply.json()) as { authId: string }).authId;
}

/** The root saves the staff setup with the right to deliver taken from every department, through
 * the real API: the screen then meets the BFF's own empty list of drivers. */
async function withoutDriversAllowed(page: Page, code: string, authId: string) {
  const headers = { 'x-client-code': code, 'x-auth-id': authId, 'x-device-id': SEED_DEVICE };
  const { setup, version } = (await (
    await page.request.get('/api/staff-setup', { headers })
  ).json()) as {
    setup: { departments: { permissions: Record<string, boolean> }[] };
    version: string;
  };
  const departments = setup.departments.map((unit) => ({
    ...unit,
    permissions: { ...unit.permissions, 'deliveries.canDeliver': false },
  }));
  const saved = await page.request.put('/api/staff-setup', {
    headers,
    data: { setup: { ...setup, departments }, version },
  });
  expect(saved.ok(), 'the setup is saved without the right to deliver').toBe(true);
}

/** The driver delivers the waiting request through the real API as the phone does, but stops short
 * of sending the picture: he asks where to send it, then marks the request delivered. The office
 * then finds a delivered request whose picture never arrived. */
async function deliveredUnsent(page: Page, client: Seeded) {
  const authId = await signIn(page, client.code, LOST_DRIVER, client.people[LOST_DRIVER]);
  const headers = { 'x-client-code': client.code, 'x-auth-id': authId, 'x-device-id': SEED_DEVICE };
  const { records } = await deliveriesOf(page, headers, waiting.order.day);
  const { v: version, record: request } = records.find(
    ({ record }) => record.number === waiting.number,
  )!;
  // The data set's picture is a PNG and the back end takes a JPEG alone, so the ask says JPEG for
  // the same length, as the seed's does.
  const asked = await page.request.post(deliveryRoutes.photoAddress(request.id), {
    headers,
    data: { ...photoAddressRequestOf(DEMO_WALK_PROOF), type: 'image/jpeg' },
  });
  expect(asked.ok(), 'the driver asks where to send the picture').toBe(true);
  const delivered = await page.request.post(deliveryRoutes.deliver(request.id), {
    headers,
    data: { version },
  });
  expect(delivered.ok(), 'the driver delivers the request without sending the picture').toBe(true);
}

/** Whether an answer is that of the page's own call that asked for this copy. */
const answers = (response: Response, copy: CopyName) =>
  new URL(response.url()).pathname === COPIES_ROUTE &&
  copy in (response.request().postDataJSON() as CopiesRequest).held;

/** Someone else's save of the draft, made through the real API while the page holds the version it
 * read: the page's own save then meets the BFF's 409. */
async function theirSave(page: Page, office: Office) {
  const headers = {
    'x-client-code': office.code,
    'x-auth-id': office.authId,
    'x-device-id': SEED_DEVICE,
  };
  const { v: version, record: order } = (await ordersOf(page, headers, draft.day)).find(
    ({ record }) => record.number === draft.number,
  )!;
  const saved = await page.request.put(orderRoutes.one(order.id), {
    headers,
    data: {
      customerId: customerIdOf(order.customer)!,
      lines: order.lines.map(({ productId }) => ({ productId, quantity: 7 })),
      extra: {},
      version,
    },
  });
  expect(saved.ok(), 'their save goes through').toBe(true);
}

/** An order or a request of a list by its number: the number's link from 768; on a phone a delivery request's plain row (a button), found by its grey line, whose text starts with the number (the row's name is its customer's alone; on a driver's day the order's code is the line's last part, which another row's line may hold too), an order's row (a link to the order, its grey line starting with the number) and an order page's row to its request (a link whose words start with the number), and the delivery notes' day list from 768 below 1200: a card's row is a link that begins with the customer's name, the number alone in its own span (`NotesCard`), so it is found by that span's whole text, never by the name. */
const numbered = (page: Page, number: string) =>
  page
    .getByRole('link', { name: number, exact: true })
    .or(
      page.locator('button[aria-labelledby$="-name"]').filter({
        has: page.locator('[id$="-line"]').filter({ hasText: new RegExp(`^${number}( ·|$)`) }),
      }),
    )
    .or(
      page.locator('a[href^="/orders/"]').filter({
        has: page.locator('span').filter({ hasText: new RegExp(`^${number}( ·|$)`) }),
      }),
    )
    .or(
      page.locator('a[href^="/deliveries/"]').filter({ hasText: new RegExp(`^${number}(?!\\d)`) }),
    )
    .or(
      page.locator('a[href^="/deliveries/"]').filter({
        has: page.locator('span').filter({ hasText: new RegExp(`^${number}$`) }),
      }),
    );

async function walk(page: Page, language: Language, width: number) {
  const at = (screen: string, mask: Locator[] = []) => shot(page, screen, language, width, mask);
  const words = DICTIONARIES[language];
  /** A company that sets nothing runs credo's default flow, which confirms first: a draft's press is the act of the status it leads to ("Chốt đơn"), and a status shows the default's own word ("Mới", "Đã giao"), never the dictionary's state word. */
  const confirmAct = statusAct(flowOfLine(DEFAULT_LINE), 'order', 'confirmed', language)!;
  const statusOf = (key: string) => statusWord(flowOfLine(DEFAULT_LINE), 'order', key, language)!;
  const title = (heading: string) => page.getByRole('heading', { level: 2, name: heading });
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  // By role: the phone bar's link to Customers carries the same label, in the page at every width.
  // An option is its name, and a grey line after it (a record's phone and code, a product's price, unit and code).
  const choose = (label: string, option: string, within: Page | Locator = page) =>
    pickFrom(page, exactly(label), optionNamed(option), within);
  /** The order form's product line: the product chosen, its quantity typed, and the line added. */
  const line = async (option: string, quantity: string) => {
    // the adding box's own: on a phone a draft's fold of the lines is a press of the same name
    await choose(
      words.orders.product,
      option,
      page.getByRole('region', { name: words.lists.products.newButton, exact: true }),
    );
    await page.getByLabel(words.orders.quantity, { exact: true }).fill(quantity);
    await press(words.orders.addLine);
  };
  /** An order opened from the list of orders: below 1200 the press on its row (a link) goes to the page; from 1200 the number opens the quick view, whose foot leads on to the page (its title reads as the page's, so a step then waits for what only the page has). */
  // On a phone the order's delivery section is a closed fold (Thông tin): a press on its title opens it before what it holds is read.
  const openDelivery = async () => {
    if (width < WIDTHS.tablet)
      await page.getByRole('button', { name: words.orders.sentTitle, exact: true }).click();
  };
  const openOrder = async (number: string) => {
    if (width < WIDTHS.pc) return numbered(page, number).click();
    await openRecord(
      page,
      number,
      words.parts.openPage,
      words.orders.orderTitle.replace('{{number}}', number),
    );
  };
  /** A delivery request opened from the day's list of requests: below 1200 the list is a card a driver whose rows are links to the page (the number is a link at 390 and at 768 alike); from 1200 it is a table, whose press on the number opens the quick view, whose foot leads on to the page. */
  const openRequest = async (number: string) => {
    if (width < WIDTHS.pc) return numbered(page, number).click();
    await openRecord(
      page,
      number,
      words.parts.openPage,
      words.orders.requestTitle.replace('{{number}}', number),
    );
  };
  /** The order page's "⋯" menu: on a phone its acts are buttons of a bottom sheet the "⋯" opens. */
  const phoneAct = async (act: string) => {
    await press(words.person.moreActs);
    await page.getByRole('dialog').getByRole('button', { name: act, exact: true }).click();
  };
  /** Today's draft opened from the list of orders, as the office does: the BFF minted its id. */
  const openDraft = async () => {
    await openOrder(draft.number);
    await expect(title(words.orders.orderTitle.replace('{{number}}', draft.number))).toBeVisible();
    // A phone reads the draft first (its "Sửa đơn" is in the "⋯" menu); from 768 the form is open.
    await expect(
      width < WIDTHS.tablet
        ? page.getByRole('button', { name: words.person.moreActs, exact: true })
        : page.getByRole('button', { name: words.orders.saveDraft }),
    ).toBeVisible();
  };
  /** A draft's boxes opened: on a phone the "Sửa đơn" of the "⋯" menu; from 768 they are open already. */
  const editing = async () => {
    if (width < WIDTHS.tablet) await phoneAct(words.orders.correct);
  };
  /** A draft confirmed on its page, as a company that sets nothing does: one press, with no driver and no day. */
  const confirmAlone = async () => {
    await press(confirmAct);
    await expect(page.getByRole('status')).toContainText(
      words.orders.done.confirmedAlone.replace('{{step}}', statusOf('confirmed')),
    );
  };
  const listed = async (opening: Opening = { path: '/orders' }) => {
    const office = await open(page, language, opening);
    await expect(numbered(page, draft.number)).toBeVisible();
    return office;
  };

  // 1. Orders: the last 7 days'.
  await listed();
  await at('orders-1-list');

  // 2. A new order: a customer, two products at their prices, the total.
  await open(page, language, { path: '/orders/new' });
  await expect(title(words.orders.newTitle)).toBeVisible();
  // The form is drawn only once the customers and the products are in, and its box draws its
  // options only while open: so the box itself is the sign the lists have loaded.
  await expect(
    page.getByRole(width < WIDTHS.tablet ? 'button' : 'combobox', {
      name: exactly(words.orders.customer),
    }),
  ).toBeVisible();
  await choose(words.orders.customer, customerChoice('KH-001'));
  // A new order on a phone is filled one stage at a time (customer, day, products, note): the two presses of "Tiếp" reach the products.
  if (width < WIDTHS.tablet) {
    await press(words.orders.stepNext);
    await press(words.orders.stepNext);
  }
  await line(productChoice('VT-001'), '40');
  await line(productChoice('VT-002'), '3');
  // The lines are drawn by the goods' part: a table's rows from 768, a ruled list on a phone; the line is found by its name.
  await expect(page.getByText(/^VT-002 · [^·]+$/)).toBeVisible();
  await at('orders-2-new');

  // 3. The draft confirmed alone, then given: the driver and the day, today chosen, in one dialog at every width.
  await listed();
  await openDraft();
  await confirmAlone();
  await press(words.orders.confirm);
  await choose(words.orders.driver, DRIVER);
  // The list is closed and the focus dropped for the picture: the stack's pass kept the select's ring, the fake's did not.
  await expect(page.getByRole('option')).toHaveCount(0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await at('orders-3-confirm');

  // 4. Given to the driver: the order's number and its request's.
  // The page's own press and the dialog's carry the same words: the dialog's is the one pressed.
  await page
    .getByRole('dialog')
    .getByRole('button', { name: words.orders.confirmSubmit, exact: true })
    .click();
  await expect(page.getByRole('status')).toContainText(
    words.orders.done.given.replace('{{number}}', DEMO_NEXT_REQUEST_NUMBER),
  );
  await at('orders-4-confirmed');

  // 5. Delivery requests: today's, by driver.
  await open(page, language, { path: '/deliveries' });
  await expect(numbered(page, waiting.number)).toBeVisible();
  // The list says how far it is read until every day of the last 90 is: the picture is of the whole.
  await allDaysRead(page);
  await at('orders-5-requests');

  // 6. A delivery request opened.
  await openRequest(waiting.number);
  await expect(
    title(words.orders.requestTitle.replace('{{number}}', waiting.number)),
  ).toBeVisible();
  await at('orders-6-request');

  // 7. A request cancelled; its order offers to send it again. The cancel is the red button of the request's status row at every
  // width, and it asks in a dialog (a sheet on a phone).
  await press(words.orders.cancelRequest);
  // the cancel asks why first: the main waits for a reason
  await page.getByRole('radio', { name: words.orders.reasonAway, exact: true }).check();
  await press(words.orders.cancelNoteConfirm);
  // the note says why in its own words, and its order's number in the head is the way to the order
  await expect(
    page
      .getByRole('main')
      .getByText(words.orders.cancelledWhy.replace('{{reason}}', words.orders.reasonAway), {
        exact: true,
      }),
  ).toBeVisible();
  await page.getByRole('link', { name: waiting.order.number, exact: true }).click();
  // The order's give again is a button of its status row, at every width.
  await expect(
    page.getByRole('button', { name: words.orders.sendAgain, exact: true }),
  ).toBeVisible();
  await at('orders-7-cancelled');

  // 8. Someone else saved the draft first. On the stack the second save is the real API's own.
  const office = await listed({ path: '/orders', cue: 'saveOrder:409' });
  // The order's page draws the day it holds and checks it as it opens. On the stack a check answered after the
  // other person's save put their sum in the head, in one pass and not the next, so their save waits for its
  // answer. The fake asks no network. Armed once the list is drawn, whose own reads are answered by then.
  const dayChecked =
    office && page.waitForResponse((response) => answers(response, dayCopy('orders', draft.day)));
  await openDraft();
  await dayChecked;
  // The person edits first (opens the boxes, removes a line), so the form is dirty and holds the older order by its
  // own rule: a clean form follows the newest copy, and the other save landing before any edit would be followed
  // and the person's save would go out over it. Then the other person's save lands, then the person saves.
  await editing();
  // on a phone the draft's lines are folded while edited
  await unfold(page, words.orders.lines);
  await page
    .getByRole('button', {
      name: words.orders.removeLine.replace('{{name}}', draft.lines[0].name),
    })
    .click();
  if (office) await theirSave(page, office);
  await line(productChoice('VT-001'), '1');
  await press(words.orders.saveDraft);
  // their save changed the lines the person changed: the form says what changed and waits for the press
  await expect(page.getByRole('alert')).toContainText(words.orders.moved);
  // A lost save keeps what the person typed: the line added is still in the goods and the save is still
  // offered, on the fake and on the stack alike, before the picture is taken.
  await expect(
    page.getByText(/^VT-001 · [^·]+$/),
    'the typed line is kept after the conflict',
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: words.orders.saveDraft, exact: true }),
    'the save is still offered after the conflict',
  ).toBeEnabled();
  await at('orders-8-conflict');

  // 9. A confirm that failed. On the stack the BFF's answer is a stubbed 503.
  if (FULL()) {
    await page.route('**/api/orders/*/confirm', (route) =>
      route.fulfill({ status: 503, json: { error: 'Service unavailable' } }),
    );
  }
  await listed({ path: '/orders', cue: 'confirmOrder:503' });
  await openDraft();
  await press(confirmAct);
  await expect(page.getByRole('alert')).toContainText(words.orders.stepFailed);
  await at('orders-9-confirm-failed');
  await page.unroute('**/api/orders/*/confirm');

  // 10. No one allowed to deliver yet: the root's setup was saved without the right, through the real API. The confirm alone
  // asks for no driver; the give after it meets the empty list.
  await listed({ path: '/orders', noDrivers: true });
  await openDraft();
  await confirmAlone();
  await press(words.orders.confirm);
  await expect(page.getByRole('alert')).toContainText(words.orders.noDrivers);
  await expect(page.getByRole('link', { name: words.orders.openStaff })).toBeVisible();
  await at('orders-10-no-drivers');

  // 11. An order fulfilled, its request delivered.
  await open(page, language, { path: '/orders' });
  await openOrder(delivered.order.number);
  await expect(
    title(words.orders.orderTitle.replace('{{number}}', delivered.order.number)),
  ).toBeVisible();
  // the head's badge says the default flow's word for where the order stands
  await expect(
    page.locator('[data-status="fulfilled"]').getByText(statusOf('fulfilled'), { exact: true }),
  ).toBeVisible();
  // The photo is behind the closed fold of the delivery on a phone, and behind its own tab from 768: the picture is drawn before it is taken.
  await openDelivery();
  if (width >= WIDTHS.tablet)
    await page.getByRole('tab', { name: words.orders.proofTitle, exact: true }).click();
  const delivery = page.getByRole('img', { name: words.orders.proofAlt });
  await expect(delivery).toBeVisible();
  await expect(delivery).toHaveJSProperty('complete', true);
  await at('orders-11-fulfilled');

  // 12. A delivered request, with its photo.
  await open(page, language, { path: '/deliveries' });
  await openRequest(delivered.number);
  await expect(
    title(words.orders.requestTitle.replace('{{number}}', delivered.number)),
  ).toBeVisible();
  // A delivered note opens on its proof tab at every width: its photo is drawn at once.
  const proof = page.getByRole('img', { name: words.orders.proofAlt });
  await expect(proof).toBeVisible();
  await expect(proof).toHaveJSProperty('complete', true);
  await at('orders-12-proof');

  // the whole mark, its number a figure of any grouping: not the template's first word, which
  // Playwright trims to a substring that any later word of the page could match
  const moved = page.getByText(
    new RegExp(
      words.orders.priceMoved
        .split('{{price}}')
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('\\d[\\d.,\u00a0\u202f]*'),
    ),
  );
  // 13. A draft taken before a price changed: its own prices, and the line that has moved.
  await open(page, language, { path: '/orders' });
  await openOrder(yesterdays.number);
  await expect(
    title(words.orders.orderTitle.replace('{{number}}', yesterdays.number)),
  ).toBeVisible();
  // On a phone the read says the moved price in its goods (the Sản phẩm tab), before the confirm; from 768 the form does.
  if (width < WIDTHS.tablet)
    await page.getByRole('tab', { name: words.orders.lines, exact: true }).click();
  await expect(moved).toBeVisible();
  await at('orders-13-moved-price');

  // 14. The draft saved again: the moved line repriced, and a new total.
  await editing();
  await press(words.orders.saveDraft);
  await expect(page.getByRole('status')).toContainText(words.orders.done.saved);
  await expect(moved).toHaveCount(0);
  await at('orders-14-repriced');

  // 15. A delivered request whose picture never arrived: the driver asked where to send it and
  // delivered without sending, so the office reads that it did not arrive, never a broken picture.
  await open(page, language, { path: '/deliveries', photoLost: true });
  await openRequest(waiting.number);
  await expect(
    title(words.orders.requestTitle.replace('{{number}}', waiting.number)),
  ).toBeVisible();
  // A delivered note opens on its proof tab at every width: its photo is drawn at once.
  await expect(page.getByRole('alert')).toContainText(words.orders.proofMissing);
  // The line beside the badge says the minute and the day the server took the delivery: the fake's story clock on one side, the real clock on the stack. It is one block of its own words on both sides, so the mask hides the time and moves nothing.
  const deliveredAt = page.getByText(
    new RegExp(
      `^${words.orders.deliveredAt
        .split(/\{\{\w+\}\}/)
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('.+')}$`,
    ),
  );
  await steadyLine(deliveredAt, [words.orders.deliveredAt]);
  await at('orders-15-photo-missing', [deliveredAt]);

  // 16. The orders searched: last, so no kept search meets an earlier step on the fake. The words narrow the weeks
  // shown to the orders of the customer named, and today's draft, another customer's, is gone.
  await listed();
  await page.getByRole('textbox', { name: exactly(words.staff.search) }).fill('phuoc loc');
  await expect(numbered(page, searched.number)).toBeVisible();
  await expect(numbered(page, draft.number)).toHaveCount(0);
  // Nothing is left focused for the picture: the press on the title takes the focus off the box.
  await page.getByRole('heading', { level: 2, name: words.nav.orders, exact: true }).click();
  await at('orders-16-search');

  // 17 to 20. A person of the warehouse sees products, orders and delivery requests and changes none: each page shows what
  // they may read, and draws no button for what they may not do. Each step first waits for what is there (a title, a row, the
  // request's link), so the absence read after it is never read on a page still loading. The warehouse person's own keeps of
  // a list are their own, so the office's search of step 16 meets none of these.
  const absent = (locator: Locator) => expect(locator).toHaveCount(0);

  // 17. The products list: its rows, no "add product" (a link from 768, the title row's "+" on a phone).
  await open(page, language, { path: '/products', as: WAREHOUSE });
  await expect(title(words.nav.products)).toBeVisible();
  await expect(page.getByRole('main').getByText(/^VT-001( · |$)/)).toBeVisible();
  await absent(page.getByRole('link', { name: words.lists.products.newButton, exact: true }));
  await absent(page.getByRole('button', { name: words.lists.products.newButton, exact: true }));
  await at('orders-17-products-read');

  // 18. A product's page opened from the list: read, with no "Sửa", no Save, no count and no danger zone.
  await open(page, language, { path: '/products', as: WAREHOUSE });
  await openRecord(page, readProduct.name, words.parts.openPage);
  await expect(title(readProduct.name)).toBeVisible();
  await absent(page.getByRole('button', { name: words.person.edit, exact: true }));
  await absent(page.getByRole('button', { name: words.settings.save, exact: true }));
  await absent(page.getByRole('button', { name: words.lists.products.delete, exact: true }));
  await absent(page.getByText(words.parts.dangerZone, { exact: true }));
  // The stock's two figures come by a call of their own after the page: wait for the "in the warehouse" line from 768,
  // and this person may not count, so no "Kiểm đếm" button.
  if (width >= WIDTHS.tablet) {
    await expect(page.getByText(words.lists.stock.hand, { exact: true })).toBeVisible();
  }
  await absent(page.getByRole('button', { name: words.lists.stock.count, exact: true }));
  // nor may this person take goods in: "Nhập hàng" sits beside "Kiểm đếm" (`ProductStock`, drawn only with the right to count)
  await absent(page.getByRole('button', { name: words.lists.stock.receive, exact: true }));
  await at('orders-18-product-read');

  // 19. A confirmed order: its state and its request as a link (in the Thông tin tab's fold on a phone, in the card from 768), and no
  // cancel, no send again and no pencil.
  await open(page, language, { path: '/orders', as: WAREHOUSE });
  await openOrder(waiting.order.number);
  await expect(
    title(words.orders.orderTitle.replace('{{number}}', waiting.order.number)),
  ).toBeVisible();
  // the head's badge says the default flow's word for a confirmed order
  await expect(
    page.locator('[data-status="confirmed"]').getByText(statusOf('confirmed'), { exact: true }),
  ).toBeVisible();
  await openDelivery();
  await expect(numbered(page, waiting.number)).toBeVisible();
  await absent(page.getByRole('button', { name: words.orders.cancelOrder, exact: true }));
  await absent(page.getByRole('button', { name: words.orders.sendAgain, exact: true }));
  await absent(page.getByRole('heading', { level: 3, name: words.orders.sendAgain }));
  await absent(page.getByRole('button', { name: words.orders.correct, exact: true }));
  await at('orders-19-order-read');

  // 20. The customers' address typed in: the person has no right to see customers, so the page answers with its notice.
  await open(page, language, { path: '/customers', as: WAREHOUSE });
  await expect(title(words.forbidden.title)).toBeVisible();
  await expect(page.getByText(words.forbidden.text, { exact: true })).toBeVisible();
  await at('orders-20-customers-refused');

  // 21. The warehouse's reader presses a confirmed order's number in the list: from 1200 a panel opens over the list (the table's number opens the quick view); below 1200 the list is rows (the phone's), whose press opens the page, so no quick view and no picture at 390 and 768.
  if (width >= WIDTHS.pc) {
    await open(page, language, { path: '/orders', as: WAREHOUSE });
    await numbered(page, waiting.order.number).click();
    const panel = page.getByRole('dialog', {
      name: words.orders.orderTitle.replace('{{number}}', waiting.order.number),
      exact: true,
    });
    await expect(panel).toBeVisible();
    await expect(
      panel.getByRole('button', { name: words.parts.openPage, exact: true }),
    ).toBeVisible();
    await absent(panel.getByRole('button', { name: words.orders.correct, exact: true }));
    await at('orders-21-quick-view');
  }
}

for (const [device, width] of Object.entries(WIDTHS)) {
  test.describe(`an order sent to a driver, on a ${device} (${width})`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const [language, name] of [
      ['vi', 'Vietnamese'],
      ['en', 'English'],
    ] as const) {
      test(`walks all twenty-one screens in ${name}`, async ({ page }) => {
        await walk(page, language, width);
      });
    }
  });
}
