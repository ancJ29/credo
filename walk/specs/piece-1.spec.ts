import { deflateSync } from 'node:zlib';
import {
  AUTH_HEADER,
  CLIENT_HEADER,
  type ConfigDoc,
  DEVICE_HEADER,
  drawIcon,
  type Language,
  pngOf,
  ROUTES,
  SEED_DEVICE,
  type TenantConfig,
  STACK_ENV,
} from '@credo/shared';
import { DEMO_TODAY } from '@credo/shared/demo';
import { DICTIONARIES, LANGUAGE_NAMES } from '@credo/ui/words';
import { type APIRequestContext, expect, type Locator, type Page, test } from '@playwright/test';
import {
  allDaysRead,
  required,
  shot,
  showSideMenu,
  userMenuRow,
  versionButton,
  WIDTHS,
  holdStill,
  leaveStep,
  unfold,
  unfoldRights,
  CLOCK,
} from '../support';

/**
 * Piece 1's walk, the client's admin: twenty-two screens, each in Vietnamese and in English, each at
 * the PC, tablet and phone widths the visual report draws, each saved with Playwright's own
 * screenshot check against its committed base image (22 × 2 × 3 = 132). The stack
 * (`pnpm stack -- …`) gives the address, the demo client's code and the root's sign-in in the
 * environment, and the walk opens the client's link, as its root would. Words come from the app's
 * own dictionaries, so a renamed label turns this red where it was renamed.
 */

const CODE = required(STACK_ENV.CREDO_CLIENT_CODE);
const LINK = `/login?client-code=${CODE}`;
/** A code no client holds, for screen 9. */
const NO_SUCH_COMPANY = 'no-such-company';
const ROOT = {
  name: required(STACK_ENV.CREDO_ROOT_NAME),
  password: required(STACK_ENV.CREDO_ROOT_PASSWORD),
};
const SCOPE = { [CLIENT_HEADER]: CODE };

