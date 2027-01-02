import { BREAKS, type Language, orderRoutes, SEED_DEVICE, STACK_ENV } from '@credo/shared';
import {
  DEMO_CODE,
  DEMO_DELIVERIES,
  DEMO_DRIVER_QR_SECRET,
  DEMO_EMPLOYEES,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
} from '@credo/shared/demo';
import { DICTIONARIES } from '@credo/ui/words';
import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  allDaysRead,
  ordersOf,
  required,
  shot,
  showSideMenu,
  staffOf,
  steadyLine,
  WIDTHS,
  CLOCK,
} from '../support';

/**
 * The driver's phone: the walk of seven screens, each in Vietnamese and in English. The note's page is a phone's and a
 * tablet's alone: at a PC's width the walk ends on the request's quick view (screen 2), and the camera (screen 3's first
 * picture) is a phone's, so 7 screens at 390 and 768 (the camera at 390 alone) and 3 at 1280. The `driver-fake` project runs it on `pnpm fake -- …` and the `driver-full`
 * project on the stack (`pnpm stack -- …`); both write their pictures for `walk/run.sh` to compare,
 * raw. Each screen opens on a client of its own, the driver signed in by the QR code the root issued
 * (screen 1) or by the handle the real API gave them, and the browser's clock is fixed at the data
 * set's today, so the phone lists the same day on both. The camera's file is the data set's drawn
 * picture. Words come from the app's own dictionaries.
 */

const FULL = () => test.info().project.name === 'driver-full';
const DRIVER = 'EMP-0005';
const OFFICE = 'EMP-0001';
const driverId = DEMO_EMPLOYEES.find((one) => one.code === DRIVER)!.id;
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === DRIVER,
)!;
/** The camera's file: the data set's first drawn picture. */
const PHOTO = {
  name: 'photo.png',
  mimeType: 'image/png',
  buffer: Buffer.from(DEMO_WALK_PROOF.split(',')[1], 'base64'),
};

/** What the stack's seed door answers: a client made from the data set, with its first passwords. */
type Seeded = { code: string; rootPassword: string; people: Record<string, string> };

async function seed(): Promise<Seeded> {
  const reply = await fetch(required(STACK_ENV.CREDO_SEED_URL), { method: 'POST' });
  if (!reply.ok) throw new Error(`the stack's seed door answered ${reply.status}`);
  return (await reply.json()) as Seeded;
}

/** The init script of each page's latest opening, to be removed by the next. */
const setups = new WeakMap<Page, Awaited<ReturnType<Page['addInitScript']>>>();

/** Where a screen opens: an address, signed in as the driver, with the failure the fake answers once
 * (the full run provokes it in its own way); or the link of the driver's QR code, with nobody signed in. */
type Opening = { qr: true } | { path: string; cue?: string };

/** The client the stack made for a screen, with the first passwords of its people. */
type Client = Seeded;

async function signIn(page: Page, code: string, name: string, password: string) {
  const reply = await page.request.post('/api/auth/sign-in', {
    headers: { 'x-client-code': code, 'x-device-id': SEED_DEVICE },
    data: { name, password },
  });
  expect(reply.ok(), `${name} signs in on ${code}`).toBe(true);
  return ((await reply.json()) as { authId: string }).authId;
}

/** The root issues the driver's code, through the real API as the app does; the link it answers is the address the phone opens. */
async function qrLink(page: Page, client: Seeded) {
  const root = await signIn(page, client.code, 'root', client.rootPassword);
  const headers = { 'x-client-code': client.code, 'x-auth-id': root, 'x-device-id': SEED_DEVICE };
  const { people } = await staffOf(page, headers);
  const { id } = people.find((one) => one.employee.code === DRIVER)!.employee;
  const issued = await page.request.post(`/api/employees/${id}/qr`, { headers });
  return ((await issued.json()) as { link: string }).link;
}

/** Opens a screen as the driver. On the fake: the address with `?fake`, the cue, and the language and
 * the handle kept in the tab (none for the QR link, which signs the phone in). On the stack: a client
 * of its own, the driver signed in through the real API (or the QR link the root issued), the
 * language and the handle kept on the device. The clock is the data set's today on both. */
