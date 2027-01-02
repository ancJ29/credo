/// <reference lib="dom" />
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  copyRoute,
  dayCopy,
  type EnvName,
  type Language,
  type StaffCopyData,
  type StoredDeliveries,
  type StoredOrders,
  WIDTHS,
} from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { comparePngs, type Difference } from '@credo/scripts/pixels';
import { expect, type Locator, type Page } from '@playwright/test';

const [YEAR, MONTH, DAY] = DEMO_TODAY.split('-').map(Number) as [number, number, number];
/** The data set's today at ten in the morning, in this Mac's time zone: where a walk holds the browser's clock. */
export const CLOCK = new Date(YEAR, MONTH - 1, DAY, 10, 0, 0);

/** One row of the header's user menu as a person presses it at this width: a menu item in the popover from 768; on a phone a link or a button of the bottom sheet (a dialog named by the person). */
export const userMenuRow = (page: Page, name: string, exact = false): Locator =>
  page
    .getByRole('menuitem', { name, exact })
    .or(page.getByRole('dialog').getByRole('button', { name, exact }))
    .or(page.getByRole('dialog').getByRole('link', { name, exact }));

/** The running version's button, in the user's menu and in More (`words.user.version`: "Version {{commit}}"). The fake names one commit and a stack another (or `dev`), so a picture that shows it masks the button, which is as wide as the page in both. */
export const versionButton = (page: Page, versionWords: string): Locator =>
  page.getByRole('button', {
    name: new RegExp(
      `^${versionWords.split('{{commit}}')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
    ),
  });

/** Whether the page is drawn at a phone's width (below 768): the lists draw plain rows there, no table, card or ⋯. */
const onPhone = (page: Page): boolean => (page.viewportSize()?.width ?? WIDTHS.pc) < WIDTHS.tablet;

/** A list record whatever the width draws it as, found by the whole name alone, so `KH-001` is never `KH-0010`: on a phone the plain row's button; from 768 the name itself, a button where the record opens a page and plain words where it opens nothing (an operator, a waiting sign-up, a passkey). */
export const recordWith = (page: Page, text: string): Locator =>
  onPhone(page)
    ? page.getByRole('button', { name: text, exact: true })
    : page.getByText(text, { exact: true });

/**
 * A record's page opened from its list as a person does, by the name in the page's main (a link, or a button where the name opens no address), found by the whole name: on a phone the press goes to the page itself; from 768 it opens the record's quick view, whose title reads as the page's own, so the foot (`foot`, its words) is pressed (`title` is the panel's own where it is not the name: an order's number is pressed, its title is "Đơn hàng DH-…") and the panel's going is waited for. The caller then waits for what only the page has.
 */
export async function openRecord(
  page: Page,
  name: string,
  foot: string,
  title = name,
): Promise<void> {
  const main = page.getByRole('main');
  await main
    .getByRole('link', { name, exact: true })
    .or(main.getByRole('button', { name, exact: true }))
    .click();
  if (onPhone(page)) return;
  const panel = page.getByRole('dialog', { name: title, exact: true });
  await panel.getByRole('button', { name: foot, exact: true }).click();
  await expect(panel).toHaveCount(0);
}

/** The table row or the row that holds a record's name, for the acts beside it. A phone's row is the one button that names the record, and its line and its tag are drawn inside it (a plain row has no `tr` and no `record` element around it). */
export const rowOf = (page: Page, text: string): Locator =>
  onPhone(page)
    ? recordWith(page, text)
    : page.locator('tr, [data-testid="record"]').filter({ has: recordWith(page, text) });

/** One match for each record a list draws at this width: the record's ⋯ from 768, its plain row's button on a phone (a row of a group, a `section` of `GroupedList`). */
export const recordsListed = (page: Page, moreActs: string): Locator =>
  onPhone(page)
    ? page.locator('section button[aria-labelledby]')
    : page.getByRole('button', { name: moreActs, exact: true });

/** On a phone a tap within half a second of a "⋯" sheet's press, where it was, takes nothing (`holdSecondTap`): waited out in the walk's own time, which a page's fixed clock does not stop. 700 ms, not the half second: the page's clock moves in steps of up to 100 ms, so the press may be stamped late and the hold's timer fire late. */
export const outlastHold = (page: Page) => page.waitForTimeout(700);

/**
 * One act of a list record as a person presses it at this width, the record found by its name alone (WK4); `moreActs` is the ⋯'s name. From 768 the act is the record's ⋯ and then the menu item, or, for a quick act (`quick`: its icon is in the row), the icon's own button. On a phone a record with no page opens on a press of its name a bottom sheet (a dialog), and the act is a button of it; a record with a page opens it, so this is for the records that have none.
 */
export async function recordAct(
  page: Page,
  moreActs: string,
  record: string,
  act: string,
  { quick = false, exact = true } = {},
): Promise<void> {
  if (onPhone(page)) {
    await recordWith(page, record).click();
    await page.getByRole('dialog').getByRole('button', { name: act, exact }).click();
    await outlastHold(page);
    return;
  }
  const row = rowOf(page, record);
  if (quick) {
    await row.getByRole('button', { name: act, exact }).click();
    return;
  }
  await row.getByRole('button', { name: moreActs, exact: true }).click();
  await page.getByRole('menuitem', { name: act, exact }).click();
}

/** The side menu as a person has it in hand at this width, decided by the width and never by what the page happens to show: a tablet starts it closed (below 1200), so the header's button opens it first; a PC starts it open, so the button must offer to hide it; a phone has none (its bar is another navigation). */
export async function showSideMenu(
  page: Page,
  words: { nav: { menu: string; showMenu: string; hideMenu: string } },
): Promise<void> {
  const width = page.viewportSize()?.width ?? WIDTHS.pc;
  if (width === WIDTHS.tablet) {
    await page.getByRole('button', { name: words.nav.showMenu }).click();
  } else if (width === WIDTHS.pc) {
    await expect(page.getByRole('button', { name: words.nav.hideMenu })).toBeVisible();
  } else {
    await expect(page.getByRole('button', { name: words.nav.showMenu })).toHaveCount(0);
  }
  await expect(page.getByRole('navigation', { name: words.nav.menu }).first()).toBeVisible();
}

/** A choice in an empty box found by its label: from 768 the box is typed in and its options lie under it; on a phone it is a press that opens a sheet of rows, one a choice. `within` is the part of the page to look for the box in, where another press on the page bears its name. */
export async function pickFrom(
  page: Page,
  label: RegExp,
  option: RegExp,
  within: Page | Locator = page,
): Promise<void> {
  const phone = onPhone(page);
  await within.getByRole(phone ? 'button' : 'combobox', { name: label }).click();
  const choice = page.getByRole(phone ? 'radio' : 'option', { name: option });
  if (phone) {
    // a customer's sheet opens on the newest orders' five: a row of the others comes at "Xem thêm"
    const more = page
      .getByRole('dialog')
      .last()
      .getByRole('button', { name: /^(Xem thêm \d+|Show \d+ more)$/ });
    await expect(choice.or(more).first()).toBeVisible();
    if (!(await choice.isVisible())) await more.click();
  }
  await choice.click();
  // the sheet is a second dialog until it has gone, which a lookup of the window under it would meet
  if (phone) await expect(choice).toHaveCount(0);
}

/** A field's whole label, the star Mantine adds to a required one allowed. */
export const exactly = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`);

/** An option by its whole name: the name alone or the name and the grey line after it (never a longer name that begins with it, as `visual/src/steps.ts`' `option`). */
const optionNamed = (name: string) =>
  new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);

/** A customer or a product of the data set as the order form lists it in its choice. */
export const customerChoice = (code: string) =>
  DEMO_CUSTOMERS.find((candidate) => candidate.code === code)!.name;
export const productChoice = (code: string) =>
  DEMO_PRODUCTS.find((candidate) => candidate.code === code)!.name;

/** A choice by its box's whole label and the option's whole name (`pickFrom`). */
export const choose = (page: Page, label: string, option: string, within: Page | Locator = page) =>
  pickFrom(page, exactly(label), optionNamed(option), within);

/** The order form's product line: the product chosen, its quantity typed, and the line added. */
export async function addOrderLine(
  page: Page,
  words: {
    orders: { product: string; quantity: string; addLine: string };
    lists: { products: { newButton: string } };
  },
  option: string,
  quantity: string,
): Promise<void> {
  // the adding box's own: on a phone a draft's fold of the lines is a press of the same name
  await choose(
    page,
    words.orders.product,
    option,
    page.getByRole('region', { name: words.lists.products.newButton, exact: true }),
  );
  await page.getByLabel(words.orders.quantity, { exact: true }).fill(quantity);
  await page.getByRole('button', { name: words.orders.addLine, exact: true }).click();
}

/** A day set in a date box, `day` as the box writes it (dd/mm/yyyy): from 768 typed; on a phone the box is a press that
 * opens the day wheels, each turned by the arrow keys to its value (the year first, so the day is never cut to a
 * shorter month) and kept by the sheet's main press (`done`). `wheels` are the three wheels' names. */
export async function fillDay(
  page: Page,
  box: Locator,
  day: string,
  { wheels, done }: { wheels: { day: string; month: string; year: string }; done: string },
): Promise<void> {
  if (!onPhone(page)) {
    await box.fill(day);
    return;
  }
  await box.click();
  const [date, month, year] = day.split('/').map(Number) as [number, number, number];
  for (const [name, value] of [
    [wheels.year, year],
    [wheels.month, month],
    [wheels.day, date],
  ] as const) {
    const wheel = page.getByRole('spinbutton', { name, exact: true });
    let held = Number(await wheel.getAttribute('aria-valuenow'));
    for (let turns = 0; held !== value; turns++) {
      if (turns > 150) throw new Error(`the wheel ${name} did not reach ${value}: ${held}`);
      // ArrowUp turns the wheel one value on, ArrowDown one back
      await wheel.press(held < value ? 'ArrowUp' : 'ArrowDown');
      await expect(wheel).not.toHaveAttribute('aria-valuenow', String(held));
      held = Number(await wheel.getAttribute('aria-valuenow'));
    }
  }
  await page.getByRole('button', { name: done, exact: true }).click();
  await expect(page.getByRole('spinbutton')).toHaveCount(0);
}

/** A section folded on a phone (a settings page's, its head a button named by its title, closed when the page opens), opened where it is closed; a tablet and a PC draw it open, and an open one is left as it is. The head is waited for, so a page still being drawn is not passed by, and a title with no fold on a phone is a red. */
export async function unfold(page: Page, title: string): Promise<void> {
  if ((page.viewportSize()?.width ?? WIDTHS.pc) >= WIDTHS.tablet) return;
  const head = page.getByRole('main').getByRole('button', { name: title, exact: true });
  await expect(head).toBeVisible();
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click();
}

/** A row's step shut with its "Done" on a phone (a row of a settings list opens as a full-screen step there), so what lies under it can be pressed; a tablet and a PC draw the row open in place, and it is left as it is. */
export async function leaveStep(page: Page, done: string): Promise<void> {
  if ((page.viewportSize()?.width ?? WIDTHS.pc) >= WIDTHS.tablet) return;
  await page.getByRole('dialog').getByRole('button', { name: done, exact: true }).click();
}

/** A box of rights inside a row's step, opened on a phone (each box there is a closed fold, its head a button named by the box's title and its grey line); a tablet and a PC draw the box open. */
export async function unfoldRights(page: Page, title: string): Promise<void> {
  if ((page.viewportSize()?.width ?? WIDTHS.pc) >= WIDTHS.tablet) return;
  await page
    .getByRole('dialog')
    .getByRole('button', {
      name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
      expanded: false,
    })
    .click();
}

/**
 * Waits until what `read` gives, run in the page on the element, has been the same for `frames`
 * animation frames in a row, and gives that value as text. `read` is a function run in the page (it
 * may also set what it reads, as a scroll, since each read follows a frame); it takes the optional
 * `arg`. A page that does not hold still in `bound` frames is a red naming the last value, here and
 * not as a picture that moves between passes.
 */
export async function holdStill(
  locator: Locator,
  read: (element: HTMLElement, arg: number) => string | number,
  frames: number,
  bound: number,
  arg = 0,
): Promise<string> {
  let held = 0;
  let last = '';
  for (let seen = 0; held < frames; seen++) {
    if (seen > bound) throw new Error(`the page did not hold still in ${bound} frames: ${last}`);
    await locator.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    const now = String(await locator.evaluate(read, arg));
    held = now === last ? held + 1 : 0;
    last = now;
  }
  return last;
}

/** The widths the visual report draws a screen at; every walk shoots the same three. */
export { WIDTHS } from '@credo/shared';

export const required = (
  name: EnvName | 'CREDO_SHOTS_DIR',
  how = 'run this through `pnpm stack -- …`',
) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: ${how}`);
  return value;
};

/** At most this many shots of one screen before it is called unsteady. */
const MAX_SHOTS = 10;
/** The wait between two shots, for a transition or a repaint still under way. */
const BETWEEN_SHOTS_MS = 100;
/** Mantine draws a scroll area's scrollbar (type hover, a table's `Table.ScrollContainer`) while the
 * pointer is over it, and a pointer enter can land after the pointer was parked in the corner (the
 * table mounts under it after a click, the browser dispatches the enter late), so a wait for the bar
 * to detach passed before it appeared and the fake and the stack caught it at different times
 * (20:01 run). Drawn hidden, the picture is the one of a pointer away from the table; the bar is
 * absolutely placed, so no layout moves. */
const NO_SCROLLBARS = '[data-mantine-scrollbar] { visibility: hidden !important; }';

const describeMove = (difference: Exclude<Difference, { kind: 'equal' }>) =>
  difference.kind === 'size'
    ? `sizes ${difference.left} and ${difference.right}`
    : `${difference.pixels} pixels, largest shade ${difference.shade}`;

/** The one way a picture is taken. The pointer is parked in the corner first (a button under it is
 * drawn hovered, and which one depends on where the last click left it) and the page is scrolled to
 * the top (a fixed bar is drawn where the scroll left it), once no button loader is on the page, and nothing the app does scrolls it from there while
 * it is shot (`holdScroll`). Then full-page shots, animations off and
 * the caret hidden and a table's hover scrollbar not drawn, until two in a row are equal (the same bytes, or the same pixel for pixel by the raw reader), at most ten, or a
 * red naming the pixels between the last two. The picture is written to
 * `CREDO_SHOTS_DIR/<screen>-<language>-<width>.png`; `walk/run.sh` compares folders and bases, this
 * compares nothing with a base. `mask` paints over what is minted on every run and the human need not
 * judge: each call names the unit test that holds what it covers (QA rule 7). */
export async function shot(
  page: Page,
  screen: string,
  language: Language,
  width: number,
  mask: Locator[] = [],
) {
  // A pressed button's loader fades out in Mantine's 150 ms transition: no picture is taken while one is on
  // the page (the shape of the services walk's own wait, 926c1b2). The count is of visible loaders: a loader whose
  // exit has not finished stays mounted at opacity 0, which Playwright reads as visible, so a walk that pauses the
  // clock must advance it before its picture. A loader that is not visible (display none, no size) is not counted:
  // a phone's closed fold holds its busy button mounted in a hidden Activity, where it never ends and nobody sees
  // it. No screen's subject is a loader.
  await expect(
    page.locator('.mantine-Button-loader').filter({ visible: true }),
    `${screen}: a button's loader is still on the page`,
  ).toHaveCount(0);
  // Every picture on the page has loaded: a header taken before its logo arrived could pass as settled.
  await page.waitForFunction(() => [...document.images].every((image) => image.complete));
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.scrollTo(0, 0));
  const scrollAsBefore = await holdScroll(page);
  const name = `${screen}-${language}-${width}.png`;
  const dir = required('CREDO_SHOTS_DIR', 'walk/run.sh gives it the folder for the pictures');
  const take = () =>
    page.screenshot({
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
      mask,
      style: NO_SCROLLBARS,
    });
  let last = await take();
  let moved = 'no second shot';
  for (let taken = 1; taken < MAX_SHOTS; taken++) {
    await page.waitForTimeout(BETWEEN_SHOTS_MS);
    const next = await take();
    const difference = comparePngs(last, next);
    if (difference.kind === 'equal') {
      await writeFile(join(dir, name), next);
      await scrollAsBefore();
      return;
    }
    moved = describeMove(difference);
    last = next;
  }
  throw new Error(`${name} did not settle in ${MAX_SHOTS} shots: the last two differ by ${moved}`);
}

