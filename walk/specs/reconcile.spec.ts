import {
  addDays,
  deliveryRoutes,
  driverDay,
  type Language,
  photoAddressRequestOf,
  SEED_DEVICE,
  STACK_ENV,
} from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_EMPLOYEES, DEMO_TODAY, DEMO_WALK_PROOF } from '@credo/shared/demo';
import { DICTIONARIES } from '@credo/ui/words';
import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  allDaysRead,
  deliveriesOf,
  required,
  shot,
  staffOf,
  steadyLine,
  WIDTHS,
  CLOCK,
} from '../support';

/**
 * Each driver's day settled: the office's walk of nine screens, each in Vietnamese and in English at
 * the three widths (9 × 2 × 3 = 54). The `reconcile-fake` project runs it on `pnpm fake -- …` and the
 * `reconcile-full` project on the stack (`pnpm stack -- …`); both write their pictures for
 * `walk/run.sh` to compare, raw. Each screen opens on a client of its own, signed in as the office's
 * manager of the data set, and the browser's clock is fixed at the data set's today, so the page's day
 * is the same on both. The driver's day is `EMP-0005`'s. Words come from the app's own dictionaries.
 */

const FULL = () => test.info().project.name === 'reconcile-full';
const OFFICE = 'EMP-0001';
const DRIVER = 'EMP-0005';
const driver = DEMO_EMPLOYEES.find((one) => one.code === DRIVER)!;
const today = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY);
const waiting = today.find((one) => one.driver.id === driver.id && one.state === 'waiting')!;
/** The cash typed: what the driver's delivered requests come to, less 20,000 đồng. */
const CASH = String(driverDay(today, driver.id).toCollect - 20_000);
const DAY_PATH = `/deliveries/${DEMO_TODAY}/drivers/${driver.id}`;
const YESTERDAY = addDays(DEMO_TODAY, -1);
/** The first day of the week the last screen draws: seven days to today, each with requests. */
const WEEK_START = addDays(DEMO_TODAY, -6);
/** What the stack's seed door answers: a client made from the data set, with its first passwords. */
type Seeded = { code: string; rootPassword: string; people: Record<string, string> };

async function seed(): Promise<Seeded> {
  const reply = await fetch(required(STACK_ENV.CREDO_SEED_URL), { method: 'POST' });
  if (!reply.ok) throw new Error(`the stack's seed door answered ${reply.status}`);
  return (await reply.json()) as Seeded;
}

/** The init script of each page's latest opening, to be removed by the next. */
const setups = new WeakMap<Page, Awaited<ReturnType<Page['addInitScript']>>>();

type Opening = {
  path: string;
  /** The failure the fake answers once; the full run provokes it in its own way. */
  cue?: string;
};

async function signIn(page: Page, code: string, name: string, password: string) {
  const reply = await page.request.post('/api/auth/sign-in', {
    headers: { 'x-client-code': code, 'x-device-id': SEED_DEVICE },
    data: { name, password },
  });
  expect(reply.ok(), `${name} signs in on ${code}`).toBe(true);
  return ((await reply.json()) as { authId: string }).authId;
}

/** Opens a screen as the office's manager. On the fake: the address with `?fake`, the cue, and the
 * language and the handle kept in the tab. On the stack: a client of its own, the person signed in
 * through the real API, the language and the handle kept on the device. The clock is the data set's
 * today on both. */
async function open(page: Page, language: Language, opening: Opening): Promise<Seeded | null> {
  await setups.get(page)?.dispose();
  await page.clock.setFixedTime(CLOCK);
  if (!FULL()) {
    const handle = `fake.session.${DEMO_EMPLOYEES.find((one) => one.code === OFFICE)!.id}`;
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
    const { path, cue } = opening;
    await page.goto(`${path}${path.includes('?') ? '&' : '?'}fake${cue ? `&cue=${cue}` : ''}`);
    return null;
  }
  const client = await seed();
  const authId = await signIn(page, client.code, OFFICE, client.people[OFFICE]);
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
  await page.goto(await onStack(page, client, authId, opening.path));
  return client;
}

/** The address as the stack knows it: the BFF mints every employee id, so the data set's id of the
 * driver in a path is replaced by the one the office reads in the staff's copy. */
