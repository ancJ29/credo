import { readFile } from 'node:fs/promises';
import {
  BREAKS,
  type Language,
  readSettingsFile,
  SEED_DEVICE,
  settingsFileOf,
  STACK_ENV,
} from '@credo/shared';
import { DEMO_TODAY } from '@credo/shared/demo';
import { demoImportFile } from '@credo/ui/import-demo';
import { DICTIONARIES } from '@credo/ui/words';
import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  boxFigures,
  recordAct,
  required,
  shot,
  showSideMenu,
  unfold,
  unfoldRights,
  WIDTHS,
} from '../support';

/**
 * The operator's walk: thirty-three screens, each in Vietnamese and in English at the three widths
 * (two at a PC's width alone: 31 × 6 + 2 × 2 = 190 pictures). The `operator-fake` project runs it on `pnpm fake -- …`, the UI alone over the
 * data set, and keeps the pictures as the full run's reference; the `operator-full` project runs it
 * on a stack (`pnpm stack -- …`) and compares them with the bases, or with the fake run's pictures.
 * Each screen opens at an address of its own, so a screen never meets what an earlier one made. The
 * words come from the app's own dictionaries. The full run's operator is the one the stack gives,
 * signed in by its handle (`CREDO_OPERATOR_HANDLE`) on the device; the join by a link is the
 * passkeys walk's.
 */

/** Where a screen opens: the address, whether the operator is signed in, and the failure the fake
 * answers once, which the full run provokes in its own way. */
type Opening = { path: string; operator?: true; cue?: string };

/** The data set's today at ten in the morning, in this Mac's time zone: where the fake's page holds its
 * clock, and where the stack's sign-up stamps stand (`SIGN_UP_DAY=demo-today`, `walk/run.sh`), so the
 * approved company's day is the same on both passes and on every run. */
const [YEAR, MONTH, DAY] = DEMO_TODAY.split('-').map(Number) as [number, number, number];
const DATA_SET_TODAY = new Date(YEAR, MONTH - 1, DAY, 10, 0, 0);

const FULL = () => test.info().project.name === 'operator-full';

/** Makes the call a cue names answer its status, as the stack would if it failed: the list is a
 * `GET` of the clients' route and making one a `POST` to it; saving a company's sign-in methods is a
 * `PUT` to its own route. */
async function provoke(page: Page, cue: string) {
  const [call, status] = cue.split(':');
  const failure = { status: Number(status), json: { error: 'Service unavailable' } };
  if (call === 'setClientSignInMethods') {
    await page.route('**/api/operator/clients/demo/sign-in-methods', (route) =>
      route.request().method() === 'PUT' ? route.fulfill(failure) : route.fallback(),
    );
    return;
  }
  const method = call === 'listClients' ? 'GET' : 'POST';
  await page.route('**/api/operator/clients', (route) =>
    route.request().method() === method ? route.fulfill(failure) : route.fallback(),
  );
}

/** Opens a screen. On the fake: the address with `?fake`, and the cue; the language and the
 * operator's handle are kept in the tab. On the stack: the language and the handle kept on the
 * device, a failure stubbed when the screen asks for one, and the address as it is. */
async function open(page: Page, language: Language, { path, operator, cue }: Opening) {
  if (!FULL()) {
    await page.addInitScript(
      ([chosen, handle]) => {
        sessionStorage.setItem('credo.language', chosen);
        if (handle) sessionStorage.setItem('credo.operator', handle);
        else sessionStorage.removeItem('credo.operator');
      },
      [language, operator ? 'fake.operator' : ''],
    );
    await page.goto(`${path}${path.includes('?') ? '&' : '?'}fake${cue ? `&cue=${cue}` : ''}`);
    return;
  }
  // A failure stubbed for an earlier screen is not this one's.
  await page.unrouteAll();
  const handle = operator ? required(STACK_ENV.CREDO_OPERATOR_HANDLE) : '';
  await page.addInitScript(
    ([chosen, kept, device]) => {
      localStorage.setItem('credo.language', chosen);
      localStorage.setItem('credo.device', device);
      if (kept) localStorage.setItem('credo.operator', kept);
      else localStorage.removeItem('credo.operator');
    },
    [language, handle, SEED_DEVICE],
  );
  if (cue) await provoke(page, cue);
  await page.goto(path);
}