/**
 * Holds the page's scroll against the app, until the function answered is called: every focus keeps it,
 * and a part that brings itself into view does nothing. A full-page picture of a page taller than its
 * window makes the page 1 px wide for an instant, so what is drawn by width is drawn again, and what
 * scrolls as it is drawn scrolls again: a box that takes the focus (a refused code's), a message brought
 * into view. In one pass that scrolled the page under the picture, with the header across its middle,
 * and in the next it did not. The box keeps its focus and its ring either way.
 */
async function holdScroll(page: Page): Promise<() => Promise<void>> {
  const restore = await page.evaluateHandle(() => {
    /* eslint-disable @typescript-eslint/unbound-method -- each is called on the element it is given */
    const focus = HTMLElement.prototype.focus;
    const reveal = Element.prototype.scrollIntoView;
    /* eslint-enable @typescript-eslint/unbound-method */
    HTMLElement.prototype.focus = function (options) {
      focus.call(this, { ...options, preventScroll: true });
    };
    Element.prototype.scrollIntoView = () => {};
    return () => {
      HTMLElement.prototype.focus = focus;
      Element.prototype.scrollIntoView = reveal;
    };
  });
  return async () => {
    await restore.evaluate((back) => back());
    await restore.dispose();
  };
}

/** A mask for the figures of an add-company form's list of boxes alone. Each line reads
 * `<name>: <free disk> GB … <companies> …` in one translated string, and the figures are real on a stack and
 * invented on the fake, so they differ in width and the words after the first figure move with them. The
 * mask is therefore a block of one fixed width laid from the first figure to the end of the line (the
 * name, its card and which one is chosen stay in the picture), drawn as an element of its own over the
 * page, which no layout reads and which React does not own. The figure is found after the first ": ",
 * since a box's name may hold digits. A line that wraps, or whose figures outrun the block, is a red:
 * the picture would then differ between the fake and the stack outside the mask. With `under`, for a form
 * that stands behind a window, the block is painted as part of the page and no mask is answered: a mask is
 * drawn over everything, the window too. Held by
 * ui/src/parts/NewClientBoxes.test.tsx ("C9: The form lists each box with its free disk and its
 * companies, the home box chosen"). Call it just before the picture; it replaces its own earlier blocks. */
