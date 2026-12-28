import { type Language, SEED_DEVICE, STACK_ENV } from '@credo/shared';
import { AUTH_HEADER, DEVICE_HEADER } from '@credo/shared';
import {
  DEMO_INVITED_NAME,
  DEMO_JOIN_TOKEN,
  DEMO_PASSKEYS,
  OPERATOR_NAME,
} from '@credo/shared/demo';
import { DICTIONARIES } from '@credo/ui/words';
import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  boxFigures,
  gotoQuietly,
  reachedPath,
  readOperatorHandle,
  recordAct,
  recordsListed,
  recordWith,
  rowOf,
  required,
  shot,
  virtualAuthenticator,
  WIDTHS,
} from '../support';

/**
 * The operator's passkeys walk: seven screens, each in Vietnamese and in English at the three widths
 * (7 × 2 × 3 = 42). The `passkeys-fake` project runs it on `pnpm fake -- …`, the UI alone over the
 * data set, with a fake authenticator that answers as a passkey would, so no passkey is ever made
 * on the machine running it, and keeps the pictures as the full run's reference. Each screen opens
 * at an address of its own. The words come from the app's own dictionaries.
 *
 * The `passkeys-full` project runs it on a stack (`pnpm stack -- …`), with Chromium's virtual
 * authenticator in place of the fake, and compares the pictures with the bases, or with the fake
 * run's. The stack holds the data set's operators as the fake does: `operator`, signed in by a
 * handle the stack gives (no ceremony, so no passkey of theirs is stamped with today), and the
 * invited one with a link made by `operator`, which serves once. So the full walk meets its screens
 * in the order the link allows: the link unused, a passkey that is not given, one that no operator
 * holds, the join, the link spent, one's own passkeys, the sign-in ended.
 */

/** Where a screen opens: the address (a join link's token is in its fragment), whether the operator
 * is signed in, and the failure the fake answers once. */
type Opening = { path: string; operator?: true; cue?: string };

/** The link of the invited operator in the data set, as the operator is sent it. */
const JOIN_LINK = `/operator/join#${DEMO_JOIN_TOKEN}`;

/** Opens a screen on the fake: the address with `?fake` before any fragment, and the cue; the
 * language and the operator's handle are kept in the tab. */
