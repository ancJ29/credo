import { copyRoute, type Language, SEED_DEVICE, STACK_ENV } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { type DemoFile, demoImportFile } from '@credo/ui/import-demo';
import { DICTIONARIES } from '@credo/ui/words';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { holdStill, openRecord, required, shot, versionButton, WIDTHS } from '../support';

/**
 * The customers and products from Excel, one walk of twenty-three screens, each in Vietnamese and in
 * English at the three widths (23 × 2 × 3 = 138, less the More screen at the PC's width, and below the PC the
 * import's screens 3, 4, 5 and 8: an import is a PC's act, so there its address is a note, drawn as screens 2 and 7). The `lists-fake` project runs it on `pnpm fake -- …`
 * and the `lists-full` project on the stack (`pnpm stack -- …`); both write their pictures for
 * `walk/run.sh` to compare, raw. Each screen opens at an address of its own, signed in as
 * the root, on a client of its own on the stack, so an import never meets what an earlier one
 * added. Words come from the app's own dictionaries.
 */

/** Whether a record has a note the page draws: the page's own rule, a text that is not empty. */
const hasNote = (one: { extra: Record<string, unknown> }) =>
  typeof one.extra['note'] === 'string' && one.extra['note'] !== '';

/** The customers' and products' pages: the first of each with a note and the first without. */
const NOTED_CUSTOMER = DEMO_CUSTOMERS.find(hasNote)!;
const PLAIN_CUSTOMER = DEMO_CUSTOMERS.find((one) => !hasNote(one))!;
const NOTED_PRODUCT = DEMO_PRODUCTS.find(hasNote)!;
const PLAIN_PRODUCT = DEMO_PRODUCTS.find((one) => !hasNote(one))!;

/** The note written on screen 14 and the phone retyped on screen 15: the same as the walk's steps. */
const NOTE_WRITTEN = 'Giao hàng buổi sáng, gọi trước khi đến.';
const NEW_PHONE = '0903 111 999';
/** The price typed on screens 16 and 17: the same as the walk's steps. */
const NEW_PRICE = '175000';
/** The code the add makes for the customer typed with no code: the data set's last, KH-006, plus one. */
const ADDED_CODE = 'KH-007';
/** The customer typed on screens 19 and 21, the same as the walk's steps; screen 19 types the code
 * the list already holds. */
const ADDED_NAME = 'Cửa hàng Hải Âu';
const ADDED_PHONE = '0903 555 123';

const FULL = () => test.info().project.name === 'lists-full';

/** What the stack's seed door answers: a client made from the data set, with its first passwords. */
type Seeded = { code: string; rootPassword: string };

/** A client of its own, made by the stack from the data set. */
async function seed(): Promise<Seeded> {
  const reply = await fetch(required(STACK_ENV.CREDO_SEED_URL), { method: 'POST' });
  if (!reply.ok) throw new Error(`the stack's seed door answered ${reply.status}`);
  return (await reply.json()) as Seeded;
}

/** The client the page's latest opening made on the stack, for a save that goes in beside it. */
const clients = new WeakMap<Page, Seeded & { handle: string }>();

/** Someone else saves a data-set customer or product first, through the real API, so the page's
 * own save meets the BFF's 409: no stub, the refusal and its wording are the product's. The fake
 * answers the same save with a cue. The other's save changes one thing in `extra`, which the page's
 * own never touches, and sends the rest as read. */
async function someoneSavesFirst(page: Page, list: 'customers' | 'products', code: string) {
  const client = clients.get(page)!;
  const headers = {
    'x-client-code': client.code,
    'x-auth-id': client.handle,
    'x-device-id': SEED_DEVICE,
  };
  const copy = (await (await page.request.get(copyRoute(list), { headers })).json()) as {
    data: {
      records: {
        v: string;
        record: { id: string; code: string; schemaVersion?: string; extra: object };
      }[];
    };
  };
  const read = copy.data.records.find(({ record }) => record.code === code)!;
  const { id, code: _code, schemaVersion: _form, ...fields } = read.record;
  const theirs = await page.request.put(`/api/${list}/${id}`, {
    headers,
    data: {
      ...fields,
      version: read.v,
      extra: { ...fields.extra, [list === 'customers' ? 'phone' : 'tier']: '0900 000 111' },
    },
  });
  expect(theirs.ok()).toBe(true);
}

