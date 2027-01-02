import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { COLOUR_SLOTS, CREDO_COLOUR } from '@credo/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { choose } from '../../tests/choose';
import { openApp } from '../../tests/open';
import { atWidth } from '../../tests/width';
import { shownDay } from '../day';
import { DICTIONARIES, LANGUAGE_NAMES } from '../i18n';
import { ENTRIES, KIND_OF_PAGE } from './entries';
import { followedWords, heldWords } from './Charter';
import { GUIDELINE } from './guideline';
import { onBrand, onWhite, beforeOf, type Surface } from './onBrand';
import {
  HEADER_WASHES,
  ICON_SIZES,
  PHONE_ICON_SIZES,
  MENU_WASHES,
  ON_BRAND,
  RADII,
  ROLES,
  SIZES,
  SPACING,
  TOKENS,
  TONES,
  TYPE,
  WIDTHS,
} from './tokens';
import { credoVariables } from './cssVariables';
import { PALETTES } from './palettes';
import { themeOf } from './appTheme';
import { contrast, tenOf } from './brandPalette';
import { SAMPLES } from './samples';
import { dayOf, timeOf } from '../day';
import { marksOf, priceOf } from '../number';
import {
  PARTS,
  BASE,
  user,
  open,
  list,
  part,
  bar,
  barIn,
  about,
  stateNames,
  framed,
  drawn,
} from '../../tests/gallery';

// The side list remembers its folds in the browser: none carries over to the next test.
afterEach(() => {
  window.localStorage.removeItem('credo-gallery-folds');
});