async function open(page: Page, language: Language, opening: Opening): Promise<Client | null> {
  await setups.get(page)?.dispose();
  await page.clock.setFixedTime(CLOCK);
  const out = 'qr' in opening;
  if (!FULL()) {
    const kept = out ? '' : `fake.session.${driverId}`;
    setups.set(
      page,
      await page.addInitScript(
        ([chosen, handle]) => {
          sessionStorage.setItem('credo.language', chosen);
          if (handle) sessionStorage.setItem('credo.session', handle);
          else sessionStorage.removeItem('credo.session');
        },
        [language, kept],
      ),
    );
    const path = out
      ? `/login?client-code=${DEMO_CODE}&qr=${driverId}.${DEMO_DRIVER_QR_SECRET}`
      : opening.path;
    const cue = 'cue' in opening && opening.cue ? `&cue=${opening.cue}` : '';
    await page.goto(`${path}${path.includes('?') ? '&' : '?'}fake${cue}`);
    return null;
  }
  const client = await seed();
  const address = 'qr' in opening ? await qrLink(page, client) : opening.path;
  const handle = out ? '' : await signIn(page, client.code, DRIVER, client.people[DRIVER]);
  setups.set(
    page,
    await page.addInitScript(
      ([chosen, code, kept, device]) => {
        localStorage.setItem('credo.language', chosen);
        localStorage.setItem('credo.client', code);
        localStorage.setItem('credo.device', device);
        if (kept) localStorage.setItem('credo.session', kept);
        else localStorage.removeItem('credo.session');
      },
      [language, client.code, handle, SEED_DEVICE],
    ),
  );
  await page.goto(address);
  return client;
}

/** The office cancels the driver's request before the send, through the real API: the order's cancel
 * takes its request with it, so the driver's own send then meets a request that is cancelled. */
async function officeCancels(page: Page, client: Client) {
  const office = await signIn(page, client.code, OFFICE, client.people[OFFICE]);
  const headers = { 'x-client-code': client.code, 'x-auth-id': office, 'x-device-id': SEED_DEVICE };
  const { day, number } = waiting.order;
  const order = (await ordersOf(page, headers, day)).find(
    ({ record }) => record.number === number,
  )!;
  const cancelled = await page.request.post(orderRoutes.cancel(order.record.id), {
    headers,
    data: { version: order.v },
  });
  expect(cancelled.ok(), 'the office cancels the order, and so its request').toBe(true);
}

/** What the phone's browser has for a camera in the walk: a stream of the data set's drawn picture, so the pictures stay steady and no browser flag is needed. The canvas is drawn again and again with the same picture, since a canvas stream sends a frame when it is drawn on. */
function stillCamera(picture: string) {
  const frame = new Image();
  const ready = new Promise<void>((resolve) => {
    frame.onload = () => resolve();
  });
  frame.src = picture;
  navigator.mediaDevices.getUserMedia = async () => {
    await ready;
    const canvas = document.createElement('canvas');
    canvas.width = frame.naturalWidth;
    canvas.height = frame.naturalHeight;
    const context = canvas.getContext('2d')!;
    const draw = () => context.drawImage(frame, 0, 0);
    draw();
    setInterval(draw, 100);
    return canvas.captureStream(10);
  };
}