export async function boxFigures(group: Locator, under = false): Promise<Locator[]> {
  await group.evaluate(
    (root, [attribute, painted]) => {
      root.ownerDocument.querySelectorAll(`[${attribute}]`).forEach((old) => old.remove());
      const doc = root.ownerDocument;
      const groupRight = root.getBoundingClientRect().right + doc.defaultView!.scrollX;
      // a box's line is its radio card's words (`ChoiceCard`: an element of role radio)
      const cards = Array.from(root.querySelectorAll('[role="radio"]'));
      if (cards.length === 0) throw new Error('no box line found to mask');
      for (const label of cards) {
        const walker = doc.createTreeWalker(label, NodeFilter.SHOW_TEXT);
        const text = walker.nextNode();
        const content = text?.textContent ?? '';
        const colon = content.indexOf(': ');
        const digit = colon < 0 ? -1 : content.slice(colon).search(/\d/);
        if (!text || digit < 0) continue; // a box that did not answer has no figure
        const range = doc.createRange();
        range.setStart(text, colon + digit);
        range.setEnd(text, content.length);
        const rects = Array.from(range.getClientRects());
        if (rects.length !== 1) throw new Error(`a box's line wraps: ${content}`);
        const rect = rects[0];
        const view = doc.defaultView!;
        const left = rect.left + view.scrollX;
        const width = Math.min(200, groupRight - left);
        if (rect.width > width) throw new Error(`a box's figures outrun the mask: ${content}`);
        const block = doc.createElement('div');
        block.setAttribute(attribute, '');
        block.style.cssText = `position:absolute;pointer-events:none;left:${left}px;top:${rect.top + view.scrollY}px;width:${width}px;height:${rect.height}px;${painted}`;
        doc.body.append(block);
      }
    },
    [FIGURES, under ? 'background:#f0f;z-index:1;' : ''] as const,
  );
  if (under) return [];
  return group.page().locator(`[${FIGURES}]`).all();
}
const FIGURES = 'data-walk-box-figures';

