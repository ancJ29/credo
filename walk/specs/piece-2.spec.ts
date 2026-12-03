import { type Language, STACK_ENV } from '@credo/shared';
import { DEMO_CODE, DEMO_CUSTOM_FIELDS, DEMO_EMPLOYEES, DEMO_QR_SECRET } from '@credo/shared/demo';
import { demoImportFile } from '@credo/ui/import-demo';
import { DICTIONARIES } from '@credo/ui/words';
import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  historyWhen,
  required,
  shot,
  showSideMenu,
  userMenuRow,
  virtualAuthenticator,
  WIDTHS,
} from '../support';

/**
 * Piece 2's groups A, B, C and D, four walks in one run: the staff setup and the staff list, the person's
 * pages, the import, the office's and the phone's, sixty screens in two tests of thirty, each in Vietnamese and in English
 * at the three widths (60 × 2 × 3 = 360). The `fake` project runs it on `pnpm fake -- …`, the UI alone over the data set,
 * and keeps the pictures as the full run's reference; the `full` project runs it on the stack
 * (`pnpm stack -- …`) and compares them with the bases, or with the fake run's pictures. Each screen opens at an address of its own, so a screen never meets
 * what an earlier one changed. Words come from the app's own dictionaries.
 */

/** Where a screen opens: the address, the data-set person signed in (the root when none, or nobody
 * for a phone that opens a QR code's link) and the failure the fake answers once, which the full run
 * provokes in its own way. `signIns` has the company use sign-in by email and by QR code. The address
 * of a QR code's link is made once the client is, since the full run issues its own. `noDrivers` has the
 * root's setup lack the right to deliver, which the data set's drivers hold: the person is then allowed
 * nothing. */
type Opening = {
  path: string | ((client: Seeded | null) => Promise<string>);
  as?: string;
  cue?: string;
  signIns?: true;
  out?: true;
  noDrivers?: true;
};

/** What the stack's seed door answers: a client made from the data set, with its first passwords. */
type Seeded = { code: string; rootPassword: string; people: Record<string, string> };

/** The walk's two halves, each its own test: its sixty screens in one test no longer fit the 120 seconds on a 4-processor runner
 * (QA rule 6 rejects a longer timeout). The first takes the setup and the staff screens 1 to 28 (30 screens), the second the rest (30). */
type Half = 'first' | 'second';

const FULL = () => test.info().project.name === 'full';

/** The save of one person: screen 11 stubs it to a 503 and takes the stub away after. */
const EMPLOYEE_SAVE = '**/api/employees/*';

/** The save of a person's login email: screen 41 stubs it to a 503 and takes the stub away after. */
const EMAIL_SAVE = '**/api/employees/*/email';

/** The fake's handle for a data-set person, and the root's; a device keeps it in the tab. */
const handleOf = (code?: string) =>
  code === undefined
    ? 'fake.session'
    : `fake.session.${DEMO_EMPLOYEES.find((person) => person.code === code)!.id}`;

/** A client of its own, made by the stack from the data set: an add or an archive cannot be undone,
 * so no screen opens on a client an earlier one changed. */
async function seed(): Promise<Seeded> {
  const reply = await fetch(required(STACK_ENV.CREDO_SEED_URL), { method: 'POST' });
  if (!reply.ok) throw new Error(`the stack's seed door answered ${reply.status}`);
  return (await reply.json()) as Seeded;
}

/** The session handle the BFF gives a data-set person (the root when none), on a device of the
 * walk's own, so a screen opens signed in without typing the sign-in. */
async function signedIn(page: Page, client: Seeded, as?: string) {
  const [name, password] =
    as === undefined ? ['root', client.rootPassword] : [as, client.people[as]];
  const reply = await page.request.post('/api/auth/sign-in', {
    headers: { 'x-client-code': client.code, 'x-device-id': 'device-walk-seed' },
    data: { name, password },
  });
  expect(reply.ok(), `${name} signs in on ${client.code}`).toBe(true);
  return ((await reply.json()) as { authId: string }).authId;
}

/** The init script of each page's latest opening, to be removed by the next. */
const setups = new WeakMap<Page, Awaited<ReturnType<Page['addInitScript']>>>();

/** Opens a screen. On the fake: the address with `?fake`, the cue and the sign-in switches. On the
 * stack: a client of its own with those switches saved through the real API, the language and the
 * person's handle kept on the device (none for a phone that is signed out), and the address as it is. */
async function open(page: Page, language: Language, opening: Opening) {
  const { as, cue, signIns, out, noDrivers } = opening;
  // Only this opening's setup may run: an earlier one would run again on every navigation, in no set order.
  await setups.get(page)?.dispose();
  if (!FULL()) {
    const setup = await page.addInitScript(
      ([chosen, handle]) => {
        sessionStorage.setItem('credo.language', chosen);
        if (handle) sessionStorage.setItem('credo.session', handle);
        else sessionStorage.removeItem('credo.session');
        // The staff list keeps its narrowing for 4 hours: an opening starts from a clean list, as a fresh device does.
        for (const key of Object.keys(sessionStorage)) {
          if (key.startsWith('credo.list.')) sessionStorage.removeItem(key);
        }
      },
      [language, out ? '' : handleOf(as)],
    );
    setups.set(page, setup);
    const path = typeof opening.path === 'string' ? opening.path : await opening.path(null);
    const glue = path.includes('?') ? '&' : '?';
    await page.goto(
      `${path}${glue}fake${cue ? `&cue=${cue}` : ''}${signIns ? '&sign-ins' : ''}${noDrivers ? '&no-drivers' : ''}`,
    );
    return null;
  }
  const client = await seed();
  if (signIns) await switchSignInsOn(page, client);
  if (noDrivers) await withoutDriversAllowed(page, client);
  const handle = out ? '' : await signedIn(page, client, as);
  const setup = await page.addInitScript(
    ([chosen, code, kept]) => {
      localStorage.setItem('credo.language', chosen);
      localStorage.setItem('credo.client', code);
      if (kept) localStorage.setItem('credo.session', kept);
      else localStorage.removeItem('credo.session');
    },
    [language, client.code, handle],
  );
  setups.set(page, setup);
  await page.goto(typeof opening.path === 'string' ? opening.path : await opening.path(client));
  return client;
}

/** The company turns on the email and the QR sign-in, through the real API as the root does. */
async function switchSignInsOn(page: Page, client: Seeded) {
  const root = await signedIn(page, client);
  const headers = { 'x-client-code': client.code, 'x-auth-id': root };
  const { setup, version } = (await (
    await page.request.get('/api/staff-setup', { headers })
  ).json()) as { setup: { fields?: object }; version: string };
  const saved = await page.request.put('/api/staff-setup', {
    headers,
    data: { setup: { ...setup, fields: { ...setup.fields, email: true, qr: true } }, version },
  });
  expect(saved.ok(), 'the sign-in switches are saved').toBe(true);
}

/** The root saves the staff setup with the right to deliver taken from every department, through the
 * real API: the data set's drivers are then allowed nothing. */