/** The init script of each page's latest opening, to be removed by the next. */
const setups = new WeakMap<Page, Awaited<ReturnType<Page['addInitScript']>>>();

/** Opens a screen as the root. On the fake: the address with `?fake` and the language kept in the
 * tab. On the stack: a client of its own, the root signed in through the real API, the language and
 * the handle kept on the device. */
async function open(page: Page, language: Language, path: string, cue?: string) {
  // Only this opening's setup may run: an earlier one would run again on every navigation.
  await setups.get(page)?.dispose();
  if (!FULL()) {
    setups.set(
      page,
      await page.addInitScript(
        ([chosen, handle]) => {
          sessionStorage.setItem('credo.language', chosen);
          sessionStorage.setItem('credo.session', handle);
          // A list keeps its narrowing for 4 hours: an opening starts from a clean list, as a fresh device does,
          // so the search of the last step never meets the page opened after it.
          for (const key of Object.keys(sessionStorage)) {
            if (key.startsWith('credo.list.')) sessionStorage.removeItem(key);
          }
        },
        [language, 'fake.session'],
      ),
    );
    await page.goto(`${path}?fake${cue ? `&cue=${cue}` : ''}`);
    return;
  }
  const client = await seed();
  const reply = await page.request.post('/api/auth/sign-in', {
    headers: { 'x-client-code': client.code, 'x-device-id': SEED_DEVICE },
    data: { name: 'root', password: client.rootPassword },
  });
  expect(reply.ok(), `root signs in on ${client.code}`).toBe(true);
  const handle = ((await reply.json()) as { authId: string }).authId;
  clients.set(page, { ...client, handle });
  setups.set(
    page,
    await page.addInitScript(
      ([chosen, code, kept, device]) => {
        localStorage.setItem('credo.language', chosen);
        localStorage.setItem('credo.client', code);
        localStorage.setItem('credo.device', device);
        localStorage.setItem('credo.session', kept);
      },
      [language, client.code, handle, SEED_DEVICE],
    ),
  );
  await page.goto(path);
}