/** A line that says who did something and when (`{{name}}`, `{{time}}`, `{{day}}` in its words) gets one fixed stand-in text before its picture, whatever it held. The fake says its story's clock and a stack the real one, and a name or a time of one or two digits can wrap a line or not; a mask hides the words, not their length, so the box under it would differ from pass to pass and move what is below. The stand-in is the line's own words with fixed values, the same on every pass, and still matches the lookup that masks it. `templates` are the words the line can hold (a screen may show one of several). Call it just before the picture, after the line is read; it fails when no line is found. */
export async function steadyLine(lines: Locator, templates: string[]): Promise<void> {
  const parts = templates.map((template) => template.split(/\{\{\w+\}\}/));
  const steadied = await lines.evaluateAll(
    (elements, [all, words]) => {
      const fixed: Record<string, string> = {
        name: 'Nguyen Van An',
        time: '00:00',
        day: '00/00/0000',
      };
      const escape = (part: string) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      let count = 0;
      for (const element of elements) {
        const text = element.textContent ?? '';
        const at = all.findIndex((pieces) =>
          new RegExp(`^${pieces.map(escape).join('.+')}$`).test(text),
        );
        if (at < 0) continue;
        element.replaceChildren(
          words[at].replace(/\{\{(\w+)\}\}/g, (_, key: string) => fixed[key] ?? '0'),
        );
        count++;
      }
      return count;
    },
    [parts, templates] as [string[][], string[]],
  );
  expect(steadied, 'a line to steady is on the page').toBeGreaterThan(0);
}