describe('Gallery', () => {
  it('Menus draws the language menu and the person menu, each opened by a press', async () => {
    open(`${BASE}/foundations/menus`);

    expect(stateNames()).toEqual(['Language menu', 'Person menu']);
    const { vi: words } = DICTIONARIES;
    const language = within(part().getByRole('figure', { name: 'Language menu' }));
    expect(language.queryByRole('menuitem')).toBeNull();
    await user.click(language.getByRole('button', { name: 'VI' }));
    const picks = language.getAllByRole('menuitem');
    expect(picks.map((item) => item.textContent)).toEqual([LANGUAGE_NAMES.en, LANGUAGE_NAMES.vi]);
    expect(picks.map((item) => item.getAttribute('aria-current'))).toEqual(['false', 'true']);
    expect(language.getByText(words.user.language, { selector: 'div' })).toBeDefined();

    const person = within(part().getByRole('figure', { name: 'Person menu' }));
    expect(person.queryByRole('menuitem')).toBeNull();
    await user.click(person.getByRole('button', { name: SAMPLES.vi.person }));
    expect(person.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.password,
      words.user.passkey,
      words.user.signOut,
    ]);
  });

  it('Photos and codes draws the photo and its choose button, the proof, the logo and the QR code', () => {
    open(`${BASE}/foundations/photos-and-codes`);

    expect(stateNames()).toEqual([
      'A person’s photo',
      'A delivery’s proof',
      'A delivery’s proof, sent from a file',
      'A company’s logo',
      'The sign-in QR code',
    ]);
    const { vi: words } = DICTIONARIES;
    const person = within(part().getByRole('figure', { name: 'A person’s photo' }));
    // The picture as it will be kept: the large picture and the circle, both named by the person.
    const kept = person.getAllByRole('img', { name: SAMPLES.vi.person });
    expect(kept).toHaveLength(2);
    expect(kept[0].getAttribute('src')).toContain('data:image/svg+xml');
    expect(person.getByRole('group', { name: words.person.photoLarge })).toBeDefined();
    expect(person.getByRole('group', { name: words.person.photoSmall })).toBeDefined();
    expect(person.getByRole('button', { name: words.person.photoChoose })).toBeDefined();
    const proof = within(part().getByRole('figure', { name: 'A delivery’s proof' }));
    expect(proof.getByRole('heading', { level: 3, name: words.orders.proofTitle })).toBeDefined();
    expect(proof.getByRole('img', { name: words.orders.proofAlt })).toBeDefined();
    // who took it and when, in one muted line under the picture
    expect(
      proof.getByText(
        words.orders.proofTaken
          .replace('{{name}}', SAMPLES.vi.people[0].name)
          .replace('{{time}}', '10:42')
          .replace('{{day}}', shownDay('2026-12-16', 'vi')),
      ),
    ).toBeDefined();
    // the same picture from a file says so, by the other line
    const sent = within(
      part().getByRole('figure', { name: 'A delivery’s proof, sent from a file' }),
    );
    expect(
      sent.getByText(
        words.orders.proofTakenFile
          .replace('{{name}}', SAMPLES.vi.people[0].name)
          .replace('{{time}}', '10:42')
          .replace('{{day}}', shownDay('2026-12-16', 'vi')),
      ),
    ).toBeDefined();
    const logo = within(part().getByRole('figure', { name: 'A company’s logo' }));
    expect(logo.getByRole('button', { name: words.settings.logoChoose })).toBeDefined();
    expect(
      part()
        .getByRole('figure', { name: 'A company’s logo' })
        .querySelector('img')
        ?.getAttribute('alt'),
    ).toBe('');
    const code = within(part().getByRole('figure', { name: 'The sign-in QR code' }));
    expect(code.getByRole('img', { name: words.person.qrImage })).toBeDefined();
  });

  it('the gallery draws the card’s QR button, the scan page’s seven views in the dictionary’s words', () => {
    window.localStorage.clear();
    const { vi: words } = DICTIONARIES;
    // 1. The card: "Use a QR code" under the same "or" as the passkey button.
    const card = open(`${BASE}/organisms/door-card`);
    const view = (name: string) => within(part().getByRole('figure', { name }));
    expect(view('Sign-in').getByRole('button', { name: words.qrScan.button })).toBeDefined();
    // 2. The scan page: the first view's two choices, then each state's own words.
    const first = view('Login link');
    expect(first.getByRole('heading', { name: words.qrScan.title })).toBeDefined();
    expect(first.getByRole('button', { name: words.qrScan.scan })).toBeDefined();
    expect(first.getByRole('button', { name: words.qrScan.byHand })).toBeDefined();
    const camera = view('The camera');
    expect(camera.getByText(words.qrScan.choose)).toBeDefined();
    expect(camera.queryByRole('button', { name: words.qrScan.scan })).toBeNull();
    expect(view('A picture').getByRole('button', { name: words.qrScan.choose })).toBeDefined();
    const paste = view('Paste the link');
    expect(paste.getByRole('textbox', { name: words.qrScan.paste })).toBeDefined();
    expect(paste.getByRole('button', { name: words.auth.submit })).toBeDefined();
    expect(view('Signed in').getByText(words.qrScan.signedIn)).toBeDefined();
    const refused = view('A code refused');
    expect(refused.getByRole('heading', { name: words.qrSignIn.refusedTitle })).toBeDefined();
    expect(refused.getByText(words.qrSignIn.refusedText)).toBeDefined();
    expect(refused.getByRole('link', { name: words.qrSignIn.password })).toBeDefined();
    const none = view('No camera');
    expect(none.getByText(words.qrScan.noCamera)).toBeDefined();
    expect(none.getByRole('button', { name: words.qrScan.choose })).toBeDefined();
    expect(none.getByRole('textbox', { name: words.qrScan.paste })).toBeDefined();
    card.unmount();
  });

  it('Links draws a name link in a row, a phone link and a link in a sentence', () => {
    open(`${BASE}/foundations/links`);

    expect(stateNames()).toEqual(['A name link in a row', 'A phone link', 'A link in a sentence']);
    const { vi: words } = DICTIONARIES;
    const name = within(part().getByRole('figure', { name: 'A name link in a row' }));
    expect(name.getByRole('link', { name: SAMPLES.vi.person }).getAttribute('href')).toBe(
      '/staff/1',
    );
    const phone = within(part().getByRole('figure', { name: 'A phone link' }));
    const call = phone.getByRole('link', {
      name: words.phone.call.replace('{{phone}}', SAMPLES.vi.phone),
    });
    expect(call.getAttribute('href')).toBe(`tel:${SAMPLES.vi.phone.replace(/\s/g, '')}`);
    const sentence = within(part().getByRole('figure', { name: 'A link in a sentence' }));
    expect(sentence.getByText(words.orders.fromOrder, { exact: false })).toBeDefined();
    expect(sentence.getByRole('link', { name: 'DH-261216-001' }).getAttribute('href')).toBe(
      '/orders/O2026112201M9W6D68DB8P0CTFC188J9J76',
    );
  });

  describe('the dialog', () => {
    const { vi: words } = DICTIONARIES;
    const state = (name: string) => within(part().getByRole('figure', { name }));
    const press = async (name: string) => {
      open(`${BASE}/organisms/dialog`);
      expect(state(name).queryByRole('dialog')).toBeNull();
      await user.click(state(name).getByRole('button', { name }));
      return within(await state(name).findByRole('dialog'));
    };

    it('is drawn at each state its contract names, in the order it names them', () => {
      open(`${BASE}/organisms/dialog`);
      expect(stateNames()).toEqual([
        'A form',
        'A form with a fold',
        'A made value shown once',
        'As a bottom sheet',
        'A confirm',
        'A refusal',
        'A main in a colour',
        'On a phone',
        'A count of goods',
        'A shortage’s answers',
      ]);
      expect(about().getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
    });

    it('draws the phone’s plates in a frame as wide as a phone', () => {
      open(`${BASE}/organisms/dialog`);
      expect(part().getByTitle('On a phone, at the phone’s width')).toBeDefined();
      expect(part().getByTitle('As a bottom sheet, at the phone’s width')).toBeDefined();
    });

    it('a count of goods and a shortage’s answers open on a press and close', async () => {
      for (const name of ['A count of goods', 'A shortage’s answers']) {
        const dialog = await press(name);
        await user.click(dialog.getByRole('button', { name: words.parts.close }));
        await waitFor(() => expect(state(name).queryByRole('dialog')).toBeNull());
        cleanup();
      }
    });

    it('a form opens on a press and closes on its main act', async () => {
      const form = await press('A form');
      expect(
        form.getByRole('heading', { name: new RegExp(words.person.emailTitle) }),
      ).toBeDefined();
      expect(form.getByLabelText(words.person.emailNew)).toBeDefined();
      expect(form.getByRole('button', { name: words.parts.cancel })).toBeDefined();
      await user.click(form.getByRole('button', { name: words.parts.save }));
      await waitFor(() => expect(state('A form').queryByRole('dialog')).toBeNull());
    });

    it('a form with a fold shows its further field on a press of the fold and closes on Escape', async () => {
      const folded = await press('A form with a fold');
      expect(folded.getByRole('heading', { name: words.addPerson.title })).toBeDefined();
      expect(folded.getByLabelText(new RegExp(`^${words.addPerson.name}`))).toBeDefined();
      const fold = folded.getByRole('button', { name: new RegExp(words.addPerson.more) });
      expect(fold.getAttribute('aria-expanded')).toBe('false');
      expect(folded.queryByRole('textbox', { name: words.addPerson.shortName })).toBeNull();
      await user.click(fold);
      expect(await folded.findByRole('textbox', { name: words.addPerson.shortName })).toBeDefined();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(state('A form with a fold').queryByRole('dialog')).toBeNull());
    });

    it('a made value is shown once and the dialog closes on Done', async () => {
      const made = await press('A made value shown once');
      expect(made.getByLabelText(words.person.passwordShown)).toBeDefined();
      expect(made.getByText(words.person.passwordOnce)).toBeDefined();
      await user.click(made.getByRole('button', { name: words.parts.done }));
      await waitFor(() =>
        expect(state('A made value shown once').queryByRole('dialog')).toBeNull(),
      );
    });

    it('a confirm lists what it asks and closes on Cancel', async () => {
      const confirm = await press('A confirm');
      expect(confirm.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        words.person.switchOffSignOut.replace('{{name}}', SAMPLES.vi.shortName),
      ]);
      expect(confirm.getByRole('button', { name: words.person.switchOffConfirm })).toBeDefined();
      await user.click(confirm.getByRole('button', { name: words.parts.cancel }));
      await waitFor(() => expect(state('A confirm').queryByRole('dialog')).toBeNull());
    });

    it('a refusal says its sentence as an alert and closes on Escape', async () => {
      const refused = await press('A refusal');
      expect(refused.getByRole('alert').textContent).toBe(words.person.emailFailed);
      await user.keyboard('{Escape}');
      await waitFor(() => expect(state('A refusal').queryByRole('dialog')).toBeNull());
    });
  });

  it('the check list draws none, some and all of its rules met', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/atoms/check-list`);
    expect(stateNames()).toEqual(['None met', 'Some met', 'All met']);
    const met = (name: string) =>
      within(part().getByRole('figure', { name }))
        .getAllByRole('listitem')
        .map((item) => item.getAttribute('data-met'));
    expect(met('None met')).toEqual(['false', 'false', 'false', 'false', 'false']);
    expect(met('Some met')).toEqual(['true', 'true', 'true', 'false', 'false']);
    expect(met('All met')).toEqual(['true', 'true', 'true', 'true', 'true']);
    expect(part().getAllByText(words.person.passwordRules.special)).toHaveLength(3);
  });

  it('the act menu opens on a press and lists its acts, the danger one last, and a press of an act closes it', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/atoms/action-menu`);
    expect(stateNames()).toEqual(['Plain acts', 'With a danger']);
    const plain = within(part().getByRole('figure', { name: 'Plain acts' }));
    await user.click(plain.getByRole('button', { name: words.person.moreActs }));
    expect(plain.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.person.emailChange,
      words.person.openPassword,
    ]);
    const danger = within(part().getByRole('figure', { name: 'With a danger' }));
    await user.click(danger.getByRole('button', { name: words.person.moreActs }));
    expect(danger.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.person.emailChange,
      words.person.switchOff,
    ]);
    await user.click(danger.getByRole('menuitem', { name: words.person.switchOff }));
    expect(danger.queryByRole('menuitem')).toBeNull();
  });

  it('the page tabs draw the person’s four tabs and a press moves the selection', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/page-tabs`);
    expect(stateNames()).toEqual([
      'First open',
      'With counts',
      'Another open',
      'On a phone',
      'Four long tabs, on a phone',
      'Tallies, on a phone',
    ]);
    const first = within(part().getByRole('figure', { name: 'First open' }));
    expect(first.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      words.person.tab.profile,
      words.person.tab.signIn,
      words.person.tab.permissions,
      words.person.tab.history,
    ]);
    expect(first.getByRole('tab', { name: words.person.tab.profile }).ariaSelected).toBe('true');
    const counted = within(part().getByRole('figure', { name: 'With counts' }));
    expect(counted.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      `${words.person.tab.profile}3`,
      `${words.person.tab.signIn}0`,
      `${words.person.tab.permissions}12`,
      `${words.person.tab.history}5`,
    ]);
    const later = within(part().getByRole('figure', { name: 'Another open' }));
    expect(later.getByRole('tab', { name: words.person.tab.history }).ariaSelected).toBe('true');
    await user.click(later.getByRole('tab', { name: words.person.tab.signIn }));
    expect(later.getByRole('tab', { name: words.person.tab.signIn }).ariaSelected).toBe('true');
    const frame = part().getByTitle<HTMLIFrameElement>(
      'Four long tabs, on a phone, at the phone’s width',
    );
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    const long = within(frame.contentDocument!.body);
    expect(long.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Chờ lấy hàng · 1',
      'Đang giao · 0',
      'Đã giao · 5',
      'Chờ khách xác nhận lại địa chỉ giao · 1',
    ]);
    await user.click(long.getByRole('tab', { name: 'Đã giao · 5' }));
    expect(long.getByRole('tab', { name: 'Đã giao · 5' }).ariaSelected).toBe('true');
  });

  it('the save bar says its changes, and a problem says its refusal and disables Save', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/save-bar`);
    expect(stateNames()).toEqual(['Changes', 'Changes, not counted', 'A problem']);
    const changes = barIn('Changes');
    expect(changes.getByTestId('save-bar').textContent).toContain(
      words.settings.dirtyMany.replace('{{count}}', '2'),
    );
    expect(changes.getByTestId('save-bar').textContent).not.toContain(words.person.phone);
    // the uncounted bar says the words in place of the number
    const uncounted = barIn('Changes, not counted').getByTestId('save-bar').textContent;
    expect(uncounted).toContain(words.settings.dirtyAny);
    expect(uncounted).not.toContain('2');
    const problem = barIn('A problem');
    expect(problem.getByText(words.fields.invalidDate)).toBeDefined();
    expect(
      problem.getByRole('button', { name: words.settings.save }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('the page header draws the person’s name and edit act', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/page-header`);
    const person = within(part().getByRole('figure', { name: 'A person' }));
    expect(person.getByRole('heading', { level: 2, name: SAMPLES.vi.person })).toBeDefined();
    expect(person.getByText(words.person.edit)).toBeDefined();
  });

  it('the detail field draws a value, none, and a mark with its count', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/molecules/detail-field`);
    expect(stateNames()).toEqual([
      'With a value, and with none',
      'With a mark',
      'On a phone',
      'With its own act',
      'With its own act, on a phone',
      'With a pencil',
      'With a pencil, on a phone',
    ]);
    const mark = within(part().getByRole('figure', { name: 'With a mark' }));
    expect(mark.getByText(words.person.licenceLeft.replace('{{count}}', '78'))).toBeDefined();
  });

  it('the record list draws a table, rows, a phone’s plain rows and plain titles, each at its width, in the picked language', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/record-list`);
    expect(stateNames()).toEqual([
      'A table',
      'Rows',
      'Phone rows',
      'Plain titles',
      'Names as links',
    ]);
    const table = framed('A table, at the PC’s width', 'wide');
    expect(table.getAllByRole('columnheader')).toHaveLength(5);
    const rows = framed('Rows, at the tablet’s width', 'rows');
    expect(rows.getAllByTestId('record')).toHaveLength(3);
    const phone = framed('Phone rows, at the phone’s width', 'phone');
    expect(phone.queryAllByTestId('record')).toHaveLength(0);
    expect(phone.getAllByRole('link', { name: words.staff.call })).toHaveLength(3);
    // The phone's rows: the department in words, and no placeholder where the position is set.
    expect(phone.getAllByText(SAMPLES.vi.departmentValue)).toHaveLength(3);
    expect(phone.queryByText(words.staff.noPosition)).toBeNull();
    // Names as links: each name is a link to its record's page, and no record has an act, so no "⋯" and no acts column.
    const links = framed('Names as links, at the tablet’s width', 'rows');
    expect(links.getAllByTestId('record')).toHaveLength(3);
    expect(
      links.getByRole('link', { name: SAMPLES.vi.people[0].name }).getAttribute('href'),
    ).toMatch(/#1$/);
    expect(links.queryByRole('button', { name: words.person.moreActs })).toBeNull();
  });

  it('the sheet draws closed, opens from the right at the PC’s width on a press and closes on each of its acts', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/sheet`);
    expect(stateNames()).toEqual(['From the right', 'Bottom sheet', 'A text section, no act']);
    const right = framed('From the right, at the PC’s width', 'wide');
    expect(right.queryByRole('dialog')).toBeNull();
    fireEvent.click(right.getByRole('button', { name: words.staff.viewQuick }));
    const drawer = within(right.getByRole('dialog', { name: SAMPLES.vi.person }));
    expect(drawer.getByText(words.staff.sectionContact)).toBeDefined();
    expect(drawer.getByRole('link', { name: words.staff.call }).getAttribute('href')).toMatch(
      /^tel:/,
    );
    fireEvent.click(drawer.getByRole('button', { name: words.person.edit }));
    await waitFor(() => expect(right.queryByRole('dialog')).toBeNull());
    fireEvent.click(right.getByRole('button', { name: words.staff.viewQuick }));
    fireEvent.click(right.getByRole('button', { name: words.staff.openFull }));
    await waitFor(() => expect(right.queryByRole('dialog')).toBeNull());
    fireEvent.click(right.getByRole('button', { name: words.staff.viewQuick }));
    fireEvent.click(right.getByRole('button', { name: words.person.openQr }));
    await waitFor(() => expect(right.queryByRole('dialog')).toBeNull());
  });

  it('the sheet’s text state opens with a section of fields and two of text, and no row of acts', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/sheet`);
    const text = framed('A text section, no act, at the PC’s width', 'wide');
    fireEvent.click(text.getByRole('button', { name: words.staff.viewQuick }));
    const drawer = within(text.getByRole('dialog', { name: SAMPLES.vi.person }));
    expect(
      drawer.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      words.lists.customers.contacts,
      words.lists.customers.address,
      words.lists.customers.note,
    ]);
    expect(drawer.getByText(SAMPLES.vi.shopAddress)).toBeDefined();
    expect(drawer.queryByRole('button', { name: words.person.edit })).toBeNull();
    fireEvent.click(drawer.getByRole('button', { name: words.staff.openFull }));
  });

  it('the sheet opens as a bottom sheet at the phone’s width on a press', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/sheet`);
    const bottom = framed('Bottom sheet, at the phone’s width', 'phone');
    fireEvent.click(bottom.getByRole('button', { name: words.staff.viewQuick }));
    expect(bottom.getByRole('dialog', { name: SAMPLES.vi.person })).toBeDefined();
  });

  it('the status switch draws working ticked and left unticked, and a press turns the working one off', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/atoms/status-switch`);
    expect(stateNames()).toEqual(['Working', 'Left']);
    const working = within(part().getByRole('figure', { name: 'Working' }));
    expect(working.getByRole<HTMLInputElement>('switch').checked).toBe(true);
    // working is the normal state and is not said; the locked one is
    expect(working.queryByText(words.staff.chipActive)).toBeNull();
    expect(working.queryByText(words.staff.chipInactive)).toBeNull();
    fireEvent.click(working.getByRole('switch'));
    expect(working.getByRole<HTMLInputElement>('switch').checked).toBe(false);
    expect(working.getByText(words.staff.chipInactive)).toBeDefined();
    const left = within(part().getByRole('figure', { name: 'Left' }));
    expect(left.getByRole<HTMLInputElement>('switch').checked).toBe(false);
  });

  it('the icon action draws an act, a call, a main act and a title row’s add, each with its own look and address', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/atoms/icon-action`);
    expect(stateNames()).toEqual([
      'An act',
      'A call',
      'A held act',
      'A busy act',
      'A main act',
      'A title row’s add',
    ]);
    expect(
      within(part().getByRole('figure', { name: 'A held act' }))
        .getByRole('button', { name: words.staff.call })
        .hasAttribute('disabled'),
    ).toBe(true);
    expect(
      within(part().getByRole('figure', { name: 'An act' })).getByRole('button', {
        name: words.person.openQr,
      }),
    ).toBeDefined();
    expect(
      within(part().getByRole('figure', { name: 'A call' }))
        .getByRole('link', { name: words.staff.call })
        .getAttribute('href'),
    ).toBe('tel:0901234567');
    const main = within(part().getByRole('figure', { name: 'A main act' })).getByRole('button', {
      name: words.operator.approve,
    });
    expect(main.getAttribute('data-variant')).toBe('filled');
    const add = within(part().getByRole('figure', { name: 'A title row’s add' })).getByRole(
      'link',
      {
        name: words.staff.add,
      },
    );
    expect(add.getAttribute('href')).toBe('/staff/new');
    expect(add.getAttribute('data-variant')).toBe('subtle');
  });

  it('the filter bar draws the columns’ button at its end at a PC’s width', () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/molecules/filter-bar`);
    const bar = framed('With columns, at the PC’s width', 'wide');
    expect(bar.getByRole('button', { name: words.column.pickName })).toBeDefined();
  });

  it('the column choice ticks and puts a tick back to default', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/molecules/column-choice`);
    expect(stateNames()).toEqual(['The button', 'Back to default']);
    const inFrame = userEvent.setup({
      delay: null,
      document: part().getByTitle<HTMLIFrameElement>('Back to default, at the PC’s width')
        .contentDocument!,
    });
    const choice = framed('Back to default, at the PC’s width', 'wide');
    await inFrame.click(choice.getByRole('button', { name: words.column.pickName }));
    const email = await choice.findByRole('checkbox', { name: words.person.emailTitle });
    expect((email as HTMLInputElement).checked).toBe(true);
    await inFrame.click(choice.getByRole('button', { name: words.column.pickReset }));
    expect(
      choice.getByRole<HTMLInputElement>('checkbox', { name: words.person.emailTitle }).checked,
    ).toBe(false);
    expect(choice.queryByRole('button', { name: words.column.pickReset })).toBeNull();
    await inFrame.click(choice.getByRole('checkbox', { name: words.person.note }));
    expect(choice.getByRole('button', { name: words.column.pickReset })).toBeDefined();
  });

  it('the column menu’s formula refuses a word and applies a rule, each said under its box', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/molecules/column-menu`);
    expect(stateNames()).toEqual(['Sort', 'Values', 'Formula']);
    const menu = framed('Formula, at the PC’s width', 'wide');
    // The plate is in a frame: a person's pointer is set up over the frame's own document.
    const inFrame = userEvent.setup({
      delay: null,
      document: part().getByTitle<HTMLIFrameElement>('Formula, at the PC’s width').contentDocument!,
    });
    const column = 'Ngày ký hợp đồng';
    await inFrame.click(
      menu.getByRole('button', { name: words.column.filterBy.replace('{{column}}', column) }),
    );
    await inFrame.type(menu.getByRole('textbox', { name: words.column.formula }), 'soon');
    await inFrame.click(menu.getByRole('button', { name: words.column.apply }));
    expect(menu.getByText(words.column.formulaInvalid)).toBeDefined();
    await inFrame.clear(menu.getByRole('textbox', { name: words.column.formula }));
    await inFrame.type(menu.getByRole('textbox', { name: words.column.formula }), '>=01/01/2025');
    await inFrame.click(menu.getByRole('button', { name: words.column.apply }));
    expect(
      await menu.findByRole('button', {
        name: words.column.filterByOn.replace('{{column}}', column),
      }),
    ).toBeDefined();
  });

  it('the filter bar is drawn at a tablet’s width at each state its contract names, its filters change and its popover opens from “More”', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/molecules/filter-bar`);
    expect(stateNames()).toEqual([
      'Popover',
      'Many filters',
      'With columns',
      'Statuses counted',
      'More with ranges',
      'The link',
    ]);
    const frame = part().getByTitle<HTMLIFrameElement>('Many filters, at the tablet’s width');
    atWidth('rows');
    act(() => {
      fireEvent.load(frame);
    });
    const bar = within(frame.contentDocument!.body);
    await user.type(bar.getByRole('textbox', { name: words.staff.search }), 'lan');
    await choose(
      user,
      bar.getByRole('combobox', { name: words.staff.status }),
      words.staff.statusActive,
    );
    // the position is set in the sample, so the clear button is drawn and the department gives it its room: the badge counts the position, and the popover holds the department, the position and the contract type
    expect(bar.getByRole('button', { name: words.staff.filtersClear })).toBeDefined();
    await user.click(
      bar.getByRole('button', {
        name: `${words.staff.filterMore} (${words.staff.filterMoreSet.replace('{{count}}', '1')})`,
      }),
    );
    const popover = within(await bar.findByRole('dialog'));
    await choose(
      user,
      popover.getByRole('combobox', { name: words.staff.filterDepartment }),
      SAMPLES.vi.departmentValue,
    );
    await choose(user, popover.getByRole('combobox', { name: 'Loại hợp đồng' }), 'Chính thức');
    expect(popover.getAllByText('Chính thức').length).toBeGreaterThan(0);
    await choose(
      user,
      popover.getByRole('combobox', { name: words.staff.filterPosition }),
      'Quản lý',
    );
    // the sample is narrowed, so its clear button unsets what it holds and then is not drawn
    await user.keyboard('{Escape}');
    await user.click(bar.getByRole('button', { name: words.staff.filtersClear }));
    expect(bar.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();
  });

  describe('the phone’s parts', () => {
    const { vi: words } = DICTIONARIES;
    const onPhone = (title: string) => {
      const frame = part().getByTitle<HTMLIFrameElement>(title);
      atWidth('phone');
      act(() => {
        fireEvent.load(frame);
      });
      return within(frame.contentDocument!.body);
    };

    it('the title row draws a list’s title with its add, and a title with a way back and its act', () => {
      open(`${BASE}/molecules/title-row`);
      expect(stateNames()).toEqual([
        'A list’s title',
        'With a way back',
        'A long parent’s name',
        'A long title under the way back',
      ]);
      const title = onPhone('A list’s title, at the phone’s width');
      expect(
        title.getByRole('heading', { level: 2, name: words.staff.title }).getAttribute('style'),
      ).toContain('--title-fz: 1.625rem');
      expect(title.getByRole('link', { name: words.staff.add }).getAttribute('href')).toBe(
        '/staff/new',
      );
      const back = onPhone('With a way back, at the phone’s width');
      expect(back.getByRole('link', { name: words.staff.back })).toBeDefined();
      expect(back.getByRole('button', { name: words.person.edit })).toBeDefined();
      const long = onPhone('A long parent’s name, at the phone’s width');
      expect(long.getByRole('link', { name: words.staff.back }).textContent).toBe(
        SAMPLES.vi.longShop,
      );
      const under = onPhone('A long title under the way back, at the phone’s width');
      expect(under.getByRole('heading', { level: 2 }).textContent).toBe(SAMPLES.vi.longShop);
      expect(under.getByRole('link', { name: words.staff.back }).textContent).toBe(
        words.staff.title,
      );
    });

    it('the list title row draws its title and "+", the title alone and the way back', () => {
      open(`${BASE}/organisms/list-title-row`);
      expect(stateNames()).toEqual(['Title and add', 'Title alone', 'With a way back']);
      const plain = onPhone('Title and add, at the phone’s width');
      expect(
        plain.getByRole('heading', { level: 2, name: words.staff.title }).getAttribute('style'),
      ).toContain('--title-fz: 1.625rem');
      expect(plain.getByRole('link', { name: words.staff.add })).toBeDefined();
      expect(
        onPhone('Title alone, at the phone’s width').queryByRole('link', {
          name: words.staff.add,
        }),
      ).toBeNull();
    });

    it('the search row draws the box alone, and the box with a button at its end', () => {
      open(`${BASE}/atoms/search-row`);
      expect(stateNames()).toEqual(['Box alone', 'With its end']);
      const alone = onPhone('Box alone, at the phone’s width');
      fireEvent.change(alone.getByRole('textbox', { name: words.staff.search }), {
        target: { value: 'an' },
      });
      expect(alone.getByRole<HTMLInputElement>('textbox').value).toBe('an');
      expect(alone.queryByRole('button', { name: words.staff.filterButton })).toBeNull();
      const ended = onPhone('With its end, at the phone’s width');
      expect(ended.getByRole('button', { name: words.staff.filterButton })).toBeDefined();
    });

    it('the filter drawer draws its button beside the search box, opens on a press and applies a draft', async () => {
      open(`${BASE}/organisms/filter-drawer`);
      expect(stateNames()).toEqual(['Bare', 'Set', 'A select section', 'A range section']);
      const unset = onPhone('Bare, at the phone’s width');
      expect(unset.getByRole('textbox', { name: words.staff.search })).toBeDefined();
      expect(unset.getByRole('button', { name: words.staff.filterButton })).toBeDefined();
      const set = onPhone('Set, at the phone’s width');
      expect(
        set.getByRole('button', { name: new RegExp(`${words.staff.filterButton}.*\\d`) }),
      ).toBeDefined();
      fireEvent.click(unset.getByRole('button', { name: words.staff.filterButton }));
      const drawer = within(unset.getByRole('dialog', { name: words.staff.filterDrawerTitle }));
      // the count follows the draft: the locked side is one person, a department two
      fireEvent.click(drawer.getAllByRole('radio')[1]);
      expect(drawer.getByRole('button', { name: /^(Show|Xem) 2/ })).toBeDefined();
      fireEvent.click(drawer.getAllByRole('radio').at(-1)!);
      expect(drawer.getByRole('button', { name: /^(Show|Xem) 1/ })).toBeDefined();
      fireEvent.click(drawer.getAllByRole('radio')[1]);
      fireEvent.click(drawer.getByRole('button', { name: /^(Show|Xem)/ }));
      await waitFor(() => expect(unset.queryByRole('dialog')).toBeNull());
      expect(
        unset.getByRole('button', { name: new RegExp(`${words.staff.filterButton}.*\\d`) }),
      ).toBeDefined();
    });

    it('the text-size choice draws its sizes and a press chooses one', () => {
      open(`${BASE}/atoms/text-size-choice`);
      expect(stateNames()).toEqual(['Three sizes']);
      const row = onPhone('Three sizes, at the phone’s width');
      fireEvent.click(row.getByRole('radio', { name: DICTIONARIES.vi.user.textSizes.larger }));
      expect(
        row.getByRole<HTMLInputElement>('radio', { name: DICTIONARIES.vi.user.textSizes.larger })
          .checked,
      ).toBe(true);
    });

    it('the picker sheet opens on a press, a choice closes it and the chip says the choice', async () => {
      open(`${BASE}/organisms/picker-sheet`);
      expect(stateNames()).toEqual(['A choice made']);
      const picker = onPhone('A choice made, at the phone’s width');
      expect(picker.queryByRole('dialog')).toBeNull();
      fireEvent.click(picker.getByRole('button', { name: words.staff.filterDepartment }));
      const sheet = within(picker.getByRole('dialog', { name: words.staff.filterDepartment }));
      fireEvent.click(sheet.getByRole('radio', { name: words.staff.noDepartment }));
      await waitFor(() => expect(picker.queryByRole('dialog')).toBeNull());
      fireEvent.click(picker.getByRole('button', { name: words.staff.noDepartment }));
      fireEvent.click(picker.getByRole('button', { name: words.parts.close }));
      await waitFor(() => expect(picker.queryByRole('dialog')).toBeNull());
      expect(picker.getByRole('button', { name: words.staff.noDepartment })).toBeDefined();
    });

    it('the menu sheet opens on the user mark and closes on Close', async () => {
      open(`${BASE}/organisms/menu-sheet`);
      expect(stateNames()).toEqual(['Opened by the user mark']);
      const menu = onPhone('Opened by the user mark, at the phone’s width');
      expect(menu.queryByRole('dialog')).toBeNull();
      fireEvent.click(menu.getByRole('button', { name: SAMPLES.vi.person }));
      expect(menu.getByRole('dialog', { name: SAMPLES.vi.person })).toBeDefined();
      // the text-size row above the acts: a press chooses a size
      fireEvent.click(menu.getByText(DICTIONARIES.vi.user.textSizes.large));
      expect(
        menu.getByRole<HTMLInputElement>('radio', { name: DICTIONARIES.vi.user.textSizes.large })
          .checked,
      ).toBe(true);
      fireEvent.click(menu.getByRole('button', { name: words.parts.close }));
      await waitFor(() => expect(menu.queryByRole('dialog')).toBeNull());
    });

    it('the list row draws plain, a placeholder, a tag and a swiped-open row with its call', () => {
      open(`${BASE}/atoms/list-row`);
      expect(stateNames()).toEqual(['Plain', 'Placeholder', 'With a tag', 'Swiped open']);
      expect(
        onPhone('Placeholder, at the phone’s width').getByText(words.staff.noPosition),
      ).toBeDefined();
      expect(
        onPhone('With a tag, at the phone’s width').getByText(words.staff.chipInactive),
      ).toBeDefined();
      expect(
        onPhone('Swiped open, at the phone’s width').getByRole('link', { name: words.staff.call }),
      ).toBeDefined();
      // The line: the department in its colour's words, and no placeholder where the position is set.
      const plain = onPhone('Plain, at the phone’s width');
      expect(plain.getByText(SAMPLES.vi.departmentValue).getAttribute('style')).toContain(
        'var(--credo-dept-',
      );
      expect(plain.queryByText(words.staff.noPosition)).toBeNull();
    });

    it('the pull mark draws pulling and checking as a status', () => {
      open(`${BASE}/atoms/pull-mark`);
      expect(stateNames()).toEqual(['Pulling', 'Checking']);
      expect(
        within(part().getByRole('figure', { name: 'Pulling' })).getByRole('status', {
          name: words.common.copyRefresh,
        }),
      ).toBeDefined();
      expect(
        within(part().getByRole('figure', { name: 'Checking' })).getByRole('status'),
      ).toBeDefined();
    });

    it('the bottom sheet opens from its button, and the held one shuts only by its own act', async () => {
      open(`${BASE}/atoms/bottom-sheet`);
      expect(stateNames()).toEqual(['Open', 'Held']);
      const plain = onPhone('Open, at the phone’s width');
      await user.click(plain.getByRole('button', { name: SAMPLES.vi.person }));
      expect(plain.getByRole('dialog', { name: SAMPLES.vi.person })).toBeDefined();
      await user.click(plain.getByRole('button', { name: words.parts.close }));
      await waitFor(() => expect(plain.queryByRole('dialog')).toBeNull());
      const held = onPhone('Held, at the phone’s width');
      await user.click(held.getByRole('button', { name: SAMPLES.vi.person }));
      expect(held.queryByRole('button', { name: words.parts.close })).toBeNull();
      const dialog = await held.findByRole('dialog', { name: SAMPLES.vi.person });
      // Neither Escape nor the scrim shuts it
      await user.keyboard('{Escape}');
      await user.click(dialog.ownerDocument.querySelector('[class*="overlay"]')!);
      expect(held.getByRole('dialog', { name: SAMPLES.vi.person })).toBeDefined();
      await user.click(within(dialog).getByRole('button', { name: SAMPLES.vi.person }));
      await waitFor(() => expect(held.queryByRole('dialog')).toBeNull());
    });

    it('the removable chips draw one chip or two, each taken away by its press', async () => {
      open(`${BASE}/atoms/removable-chips`);
      expect(stateNames()).toEqual(['Two chips', 'One chip']);
      const two = within(part().getByRole('figure', { name: 'Two chips' }));
      expect(two.getAllByRole('button')).toHaveLength(2);
      await user.click(two.getAllByRole('button')[0]);
      expect(two.getAllByRole('button')).toHaveLength(1);
    });

    it('the grouped list draws its groups under their headers', () => {
      open(`${BASE}/molecules/grouped-list`);
      expect(stateNames()).toEqual(['Groups']);
      const groups = onPhone('Groups, at the phone’s width');
      expect(groups.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
      expect(groups.getByRole('button', { name: SAMPLES.vi.people[0].name })).toBeDefined();
      // The department in words (the third person has none: the app's phrase).
      expect(groups.getAllByText(SAMPLES.vi.departmentValue)).toHaveLength(2);
      expect(groups.getByText(words.staff.noDepartment)).toBeDefined();
    });
  });

  describe('the record page', () => {
    const { en } = DICTIONARIES;

    const openRecordPage = () => {
      const entry = ENTRIES.find((each) => each.name === 'The record page')!;
      drawn(entry);
      return entry;
    };

    const phoneFrame = (title: string) => {
      const frame = part().getByTitle<HTMLIFrameElement>(`${title}, at the phone’s width`);
      atWidth('phone');
      act(() => {
        fireEvent.load(frame);
      });
      return within(frame.contentDocument!.body);
    };

    it('is a kind of page whose six states read first, edit in place, show a lost save and fit a phone', () => {
      const entry = ENTRIES.find((each) => each.name === 'The record page')!;
      expect(entry.kind).toBe(KIND_OF_PAGE);
      expect(entry.mustHave).toHaveLength(6);
      expect(entry.states.slice(0, 6).map((state) => state.name)).toEqual([
        'Read first',
        'On a phone',
        'Editing with the bar',
        'Editing on a phone',
        'A save that lost',
        'Locked on a phone',
      ]);
      expect(entry.states.slice(0, 6).map((state) => 'phone' in state && state.phone)).toEqual([
        false,
        true,
        false,
        true,
        false,
        true,
      ]);
    });

    it('reads first as text, with no boxes and no bar, “Edit” the main act and four tabs', () => {
      openRecordPage();
      const read = barIn('Read first');
      expect(read.queryAllByRole('textbox')).toHaveLength(0);
      expect(read.queryByTestId('save-bar')).toBeNull();
      expect(read.getByRole('button', { name: en.person.edit }).getAttribute('data-variant')).toBe(
        'filled',
      );
      expect(read.getAllByRole('tab')).toHaveLength(4);
      // a working person's head draws no status chip, as the person's page does: only a locked one carries it
      expect(read.queryByText(en.staff.chipActive)).toBeNull();
    });

    it('edits in place with boxes, the bar counting the one change and Cancel quiet', () => {
      openRecordPage();
      const editing = barIn('Editing with the bar');
      expect(editing.getAllByRole('textbox').length).toBeGreaterThan(0);
      expect(editing.getByTestId('save-bar').textContent).toContain('1 unsaved change');
      expect(editing.getByRole('button', { name: en.person.stopEdit })).toBeDefined();
    });

    it('shows the newer phone under its box after a save that lost', () => {
      openRecordPage();
      const lost = barIn('A save that lost');
      expect(lost.getByRole('alert').textContent).toContain(en.person.conflict);
      expect(lost.getByText(en.person.latest.replace('{{value}}', '0903 111 999'))).toBeDefined();
    });

    it('opens the boxes on Edit, and typing back the first phone and pressing Undo reads again', () => {
      openRecordPage();
      const read = barIn('Read first');
      fireEvent.click(read.getByRole('button', { name: en.person.edit }));
      expect(read.getAllByRole('textbox').length).toBeGreaterThan(0);
      expect(read.queryByTestId('save-bar')).toBeNull();
      fireEvent.change(read.getByRole('textbox', { name: en.person.phone }), {
        target: { value: '0901 000 000' },
      });
      expect(read.getByTestId('save-bar')).toBeDefined();
      fireEvent.click(read.getByRole('button', { name: en.settings.undo }));
      expect(read.queryAllByRole('textbox')).toHaveLength(0);
    });

    it('draws no act menu in the head: the email held is changed by its pencil in the sign-in tab', () => {
      openRecordPage();
      const read = barIn('Read first');
      expect(read.queryByRole('button', { name: en.person.moreActs })).toBeNull();
      expect(read.queryByRole('button', { name: en.person.emailChange })).toBeNull();
      fireEvent.click(read.getByRole('tab', { name: en.person.tab.signIn }));
      expect(read.getByRole('button', { name: en.person.emailChange })).toBeDefined();
    });

    it('on a phone draws each tab from its part: the email’s act at its row’s end, a permission’s source, a day’s heading', async () => {
      openRecordPage();
      const onPhone = phoneFrame('On a phone');
      fireEvent.click(onPhone.getByRole('tab', { name: en.person.tab.signIn }));
      expect(onPhone.getByRole('button', { name: en.person.emailChange })).toBeDefined();
      expect(onPhone.getByText(en.person.passkeysCount)).toBeDefined();
      fireEvent.click(onPhone.getByRole('tab', { name: en.person.tab.permissions }));
      await user.click(onPhone.getByRole('button', { name: en.permissions.area.staff }));
      expect(
        await onPhone.findByRole('checkbox', { name: en.permissions.staff_canView }),
      ).toBeDefined();
      fireEvent.click(onPhone.getByRole('tab', { name: en.person.tab.history }));
      expect(
        (await onPhone.findAllByRole('heading', { name: en.history.today })).length,
      ).toBeGreaterThan(0);
      expect(
        onPhone.getAllByRole('heading', { name: en.history.yesterday }).length,
      ).toBeGreaterThan(0);
    });

    it('on a PC draws the tabs’ panels from the same parts: a day’s heading', async () => {
      openRecordPage();
      const read = barIn('Read first');
      fireEvent.click(read.getByRole('tab', { name: en.person.tab.signIn }));
      fireEvent.click(read.getByRole('tab', { name: en.person.tab.history }));
      expect(
        (await read.findAllByRole('heading', { name: en.history.today })).length,
      ).toBeGreaterThan(0);
    });

    it('editing on a phone opens every section with no arrow, with Cancel, the camera and the save bar', () => {
      openRecordPage();
      const onPhone = phoneFrame('Editing on a phone');
      expect(onPhone.queryAllByRole('button', { expanded: false })).toHaveLength(0);
      expect(onPhone.getByRole('button', { name: en.person.stopEdit })).toBeDefined();
      expect(onPhone.getByRole('button', { name: en.person.photoChange })).toBeDefined();
      expect(onPhone.getByTestId('save-bar')).toBeDefined();
      fireEvent.click(onPhone.getByRole('button', { name: en.person.stopEdit }));
      expect(onPhone.queryByTestId('save-bar')).toBeNull();
      expect(onPhone.getByRole('button', { name: en.person.edit })).toBeDefined();
    });

    it('locked on a phone draws the lock’s chip and the unlock alone, with no pencil', () => {
      openRecordPage();
      const onPhone = phoneFrame('Locked on a phone');
      expect(onPhone.getByText(en.staff.chipInactive)).toBeDefined();
      expect(onPhone.getByRole('button', { name: en.person.switchOn })).toBeDefined();
      expect(onPhone.queryByRole('button', { name: en.person.edit })).toBeNull();
      expect(onPhone.queryByRole('button', { name: en.person.openQr })).toBeNull();
    });

    it('locked on a phone leaves out the permissions tab and the email act, as the person page does', () => {
      openRecordPage();
      const onPhone = phoneFrame('Locked on a phone');
      expect(onPhone.queryByRole('tab', { name: en.person.tab.permissions })).toBeNull();
      expect(onPhone.getByRole('tab', { name: en.person.tab.history })).toBeDefined();
      fireEvent.click(onPhone.getByRole('tab', { name: en.person.tab.signIn }));
      expect(onPhone.getByText(SAMPLES.en.email)).toBeDefined();
      expect(onPhone.queryByRole('button', { name: en.person.emailChange })).toBeNull();
    });

    it('on a phone draws the title row’s way back, the row of acts (no call among them) and the tabs', () => {
      openRecordPage();
      const frame = part().getByTitle<HTMLIFrameElement>('On a phone, at the phone’s width');
      atWidth('phone');
      act(() => {
        fireEvent.load(frame);
      });
      const onPhone = within(frame.contentDocument!.body);
      expect(onPhone.getByRole('link', { name: en.staff.back }).textContent).toBe(en.staff.title);
      expect(onPhone.getByRole('button', { name: en.person.edit })).toBeDefined();
      expect(onPhone.getByRole('button', { name: en.person.openQr })).toBeDefined();
      expect(onPhone.queryByRole('link', { name: en.staff.call })).toBeNull();
      expect(onPhone.getAllByRole('tab')).toHaveLength(4);
    });

    it('on a phone draws the page as the screen is: folded sections in sentence case, no basic section while reading, the danger row, the code in the code face', () => {
      openRecordPage();
      const frame = part().getByTitle<HTMLIFrameElement>('On a phone, at the phone’s width');
      atWidth('phone');
      act(() => {
        fireEvent.load(frame);
      });
      const onPhone = within(frame.contentDocument!.body);
      expect(onPhone.queryByText(en.person.basic)).toBeNull();
      for (const title of [en.person.contacts, en.person.note, en.parts.dangerZone]) {
        const head = onPhone.getByRole('button', {
          name: new RegExp(`^${title}`),
          expanded: false,
        });
        expect(head).toBeDefined();
        expect(head.textContent).not.toBe(title.toUpperCase());
      }
      const code = onPhone.getByText(SAMPLES.en.codeValue);
      expect(code.style.fontFamily).toBe(TOKENS.codeFace.fontFamily);
    });

    describe('an order on a phone', () => {
      it('is three states after the person’s six, each at the phone’s width', () => {
        const entry = openRecordPage();
        expect(entry.states.slice(6, 9).map((state) => state.name)).toEqual([
          'An order on a phone',
          'An order with memos on a phone',
          'Confirming on a phone',
        ]);
        expect(entry.states.slice(6, 9).every((state) => 'phone' in state && state.phone)).toBe(
          true,
        );
      });

      it('reads as the app’s page: the number and its chip over the customer, the status buttons, one page with its folds and the take-away last', () => {
        openRecordPage();
        const onPhone = phoneFrame('An order on a phone');
        expect(
          onPhone.getByRole('heading', {
            level: 2,
            name: en.orders.orderTitle.replace('{{number}}', 'DH-261216-001'),
          }),
        ).toBeDefined();
        expect(onPhone.getByText(en.orders.state.confirmed)).toBeDefined();
        expect(onPhone.getByRole('button', { name: en.person.moreActs })).toBeDefined();
        expect(onPhone.queryByRole('button', { name: en.orders.confirm })).toBeNull();
        expect(onPhone.queryByRole('tab')).toBeNull();
        expect(onPhone.getByRole('heading', { level: 3, name: en.orders.lines })).toBeDefined();
        // the day is said once, in the head, and the delivery note stands beside its day with its driver
        expect(
          onPhone.getByText(
            `${en.orders.orderedOnRow.replace('{{day}}', '23 Nov 2026')} · 945,000 VND`,
          ),
        ).toBeDefined();
        expect(onPhone.getByText(en.orders.sentTitle)).toBeDefined();
        expect(onPhone.getByRole('link', { name: 'GH-261216-001' })).toBeDefined();
        // the take-away is the page's last press, over the foot's one
        const buttons = onPhone.getAllByRole('button');
        expect(buttons.at(-2)!.textContent).toBe(en.orders.cancelOrder);
      });

      it('asks the step in a dialog over a draft: the driver and the day, the main held until a driver is picked', () => {
        openRecordPage();
        const onPhone = phoneFrame('Confirming on a phone');
        expect(onPhone.getByText(en.orders.state.draft)).toBeDefined();
        const dialog = within(onPhone.getByRole('dialog'));
        expect(dialog.getByText(en.orders.driver)).toBeDefined();
        expect(dialog.getByLabelText(en.orders.sendDay)).toBeDefined();
        expect(
          dialog.getByRole('button', { name: en.orders.confirmSubmit }).hasAttribute('disabled'),
        ).toBe(true);

        // the main goes once a driver is picked, and the dialog closes with it; the quick act asks again
        // on a phone the box is a press that opens the pick's own sheet
        fireEvent.click(dialog.getByRole('button', { name: new RegExp(`^${en.orders.driver}`) }));
        // the sheet is put at the page's end, outside the frame
        fireEvent.click(screen.getByRole('radio', { name: new RegExp(SAMPLES.en.people[1].name) }));
        fireEvent.click(dialog.getByRole('button', { name: en.orders.confirmSubmit }));
        expect(onPhone.queryByRole('dialog')).toBeNull();
        fireEvent.click(onPhone.getByRole('button', { name: en.orders.confirm }));
        fireEvent.click(
          within(onPhone.getByRole('dialog')).getByRole('button', { name: en.parts.close }),
        );
        expect(onPhone.queryByRole('dialog')).toBeNull();
      });
    });
  });

  describe('the customer’s and the product’s pages on a phone', () => {
    const { en } = DICTIONARIES;
    const open = () => {
      const entry = ENTRIES.find((each) => each.name === 'The record page')!;
      drawn(entry);
    };
    const phoneFrame = (title: string) => {
      const frame = part().getByTitle<HTMLIFrameElement>(`${title}, at the phone’s width`);
      atWidth('phone');
      act(() => {
        fireEvent.load(frame);
      });
      return within(frame.contentDocument!.body);
    };

    it('are three states of the record page, after the person’s six and the order’s three, each on a phone', () => {
      const entry = ENTRIES.find((each) => each.name === 'The record page')!;
      expect(entry.states.slice(9, 12).map((state) => state.name)).toEqual([
        'A customer on a phone',
        'A product on a phone',
        'A product being edited on a phone',
      ]);
      expect(entry.states.slice(9, 12).map((state) => 'phone' in state && state.phone)).toEqual([
        true,
        true,
        true,
      ]);
    });

    it('a customer is read first: the pencil, the call beside the number, the folded rows with their grey lines and the code drawn once', () => {
      open();
      const read = phoneFrame('A customer on a phone');
      expect(read.queryAllByRole('textbox')).toHaveLength(0);
      expect(read.getByRole('button', { name: en.person.edit })).toBeDefined();
      expect(
        read
          .getByRole('link', { name: en.phone.call.replace('{{phone}}', '0908-220-003') })
          .getAttribute('href'),
      ).toBe('tel:0908220003');
      expect(read.queryByRole('link', { name: en.staff.call })).toBeNull();
      expect(read.getAllByText('KH-003')).toHaveLength(1);
      const row = (title: string) => read.getByRole('button', { name: new RegExp(`^${title}`) });
      expect(row(en.lists.customers.contacts).getAttribute('aria-expanded')).toBe('false');
      expect(row(en.lists.customers.contacts).textContent).toContain('0908-220-003');
      expect(row(en.lists.customers.address).textContent).toContain('25 Lê Lợi, Gò Vấp');
      expect(row(en.lists.customers.note).textContent).toContain('Giao sau 15 giờ');
      expect(
        read.queryByRole('button', { name: new RegExp(`^${en.lists.customers.basic}`) }),
      ).toBeNull();
      expect(read.queryByRole('button', { name: en.settings.save })).toBeNull();
    });

    it('the pencil opens every box of a customer with the save, and Cancel reads again', () => {
      open();
      const page = phoneFrame('A customer on a phone');
      fireEvent.click(page.getByRole('button', { name: en.person.edit }));
      expect(page.queryAllByRole('button', { expanded: false })).toHaveLength(0);
      expect(page.getByRole('textbox', { name: /^Name/ })).toBeDefined();
      fireEvent.change(page.getByRole('textbox', { name: en.lists.columns.address }), {
        target: { value: 'Số 1' },
      });
      // the save bar appears at the first change
      expect(page.getByRole('button', { name: en.settings.save })).toBeDefined();
      expect(page.queryByRole('link', { name: en.staff.call })).toBeNull();
      fireEvent.click(page.getByRole('button', { name: en.person.stopEdit }));
      expect(page.queryAllByRole('textbox')).toHaveLength(0);
      expect(page.getByRole('button', { name: en.person.edit })).toBeDefined();
    });

    it('a product being edited has every box open, its code a box beside the name, a bar at the first change, and Cancel reads its unit and price', () => {
      open();
      const page = phoneFrame('A product being edited on a phone');
      expect(page.queryAllByRole('button', { expanded: false })).toHaveLength(0);
      expect(
        page.getByRole('textbox', { name: new RegExp(`^${en.lists.columns.code}`) }),
      ).toBeDefined();
      expect(page.getByRole('textbox', { name: en.lists.columns.unit })).toBeDefined();
      expect(page.getByRole('switch', { name: en.lists.products.keepStock })).toBeDefined();
      fireEvent.change(page.getByRole('textbox', { name: en.lists.columns.unit }), {
        target: { value: 'bao' },
      });
      // the save bar appears at the first change
      expect(page.getByRole('button', { name: en.settings.save })).toBeDefined();
      fireEvent.click(page.getByRole('button', { name: en.person.stopEdit }));
      const line = en.lists.products.priceLine
        .replace('{{price}}', en.orders.money.replace('{{amount}}', '1,890,000'))
        .replace('{{unit}}', 'thùng');
      expect(
        page.getByRole('button', { name: new RegExp(`^${en.lists.products.unitPrice}`) })
          .textContent,
      ).toContain(line);
      expect(
        page.getByRole('button', { name: new RegExp(`^${en.lists.products.stock}`) }).textContent,
      ).toContain(en.lists.yes);
    });
  });

  it('draws the door card’s sign-in and its scan page’s first view in sentence case', () => {
    open(`${BASE}/organisms/door-card`);

    expect(part().getByRole('heading', { name: 'Đăng nhập vào tài khoản của bạn' })).toBeDefined();
    expect(
      within(part().getByRole('figure', { name: 'Login link' })).getByRole('heading', {
        name: DICTIONARIES.vi.qrScan.title,
      }),
    ).toBeDefined();
    expect(part().getAllByText('hoặc')).toHaveLength(2);
    // The scan page's way back is the password sign-in's own words, drawn on its first view.
    expect(
      within(part().getByRole('figure', { name: 'Login link' })).getByRole('link', {
        name: DICTIONARIES.vi.qrSignIn.password,
      }),
    ).toBeDefined();
  });

  it('a rule says in words what holds it and whether the app follows it, or the item that moves it', () => {
    expect(heldWords('review')).toBe('Held by review.');
    expect(heldWords({ check: 'a/b.test.ts' })).toBe('Held by a/b.test.ts.');
    expect(followedWords('yes')).toBe('The app follows it.');
    expect(followedWords({ item: 12 })).toBe('Not yet: open item 12 moves it.');
  });

  it('draws the values', () => {
    open(`${BASE}/foundations/values`);

    expect(stateNames()).toEqual([
      'Palette',
      'Type',
      'Weights',
      'Sizes',
      'Spacing',
      'Widths',
      'Icons',
      'Corners and shadows',
      'Formats',
      'Roles',
      'Departments',
      'Meanings',
    ]);
    expect(part().getAllByTitle(/^brand \d$/)).toHaveLength(10);
    expect(part().getByText(/^Type: /)).toBeDefined();
    for (const style of Object.keys(TYPE)) expect(part().getByText(style)).toBeDefined();
    for (const role of [
      ...Object.keys(ROLES),
      ...ON_BRAND,
      ...Object.keys(HEADER_WASHES),
      ...Object.keys(MENU_WASHES),
    ])
      expect(part().getByText(role, { exact: true })).toBeDefined();
    // A swatch draws the variable the app writes, not the table's value.
    expect(part().getByText('brand-text', { exact: true }).previousElementSibling).toHaveProperty(
      'style.background',
      'var(--credo-brand-text)',
    );
  });

  it('Values gives each role, on-brand value, wash, style and meaning its use line, from the guideline', () => {
    open(`${BASE}/foundations/values`);
    const { roles, styles, tones } = GUIDELINE.values;
    // A table that found nothing would quiet the loops below.
    expect(Object.keys(roles).length).toBe(
      Object.keys(ROLES).length +
        ON_BRAND.length +
        Object.keys(HEADER_WASHES).length +
        Object.keys(MENU_WASHES).length,
    );
    for (const line of [...Object.values(roles), ...Object.values(styles), ...Object.values(tones)])
      expect(part().getAllByText(line, { exact: true }).length).toBeGreaterThan(0);
    // A line is a sentence, not a name left to be filled.
    for (const line of Object.values(roles)) expect(line.length).toBeGreaterThan(10);
  });

  it('Values gives each spacing step, width, icon size, corner, shadow and format its use line, from the guideline, next to its value', () => {
    open(`${BASE}/foundations/values`);
    const { spacing, widths, icons, corners, shadows, formats } = GUIDELINE.values;
    const tables = [
      [spacing, Object.keys(SPACING), 5],
      [widths, Object.keys(WIDTHS), 18],
      [icons, Object.keys(ICON_SIZES), 5],
      [corners, Object.keys(RADII), 5],
      [shadows, ['lg', 'xl'], 2],
      [formats, ['money', 'date', 'time'], 3],
    ] as const;
    for (const [table, keys, count] of tables) {
      // A table of another size would quiet the check on its keys.
      expect(Object.keys(table)).toEqual(keys);
      expect(keys).toHaveLength(count);
      for (const [name, line] of Object.entries(table)) {
        expect(line.length).toBeGreaterThan(20);
        const row = part().getAllByText(line)[0]?.parentElement;
        expect(row?.textContent).toContain(name);
      }
    }
    // A use line names its token, never the token's number: the values page draws it beside the line.
    const written = (values: Record<string, number | string>) =>
      Object.fromEntries(
        Object.entries(values).map(([name, value]) => [
          name,
          `${value}`.replace(/(\d)px$/, '$1 px'),
        ]),
      );
    const numbers: [Record<string, string>, Record<string, string>][] = [
      [GUIDELINE.values.sizes, written(SIZES)],
      [widths, written(WIDTHS)],
      [icons, written(ICON_SIZES)],
      [corners, written(RADII)],
    ];
    for (const [lines, own] of numbers) {
      for (const [name, line] of Object.entries(lines)) {
        const number = own[name];
        expect(line, name).not.toContain(number.includes('px') ? number : `${number} px`);
      }
    }
    // The value drawn is the table's, not a copy: its own text, beside its name.
    const valueOf = (name: string, value: string) =>
      part()
        .getAllByText(name, { exact: true })
        .some((el) => el.nextElementSibling?.textContent === value);
    expect(valueOf('md', SPACING.md)).toBe(true);
    expect(valueOf('card', `${WIDTHS.card} px`)).toBe(true);
    expect(valueOf('mark', `${ICON_SIZES.mark} / ${PHONE_ICON_SIZES.mark} px`)).toBe(true);
    expect(
      valueOf('bar', `${ICON_SIZES.bar} / ${PHONE_ICON_SIZES.bar} / ${PHONE_ICON_SIZES.tab} px`),
    ).toBe(true);
    expect(valueOf('xl', RADII.xl)).toBe(true);
  });

  it('Values draws each role’s value as credoVariables writes it for the chosen colour, and it follows the colour', async () => {
    const written = (colour: string) => credoVariables(themeOf(colour) as never).variables;
    const names = Object.keys(GUIDELINE.values.roles);
    const read = () =>
      Object.fromEntries(
        names.map((role) => [
          role,
          part().getByText(role, { exact: true }).nextElementSibling?.textContent,
        ]),
      );
    open(`${BASE}/foundations/values`);
    const steel = written(CREDO_COLOUR);
    expect(read()).toEqual(
      Object.fromEntries(names.map((role) => [role, steel[`--credo-${role}`]])),
    );
    expect(steel['--credo-header-chip']).toMatch(/^rgba\(/);

    await user.click(screen.getByRole('combobox', { name: 'Colour theme' }));
    await user.click(
      within(await screen.findByRole('listbox')).getByRole('option', { name: 'Emerald' }),
    );
    const emerald = written(PALETTES.find(({ name }) => name === 'emerald')!.shades[7]);
    expect(read()).toEqual(
      Object.fromEntries(names.map((role) => [role, emerald[`--credo-${role}`]])),
    );
    // A value that follows the colour moves with it: a light typed colour writes a role differently (dark text where white fails at shade 7).
    expect(
      names.some((role) => written('#d97757')[`--credo-${role}`] !== steel[`--credo-${role}`]),
    ).toBe(true);
    window.localStorage.clear();
  });

  it('Values draws each text style’s size, line height, weight and spacing, its name in plain letters', () => {
    open(`${BASE}/foundations/values`);
    const FACTS: Record<keyof typeof TYPE, string> = {
      pageTitle: 'size 22 px · line height 1.4 · weight 600 · spacing -0.01 em',
      listTitle: 'size 26 px · line height 1.4 · weight 600 · spacing -0.01 em',
      stateTitle: 'size 18 px · line height 1.4 · weight 600 · spacing -0.01 em',
      filterButton: 'size 15 px · line height 1.55 · weight 600 · spacing 0 px',
      groupLabel: 'size 12 px · line height 1.4 · weight 600 · spacing 0.72 px',
      rowTitle: 'size 16 px · line height 1.55 · weight 600 · spacing 0 px',
      sectionLabel: 'size 12 px · line height 1.4 · weight 600 · spacing 0.5 px',
      fieldLabel: 'size 12 px · line height 1.4 · weight 600 · spacing 0.3 px',
      fieldLabelPhone: 'size 14 px · line height 1.45 · weight 400 · spacing 0 px',
      fieldValuePhone: 'size 16 px · line height 1.55 · weight 400 · spacing 0 px',
      body: 'size 16 px · line height 1.55 · weight 400 · spacing 0 px',
      bodyStrong: 'size 16 px · line height 1.55 · weight 600 · spacing 0 px',
      caption: 'size 14 px · line height 1.45 · weight 400 · spacing 0 px',
      credential: 'size 20 px · line height 1.65 · weight 600 · spacing 0 px',
      confirmLine: 'size 14 px · line height 1.45 · weight 400 · spacing 0 px',
    };
    for (const [name, facts] of Object.entries(FACTS)) {
      const plain = part().getByText(name, { exact: true });
      // The name is written as typed, outside any style that would change its letters.
      expect(plain.style.textTransform).toBe('');
      expect(plain.nextElementSibling?.textContent).toBe(facts);
    }
    expect(Object.keys(FACTS)).toEqual(Object.keys(TYPE));
  });

  it('Values draws each note at the top of the state it is about, and no state draws another’s', () => {
    open(`${BASE}/foundations/values`);
    const { notes } = GUIDELINE.values;
    // A guideline with a note short of a state would quiet the loop below.
    expect(new Set(notes.map((note) => note.about)).size).toBe(4);
    const states = {
      tones: 'Meanings',
      styles: 'Type',
      widths: 'Widths',
      icons: 'Icons',
      formats: 'Formats',
    } as const;
    for (const { about, text } of notes) {
      for (const [other, state] of Object.entries(states)) {
        const plate = within(part().getByRole('figure', { name: state }));
        if (other === about) expect(plate.getAllByText(text)).toHaveLength(1);
        else expect(plate.queryByText(text)).toBeNull();
      }
    }
  });

  it('Values draws the four meanings, each in its filled shade with the variable that draws it and its line', () => {
    open(`${BASE}/foundations/values`);
    for (const [tone, colour] of Object.entries(TONES)) {
      const name = part().getByText(tone, { exact: true });
      expect(name.nextElementSibling?.textContent).toBe(`var(--mantine-color-${colour}-filled)`);
      expect(name.previousElementSibling).toHaveProperty(
        'style.background',
        `var(--mantine-color-${colour}-filled)`,
      );
      expect(name.nextElementSibling?.nextElementSibling?.textContent).toBe(
        GUIDELINE.values.tones[tone as keyof typeof TONES],
      );
    }
    expect(Object.values(TONES)).toEqual(['danger', 'success', 'warning', 'gray']);
  });

  it('Values draws every department colour, each a swatch of its variable with its slot number', () => {
    open(`${BASE}/foundations/values`);
    for (let slot = 1; slot <= COLOUR_SLOTS; slot += 1) {
      const swatch = part()
        .getAllByText(String(slot), { exact: true })
        .map((label) => label.previousElementSibling)
        .find((el) => (el as HTMLElement | null)?.style.background === `var(--credo-dept-${slot})`);
      expect(swatch, `slot ${slot}`).toBeDefined();
    }
  });

  it('On the brand draws the six colours’ header, buttons and menu, before the rule and after, each with its ratio', () => {
    open(`${BASE}/foundations/on-the-brand`);

    expect(stateNames()).toEqual(['Buttons', 'Header', 'Menu', 'Links']);
    const surfaces: [string, Surface][] = [
      ['Buttons', 'filled'],
      ['Header', 'header'],
      ['Menu', 'menu'],
    ];
    expect(PALETTES).toHaveLength(6);
    for (const [state, surface] of surfaces) {
      const plate = within(part().getByRole('figure', { name: state }));
      expect(plate.getAllByRole('row')).toHaveLength(9);
      for (const { name, shades } of PALETTES) {
        const row = within(
          plate
            .getByRole('rowheader', { name: `${name[0].toUpperCase()}${name.slice(1)}` })
            .closest('tr')!,
        );
        const tuple = tenOf(shades[7]);
        const said = (pick: ReturnType<typeof onBrand>) => `${pick.ink} ${pick.least.toFixed(2)}:1`;
        expect(row.getAllByText(/:1$/).map((node) => node.textContent)).toEqual([
          said(beforeOf(tuple, surface)),
          said(onBrand(tuple, surface)),
        ]);
      }
    }
    // Two typed colours follow the six on each surface: a typed green moves a shade under
    // white, and a light one gets dark text.
    for (const [state, surface] of surfaces) {
      const plate = within(part().getByRole('figure', { name: state }));
      for (const colour of ['#2f8f5f', '#d97757']) {
        const row = within(
          plate.getByRole('rowheader', { name: `Typed ${colour}` }).closest('tr')!,
        );
        const tuple = tenOf(colour);
        const said = (pick: ReturnType<typeof onBrand>) => `${pick.ink} ${pick.least.toFixed(2)}:1`;
        expect(row.getAllByText(/:1$/).map((node) => node.textContent)).toEqual([
          said(beforeOf(tuple, surface)),
          said(onBrand(tuple, surface)),
        ]);
      }
    }
    const light = within(part().getByRole('figure', { name: 'Buttons' }))
      .getByRole('rowheader', { name: 'Typed #d97757' })
      .closest('tr')!;
    expect(within(light).getByText(/^dark [4-9]\.\d\d:1$/)).toBeDefined();
    const company = within(part().getByRole('figure', { name: 'Buttons' }))
      .getByRole('rowheader', { name: 'Typed #2f8f5f' })
      .closest('tr')!;
    // Its shade 7 fails white (under 4.5), the shade after it reads.
    expect(within(company).getByText(/^white [0-4]\.\d\d:1$/)).toBeDefined();
    expect(within(company).getByText(/^white [5-9]\.\d\d:1$/)).toBeDefined();
    // Emerald's buttons start at its shade 7, which white reads: no stock colour changes any more.
    const emerald = within(part().getByRole('figure', { name: 'Buttons' }))
      .getByRole('rowheader', { name: 'Emerald' })
      .closest('tr')!;
    expect(within(emerald).getAllByText(/^white [4-9]\.\d\d:1$/)).toHaveLength(2);
  });

  it('On the brand draws a links row, shade 6 and the rule’s pick, each with its ratio', () => {
    open(`${BASE}/foundations/on-the-brand`);

    const plate = within(part().getByRole('figure', { name: 'Links' }));
    expect(plate.getAllByRole('row')).toHaveLength(9);
    const said = (link: ReturnType<typeof onWhite>) =>
      `${link.shade === null ? 'dark' : `shade ${link.shade}`} ${link.ratio.toFixed(2)}:1`;
    const labels = [
      ...PALETTES.map(({ name, shades }) => [
        `${name[0].toUpperCase()}${name.slice(1)}`,
        shades[7],
      ]),
      ['Typed #2f8f5f', '#2f8f5f'],
      ['Typed #d97757', '#d97757'],
    ];
    for (const [label, colour] of labels) {
      const shades = tenOf(colour);
      const row = within(plate.getByRole('rowheader', { name: label }).closest('tr')!);
      expect(row.getAllByText(/:1$/).map((node) => node.textContent)).toEqual([
        `shade 6 ${contrast('#ffffff', shades[6]).toFixed(2)}:1`,
        said(onWhite(shades, TOKENS.primaryShade)),
      ]);
    }
    // Emerald's links, the stock change of 11-20: shade 6 reads 4.22 on white, in the ramp made from its colour; they start at shade 7 now, which reads 5.48.
    const emerald = within(plate.getByRole('rowheader', { name: 'Emerald' }).closest('tr')!);
    expect(emerald.getByText('shade 6 4.22:1')).toBeDefined();
    expect(emerald.getByText('shade 7 5.48:1')).toBeDefined();
  });

  it('draws no picture of the old app beside any part', () => {
    open(`${BASE}/organisms/door-card`);

    expect(screen.queryByText('Legacy')).toBeNull();
    expect(screen.queryAllByRole('img', { name: /^The legacy/ })).toHaveLength(0);
  });

  it('is light whatever the device asks', () => {
    window.localStorage.setItem('mantine-color-scheme-value', 'dark');
    open(BASE);

    expect(document.documentElement.getAttribute('data-mantine-color-scheme')).toBe('light');
  });

  it('the side list: a button hides the whole list so the part takes the width, and shows it again', async () => {
    open(`${BASE}/organisms/door-card`);

    await user.click(screen.getByRole('button', { name: 'Hide the list' }));
    expect(screen.queryByRole('navigation', { name: 'Parts' })).toBeNull();
    expect(part().getByRole('heading', { level: 2, name: 'DoorCard' })).toBeDefined();
    expect(
      screen.getByRole('button', { name: 'Show the list' }).getAttribute('aria-expanded'),
    ).toBe('false');

    await user.click(screen.getByRole('button', { name: 'Show the list' }));
    expect(list().getByRole('link', { name: 'DoorCard' })).toBeDefined();
    expect(
      screen.getByRole('button', { name: 'Hide the list' }).getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('the side list: each group folds its parts away and unfolds them again, the others left open', async () => {
    open(`${BASE}/organisms/door-card`);
    const atoms = () => within(list().getByRole('region', { name: 'Atoms' }));

    expect(atoms().getAllByRole('link').length).toBeGreaterThan(0);
    await user.click(list().getByRole('button', { name: 'Atoms' }));
    expect(atoms().queryAllByRole('link')).toHaveLength(0);
    expect(list().getByRole('button', { name: 'Atoms' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(list().getByRole('link', { name: 'DoorCard' })).toBeDefined();
    expect(list().getByRole('link', { name: 'Values' })).toBeDefined();

    await user.click(list().getByRole('button', { name: 'Atoms' }));
    expect(atoms().getByRole('link', { name: 'FieldLabel' })).toBeDefined();
    expect(list().getByRole('button', { name: 'Atoms' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('the side list: a part with a kind sits under its kind inside its group, read from its own entry, and a kind folds its parts', async () => {
    open(`${BASE}/atoms/field-label`);

    const kinded = ENTRIES.filter((entry) => entry.kind !== undefined);
    expect(kinded.length).toBeGreaterThan(0);
    for (const entry of kinded) {
      const group = within(list().getByRole('region', { name: entry.group }));
      const kind = within(group.getByRole('region', { name: entry.kind }));
      expect(kind.getByRole('link', { name: entry.name })).toBeDefined();
    }
    // A part with no kind sits straight under its group.
    const values = list().getByRole('link', { name: 'Values' });
    expect(values.closest('section')?.getAttribute('aria-label')).toBe('Foundations');

    const first = kinded[0];
    const kind = () => within(list().getByRole('region', { name: first.kind }));
    await user.click(list().getByRole('button', { name: first.kind }));
    expect(kind().queryByRole('link', { name: first.name })).toBeNull();
    await user.click(list().getByRole('button', { name: first.kind }));
    expect(kind().getByRole('link', { name: first.name })).toBeDefined();
  });

  it('the side list: a group and a kind folded stay folded when the list is hidden and shown again', async () => {
    // Opened on a part outside both folds: the open part's own group and kind never fold shut.
    open(`${BASE}/foundations/values`);
    const folded = (name: string) =>
      list().getByRole('button', { name }).getAttribute('aria-expanded');

    await user.click(list().getByRole('button', { name: 'Atoms' }));
    await user.click(list().getByRole('button', { name: 'Cards' }));
    await user.click(screen.getByRole('button', { name: 'Hide the list' }));
    await user.click(screen.getByRole('button', { name: 'Show the list' }));

    expect(folded('Atoms')).toBe('false');
    expect(
      within(list().getByRole('region', { name: 'Atoms' })).queryAllByRole('link'),
    ).toHaveLength(0);
    expect(folded('Cards')).toBe('false');
    expect(
      within(list().getByRole('region', { name: 'Cards' })).queryAllByRole('link'),
    ).toHaveLength(0);
    expect(folded('Molecules')).toBe('true');
    expect(list().getByRole('link', { name: 'PageHeader' })).toBeDefined();
  });

  describe('the colour themes', () => {
    afterEach(() => {
      window.localStorage.clear();
      vi.restoreAllMocks();
    });

    const chooser = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Colour theme' });
    // Mantine's picker draws its options in a list of its own, once it is opened.
    const choose = async (name: string) => {
      await user.click(chooser());
      await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name }));
    };
    const STEEL = 'Steel · the app’s';
    // The colour every part reads, as Mantine writes it for the provider drawn last.
    const brand7 = () =>
      [...document.querySelectorAll('style[data-mantine-styles]')]
        .map((style) => /--mantine-color-brand-7:\s*([^;]+);/.exec(style.textContent ?? '')?.[1])
        .filter((value) => value !== undefined)
        .at(-1)
        ?.toLowerCase();
    const swatches = () =>
      part()
        .getAllByTitle(/^brand \d$/)
        .map((swatch) => swatch.getAttribute('style'));

    it('the colour themes: the picker is Mantine’s own, labelled in sight, offers every stock palette by name, steel, emerald and brick among them, and opens on the app’s own', async () => {
      open(BASE);
      expect(chooser().tagName).toBe('INPUT');
      expect(screen.getByText('Colour theme').tagName).toBe('LABEL');
      expect(chooser().value).toBe(STEEL);
      expect(brand7()).toBe(CREDO_COLOUR);

      await user.click(chooser());
      const options = within(await screen.findByRole('listbox')).getAllByRole('option');
      expect(options.map((option) => option.textContent)).toEqual([
        'Steel · the app’s',
        'Emerald',
        'Brick',
        'Bronze',
        'Plum',
        'Indigo',
      ]);
      expect(PALETTES.map(({ name }) => name)).toHaveLength(options.length);
      expect(options.filter((option) => option.getAttribute('aria-selected') === 'true')).toEqual([
        options[0],
      ]);

      // Picking the theme already chosen keeps it: the picker is never left empty.
      await user.click(options[6]);
      expect(chooser().value).toBe(STEEL);
      expect(brand7()).toBe(CREDO_COLOUR);
    });

    it('the colour themes: a remembered value no palette has opens on the app’s own colour', () => {
      window.localStorage.setItem('credo-gallery-theme', '#123456');
      open(BASE);

      expect(chooser().value).toBe(STEEL);
      expect(brand7()).toBe(CREDO_COLOUR);
    });

    it('the colour themes: choosing one redraws every part in it, the Foundations’ palette included, and the browser remembers it', async () => {
      open(`${BASE}/foundations/values`);
      const before = swatches();
      const emerald = PALETTES.find(({ name }) => name === 'emerald')!;

      await choose('Emerald');
      expect(brand7()).toBe(emerald.shades[7]);
      const after = swatches();
      expect(after).toHaveLength(10);
      after.forEach((style, at) => expect(style).not.toBe(before[at]));

      cleanup();
      open(`${BASE}/foundations/values`);
      expect(chooser().value).toBe('Emerald');
      expect(brand7()).toBe(emerald.shades[7]);
      expect(swatches()).toEqual(after);
    });

    it('the colour themes: they are the gallery’s alone, the app outside it keeps its own colour, and with no browser storage the gallery still draws and switches', async () => {
      open(BASE);
      await choose('Brick');
      cleanup();

      // The app as `App.tsx` draws it, at the operator's door, which wears credo's own colour.
      openApp('/operator', { operator: true });
      expect(brand7()).toBe(CREDO_COLOUR);
      cleanup();

      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('no storage');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('no storage');
      });
      open(BASE);
      expect(chooser().value).toBe(STEEL);
      await choose('Emerald');
      expect(brand7()).toBe(PALETTES.find(({ name }) => name === 'emerald')!.shades[7]);
    });
  });

  describe('the sample language', () => {
    afterEach(() => {
      window.localStorage.clear();
      vi.restoreAllMocks();
    });

    const picker = () =>
      screen.getByRole<HTMLInputElement>('combobox', { name: 'Sample language' });
    const choose = async (name: string) => {
      await user.click(picker());
      await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name }));
    };
    const page = () => within(part().getByRole('figure', { name: 'A page, from parts' }));

    it('the samples are Vietnamese first, English once picked, the pick is kept, and an unknown one opens on Vietnamese', async () => {
      open(`${BASE}/pages/the-page-base`);
      expect(picker().value).toBe(LANGUAGE_NAMES.vi);
      expect(
        page().getByRole('columnheader', { name: DICTIONARIES.vi.lists.columns.name }),
      ).toBeDefined();
      expect(page().getAllByText(SAMPLES.vi.people[1].name).length).toBeGreaterThan(0);
      // The picker sits beside the colour theme, in the top bar.
      expect(bar().getByRole('combobox', { name: 'Sample language' })).toBe(picker());
      expect(bar().getByRole('combobox', { name: 'Colour theme' })).toBeDefined();

      await choose(LANGUAGE_NAMES.en);
      expect(picker().value).toBe(LANGUAGE_NAMES.en);
      expect(
        page().getByRole('columnheader', { name: DICTIONARIES.en.lists.columns.name }),
      ).toBeDefined();
      // A record's own data is not translated: the person keeps the name the Vietnamese sample gives.
      expect(page().getAllByText(SAMPLES.en.people[1].name).length).toBeGreaterThan(0);
      expect(SAMPLES.en.people).toEqual(SAMPLES.vi.people);

      // Kept: a gallery opened again speaks the pick, and a value no language has opens on Vietnamese.
      cleanup();
      open(`${BASE}/pages/the-page-base`);
      expect(picker().value).toBe(LANGUAGE_NAMES.en);
      cleanup();
      window.localStorage.setItem('credo-gallery-language', 'fr');
      open(`${BASE}/pages/the-page-base`);
      expect(picker().value).toBe(LANGUAGE_NAMES.vi);
      expect(
        page().getByRole('columnheader', { name: DICTIONARIES.vi.lists.columns.name }),
      ).toBeDefined();
    });

    it('the picker is on the page of no part, and with no browser storage the gallery opens on Vietnamese and still switches', async () => {
      open(`${BASE}/organisms/no-such-part`);
      expect(picker().value).toBe(LANGUAGE_NAMES.vi);
      cleanup();

      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('no storage');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('no storage');
      });
      open(`${BASE}/pages/the-page-base`);
      expect(picker().value).toBe(LANGUAGE_NAMES.vi);
      await choose(LANGUAGE_NAMES.en);
      expect(
        page().getByRole('columnheader', { name: DICTIONARIES.en.lists.columns.name }),
      ).toBeDefined();
    });

    it('a sample a screen says reads the dictionary by key, one no screen says reads samples.ts, each in the picked language', async () => {
      // The page base's table: its headings are the dictionary's.
      open(`${BASE}/pages/the-page-base`);
      for (const language of ['vi', 'en'] as const) {
        if (language === 'en') await choose(LANGUAGE_NAMES.en);
        const words = DICTIONARIES[language];
        // By key: the back link, the save button, the labels and the status are the screens' own.
        expect(page().getByRole('link', { name: words.staff.back })).toBeDefined();
        expect(page().getByRole('button', { name: words.settings.save })).toBeDefined();
        expect(page().getAllByText(words.person.phone).length).toBeGreaterThan(0);
        expect(page().getByText(words.staff.chipActive)).toBeDefined();
        // By samples.ts: the title, the person and the message are no screen's.
        expect(
          page().getByRole('heading', { level: 2, name: SAMPLES[language].staffMember }),
        ).toBeDefined();
        expect(page().getAllByText(SAMPLES[language].person).length).toBeGreaterThan(0);
        expect(page().getByText(SAMPLES[language].changesKept)).toBeDefined();
      }
      // The table's headings are in the picked language, English now.
      expect(
        page().getAllByRole('columnheader', { name: DICTIONARIES.en.lists.columns.phone }),
      ).toHaveLength(1);
    });

    it('the gallery’s own words stay English whatever the pick, the plates’ words follow it', async () => {
      open(`${BASE}/organisms/page-header`);
      const entry = ENTRIES.find((each) => each.name === 'PageHeader')!;
      for (const language of ['vi', 'en'] as const) {
        if (language === 'en') await choose(LANGUAGE_NAMES.en);
        // The first pass opens the description; the picked language keeps it open.
        const more = about().queryByRole('button', { name: 'More' });
        if (more !== null) await user.click(more);
        expect(about().getByText(entry.description)).toBeDefined();
        expect(about().getByText(entry.props!)).toBeDefined();
        expect(about().getByRole('heading', { level: 3, name: 'Use when' })).toBeDefined();
        expect(stateNames()).toEqual([
          'With actions',
          'Title only',
          'With status and subtitle',
          'With a tag',
          'A person',
          'On a phone',
          'A person on a phone',
          'A person on a phone, editing',
          'With a way back, on a phone',
          'A record named by its number, on a phone',
        ]);
        expect(
          part().getAllByRole('heading', { level: 2, name: DICTIONARIES[language].nav.staff }),
        ).toHaveLength(2);
        expect(
          part().getByRole('button', { name: DICTIONARIES[language].staff.add }),
        ).toBeDefined();
      }
    });

    it('the Formats state draws a price, a number’s marks, a day and a time in the picked language', async () => {
      const at = Date.UTC(2026, 10, 22, 13, 5, 9);
      open(`${BASE}/foundations/values`);
      const formats = () => within(part().getByRole('figure', { name: 'Formats' }));
      for (const language of ['vi', 'en'] as const) {
        if (language === 'en') await choose(LANGUAGE_NAMES.en);
        const marks = marksOf(language);
        expect(
          formats().getByText(
            DICTIONARIES[language].orders.money.replace('{{amount}}', priceOf(1250000, language)),
          ),
        ).toBeDefined();
        expect(
          formats().getByText(`1${marks.group}250${marks.group}000${marks.decimal}5`),
        ).toBeDefined();
        expect(formats().getByText(dayOf(at, language))).toBeDefined();
        expect(formats().getByText(timeOf(at, language))).toBeDefined();
      }
    });
  });

  it('the workbench: the top bar carries the title and the part’s path, and neither a tagline nor the page’s address', () => {
    open(`${BASE}/organisms/door-card`);

    expect(bar().getByRole('heading', { level: 1, name: 'Design system' })).toBeDefined();
    expect(bar().getByText('Organisms / Cards /')).toBeDefined();
    expect(bar().getByText('DoorCard')).toBeDefined();
    expect(screen.queryByText('Every part, one at a time')).toBeNull();
    expect(screen.queryByText(BASE)).toBeNull();
    // The colour theme and the sample language are in the bar.
    expect(bar().getAllByRole('combobox')).toHaveLength(2);
  });

  it('the workbench: a part with no kind has its group and name for a path, and an address naming no part has none', () => {
    open(`${BASE}/foundations/values`);
    expect(bar().getByText('Foundations /')).toBeDefined();
    expect(bar().getByText('Values')).toBeDefined();
    cleanup();

    open(`${BASE}/organisms/no-such-part`);
    expect(bar().queryByText(/\//)).toBeNull();
  });

  it('the workbench: the right column holds the part’s name, description, props, the Show switch and the states to pick, the theme picker being in the top bar', async () => {
    open(`${BASE}/organisms/door-card`);

    expect(about().getByRole('heading', { level: 2, name: 'DoorCard' })).toBeDefined();
    expect(about().getByText(/^A door’s card|^A door's card/)).toBeDefined();
    expect(about().getByRole('heading', { level: 3, name: 'Props' })).toBeDefined();
    expect(
      about().getByText(
        'name: string · logo?: string · drawn?: string · formatted?: string · description?: string · changed?: ChangedTexts · children: ReactNode',
      ),
    ).toBeDefined();
    expect(about().getByRole('heading', { level: 3, name: 'Show' })).toBeDefined();
    expect(bar().getByRole('combobox', { name: 'Colour theme' })).toBeDefined();
    expect(about().queryByRole('combobox')).toBeNull();
    expect(about().queryAllByRole('figure')).toHaveLength(0);

    await user.click(about().getByRole('button', { name: 'One at a time' }));
    expect(about().getByRole('button', { name: 'Login link' })).toBeDefined();
  });

  it('the right column puts the controls (Show, the states) before the part’s notes', async () => {
    open(`${BASE}/organisms/door-card`);
    await user.click(about().getByRole('button', { name: 'One at a time' }));

    const before = (first: HTMLElement, second: HTMLElement) =>
      Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const notes = [
      about().getByRole('heading', { level: 2, name: 'DoorCard' }),
      about().getByRole('heading', { level: 3, name: 'Props' }),
    ];
    const controls = [
      about().getByRole('heading', { level: 3, name: 'Show' }),
      about().getByRole('button', { name: 'All' }),
      about().getByRole('group', { name: 'States' }),
    ];
    for (const control of controls) {
      for (const note of notes) expect(before(control, note)).toBe(true);
    }
  });

  it('the workbench: each state is a plate on the stage with its name under it, outside the right column', () => {
    open(`${BASE}/organisms/door-card`);

    const plate = part().getByRole('figure', { name: 'Sign-in' });
    expect(
      within(plate).getByRole('link', { name: 'Sign-in' }).closest('figcaption'),
    ).not.toBeNull();
    expect(plate.closest('aside')).toBeNull();
  });

  it('the workbench: an address that names no part keeps the theme picker beside its message', () => {
    open(`${BASE}/organisms/no-such-part`);

    expect(screen.getByRole('combobox', { name: 'Colour theme' })).toBeDefined();
    expect(screen.queryByRole('complementary', { name: 'About this part' })).toBeNull();
  });

  it('an entry outside the three levels that names a part names a file of `parts/` that exports it, and the files with an entry are the page base’s, the branding’s and the re-read’s age', () => {
    /** The file of `parts/` that exports `name`, if any, among the sources given. */
    const fileOf = (name: string, sources: Record<string, unknown>) =>
      Object.keys(sources).find((path) =>
        new RegExp(`export function ${name}\\b`).test(String(sources[path])),
      );
    expect(fileOf('X', { a: 'export function X() {}' })).toBe('a');
    expect(fileOf('X', { a: 'export function XY() {}' })).toBeUndefined();

    // A page of the Pages group named in one word is a part; a kind of page has words and a space.
    const named = ENTRIES.filter(
      ({ group, name }) => group === 'Pages' && /^[A-Z][A-Za-z]+$/.test(name),
    );
    expect(named.length).toBeGreaterThan(0);
    for (const { name } of named) expect(fileOf(name, PARTS), name).toBeDefined();

    const files = [
      ...new Set(named.map(({ name }) => fileOf(name, PARTS)!.split('/').pop())),
    ].sort();
    // the page base's three (PageShell, DetailColumns, FieldPair), the branding four, CopyAge, FlowView, ProductStock, MadeDays, StepPeople, StepSheet, StockChoices and PickTable
    expect(files).toEqual([
      'BrandPreview.tsx',
      'CopyAge.tsx',
      'DetailCards.tsx',
      'FlowView.tsx',
      'IconPreview.tsx',
      'IdentityFields.tsx',
      'MadeDays.tsx',
      'OrderMessage.tsx',
      'PageShell.tsx',
      'PickTable.tsx',
      'PictureField.tsx',
      'ProductStock.tsx',
      'RecordOwn.tsx',
      'StepPeople.tsx',
      'StepSheet.tsx',
      'StockChoices.tsx',
    ]);
    expect(named.map(({ name }) => name).sort()).toEqual([
      'BrandPreview',
      'CopyAge',
      'DetailColumns',
      'FieldPair',
      'FlowView',
      'IconPreview',
      'IdentityFields',
      'MadeDays',
      'OrderMessage',
      'PageShell',
      'PickTable',
      'PictureField',
      'ProductStock',
      'RecordOwn',
      'StepPeople',
      'StepSheet',
      'StockChoices',
    ]);
  });

  it('every entry carries one to three use lines and one to three don’t-use lines', () => {
    expect(ENTRIES.length).toBeGreaterThan(0);
    for (const entry of ENTRIES) {
      for (const lines of [entry.useWhen, entry.dontUseWhen]) {
        expect(lines.length, entry.name).toBeGreaterThanOrEqual(1);
        expect(lines.length, entry.name).toBeLessThanOrEqual(3);
        for (const line of lines) expect(line.trim(), entry.name).not.toBe('');
      }
    }
  });
});