async function open(page: Page, language: Language, { path, operator, cue }: Opening) {
  await page.addInitScript(
    ([chosen, handle]) => {
      sessionStorage.setItem('credo.language', chosen);
      if (handle) sessionStorage.setItem('credo.operator', handle);
      else sessionStorage.removeItem('credo.operator');
    },
    [language, operator ? 'fake.operator' : ''],
  );
  const [route, fragment] = path.split('#');
  await page.goto(`${route}?fake${cue ? `&cue=${cue}` : ''}${fragment ? `#${fragment}` : ''}`);
}

/** A label as a whole, the star of a required one allowed: a bare string matches any label that
 * holds it. */
const exactly = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`);

/** Opens the rename's dialog on the first key listed, named `name`: its ⋯ menu, then Rename (a menu item, or on a phone the key's row and a button of the sheet). */
async function renameDialog(page: Page, words: (typeof DICTIONARIES)[Language], name: string) {
  await recordAct(page, words.person.moreActs, name, words.passkey.rename);
  await expect(page.getByRole('dialog', { name: words.passkey.renameTitle })).toBeVisible();
}

const FULL = () => test.info().project.name === 'passkeys-full';

async function walk(page: Page, language: Language, width: number) {
  const at = (screen: string, mask: Locator[] = []) => shot(page, screen, language, width, mask);
  const words = DICTIONARIES[language];
  const title = (heading: string) => page.getByRole('heading', { level: 2, name: heading });
  const field = (label: string) => page.getByRole('textbox', { name: exactly(label) });
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const alert = (text: string) => expect(page.getByRole('alert')).toHaveText(text);

  // 1. A join link opened: whose it is, who made it, the button to make a passkey.
  await open(page, language, { path: JOIN_LINK });
  await expect(title(words.passkey.joinTitle)).toBeVisible();
  await expect(
    page.getByText(words.passkey.joinFor.replace('{{name}}', DEMO_INVITED_NAME)),
  ).toBeVisible();
  await expect(
    page.getByText(words.passkey.joinMadeBy.replace('{{name}}', OPERATOR_NAME)),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: words.passkey.makeButton, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('group', { name: words.user.language })).toBeVisible();
  await at('pk-1-join');

  // 2. One's own passkeys: each by its name, the one in use tagged, one made before names by its day,
  // when each was added and last used.
  await open(page, language, { path: '/operator/passkeys', operator: true });
  await expect(title(words.passkey.title)).toBeVisible();
  await expect(recordWith(page, DEMO_PASSKEYS[0].name ?? '')).toBeVisible();
  await expect(
    rowOf(page, DEMO_PASSKEYS[0].name ?? '').getByText(words.passkey.inUse, { exact: true }),
  ).toBeVisible();
  await expect(recordWith(page, words.passkey.keyOf)).toBeVisible();
  // The row of the key with no name: its last use is drawn as a cell and, on a phone, as its line.
  await expect(
    rowOf(page, words.passkey.keyOf).getByText(words.passkey.never, { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: words.passkey.add, exact: true })).toBeVisible();
  await at('pk-2-passkeys');

  // 3. The passkey not given: the fake authenticator is cued to refuse once.
  await open(page, language, { path: '/operator', cue: 'passkey:notGiven' });
  await expect(title(words.operator.signIn)).toBeVisible();
  await press(words.passkey.signInButton);
  await alert(words.passkey.notGiven);
  await at('pk-3-not-given');

  // 4. A passkey that opens nothing here: the sign-in answers a 401 once.
  await open(page, language, { path: '/operator', cue: 'operatorPasskeySignIn:401' });
  await expect(title(words.operator.signIn)).toBeVisible();
  await press(words.passkey.signInButton);
  await alert(words.passkey.refused);
  await at('pk-4-no-operator');

  // 5. A link used, too old or replaced: the opening answers a 404 once.
  await open(page, language, { path: JOIN_LINK, cue: 'operatorJoinOptions:404' });
  await alert(words.passkey.dead);
  await expect(page.getByRole('group', { name: words.user.language })).toBeVisible();
  await at('pk-5-link-dead');

  // 6. The sign-in ended mid-task: the make answers a 401 once, under the form that was typed.
  await open(page, language, {
    path: '/operator/clients/new',
    operator: true,
    cue: 'makeClient:401',
  });
  await expect(title(words.operator.newTitle)).toBeVisible();
  await field(words.operator.companyName).fill('Minh Phát');
  await field(words.operator.ownerPhone).fill('0909 123 456');
  await field(words.operator.ownerName).fill('Nguyễn Thị Hoa');
  await press(words.operator.make);
  await expect(page.getByRole('dialog', { name: words.passkey.endedTitle })).toBeVisible();
  await expect(field(words.operator.companyName)).toHaveValue('Minh Phát');
  // The sign-in address the form makes from the name: its port differs on every run, so the picture masks it.
  // Held by ui/src/parts/NewClient.test.tsx ("asks for a code, the company’s name and its owner’s full name, and says
  // what a code may be").
  const address = page.getByText(/\/login\?client-code=minh-phat$/);
  await expect(address).toBeVisible();
  // The form behind the dialog lists the boxes, whose free disk and companies are real on a stack and
  // invented on the fake: those figures alone are covered. A dialog hides the list from role queries, so
  // it is found by its role attribute. Held by ui/src/parts/NewClientBoxes.test.tsx ("C9: The form lists each box
  // with its free disk and its companies, the home box chosen").
  const boxes = page.locator('[role=radiogroup]');
  await expect(boxes).toBeVisible();
  await at('pk-6-sign-in-ended', [...(await boxFigures(boxes)), address]);

  // 7. A passkey renamed: the first key's ⋯ menu, Rename, the box holding its name.
  await open(page, language, { path: '/operator/passkeys', operator: true });
  await expect(title(words.passkey.title)).toBeVisible();
  await renameDialog(page, words, DEMO_PASSKEYS[0].name ?? '');
  await expect(field(words.passkey.renameLabel)).toHaveValue(DEMO_PASSKEYS[0].name ?? '');
  await at('pk-7-rename');
}

/** Opens a screen on the stack (the full walk takes its pictures with `picture`, not `at`, which
 * the visual package reads as the fake walk's list of screens): the language kept on the device, and the operator's handle when the
 * screen is for one signed in, taken off the device when it is not. A script added for an earlier
 * screen runs first, so the last one added decides. */
async function openFull(page: Page, language: Language, handle: string | null, address: string) {
  await page.addInitScript(
    ([chosen, kept, device]) => {
      localStorage.setItem('credo.language', chosen);
      localStorage.setItem('credo.device', device);
      if (kept) localStorage.setItem('credo.operator', kept);
      else localStorage.removeItem('credo.operator');
    },
    [language, handle ?? '', SEED_DEVICE],
  );
  await gotoQuietly(page, address);
}

async function walkFull(page: Page, language: Language, width: number) {
  const picture = (screen: string, mask: Locator[] = []) =>
    shot(page, screen, language, width, mask);
  const words = DICTIONARIES[language];
  const link = required(STACK_ENV.CREDO_OPERATOR_LINK);
  /** One match for each passkey listed, at any width: a ⋯ menu a key from 768, its row on a phone. */
  const keys = () => recordsListed(page, words.person.moreActs);
  const title = (heading: string) => page.getByRole('heading', { level: 2, name: heading });
  const field = (label: string) => page.getByRole('textbox', { name: exactly(label) });
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const alert = (text: string) => expect(page.getByRole('alert')).toHaveText(text);
  const authenticator = await virtualAuthenticator(page);
  const handle = required(STACK_ENV.CREDO_OPERATOR_HANDLE);

  // 1. The stack's link opened and not used: whose it is and who made it, as the fake's.
  await openFull(page, language, null, link);
  await expect(title(words.passkey.joinTitle)).toBeVisible();
  await expect(
    page.getByText(words.passkey.joinFor.replace('{{name}}', DEMO_INVITED_NAME)),
  ).toBeVisible();
  await expect(
    page.getByText(words.passkey.joinMadeBy.replace('{{name}}', OPERATOR_NAME)),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: words.passkey.makeButton, exact: true }),
  ).toBeVisible();
  await picture('pk-1-join');

  // 3. The passkey not given: the authenticator cannot verify the user, so the browser refuses.
  await authenticator.verified(false);
  await openFull(page, language, null, '/operator');
  await expect(title(words.operator.signIn)).toBeVisible();
  await press(words.passkey.signInButton);
  await alert(words.passkey.notGiven);
  await picture('pk-3-not-given');
  await authenticator.verified(true);

  // 4. A passkey that opens nothing here: the authenticator holds one no operator has.
  await authenticator.stranger();
  await openFull(page, language, null, '/operator');
  await expect(title(words.operator.signIn)).toBeVisible();
  await press(words.passkey.signInButton);
  await alert(words.passkey.refused);
  await picture('pk-4-no-operator');
  await authenticator.forget();

  // The join, which the walk shoots no picture of: the link's own button makes the invited
  // operator's passkey on the authenticator and spends the link.
  await openFull(page, language, null, link);
  await press(words.passkey.makeButton);
  await reachedPath(page, '/operator/clients');
  await expect(title(words.nav.clients)).toBeVisible();
  expect(
    await readOperatorHandle(page),
    'the join keeps the operator’s handle on the device',
  ).toBeTruthy();

  // 5. The link used: the same address again says it cannot be used.
  await openFull(page, language, null, link);
  await alert(words.passkey.dead);
  await picture('pk-5-link-dead');

  // The browser's answers, which no picture shows: Lan Anh signs in by the passkey the join made
  // (a real answer the stack checks: origin, rpID, signature, counter; it stamps her own last-used
  // day), then adds a second, asked for by a touch of the first. The second is made as on another
  // device: the route drops the exclusion from the options and nothing else.
  await openFull(page, language, null, '/operator');
  await expect(title(words.operator.signIn)).toBeVisible();
  await press(words.passkey.signInButton);
  await reachedPath(page, '/operator/clients');
  const hers = await readOperatorHandle(page);
  expect(hers, 'the sign-in keeps the operator’s handle on the device').toBeTruthy();
  await openFull(page, language, hers, '/operator/passkeys');
  await expect(title(words.passkey.title)).toBeVisible();
  await expect(keys()).toHaveCount(1);
  const addOptions = '**/api/operator/passkeys/options';
  await page.route(addOptions, async (route) => {
    const reply = await route.fetch();
    const body = (await reply.json()) as { options: Record<string, unknown> };
    delete body.options['excludeCredentials'];
    await route.fulfill({ response: reply, json: body });
  });
  await press(words.passkey.add);
  await expect(keys()).toHaveCount(2);
  await page.unroute(addOptions);

  // 2. One's own passkeys: the data set's two, at their fixed days, as the stack gave them.
  await openFull(page, language, handle, '/operator/passkeys');
  await expect(title(words.passkey.title)).toBeVisible();
  await expect(keys()).toHaveCount(DEMO_PASSKEYS.length);
  await expect(recordWith(page, DEMO_PASSKEYS[0].name ?? '')).toBeVisible();
  await expect(
    rowOf(page, DEMO_PASSKEYS[0].name ?? '').getByText(words.passkey.inUse, { exact: true }),
  ).toBeVisible();
  await expect(recordWith(page, words.passkey.keyOf)).toBeVisible();
  // The row of the key with no name: its last use is drawn as a cell and, on a phone, as its line.
  await expect(
    rowOf(page, words.passkey.keyOf).getByText(words.passkey.never, { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: words.passkey.add, exact: true })).toBeVisible();
  await picture('pk-2-passkeys');

  // 7. A passkey renamed: the first key's ⋯ menu, Rename, the box holding the name the stack gave it.
  await renameDialog(page, words, DEMO_PASSKEYS[0].name ?? '');
  await expect(field(words.passkey.renameLabel)).toHaveValue(DEMO_PASSKEYS[0].name ?? '');
  await picture('pk-7-rename');

  // 6. The sign-in ended mid-task: the real API's sign-out ends the session under the typed form,
  // and the make is answered with a 401.
  await openFull(page, language, handle, '/operator/clients/new');
  await expect(title(words.operator.newTitle)).toBeVisible();
  await field(words.operator.companyName).fill('Minh Phát');
  await field(words.operator.ownerPhone).fill('0909 123 456');
  await field(words.operator.ownerName).fill('Nguyễn Thị Hoa');
  // A failed call is rethrown without Playwright's call log, which prints every request header,
  // the handle among them.
  const ended = await page.request
    .post('/api/operator/sign-out', {
      headers: { [AUTH_HEADER]: handle, [DEVICE_HEADER]: SEED_DEVICE },
    })
    .catch(() => {
      throw new Error('the sign-out call failed (its headers are left out of the log)');
    });
  expect(ended.status(), 'the sign-out ends the session').toBe(204);
  await press(words.operator.make);
  await expect(page.getByRole('dialog', { name: words.passkey.endedTitle })).toBeVisible();
  await expect(field(words.operator.companyName)).toHaveValue('Minh Phát');
  // The sign-in address the form makes from the name: its port differs on every run, so the picture masks it.
  // Held by ui/src/parts/NewClient.test.tsx ("asks for a code, the company’s name and its owner’s full name, and says
  // what a code may be").
  const address = page.getByText(/\/login\?client-code=minh-phat$/);
  await expect(address).toBeVisible();
  // The form behind the dialog lists the boxes, whose free disk and companies are real on a stack and
  // invented on the fake: those figures alone are covered. A dialog hides the list from role queries, so
  // it is found by its role attribute. Held by ui/src/parts/NewClientBoxes.test.tsx ("C9: The form lists each box
  // with its free disk and its companies, the home box chosen").
  const boxes = page.locator('[role=radiogroup]');
  await expect(boxes).toBeVisible();
  await picture('pk-6-sign-in-ended', [...(await boxFigures(boxes)), address]);
}

for (const [device, width] of Object.entries(WIDTHS)) {
  test.describe(`the operator's passkeys, on a ${device} (${width})`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const [language, name] of [
      ['vi', 'Vietnamese'],
      ['en', 'English'],
    ] as const) {
      test(`walks all seven screens in ${name}`, async ({ page }) => {
        await (FULL() ? walkFull : walk)(page, language, width);
      });
    }
  });
}