/** A mask for the time stamps of a person's history (`data-testid="history-when"`, the time of day alone: the
 * day is the heading over the rows). The times are the run's own on a stack and one fixed time on the fake, so the
 * element's own box can be a digit wider or narrower from one to the other. The mask is therefore a block of one
 * fixed width laid from each stamp's left edge, drawn as an element of its own over the page, which no layout
 * reads. The width is measured from the stamp's own font: the widest digit in every place, `00:00` at its widest.
 * A stamp that wraps, that outruns the block or whose block leaves the page is a red. Call it just before the
 * picture; it replaces its own earlier blocks. */
export async function historyWhen(page: Page): Promise<Locator[]> {
  await page.getByTestId('history-when').evaluateAll((stamps, attribute) => {
    const doc = document;
    doc.querySelectorAll(`[${attribute}]`).forEach((old) => old.remove());
    const view = doc.defaultView!;
    const context = doc.createElement('canvas').getContext('2d')!;
    // The stamp's own box is laid at its widest first, in every one, so that a row drawn to the edge of its card
    // (a Vietnamese act's words and their object, beside the stamp) wraps or not the same on the fake's one fixed
    // time and on a run's own.
    const widths = stamps.map((stamp) => {
      const style = view.getComputedStyle(stamp);
      context.font = style.font;
      const wider = (a: string, b: string) =>
        context.measureText(a).width >= context.measureText(b).width ? a : b;
      const digit = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].reduce(wider);
      const longest = `${digit}${digit}:${digit}${digit}`;
      return Math.ceil(context.measureText(longest).width) + 1;
    });
    stamps.forEach((stamp, at) => {
      // The stamp is an inline span: a min-width reaches the row's layout only on a box of its own.
      (stamp as HTMLElement).style.cssText += `;display:inline-block;min-width:${widths[at]}px`;
    });
    for (const [at, stamp] of stamps.entries()) {
      const width = widths[at];
      const rects = Array.from(stamp.getClientRects());
      if (rects.length !== 1) throw new Error(`a time stamp wraps: ${stamp.textContent}`);
      const rect = rects[0];
      if (rect.width > width)
        throw new Error(`a time stamp outruns the mask: ${stamp.textContent}`);
      // A margin on every side, from whole pixels, so no anti-aliased glyph edge shows beside the block.
      const left = Math.floor(rect.left + view.scrollX) - 2;
      const top = Math.floor(rect.top + view.scrollY) - 1;
      const right = left + 2 + 1 + width + 2;
      const bottom = Math.ceil(rect.bottom + view.scrollY) + 1;
      if (right > doc.documentElement.scrollWidth) {
        throw new Error(`a time stamp's mask leaves the page: ${stamp.textContent}`);
      }
      const block = doc.createElement('div');
      block.setAttribute(attribute, '');
      block.style.cssText = `position:absolute;pointer-events:none;left:${left}px;top:${top}px;width:${right - left}px;height:${bottom - top}px;`;
      doc.body.append(block);
    }
  }, WHENS);
  return page.locator(`[${WHENS}]`).all();
}
const WHENS = 'data-walk-history-when';