async function onStack(page: Page, client: Seeded, authId: string, path: string) {
  if (!path.includes(driver.id)) return path;
  const headers = { 'x-client-code': client.code, 'x-auth-id': authId, 'x-device-id': SEED_DEVICE };
  const { people } = await staffOf(page, headers);
  const minted = people.find((one) => one.employee.code === DRIVER)?.employee.id;
  expect(minted, `the stack's staff hold ${DRIVER}`).toBeDefined();
  return path.replace(driver.id, minted!);
}

/** The driver delivers the waiting request, through the real API as the phone does, while the office
 * holds the day as it was read: the office's close then meets a day that moved. */
async function driverDelivers(page: Page, client: Seeded) {
  const authId = await signIn(page, client.code, DRIVER, client.people[DRIVER]);
  const headers = { 'x-client-code': client.code, 'x-auth-id': authId, 'x-device-id': SEED_DEVICE };
  const { records } = await deliveriesOf(page, headers, waiting.order.day);
  const { v: version, record: request } = records.find(
    ({ record }) => record.number === waiting.number,
  )!;
  // The phone's order: ask where to send the picture, send it there, then mark delivered. The
  // data set's picture is a PNG and the back end takes a JPEG alone, so the ask says JPEG for the
  // same length, as the seed's does.
  const bytes = Buffer.from(DEMO_WALK_PROOF.split(',')[1], 'base64');
  const asked = await page.request.post(deliveryRoutes.photoAddress(request.id), {
    headers,
    data: { ...photoAddressRequestOf(DEMO_WALK_PROOF), type: 'image/jpeg' },
  });
  expect(asked.ok(), 'the driver asks where to send the picture').toBe(true);
  const sent = await page.request.put(((await asked.json()) as { url: string }).url, {
    headers: { 'content-type': 'image/jpeg' },
    data: bytes,
  });
  expect(sent.ok(), 'the picture is sent to the address').toBe(true);
  const delivered = await page.request.post(deliveryRoutes.deliver(request.id), {
    headers,
    data: { version },
  });
  expect(delivered.ok(), 'the driver delivers the waiting request').toBe(true);
}