async function withoutDriversAllowed(page: Page, client: Seeded) {
  const root = await signedIn(page, client);
  const headers = { 'x-client-code': client.code, 'x-auth-id': root };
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

/** The address of a QR code's link for a warehouse member of the data set: on the fake its stand-in
 * (or a secret no one holds, for a code used before); on the stack one issued by the root, and for a
 * code used before, opened once by a phone that is not the page's. */
const qrAddress = (page: Page, used: boolean) => async (client: Seeded | null) => {
  const bao = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!;
  if (!client) {
    return `/login?client-code=${DEMO_CODE}&qr=${bao.id}.${used ? 'used-before-qr-code' : DEMO_QR_SECRET}`;
  }
  const headers = { 'x-client-code': client.code, 'x-auth-id': await signedIn(page, client) };
  const listed = (await (await page.request.get('/api/employees', { headers })).json()) as {
    employees: { id: string; code: string }[];
  };
  const id = listed.employees.find((person) => person.code === 'EMP-0004')!.id;
  const issued = (await (
    await page.request.post(`/api/employees/${id}/qr`, { headers })
  ).json()) as {
    link: string;
  };
  if (used) {
    const secret = new URL(issued.link, 'http://x').searchParams.get('qr')!.split('.')[1];
    await page.request.post('/api/auth/sign-in-qr', {
      headers: { 'x-client-code': client.code, 'x-device-id': 'device-walk-other' },
      data: { id, secret },
    });
  }
  return issued.link;
};

/** Someone else saves a data-set person first, through the real API, so the page's own save meets
 * the BFF's 409: no stub, the refusal and its wording are the product's. The fake answers the same
 * save with a cue. */
async function someoneSavesFirst(page: Page, client: Seeded, code: string) {
  const root = await signedIn(page, client);
  const headers = { 'x-client-code': client.code, 'x-auth-id': root };
  const listed = (await (await page.request.get('/api/employees', { headers })).json()) as {
    employees: { id: string; code: string }[];
  };
  const id = listed.employees.find((person) => person.code === code)!.id;
  const { employee, version } = (await (
    await page.request.get(`/api/employees/${id}`, { headers })
  ).json()) as { employee: { name: string; extra: object }; version: string };
  const theirs = await page.request.put(`/api/employees/${id}`, {
    headers,
    data: { version, name: employee.name, extra: { ...employee.extra, phone: '0903 111 999' } },
  });
  expect(theirs.ok()).toBe(true);
}

/** The name of one of the data set's own fields, in the language shown. */
const fieldName = (key: string, language: Language) =>
  DEMO_CUSTOM_FIELDS.find((field) => field.key === key)!.label[language];

/** A label as a whole, the star of a required one allowed: a bare string matches any label that
 * holds it (`Phone` also names `Personal phone`, `Key` also `Option key` and `Remove Key`). */
const exactly = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`);

/** A person of the data set, by name, from the list. */
const personNamed = async (page: Page, name: string, language: Language) => {
  // The name opens the quick view, and its foot opens the page. The list's button is the one in the
  // page's main (a table or cards, by width): a person signed in as this one has the same name on
  // the header's menu, outside main, and that button is there before the list has drawn its rows.
  await page.getByRole('main').getByRole('button', { name, exact: true }).click();
  // On a phone the card goes to the person's page itself; from a tablet up the quick view opens and its foot opens the page.
  if ((page.viewportSize()?.width ?? 0) >= WIDTHS.tablet) {
    await page
      .getByRole('button', { name: DICTIONARIES[language].staff.openFull, exact: true })
      .click();
  }
  await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
};

/** Chooses the data set's staff file in the import page's file field, as a person does, and waits
 * for the page to show it chosen: the page hears the choice a moment after it is set. */
async function chooseFile(page: Page, language: Language, which: 'import' | 'import-no-name') {
  const words = DICTIONARIES[language];
  const file = await demoImportFile(language, which);
  // The label also names the box drawn over the input, so the lookup is the file input by its name.
  const field = page.getByLabel(exactly(words.import.file)).and(page.locator('input[type="file"]'));
  await field.setInputFiles({
    name: file.name,
    mimeType: file.type,
    buffer: Buffer.from(await file.arrayBuffer()),
  });
  await expect(page.getByText(file.name, { exact: true })).toBeVisible();
}

async function walk(page: Page, language: Language, width: number, half: Half) {
  const at = (screen: string, mask: Locator[] = []) => shot(page, screen, language, width, mask);
  const words = DICTIONARIES[language];
  const title = (heading: string) => page.getByRole('heading', { level: 2, name: heading });
  const typed = (label: string, text: string) =>
    page.getByRole('textbox', { name: exactly(label) }).fill(text);
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  /** A button of the open dialog: the page behind it may hold an act of the same name (the header's, in Vietnamese). */
  const pressInDialog = (name: string) =>
    page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  /** The save bar's button as a person sees it at this width: "Save changes" at every width. */
  const pressSave = () => press(words.settings.save);
  /** A tab of the person's page. */
  const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click();
  /** An act of the person page's ⋯ menu: the button of three dots, then the item. */
  const fromMenu = async (item: string) => {
    await press(words.person.moreActs);
    await page.getByRole('menuitem', { name: item, exact: true }).click();
  };
  /** The code's dialog: the ⋯ menu's act from 768 up; on a phone, which has no menu, the button under the sign-in name in the sign-in tab. */
  const openCode = async () => {
    if (width >= WIDTHS.tablet) {
      await fromMenu(words.person.openCode);
    } else {
      await tab(words.person.tab.signIn);
      await press(words.person.openCode);
    }
  };
  /** A form's heading is clicked, so no field is left focused for the picture. */
  const unfocus = () => page.getByRole('heading', { level: 2 }).click();
  /** The same inside a dialog standing over the page: its own heading. */
  const unfocusDialog = async () => {
    await page.getByRole('dialog').getByRole('heading').first().click();
    await dialogSettled();
  };
  /**
   * The dialog's text has stopped moving: fonts loaded, and the box of every element in it the same for
   * five frames running. The add dialog's description wrapped its second line differently between
   * passes (a font arriving, or the fold's scrollbar changing the width a moment after the open), so the
   * picture came out at two shades; the shot is taken once the lines have settled.
   */
  const dialogSettled = () =>
    page.getByRole('dialog').evaluate(async (dialog) => {
      await document.fonts.ready;
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      const boxes = () =>
        [dialog, ...dialog.querySelectorAll('*')]
          .map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return `${x}/${y}/${width}/${height}`;
          })
          .join(',');
      let held = 0;
      let last = '';
      for (let frames = 0; held < 5; frames++) {
        if (frames > 180) throw new Error('the dialog did not hold still in 180 frames');
        await frame();
        const now = boxes();
        held = now === last ? held + 1 : 0;
        last = now;
      }
    });
  /** The add dialog's fold of the rest, opened. */
  const openMore = () => press(words.addPerson.more);
  /** One of the dialog's drop-downs, picked as a person does: the box pressed, then its option (the list is drawn outside the dialog). */
  const pick = async (label: string, option: string) => {
    await page
      .getByRole('dialog')
      .getByRole('combobox', { name: exactly(label) })
      .click();
    await page.getByRole('option', { name: option, exact: true }).click();
  };
  /** One of the company's own fields in the open dialog, by its whole name: at 1280 the staff table behind
   * the dialog has a filter button and a width grip whose labels hold the same name ("Filter by Contract
   * date"), and a bare `getByLabel` matches those too. */
  const ownField = (key: string) =>
    page.getByRole('dialog').getByLabel(exactly(fieldName(key, language)));
  /**
   * The dialog's scroller at its top, held: where the drop-downs and the note's `fill` scrolled it to reach
   * their fields varies between passes (the fold is still opening, so the browser clamps the scroll to a
   * different height), and the picture came out with the body 37 px down at 768 and 390 in one pass. The
   * scroll is set to 0 until scrollTop has held at 0 for three frames; where the dialog fits (1280) it is
   * there already.
   */
  const dialogToTop = () =>
    page.getByRole('dialog').evaluate(async (dialog) => {
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      let held = 0;
      for (let frames = 0; held < 3; frames++) {
        if (frames > 120) throw new Error('the dialog did not stay at its top in 120 frames');
        dialog.scrollTop = 0;
        await frame();
        held = dialog.scrollTop === 0 ? held + 1 : 0;
      }
    });
  /**
   * The dialog's scroller is its own element (Mantine's `.mantine-Modal-content`, role "dialog": the
   * header is sticky and the footer sits inside it), its max-height is in dvh and the fold above the
   * field is still opening when the error appears. Where it stood was therefore wherever the browser had
   * scrolled it to reach the button, and a centred field moves again when the fold or the error settles
   * or the picture's own resize changes the height. The place that does not move is the end, which the
   * browser clamps to: the refused field, its error, Notes and the foot in view. The scroll goes to the
   * end, waits for scrollTop and scrollHeight to hold still across three frames, and fails here, not as
   * a different picture, when the dialog is not at its end (no scroll at all, as at 1280 where it fits,
   * is also at its end). The end is then held at a whole pixel, since a fractional one draws the sticky
   * header's rows differently between passes.
   */
  const dialogToEnd = () =>
    page.getByRole('dialog').evaluate(async (dialog) => {
      const frame = () => new Promise((done) => requestAnimationFrame(done));
      if (!['auto', 'scroll'].includes(getComputedStyle(dialog).overflowY)) {
        throw new Error('the dialog is not its own scroller: the fix names the wrong element');
      }
      let held = 0;
      let last = '';
      for (let frames = 0; held < 3; frames++) {
        if (frames > 120) throw new Error('the dialog did not hold still in 120 frames');
        dialog.scrollTop = dialog.scrollHeight;
        await frame();
        const now = `${dialog.scrollTop}/${dialog.scrollHeight}`;
        held = now === last ? held + 1 : 0;
        last = now;
      }
      if (dialog.scrollTop + dialog.clientHeight < dialog.scrollHeight - 1) {
        throw new Error(`the dialog is not at its end: ${last}, shown ${dialog.clientHeight}`);
      }
      // The end the browser clamps to can be a fraction of a pixel (the max-height is a share of the
      // window, so the box is not a whole number of pixels), and the sticky header's text and its lower
      // edge then land on a different pixel row from one pass to the next (a line 1 px lower, in
      // `staff-12-own-fields-en-1280`). The scroll goes to the whole pixel at or under where the browser
      // clamped it (never above the true end, so it reads back exactly) and is held there for three frames, so every pass draws the same rows.
      const whole = Math.floor(dialog.scrollTop);
      for (let kept = 0, frames = 0; kept < 3; frames++) {
        if (frames > 120)
          throw new Error('the dialog did not keep its whole-pixel end in 120 frames');
        dialog.scrollTop = Math.max(0, whole);
        await frame();
        kept = dialog.scrollTop === Math.max(0, whole) ? kept + 1 : 0;
      }
    });

  /** Chromium's virtual authenticator, on the stack alone: the fake lane has its own fake device. */
  const authenticator = FULL() ? await virtualAuthenticator(page) : null;
  const ownMenu = async (item: string) => {
    await page
      .getByRole('banner')
      .getByRole('button', { name: 'Trần Văn Hùng', exact: true })
      .click();
    await userMenuRow(page, item, true).click();
  };

  if (half === 'first') {
    // Group A of the staff setup, and the staff list.
    await open(page, language, { path: '/settings/staff' });
    await expect(title(words.settings.group.staff.name)).toBeVisible();
    await at('setup-1-departments-positions');

    // B2. The person's fields, the company's own fields and the numbering: one more field added.
    await open(page, language, { path: '/settings/staff' });
    await expect(title(words.settings.group.staff.name)).toBeVisible();
    await press(words.setup.ownAdd);
    // the new field's row is the one open: its key is the one such box on the page
    await expect(page.getByLabel(exactly(words.setup.ownKey))).toHaveCount(1);
    await unfocus();
    await at('setup-2-fields');

    await open(page, language, { path: '/staff' });
    await expect(title(words.staff.title)).toBeVisible();
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Trần Văn Hùng', exact: true }),
    ).toBeVisible();
    // From 1200 the table fits its frame: no sideways scroll, the headings' buttons included.
    if (width >= 1200) {
      const sideways = await page.getByRole('table').evaluate((table) => {
        const frame = table.closest('.mantine-ScrollArea-viewport') ?? table.parentElement!;
        return frame.scrollWidth - frame.clientWidth;
      });
      expect(sideways).toBeLessThanOrEqual(0);
    }
    await at('staff-1-list');

    // 2. Adding a person: the dialog over the list, filled.
    await open(page, language, { path: '/staff/new' });
    await typed(words.addPerson.name, 'Mai Linh');
    await typed(words.addPerson.code, 'EMP-0100');
    await typed(words.addPerson.phone, '0909 123 456');
    await openMore();
    await typed(words.addPerson.note, 'Mới vào làm.');
    await pick(words.addPerson.department, 'Kho');
    await pick(words.addPerson.position, 'Nhân viên');
    await unfocusDialog();
    await dialogToTop();
    await at('staff-2-add');

    // 3. Added: the sign-in name and a first password, shown once; the password is masked, since the
    // full run's is minted (QA rule 7). Held by bff/src/routes/employees.route.test.ts: "answers 201 with the
    // first password, and lists the person once, …", and bff/src/calling/password.test.ts: "holds a capital, a
    // small letter, a digit and one of @$!%*?& in 12 characters, and differs each time".
    await press(words.addPerson.submit);
    await expect(title(words.addPerson.madeTitle)).toBeVisible();
    await at('staff-3-added', [page.getByLabel(words.addPerson.firstPassword)]);

    // 4. A person's page.
    await open(page, language, { path: '/staff' });
    await personNamed(page, 'Trần Văn Hùng', language);
    await expect(title('Trần Văn Hùng')).toBeVisible();
    await at('staff-4-person');

    // 5. A person's own permissions: one allowed over what their department and position give.
    await open(page, language, { path: '/staff' });
    await personNamed(page, 'Phạm Quốc Bảo', language);
    await tab(words.person.tab.permissions);
    await page
      .getByRole('radiogroup', {
        name: `${words.person.permissions}: ${words.permissions.staff_canDelete}`,
      })
      .getByText(words.permissions.allow)
      .click();
    await expect(page.getByText(words.permissions.custom, { exact: true })).toBeVisible();
    await at('staff-5-permissions');

    // 6. A password made in its dialog, shown once; masked, since it is minted (QA rule 7). Held by
    // bff/src/routes/employees.route.test.ts: "signs the person out on every device: a session issued before
    // the new password is a 401", and bff/src/calling/password.test.ts as for screen 3.
    await open(page, language, { path: '/staff' });
    await personNamed(page, 'Bùi Ngọc Anh', language);
    await press(words.person.openPassword);
    await pressInDialog(words.person.passwordSet);
    await expect(page.getByLabel(words.person.passwordShown)).toBeVisible();
    await at('staff-6-password', [page.getByLabel(words.person.passwordShown)]);

    // 7. Locking the account from the person's danger zone, after a check in a dialog.
    await open(page, language, { path: '/staff' });
    await personNamed(page, 'Đặng Hoài Nam', language);
    await press(words.person.switchOff);
    await expect(
      page
        .getByRole('dialog')
        .getByRole('button', { name: words.person.switchOffConfirm, exact: true }),
    ).toBeVisible();
    await at('staff-7-archive');

    // 8. People who left, by the status choice: the screen opens on Left.
    await open(page, language, { path: '/staff?status=inactive' });
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Hoàng Gia Huy', exact: true }),
    ).toBeVisible();
    await at('staff-8-left');

    // 9. The code already taken: the data set holds EMP-0008, a person who left.
    await open(page, language, { path: '/staff/new' });
    await typed(words.addPerson.name, 'Mai Linh');
    await typed(words.addPerson.code, 'EMP-0008');
    await press(words.addPerson.submit);
    await expect(page.getByRole('alert')).toHaveText(words.addPerson.taken);
    await at('staff-9-code-taken');

    // 10. Someone else saved first: the fake answers the save with a conflict once.
    const client = await open(page, language, { path: '/staff', cue: 'saveEmployee:409' });
    await personNamed(page, 'Trần Văn Hùng', language);
    await press(words.person.edit);
    await typed(words.person.name, 'Trần Hùng');
    if (client) await someoneSavesFirst(page, client, 'EMP-0002');
    await pressSave();
    await expect(page.getByRole('alert')).toContainText(words.person.conflict);
    // the check shows what they changed the phone to, under its box
    await expect(
      page.getByText(words.person.latest.replace('{{value}}', '0903-111-999')),
    ).toBeVisible();
    await at('staff-10-save-conflict');

    // 11. A save that failed: the fake answers it with a 503 once; on the stack the save is stubbed
    // to a 503, as piece 1's screen 7 is.
    await open(page, language, { path: '/staff', cue: 'saveEmployee:503' });
    await personNamed(page, 'Trần Văn Hùng', language);
    await press(words.person.edit);
    await typed(words.person.name, 'Trần Hùng');
    if (FULL()) {
      await page.route(EMPLOYEE_SAVE, (route) =>
        route.request().method() === 'PUT'
          ? route.fulfill({ status: 503, json: { error: 'Service unavailable' } })
          : route.fallback(),
      );
    }
    await pressSave();
    await expect(page.getByRole('alert')).toHaveText(words.person.saveFailed);
    await expect(page.getByRole('textbox', { name: exactly(words.person.name) })).toHaveValue(
      'Trần Hùng',
    );
    await at('staff-11-save-failed');
    if (FULL()) await page.unroute(EMPLOYEE_SAVE);

    // 12. Adding a person with the company's own fields and a second phone; the code left empty.
    await open(page, language, { path: '/staff/new' });
    await typed(words.addPerson.name, 'Mai Linh');
    await typed(words.addPerson.phone, '0909 123 456');
    await openMore();
    await typed(words.addPerson.personalPhone, '0909 555 666');
    await ownField('plate').fill('51C-999.99');
    await ownField('dependants').fill('1');
    await ownField('started').fill('2026-10-01');
    await pick(words.addPerson.department, 'Kho');
    await pick(words.addPerson.position, 'Nhân viên');
    await unfocusDialog();
    // The own fields sit at the end of the fold, above Notes: the end of the dialog is where it holds still (see
    // `dialogToEnd`), and each own field is read to be in view there, at every width, so the picture shows them.
    await dialogToEnd();
    for (const key of ['plate', 'dependants', 'started']) {
      await expect(ownField(key)).toBeInViewport();
    }
    await at('staff-12-own-fields');

    // 13. A person's photo.
    await open(page, language, { path: '/staff' });
    await personNamed(page, 'Lê Minh Châu', language);
    await expect(title('Lê Minh Châu')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Lê Minh Châu' }).first()).toBeVisible();
    // the avatar's camera opens the dialog: her photo as it will be kept, the square and the circle
    await press(words.person.photoChange);
    await expect(page.getByRole('dialog').getByRole('img', { name: 'Lê Minh Châu' })).toHaveCount(
      2,
    );
    await at('staff-13-photo');

    // 14. The list searched and filtered.
    await open(page, language, { path: '/staff' });
    if (width < WIDTHS.tablet) {
      // On a phone the search is behind its icon, and the position is a chip with a sheet of its own, which applies a choice at once and closes (no "Done").
      await press(words.staff.searchOpen);
      await typed(words.staff.search, 'phong');
      await press(words.staff.filterPosition);
      await page.getByRole('dialog').getByRole('radio', { name: 'Quản lý' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    } else {
      await typed(words.staff.search, 'phong');
      // Below 1200 the position sits in "Thêm"; from a PC it is on the line.
      if (width < 1200) await press(words.staff.filterMore);
      // The role query skips the line's hidden copy of the select, so the popover's is the one.
      await page.getByRole('combobox', { name: words.staff.filterPosition, exact: true }).click();
      await page.getByRole('option', { name: 'Quản lý', exact: true }).click();
      if (width < 1200) await page.keyboard.press('Escape');
    }
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Nguyễn Thị Lan', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Trần Văn Hùng', exact: true }),
    ).toHaveCount(0);
    // The position chosen after the search keeps the search: Châu is a manager too, and does not
    // match "phong", so she shows only if the search was lost.
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Lê Minh Châu', exact: true }),
    ).toHaveCount(0);
    // The search is kept in the address's `f` (base64url of the state's JSON).
    await expect(page).toHaveURL((url) =>
      Buffer.from(url.searchParams.get('f') ?? '', 'base64url')
        .toString('utf8')
        .includes('"q":"phong"'),
    );
    // On a phone the open search box took the title row, so the page has no heading to press: nothing is focused for the
    // picture by leaving whichever element holds the focus (the search box, or the chip the sheet gave it back to).
    if (width < WIDTHS.tablet) {
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    } else {
      await unfocus();
    }
    await at('staff-14-search');

    // 15. A code changed: the page says the person signs in with the new one.
    await open(page, language, { path: '/staff' });
    await personNamed(page, 'Phạm Quốc Bảo', language);
    await openCode();
    await typed(words.person.codeNew, 'nv-12');
    await press(words.person.codeSet);
    await expect(page.getByRole('status')).toHaveText(
      words.person.codeChanged.replace('{{code}}', 'NV-12'),
    );
    await at('staff-15-code-changed');

    // 16. A value the company's own field refuses.
    await open(page, language, { path: '/staff/new' });
    await typed(words.addPerson.name, 'Mai Linh');
    await openMore();
    const dependants = ownField('dependants');
    await dependants.fill('two');
    await press(words.addPerson.submit);
    await expect(page.getByText(words.fields.invalidNumber)).toBeVisible();
    await dialogToEnd();
    await at('staff-16-field-refused');

    // 17. An email given: the person may sign in with it, and no mail is sent.
    await open(page, language, { path: '/staff', signIns: true });
    await personNamed(page, 'Trần Văn Hùng', language);
    await tab(words.person.tab.signIn);
    await press(words.person.emailAdd);
    await typed(words.person.emailNew, 'hung@minh-phat.example');
    await press(words.parts.save);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      page.getByText(
        words.person.signInReadyEmail
          .replace('{{code}}', 'EMP-0002')
          .replace('{{email}}', 'hung@minh-phat.example'),
      ),
    ).toBeVisible();
    await at('staff-17-email');

    // 18. A QR code in a dialog, for one sign-in within 15 minutes, with its two copy buttons and the line of how long it holds; the code
    // is minted, so it is masked (QA rule 7). Held by bff/src/sign-ins.route.test.ts: "C: A QR code is 32 random bytes kept
    // as their hash, in one record per person, and the secret is in the link alone".
    await open(page, language, { path: '/staff', signIns: true });
    await personNamed(page, 'Phạm Quốc Bảo', language);
    await press(words.person.openQr);
    const code = page.getByRole('img', { name: words.person.qrImage });
    await expect(code).toBeVisible();
    await at('staff-18-qr', [code]);

    // 19. Import: from a PC the template is handed over and the file chosen; below a PC's width (1200 px) the page says the import
    // is done on a computer, in the page's own frame, with the way back to the staff list.
    await open(page, language, { path: '/staff/import' });
    if (width < WIDTHS.pc) {
      await expect(title(words.import.title)).toBeVisible();
      await expect(page.getByText(words.import.pcOnly)).toBeVisible();
      await expect(page.getByRole('link', { name: words.staff.back })).toBeVisible();
    } else {
      await expect(title(words.import.title)).toBeVisible();
      const template = page.waitForEvent('download');
      await press(words.import.template);
      expect((await template).suggestedFilename()).toBe(`staff-${language}.xlsx`);
      await chooseFile(page, language, 'import');
    }
    await at('staff-19-import');

    // 20 to 22. The import itself (the rows read, the people added, a file without the name column) is a PC's: below 1200 px it has no screen.
    if (width >= WIDTHS.pc) {
      // 20. Before saving: each row read, with the reasons for the refused.
      await open(page, language, { path: '/staff/import' });
      await chooseFile(page, language, 'import');
      // By the keyboard: the pointer stays parked, so the hover scrollbar of the table never shows.
      await page.getByRole('button', { name: words.import.read, exact: true }).press('Enter');
      await expect(title(words.import.previewTitle)).toBeVisible();
      await expect(page.getByText(words.import.willAdd, { exact: true })).toHaveCount(3);
      await at('staff-20-preview');

      // 21. Imported: the people added, without sign-ins.
      await press(words.import.add.replace('{{count}}', '3'));
      await expect(title(words.import.doneTitle)).toBeVisible();
      await expect(page.getByText(words.import.doneAdded.replace('{{count}}', '3'))).toBeVisible();
      await at('staff-21-imported');

      // 22. A file without the name column.
      await open(page, language, { path: '/staff/import' });
      await chooseFile(page, language, 'import-no-name');
      await press(words.import.read);
      await expect(page.getByRole('alert')).toHaveText(
        words.import.noName.replaceAll('{{name}}', words.addPerson.name),
      );
      await at('staff-22-no-name');
    }

    // 23. A person who left, brought back: the data set's EMP-0008, "bring back" pressed and confirmed.
    await open(page, language, { path: '/staff?status=inactive' });
    await personNamed(page, 'Hoàng Gia Huy', language);
    await press(words.person.switchOn);
    await pressInDialog(words.person.switchOnConfirm);
    await expect(
      page.getByRole('button', { name: words.person.openPassword, exact: true }),
    ).toBeVisible();
    await at('staff-23-back-on');

    // 24. An email given on the default switches: the person signs in by it, in the box where others type their code.
    const company = await open(page, language, { path: '/staff' });
    await personNamed(page, 'Trần Văn Hùng', language);
    await tab(words.person.tab.signIn);
    await press(words.person.emailAdd);
    await typed(words.person.emailNew, 'hung@minh-phat.example');
    await press(words.parts.save);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('banner').getByRole('button', { name: 'root', exact: true }).click();
    await userMenuRow(page, words.user.signOut).click();
    await typed(words.auth.username, 'hung@minh-phat.example');
    // The stack types the 12 characters `madePassword` makes (bff/src/calling/password.ts); the fake
    // types 12 as well, so the masked box draws the same dots in both.
    await page
      .getByLabel(exactly(words.auth.password))
      .fill(company?.people['EMP-0002'] ?? 'Fake-pass-1!');
    await at('staff-24-email-sign-in');
    await press(words.auth.submit);
    await expect(page.getByRole('heading', { level: 2, name: 'Trần Văn Hùng' })).toBeVisible();

    // 25. A person adds a passkey from the user menu: what it is, and that the password stays.
    await open(page, language, { path: '/passkey', as: 'EMP-0002' });
    await expect(title(words.ownPasskey.title)).toBeVisible();
    await expect(page.getByText(words.ownPasskey.text)).toBeVisible();
    await at('staff-25-add-passkey');

    // 26. The press and the touch: the passkey is added, and how to use it next time.
    await open(page, language, { path: '/passkey', as: 'EMP-0002' });
    await press(words.ownPasskey.submit);
    await expect(page.getByRole('status')).toHaveText(words.ownPasskey.added);
    await expect(page.getByText(words.ownPasskey.addedText)).toBeVisible();
    await at('staff-26-passkey-added');

    // 27. Signed out, the passkey button pressed: the person signed in again as themselves, nothing typed. The stack's
    // authenticator holds this person's passkey alone.
    await authenticator?.forget();
    await open(page, language, { path: '/passkey', as: 'EMP-0002' });
    await press(words.ownPasskey.submit);
    await expect(page.getByRole('status')).toHaveText(words.ownPasskey.added);
    await ownMenu(words.user.signOut);
    await press(words.auth.passkey);
    await expect(
      page.getByRole('banner').getByRole('button', { name: 'Trần Văn Hùng', exact: true }),
    ).toBeVisible();
    await expect(title(words.ownPasskey.title)).toBeVisible();
    await at('staff-27-passkey-sign-in');

    // 28. The device gives no passkey: the fake is cued, the stack's authenticator cannot verify the user.
    await authenticator?.verified(false);
    await open(page, language, { path: '/staff', out: true, cue: 'passkey:notGiven' });
    await press(words.auth.passkey);
    await expect(page.getByRole('alert')).toHaveText(words.passkey.notGiven);
    await at('staff-28-passkey-not-given');
    await authenticator?.verified(true);
    return;
  }

  // 29. A passkey that opens nothing here: the fake's sign-in is cued to a 401, the stack's
  // authenticator holds one no one has.
  await authenticator?.forget();
  await authenticator?.stranger();
  await open(page, language, { path: '/staff', out: true, cue: 'passkeySignIn:401' });
  await press(words.auth.passkey);
  await expect(page.getByRole('alert')).toHaveText(words.auth.passkeyRefused);
  await at('staff-29-passkey-refused');
  await authenticator?.forget();

  // 30. A person with no passkey yet: told so, and the way to add one.
  await open(page, language, { path: '/passkeys', as: 'EMP-0002' });
  await expect(title(words.ownPasskeys.title)).toBeVisible();
  await expect(page.getByText(words.ownPasskeys.none)).toBeVisible();
  await at('staff-30-no-passkey');

  // 31. The root on a person's page: the passkeys the person holds, two in the data set.
  await open(page, language, { path: '/staff' });
  await personNamed(page, 'Nguyễn Thị Lan', language);
  await tab(words.person.tab.signIn);
  await expect(page.getByText(words.person.passkeysCount)).toBeVisible();
  await at('staff-31-person-passkeys');

  // 32. The press to remove them all asks first.
  await open(page, language, { path: '/staff' });
  await personNamed(page, 'Nguyễn Thị Lan', language);
  await press(words.person.passkeysRemoveAll);
  await expect(
    page
      .getByRole('dialog')
      .getByRole('button', { name: words.person.passkeysConfirm, exact: true }),
  ).toBeVisible();
  await at('staff-32-person-passkeys-asked');

  // 33. Removed: the person is signed out everywhere, said by name.
  await open(page, language, { path: '/staff' });
  await personNamed(page, 'Nguyễn Thị Lan', language);
  await press(words.person.passkeysRemoveAll);
  await pressInDialog(words.person.passkeysConfirm);
  await expect(page.getByRole('status')).toHaveText(
    words.person.passkeysRemoved.replace('{{name}}', 'Lan'),
  );
  await at('staff-33-person-passkeys-removed');

  // 34. What was done to a person: a phone number saved, then the history opened. The times are the
  // run's own, so they are masked.
  await open(page, language, { path: '/staff' });
  await personNamed(page, 'Trần Văn Hùng', language);
  await press(words.person.edit);
  await typed(words.person.phone, '0909 555 777');
  await pressSave();
  await expect(page.getByRole('status')).toHaveText(words.person.saved);
  await tab(words.person.tab.history);
  await expect(page.getByRole('heading', { name: words.history.did.save })).toBeVisible();
  await at('staff-34-history', await historyWhen(page));

  // 35. The same person's page as someone without "see personal information": no personal card.
  await open(page, language, { path: '/staff', as: 'EMP-0003' });
  await personNamed(page, 'Võ Thanh Tùng', language);
  await expect(
    page.getByRole('heading', { level: 3, name: words.fields.personalCard }),
  ).toHaveCount(0);
  await expect(page.getByText('0903-111-005', { exact: true })).toBeVisible();
  await at('staff-35-no-personal');

  // 36. A new code already taken: the data set's EMP-0003, refused at its field with its holder named.
  await open(page, language, { path: '/staff' });
  await personNamed(page, 'Phạm Quốc Bảo', language);
  await openCode();
  await typed(words.person.codeNew, 'EMP-0003');
  await press(words.person.codeSet);
  await expect(
    page.getByText(
      words.person.codeTakenBy.replace('{{code}}', 'EMP-0003').replace('{{name}}', 'Lê Minh Châu'),
    ),
  ).toBeVisible();
  await at('staff-36-code-taken');

  // 37. A person edited in place: the phone and the note changed, the bar at the foot counting two.
  await open(page, language, { path: '/staff' });
  await personNamed(page, 'Nguyễn Thị Lan', language);
  await press(words.person.edit);
  await typed(words.person.phone, '0903 111 009');
  await typed(words.person.note, 'Phụ trách sổ sách kho Bình Dương.');
  await expect(page.getByTestId('save-bar')).toBeVisible();
  await unfocus();
  await at('staff-37-editing');

  // 38. A person's quick view: the name pressed in the list, the drawer from the right over it, full height. On a phone the card
  // goes to the person's page instead (staff-4 shows it), so the quick view is taken from a tablet up.
  if (width >= WIDTHS.tablet) {
    await open(page, language, { path: '/staff' });
    await page
      .getByRole('main')
      .getByRole('button', { name: 'Trần Văn Hùng', exact: true })
      .click();
    await expect(page.getByRole('dialog', { name: 'Trần Văn Hùng' })).toBeVisible();
    await at('staff-38-quick-view');
  }

  // 39 and 40 are the row's own acts, which a phone's card does not have (its one press opens the quick view, and
  // screen 7 shows the switch's confirm on a phone from the person's page): from a tablet up only.
  if (width >= WIDTHS.tablet) {
    // 39. A row's menu, opened on the first person's row.
    await open(page, language, { path: '/staff' });
    // The list is drawn and its check has ended (the age line reads "just now", its icon spins no more) before the press.
    await expect(page.getByTestId('copy-age')).toContainText(words.common.copyNow);
    await expect(page.locator('.mantine-ActionIcon-loader')).toHaveCount(0);
    // Diagnostic: what happens to the page from the press to the picture, in order with the time since the press, so a
    // menu that closes names what came before it (an outside press or key, a resize, a media query flipping, the
    // button's state, the row's own element leaving the page, focus).
    await page.evaluate(`(() => {
      const log = [];
      const t0 = performance.now();
      const note = (what) => log.push(Math.round(performance.now() - t0) + 'ms ' + what);
      window.__menuLog = log;
      const where = (e) => (e && e.tagName ? e.tagName + (e.getAttribute('aria-label') ? '[' + e.getAttribute('aria-label') + ']' : '') : String(e));
      for (const type of ['mousedown', 'mouseup', 'click', 'touchstart', 'keydown', 'focusin', 'focusout', 'visibilitychange', 'scroll'])
        document.addEventListener(type, (e) => note(type + ' on ' + where(e.target) + ' trusted=' + e.isTrusted), true);
      for (const type of ['resize', 'blur', 'focus'])
        window.addEventListener(type, () => note('window ' + type + ' ' + window.innerWidth + 'x' + window.innerHeight), true);
      for (const query of ['(max-width: 47.99em)', '(min-width: 75em)'])
        window.matchMedia(query).addEventListener('change', (e) => note('media ' + query + ' now ' + e.matches));
      const button = () => document.querySelector('main [aria-haspopup="menu"]');
      new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === 'attributes') note('attribute ' + r.attributeName + ' of ' + where(r.target) + ' now ' + r.target.getAttribute(r.attributeName));
          else for (const n of r.removedNodes) if (n.nodeType === 1 && (n.matches('[data-menu-dropdown],table,tr,[data-testid=record]') || n.querySelector('[data-menu-dropdown]'))) note('removed ' + n.tagName + ' ' + (n.getAttribute('data-testid') || n.className || ''));
        }
      }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-expanded', 'data-expanded'] });
      note('installed, the first menu button ' + (button() ? 'found' : 'missing'));
    })()`);
    // The page is at its top before the press, so the press scrolls nothing and the menu is placed once, for the page the
    // picture shows (a click that scrolled the button into view placed it for that scroll, and the picture's own scroll to the
    // top then flipped it, upward or downward by the moment, differing between the fake and the stack).
    await page.evaluate('window.scrollTo(0, 0)');
    // The window is made as tall as the page for this screen: a full-page capture of a taller page lays it out taller than
    // the window for the capture, and floating-ui, measuring room below then, re-places the menu (downward, past the
    // window and under the bar) between the shots. A page that already fits its window is captured as it stands, so the menu
    // is placed once. The picture's fixed bottom bar sits at the page's foot for this screen alone. The width is unchanged,
    // so no layout query flips; the window is put back after.
    const windowBefore = page.viewportSize();
    if (!windowBefore) throw new Error('staff-39: the page has no viewport to restore');
    try {
      await page.setViewportSize({
        width: windowBefore.width,
        height: await page.evaluate<number>('document.documentElement.scrollHeight'),
      });
      await page.evaluate(
        'new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))',
      );
      const moreActs = page.getByRole('button', { name: words.person.moreActs }).first();
      await expect(moreActs).toBeInViewport({ ratio: 1 });
      await moreActs.click();
      // The pointer is parked and the page scrolled to the top as the picture will do, and the menu must
      // still stand after it: a menu closed by then fails here, rather than moving a picture.
      await page.mouse.move(0, 0);
      await page.evaluate('window.scrollTo(0, 0)');
      await expect(page.getByRole('menuitem', { name: words.staff.viewQuick })).toBeVisible();
      // The dropdown's place holds still across three frames (its side and its rect), so floating-ui's last re-place is done
      // before the picture, whatever the scroll or a resize did to it.
      await page.locator('.mantine-Menu-dropdown').evaluate(async (dropdown) => {
        const frame = () => new Promise((done) => requestAnimationFrame(done));
        const place = () => {
          const r = dropdown.getBoundingClientRect();
          return `${dropdown.getAttribute('data-position')}/${[r.x, r.y, r.width, r.height].map(Math.round).join(',')}`;
        };
        let held = 0;
        let last = '';
        for (let frames = 0; held < 3; frames++) {
          if (frames > 120)
            throw new Error(`the menu did not hold its place in 120 frames: ${last}`);
          await frame();
          const now = place();
          held = now === last ? held + 1 : 0;
          last = now;
        }
      });
      // Diagnostic: the menu's state read in the page, before the picture and again if the item is gone after it.
      const menuDump = (): Promise<string> =>
        page.evaluate(`(() => {
        const d = document.querySelector('.mantine-Menu-dropdown');
        const b = document.querySelector('[aria-haspopup="menu"][aria-expanded="true"]') || document.querySelector('[aria-haspopup="menu"]');
        const rect = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(','); };
        let a = b ? b.parentElement : null;
        while (a && getComputedStyle(a).overflow === 'visible' && getComputedStyle(a).overflowX === 'visible' && getComputedStyle(a).overflowY === 'visible') a = a.parentElement;
        const cs = d ? getComputedStyle(d) : null;
        const data = d ? Array.from(d.attributes).filter((x) => x.name.startsWith('data-')).map((x) => x.name + '=' + x.value).join(' ') : '';
        return [
          'dropdown=' + (d ? 'yes' : 'no') + (cs ? ' display=' + cs.display + ' visibility=' + cs.visibility + ' opacity=' + cs.opacity : ''),
          d ? 'style="' + (d.getAttribute('style') || '') + '" data: ' + data : '',
          'button aria-expanded=' + (b ? b.getAttribute('aria-expanded') : 'none') + ' rect=' + (b ? rect(b) : 'none'),
          'clipping ancestor=' + (a ? a.tagName + '.' + a.className + ' rect=' + rect(a) : 'none'),
          'window=' + window.innerWidth + 'x' + window.innerHeight + ' scrollHeight=' + document.documentElement.scrollHeight,
        ].filter(Boolean).join('\\n');
      })()`);
      const dumpBefore = await menuDump();
      await at('staff-39-row-menu');
      // `shot` repeats its full-page picture until two are equal, so a menu closed during the shots is saved closed with no red:
      // it fails on this line instead, not as a moved picture.
      try {
        await expect(page.getByRole('menuitem', { name: words.staff.viewQuick })).toBeVisible({
          timeout: 5000,
        });
      } catch {
        throw new Error(
          `staff-39: menu gone after the picture\nBEFORE:\n${dumpBefore}\nAFTER:\n${await menuDump()}\nEVENTS:\n${(await page.evaluate<string[]>('window.__menuLog || []')).join('\n')}`,
        );
      }
    } finally {
      await page.setViewportSize(windowBefore);
    }

    // 40. A row's switch pressed: the confirm opens and the switch is still on.
    await open(page, language, { path: '/staff' });
    const switchOf = page.getByRole('switch', {
      name: words.staff.switchFor.replace('{{name}}', 'Đặng Hoài Nam'),
    });
    await switchOf.click();
    await expect(
      page
        .getByRole('dialog')
        .getByRole('button', { name: words.person.switchOffConfirm, exact: true }),
    ).toBeVisible();
    await expect(switchOf).toBeChecked();
    await at('staff-40-switch-asks');
  }

  // 41. The login email's save failed: the fake answers it with a 503 once; on the stack the save is
  // stubbed to a 503, as screen 11's is. The dialog says so itself, and what was typed stays.
  await open(page, language, { path: '/staff', signIns: true, cue: 'setEmail:503' });
  await personNamed(page, 'Trần Văn Hùng', language);
  await tab(words.person.tab.signIn);
  await press(words.person.emailAdd);
  await typed(words.person.emailNew, 'hung@minh-phat.example');
  if (FULL()) {
    await page.route(EMAIL_SAVE, (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({ status: 503, json: { error: 'Service unavailable' } })
        : route.fallback(),
    );
  }
  await press(words.parts.save);
  await expect(page.getByRole('alert')).toHaveText(words.person.emailFailed);
  await expect(page.getByRole('textbox', { name: exactly(words.person.emailNew) })).toHaveValue(
    'hung@minh-phat.example',
  );
  await at('staff-41-email-failed');
  if (FULL()) await page.unroute(EMAIL_SAVE);

  // 42. The list sorted by name from Z to A, from its address: at every width, since a press on a
  // heading cannot happen below 1200.
  await open(page, language, { path: '/staff?sort=-name' });
  await expect(title(words.staff.title)).toBeVisible();
  await at('staff-42-sorted');

  // 43. The list narrowed from its headings' settings: two contract values (one the blank) and a
  // formula on the contract date.
  await open(page, language, {
    path: '/staff?f.contract=probation&f.contract=~&c.started=%3E%3D01%2F01%2F2024',
  });
  await expect(title(words.staff.title)).toBeVisible();
  await at('staff-43-filtered');

  // 45. A phone's department chip pressed: its sheet of one radio a department, each with its count, "all" first and
  // "no department" last. Below 768 only: from a tablet up the department is a select on the line.
  if (width < WIDTHS.tablet) {
    await open(page, language, { path: '/staff' });
    await press(words.staff.filterDepartment);
    await expect(
      page.getByRole('dialog').getByRole('radio', { name: words.staff.noDepartment }),
    ).toBeVisible();
    await at('staff-45-chip-sheet');
  }

  // 44. Deleting a person, after a question that says what goes and what stays: the red button waits for the staff
  // code. A person of the data set that no later step reads. The picture is the question with the code typed; then
  // the red button is pressed, and with no picture the list's line is seen and the person is not in the list.
  await open(page, language, { path: '/staff' });
  await personNamed(page, 'Bùi Ngọc Anh', language);
  await press(words.person.delete);
  await typed(words.person.deleteCodeLabel, 'EMP-0007');
  await expect(
    page.getByRole('dialog').getByRole('button', { name: words.person.delete, exact: true }),
  ).toBeEnabled();
  await at('staff-44-delete');
  await pressInDialog(words.person.delete);
  await expect(
    page.getByText(words.staff.deleted.replace('{{name}}', 'Bùi Ngọc Anh')),
  ).toBeVisible();
  await expect(
    page.getByRole('main').getByRole('button', { name: 'Bùi Ngọc Anh', exact: true }),
  ).toHaveCount(0);

  // The office's walk: people signed in by their code, as their permissions allow.
  await open(page, language, { path: '/staff', as: 'EMP-0001' });
  await expect(title(words.staff.title)).toBeVisible();
  await showSideMenu(page, words);
  await expect(page.getByRole('navigation', { name: words.nav.menu })).toBeVisible();
  await at('office-1-menu');

  await open(page, language, { path: '/staff', as: 'EMP-0001' });
  await page.getByRole('link', { name: words.staff.add }).click();
  await typed(words.addPerson.name, 'Mai Linh');
  await typed(words.addPerson.code, 'EMP-0100');
  await typed(words.addPerson.phone, '0909 123 456');
  await openMore();
  await typed(words.addPerson.note, 'Mới vào làm.');
  await press(words.addPerson.submit);
  await tab(words.person.tab.signIn);
  await expect(page.getByText(words.person.signInNotYet)).toBeVisible();
  await at('office-2-add');

  // 11. What the person did: back to the list, her own page, the history, and the side of her own
  // acts. The one line is the add just made; the time is masked.
  await page.getByRole('link', { name: words.staff.back }).click();
  await personNamed(page, 'Nguyễn Thị Lan', language);
  await tab(words.person.tab.history);
  await page.getByText(words.history.side.by, { exact: true }).click();
  await expect(page.getByRole('heading', { name: words.history.did.create })).toBeVisible();
  await at('office-11-history-by', await historyWhen(page));

  await open(page, language, { path: '/settings/staff', as: 'EMP-0001' });
  await expect(title(words.forbidden.title)).toBeVisible();
  await at('office-3-forbidden');

  await open(page, language, { path: '/staff', as: 'EMP-0005', noDrivers: true });
  await expect(title(words.nothing.title)).toBeVisible();
  await at('office-4-nothing');

  // Allowed to change the settings: Settings is in the menu.
  await open(page, language, { path: '/settings', as: 'EMP-0003' });
  await expect(title(words.settings.title)).toBeVisible();
  await showSideMenu(page, words);
  await expect(
    page.getByRole('navigation', { name: words.nav.menu }).getByRole('link', {
      name: words.nav.settings,
    }),
  ).toBeVisible();
  await at('office-5-settings');

  // Changing one's own password: from the user's menu, the current one first. The full run types
  // the person's real one.
  const lan = await open(page, language, { path: '/staff', as: 'EMP-0001' });
  await page.getByRole('banner').getByRole('button', { name: 'Nguyễn Thị Lan' }).click();
  await userMenuRow(page, words.user.password, true).click();
  await expect(title(words.ownPassword.title)).toBeVisible();
  await page
    .getByLabel(exactly(words.ownPassword.current))
    .fill(lan?.people['EMP-0001'] ?? 'Old-password-1!');
  await page.getByLabel(exactly(words.ownPassword.new)).fill('New-password-2@');
  await page.getByLabel(exactly(words.ownPassword.again)).fill('New-password-2@');
  await press(words.ownPassword.submit);
  await expect(page.getByRole('status')).toHaveText(words.ownPassword.changed);
  await unfocus();
  await at('office-6-password');

  // The current password wrong: the fake answers the change with a 403 once; the full run types a
  // password the person does not have.
  await open(page, language, { path: '/password', as: 'EMP-0001', cue: 'changePassword:403' });
  await page.getByLabel(exactly(words.ownPassword.current)).fill('Old-password-1!');
  await page.getByLabel(exactly(words.ownPassword.new)).fill('New-password-2@');
  await page.getByLabel(exactly(words.ownPassword.again)).fill('New-password-2@');
  await press(words.ownPassword.submit);
  await expect(page.getByRole('alert')).toHaveText(words.ownPassword.wrong);
  await unfocus();
  await at('office-7-password-wrong');

  // 8. One's own passkeys: the two the data set holds, an iPhone's used on 3 November and a PC's never.
  await open(page, language, { path: '/passkeys', as: 'EMP-0001' });
  await expect(title(words.ownPasskeys.title)).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Windows · Chrome', exact: true })).toBeVisible();
  await at('office-8-passkeys');

  // 9. Removing the PC's passkey asks first.
  await open(page, language, { path: '/passkeys', as: 'EMP-0001' });
  await press(`${words.ownPasskeys.remove}: Windows · Chrome`);
  await expect(page.getByText(words.ownPasskeys.removeAsk)).toBeVisible();
  await at('office-9-passkey-remove-asked');

  // 10. Removed: one row left, and the message that the other ways in keep working.
  await open(page, language, { path: '/passkeys', as: 'EMP-0001' });
  await press(`${words.ownPasskeys.remove}: Windows · Chrome`);
  await press(words.ownPasskeys.removeConfirm);
  await expect(page.getByRole('status')).toHaveText(words.ownPasskeys.removed);
  // The Remove click scrolled the table sideways at 768 and the shrunk table keeps whatever offset
  // is left, a few pixels apart from one pass to the next: back to the left edge, then the picture.
  const passkeys = page
    .getByRole('table')
    .locator('xpath=ancestor::*[contains(@class, "mantine-ScrollArea-viewport")]');
  await passkeys.evaluate((viewport) => viewport.scrollTo({ left: 0 }));
  await expect.poll(() => passkeys.evaluate((viewport) => viewport.scrollLeft)).toBe(0);
  await at('office-10-passkey-removed');

  // The phone's walk: a QR code opened on a phone that is signed out.
  await open(page, language, { path: qrAddress(page, false), out: true, signIns: true });
  await expect(title(words.staff.title)).toBeVisible();
  await expect(
    page.getByRole('banner').getByRole('button', { name: 'Phạm Quốc Bảo', exact: true }),
  ).toBeVisible();
  await at('phone-1-signed-in');

  await open(page, language, { path: qrAddress(page, true), out: true, signIns: true });
  await expect(title(words.qrSignIn.refusedTitle)).toBeVisible();
  await at('phone-2-code-used');

  // 3. The scan page, opened from the door's button: the camera or the code by hand.
  await open(page, language, { path: '/login/qr', out: true });
  await expect(title(words.qrScan.title)).toBeVisible();
  await at('phone-3-scan');

  // 4. A code pasted: signed in, the green tick before the first page. The code is the stack's own,
  // issued by the root.
  const pasting = await open(page, language, { path: '/login/qr', out: true });
  const fresh = new URL(await qrAddress(page, false)(pasting), 'http://x').searchParams.get('qr')!;
  await press(words.qrScan.byHand);
  await page.getByLabel(exactly(words.qrScan.paste)).fill(fresh);
  await press(words.auth.submit);
  await expect(page.getByRole('status')).toHaveText(words.qrScan.signedIn);
  await at('phone-4-signed-in');

  // 5. A code used before, pasted: refused in the landing's words, the way back to the password. The
  // pasted code is minted on the stack, so its field is masked.
  const refusing = await open(page, language, { path: '/login/qr', out: true });
  const used = new URL(await qrAddress(page, true)(refusing), 'http://x').searchParams.get('qr')!;
  await press(words.qrScan.byHand);
  await page.getByLabel(exactly(words.qrScan.paste)).fill(used);
  await press(words.auth.submit);
  await expect(page.getByRole('alert')).toHaveText(words.qrSignIn.refusedText);
  await at('phone-5-scan-code-used', [page.getByLabel(exactly(words.qrScan.paste))]);

  // 6. No camera to use: told, with the picture and the pasted link left. A browser with no camera or
  // none allowed refuses the request, which is how the fake's page sees it too.
  await open(page, language, { path: '/login/qr', out: true });
  await press(words.qrScan.scan);
  await expect(page.getByText(words.qrScan.noCamera)).toBeVisible();
  await at('phone-6-no-camera');
}

for (const [device, width] of Object.entries(WIDTHS)) {
  test.describe(`piece 2, groups A, B, C and D: the staff setup, the staff and the phone, on a ${device} (${width})`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const [language, name] of [
      ['vi', 'Vietnamese'],
      ['en', 'English'],
    ] as const) {
      test(`walks the first thirty screens (the setup, the staff to the passkey not given) in ${name}`, async ({
        page,
      }) => {
        await walk(page, language, width, 'first');
      });
      test(`walks the last thirty screens (the passkey refused, the office, the phone) in ${name}`, async ({
        page,
      }) => {
        await walk(page, language, width, 'second');
      });
    }
  });
}