async function walk(page: Page, language: Language, width: number) {
  const at = (screen: string, mask: Locator[] = []) => shot(page, screen, language, width, mask);
  // The camera is the data set's picture, and the place a fixed point the driver allows when the browser asks.
  await page.addInitScript(stillCamera, DEMO_WALK_PROOF);
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 10.7769, longitude: 106.7009, accuracy: 20 });
  // The street's words are OpenStreetMap's lookup, never called from a walk: a fixed answer, a street in Quận 1 (the cross-origin answer carries its permission, as the real one does).
  await page.route('https://nominatim.openstreetmap.org/**', (route) =>
    route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*' },
      json: {
        address: {
          house_number: '12',
          road: 'Nguyễn Huệ',
          quarter: 'Bến Nghé',
          city_district: 'Quận 1',
          city: 'Thành phố Hồ Chí Minh',
          postcode: '700000',
          country: 'Việt Nam',
        },
      },
    }),
  );
  // The phone's clock stands still at one minute, so the date and time written on each photo never move its pictures (on the stack the real clock is the server's to bound, and the photos are masked instead).
  if (!FULL()) await page.clock.setFixedTime(new Date('2026-12-19T03:42:00+07:00'));
  const words = DICTIONARIES[language];
  const title = (heading: string) => page.getByRole('heading', { level: 2, name: heading });
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const request = () => page.getByRole('link', { name: waiting.number });
  const listed = async (opening: Opening) => {
    const client = await open(page, language, opening);
    await expect(title(words.nav.myDeliveries)).toBeVisible();
    await expect(request()).toBeVisible();
    return client;
  };
  /** Delivered (or, for a second photo to the same note, "Chụp thêm"), then the picture: on a phone the app's own camera opens, `between` is run while it shows its live picture, then its shutter is pressed and the picture used; from 768 the camera's file is chosen. The preview is the picture made small, shown with Send. */
  const takePhoto = async (
    between?: () => Promise<void>,
    opener: string = words.myDeliveries.deliver,
  ) => {
    if (width < WIDTHS.tablet) {
      await press(opener);
      // A second tap where a press was, within half a second, is taken for a double tap and held off: the shutter stands
      // about where the bar's press did, and the bar's report about where "Use" did, so the walk waits it out twice.
      await page.waitForTimeout(500);
      await expect(
        page.getByRole('dialog', { name: words.camera.title }).getByRole('status'),
      ).toHaveText(words.camera.live);
      await between?.();
      await press(words.camera.shutter);
      // the picture is held up to be used or taken again
      await press(words.camera.use);
      await page.waitForTimeout(500);
    } else {
      const chosen = page.waitForEvent('filechooser');
      await press(opener);
      await (await chosen).setFiles(PHOTO);
    }
    // the photo drawn whole is one, whatever the others held are (thumbnails have their own names)
    const preview = page.getByRole('img', { name: words.myDeliveries.photoAlt });
    await expect(preview).toBeVisible();
    await expect(preview).toHaveJSProperty('complete', true);
  };
  /** The note's page heads itself as the office's does: "Phiếu giao hàng <number>". The page is a phone's and a
   * tablet's alone: at a PC's width the request is read in its quick view, over the list. */
  const opened = async (opening: Opening) => {
    const client = await listed(opening);
    await request().click();
    // From 768 the card opens the request's quick view, whose foot leads on to the page where the photo and the press are; its title reads as the page's, so the panel's going is waited for.
    const panel = page.getByRole('dialog', {
      name: words.orders.requestTitle.replace('{{number}}', waiting.number),
      exact: true,
    });
    if (width >= BREAKS.wide) {
      await expect(panel).toBeVisible();
      return client;
    }
    if (width >= WIDTHS.tablet) {
      await panel.getByRole('button', { name: words.myDeliveries.open, exact: true }).click();
      await expect(panel).toHaveCount(0);
    }
    await expect(
      page.getByRole('heading', {
        name: words.orders.requestTitle.replace('{{number}}', waiting.number),
        exact: true,
      }),
    ).toBeVisible();
    return client;
  };

  // 1. Signed in by the QR code: my deliveries in tabs by status, the waiting tab open first (it holds every waiting request, a group a day).
  await open(page, language, { qr: true });
  // A sign-in lands on the home page; the driver goes on from the menu (the bottom bar on a phone, the side menu from 768).
  await expect(title(words.nav.home)).toBeVisible();
  // 7. The driver's home, once the days it reads are all read.
  await allDaysRead(page);
  await at('driver-7-home');
  // From 768 the menu is the side menu, closed at a tablet's width: opened for the press, and closed again so the later pictures stay as before.
  if (width >= WIDTHS.tablet) await showSideMenu(page, words);
  await page
    .getByRole('navigation', { name: words.nav.menu })
    .getByRole('link', { name: words.nav.myDeliveries, exact: true })
    .click();
  if (width === WIDTHS.tablet) await page.getByRole('button', { name: words.nav.hideMenu }).click();
  await expect(title(words.nav.myDeliveries)).toBeVisible();
  await expect(request()).toBeVisible();
  // The list says how far it is read until every day of the last 90 is: the picture is of the whole.
  await allDaysRead(page);
  await at('driver-1-today');

  // 2. A request opened: customer, phone, address, goods, money to collect.
  await opened({ path: '/my-deliveries' });
  await at('driver-2-request');
  // no delivery is made from a PC: nothing further to draw at its width
  if (width >= BREAKS.wide) return;

  // 3. On a phone the camera opens at once, over the whole screen, on its still picture (no picture from 768, where the file
  // chooser opens; the walk's phone is a touch context, `hasTouch`, so the app takes it for a phone); the shutter pressed, the photo taken, before it is sent.
  await opened({ path: '/my-deliveries' });
  await takePhoto(async () => {
    await at('driver-3-camera');
  });
  await at('driver-3-photo');

  // 4. Delivered: the request with its photo.
  await opened({ path: '/my-deliveries' });
  await takePhoto();
  // a second photo to the same note: "Chụp thêm", the first becoming a thumbnail
  await takePhoto(undefined, words.myDeliveries.addPhoto);
  await press(words.myDeliveries.send);
  // the line beside the badge says when it was delivered, no status
  await expect(page.getByRole('main')).toContainText(words.orders.deliveredAt.split('{{')[0]);
  // the note's proof holds both photos, stacked
  const proofs = page.getByRole('img', { name: words.orders.proofAlt });
  await expect(proofs).toHaveCount(2);
  const proof = proofs.first();
  await expect(proof).toBeVisible();
  await expect(proof).toHaveJSProperty('complete', true);
  await expect(proofs.nth(1)).toHaveJSProperty('complete', true);
  // The photo's caption says when it was taken: the fake's story clock on one side, the real time on the stack, which the
  // server bounds against its own clock, so it is masked. A phone's camera gives "taken by", from 768 the photo is chosen from
  // a file and gives "sent from a file by": the lookup meets either. The caption is one block as wide as its column on both
  // sides; at 390 it is about 45 characters of caption size in the column's 358 px, and the file caption (about 58 characters
  // in English, 46 in Vietnamese) is read in the wider columns from 768; neither side differs by more than two characters,
  // so they wrap alike or not at all. A mask hides the words, not their length.
  const pattern = (template: string) =>
    template
      .split(/\{\{\w+\}\}/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+');
  const caption = (): Locator =>
    page.getByText(
      new RegExp(`^(${pattern(words.orders.proofTaken)}|${pattern(words.orders.proofTakenFile)})$`),
    );
  // The line beside the badge says the minute and the day the server took the delivery: the fake's story clock on one side, the real time on the stack. It is one block of its own words on both sides, so the mask hides the time and moves nothing.
  const deliveredAt = (): Locator =>
    page.getByText(new RegExp(`^${pattern(words.orders.deliveredAt)}$`));
  await expect(caption().first()).toBeVisible();
  // The photos are masked on both sides: the stack's carry the server's own minute, the fake's the story clock, and with them unmasked on one side only the bottom bar would show through one mask and not the other.
  // Their words vary in length from pass to pass and can wrap: each gets a fixed stand-in of its own words before the mask.
  await steadyLine(caption(), [words.orders.proofTaken, words.orders.proofTakenFile]);
  await steadyLine(deliveredAt(), [words.orders.deliveredAt]);
  await at('driver-4-delivered', [caption(), deliveredAt(), proofs]);

  // 5. A send that failed, the photo kept. On the stack the BFF's answer is a stubbed 503.
  if (FULL()) {
    await page.route('**/api/deliveries/*/deliver', (route) =>
      route.fulfill({ status: 503, json: { error: 'Service unavailable' } }),
    );
  }
  await opened({ path: '/my-deliveries', cue: 'deliver:503' });
  await takePhoto();
  await press(words.myDeliveries.send);
  // the service answered, so the network is not named
  await expect(page.getByRole('alert')).toContainText(words.myDeliveries.unsentAgain);
  await at('driver-5-send-failed');
  await page.unroute('**/api/deliveries/*/deliver');

  // 6. The office cancelled it first. On the stack the cancel is the real API's own, made after the
  // photo is taken and before it is sent.
  const client = await opened({ path: '/my-deliveries', cue: 'deliver:409' });
  await takePhoto();
  if (client) await officeCancels(page, client);
  await press(words.myDeliveries.send);
  // a note the office cancelled with no reason says so by its badge
  await expect(
    page.getByRole('main').getByText(words.orders.state.cancelled, { exact: true }),
  ).toBeVisible();
  // The photo reached the note before the send was refused: the note draws it with its line, and the press takes another. Waited for, so the picture is never of the note still reading its photos; both masked as on screen 4.
  const sent = page.getByRole('img', { name: words.orders.proofAltAny });
  await expect(sent).toHaveJSProperty('complete', true);
  await expect(caption()).toBeVisible();
  await expect(
    page.getByRole('button', { name: words.myDeliveries.addPhoto, exact: true }),
  ).toBeVisible();
  await steadyLine(caption(), [words.orders.proofTaken, words.orders.proofTakenFile]);
  await at('driver-6-cancelled', [caption(), sent]);
}

for (const [device, width] of Object.entries(WIDTHS)) {
  test.describe(`a driver delivering with a photo, on a ${device} (${width})`, () => {
    // A phone is a touch screen: the app opens its own camera only where `(pointer: coarse)` matches (`CAMERA_QUERY`), which Chromium answers only for a context with touch. From 768 the browser is the desktop's, as before.
    test.use({
      viewport: { width, height: 800 },
      hasTouch: width < WIDTHS.tablet,
      // the stamp writes the phone's own hour: Vietnam's, whatever the machine
      timezoneId: 'Asia/Ho_Chi_Minh',
    });

    for (const [language, name] of [
      ['vi', 'Vietnamese'],
      ['en', 'English'],
    ] as const) {
      test(`walks the driver's screens in ${name}`, async ({ page }) => {
        await walk(page, language, width);
      });
    }
  });
}