/** A label as a whole, the star of a required one allowed: a bare string matches any label that
 * holds it (`Link` also names the button `Copy: Link`). */
const exactly = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`);

async function walk(page: Page, language: Language, width: number) {
  const at = (screen: string, mask: Locator[] = []) => shot(page, screen, language, width, mask);
  const words = DICTIONARIES[language];
  const title = (heading: string) => page.getByRole('heading', { level: 2, name: heading });
  const field = (label: string) => page.getByRole('textbox', { name: exactly(label) });
  const typed = (label: string, text: string) => field(label).fill(text);
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  /** The save bar's one Save as a person sees it at this width: "Save" on a phone, "Save changes" elsewhere. */
  const save = () => press(words.settings.save);
  /** A form's heading is clicked, so no field is left focused for the picture. */
  const unfocus = () => page.getByRole('heading', { level: 2 }).click();
  /** The add form's list of boxes, which the stack gives two of: each line holds the box's free disk and
   * its companies, which are real on a stack and invented on the fake, so the picture covers those
   * figures alone (`figures`) and shows each box's name, its radio and the one chosen. Held by bff/src/routes/boxes.route.test.ts (case 8) and
   * ui/src/parts/NewClientBoxes.test.tsx ("C9: The form lists each box with its free disk and its
   * companies, the home box chosen"). */
  const boxes = () => page.getByRole('radiogroup', { name: words.operator.box });
  /** The mask over the figures alone of the list's lines (`boxFigures`). */
  const figures = async () => boxFigures(boxes());
  /** The sign-in address the add form makes from the name. Its port differs on every run, so each picture of the form
   * masks it. Held by ui/src/parts/NewClient.test.tsx ("asks for a code, the company’s name and its owner’s full name,
   * and says what a code may be"). */
  const address = () => page.getByText(/\/login\?client-code=[a-z0-9-]*$/);
  /** The add form filled; each use has a phone of its own, since a stack keeps the companies the walk makes and the
   * form warns of a number that already opens one. The code is made from the name. */
  const fillClient = async (name = 'Minh Phát', phone = '0909 123 456') => {
    await typed(words.operator.companyName, name);
    await typed(words.operator.ownerPhone, phone);
    await typed(words.operator.ownerName, 'Nguyễn Thị Hoa');
  };
  /** The same form with the code typed by hand: its box opens by the press beside the address. */
  const fillCoded = async (name: string, code: string, phone: string) => {
    await typed(words.operator.companyName, name);
    await press(words.operator.codeEdit);
    await typed(words.operator.code, code);
    await typed(words.operator.ownerPhone, phone);
    await typed(words.operator.ownerName, 'Nguyễn Thị Hoa');
  };

  // 1. The operator's own door, in credo's name.
  await open(page, language, { path: '/operator' });
  await expect(page.getByRole('heading', { level: 1, name: 'Credo' })).toBeVisible();
  await expect(title(words.operator.signIn)).toBeVisible();
  await at('op-1-sign-in');

  // Screens 5, 6 and 7 are shot before the walk makes a client (screen 3), or the dashboard on a
  // stack lists the new client beside the data set's three, where the fake lists three.
  // 5. The dashboard: the five sections, who is signed in, the clients newest first.
  await open(page, language, { path: '/operator/clients', operator: true });
  await expect(title(words.nav.clients)).toBeVisible();
  await expect(page.getByText('Bình An', { exact: true })).toBeVisible();
  await showSideMenu(page, words);
  await expect(page.getByRole('navigation', { name: words.nav.menu })).toBeVisible();
  await at('op-5-dashboard');

  // 6. A section coming soon: the four unbuilt ones are one page.
  await open(page, language, { path: '/operator/usage', operator: true });
  await expect(title(words.nav.usage)).toBeVisible();
  await expect(page.getByText(words.operator.soon, { exact: true })).toBeVisible();
  await at('op-6-coming-soon');

  // 7. The list could not be loaded: the fake answers the list with a 503 once; on the stack the
  // list is stubbed to a 503.
  await open(page, language, {
    path: '/operator/clients',
    operator: true,
    cue: 'listClients:503',
  });
  await expect(page.getByRole('alert')).toHaveText(words.common.loadFailed);
  await at('op-7-list-failed');

  // 11. The company waiting for approval, above the clients: the data set's, who asked the day before.
  await open(page, language, { path: '/operator/clients', operator: true });
  await expect(
    page.getByRole('heading', { level: 3, name: words.operator.waitingTitle }),
  ).toBeVisible();
  await at('op-11-waiting');

  // 12. Refusing it asks first.
  await open(page, language, { path: '/operator/clients', operator: true });
  // the one act of a waiting row's menu is a press of its own
  await recordAct(page, words.person.moreActs, 'Sơn Hà Vật Liệu', words.operator.refuse, {
    quick: true,
    exact: false,
  });
  await expect(
    page
      .getByRole('dialog')
      .getByText(words.operator.refuseTitle.replace('{{name}}', 'Sơn Hà Vật Liệu')),
  ).toBeVisible();
  await at('op-12-refuse-asked');

  // 13. Approved: the company is made, and open at its address. The fake stamps it with the page's
  // clock, held at the data set's today; the stack's BFF holds the same instant for sign-ups.
  if (!FULL()) await page.clock.setFixedTime(DATA_SET_TODAY);
  await open(page, language, { path: '/operator/clients', operator: true });
  await recordAct(page, words.person.moreActs, 'Sơn Hà Vật Liệu', words.operator.approve, {
    quick: true,
    exact: false,
  });
  // The press asks first (at 390 the row's sheet has closed or is closing): the window is found by its title, and its own button approves.
  await page
    .getByRole('dialog')
    .filter({
      hasText: words.operator.approveTitle.replace('{{name}}', 'Sơn Hà Vật Liệu'),
    })
    .getByRole('button', { name: words.operator.approve, exact: true })
    .click();
  // The answer is the sheet of what to send her: the sign-in link (its port differs on every run) and the first
  // password (made anew on the stack, the fake's own on the fake) are masked; her phone is the data set's.
  const sheet = page.getByRole('dialog').filter({
    hasText: words.operator.approvedTitle.replace('{{name}}', 'Sơn Hà Vật Liệu'),
  });
  await expect(sheet).toBeVisible();
  await at('op-13-approved', [sheet.getByLabel(words.invite.message, { exact: true })]);
  // "Done" closes it.
  await sheet.getByRole('button', { name: words.parts.done, exact: true }).click();

  // 21. A company's page: one list in three blocks for Minh Phát, each row with what is set now. It is
  // shot before screen 14 saves, so its lines show the data set's ticks on the fake and on the stack.
  await open(page, language, { path: '/operator/clients/demo', operator: true });
  await expect(
    title(words.operator.companyTitle.replace('{{name}}', 'Minh Phát').replace('{{code}}', 'demo')),
  ).toBeVisible();
  await at('op-21-company');

  // 22. A company's settings file: the download is named for the company and reads back as its settings,
  // byte for byte; below the PC's width the import is a one-line note.
  await open(page, language, { path: '/operator/clients/demo/settings-file', operator: true });
  // on a phone the copy's section is a closed fold; the import's is open, its one line
  await unfold(page, words.settings.file.copyTitle);
  const download = page.waitForEvent('download');
  await press(words.settings.file.download);
  const file = await download;
  expect(file.suggestedFilename()).toBe('demo-settings.json');
  const text = await readFile(await file.path(), 'utf8');
  const read = readSettingsFile(text);
  expect(read).toMatchObject({
    kind: 'read',
    company: 'demo',
    parts: { settings: { name: 'Minh Phát' } },
  });
  if (read.kind === 'read') expect(settingsFileOf(read.parts, read.company)).toBe(text);
  if (width < BREAKS.wide) {
    await expect(page.getByText(words.settings.file.pcOnly, { exact: true })).toBeVisible();
  } else {
    await expect(
      page.getByLabel(exactly(words.settings.file.field)).and(page.locator('input')),
    ).toBeAttached();
  }
  await at('op-22-settings-file');

  // 24 and 23, from the PC's width: a refused file, then another company's, chosen as a person does. The
  // file is read at once; nothing is saved, and "Undo" drops it, so no later screen meets a changed company.
  if (width >= BREAKS.wide) {
    const choose = async (which: 'settings' | 'settings-wrong') => {
      const chosen = await demoImportFile(language, which);
      await page
        .getByLabel(exactly(words.settings.file.field))
        .and(page.locator('input[type="file"]'))
        .setInputFiles({
          name: chosen.name,
          mimeType: chosen.type,
          buffer: Buffer.from(await chosen.arrayBuffer()),
        });
    };
    await open(page, language, { path: '/operator/clients/demo/settings-file', operator: true });
    await choose('settings-wrong');
    await expect(page.getByText(words.settings.file.problems, { exact: true })).toBeVisible();
    await at('op-24-settings-file-refused');

    await open(page, language, { path: '/operator/clients/demo/settings-file', operator: true });
    await choose('settings');
    await expect(
      page.getByText(words.settings.file.otherCompany.replace('{{company}}', 'hoa-sen')),
    ).toBeVisible();
    await expect(
      page.getByRole('cell', { name: words.settings.colourBrand, exact: true }),
    ).toBeVisible();
    await at('op-23-settings-file-read');
    await press(words.settings.undo);
    await expect(page.getByRole('button', { name: words.settings.save, exact: true })).toHaveCount(
      0,
    );
  }

  // 25 to 28. What credo sets in the root's place, each page opened at its own address and read before it is
  // shot, none saved: the company's Branding, its Languages, its departments and positions with the people
  // counted in each, and the eleven sections its root may set in Settings, ticked as the data set has them.
  await open(page, language, { path: '/operator/clients/demo/branding', operator: true });
  await expect(title(words.settings.group.branding.name)).toBeVisible();
  await at('op-25-client-branding');

  await open(page, language, { path: '/operator/clients/demo/languages', operator: true });
  await expect(title(words.settings.group.languages.name)).toBeVisible();
  await at('op-26-client-languages');

  await open(page, language, { path: '/operator/clients/demo/staff-setup', operator: true });
  await expect(title(words.settings.group.staff.name)).toBeVisible();
  await at('op-27-client-staff-setup');

  await open(page, language, { path: '/operator/clients/demo/settings-shown', operator: true });
  await expect(title(words.operator.shown)).toBeVisible();
  for (const group of [
    words.settings.group.branding.name,
    words.settings.group.languages.name,
    words.settings.group.staff.name,
    words.settings.group.customers.name,
    words.settings.group.orders.name,
    words.settings.group.deliveries.name,
    words.settings.group.reconcile.name,
    words.settings.group.products.name,
    words.settings.group.prices.name,
    words.settings.group.stock.name,
    words.settings.group.flow.name,
  ]) {
    await expect(page.getByRole('checkbox', { name: group, exact: true })).toBeChecked();
  }
  await at('op-28-settings-shown');

  // 29. A department of the company opened on the same page: the boxes of the company's rights, ticked as the data set
  // has them (Kho sees products, orders and delivery requests). Opened, read, left: the walk saves nothing of a company's settings.
  await open(page, language, { path: '/operator/clients/demo/staff-setup', operator: true });
  await expect(title(words.settings.group.staff.name)).toBeVisible();
  await unfold(page, words.setup.departments);
  await page
    .getByRole('button', { name: words.setup.edit.replace('{{name}}', 'Kho'), exact: true })
    .click();
  await expect(
    page.getByRole('group', { name: words.setup.edit.replace('{{name}}', 'Kho'), exact: true }),
  ).toBeVisible();
  // on a phone the step's boxes are closed folds: Sản phẩm's is opened to read its ticks
  await unfoldRights(page, words.permissions.area.products);
  await expect(
    page.getByRole('checkbox', { name: words.permissions.products_canView, exact: true }),
  ).toBeChecked();
  await at('op-29-client-staff-unit');

  // 34 and 35. The company's statuses and its customers' own fields, each opened at its own address and read, none
  // saved: the root's own pages, drawn over the company's stored setting.
  await open(page, language, { path: '/operator/clients/demo/flow', operator: true });
  await expect(page.getByRole('list', { name: words.flow.kind.order, exact: true })).toBeVisible();
  await at('op-34-client-flow');

  await open(page, language, { path: '/operator/clients/demo/customer-setup', operator: true });
  await expect(page.getByRole('heading', { level: 3, name: words.lists.ownTitle })).toBeVisible();
  await at('op-35-client-customer-setup');

  // 36 and 37. The company's order codes and its delivery note codes with the drivers' departments, read, none saved.
  // Their example lines say today's code, so the clock is the data set's today on both passes (the fake's already is).
  await page.clock.setFixedTime(DATA_SET_TODAY);
  await open(page, language, { path: '/operator/clients/demo/order-setup', operator: true });
  await expect(
    page.getByRole('heading', { name: words.documents.ordersTitle, exact: true }),
  ).toBeVisible();
  await at('op-36-client-order-setup');

  await open(page, language, { path: '/operator/clients/demo/delivery-setup', operator: true });
  await expect(page.getByRole('heading', { name: words.drivers.title, exact: true })).toBeVisible();
  await at('op-37-client-delivery-setup');

  // 14. A company's staff details: what the operator has switched on for Minh Phát's people.
  await open(page, language, { path: '/operator/clients/demo/staff', operator: true });
  await expect(page.getByRole('checkbox', { name: words.setup.fieldPhoto })).toBeChecked();
  await at('op-14-staff-switches');

  // 15. The photo and the address unticked and saved.
  await open(page, language, { path: '/operator/clients/demo/staff', operator: true });
  await page.getByRole('checkbox', { name: words.setup.fieldPhoto }).uncheck();
  await page.getByRole('checkbox', { name: words.setup.fieldAddress, exact: true }).uncheck();
  await save();
  await expect(page.getByText(words.settings.savedMark)).toBeVisible();
  await at('op-15-staff-switches-saved');

  // 16. The company's sign-in methods, as the page opens: its four ticks and the one way to save.
  await open(page, language, {
    path: '/operator/clients/demo/sign-in-methods',
    operator: true,
  });
  await expect(page.getByRole('checkbox', { name: words.operator.methodCode })).toBeChecked();
  await at('op-16-sign-in-methods');

  // 17. QR code unticked and saved.
  await open(page, language, {
    path: '/operator/clients/demo/sign-in-methods',
    operator: true,
  });
  await page.getByRole('checkbox', { name: words.operator.methodQr }).uncheck();
  await save();
  await expect(page.getByText(words.settings.savedMark)).toBeVisible();
  await at('op-17-sign-in-methods-saved');

  // 18. The company's link (`clientLinkPath('demo')`), the company's sign-in screen after that save, signed out, in the same tab: it keeps the save
  // on the fake (the tab's storage) and the BFF does on the stack. The door has no QR code button.
  await open(page, language, { path: '/login?client-code=demo' });
  await expect(title(words.auth.title)).toBeVisible();
  await expect(page.getByRole('button', { name: words.qrScan.button })).toHaveCount(0);
  await at('op-18-door-without-qr');

  // 19. Every method unticked: the save is held and the bar says why, so nothing can be sent.
  await open(page, language, {
    path: '/operator/clients/demo/sign-in-methods',
    operator: true,
  });
  for (const method of [
    words.operator.methodCode,
    words.operator.methodEmail,
    words.operator.methodQr,
    words.operator.methodPasskey,
  ]) {
    await page.getByRole('checkbox', { name: method }).uncheck();
  }
  await expect(page.getByTestId('save-bar')).toContainText(words.operator.methodsNoWayIn);
  await expect(page.getByRole('button', { name: words.settings.save })).toBeDisabled();
  await at('op-19-methods-no-way-in');

  // 20. A save that fails: the fake answers the save with a 503 once; on the stack it is stubbed.
  await open(page, language, {
    path: '/operator/clients/demo/sign-in-methods',
    operator: true,
    cue: 'setClientSignInMethods:503',
  });
  await page.getByRole('checkbox', { name: words.operator.methodEmail }).uncheck();
  await save();
  await expect(page.getByRole('alert')).toHaveText(words.operator.methodsFailed);
  await at('op-20-methods-failed');

  // 2. A new company: its name, the owner's phone and full name, the sign-in address made from the name.
  await open(page, language, { path: '/operator/clients/new', operator: true });
  await expect(title(words.operator.newTitle)).toBeVisible();
  await fillClient();
  await expect(boxes()).toBeVisible();
  await unfocus();
  await at('op-2-new-client', [...(await figures()), address()]);

  // 3. Made: one message for the owner with the link, the phone and the first password, once. The link's address and
  // the password differ between the fake and the stack, so the message is masked (QA rule 7). Held by
  // bff/src/routes/operator.route.test.ts: "answers the link’s path, the root’s name and a first password
  // that signs the root in", and bff/src/calling/password.test.ts: "is a capital, nine small letters, “!”
  // and four digits, no vowel, w or d, and differs each time".
  await open(page, language, { path: '/operator/clients/new', operator: true });
  await fillClient();
  await press(words.operator.make);
  await expect(title(words.operator.madeTitle.replace('{{name}}', 'Minh Phát'))).toBeVisible();
  // What screens 30 to 33 open the company by: read from the message, never printed or kept past this walk.
  const said = await field(words.invite.message).inputValue();
  const line = (template: string) =>
    said
      .split('\n')
      .find((one) => one.startsWith(template.split('{{')[0]))!
      .slice(template.split('{{')[0].length);
  const made = {
    link: line(words.operator.messageLink),
    password: line(words.operator.messagePassword),
  };
  // The form stays behind the window, its boxes' free disk with it: painted over there, under the window.
  await boxFigures(boxes(), true);
  await at('op-3-made', [field(words.invite.message)]);

  // 4. A code already taken: the data set holds hoa-sen.
  await open(page, language, { path: '/operator/clients/new', operator: true });
  await fillCoded('Hoa Sen', 'hoa-sen', '0909 123 457');
  await press(words.operator.make);
  // said under the code's box, with a free code offered
  await expect(
    page.getByText(words.operator.codeHeld.replace('{{code}}', 'hoa-sen'), { exact: true }),
  ).toBeVisible();
  await expect(boxes()).toBeVisible();
  await unfocus();
  await at('op-4-code-taken', [...(await figures()), address()]);

  // 8. A code not in the form, said on its field before anything is sent.
  await open(page, language, { path: '/operator/clients/new', operator: true });
  await fillCoded('Minh Phát', 'mp', '0909 123 458');
  await press(words.operator.make);
  await expect(page.getByText(words.operator.codeShort, { exact: true })).toBeVisible();
  await expect(boxes()).toBeVisible();
  await unfocus();
  await at('op-8-code-invalid', [...(await figures()), address()]);

  // 9. A client not made: the fake answers the make with a 503 once; on the stack it is stubbed.
  await open(page, language, {
    path: '/operator/clients/new',
    operator: true,
    cue: 'makeClient:503',
  });
  // A name of its own: a stack holds the code screen 3 made, so the fake and the stack would make two addresses.
  await fillClient('Minh Phát Mới', '0909 123 459');
  await press(words.operator.make);
  await expect(page.getByRole('alert')).toHaveText(words.operator.failed);
  await expect(field(words.operator.companyName)).toHaveValue('Minh Phát Mới');
  await expect(address()).toContainText('client-code=minh-phat-moi');
  await expect(boxes()).toBeVisible();
  await unfocus();
  await at('op-9-make-failed', [...(await figures()), address()]);

  // 10. The second box chosen, which the stack runs as `b2`: its line is picked by its name, since
  // its free disk is the machine's own, and the client is made on it.
  // A stack keeps what screen 3 made, so this client's name, and so its code, differ from screen 3's.
  await open(page, language, { path: '/operator/clients/new', operator: true });
  await fillClient('Minh Phát B2', '0909 123 460');
  await boxes().getByRole('radio', { name: /^b2:/ }).check();
  await unfocus();
  await at('op-10-box-chosen', [...(await figures()), address()]);
  await press(words.operator.make);
  await expect(title(words.operator.madeTitle.replace('{{name}}', 'Minh Phát B2'))).toBeVisible();

  // A company made now starts with Branding alone ticked for its root, so before its owner meets the first setup (the
  // Staff section's) the operator ticks Staff on the company's page and saves. The fake keeps no company past a page, and
  // opens the data set's own company, all open, so only the stack's pass does it.
  if (FULL()) {
    await open(page, language, {
      path: '/operator/clients/minh-phat/settings-shown',
      operator: true,
    });
    const staffTick = page.getByRole('checkbox', { name: words.settings.group.staff.name });
    await expect(staffTick).not.toBeChecked();
    await staffTick.check();
    await save();
    await expect(page.getByText(words.settings.savedMark)).toBeVisible();
  }

  // 30 to 33. The company screen 3 made, as its owner meets it: opened by its link and signed in by the
  // password screen 3 showed (on the fake, the data set's own company made as a new one, any password
  // signs in). It speaks Vietnamese alone, so these four read the Vietnamese dictionary in both passes.
  const vi = DICTIONARIES.vi;
  const ownerPress = (name: string) => page.getByRole('button', { name, exact: true }).click();
  /** The page's own title is clicked, so no box is left focused: the form holds more than one second-level heading. */
  const ownerUnfocus = () =>
    page
      .getByRole('heading', {
        level: 2,
        name: new RegExp(`^(${vi.firstSetup.title}|${vi.staffNames.title})$`),
      })
      .click();
  const box = (name: string) => page.getByRole('textbox', { name, exact: true });
  await page.addInitScript(() => {
    sessionStorage.removeItem('credo.operator');
    localStorage.removeItem('credo.operator');
  });
  await page.unrouteAll();
  await page.goto(FULL() ? made.link : '/?fake&first-setup=open');
  await box(vi.auth.username).fill('root');
  await page.getByLabel(vi.auth.password, { exact: true }).fill(made.password);
  await ownerPress(vi.auth.submit);
  await expect(page.getByRole('heading', { level: 2, name: vi.firstSetup.title })).toBeVisible();
  await expect(box(vi.firstSetup.departmentName)).toHaveCount(3);
  // The owner came by the app's opening, which marks the entry, so the second button reads "Bỏ qua và tạo đơn hàng".
  await expect(
    page.getByRole('button', { name: vi.firstSetup.toOrder, exact: true }),
  ).toBeVisible();
  await ownerUnfocus();
  await at('op-30-first-setup');

  // Văn phòng and Kho taken away, ten people in Giao nhận, and the code USR- with four digits.
  const away = page.getByRole('button', { name: vi.firstSetup.remove, exact: true });
  await away.first().click();
  await away.first().click();
  await box(vi.firstSetup.number).fill('10');
  await ownerPress(vi.firstSetup.change);
  await box(vi.firstSetup.letters).fill('usr-');
  await box(vi.setup.numberingDigits).fill('4');
  await expect(
    page.getByText(vi.firstSetup.exampleYou.replace('{{code}}', 'USR-0001')),
  ).toBeVisible();
  await ownerUnfocus();
  await at('op-31-first-setup-filled');

  await ownerPress(vi.firstSetup.create.replace('{{count}}', '10'));
  await expect(page.getByText(vi.firstSetup.madeNext)).toBeVisible();
  await expect(page.getByRole('link', { name: vi.firstSetup.nameThem, exact: true })).toBeVisible();
  await at('op-32-first-setup-done');

  await page.getByRole('link', { name: vi.firstSetup.nameThem, exact: true }).click();
  await expect(page.getByRole('heading', { level: 2, name: vi.staffNames.title })).toBeVisible();
  await box(vi.staffNames.boxOf.replace('{{code}}', 'USR-0002')).fill('Trần Văn Hùng');
  await box(vi.staffNames.boxOf.replace('{{code}}', 'USR-0003')).fill('Nguyễn Thị Lan');
  await ownerUnfocus();
  await at('op-33-staff-names');
  await ownerPress(vi.staffNames.save.replace('{{count}}', '2'));
  await expect(page.getByText(vi.staffNames.saved.replace('{{count}}', '2'))).toBeVisible();
}

for (const [device, width] of Object.entries(WIDTHS)) {
  test.describe(`the operator's dashboard, on a ${device} (${width})`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const [language, name] of [
      ['vi', 'Vietnamese'],
      ['en', 'English'],
    ] as const) {
      test(`walks all thirty-three screens in ${name}`, async ({ page }) => {
        await walk(page, language, width);
      });
    }
  });
}