/**
 * Chromium's virtual authenticator, added to this page alone through the DevTools protocol: an
 * internal one that keeps resident keys and verifies the user, so no browser dialog enters a
 * picture and the machine's own keychain is never touched. `verified(false)` makes it unable to
 * verify the user, as a device whose owner does not give a fingerprint, face or PIN; `stranger()`
 * puts a passkey on it that no operator here holds; `forget()` empties it.
 */
export async function virtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return {
    verified: (isUserVerified: boolean) =>
      cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified }),
    stranger: () =>
      cdp.send('WebAuthn.addCredential', {
        authenticatorId,
        credential: {
          credentialId: randomBytes(32).toString('base64'),
          isResidentCredential: true,
          rpId: 'localhost',
          privateKey: generateKeyPairSync('ec', { namedCurve: 'P-256' })
            .privateKey.export({ type: 'pkcs8', format: 'der' })
            .toString('base64'),
          userHandle: randomBytes(16).toString('base64'),
          signCount: 0,
        },
      }),
    /** Puts on the authenticator a passkey the stack handed over (`CREDO_OPERATOR_PASSKEY`, the first
     * of the data set's operator): the credential's id and user handle in base64url, its private key
     * as PKCS8 in base64. The BFF holds its public half, so a ceremony it answers is a real one. */
    hold: (passkey: { id: string; privateKey: string; userHandle: string }) =>
      cdp.send('WebAuthn.addCredential', {
        authenticatorId,
        credential: {
          credentialId: Buffer.from(passkey.id, 'base64url').toString('base64'),
          isResidentCredential: true,
          rpId: 'localhost',
          privateKey: passkey.privateKey,
          userHandle: Buffer.from(passkey.userHandle, 'base64url').toString('base64'),
          signCount: 0,
        },
      }),
    forget: () => cdp.send('WebAuthn.clearCredentials', { authenticatorId }),
  };
}