async function walk(page: Page, language: Language, width: number) {
  const at = (screen: string, mask: Locator[] = []) => shot(page, screen, language, width, mask);
  const words = DICTIONARIES[language];
  const title = (heading: string) => page.getByRole('heading', { level: 2, name: heading });
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  /** The way to a driver's day as a person finds it: the close row inside the driver's card, a link named for the driver at every width. */
  const reconcileOf = (name: string) =>
    page.getByRole('link', {
      name: words.reconcile.openFor.replace('{{name}}', name),
      exact: true,
    });
  const reconcileLink = reconcileOf(driver.name);
  /** The day's title, "Đối soát" at every width; the driver and the day are its line under it. */
  const dayTitle = words.reconcile.open;
  /** A driver's day opened, with the cash typed: the field takes the digits as a person types them. */
  const typed = async (opening: Opening) => {
    const client = await open(page, language, opening);
    await expect(title(dayTitle)).toBeVisible();
    await page.getByLabel(words.reconcile.cash, { exact: true }).fill(CASH);
    await expect(page.getByRole('status')).toBeVisible();
    return client;
  };
  /** The close asked: Close the day pressed, the check naming the cash. */
  const asked = async (opening: Opening) => {
    const client = await typed(opening);
    await press(words.reconcile.close);
    // A second tap where a press was, within half a second, is taken for a double tap and held off on a phone: the
    // sheet's confirm stands about where the bar's press did, so the walk waits it out.
    if (width < WIDTHS.tablet) await page.waitForTimeout(500);
    // the question and the day's line under it are one heading, which names the dialog
    await expect(
      page.getByRole('dialog', { name: words.reconcile.closeAsk.replace('{{name}}', driver.name) }),
    ).toBeVisible();
    return client;
  };

  // 1. Delivery requests: each driver's cash to bring back, the day open.
  await open(page, language, { path: '/deliveries' });
  await expect(reconcileLink).toBeVisible();
  // The cash to bring back is drawn once every day of the last 90 is read, five days at a time.
  await allDaysRead(page);
  await at('reconcile-1-requests');

  // 2. A driver's day: the delivered and their sum, the one waiting apart.
  await reconcileLink.click();
  await expect(title(dayTitle)).toBeVisible();
  // the waiting note's card is headed with its count, the line under it saying it is cancelled by the close
  await expect(page.getByText(words.reconcile.waitingHead.replace('{{n}}', '1'))).toBeVisible();
  await allDaysRead(page);
  await at('reconcile-2-day');

  // 3. The cash typed: short by 20,000 đồng.
  await typed({ path: DAY_PATH });
  // Nothing is left focused for the picture: one pass kept the cash box's ring, the other did not (orders.spec.ts does the same).
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await at('reconcile-3-cash');

  // 4. The close's check.
  await asked({ path: DAY_PATH });
  await at('reconcile-4-check');

  // 5. Closed: to collect, handed in, the gap, who closed it.
  await asked({ path: DAY_PATH });
  await press(words.reconcile.closeConfirm);
  // At every width the closed box leads the money card, and the cash is read as text beside its label (no box).
  await expect(page.getByText(words.reconcile.closedTitle, { exact: true })).toBeVisible();
  await expect(page.getByText(words.reconcile.cash, { exact: true })).toBeVisible();
  // The closed box says when the close was made: the fake's story clock on one side, the server's real time on the stack, so
  // the line is masked (a block as wide as the box on both sides; a mask hides the words, not their length).
  const closedLine: Locator = page.getByText(
    new RegExp(
      `^${words.reconcile.closedLine
        .split(/\{\{\w+\}\}/)
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('.+')}$`,
    ),
  );
  // The line's words differ in length from pass to pass (who closed it, the minute, the day), and a longer line wraps and moves
  // the box and all below it: the line gets a fixed stand-in of its own words first, then the mask hides it.
  await steadyLine(closedLine, [words.reconcile.closedLine]);
  await at('reconcile-5-closed', [closedLine]);

  // 6. Yesterday: every driver's day closed, one short.
  if (width < WIDTHS.tablet) {
    // On a phone the day is the first section of "Lọc": the preset is a draft until the main act ("Xem phiếu giao") applies it and closes the drawer.
    await open(page, language, { path: '/deliveries' });
    await press(words.staff.filterButton);
    await page
      .getByRole('dialog')
      .getByRole('radio', { name: words.fields.presetYesterday, exact: true })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: words.notesBar.filterShowDays, exact: true })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } else {
    await open(page, language, { path: `/deliveries?day=${YESTERDAY}` });
  }
  await expect(reconcileOf('Đặng Hoài Nam')).toBeVisible();
  await allDaysRead(page);
  await at('reconcile-6-yesterday');

  // 7. A delivery made meanwhile. On the stack the driver's delivery is the real API's own, made after
  // the check is asked and before it is confirmed.
  const client = await asked({ path: DAY_PATH, cue: 'closeDay:409' });
  if (client) await driverDelivers(page, client);
  await press(words.reconcile.closeConfirm);
  await expect(page.getByRole('alert')).toContainText(words.reconcile.moved);
  await expect(page.getByRole('status')).toBeVisible();
  await at('reconcile-7-moved');

  // 8. A close that failed, the cash kept. On the stack the BFF's answer is a stubbed 503.
  if (FULL()) {
    await page.route('**/api/reconciliations/*/*/close', (route) =>
      route.fulfill({ status: 503, json: { error: 'Service unavailable' } }),
    );
  }
  await asked({ path: DAY_PATH, cue: 'closeDay:503' });
  await press(words.reconcile.closeConfirm);
  await expect(page.getByRole('alert')).toContainText(words.reconcile.failed);
  await at('reconcile-8-failed');
  await page.unroute('**/api/reconciliations/*/*/close');

  // 9. A week's requests, by day: each names its driver, and there is no cash to bring back and no close. A phone and a
  // tablet draw rows with the driver in each, a PC a column of each day's table.
  await open(page, language, { path: `/deliveries?day=${WEEK_START}&to=${DEMO_TODAY}` });
  await (width < WIDTHS.pc
    ? // the driver filter's closed list holds the name too, ahead of the rows
      expect(page.getByText(driver.name).filter({ visible: true }).first()).toBeVisible()
    : expect(
        page.getByRole('columnheader', { name: words.orders.driver, exact: true }).first(),
      ).toBeVisible());
  await allDaysRead(page);
  await at('reconcile-9-week');
}

for (const [device, width] of Object.entries(WIDTHS)) {
  test.describe(`each driver's day settled, on a ${device} (${width})`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const [language, name] of [
      ['vi', 'Vietnamese'],
      ['en', 'English'],
    ] as const) {
      test(`walks all nine screens in ${name}`, async ({ page }) => {
        await walk(page, language, width);
      });
    }
  });
}