/** A label as a whole, the star of a required one allowed. */
const exactly = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`);

/** Chooses one of the data set's files in the import page's file field, as a person does, and waits
 * for the page to show it chosen: the page hears the choice a moment after it is set. */
async function chooseFile(page: Page, language: Language, which: DemoFile) {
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

async function walk(page: Page, language: Language, width: number) {
  const at = (screen: string, mask: Locator[] = []) => shot(page, screen, language, width, mask);
  const words = DICTIONARIES[language];
  const title = (heading: string) => page.getByRole('heading', { level: 2, name: heading });
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  /** A record is read first at every width and its "Sửa" opens the boxes; a phone reads it folded. */
  const phone = width < WIDTHS.tablet;
  /** An edited record's sections stay folded on a phone: a press on the title opens the one whose box is changed. */
  const unfold = async (title: string) => {
    if (phone) await press(title);
  };
  /** An import is a PC's act (since 11-30): below 1200 its address shows a note and the way back, and only the PC reads, previews and saves a file. */
  const pc = width >= WIDTHS.pc;
  const pcOnlyNote = (kind: 'customers' | 'products') =>
    expect(page.getByText(words.import.pcOnly))
      .toBeVisible()
      .then(() =>
        expect(
          page.getByRole('link', { name: words.lists[kind].toList, exact: true }),
        ).toBeVisible(),
      );
  /** A record read, its note held or not: from 768 the one card of facts draws only what is held, and a phone's
   * folded sections are each a heading, one that holds nothing saying so. */
  const noteRead = async (note: string, held: boolean) => {
    if (phone) {
      await expect(page.getByRole('heading', { level: 3, name: note })).toBeVisible();
      if (!held) await expect(page.getByText(words.person.nothingYet).first()).toBeVisible();
      return;
    }
    const facts = page.locator('[data-part="record-facts"]');
    await expect(facts).toBeVisible();
    await expect(facts.getByText(note, { exact: true })).toHaveCount(held ? 1 : 0);
  };
  /** By the keyboard: the pointer stays parked, so the hover scrollbar of the table never shows. */
  const read = () =>
    page.getByRole('button', { name: words.import.read, exact: true }).press('Enter');

  // 1. The customer list.
  await open(page, language, '/customers');
  await expect(title(words.nav.customers)).toBeVisible();
  await expect(page.getByRole('main').getByText(/^KH-001( · |$)/)).toBeVisible();
  await at('lists-1-customers');

  // 2. Import: the template is handed over, and the file chosen. Below a PC: the note, and the way back.
  await open(page, language, '/customers/import');
  if (pc) {
    await expect(title(words.lists.customers.importTitle)).toBeVisible();
    const template = page.waitForEvent('download');
    await press(words.import.template);
    expect((await template).suggestedFilename()).toBe(`customers-${language}.xlsx`);
    await chooseFile(page, language, 'customers');
  } else {
    await pcOnlyNote('customers');
  }
  await at('lists-2-customers-import');

  if (pc) {
    // 3. Before saving: each row read, with the reasons for the refused.
    await open(page, language, '/customers/import');
    await chooseFile(page, language, 'customers');
    await read();
    await expect(title(words.import.previewTitle)).toBeVisible();
    await expect(page.getByText(words.import.willAdd, { exact: true })).toHaveCount(3);
    await at('lists-3-customers-preview');

    // 4. Imported: the customers added.
    await press(words.lists.customers.add.replace('{{count}}', '3'));
    await expect(title(words.lists.customers.doneTitle)).toBeVisible();
    await expect(
      page.getByText(words.lists.customers.doneAdded.replace('{{count}}', '3')),
    ).toBeVisible();
    await at('lists-4-customers-added');

    // 5. A file without the code column.
    await open(page, language, '/customers/import');
    await chooseFile(page, language, 'customers-no-code');
    await press(words.import.read);
    await expect(page.getByRole('alert')).toHaveText(
      words.lists.noColumn.replaceAll('{{name}}', words.lists.columns.code),
    );
    await at('lists-5-no-code');
  }

  // 6. The product list.
  await open(page, language, '/products');
  await expect(title(words.nav.products)).toBeVisible();
  // the code stands under the name from 1200, and in the row's line below
  await expect(page.getByRole('main').getByText(/^VT-001( · |$)/)).toBeVisible();
  await at('lists-6-products');

  // 7. Before saving: a price that is no price, refused. Below a PC: the note, and the way back.
  await open(page, language, '/products/import');
  if (pc) {
    await chooseFile(page, language, 'products');
    await read();
    await expect(title(words.import.previewTitle)).toBeVisible();
    await expect(page.getByText(words.import.willAdd, { exact: true })).toHaveCount(3);
  } else {
    await pcOnlyNote('products');
  }
  await at('lists-7-products-preview');

  if (pc) {
    // 8. Imported: the products added.
    await press(words.lists.products.add.replace('{{count}}', '3'));
    await expect(title(words.lists.products.doneTitle)).toBeVisible();
    await expect(
      page.getByText(words.lists.products.doneAdded.replace('{{count}}', '3')),
    ).toBeVisible();
    await at('lists-8-products-added');
  }

  // 9. More: the pages the phone's bar leaves out, then the password and sign-out. A PC has no More (its address opens the first page): no picture there.
  if (width < WIDTHS.pc) {
    await open(page, language, '/more');
    await expect(title(words.nav.more)).toBeVisible();
    // The version is the fake's commit or the stack's: masked. Held by ui/src/parts/FrameVersion.test.tsx ("says the version with the commit’s first seven characters, in the language shown, and dev as it is").
    await at('lists-9-more', [versionButton(page, words.user.version)]);
  }

  /** A customer's page opened from the list by the name's link, as the office does: on the stack
   * the BFF minted the id, so no address can name it. */
  const openCustomer = async (name: string, cue?: string) => {
    await open(page, language, '/customers', cue);
    await openRecord(page, name, words.staff.openFull);
  };

  // 10. A customer's page, one with a note: one card from 768.
  await openCustomer(NOTED_CUSTOMER.name);
  await expect(title(NOTED_CUSTOMER.name)).toBeVisible();
  await noteRead(words.lists.customers.note, true);
  await at('lists-10-customer');

  // 11. A customer with no note, being edited: the page is read first at every width, so "Sửa" is pressed and the Note card's box is there, empty, to write one into.
  await openCustomer(PLAIN_CUSTOMER.name);
  await expect(title(PLAIN_CUSTOMER.name)).toBeVisible();
  await noteRead(words.lists.customers.note, false);
  await press(words.person.edit);
  await unfold(words.lists.customers.note);
  await expect(page.getByRole('textbox', { name: words.lists.customers.note })).toHaveValue('');
  await at('lists-11-customer-no-note');

  /** The price box, named by its label alone: its description is a separate text. */
  const priceLabel = exactly(words.lists.columns.price);

  /** A product's page opened from the list as the customer's is: the name, then from 768 the quick view's foot. */
  const openProduct = async (name: string, cue?: string) => {
    await open(page, language, '/products', cue);
    await openRecord(page, name, words.parts.openPage);
  };

  // 12. A product's page, one with a note: read first, one card from 768.
  await openProduct(NOTED_PRODUCT.name);
  await expect(title(NOTED_PRODUCT.name)).toBeVisible();
  await noteRead(words.lists.products.note, true);
  // From 768 the stock card is open and its figures come by a call of their own after the page ("Đang tải tồn kho" first):
  // wait for the "in the warehouse" line before the picture. A phone's card is a closed fold row, so nothing to wait for.
  if (width >= WIDTHS.tablet) {
    await expect(page.getByText(words.lists.stock.hand, { exact: true })).toBeVisible();
  }
  await at('lists-12-product');

  // 13. A product with no note, being edited: the page is read first at every width, so "Sửa" is pressed and the Note card's box is there, empty, to write one into.
  await openProduct(PLAIN_PRODUCT.name);
  await expect(title(PLAIN_PRODUCT.name)).toBeVisible();
  await noteRead(words.lists.products.note, false);
  await press(words.person.edit);
  await unfold(words.lists.products.note);
  await expect(page.getByRole('textbox', { name: words.lists.products.note })).toHaveValue('');
  await at('lists-13-product-no-note');

  // 14. A note written into the empty card and saved: the green notice.
  await openCustomer(PLAIN_CUSTOMER.name);
  await expect(title(PLAIN_CUSTOMER.name)).toBeVisible();
  await press(words.person.edit);
  await unfold(words.lists.customers.note);
  await page.getByRole('textbox', { name: words.lists.customers.note }).fill(NOTE_WRITTEN);
  await press(words.settings.save);
  await expect(page.getByRole('status')).toHaveText(words.lists.customers.saved);
  await at('lists-14-customer-saved');

  // 15. Someone else saved first: the fake answers the save with a conflict once; on the stack
  // another save goes in through the real API, so the page's own save meets the BFF's 409.
  await openCustomer(NOTED_CUSTOMER.name, 'saveCustomer:409');
  await expect(title(NOTED_CUSTOMER.name)).toBeVisible();
  await press(words.person.edit);
  await unfold(words.lists.customers.contacts);
  await page.getByRole('textbox', { name: exactly(words.lists.columns.phone) }).fill(NEW_PHONE);
  if (FULL()) await someoneSavesFirst(page, 'customers', NOTED_CUSTOMER.code);
  await press(words.settings.save);
  await expect(page.getByRole('alert')).toContainText(words.lists.customers.conflict);
  await at('lists-15-customer-conflict');

  // 16. A new price typed into the product with no note and saved: the green notice.
  await openProduct(PLAIN_PRODUCT.name);
  await expect(title(PLAIN_PRODUCT.name)).toBeVisible();
  await press(words.person.edit);
  await unfold(words.lists.products.unitPrice);
  await page.getByRole('textbox', { name: priceLabel }).fill(NEW_PRICE);
  await press(words.settings.save);
  await expect(page.getByRole('status')).toHaveText(words.lists.products.saved);
  await at('lists-16-product-saved');

  // 17. Someone else saved the product first, as on screen 15.
  await openProduct(NOTED_PRODUCT.name, 'saveProduct:409');
  await expect(title(NOTED_PRODUCT.name)).toBeVisible();
  await press(words.person.edit);
  await unfold(words.lists.products.unitPrice);
  await page.getByRole('textbox', { name: priceLabel }).fill(NEW_PRICE);
  if (FULL()) await someoneSavesFirst(page, 'products', NOTED_PRODUCT.code);
  await press(words.settings.save);
  await expect(page.getByRole('alert')).toContainText(words.lists.products.conflict);
  await at('lists-17-product-conflict');

  /** The customers' add window, named by its title (the subject under it is part of the name). */
  const addWindow = () =>
    page.getByRole('dialog', {
      name: new RegExp(words.lists.customers.newTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    });

  /** The add form's boxes typed as the walk's steps do, then the press. */
  const typeCustomer = async (code?: string) => {
    await page.getByRole('textbox', { name: exactly(words.lists.columns.name) }).fill(ADDED_NAME);
    await page.getByRole('textbox', { name: exactly(words.lists.columns.phone) }).fill(ADDED_PHONE);
    // the code sits under “Thông tin thêm”, folded: a customer added with none gets the next one
    if (code !== undefined) {
      await addWindow().getByRole('button', { name: words.lists.more, exact: true }).click();
      await page.getByRole('textbox', { name: exactly(words.lists.columns.code) }).fill(code);
    }
    await press(words.lists.customers.create);
  };

  // 18. Adding a customer: a window over the list, the name first, the code and the note folded away.
  await open(page, language, '/customers/new');
  await expect(addWindow()).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: exactly(words.lists.columns.name) }),
  ).toBeEditable();
  await expect(
    addWindow().getByRole('button', { name: words.lists.more, exact: true }),
  ).toBeVisible();
  // the list behind the window is in the picture from 768: it is waited for too
  await expect(page.getByText(/^KH-001( · |$)/)).toBeVisible();
  await at('lists-18-customer-new');

  // 19. A code the list already holds: the fake answers the add with a refusal once, and on the
  // stack the code typed is the data set's own, so the BFF refuses it for real.
  await open(page, language, '/customers/new', 'addCustomer:409');
  await expect(addWindow()).toBeVisible();
  await typeCustomer(NOTED_CUSTOMER.code);
  await expect(
    addWindow().getByText(words.lists.customers.codeTaken, { exact: true }),
  ).toBeVisible();
  // The refused box takes the focus, which scrolls the window only where the box was out of sight, so where the window stands hangs on where the typing left it: the box is put in its middle, its line under it, before the picture. Its fold may still be opening, and a scroll made then stops at the end the window has so far: it is made again at every frame until the box and the fold's height hold still.
  await holdStill(
    page.getByRole('textbox', { name: exactly(words.lists.columns.code) }),
    (box) => {
      box.scrollIntoView({ block: 'center' });
      const fold = box.closest('[data-fold-item]');
      return `${box.getBoundingClientRect().top} ${fold?.getBoundingClientRect().height}`;
    },
    15,
    600,
  );
  await at('lists-19-code-taken');

  // 20. Adding a product: a window over the list, the name, price and unit to type in, the code, the stock switch (on, as an
  // import's blank stock cell reads) and the note folded away.
  await open(page, language, '/products/new');
  const productWindow = page.getByRole('dialog', {
    name: new RegExp(words.lists.products.newTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
  });
  await expect(productWindow).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: exactly(words.lists.columns.name) }),
  ).toBeEditable();
  await expect(
    productWindow.getByRole('button', { name: words.lists.more, exact: true }),
  ).toBeVisible();
  // the list behind the window is in the picture from 768: it is waited for too
  await expect(page.getByText(/^VT-001( · |$)/)).toBeVisible();
  await at('lists-20-product-new');

  // 21. A customer added: it opens on its own page.
  await open(page, language, '/customers/new');
  await expect(addWindow()).toBeVisible();
  await typeCustomer();
  await expect(title(ADDED_NAME)).toBeVisible();
  // the code reads alone under the title on a phone, and in the head's line with the phone ("KH-007 · 0903-555-123") from 768
  await expect(
    phone
      ? page.getByText(ADDED_CODE, { exact: true })
      : page.getByText(new RegExp(`^${ADDED_CODE}( · |$)`)),
  ).toBeVisible();
  await at('lists-21-customer-added');

  // 22. The customers searched: last, so no kept search meets an earlier step on the fake. The box is always shown
  // (on a phone in its own row under the title row); it narrows the rows and the address keeps the words.
  await open(page, language, '/customers');
  await page.getByRole('textbox', { name: exactly(words.staff.search) }).fill('hung thinh');
  await expect(page.getByRole('main').getByText(/^KH-001( · |$)/)).toBeVisible();
  await expect(page.getByRole('main').getByText(/^KH-002( · |$)/)).toHaveCount(0);
  // The words are kept in the address's `f` (base64url of the state's JSON).
  await expect(page).toHaveURL((url) =>
    Buffer.from(url.searchParams.get('f') ?? '', 'base64url')
      .toString('utf8')
      .includes('"q":"hung thinh"'),
  );
  // Nothing is left focused for the picture: the press on the title takes the focus off the box.
  await title(words.nav.customers).click();
  await at('lists-22-customers-search');

  // 23. A customer deleted for good, asked once: the root holds the right, so the page ends in a danger zone (on a phone a
  // fold, closed when the page opens), and its press opens the question: a sheet on a phone, a dialog from 768. The walk
  // never confirms: the data set's customers are read by the other walks. Dismissed with its cancel, the page stays.
  await openCustomer(NOTED_CUSTOMER.name);
  await expect(title(NOTED_CUSTOMER.name)).toBeVisible();
  if (phone) {
    await page
      .getByRole('main')
      .getByRole('button', { name: exactly(words.parts.dangerZone), expanded: false })
      .click();
  }
  await press(words.lists.customers.delete);
  const asked = page.getByRole('dialog', {
    name: words.lists.deleteTitle.replace('{{name}}', NOTED_CUSTOMER.name),
  });
  await expect(asked).toBeVisible();
  await expect(
    asked.getByRole('button', { name: words.lists.customers.delete, exact: true }),
  ).toBeVisible();
  await at('lists-23-customer-delete-asked');
  await asked.getByRole('button', { name: words.parts.cancel, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(title(NOTED_CUSTOMER.name)).toBeVisible();
}

for (const [device, width] of Object.entries(WIDTHS)) {
  test.describe(`customers and products from Excel, on a ${device} (${width})`, () => {
    test.use({ viewport: { width, height: 800 } });

    for (const [language, name] of [
      ['vi', 'Vietnamese'],
      ['en', 'English'],
    ] as const) {
      test(`walks all twenty-three screens in ${name}`, async ({ page }) => {
        await walk(page, language, width);
      });
    }
  });
}