/** The operator's own handle, as the console keeps it on the device. */
export const readOperatorHandle = (page: Page) =>
  page.evaluate(() => localStorage.getItem('credo.operator'));

/**
 * Opens an address that may hold a one-time token (a join link's fragment). A failed opening says
 * so and not where: Playwright's own error names the address, and the log is read by others.
 */
export async function gotoQuietly(page: Page, address: string) {
  try {
    await page.goto(address);
  } catch {
    throw new Error(
      'the page did not open (the address is left out of the log, it may hold a token)',
    );
  }
}

/**
 * Waits for the page to stand on `path`, matched on the pathname alone: `toHaveURL` prints the
 * address it received, and after a failed join that is the link with its token.
 */
export async function reachedPath(page: Page, path: string) {
  await expect
    .poll(() => new URL(page.url()).pathname, {
      message: `the page did not reach ${path}`,
    })
    .toBe(path);
}

/** Waits until a list of the deliveries is read whole: the line over it (`MadeDays`) says how far it is read until every one of the last 90 days is held, and a whole list draws no line but a hidden mark. A picture of such a list is taken after it, since until then the list is drawn short and says so. */
export async function allDaysRead(page: Page, nothing?: string): Promise<void> {
  const whole = page.locator('[data-made-days="whole"]');
  // A home with nothing to show draws no mark: it says "nothing to do" (`words.home.nothing`, passed as `nothing`) only once every block has read all its days and found none (the home reports each block empty only when its days are whole).
  const said = nothing === undefined ? whole : whole.or(page.getByText(nothing, { exact: true }));
  await expect(said.first()).toBeAttached();
}

/** The delivery requests made on a day (the day their ids say, not the day they are for), each with its version, as the copy answers them to whoever is signed in. */
export async function deliveriesOf(
  page: Page,
  headers: Record<string, string>,
  day: string,
): Promise<StoredDeliveries> {
  const reply = await page.request.get(copyRoute(dayCopy('deliveries', day)), { headers });
  expect(reply.ok(), 'the day’s deliveries are read').toBe(true);
  return ((await reply.json()) as { data: StoredDeliveries }).data;
}

/** A day's orders, each with its version, as `deliveriesOf` reads a day's requests. */
export async function ordersOf(
  page: Page,
  headers: Record<string, string>,
  day: string,
): Promise<StoredOrders['records']> {
  const reply = await page.request.get(copyRoute(dayCopy('orders', day)), { headers });
  expect(reply.ok(), 'the day’s orders are read').toBe(true);
  return ((await reply.json()) as { data: StoredOrders }).data.records;
}

/** The company's setup and people, read in the staff's copy as the app reads them, for whoever the
 * `headers` sign in: where a walk learns a person's minted id and version. */
export async function staffOf(page: Page, headers: Record<string, string>): Promise<StaffCopyData> {
  const reply = await page.request.get('/api/copies/staff', { headers });
  expect(reply.ok(), 'the staff copy is read').toBe(true);
  return ((await reply.json()) as { data: StaffCopyData }).data;
}
