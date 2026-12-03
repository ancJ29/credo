import { type Language, STACK_ENV } from '@credo/shared';
import { DEMO_INVITED_NAME, DEMO_TEAM } from '@credo/shared/demo';
import { DICTIONARIES } from '@credo/ui/words';
import { expect, type Page, test } from '@playwright/test';
import { required, shot, userMenuRow, virtualAuthenticator, WIDTHS } from '../support';

/**
 * The walk of the console's operators: six screens, each in Vietnamese and in English at the three
 * widths (6 × 2 × 3 = 36), numbered 1 to 6 as the plans name them; the delete, screen 5, is walked
 * second to last, since it leaves the roster without the data set's colleague, and the add, screen 3,
 * last, since on the stack its added name stays in the list that 4 and 5 draw behind their confirms. The `team-fake` project runs
 * it on `pnpm fake -- …`, the UI alone over the data set, whose fake authenticator and fake join link
 * are invented, and keeps the pictures as the full run's reference. Each screen opens at an address
 * of its own. The words come from the app's own dictionaries.
 *
 * The `team-full` project runs it on a stack of its own for each test (`pnpm stack -- …`), with
 * Chromium's virtual authenticator holding the passkey the stack hands over, so the touch the add
 * asks for is a real one that the BFF checks. The stack's join links are minted, so they are masked on
 * screens 3 and 4.
 */

const FULL = () => test.info().project.name === 'team-full';
const LIST = '/operator/operators';
const NEW = `${LIST}/new`;
const NAME = 'Thu Hà';

/** A label as a whole, the star of a required one allowed. */
const exactly = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`);

/** Opens the page. On the fake: the address with `?fake`, the language and the operator's handle
 * kept in the tab. On the stack: the language and the handle kept on the device. */
async function open(page: Page, language: Language, path: string) {
  if (!FULL()) {
    await page.addInitScript(
      ([chosen, handle]) => {
        sessionStorage.setItem('credo.language', chosen);
        sessionStorage.setItem('credo.operator', handle);
      },
      [language, 'fake.operator'],
    );
    await page.goto(`${path}?fake`);
    return;
  }
  await page.addInitScript(
    ([chosen, kept]) => {
      localStorage.setItem('credo.language', chosen);
      localStorage.setItem('credo.operator', kept);
    },
    [language, required(STACK_ENV.CREDO_OPERATOR_HANDLE)],
  );
  await page.goto(path);
}

async function walk(page: Page, language: Language, width: number) {
  const words = DICTIONARIES[language];
  const title = (heading: string) => page.getByRole('heading', { level: 2, name: heading });
  /** A title with the colleague's name in it. */
  const fill = (text: string) => text.replace('{{name}}', DEMO_TEAM[1].name);
  const nameBox = () => page.getByRole('textbox', { name: exactly(words.team.nameLabel) });
  /** The colleague's row, a table row or a record card at this width, and an act in the menu of it. */
  const askFor = async (act: string) => {
    await page
      .locator('tr, [data-testid="record"]')
      .filter({ hasText: DEMO_TEAM[1].name })
      .getByRole('button', { name: words.person.moreActs, exact: true })
      .click();
    await userMenuRow(page, act, true).click();
  };
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  /** A form's heading is clicked, so no field is left focused for the picture. */
  const unfocus = () => page.getByRole('heading', { level: 2 }).click();
  const at = (screen: string, mask: Parameters<typeof shot>[4] = []) =>
    shot(page, screen, language, width, mask);

  // The stack's passkey is on the authenticator before the first touch.
  const authenticator = FULL() ? await virtualAuthenticator(page) : null;
  if (authenticator) {
    await authenticator.hold(
      JSON.parse(required(STACK_ENV.CREDO_OPERATOR_PASSKEY)) as Parameters<
        typeof authenticator.hold
      >[0],
    );
  }

  // 1. The operators: name, state, added by whom and when, passkeys, last sign-in; you marked.
  await open(page, language, LIST);
  await expect(title(words.nav.operators)).toBeVisible();
  await expect(page.getByText(DEMO_INVITED_NAME, { exact: true }).first()).toBeVisible();
  // The stack's three operators are the fake's: the colleague whose adder is deleted too.
  await expect(page.getByText(DEMO_TEAM[1].name, { exact: true })).toBeVisible();
  await at('tm-1-list');

  // 2. Creating an operator: a name.
  await open(page, language, NEW);
  await expect(title(words.team.newTitle)).toBeVisible();
  await nameBox().fill(NAME);
  await unfocus();
  await at('tm-2-name');

  // 4. A new link for the active colleague, asked in a confirm over the list, shown once. The stack's is minted, so masked.
  await open(page, language, LIST);
  await askFor(words.team.replaceLink);
  await expect(title(fill(words.team.linkTitle))).toBeVisible();
  await press(words.team.linkMake);
  await expect(title(words.team.linkMadeTitle)).toBeVisible();
  await at('tm-4-link', [page.getByRole('textbox', { name: exactly(words.team.link) })]);

  // 6. The name taken, whatever its capitals: nothing added, the name kept.
  await open(page, language, NEW);
  await nameBox().fill(DEMO_INVITED_NAME.toLowerCase());
  await press(words.team.make);
  await expect(page.getByRole('alert')).toHaveText(words.team.taken);
  await expect(nameBox()).toHaveValue(DEMO_INVITED_NAME.toLowerCase());
  await unfocus();
  await at('tm-6-taken');

  // 5. Deleting the colleague, walked after all but the add: the confirm over the list says what goes, one touch, and the list comes
  // back without them.
  await open(page, language, LIST);
  await askFor(words.team.delete);
  await expect(title(fill(words.team.deleteTitle))).toBeVisible();
  await at('tm-5-delete');
  await press(words.team.deleteMake);
  await expect(title(fill(words.team.deleteTitle))).toHaveCount(0);
  await expect(title(words.nav.operators)).toBeVisible();
  await expect(page.getByText(DEMO_INVITED_NAME, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(DEMO_TEAM[1].name, { exact: true })).toHaveCount(0);

  // 3. Added: the join link, once, to send. The stack's is minted, so masked. Walked last: on the
  // stack the added name stays in the list, which 4 and 5 draw behind their confirms and which must
  // be the data set's there, as on the fake.
  await open(page, language, NEW);
  await nameBox().fill(NAME);
  await press(words.team.make);
  await expect(title(words.team.addedTitle)).toBeVisible();
  await at('tm-3-added', [page.getByRole('textbox', { name: exactly(words.team.link) })]);
}

for (const [device, width] of Object.entries(WIDTHS)) {
  test.describe(`the console's operators, on a ${device} (${width})`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const [language, name] of [
      ['vi', 'Vietnamese'],
      ['en', 'English'],
    ] as const) {
      test(`walks all six screens in ${name}`, async ({ page }) => {
        await walk(page, language, width);
      });
    }
  });
}