/** A label as a whole, the star of a required one allowed. */
const exactly = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`);

/** The company the sign-up screens ask for, and the address its name makes. */
const SIGN_UP_CODE = 'gach-men-phu-quy';
const SIGN_UP = {
  name: 'Gạch Men Phú Quý',
  contactName: 'Lê Hoàng Nam',
  contactPhone: '0903 111 222',
};

const NEW_NAME = 'Minh Phát Sài Gòn';
/** The formatted name and the description the root types: a bold part, a second colour, a break. */
const NEW_FORMATTED = '<b>Minh Phát</b><br><span style="color:#1d3557">Sài Gòn</span>';
const NEW_DESCRIPTION = 'Vật liệu xây dựng, giao tận công trình';
/** What the other save, made through the API, calls the company. */
const THEIR_NAME = 'Minh Phát Bình Dương';
/** The white mark the root uploads as the logo for the coloured header: bytes from here, no file. */
const LIGHT_MARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M13 33V15l11 12 11-12v18" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>';
/** The icons the root uploads, drawn by `shared`'s drawer in another colour than the company's, as
 * PNG bytes from here, no file: a phone-app icon of 512 pixels is the least the field takes. */
const ICON_OF = (side: number) =>
  Buffer.from(
    pngOf(drawIcon({ name: NEW_NAME, code: CODE, colour: '#6a4c93' }, side), (raw) =>
      deflateSync(raw),
    ),
  );
const TAB_ICON_PNG = ICON_OF(64);
const APP_ICON_PNG = ICON_OF(512);

/** The settings as the stack made them, to put back after a walk saved over them. */
let original: TenantConfig;

async function write(request: APIRequestContext, route: string, body: unknown, authId?: string) {
  return await request.fetch(route, {
    method: route === ROUTES.config || route.startsWith(ROUTES.pictures) ? 'PUT' : 'POST',
    headers: {
      'content-type': 'application/json',
      [DEVICE_HEADER]: 'device-walk-restore',
      ...SCOPE,
      ...(authId ? { [AUTH_HEADER]: authId } : {}),
    },
    data: JSON.stringify(body),
  });
}

async function signedInAsRoot(request: APIRequestContext) {
  const reply = await write(request, ROUTES.signIn, ROOT);
  expect(reply.ok()).toBe(true);
  return ((await reply.json()) as { authId: string }).authId;
}

test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: required(STACK_ENV.CREDO_URL) });
  original = ((await (await request.get(ROUTES.config, { headers: SCOPE })).json()) as ConfigDoc)
    .config;
  await request.dispose();
});

test.afterEach(async ({ request }) => {
  const authId = await signedInAsRoot(request);
  const current = (await (
    await request.get(ROUTES.config, { headers: SCOPE })
  ).json()) as ConfigDoc;
  const restored = await write(
    request,
    ROUTES.config,
    { config: original, version: current.version },
    authId,
  );
  expect(restored.ok()).toBe(true);
  // The pictures the walk saved are taken away, so the next walk starts with the one logo alone and
  // the drawn icons: an icon none is stored for has the version ''.
  for (const kind of ['logo-on-colour', 'tab-icon', 'app-icon'] as const) {
    const held = current.pictures[kind];
    if (held?.version) {
      const removed = await write(
        request,
        `${ROUTES.pictures}/${kind}`,
        { picture: null, version: held.version },
        authId,
      );
      expect(removed.ok()).toBe(true);
    }
  }
  // The company the sign-up screens sent for approval is refused by the operator, so the next test of
  // this stack meets its address free: a code no request holds is a 404, which is as good.
  expect([204, 404]).toContain((await refuseSignUp(request)).status());
});

/** The operator's refusal of the sign-up the walk sent: 204 while it waits, 404 once nothing holds it. */
const refuseSignUp = (request: APIRequestContext) =>
  request.fetch(`/api/operator/sign-ups/${SIGN_UP_CODE}`, {
    method: 'DELETE',
    headers: {
      [DEVICE_HEADER]: SEED_DEVICE,
      [AUTH_HEADER]: required(STACK_ENV.CREDO_OPERATOR_HANDLE),
    },
  });

/** The address a head link of the page names. */
const linked = async (page: Page, rel: string) =>
  (await page.locator(`head link[rel="${rel}"]`).getAttribute('href'))!;

/** A picture field of the settings page by its label: the label's own tile (the label's parent: each picture is a tile of its own). */
const fieldOf = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator('xpath=..');

/** Settings opened the way a person does at this width: the side menu on a PC and a tablet, "more" in the bar of a phone, whose menu is the bar. `menuOpened` says the walk has already opened the side menu on this page (nothing closes it: the app keeps it open across pages, and the walk never reloads), so the header's button must offer to hide it; the first press of Settings says it has not (a tablet starts closed, a PC open). */
async function openSettings(
  page: Page,
  words: (typeof DICTIONARIES)[Language],
  width: number,
  menuOpened: boolean,
) {
  if (width >= WIDTHS.tablet) {
    if (menuOpened) {
      await expect(page.getByRole('button', { name: words.nav.hideMenu })).toBeVisible();
    } else {
      await showSideMenu(page, words);
    }
    await page
      .getByRole('navigation', { name: words.nav.menu })
      .getByRole('link', { name: words.nav.settings })
      .click();
  } else {
    await page
      .getByRole('navigation', { name: words.nav.menu })
      .getByRole('link', { name: words.nav.more, exact: true })
      .click();
    await page.getByRole('link', { name: words.nav.settings, exact: true }).click();
  }
}

/** The language menu opened the way a person does at this width: the header's flag on a PC and a tablet; on a phone, which has no button there, the "language" row of the More page. */
async function openLanguageMenu(page: Page, words: (typeof DICTIONARIES)[Language], width: number) {
  if (width < WIDTHS.tablet) {
    await page
      .getByRole('navigation', { name: words.nav.menu })
      .getByRole('link', { name: words.nav.more, exact: true })
      .click();
  }
  await page.getByRole('button', { name: words.user.language }).click();
}

/** The choice of the other language as the open menu draws it at this width: a menu item on a PC and a tablet; on a phone a radio of the bottom sheet titled "language" (the sheet is a dialog named by its title, each choice a radio named by its words). */
const languageChoice = (page: Page, name: string, width: number) =>
  width < WIDTHS.tablet
    ? page.getByRole('dialog').getByRole('radio', { name, exact: true })
    : page.getByRole('menuitem', { name });

/** The one Save button of a group as a person sees it at this width: "Save" on a phone, "Save changes" elsewhere. */
const saveButton = (page: Page, words: (typeof DICTIONARIES)[Language]) =>
  page.getByRole('button', {
    name: words.settings.save,
    exact: true,
  });

/** The preview as a person reaches it at this width: on a PC it is on the page; below it, it is behind the title row's "Preview", which opens a drawer, and the drawer is closed again after the checks. */
async function inPreview(
  page: Page,
  words: (typeof DICTIONARIES)[Language],
  width: number,
  check: () => Promise<void>,
) {
  if (width >= WIDTHS.pc) return check();
  await page.getByRole('button', { name: words.settings.preview, exact: true }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  await check();
  await drawer.getByRole('button', { name: words.settings.previewClose, exact: true }).click();
  await expect(drawer).toBeHidden();
}

/** A group of the settings opened from the landing: the menu's Settings goes there from anywhere in Settings, and the group's card is the link to its address. Every call comes after the walk's first Settings, so the side menu is already open. */
async function openGroup(
  page: Page,
  words: (typeof DICTIONARIES)[Language],
  width: number,
  id: 'branding' | 'staff' | 'orders' | 'deliveries' | 'flow' | 'customers',
) {
  await openSettings(page, words, width, true);
  await page.locator(`a[href="/settings/${id}"]`).click();
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: words.settings.group[id].name,
      exact: true,
    }),
  ).toBeVisible();
}

/** The example line of a code's first number of today, as the page words it for a prefix: the six digits are the held clock's day. */
const documentExample = (words: (typeof DICTIONARIES)[Language], prefix: string) =>
  new RegExp(
    `^${words.documents.example.replace('{{code}}', `${prefix}${DEMO_TODAY.slice(2).replaceAll('-', '')}-001`)}$`,
  );

async function walk(page: Page, language: Language, width: number) {
  const at = (screen: string, mask: Locator[] = []) => shot(page, screen, language, width, mask);
  const words = DICTIONARIES[language];
  // A phone's settings section has no company bar: what the header wears is read from 768.
  const barred = width >= WIDTHS.tablet;
  /** What saving a group says, by the group's title. */
  const branded = words.settings.savedMark;
  await page.addInitScript((chosen) => localStorage.setItem('credo.language', chosen), language);

  // 1. Sign in, in the company's name and colours, from the client's own link.
  await page.goto(LINK);
  await expect(page.getByRole('heading', { level: 1, name: 'Minh Phát' })).toBeVisible();
  // The head, before any picture: the tab's and the home screen's icons answer PNGs, the manifest
  // the company's name and the start that names it.
  for (const rel of ['icon', 'apple-touch-icon']) {
    await expect(page.locator(`head link[rel="${rel}"]`)).toHaveAttribute(
      'href',
      /\/api\/pictures\//,
    );
    const answer = await page.request.get(await linked(page, rel));
    expect(answer.ok(), rel).toBe(true);
    expect(answer.headers()['content-type'], rel).toMatch(/^image\/png/);
  }
  const manifest = await page.request.get(await linked(page, 'manifest'));
  expect(manifest.ok()).toBe(true);
  expect(await manifest.json()).toMatchObject({ name: original.name, start_url: LINK });
  await at('1-sign-in');

  // 2. Sign-in refused.
  await page.getByLabel(words.auth.username, { exact: true }).fill(ROOT.name);
  await page.getByLabel(words.auth.password, { exact: true }).fill('not the password');
  await page.getByRole('button', { name: words.auth.submit, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(words.auth.refused);
  await at('2-sign-in-refused');

  // 12. Sign-in after six wrong passwords: a name nobody holds, one for each language and width
  // (a pass's six tests share one stack, and the wait is kept per name), six wrong passwords, the
  // sixth answered with the wait. Taken here while the settings are as the stack made them; the
  // root's name goes back in, since screen 3 types only the password.
  await page.getByLabel(words.auth.username, { exact: true }).fill(`nobody-${language}-${width}`);
  for (let wrong = 1; wrong <= 5; wrong++) {
    await page.getByLabel(words.auth.password, { exact: true }).fill(`not the password ${wrong}`);
    await page.getByRole('button', { name: words.auth.submit, exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText(words.auth.refused);
  }
  await page.getByLabel(words.auth.password, { exact: true }).fill('not the password 6');
  await page.getByRole('button', { name: words.auth.submit, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(words.wait.seconds.replace('{{count}}', '30'));
  await at('12-sign-in-wait');
  await page.getByLabel(words.auth.username, { exact: true }).fill(ROOT.name);

  // 3. Settings: name, logo, colour, languages.
  await page.getByLabel(words.auth.password, { exact: true }).fill(ROOT.password);
  await page.getByRole('button', { name: words.auth.submit, exact: true }).click();
  // Signing in lands on the home page: Settings is opened from the menu.
  await expect(
    page.getByRole('heading', { level: 2, name: words.nav.home, exact: true }),
  ).toBeVisible();
  // 32. The owner's home, once the days it reads are all read, but no picture: the home differs between the fake's demo day and the stack's real day (its look is the walks page's scene `admin-setup/32-home` and the driver walk's `driver-7-home`).
  await allDaysRead(page, words.home.nothing);
  await openSettings(page, words, width, false);
  await expect(page.getByRole('heading', { level: 2, name: words.settings.title })).toBeVisible();
  // 23. The landing: the sections as plain rows in four groups, at every width.
  await at('23-settings-list');
  await openGroup(page, words, width, 'branding');
  await at('3-settings');

  // 24. A group changed: its bar, with Undo and Save of that group alone; Undo takes it back.
  await unfold(page, words.settings.identity);
  await page.getByLabel(words.settings.description, { exact: true }).fill(NEW_DESCRIPTION);
  await expect(page.getByTestId('save-bar')).toBeVisible();
  await at('24-save-bar');
  await page.getByRole('button', { name: words.settings.undo }).click();
  await expect(page.getByTestId('save-bar')).toHaveCount(0);

  // 25. Settings › Orders: the code's two boxes and the example line of today's first code. Then Delivery requests, the
  // same page for the other kind (numbered 31, after the walk's last). The clock is held from here to the walk's end.
  await page.clock.setFixedTime(CLOCK);
  await openGroup(page, words, width, 'orders');
  // on a phone the section is a closed fold, its line the code alone
  await unfold(page, words.documents.ordersTitle);
  await expect(page.getByText(documentExample(words, 'DH-'))).toBeVisible();
  await at('25-settings-orders');
  await openGroup(page, words, width, 'deliveries');
  await unfold(page, words.documents.deliveriesTitle);
  await expect(page.getByText(documentExample(words, 'GH-'))).toBeVisible();
  await at('31-settings-deliveries');

  // 26. Settings › Staff: Kho opened, its removal held while people work in it, the reason beside it; then back to
  // Branding for the screens after.
  await openGroup(page, words, width, 'staff');
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: words.settings.group.staff.name,
    }),
  ).toBeVisible();
  await unfold(page, words.setup.departments);
  await page.getByRole('button', { name: words.setup.edit.replace('{{name}}', 'Kho') }).click();
  await expect(page.getByRole('button', { name: `${words.setup.remove} Kho` })).toBeDisabled();
  await expect(
    page.getByText(new RegExp(words.setup.stillInDepartment.replace('{{count}}', '\\d+'))),
  ).toBeVisible();
  await at('26-settings-staff');

  // Kho's step (a phone's full screen) is shut with its "Done" before the next row's section is opened.
  await leaveStep(page, words.parts.done);

  // 27. A position opened: its staff and customer rights as two framed boxes, the other three records as one table from 1280 (a position's cell is the three-way choice, each icon named by
  // its words, which does not fit a column at 768) and as folded rows at 768 and on a phone. Opening a row closes the one open, so Kho's removal message goes with it.
  await unfold(page, words.setup.positions);
  await page
    .getByRole('button', { name: words.setup.edit.replace('{{name}}', 'Thực tập'), exact: true })
    .click();
  await expect(
    page.getByRole('group', {
      name: words.setup.edit.replace('{{name}}', 'Thực tập'),
      exact: true,
    }),
  ).toBeVisible();
  // every right is a tick in its feature's box at every width; on a phone each box is a closed fold in the step, opened here
  if (width >= WIDTHS.tablet)
    await expect(
      page.getByRole('heading', { level: 4, name: words.permissions.area.orders, exact: true }),
    ).toBeVisible();
  await unfoldRights(page, words.permissions.area.orders);
  await expect(
    page.getByRole('checkbox', { name: words.permissions.orders_canView, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('group', { name: words.setup.edit.replace('{{name}}', 'Kho'), exact: true }),
  ).toHaveCount(0);
  await at('27-settings-position');

  // The position's step (a phone's full screen) is shut with its "Done" before the bar's "More" is pressed.
  await leaveStep(page, words.parts.done);

  // 28. Statuses and rules: the order's and the delivery request's paths, read; nothing is edited.
  await openGroup(page, words, width, 'flow');
  await expect(page.getByRole('list', { name: words.flow.kind.order, exact: true })).toBeVisible();
  await at('28-settings-flow');

  // 29. Customers: the own fields of the list, read; nothing is added.
  await openGroup(page, words, width, 'customers');
  await expect(page.getByRole('heading', { level: 3, name: words.lists.ownTitle })).toBeVisible();
  await at('29-settings-customers');
  await openGroup(page, words, width, 'branding');

  // 7. A save that failed, what was typed kept.
  await unfold(page, words.settings.identity);
  await unfold(page, words.settings.frame);
  await page.getByLabel(exactly(words.settings.name)).fill(NEW_NAME);
  await page.getByRole('radio', { name: words.settings.palettes.brick }).check();
  await page.getByRole('heading', { level: 2 }).click();
  // 13. The preview wears the typed name and Brick before any save, the header still the saved one.
  if (barred) {
    await expect(
      page.getByRole('heading', { level: 1, name: 'Minh Phát', exact: true }),
    ).toBeVisible();
  }
  await at('13-preview');
  await page.route(ROUTES.config, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 503, json: { error: 'Service unavailable' } })
      : route.fallback(),
  );
  await saveButton(page, words).click();
  await expect(page.getByRole('alert')).toHaveText(words.settings.saveFailed);
  await expect(page.getByLabel(exactly(words.settings.name))).toHaveValue(NEW_NAME);
  await at('7-save-failed');
  await page.unroute(ROUTES.config);

  // 8. Someone else saved first: a second save through the real API moves the version on while
  // this page still holds the one it read, so the page's own save meets the BFF's 409. No stub:
  // the refusal is the product's own, and so is the conflict's wording.
  const authId = await signedInAsRoot(page.request);
  const stored = (await (
    await page.request.get(ROUTES.config, { headers: SCOPE })
  ).json()) as ConfigDoc;
  const theirs = await write(
    page.request,
    ROUTES.config,
    { config: { ...original, name: THEIR_NAME }, version: stored.version },
    authId,
  );
  expect(theirs.ok()).toBe(true);
  await saveButton(page, words).click();
  await expect(page.getByRole('alert')).toContainText(words.settings.conflict);
  await at('8-save-conflict');

  // The newer settings are read, and the walk types its own again over them.
  await page.getByRole('button', { name: words.settings.conflictReload }).click();
  await expect(page.getByLabel(exactly(words.settings.name))).toHaveValue(THEIR_NAME);
  await unfold(page, words.settings.identity);
  await unfold(page, words.settings.frame);
  await page.getByLabel(exactly(words.settings.name)).fill(NEW_NAME);
  await page.getByRole('radio', { name: words.settings.palettes.brick }).check();
  await page.getByRole('heading', { level: 2 }).click();

  // 4. Saved: the app shows the new name and colour.
  await saveButton(page, words).click();
  await expect(page.getByRole('status')).toHaveText(branded);
  if (barred) {
    await expect(page.getByRole('heading', { level: 1, name: NEW_NAME })).toBeVisible();
  }
  await at('4-saved');

  // 14. The formatted name and the description typed: their preview, and the preview's header and
  // card, show them before the save.
  await unfold(page, words.settings.identity);
  // The fold is pressed only where it is shut (a press on an open one would shut it, and a fill would
  // pass while it closes, in its 200 ms exit); it is read open before the first fill and again after the
  // last, so a fold that shuts while a person types stays red.
  const advanced = page.getByRole('button', { name: words.settings.formattedNameAdvanced });
  if ((await advanced.getAttribute('aria-expanded')) !== 'true') await advanced.click();
  await expect(advanced).toHaveAttribute('aria-expanded', 'true');
  await page.getByLabel(words.settings.formattedName, { exact: true }).fill(NEW_FORMATTED);
  await page.getByLabel(words.settings.description, { exact: true }).fill(NEW_DESCRIPTION);
  await page.getByRole('heading', { level: 2 }).click();
  await inPreview(page, words, width, () =>
    expect(page.locator('[data-preview="card"]')).toContainText(NEW_DESCRIPTION),
  );
  await expect(advanced).toHaveAttribute('aria-expanded', 'true');
  // The capture's 1 px instant crosses the phone width, where SettingsSection draws another tree and
  // an opened inner fold may come back shut; so each picture below is drawn with it shut, in every pass.
  // (One tree at every width is a later, when the section's looks next change.)
  const shutAdvanced = async (): Promise<void> => {
    if ((await advanced.getAttribute('aria-expanded')) === 'true') await advanced.click();
    await expect(advanced).toHaveAttribute('aria-expanded', 'false');
  };
  await shutAdvanced();
  await at('14-formatted-typed');

  // 15. Saved: the header shows the formatted name, read by the plain one.
  await saveButton(page, words).click();
  await expect(page.getByRole('status')).toHaveText(branded);
  if (barred) {
    await expect(
      page.getByRole('heading', { level: 1, name: NEW_NAME, exact: true }),
    ).toBeVisible();
    await expect(page.locator('header [aria-hidden="true"] b')).toBeVisible();
  }
  await shutAdvanced();
  await at('15-formatted-saved');

  // 21. The logo for the coloured header chosen: saved at once, and the header and the preview's
  // header wear it. Its screen follows 15 here and is numbered last.
  await unfold(page, words.settings.pictures);
  const light = fieldOf(page, words.settings.logoOnColour);
  await light.locator('input[type="file"]').setInputFiles({
    name: 'light.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(LIGHT_MARK),
  });
  await expect(light.getByRole('status')).toHaveText(words.settings.saved);
  if (barred) {
    await expect(page.locator('header img')).toHaveAttribute('src', /logo-on-colour/);
  }
  await inPreview(page, words, width, () =>
    expect(page.locator('[data-preview="header"] img')).toHaveAttribute('src', /logo-on-colour/),
  );
  await shutAdvanced();
  await at('21-logo-on-colour');

  // 22. Both icons chosen: each made by the browser and saved at once; the fields and the preview's
  // tab and home-screen tile wear them, and the head's links name their new tags.
  const tabField = fieldOf(page, words.settings.tabIcon);
  await tabField.locator('input[type="file"]').setInputFiles({
    name: 'tab.png',
    mimeType: 'image/png',
    buffer: TAB_ICON_PNG,
  });
  await expect(tabField.getByRole('status')).toHaveText(words.settings.saved);
  const appField = fieldOf(page, words.settings.appIcon);
  await appField.locator('input[type="file"]').setInputFiles({
    name: 'app.png',
    mimeType: 'image/png',
    buffer: APP_ICON_PNG,
  });
  await expect(appField.getByRole('status')).toHaveText(words.settings.saved);
  const kept = (await (
    await page.request.get(ROUTES.config, { headers: SCOPE })
  ).json()) as ConfigDoc;
  const tabTag = kept.pictures['tab-icon']?.version ?? '';
  const appTag = kept.pictures['app-icon']?.version ?? '';
  expect(tabTag).not.toBe('');
  expect(appTag).not.toBe('');
  await inPreview(page, words, width, async () => {
    await expect(page.locator('[data-preview="tab"] img')).toHaveAttribute(
      'src',
      new RegExp(`/tab-icon\\?v=${tabTag}$`),
    );
    await expect(page.locator('[data-preview="home"] img')).toHaveAttribute(
      'src',
      new RegExp(`/app-icon\\?v=${appTag}&size=192$`),
    );
  });
  await expect(page.locator('head link[rel="icon"]')).toHaveAttribute(
    'href',
    new RegExp(`/tab-icon\\?v=${tabTag}$`),
  );
  await expect(page.locator('head link[rel="apple-touch-icon"]')).toHaveAttribute(
    'href',
    new RegExp(`/app-icon\\?v=${appTag}&size=192$`),
  );
  await shutAdvanced();
  await at('22-icons');

  // 16. Signed out: the card shows the formatted name and the description. Signing in again
  // returns to Settings, for the screens after. A phone's section has no bar, so the person signs out
  // from the Settings landing, whose bar holds their menu.
  if (!barred) await openSettings(page, words, width, true);
  await page.getByRole('button', { name: ROOT.name, exact: true }).click();
  await userMenuRow(page, words.user.signOut).click();
  await expect(page.getByText(NEW_DESCRIPTION)).toBeVisible();
  await at('16-formatted-card');
  await page.getByLabel(words.auth.username, { exact: true }).fill(ROOT.name);
  await page.getByLabel(words.auth.password, { exact: true }).fill(ROOT.password);
  await page.getByRole('button', { name: words.auth.submit, exact: true }).click();
  // Signing in again returns to the address the page was left at, the Branding group's; a phone's
  // was the landing, so the group is opened again.
  if (!barred) await openGroup(page, words, width, 'branding');
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: words.settings.group.branding.name,
    }),
  ).toBeVisible();

  // 5. The language switched, from the header's button: its picture is taken here, while every
  // switch is off, so screens 1 to 9 keep the coloured frame; the menu is closed and the switch made
  // after screen 11.
  // From 768 the window is made as tall as the page for this screen: a full-page picture of a taller page makes it 1 px
  // wide for an instant (`focusWithoutScroll` of support.ts), a phone's width, where a settings section has no company
  // bar, so the header and its open menu were unmounted and the menu came back closed. The width is unchanged and the
  // window is put back after.
  await page.evaluate(() => window.scrollTo(0, 0));
  const windowBefore = page.viewportSize();
  if (!windowBefore) throw new Error('5-language-menu: the page has no viewport to restore');
  try {
    if (barred) {
      await page.setViewportSize({
        width: windowBefore.width,
        height: await page.evaluate(() => document.documentElement.scrollHeight),
      });
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
    }
    await openLanguageMenu(page, words, width);
    const choice = languageChoice(page, LANGUAGE_NAMES[language === 'vi' ? 'en' : 'vi'], width);
    await expect(choice).toBeVisible();
    // The dropdown's place holds still across three frames before the picture.
    if (barred) {
      await holdStill(
        page.getByRole('menu'),
        (dropdown) => {
          const r = dropdown.getBoundingClientRect();
          return `${dropdown.getAttribute('data-position')}/${[r.x, r.y, r.width, r.height].map(Math.round).join(',')}`;
        },
        3,
        120,
      );
    }
    // On a phone More is under the sheet, and its version is the fake's commit or the stack's: masked.
    // Held by ui/src/parts/FrameVersion.test.tsx ("says the version with the commit’s first seven characters, in the language shown, and dev as it is").
    await at('5-language-menu', [versionButton(page, words.user.version)]);
    // A menu closed during the shots fails on this line, not as a moved picture.
    await expect(choice).toBeVisible();
    await page.keyboard.press('Escape');
    // The menu, or on a phone the sheet, is closed again with nothing chosen.
    await expect(
      width < WIDTHS.tablet ? page.getByRole('dialog') : page.getByRole('menuitem'),
    ).toHaveCount(0);
  } finally {
    await page.setViewportSize(windowBefore);
  }
  // A phone read the menu on the More page: back to the group it left.
  if (width < WIDTHS.tablet) await page.goBack();

  // 10. Saved: the header and the menu in white.
  await unfold(page, words.settings.frame);
  await page.getByRole('switch', { name: words.settings.whiteHeader }).check();
  await page.getByRole('switch', { name: words.settings.whiteMenu }).check();
  await page.getByRole('heading', { level: 2 }).click();
  await saveButton(page, words).click();
  await expect(page.getByRole('status')).toHaveText(branded);
  if (barred) await expect(page.locator('header')).toHaveAttribute('data-white', 'true');
  await at('10-saved-white');

  // 11. The menu hidden to its icons: a PC's strip; a phone has its bar and no menu to hide. A company starts with
  // "show icons when the menu is hidden" on, so a save follows only where the switch was off (a stored company's choice).
  const iconsSwitch = page.getByRole('switch', { name: words.settings.menuIcons });
  if (!(await iconsSwitch.isChecked())) {
    await iconsSwitch.check();
    await page.getByRole('heading', { level: 2 }).click();
    await saveButton(page, words).click();
    await expect(page.getByRole('status')).toHaveText(branded);
  }
  await expect(iconsSwitch).toBeChecked();
  if (width >= WIDTHS.tablet) {
    const hide = page.getByRole('button', { name: words.nav.hideMenu });
    if (width === WIDTHS.pc) {
      // A PC's menu starts open: it is hidden to its icons here.
      await hide.click();
    } else {
      // A tablet's menu starts closed and may have been opened since: one of the two buttons is there, and the menu is hidden to its icons.
      const show = page.getByRole('button', { name: words.nav.showMenu });
      await expect(hide.or(show)).toBeVisible();
      if ((await hide.count()) > 0) await hide.click();
    }
    await expect(
      page
        .getByRole('navigation', { name: words.nav.menu })
        .first()
        .getByRole('link', { name: words.nav.settings }),
    ).toBeVisible();
  }
  await at('11-menu-icons');

  // 5, finished: the language switched, from the header's button (its picture is taken above).
  const other: Language = language === 'vi' ? 'en' : 'vi';
  await openLanguageMenu(page, words, width);
  await languageChoice(page, LANGUAGE_NAMES[other], width).click();
  if (width < WIDTHS.tablet) await page.goBack();
  await expect(
    page.getByRole('heading', {
      level: 2,
      name: DICTIONARIES[other].settings.group.branding.name,
    }),
  ).toBeVisible();

  // 6. The service down at start.
  await page.route(ROUTES.config, (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('alert')).toHaveText(words.common.unavailable);
  await at('6-service-down');
  await page.unroute(ROUTES.config);

  // 9. A link that names no company: the BFF's own 404, and credo's colour, never the client's.
  await page.goto(`/login?client-code=${NO_SUCH_COMPANY}`);
  await expect(
    page.getByRole('heading', { level: 2, name: words.unknownClient.title }),
  ).toBeVisible();
  await at('9-unknown-company');

  // 17. A company asks to start: the three boxes filled (no address, no password), in credo's own card.
  const fillSignUp = async () => {
    await page.getByLabel(exactly(words.signUp.name)).fill(SIGN_UP.name);
    await page.getByLabel(exactly(words.signUp.contactName)).fill(SIGN_UP.contactName);
    await page.getByLabel(exactly(words.signUp.contactPhone)).fill(SIGN_UP.contactPhone);
  };
  await page.goto('/sign-up');
  await expect(page.getByRole('heading', { level: 2, name: words.signUp.title })).toBeVisible();
  await fillSignUp();
  await at('17-sign-up');

  // 18. Every address the name makes is taken: the stack answers 409 once (it holds the name's nine addresses
  // by no company), said under the company name; the page offers no address box and no "Change".
  await page.route(
    '**/api/sign-up',
    (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'That code is taken' }),
          })
        : route.continue(),
    { times: 1 },
  );
  await page.goto('/sign-up');
  await fillSignUp();
  await page.getByRole('button', { name: words.signUp.submit, exact: true }).click();
  await expect(page.getByText(words.signUp.taken)).toBeVisible();
  await at('18-sign-up-taken');

  // 19. Sent: her phone is on her company's own address, waiting, with what happens next: no address, no password.
  await page.goto('/sign-up');
  await fillSignUp();
  await page.getByRole('button', { name: words.signUp.submit, exact: true }).click();
  await expect(
    page.getByRole('heading', { level: 2, name: words.signUp.waitingTitle }),
  ).toBeVisible();
  await expect(page.getByText(words.signUp.waitingText)).toBeVisible();
  await at('19-sign-up-sent');

  // 20. The address of the company the stack's data set holds waiting.
  await page.goto('/login?client-code=son-ha');
  await expect(
    page.getByRole('heading', { level: 2, name: words.signUp.waitingTitle }),
  ).toBeVisible();
  await at('20-address-waiting');

  // The operator refuses the request screen 19 sent, so that the next test of this stack meets its address free.
  expect((await refuseSignUp(page.request)).status()).toBe(204);
}

for (const [device, width] of Object.entries(WIDTHS)) {
  test.describe(`piece 1: the client's admin, on a ${device} (${width})`, () => {
    test.use({ viewport: { width, height: 800 } });

    test('walks all twenty-two screens in Vietnamese', async ({ page }) => {
      await walk(page, 'vi', width);
    });

    test('walks all twenty-two screens in English', async ({ page }) => {
      await walk(page, 'en', width);
    });
  });
}
