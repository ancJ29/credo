import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { CREDO_COLOUR } from '@credo/shared';
import { DEMO_CONFIG } from '@credo/shared/demo';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../tests/open';
import { atWidth, type Width } from '../../tests/width';
import { DICTIONARIES, LANGUAGE_NAMES } from '../i18n';
import { Gallery, Part } from './Gallery';
import { ENTRIES, KIND_OF_PAGE, slugOf, type Entry } from './entries';
import { followedWords, heldWords } from './Charter';
import { GUIDELINE } from './guideline';
import { ContractPanel, FormMessageStates, PageStateStates } from './Contract';
import { CredoMantine } from './CredoMantine';
import { contrast, onBrand, onWhite, beforeOf, type Surface } from './onBrand';
import {
  HEADER_WASHES,
  ICON_SIZES,
  MENU_WASHES,
  ON_BRAND,
  RADII,
  ROLES,
  SIZES,
  SPACING,
  TONES,
  TYPE,
  WEIGHTS,
  WIDTHS,
} from './tokens';
import { credoVariables } from './cssVariables';
import { PALETTES } from './palettes';
import { shadesOf } from './appTheme';
import { PICTURE_ON_COLOUR } from './Photos';
import { SAMPLES } from './samples';
import { spokenName } from '../staffNames';
import { dayOf, timeOf } from '../day';
import { marksOf, priceOf } from '../number';

// Every component file of the three folders, by level and name: the list must hold each.
const FILES = Object.keys(
  import.meta.glob(['../components/*/*.tsx', '!../components/*/*.test.tsx']),
);
const found = FILES.map((path) => path.split('/').slice(-2)).map(([level, file]) => ({
  level: level,
  name: file.replace('.tsx', ''),
}));

// The files of `parts/` read as text: the entries outside the three levels name exports of them.
const PARTS = import.meta.glob(['../parts/*.tsx', '!../parts/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

// The same files read as text: each one's doc comment and props.
const SOURCES = import.meta.glob(['../components/*/*.tsx', '!../components/*/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const HEADINGS: Record<string, string> = {
  atoms: 'Atoms',
  molecules: 'Molecules',
  organisms: 'Organisms',
};

const BASE = '/48b74d079/gallery';
/** The confirm page's six states 241.4 added after the add page's two, in drawing order. */
/** The door card's states: the two it began with, the scan page's six after them, then 241.5's three for a company's sign-up. */
const DOOR_CARD_STATES = [
  'Sign-in',
  'Login link',
  'The camera',
  'A picture',
  'Paste the link',
  'Signed in',
  'A code refused',
  'No camera',
  'A company’s sign-up',
  'An address taken',
  'Sent for approval',
];

const NEW_PASSKEY_STATES = [
  'Your passkeys',
  'A removal asked',
  'A passkey removed',
  'Renaming a passkey',
  'No passkey yet',
  'A person’s passkeys',
  'Their removal asked',
];

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Gallery test />
    </MemoryRouter>,
  );
}

const list = () => within(screen.getByRole('navigation', { name: 'Parts' }));
const part = () => within(screen.getByRole('article'));
const bar = () => within(screen.getByRole('banner'));
/** A save bar plate: the bar is pinned to its frame's foot, so each plate is drawn in a PC frame and read there. */
const barIn = (name: string) => {
  const frame = part().getByTitle<HTMLIFrameElement>(`${name}, at the PC’s width`);
  atWidth('wide');
  act(() => {
    fireEvent.load(frame);
  });
  return within(frame.contentDocument!.body);
};
const about = () => within(screen.getByRole('complementary', { name: 'About this part' }));
// Each state is a figure named for it, so a sample's own headings are not taken for states.
const stateNames = () =>
  part()
    .getAllByRole('figure')
    .map((figure) => figure.getAttribute('aria-label'));

describe('Gallery', () => {
  it("writes the roles' variables the swatches read, as the app does", () => {
    open(`${BASE}/foundations/values`);

    const style = document.querySelector('style[data-mantine-styles]')?.textContent ?? '';
    const names = Object.keys(ROLES);
    expect(names.length).toBeGreaterThan(1);
    for (const name of names) expect(style).toContain(`--credo-${name}: `);
  });

  it('213 case 4: lists Start here, Foundations, Pages, Atoms, Molecules and Organisms in order, each with its count and every component file of its level', () => {
    open(`${BASE}/atoms/field-label`);

    const heads = list()
      .getAllByRole('heading')
      .map((heading) => heading.textContent);
    expect(heads).toEqual([
      'Start here',
      'Foundations',
      'Pages',
      'Atoms',
      'Molecules',
      'Organisms',
    ]);
    // A group the list shows is never empty.
    for (const head of heads) {
      expect(
        within(list().getByRole('region', { name: head ?? '' })).queryAllByRole('link').length,
      ).toBeGreaterThan(0);
    }
    expect(found.length).toBeGreaterThan(0);
    expect(list().getByRole('region', { name: 'Start here' }).textContent).toContain('1');
    expect(list().getByRole('region', { name: 'Foundations' }).textContent).toContain('8');
    for (const [level, heading] of Object.entries(HEADINGS)) {
      // A part to come has its entry and no file yet.
      const coming = ENTRIES.filter((entry) => entry.toCome && entry.group === heading);
      const files = [
        ...found.filter((file) => file.level === level),
        ...coming.map(({ name }) => ({ level, name })),
      ];
      const group = within(list().getByRole('region', { name: heading }));
      expect(group.getAllByRole('link')).toHaveLength(files.length);
      expect(group.getByText(String(files.length))).toBeDefined();
      for (const { name } of files) {
        expect(group.getByRole('link', { name })).toBeDefined();
      }
    }
  });

  it('atomic levels: each molecule imports an atom of ours, but the three named here, which hold none and move when next touched', () => {
    // The level test (`guideline.ts`): an atom holds no part of ours, a molecule at least one atom.
    const NO_ATOM = ['FormMessage', 'SectionTitle', 'TickGroup'];
    const holdsAtom = (source: string) => /from '\.\.\/atoms\//.test(source);
    expect(holdsAtom("import { Tag } from '../atoms/Tag';")).toBe(true);
    expect(holdsAtom("import { Table } from '@mantine/core';")).toBe(false);
    const molecules = found.filter((file) => file.level === 'molecules').map(({ name }) => name);
    expect(molecules.length).toBeGreaterThan(5);
    const bare = molecules.filter(
      (name) => !holdsAtom(String(SOURCES[`../components/molecules/${name}.tsx`])),
    );
    expect(bare).toEqual(NO_ATOM);
  });

  it('5: a part’s address opens that part alone, with its group, name, description, props and states', () => {
    open(`${BASE}/organisms/door-card`);

    expect(part().getByRole('heading', { level: 2, name: 'DoorCard' })).toBeDefined();
    expect(part().getByText(/^A door’s card|^A door's card/)).toBeDefined();
    expect(
      part().getByText(
        'name: string · logo?: string · formatted?: string · description?: string · changed?: ChangedTexts · children: ReactNode',
      ),
    ).toBeDefined();
    expect(stateNames()).toEqual(DOOR_CARD_STATES);
    expect(screen.queryByRole('heading', { level: 2, name: 'FieldLabel' })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('213 case 5: the bare address opens the charter and the list marks it current', () => {
    open(BASE);

    expect(part().getByRole('heading', { level: 2, name: 'The charter' })).toBeDefined();
    expect(list().getByRole('link', { name: 'The charter' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(list().getByRole('link', { name: 'Values' }).getAttribute('aria-current')).toBeNull();
    expect(
      list().getByRole('link', { name: 'FieldLabel' }).getAttribute('aria-current'),
    ).toBeNull();
  });

  it('213 case 7: the charter draws its words from guideline.ts, the same text', () => {
    open(BASE);

    const { goal, credo, readers, lookHere, rules } = GUIDELINE.charter;
    expect(readers).toHaveLength(2);
    expect(lookHere.length).toBeGreaterThan(1);
    expect(rules.length).toBeGreaterThan(1);
    const plate = within(part().getByRole('figure', { name: 'The charter' }));
    expect(plate.getByText(goal)).toBeDefined();
    expect(plate.getByText(credo)).toBeDefined();
    for (const { reader, does } of readers) {
      expect(plate.getByText(`${reader}.`)).toBeDefined();
      expect(plate.getByText(does, { exact: false })).toBeDefined();
    }
    for (const { need, where } of lookHere) {
      expect(plate.getByText(`${need}.`)).toBeDefined();
      expect(plate.getByText(where, { exact: false })).toBeDefined();
    }
    for (const rule of rules) {
      expect(plate.getByText(rule.says)).toBeDefined();
      expect(plate.getByText(rule.why)).toBeDefined();
    }
    // Each rule's caption says what holds it and whether the app follows it.
    expect(plate.getAllByText(/^Held by /)).toHaveLength(rules.length);
    const unmet = rules.filter((rule) => rule.followed !== 'yes');
    expect(unmet.length).toBeGreaterThan(0);
    expect(plate.getAllByText(/The app follows it\.$/)).toHaveLength(rules.length - unmet.length);
    expect(plate.getAllByText(/Not yet: open item \d+ moves it\.$/)).toHaveLength(unmet.length);
  });

  it('7: an address that names no part says so beside the list and draws no part', () => {
    open(`${BASE}/atoms/nothing-here`);

    expect(screen.getByRole('status').textContent).toContain('No part has this address');
    expect(screen.queryByRole('article')).toBeNull();
    expect(list().getAllByRole('link').length).toBeGreaterThan(0);
    expect(list().queryAllByRole('link', { current: 'page' })).toHaveLength(0);
  });

  // Walks every entry: 30 s (item 671). One test a level, so each walks a share of the files.
  // Alone on the Mac the levels took 3.0 s (atoms), 1.7 s and 1.3 s; atoms took 5.9 s under the
  // gate's load (cmd-bc9ee9); the runner's whole ui step ran about six times slower than the Mac's
  // (527 s against 85 s, 2026-12-01), so atoms would take about 18 s there: 30 s keeps the margin.
  it.each([...new Set(Object.keys(SOURCES).map((path) => path.split('/').slice(-2)[0]))])(
    '8: each component’s description and props in the table are its file’s doc comment and props, %s',
    async (level) => {
      const user = userEvent.setup();
      open(BASE);

      for (const [path, source] of Object.entries(SOURCES).filter(
        ([each]) => each.split('/').slice(-2)[0] === level,
      )) {
        const text = source;
        const name = path.split('/').pop()!.replace('.tsx', '');
        const docMatch = /\/\*\* ([\s\S]*?) \*\/\nexport function/.exec(text);
        expect(
          docMatch,
          `${path}: a one-block doc comment over \`export function\``,
        ).not.toBeNull();
        const typedMatch = /export function \w+\(\{[^}]*\}: \{([\s\S]*?)\}\) \{/.exec(text);
        expect(typedMatch, `${path}: props typed inline as \`({ ... }: { ... })\``).not.toBeNull();
        const doc = docMatch![1];
        const typed = typedMatch![1];
        const props = typed
          .split(/;|\n/)
          .map((line) => line.trim())
          .filter((line) => line !== '')
          .join(' · ');

        await user.click(list().getByRole('link', { name }));
        expect(part().getByText(doc)).toBeDefined();
        expect(part().getByText(props)).toBeDefined();
      }
    },
    30_000,
  );

  it('9: on a part of two states or more “One at a time” shows one state and a row to pick another; a part of one state has no switch; another part opens on all states', async () => {
    const user = userEvent.setup();
    open(`${BASE}/organisms/door-card`);

    expect(stateNames()).toEqual(DOOR_CARD_STATES);
    await user.click(screen.getByRole('button', { name: 'One at a time' }));
    expect(stateNames()).toEqual(['Sign-in']);
    await user.click(screen.getByRole('button', { name: 'Login link' }));
    expect(stateNames()).toEqual(['Login link']);
    await user.click(screen.getByRole('button', { name: 'Side by side' }));
    expect(stateNames()).toEqual(DOOR_CARD_STATES);

    await user.click(screen.getByRole('button', { name: 'One at a time' }));
    await user.click(list().getByRole('link', { name: 'PageHeader' }));
    expect(stateNames()).toEqual([
      'With actions',
      'Title only',
      'With status and subtitle',
      'A person',
      'On a phone',
      'A person on a phone',
    ]);

    await user.click(list().getByRole('link', { name: 'FieldLabel' }));
    expect(screen.queryByRole('button', { name: 'One at a time' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Side by side' })).toBeNull();
  });

  it('10: the door heading, the logo tile and the page header each draw the state the mock adds', () => {
    open(`${BASE}/atoms/door-heading`);
    expect(stateNames()).toEqual(['With subtitle', 'Title only']);
    expect(part().getAllByRole('heading', { level: 2, name: /^Đăng nhập/ })).toHaveLength(2);
    expect(part().getAllByText(/^Quét mã QR hoặc/)).toHaveLength(1);
  });

  it('10: the logo tile with no logo draws nothing, and the page header draws its title only', () => {
    open(`${BASE}/atoms/logo-tile`);
    expect(stateNames()).toEqual(['With a logo', 'No logo']);
    expect(part().getAllByRole('img')).toHaveLength(1);
    expect(part().getByText('draws nothing')).toBeDefined();
  });

  it('10: the page header draws its title alone beside the one with an action', () => {
    open(`${BASE}/organisms/page-header`);
    expect(
      part().getAllByRole('heading', { level: 2, name: DICTIONARIES.vi.nav.staff }),
    ).toHaveLength(2);
    expect(part().getAllByRole('button', { name: DICTIONARIES.vi.staff.add })).toHaveLength(1);
  });

  it('11: draws the gradient button, the default button and the divider worded “hoặc” under their part', () => {
    open(`${BASE}/foundations/mantine-in-the-theme`);

    expect(stateNames()).toEqual([
      'Button, field, badge',
      'Gradient button',
      'Default button',
      'Labelled divider',
    ]);
    expect(part().getByRole('button', { name: 'Quét mã QR' })).toBeDefined();
    expect(part().getByRole('button', { name: 'Nhập mã thủ công' })).toBeDefined();
    expect(part().getByText('hoặc')).toBeDefined();
    expect(part().getByRole('button', { name: SAMPLES.vi.save })).toBeDefined();
    expect(part().getByRole('textbox', { name: DICTIONARIES.vi.staff.colName })).toBeDefined();
  });

  it('231 case 5: Fields draws the seven kinds each with a label and a hint, an error and read-only, and the staff list’s filter bar', () => {
    open(`${BASE}/foundations/fields`);

    expect(stateNames()).toEqual([
      'Text',
      'Password',
      'Number',
      'Long text',
      'Drop-down',
      'File',
      'Colour',
      'Filter bar',
      'Filters folded',
    ]);
    const { vi } = DICTIONARIES;
    const kinds = [
      ['Text', vi.addPerson.code, vi.addPerson.codeHint, vi.addPerson.codeInvalid],
      ['Password', vi.auth.password, SAMPLES.vi.passwordHint, vi.auth.refused],
      ['Number', vi.lists.columns.price, vi.lists.write.price, vi.lists.products.priceInvalid],
      ['Long text', vi.lists.columns.note, vi.import.writeNote, vi.lists.products.noteTooLong],
      ['Drop-down', vi.addPerson.department, SAMPLES.vi.departmentHint, SAMPLES.vi.departmentError],
      ['File', vi.import.file, vi.import.fileHint, vi.import.unreadable],
      ['Colour', vi.settings.colourBrand, SAMPLES.vi.colourHint, SAMPLES.vi.colourError],
    ];
    for (const [name, label, hint, error] of kinds) {
      const plate = within(part().getByRole('figure', { name }));
      expect(plate.getAllByText(label), name).toHaveLength(3);
      expect(plate.getByText(hint), name).toBeDefined();
      expect(plate.getByText(error), name).toBeDefined();
      const figure = part().getByRole('figure', { name });
      // A file field is read-only as Mantine draws it: its button is disabled.
      const readOnly = name === 'File' ? 'button[disabled]' : '[readonly]';
      expect(figure.querySelectorAll(readOnly), name).toHaveLength(1);
      expect(figure.querySelectorAll('[data-error]').length, name).toBeGreaterThan(0);
    }
    const bar = within(part().getByRole('figure', { name: 'Filter bar' }));
    expect(bar.getByRole('textbox', { name: vi.staff.search })).toBeDefined();
    for (const name of [vi.staff.status, vi.staff.filterDepartment, vi.staff.filterPosition]) {
      expect(bar.getByRole('combobox', { name }), name).toBeDefined();
    }
    const folded = within(part().getByRole('figure', { name: 'Filters folded' }));
    expect(folded.getByRole('textbox', { name: vi.staff.search })).toBeDefined();
    expect(folded.getByRole('button', { name: vi.staff.filters })).toBeDefined();
  });

  it('231 case 6: DataTable draws an order’s lines under a bold total and a list whose names are links, in the picked language', () => {
    open(`${BASE}/molecules/data-table`);

    expect(stateNames()).toEqual(['Order lines', 'A list']);
    const { vi } = DICTIONARIES;
    const lines = within(part().getByRole('figure', { name: 'Order lines' }));
    for (const heading of [vi.orders.product, vi.orders.quantity, vi.orders.amount]) {
      expect(lines.getByRole('columnheader', { name: heading }), heading).toBeDefined();
    }
    const total = lines.getByRole('cell', { name: vi.orders.total }).closest('tr')!;
    expect(total.closest('tfoot')).not.toBeNull();
    expect(lines.getByRole('cell', { name: SAMPLES.vi.lines[0].name })).toBeDefined();
    const list = within(part().getByRole('figure', { name: 'A list' }));
    expect(list.getAllByRole('link').map((link) => link.textContent)).toEqual(
      SAMPLES.vi.people.map((person) => person.name),
    );
    expect(list.queryByRole('cell', { name: vi.orders.total })).toBeNull();
  });

  it('231 case 7: Panel draws a titled panel and an untitled one, in the picked language', () => {
    open(`${BASE}/organisms/panel`);

    expect(stateNames()).toEqual(['With a title', 'No title', 'Named']);
    const { vi } = DICTIONARIES;
    const titled = within(part().getByRole('figure', { name: 'With a title' }));
    expect(titled.getByRole('heading', { level: 3, name: vi.settings.basics })).toBeDefined();
    expect(titled.getByText(SAMPLES.vi.shop)).toBeDefined();
    const plain = within(part().getByRole('figure', { name: 'No title' }));
    expect(plain.queryByRole('heading')).toBeNull();
    expect(plain.getByText(SAMPLES.vi.changesKept)).toBeDefined();
    const named = within(part().getByRole('figure', { name: 'Named' }));
    expect(named.getByLabelText(vi.services.storage)).toBeDefined();
    expect(plain.queryByLabelText(vi.services.storage)).toBeNull();
  });

  it('231 case 8: Choices draws the tick boxes, the switches, the one-of-many list and the segmented pick, each in the settings page’s and the permission editor’s words', () => {
    open(`${BASE}/foundations/choices`);

    expect(stateNames()).toEqual(['Tick boxes', 'Switches', 'One of many', 'Segmented pick']);
    const { vi } = DICTIONARIES;
    const plate = (name: string) => within(part().getByRole('figure', { name }));

    const ticks = plate('Tick boxes');
    const languages = ticks.getByRole('group', { name: vi.settings.languages });
    expect(within(languages).getAllByRole('checkbox')).toHaveLength(2);
    expect(
      within(languages).getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.vi })
        .checked,
    ).toBe(true);
    expect(
      within(languages).getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.en })
        .checked,
    ).toBe(false);
    expect(ticks.getByRole('checkbox', { name: vi.permissions.orders_canEdit })).toBeDefined();
    expect(
      ticks.getByText(vi.permissions.needs.replace('{{what}}', vi.permissions.orders_canView)),
    ).toBeDefined();

    const switches = plate('Switches').getAllByRole<HTMLInputElement>('switch');
    expect(switches.map((box) => box.checked)).toEqual([true, false, false]);
    for (const name of [vi.settings.whiteHeader, vi.settings.whiteMenu, vi.settings.menuIcons]) {
      expect(plate('Switches').getByRole('switch', { name }), name).toBeDefined();
    }

    const palettes = plate('One of many').getAllByRole<HTMLInputElement>('radio');
    expect(palettes).toHaveLength(PALETTES.length);
    expect(palettes.filter((radio) => radio.checked)).toHaveLength(1);
    expect(
      plate('One of many').getByRole('radio', { name: vi.settings.palettes.steel }),
    ).toBeDefined();

    const pick = plate('Segmented pick').getAllByRole<HTMLInputElement>('radio');
    expect(pick).toHaveLength(3);
    expect(pick.filter((radio) => radio.checked).map((radio) => radio.value)).toEqual(['inherit']);
    for (const name of [vi.permissions.inherit, vi.permissions.allow, vi.permissions.refuse]) {
      expect(plate('Segmented pick').getByRole('radio', { name }), name).toBeDefined();
    }
  });

  it('231 case 9: MenuRow draws a way on with its icon, words and arrow, and an act with none', async () => {
    open(`${BASE}/atoms/menu-row`);

    expect(stateNames()).toEqual(['A way on', 'An act']);
    const { vi: words } = DICTIONARIES;
    const way = within(part().getByRole('figure', { name: 'A way on' }));
    for (const name of [words.nav.settings, words.nav.staff]) {
      const row = way.getByRole('link', { name });
      expect(row.getAttribute('href')).toBe('/48b74d079/gallery/atoms/menu-row');
      expect(row.querySelectorAll('svg')).toHaveLength(2);
    }
    const act = within(part().getByRole('figure', { name: 'An act' }));
    const out = act.getByRole('button', { name: words.user.signOut });
    expect(out.querySelector('svg')).toBeNull();
    await userEvent.click(out);
    expect(out).toBeDefined();
  });

  it('231 case 11: Tag draws its words in the brand’s tone and in each meaning’s', () => {
    open(`${BASE}/atoms/tag`);

    expect(stateNames()).toEqual(['In the brand’s tone', 'In a meaning’s tone']);
    const { vi: words } = DICTIONARIES;
    const brand = within(part().getByRole('figure', { name: 'In the brand’s tone' }));
    expect(brand.getByText(words.team.you)).toBeDefined();
    expect(brand.getByText(words.permissions.custom)).toBeDefined();
    const meant = within(part().getByRole('figure', { name: 'In a meaning’s tone' }));
    for (const [word, tone] of [
      [words.services.answers, TONES.success],
      [words.services.silent, TONES.danger],
      [words.services.unseen, TONES.info],
      [words.services.differs, TONES.warning],
    ])
      expect(meant.getByText(word).closest('[style]')?.getAttribute('style'), word).toContain(
        `--mantine-color-${tone}-`,
      );
  });

  it('LanguageRow draws the row over the picked language, and a choice in its list changes the language', async () => {
    open(`${BASE}/molecules/language-row`);

    expect(stateNames()).toEqual(['Two languages']);
    // drawn in a phone-width frame, where the row is shown (it is hidden from the tablet up)
    const phone = part().getByTitle<HTMLIFrameElement>('Two languages, at the phone’s width');
    atWidth('phone');
    act(() => {
      fireEvent.load(phone);
    });
    const figure = within(phone.contentDocument!.body);
    const row = (language: 'en' | 'vi') =>
      figure.getByRole('button', { name: new RegExp(DICTIONARIES[language].user.language) });
    fireEvent.click(row('vi'));
    fireEvent.click(figure.getByRole('radio', { name: LANGUAGE_NAMES.en }));
    await waitFor(() => expect(figure.queryByRole('dialog')).toBeNull());
    expect(row('en').textContent).toContain(LANGUAGE_NAMES.en);
    // the sheet's close leaves the language as it is
    fireEvent.click(row('en'));
    fireEvent.click(figure.getByRole('button', { name: DICTIONARIES.en.parts.close }));
    await waitFor(() => expect(figure.queryByRole('dialog')).toBeNull());
    expect(row('en').textContent).toContain(LANGUAGE_NAMES.en);
  });

  it('231 case 10 and 16: CopyText draws a button alone and the button in its read-only field', async () => {
    open(`${BASE}/molecules/copy-text`);

    expect(stateNames()).toEqual(['Alone in a row', 'In its field']);
    const { vi: words } = DICTIONARIES;
    const alone = within(part().getByRole('figure', { name: 'Alone in a row' }));
    expect(alone.queryByRole('textbox')).toBeNull();
    expect(alone.getByRole('button', { name: `${words.operator.copy}: ${words.operator.link}` }));
    const field = within(part().getByRole('figure', { name: 'In its field' }));
    const input = field.getByRole<HTMLInputElement>('textbox', { name: words.operator.link });
    expect(input.readOnly).toBe(true);
    expect(input.value).toBe('https://an-phat.example/login');
    await userEvent.click(
      field.getByRole('button', { name: `${words.operator.copy}: ${words.operator.link}` }),
    );
    expect(
      field.getByRole('button', { name: `${words.operator.copied}: ${words.operator.link}` }),
    ).toBeDefined();
  });

  it('241.1 case 17: DoorPage draws a company’s door with its switch, credo’s own with no logo, and a door of one language with no switch; the switch changes the picked language', async () => {
    const user = userEvent.setup();
    open(`${BASE}/organisms/door-page`);

    expect(part().getByRole('heading', { level: 2, name: 'DoorPage' })).toBeDefined();
    expect(stateNames()).toEqual([
      'Company, two languages',
      'Credo, no logo',
      'One language, no switch',
      'An address with no company',
      'Waiting for approval',
    ]);
    const plate = (name: string) => within(part().getByRole('figure', { name }));
    const switchOf = (name: string) =>
      plate(name).queryByRole('group', { name: DICTIONARIES.vi.user.language });
    expect(switchOf('Company, two languages')).not.toBeNull();
    expect(switchOf('Credo, no logo')).not.toBeNull();
    expect(switchOf('One language, no switch')).toBeNull();
    // The company's card holds its logo, credo's holds none.
    expect(
      plate('Company, two languages')
        .getAllByRole('img')
        .filter((each) => each.tagName === 'IMG'),
    ).toHaveLength(1);
    expect(
      plate('Credo, no logo')
        .queryAllByRole('img')
        .filter((each) => each.tagName === 'IMG'),
    ).toHaveLength(0);
    expect(plate('Credo, no logo').getByText('Credo')).toBeDefined();
    // Each of the three door plates' cards sits in a screen the brand's gradient sweeps; the two after them are 241.5's, with no field.
    for (const name of stateNames().slice(0, 3)) {
      const screenOf = plate(name!)
        .getByRole('textbox')
        .closest<HTMLElement>('[style*="gradient"]');
      expect(screenOf, name!).not.toBeNull();
    }
    // Pressing English in the first plate changes the words of every plate.
    const first = within(switchOf('Company, two languages')!);
    expect(
      first.getByRole('button', { name: LANGUAGE_NAMES.vi }).getAttribute('aria-current'),
    ).toBe('true');
    await user.click(first.getByRole('button', { name: LANGUAGE_NAMES.en }));
    expect(
      first.getByRole('button', { name: LANGUAGE_NAMES.en }).getAttribute('aria-current'),
    ).toBe('true');
    expect(
      plate('One language, no switch').getByRole('heading', {
        level: 2,
        name: DICTIONARIES.en.auth.title,
      }),
    ).toBeDefined();
  });

  it('241.1 case 17: DoorCard’s Sign-in state holds the dictionary’s tick, ticked, in Vietnamese and in English', () => {
    window.localStorage.clear();
    const vi = open(`${BASE}/organisms/door-card`);

    expect(DICTIONARIES.en.auth.remember).toBe('Remember me');
    expect(DICTIONARIES.vi.auth.remember).toBe('Ghi nhớ đăng nhập');
    const signIn = () => within(part().getByRole('figure', { name: 'Sign-in' }));
    const tick = (name: string) => signIn().getByRole<HTMLInputElement>('checkbox', { name });
    expect(tick(DICTIONARIES.vi.auth.remember).checked).toBe(true);
    vi.unmount();
    window.localStorage.setItem('credo-gallery-language', 'en');
    open(`${BASE}/organisms/door-card`);
    expect(tick(DICTIONARIES.en.auth.remember).checked).toBe(true);
    window.localStorage.clear();
  });

  it('241.2 case 21: the gallery draws the card’s passkey button under or, the menu’s line and the add page’s two states in the dictionary’s words', async () => {
    window.localStorage.clear();
    const { vi: words, en } = DICTIONARIES;
    // 1. The card: the dictionary’s "or" and passkey button, no sample link button, in Vietnamese.
    const card = open(`${BASE}/organisms/door-card`);
    const signIn = () => within(part().getByRole('figure', { name: 'Sign-in' }));
    expect(words.auth.passkey).toBe('Đăng nhập bằng khóa truy cập');
    expect(en.auth.passkey).toBe('Sign in with a passkey');
    expect(signIn().getByText(words.auth.or)).toBeDefined();
    const press = signIn().getByRole('button', { name: words.auth.passkey });
    expect(press.getAttribute('data-variant')).toBe('default');
    expect(signIn().queryByRole('button', { name: 'Dùng đường dẫn đăng nhập' })).toBeNull();
    card.unmount();
    // 2. The menu: "Add a passkey" after "Change password", before sign-out, on the person menu.
    open(`${BASE}/foundations/menus`);
    const person = within(part().getByRole('figure', { name: 'Person menu' }));
    await userEvent.click(person.getByRole('button', { name: SAMPLES.vi.person }));
    expect(person.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.password,
      words.user.passkey,
      words.user.signOut,
    ]);
    cleanup();
    // 3. The menu page: the same line, a row to /passkey, in English.
    const menu = ENTRIES.find((each) => each.name === 'The menu page')!;
    drawn(menu);
    const frame = part().getByTitle<HTMLIFrameElement>('The company’s More, at the phone’s width');
    act(() => {
      fireEvent.load(frame);
    });
    expect(
      [...frame.contentDocument!.body.querySelectorAll('a[href], button')].map((row) => [
        row.textContent,
        row.getAttribute('href'),
      ]),
    ).toContainEqual([en.user.passkey, '/passkeys']);
    cleanup();
    // 4. The confirm page: two phone states, the one press to add, then the added message.
    const confirm = ENTRIES.find((each) => each.name === 'The confirm page')!;
    expect(confirm.states.map((state) => state.name)).toEqual([
      'A delete',
      'A change',
      'Made',
      'A passkey to add',
      'A passkey added',
      ...NEW_PASSKEY_STATES,
    ]);
    expect(confirm.states.slice(3, 5).map((state) => 'phone' in state && state.phone)).toEqual([
      true,
      true,
    ]);
    drawn(confirm);
    const bodyOf = (name: string) => {
      const phone = part().getByTitle<HTMLIFrameElement>(`${name}, at the phone’s width`);
      act(() => {
        fireEvent.load(phone);
      });
      return within(phone.contentDocument!.body);
    };
    const toAdd = bodyOf('A passkey to add');
    expect(toAdd.getByRole('heading', { level: 2, name: en.ownPasskey.title })).toBeDefined();
    expect(toAdd.getByText(en.ownPasskey.text)).toBeDefined();
    const add = toAdd.getByRole('button', { name: en.ownPasskey.submit });
    expect(add.getAttribute('data-variant')).toBe('filled');
    expect(toAdd.getAllByRole('button')).toHaveLength(1);
    expect(toAdd.getByRole('link', { name: en.ownPasskeys.title }).getAttribute('href')).toBe(
      '/passkeys',
    );
    expect(toAdd.queryByRole('status')).toBeNull();
    const added = bodyOf('A passkey added');
    expect(added.getByRole('status').textContent).toContain(en.ownPasskey.added);
    expect(added.getByText(en.ownPasskey.addedText)).toBeDefined();
    expect(added.queryByRole('button', { name: en.ownPasskey.submit })).toBeNull();
    expect(added.getByRole('link', { name: en.ownPasskeys.title }).getAttribute('href')).toBe(
      '/passkeys',
    );
    expect(words.ownPasskey.submit).toBe('Thêm khóa truy cập');
    expect(words.user.passkey).toBe('Khóa truy cập');
    expect(en.user.passkey).toBe('Passkeys');
  });

  it('241.4 case 18: the gallery draws the passkey list’s states, the removal’s question and the person’s panel in the dictionary’s words', async () => {
    const { en, vi: words } = DICTIONARIES;
    const confirm = ENTRIES.find((each) => each.name === 'The confirm page')!;
    expect(confirm.states.slice(5).map((state) => state.name)).toEqual(NEW_PASSKEY_STATES);
    expect(confirm.states.slice(5).map((state) => 'phone' in state && state.phone)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    drawn(confirm);
    const bodyOf = (name: string, phone: boolean) => {
      if (!phone) return within(part().getByRole('figure', { name }));
      const frame = part().getByTitle<HTMLIFrameElement>(`${name}, at the phone’s width`);
      act(() => {
        fireEvent.load(frame);
      });
      return within(frame.contentDocument!.body);
    };
    // 1. The list: the heading, what a passkey is, three rows by name, added and last used, each its Rename and Remove.
    const list = bodyOf('Your passkeys', true);
    expect(list.getByRole('heading', { level: 2, name: en.ownPasskeys.title })).toBeDefined();
    expect(list.getByText(en.ownPasskeys.text)).toBeDefined();
    expect(list.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      en.passkey.colKey,
      en.passkey.colAdded,
      en.passkey.colLastUsed,
      '',
    ]);
    expect(list.getAllByRole('row')).toHaveLength(4);
    expect(list.getAllByRole('row')[1].textContent).toContain('iPhone · Safari');
    expect(list.getAllByRole('row')[2].textContent).toContain(en.passkey.never);
    // The key in use carries its tag, once; one made before names reads by its day, in Vietnamese beside it.
    expect(list.getAllByRole('row')[1].textContent).toContain(en.passkey.inUse);
    expect(list.getAllByText(en.passkey.inUse)).toHaveLength(1);
    expect(list.getAllByRole('row')[3].textContent).toContain(
      en.passkey.keyOf.replace('{{day}}', dayOf(Date.UTC(2026, 10, 20, 12), 'en')),
    );
    expect(
      list.getAllByRole('button', { name: new RegExp(`^${en.ownPasskeys.remove}`) }),
    ).toHaveLength(3);
    const renames = list.getAllByRole('button', { name: new RegExp(`^${en.passkey.rename}`) });
    expect(renames).toHaveLength(3);
    expect(
      renames[0].compareDocumentPosition(
        list.getAllByRole('button', { name: new RegExp(`^${en.ownPasskeys.remove}`) })[0],
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(list.queryByRole('textbox', { name: en.passkey.renameLabel })).toBeNull();
    fireEvent.click(renames[0]);
    expect(list.getByRole('textbox', { name: en.passkey.renameLabel })).toBeDefined();
    fireEvent.click(list.getByRole('button', { name: en.parts.cancel }));
    await waitFor(() =>
      expect(list.queryByRole('textbox', { name: en.passkey.renameLabel })).toBeNull(),
    );
    expect(list.queryByText(en.ownPasskeys.removeAsk)).toBeNull();
    expect(list.queryByRole('status')).toBeNull();
    // 2. The question: what removing does, the press and the way to keep it.
    const asked = bodyOf('A removal asked', true);
    expect(asked.getByText(en.ownPasskeys.removeAsk)).toBeDefined();
    expect(
      asked
        .getByRole('button', { name: en.ownPasskeys.removeConfirm })
        .getAttribute('data-variant'),
    ).toBe('filled');
    expect(asked.getByRole('button', { name: en.ownPasskeys.removeCancel })).toBeDefined();
    // 3. Removed: the message, one row fewer.
    const removed = bodyOf('A passkey removed', true);
    expect(removed.getByRole('status').textContent).toContain(en.ownPasskeys.removed);
    expect(removed.getAllByRole('row')).toHaveLength(3);
    expect(removed.queryByText(en.ownPasskeys.removeAsk)).toBeNull();
    // 4. Renaming: the box over the page, holding the name, the way to save and to leave.
    const renaming = bodyOf('Renaming a passkey', true);
    const box = renaming.getByRole('textbox', { name: en.passkey.renameLabel });
    expect((box as HTMLInputElement).value).toBe('iPhone · Safari');
    expect(renaming.getByRole('button', { name: en.parts.save })).toBeDefined();
    expect(renaming.getByRole('button', { name: en.parts.cancel })).toBeDefined();
    fireEvent.click(renaming.getByRole('button', { name: en.parts.save }));
    await waitFor(() =>
      expect(renaming.queryByRole('textbox', { name: en.passkey.renameLabel })).toBeNull(),
    );
    expect(words.passkey.inUse).toBe('Khóa đang dùng');
    expect(words.passkey.rename).toBe('Đổi tên');
    // 5. None yet: the line and the way to add, no table.
    const none = bodyOf('No passkey yet', true);
    expect(none.getByText(en.ownPasskeys.none)).toBeDefined();
    expect(none.queryByRole('table')).toBeNull();
    expect(none.getByRole('link', { name: en.ownPasskey.submit }).getAttribute('href')).toBe(
      '/passkey',
    );
    // 6. The root's passkeys line on the Sign-in tab, then its confirm, pressed open, at a PC's width.
    const name = spokenName({ name: SAMPLES.en.person, shortName: undefined });
    const panel = bodyOf('A person’s passkeys', false);
    expect(panel.getByRole('heading', { name: en.person.passkeysTitle })).toBeDefined();
    expect(panel.getByText(en.person.passkeysCount).parentElement?.textContent).toContain('2');
    expect(panel.getByText(en.person.passkeysText.replace('{{name}}', name))).toBeDefined();
    expect(panel.getByRole('button', { name: en.person.passkeysRemoveAll })).toBeDefined();
    expect(panel.queryByRole('button', { name: en.person.passkeysCancel })).toBeNull();
    const theirs = bodyOf('Their removal asked', false);
    expect(theirs.queryByRole('button', { name: en.person.passkeysCancel })).toBeNull();
    fireEvent.click(
      theirs.getByRole('button', { name: en.person.passkeysAsk.replace('{{name}}', name) }),
    );
    expect(
      theirs.getByRole('button', { name: en.person.passkeysConfirm.replace('{{name}}', name) }),
    ).toBeDefined();
    expect(theirs.getByRole('button', { name: en.person.passkeysCancel })).toBeDefined();
    fireEvent.click(theirs.getByRole('button', { name: en.person.passkeysCancel }));
    expect(theirs.queryByRole('button', { name: en.person.passkeysCancel })).toBeNull();
    // 7. The words: Vietnamese beside English, and the removal's question names the other devices.
    expect(words.ownPasskeys.title).toBe('Khóa truy cập');
    expect(words.person.passkeysCancel).toBe('Hủy');
    expect(en.ownPasskeys.removeAsk).toContain('other devices will be signed out');
    expect(en.person.passkeysFailed).toContain("Couldn't remove");
  });

  it('241.5 case 19: the gallery draws the sign-up’s three states, the unknown and waiting screens and the console’s waiting rows in the dictionary’s words', () => {
    window.localStorage.clear();
    const { vi: words } = DICTIONARIES;
    const fill = (text: string, values: Record<string, string>) =>
      Object.entries(values).reduce((made, [name, v]) => made.replaceAll(`{{${name}}}`, v), text);
    const NAME = 'Gạch Men Phú Quý';
    // 1. The door card's three: the form, the address taken, the card sent.
    open(`${BASE}/organisms/door-card`);
    const card = (name: string) => within(part().getByRole('figure', { name }));
    expect(stateNames().slice(8)).toEqual(DOOR_CARD_STATES.slice(8));
    const form = card('A company’s sign-up');
    expect(form.getByRole('heading', { name: words.signUp.title })).toBeDefined();
    expect(form.getByText(words.signUp.intro)).toBeDefined();
    for (const label of [
      words.signUp.name,
      words.signUp.code,
      words.signUp.contactName,
      words.signUp.contactPhone,
    ]) {
      expect(form.getByRole('textbox', { name: label }), label).toBeDefined();
    }
    expect(form.getByLabelText(words.signUp.password, { exact: false })).toBeDefined();
    expect(form.getByText(words.signUp.codeHint)).toBeDefined();
    expect(form.getByRole('button', { name: words.signUp.submit })).toBeDefined();
    expect(form.queryByText(words.signUp.taken)).toBeNull();
    const taken = card('An address taken');
    expect(taken.getByText(words.signUp.taken)).toBeDefined();
    expect(taken.getByRole('button', { name: words.signUp.submit })).toBeDefined();
    const sent = card('Sent for approval');
    expect(sent.getByRole('heading', { name: words.signUp.sentTitle })).toBeDefined();
    expect(
      sent.getByText(fill(words.signUp.sentText, { name: NAME, address: 'phu-quy.example.test' })),
    ).toBeDefined();
    expect(sent.queryByRole('textbox')).toBeNull();
    cleanup();
    // 2. The unknown address and the waiting screen, on the door's page.
    const doorPage = ENTRIES.find((each) => each.name === 'DoorPage')!;
    expect(doorPage.states.slice(3).map((state) => state.name)).toEqual([
      'An address with no company',
      'Waiting for approval',
    ]);
    drawn(doorPage);
    // The door plates' language is the one the page last picked, which an earlier test may have
    // changed: read it off the plate.
    const unknown = card('An address with no company');
    const shown = unknown.getAllByRole('heading', { level: 2 })[0]?.textContent;
    const dict = shown === DICTIONARIES.en.unknownClient.title ? DICTIONARIES.en : words;
    expect(unknown.getByText(dict.unknownClient.title)).toBeDefined();
    expect(unknown.getByRole('link', { name: dict.signUp.title }).getAttribute('href')).toBe(
      '/sign-up',
    );
    const waiting = card('Waiting for approval');
    expect(waiting.getByRole('heading', { name: dict.signUp.waitingTitle })).toBeDefined();
    expect(waiting.getByText(dict.signUp.waitingText)).toBeDefined();
    expect(waiting.queryByRole('link')).toBeNull();
    cleanup();
    // 3. The list page's two: the waiting rows above the companies, and a refusal asked.
    const list = ENTRIES.find((each) => each.name === 'The list page')!;
    expect(list.states.slice(9).map((state) => state.name)).toEqual([
      'Waiting for approval',
      'A refusal asked',
    ]);
    drawn(list);
    const rows = card('Waiting for approval');
    expect(rows.getByRole('heading', { name: dict.operator.waitingTitle })).toBeDefined();
    expect(rows.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(
      expect.arrayContaining([dict.operator.colContact, dict.operator.colAsked]),
    );
    expect(rows.getByText(NAME)).toBeDefined();
    expect(
      rows.getByRole('button', { name: dict.operator.approve }).getAttribute('data-variant'),
    ).toBe('filled');
    expect(rows.getByRole('button', { name: dict.person.moreActs })).toBeDefined();
    expect(rows.queryByRole('dialog')).toBeNull();
    fireEvent.click(rows.getByRole('button', { name: dict.operator.approve }));
    const asked = card('A refusal asked');
    expect(
      asked.getByRole('dialog', {
        name: new RegExp(fill(dict.operator.refuseTitle, { name: NAME })),
      }),
    ).toBeDefined();
    expect(asked.getByText(fill(dict.operator.refuseAsk, { code: 'phu-quy' }))).toBeDefined();
    expect(asked.getByRole('button', { name: dict.operator.refuseConfirm })).toBeDefined();
    expect(asked.getByRole('button', { name: dict.operator.refuseCancel })).toBeDefined();
    // 4. The words: Vietnamese beside English.
    expect(words.signUp.title).toBe('Đăng ký công ty của bạn');
    expect(words.operator.approve).toBe('Duyệt');
    expect(words.signUp.waitingTitle).toBe(words.operator.waitingTitle);
  });

  it('241.1 case 18: DoorCard and DoorPage say they are built and in use, and no line says a screen draws a card of its own', () => {
    for (const [slug, name] of [
      ['door-card', 'DoorCard'],
      ['door-page', 'DoorPage'],
    ] as const) {
      open(`${BASE}/organisms/${slug}`);
      expect(
        about().getByText(/Built and in use; .* open item 651 moves them\./),
        name,
      ).toBeDefined();
      expect(about().queryByText(/Not yet: no screen draws it/), name).toBeNull();
      expect(about().getByText(/Drawn by `SignInFrame`/), name).toBeDefined();
      const contract = GUIDELINE.contracts.find((each) => each.part === name)!;
      expect(contract.used, name).toBe(true);
      expect(contract.fixes.join(' '), name).not.toContain('card of its own');
      cleanup();
    }
    const entry = ENTRIES.find((each) => each.name === 'DoorCard')!;
    expect(entry.dontUseWhen.join(' ')).not.toContain('draws for itself');
  });

  it('231 case 12: Menus draws the language menu and the person menu, each opened by a press', async () => {
    open(`${BASE}/foundations/menus`);

    expect(stateNames()).toEqual(['Language menu', 'Person menu']);
    const { vi: words } = DICTIONARIES;
    const language = within(part().getByRole('figure', { name: 'Language menu' }));
    expect(language.queryByRole('menuitem')).toBeNull();
    await userEvent.click(language.getByRole('button', { name: 'VI' }));
    const picks = language.getAllByRole('menuitem');
    expect(picks.map((item) => item.textContent)).toEqual([LANGUAGE_NAMES.en, LANGUAGE_NAMES.vi]);
    expect(picks.map((item) => item.getAttribute('aria-current'))).toEqual(['false', 'true']);
    expect(language.getByText(words.user.language, { selector: 'div' })).toBeDefined();

    const person = within(part().getByRole('figure', { name: 'Person menu' }));
    expect(person.queryByRole('menuitem')).toBeNull();
    await userEvent.click(person.getByRole('button', { name: SAMPLES.vi.person }));
    expect(person.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.password,
      words.user.passkey,
      words.user.signOut,
    ]);
  });

  it('231 case 12: Photos and codes draws the photo and its choose button, the proof, the logo and the QR code', async () => {
    open(`${BASE}/foundations/photos-and-codes`);

    expect(stateNames()).toEqual([
      'A person’s photo',
      'A delivery’s proof',
      'A company’s logo',
      'The sign-in QR code',
    ]);
    const { vi: words } = DICTIONARIES;
    const person = within(part().getByRole('figure', { name: 'A person’s photo' }));
    // The picture as it will be kept: the square and the circle, both named by the person.
    const kept = person.getAllByRole('img', { name: SAMPLES.vi.person });
    expect(kept).toHaveLength(2);
    expect(kept[0].getAttribute('src')).toContain('data:image/svg+xml');
    expect(person.getByText(words.person.photoSquare)).toBeDefined();
    expect(person.getByText(words.person.photoSmall)).toBeDefined();
    expect(person.getByRole('button', { name: words.person.photoChoose })).toBeDefined();
    // A file chosen on the device reaches the button's callback, and the sample keeps nothing.
    const picture = new File(['x'], 'photo.png', { type: 'image/png' });
    await userEvent.upload(
      part()
        .getByRole('figure', { name: 'A person’s photo' })
        .querySelector<HTMLInputElement>('input[type=file]')!,
      picture,
    );
    const proof = within(part().getByRole('figure', { name: 'A delivery’s proof' }));
    expect(proof.getByRole('heading', { level: 3, name: words.orders.proofTitle })).toBeDefined();
    expect(proof.getByRole('img', { name: words.orders.proofAlt })).toBeDefined();
    const logo = within(part().getByRole('figure', { name: 'A company’s logo' }));
    expect(logo.getByRole('button', { name: words.settings.logoChoose })).toBeDefined();
    await userEvent.upload(
      part()
        .getByRole('figure', { name: 'A company’s logo' })
        .querySelector<HTMLInputElement>('input[type=file]')!,
      picture,
    );
    expect(
      part()
        .getByRole('figure', { name: 'A company’s logo' })
        .querySelector('img')
        ?.getAttribute('alt'),
    ).toBe('');
    const code = within(part().getByRole('figure', { name: 'The sign-in QR code' }));
    expect(code.getByRole('img', { name: words.person.qrImage })).toBeDefined();
  });

  it('241.3 case 11: the gallery draws the card’s QR button, the scan page’s seven views in the dictionary’s words', () => {
    window.localStorage.clear();
    const { vi: words } = DICTIONARIES;
    // 1. The card: "Use a QR code" under the same "or" as the passkey button.
    const card = open(`${BASE}/organisms/door-card`);
    const view = (name: string) => within(part().getByRole('figure', { name }));
    expect(view('Sign-in').getByRole('button', { name: words.qrScan.button })).toBeDefined();
    // 2. The scan page: the first view's two choices, then each state's own words.
    const first = view('Login link');
    expect(first.getByRole('heading', { name: words.qrScan.title })).toBeDefined();
    expect(first.getByText(words.qrScan.text)).toBeDefined();
    expect(first.getByRole('button', { name: words.qrScan.scan })).toBeDefined();
    expect(first.getByRole('button', { name: words.qrScan.byHand })).toBeDefined();
    const camera = view('The camera');
    expect(camera.getByText(words.qrScan.scanning)).toBeDefined();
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

  it('231 case 12: Links draws a name link in a row, a phone link and a link in a sentence', () => {
    open(`${BASE}/foundations/links`);

    expect(stateNames()).toEqual(['A name link in a row', 'A phone link', 'A link in a sentence']);
    const { vi: words } = DICTIONARIES;
    const name = within(part().getByRole('figure', { name: 'A name link in a row' }));
    expect(name.getByRole('link', { name: SAMPLES.vi.person }).getAttribute('href')).toBe(
      '/staff/1',
    );
    const phone = within(part().getByRole('figure', { name: 'A phone link' }));
    const call = phone.getByRole('link', {
      name: words.myDeliveries.call.replace('{{phone}}', SAMPLES.vi.phone),
    });
    expect(call.getAttribute('href')).toBe(`tel:${SAMPLES.vi.phone.replace(/\s/g, '')}`);
    const sentence = within(part().getByRole('figure', { name: 'A link in a sentence' }));
    expect(sentence.getByText(words.orders.fromOrder, { exact: false })).toBeDefined();
    expect(sentence.getByRole('link', { name: 'DH-0001' }).getAttribute('href')).toBe(
      '/orders/2026-11-22/1',
    );
  });

  it('the dialog is drawn at each state its contract names, closed until a press opens it, in the dictionary’s words, and each closes', async () => {
    open(`${BASE}/organisms/dialog`);

    expect(stateNames()).toEqual([
      'A form',
      'A form with a fold',
      'A made value shown once',
      'A countdown',
      'As a bottom sheet',
      'A confirm',
      'A refusal',
      'On a phone',
    ]);
    const { vi: words } = DICTIONARIES;
    const state = (name: string) => within(part().getByRole('figure', { name }));
    const press = async (name: string) => {
      expect(state(name).queryByRole('dialog')).toBeNull();
      await userEvent.click(state(name).getByRole('button', { name }));
      return within(await state(name).findByRole('dialog'));
    };

    const form = await press('A form');
    expect(form.getByRole('heading', { name: new RegExp(words.person.codeTitle) })).toBeDefined();
    expect(form.getByLabelText(words.person.codeNew)).toBeDefined();
    expect(form.getByRole('button', { name: words.parts.cancel })).toBeDefined();
    await userEvent.click(form.getByRole('button', { name: words.person.codeSet }));
    await waitFor(() => expect(state('A form').queryByRole('dialog')).toBeNull());

    const folded = await press('A form with a fold');
    expect(folded.getByRole('heading', { name: words.addPerson.title })).toBeDefined();
    expect(folded.getByLabelText(new RegExp(`^${words.addPerson.name}`))).toBeDefined();
    const fold = folded.getByRole('button', { name: new RegExp(words.addPerson.more) });
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(folded.queryByRole('textbox', { name: words.addPerson.shortName })).toBeNull();
    await userEvent.click(fold);
    expect(await folded.findByRole('textbox', { name: words.addPerson.shortName })).toBeDefined();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(state('A form with a fold').queryByRole('dialog')).toBeNull());

    const made = await press('A made value shown once');
    expect(made.getByLabelText(words.person.passwordShown)).toBeDefined();
    expect(made.getByText(words.person.passwordOnce)).toBeDefined();
    await userEvent.click(made.getByRole('button', { name: words.parts.done }));
    await waitFor(() => expect(state('A made value shown once').queryByRole('dialog')).toBeNull());

    const countdown = await press('A countdown');
    expect(countdown.getByRole('img', { name: words.person.qrImage })).toBeDefined();
    expect(
      countdown.getByText(words.parts.countdownMinutes.replace('{{count}}', '9')),
    ).toBeDefined();
    expect(countdown.getByLabelText(words.person.qrLink)).toBeDefined();
    await userEvent.click(countdown.getByRole('button', { name: words.person.qrNewConfirm }));
    await waitFor(() => expect(state('A countdown').queryByRole('dialog')).toBeNull());

    const confirm = await press('A confirm');
    expect(confirm.getAllByRole('listitem')).toHaveLength(3);
    expect(confirm.getByRole('button', { name: words.person.switchOffConfirm })).toBeDefined();
    await userEvent.click(confirm.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(state('A confirm').queryByRole('dialog')).toBeNull());

    const refused = await press('A refusal');
    expect(refused.getByRole('alert').textContent).toBe(words.person.codeFailed);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(state('A refusal').queryByRole('dialog')).toBeNull());

    // the phone's plates are drawn in a frame as wide as a phone
    expect(part().getByTitle('On a phone, at the phone’s width')).toBeDefined();
    expect(part().getByTitle('As a bottom sheet, at the phone’s width')).toBeDefined();
    expect(about().getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
  });

  it('the danger zone’s samples press with no effect', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/danger-zone`);
    for (const name of ['Two rows', 'One row']) {
      const zone = within(part().getByRole('figure', { name }));
      for (const button of zone.getAllByRole('button')) await userEvent.click(button);
      expect(zone.getByRole('button', { name: words.person.delete })).toBeDefined();
    }
  });

  it('the check list, the countdown and the act menu are drawn at each state their contracts name, in the picked language', async () => {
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
    cleanup();

    open(`${BASE}/atoms/countdown`);
    expect(stateNames()).toEqual(['In minutes', 'In seconds', 'Ended']);
    const left = (name: string) => within(part().getByRole('figure', { name }));
    expect(
      left('In minutes').getByText(words.parts.countdownMinutes.replace('{{count}}', '9')),
    ).toBeDefined();
    expect(left('In seconds').getByText(/^Còn \d\d:\d\d$/)).toBeDefined();
    expect(left('Ended').getByText(words.person.qrEnded)).toBeDefined();
    cleanup();

    open(`${BASE}/atoms/action-menu`);
    expect(stateNames()).toEqual(['Plain acts', 'With a danger']);
    const plain = within(part().getByRole('figure', { name: 'Plain acts' }));
    await userEvent.click(plain.getByRole('button', { name: words.person.moreActs }));
    expect(plain.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.person.openCode,
      words.person.openPassword,
    ]);
    const danger = within(part().getByRole('figure', { name: 'With a danger' }));
    await userEvent.click(danger.getByRole('button', { name: words.person.moreActs }));
    expect(danger.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.person.openCode,
      words.person.switchOff,
    ]);
    // each act of a sample does nothing, and pressing it closes the menu
    await userEvent.click(danger.getByRole('menuitem', { name: words.person.switchOff }));
    expect(danger.queryByRole('menuitem')).toBeNull();
    await userEvent.click(danger.getByRole('button', { name: words.person.moreActs }));
    await userEvent.click(danger.getByRole('menuitem', { name: words.person.openCode }));
    await userEvent.click(plain.getByRole('button', { name: words.person.moreActs }));
    await userEvent.click(plain.getByRole('menuitem', { name: words.person.openCode }));
    await userEvent.click(plain.getByRole('button', { name: words.person.moreActs }));
    await userEvent.click(plain.getByRole('menuitem', { name: words.person.openPassword }));
  });

  it('the page tabs, the save bar, the header’s person and the detail field’s mark are drawn at each state their contracts name, in the picked language', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/page-tabs`);
    expect(stateNames()).toEqual(['First open', 'Another open']);
    const first = within(part().getByRole('figure', { name: 'First open' }));
    expect(first.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      words.person.tab.profile,
      words.person.tab.signIn,
      words.person.tab.permissions,
      words.person.tab.history,
    ]);
    expect(first.getByRole('tab', { name: words.person.tab.profile }).ariaSelected).toBe('true');
    const later = within(part().getByRole('figure', { name: 'Another open' }));
    expect(later.getByRole('tab', { name: words.person.tab.history }).ariaSelected).toBe('true');
    await userEvent.click(later.getByRole('tab', { name: words.person.tab.signIn }));
    expect(later.getByRole('tab', { name: words.person.tab.signIn }).ariaSelected).toBe('true');
    cleanup();

    open(`${BASE}/organisms/save-bar`);
    expect(stateNames()).toEqual(['Changes', 'A problem']);
    // each bar is pinned to its own frame's foot, so each plate shows its bar (not both on the window's)
    const changes = barIn('Changes');
    expect(changes.getByTestId('save-bar').textContent).toContain(
      `2 thay đổi chưa lưu trong ${SAMPLES.vi.person}: ${words.person.phone}, ${words.person.note}`,
    );
    // Undo in a sample does nothing
    await userEvent.click(changes.getByRole('button', { name: words.settings.undo }));
    expect(changes.getByTestId('save-bar')).toBeDefined();
    const problem = barIn('A problem');
    expect(problem.getByText(words.fields.invalidDate)).toBeDefined();
    expect(
      problem.getByRole('button', { name: words.settings.save }).hasAttribute('disabled'),
    ).toBe(true);
    cleanup();

    open(`${BASE}/organisms/page-header`);
    expect(
      part().getAllByRole('heading', { level: 2, name: DICTIONARIES.vi.nav.staff }),
    ).toHaveLength(2);
    expect(part().getAllByRole('button', { name: DICTIONARIES.vi.staff.add })).toHaveLength(1);
  });

  it('11: draws the gradient button, the default button and the divider worded “hoặc” under their part', () => {
    open(`${BASE}/foundations/mantine-in-the-theme`);

    expect(stateNames()).toEqual([
      'Button, field, badge',
      'Gradient button',
      'Default button',
      'Labelled divider',
    ]);
    expect(part().getByRole('button', { name: 'Quét mã QR' })).toBeDefined();
    expect(part().getByRole('button', { name: 'Nhập mã thủ công' })).toBeDefined();
    expect(part().getByText('hoặc')).toBeDefined();
    expect(part().getByRole('button', { name: SAMPLES.vi.save })).toBeDefined();
    expect(part().getByRole('textbox', { name: DICTIONARIES.vi.staff.colName })).toBeDefined();
  });

  it('231 case 5: Fields draws the seven kinds each with a label and a hint, an error and read-only, and the staff list’s filter bar', () => {
    open(`${BASE}/foundations/fields`);

    expect(stateNames()).toEqual([
      'Text',
      'Password',
      'Number',
      'Long text',
      'Drop-down',
      'File',
      'Colour',
      'Filter bar',
      'Filters folded',
    ]);
    const { vi } = DICTIONARIES;
    const kinds = [
      ['Text', vi.addPerson.code, vi.addPerson.codeHint, vi.addPerson.codeInvalid],
      ['Password', vi.auth.password, SAMPLES.vi.passwordHint, vi.auth.refused],
      ['Number', vi.lists.columns.price, vi.lists.write.price, vi.lists.products.priceInvalid],
      ['Long text', vi.lists.columns.note, vi.import.writeNote, vi.lists.products.noteTooLong],
      ['Drop-down', vi.addPerson.department, SAMPLES.vi.departmentHint, SAMPLES.vi.departmentError],
      ['File', vi.import.file, vi.import.fileHint, vi.import.unreadable],
      ['Colour', vi.settings.colourBrand, SAMPLES.vi.colourHint, SAMPLES.vi.colourError],
    ];
    for (const [name, label, hint, error] of kinds) {
      const plate = within(part().getByRole('figure', { name }));
      expect(plate.getAllByText(label), name).toHaveLength(3);
      expect(plate.getByText(hint), name).toBeDefined();
      expect(plate.getByText(error), name).toBeDefined();
      const figure = part().getByRole('figure', { name });
      // A file field is read-only as Mantine draws it: its button is disabled.
      const readOnly = name === 'File' ? 'button[disabled]' : '[readonly]';
      expect(figure.querySelectorAll(readOnly), name).toHaveLength(1);
      expect(figure.querySelectorAll('[data-error]').length, name).toBeGreaterThan(0);
    }
    const bar = within(part().getByRole('figure', { name: 'Filter bar' }));
    expect(bar.getByRole('textbox', { name: vi.staff.search })).toBeDefined();
    for (const name of [vi.staff.status, vi.staff.filterDepartment, vi.staff.filterPosition]) {
      expect(bar.getByRole('combobox', { name }), name).toBeDefined();
    }
    const folded = within(part().getByRole('figure', { name: 'Filters folded' }));
    expect(folded.getByRole('textbox', { name: vi.staff.search })).toBeDefined();
    expect(folded.getByRole('button', { name: vi.staff.filters })).toBeDefined();
  });

  it('231 case 6: DataTable draws an order’s lines under a bold total and a list whose names are links, in the picked language', () => {
    open(`${BASE}/molecules/data-table`);

    expect(stateNames()).toEqual(['Order lines', 'A list']);
    const { vi } = DICTIONARIES;
    const lines = within(part().getByRole('figure', { name: 'Order lines' }));
    for (const heading of [vi.orders.product, vi.orders.quantity, vi.orders.amount]) {
      expect(lines.getByRole('columnheader', { name: heading }), heading).toBeDefined();
    }
    const total = lines.getByRole('cell', { name: vi.orders.total }).closest('tr')!;
    expect(total.closest('tfoot')).not.toBeNull();
    expect(lines.getByRole('cell', { name: SAMPLES.vi.lines[0].name })).toBeDefined();
    const list = within(part().getByRole('figure', { name: 'A list' }));
    expect(list.getAllByRole('link').map((link) => link.textContent)).toEqual(
      SAMPLES.vi.people.map((person) => person.name),
    );
    expect(list.queryByRole('cell', { name: vi.orders.total })).toBeNull();
  });

  it('231 case 7: Panel draws a titled panel and an untitled one, in the picked language', () => {
    open(`${BASE}/organisms/panel`);

    expect(stateNames()).toEqual(['With a title', 'No title', 'Named']);
    const { vi } = DICTIONARIES;
    const titled = within(part().getByRole('figure', { name: 'With a title' }));
    expect(titled.getByRole('heading', { level: 3, name: vi.settings.basics })).toBeDefined();
    expect(titled.getByText(SAMPLES.vi.shop)).toBeDefined();
    const plain = within(part().getByRole('figure', { name: 'No title' }));
    expect(plain.queryByRole('heading')).toBeNull();
    expect(plain.getByText(SAMPLES.vi.changesKept)).toBeDefined();
    const named = within(part().getByRole('figure', { name: 'Named' }));
    expect(named.getByLabelText(vi.services.storage)).toBeDefined();
    expect(plain.queryByLabelText(vi.services.storage)).toBeNull();
  });

  it('231 case 8: Choices draws the tick boxes, the switches, the one-of-many list and the segmented pick, each in the settings page’s and the permission editor’s words', () => {
    open(`${BASE}/foundations/choices`);

    expect(stateNames()).toEqual(['Tick boxes', 'Switches', 'One of many', 'Segmented pick']);
    const { vi } = DICTIONARIES;
    const plate = (name: string) => within(part().getByRole('figure', { name }));

    const ticks = plate('Tick boxes');
    const languages = ticks.getByRole('group', { name: vi.settings.languages });
    expect(within(languages).getAllByRole('checkbox')).toHaveLength(2);
    expect(
      within(languages).getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.vi })
        .checked,
    ).toBe(true);
    expect(
      within(languages).getByRole<HTMLInputElement>('checkbox', { name: LANGUAGE_NAMES.en })
        .checked,
    ).toBe(false);
    expect(ticks.getByRole('checkbox', { name: vi.permissions.orders_canEdit })).toBeDefined();
    expect(
      ticks.getByText(vi.permissions.needs.replace('{{what}}', vi.permissions.orders_canView)),
    ).toBeDefined();

    const switches = plate('Switches').getAllByRole<HTMLInputElement>('switch');
    expect(switches.map((box) => box.checked)).toEqual([true, false, false]);
    for (const name of [vi.settings.whiteHeader, vi.settings.whiteMenu, vi.settings.menuIcons]) {
      expect(plate('Switches').getByRole('switch', { name }), name).toBeDefined();
    }

    const palettes = plate('One of many').getAllByRole<HTMLInputElement>('radio');
    expect(palettes).toHaveLength(PALETTES.length);
    expect(palettes.filter((radio) => radio.checked)).toHaveLength(1);
    expect(
      plate('One of many').getByRole('radio', { name: vi.settings.palettes.steel }),
    ).toBeDefined();

    const pick = plate('Segmented pick').getAllByRole<HTMLInputElement>('radio');
    expect(pick).toHaveLength(3);
    expect(pick.filter((radio) => radio.checked).map((radio) => radio.value)).toEqual(['inherit']);
    for (const name of [vi.permissions.inherit, vi.permissions.allow, vi.permissions.refuse]) {
      expect(plate('Segmented pick').getByRole('radio', { name }), name).toBeDefined();
    }
  });

  it('231 case 9: MenuRow draws a way on with its icon, words and arrow, and an act with none', async () => {
    open(`${BASE}/atoms/menu-row`);

    expect(stateNames()).toEqual(['A way on', 'An act']);
    const { vi: words } = DICTIONARIES;
    const way = within(part().getByRole('figure', { name: 'A way on' }));
    for (const name of [words.nav.settings, words.nav.staff]) {
      const row = way.getByRole('link', { name });
      expect(row.getAttribute('href')).toBe('/48b74d079/gallery/atoms/menu-row');
      expect(row.querySelectorAll('svg')).toHaveLength(2);
    }
    const act = within(part().getByRole('figure', { name: 'An act' }));
    const out = act.getByRole('button', { name: words.user.signOut });
    expect(out.querySelector('svg')).toBeNull();
    await userEvent.click(out);
    expect(out).toBeDefined();
  });

  it('231 case 11: Tag draws its words in the brand’s tone and in each meaning’s', () => {
    open(`${BASE}/atoms/tag`);

    expect(stateNames()).toEqual(['In the brand’s tone', 'In a meaning’s tone']);
    const { vi: words } = DICTIONARIES;
    const brand = within(part().getByRole('figure', { name: 'In the brand’s tone' }));
    expect(brand.getByText(words.team.you)).toBeDefined();
    expect(brand.getByText(words.permissions.custom)).toBeDefined();
    const meant = within(part().getByRole('figure', { name: 'In a meaning’s tone' }));
    for (const [word, tone] of [
      [words.services.answers, TONES.success],
      [words.services.silent, TONES.danger],
      [words.services.unseen, TONES.info],
      [words.services.differs, TONES.warning],
    ])
      expect(meant.getByText(word).closest('[style]')?.getAttribute('style'), word).toContain(
        `--mantine-color-${tone}-`,
      );
  });

  it('LanguageRow draws the row over the picked language, and a choice in its list changes the language', async () => {
    open(`${BASE}/molecules/language-row`);

    expect(stateNames()).toEqual(['Two languages']);
    // drawn in a phone-width frame, where the row is shown (it is hidden from the tablet up)
    const phone = part().getByTitle<HTMLIFrameElement>('Two languages, at the phone’s width');
    atWidth('phone');
    act(() => {
      fireEvent.load(phone);
    });
    const figure = within(phone.contentDocument!.body);
    const row = (language: 'en' | 'vi') =>
      figure.getByRole('button', { name: new RegExp(DICTIONARIES[language].user.language) });
    fireEvent.click(row('vi'));
    fireEvent.click(figure.getByRole('radio', { name: LANGUAGE_NAMES.en }));
    await waitFor(() => expect(figure.queryByRole('dialog')).toBeNull());
    expect(row('en').textContent).toContain(LANGUAGE_NAMES.en);
    // the sheet's close leaves the language as it is
    fireEvent.click(row('en'));
    fireEvent.click(figure.getByRole('button', { name: DICTIONARIES.en.parts.close }));
    await waitFor(() => expect(figure.queryByRole('dialog')).toBeNull());
    expect(row('en').textContent).toContain(LANGUAGE_NAMES.en);
  });

  it('231 case 10 and 16: CopyText draws a button alone and the button in its read-only field', async () => {
    open(`${BASE}/molecules/copy-text`);

    expect(stateNames()).toEqual(['Alone in a row', 'In its field']);
    const { vi: words } = DICTIONARIES;
    const alone = within(part().getByRole('figure', { name: 'Alone in a row' }));
    expect(alone.queryByRole('textbox')).toBeNull();
    expect(alone.getByRole('button', { name: `${words.operator.copy}: ${words.operator.link}` }));
    const field = within(part().getByRole('figure', { name: 'In its field' }));
    const input = field.getByRole<HTMLInputElement>('textbox', { name: words.operator.link });
    expect(input.readOnly).toBe(true);
    expect(input.value).toBe('https://an-phat.example/login');
    await userEvent.click(
      field.getByRole('button', { name: `${words.operator.copy}: ${words.operator.link}` }),
    );
    expect(
      field.getByRole('button', { name: `${words.operator.copied}: ${words.operator.link}` }),
    ).toBeDefined();
  });

  it('241.1 case 17: DoorPage draws a company’s door with its switch, credo’s own with no logo, and a door of one language with no switch; the switch changes the picked language', async () => {
    const user = userEvent.setup();
    open(`${BASE}/organisms/door-page`);

    expect(part().getByRole('heading', { level: 2, name: 'DoorPage' })).toBeDefined();
    expect(stateNames()).toEqual([
      'Company, two languages',
      'Credo, no logo',
      'One language, no switch',
      'An address with no company',
      'Waiting for approval',
    ]);
    const plate = (name: string) => within(part().getByRole('figure', { name }));
    const switchOf = (name: string) =>
      plate(name).queryByRole('group', { name: DICTIONARIES.vi.user.language });
    expect(switchOf('Company, two languages')).not.toBeNull();
    expect(switchOf('Credo, no logo')).not.toBeNull();
    expect(switchOf('One language, no switch')).toBeNull();
    // The company's card holds its logo, credo's holds none.
    expect(
      plate('Company, two languages')
        .getAllByRole('img')
        .filter((each) => each.tagName === 'IMG'),
    ).toHaveLength(1);
    expect(
      plate('Credo, no logo')
        .queryAllByRole('img')
        .filter((each) => each.tagName === 'IMG'),
    ).toHaveLength(0);
    expect(plate('Credo, no logo').getByText('Credo')).toBeDefined();
    // Each of the three door plates' cards sits in a screen the brand's gradient sweeps; the two after them are 241.5's, with no field.
    for (const name of stateNames().slice(0, 3)) {
      const screenOf = plate(name!)
        .getByRole('textbox')
        .closest<HTMLElement>('[style*="gradient"]');
      expect(screenOf, name!).not.toBeNull();
    }
    // Pressing English in the first plate changes the words of every plate.
    const first = within(switchOf('Company, two languages')!);
    expect(
      first.getByRole('button', { name: LANGUAGE_NAMES.vi }).getAttribute('aria-current'),
    ).toBe('true');
    await user.click(first.getByRole('button', { name: LANGUAGE_NAMES.en }));
    expect(
      first.getByRole('button', { name: LANGUAGE_NAMES.en }).getAttribute('aria-current'),
    ).toBe('true');
    expect(
      plate('One language, no switch').getByRole('heading', {
        level: 2,
        name: DICTIONARIES.en.auth.title,
      }),
    ).toBeDefined();
  });

  it('241.1 case 17: DoorCard’s Sign-in state holds the dictionary’s tick, ticked, in Vietnamese and in English', () => {
    window.localStorage.clear();
    const vi = open(`${BASE}/organisms/door-card`);

    expect(DICTIONARIES.en.auth.remember).toBe('Remember me');
    expect(DICTIONARIES.vi.auth.remember).toBe('Ghi nhớ đăng nhập');
    const signIn = () => within(part().getByRole('figure', { name: 'Sign-in' }));
    const tick = (name: string) => signIn().getByRole<HTMLInputElement>('checkbox', { name });
    expect(tick(DICTIONARIES.vi.auth.remember).checked).toBe(true);
    vi.unmount();
    window.localStorage.setItem('credo-gallery-language', 'en');
    open(`${BASE}/organisms/door-card`);
    expect(tick(DICTIONARIES.en.auth.remember).checked).toBe(true);
    window.localStorage.clear();
  });

  it('241.2 case 21: the gallery draws the card’s passkey button under or, the menu’s line and the add page’s two states in the dictionary’s words', async () => {
    window.localStorage.clear();
    const { vi: words, en } = DICTIONARIES;
    // 1. The card: the dictionary’s "or" and passkey button, no sample link button, in Vietnamese.
    const card = open(`${BASE}/organisms/door-card`);
    const signIn = () => within(part().getByRole('figure', { name: 'Sign-in' }));
    expect(words.auth.passkey).toBe('Đăng nhập bằng khóa truy cập');
    expect(en.auth.passkey).toBe('Sign in with a passkey');
    expect(signIn().getByText(words.auth.or)).toBeDefined();
    const press = signIn().getByRole('button', { name: words.auth.passkey });
    expect(press.getAttribute('data-variant')).toBe('default');
    expect(signIn().queryByRole('button', { name: 'Dùng đường dẫn đăng nhập' })).toBeNull();
    card.unmount();
    // 2. The menu: "Add a passkey" after "Change password", before sign-out, on the person menu.
    open(`${BASE}/foundations/menus`);
    const person = within(part().getByRole('figure', { name: 'Person menu' }));
    await userEvent.click(person.getByRole('button', { name: SAMPLES.vi.person }));
    expect(person.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.password,
      words.user.passkey,
      words.user.signOut,
    ]);
    cleanup();
    // 3. The menu page: the same line, a row to /passkey, in English.
    const menu = ENTRIES.find((each) => each.name === 'The menu page')!;
    drawn(menu);
    const frame = part().getByTitle<HTMLIFrameElement>('The company’s More, at the phone’s width');
    act(() => {
      fireEvent.load(frame);
    });
    expect(
      [...frame.contentDocument!.body.querySelectorAll('a[href], button')].map((row) => [
        row.textContent,
        row.getAttribute('href'),
      ]),
    ).toContainEqual([en.user.passkey, '/passkeys']);
    cleanup();
    // 4. The confirm page: two phone states, the one press to add, then the added message.
    const confirm = ENTRIES.find((each) => each.name === 'The confirm page')!;
    expect(confirm.states.map((state) => state.name)).toEqual([
      'A delete',
      'A change',
      'Made',
      'A passkey to add',
      'A passkey added',
      ...NEW_PASSKEY_STATES,
    ]);
    expect(confirm.states.slice(3, 5).map((state) => 'phone' in state && state.phone)).toEqual([
      true,
      true,
    ]);
    drawn(confirm);
    const bodyOf = (name: string) => {
      const phone = part().getByTitle<HTMLIFrameElement>(`${name}, at the phone’s width`);
      act(() => {
        fireEvent.load(phone);
      });
      return within(phone.contentDocument!.body);
    };
    const toAdd = bodyOf('A passkey to add');
    expect(toAdd.getByRole('heading', { level: 2, name: en.ownPasskey.title })).toBeDefined();
    expect(toAdd.getByText(en.ownPasskey.text)).toBeDefined();
    const add = toAdd.getByRole('button', { name: en.ownPasskey.submit });
    expect(add.getAttribute('data-variant')).toBe('filled');
    expect(toAdd.getAllByRole('button')).toHaveLength(1);
    expect(toAdd.getByRole('link', { name: en.ownPasskeys.title }).getAttribute('href')).toBe(
      '/passkeys',
    );
    expect(toAdd.queryByRole('status')).toBeNull();
    const added = bodyOf('A passkey added');
    expect(added.getByRole('status').textContent).toContain(en.ownPasskey.added);
    expect(added.getByText(en.ownPasskey.addedText)).toBeDefined();
    expect(added.queryByRole('button', { name: en.ownPasskey.submit })).toBeNull();
    expect(added.getByRole('link', { name: en.ownPasskeys.title }).getAttribute('href')).toBe(
      '/passkeys',
    );
    expect(words.ownPasskey.submit).toBe('Thêm khóa truy cập');
    expect(words.user.passkey).toBe('Khóa truy cập');
    expect(en.user.passkey).toBe('Passkeys');
  });

  it('241.4 case 18: the gallery draws the passkey list’s states, the removal’s question and the person’s panel in the dictionary’s words', async () => {
    const { en, vi: words } = DICTIONARIES;
    const confirm = ENTRIES.find((each) => each.name === 'The confirm page')!;
    expect(confirm.states.slice(5).map((state) => state.name)).toEqual(NEW_PASSKEY_STATES);
    expect(confirm.states.slice(5).map((state) => 'phone' in state && state.phone)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    drawn(confirm);
    const bodyOf = (name: string, phone: boolean) => {
      if (!phone) return within(part().getByRole('figure', { name }));
      const frame = part().getByTitle<HTMLIFrameElement>(`${name}, at the phone’s width`);
      act(() => {
        fireEvent.load(frame);
      });
      return within(frame.contentDocument!.body);
    };
    // 1. The list: the heading, what a passkey is, three rows by name, added and last used, each its Rename and Remove.
    const list = bodyOf('Your passkeys', true);
    expect(list.getByRole('heading', { level: 2, name: en.ownPasskeys.title })).toBeDefined();
    expect(list.getByText(en.ownPasskeys.text)).toBeDefined();
    expect(list.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      en.passkey.colKey,
      en.passkey.colAdded,
      en.passkey.colLastUsed,
      '',
    ]);
    expect(list.getAllByRole('row')).toHaveLength(4);
    expect(list.getAllByRole('row')[1].textContent).toContain('iPhone · Safari');
    expect(list.getAllByRole('row')[2].textContent).toContain(en.passkey.never);
    // The key in use carries its tag, once; one made before names reads by its day, in Vietnamese beside it.
    expect(list.getAllByRole('row')[1].textContent).toContain(en.passkey.inUse);
    expect(list.getAllByText(en.passkey.inUse)).toHaveLength(1);
    expect(list.getAllByRole('row')[3].textContent).toContain(
      en.passkey.keyOf.replace('{{day}}', dayOf(Date.UTC(2026, 10, 20, 12), 'en')),
    );
    expect(
      list.getAllByRole('button', { name: new RegExp(`^${en.ownPasskeys.remove}`) }),
    ).toHaveLength(3);
    const renames = list.getAllByRole('button', { name: new RegExp(`^${en.passkey.rename}`) });
    expect(renames).toHaveLength(3);
    expect(
      renames[0].compareDocumentPosition(
        list.getAllByRole('button', { name: new RegExp(`^${en.ownPasskeys.remove}`) })[0],
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(list.queryByRole('textbox', { name: en.passkey.renameLabel })).toBeNull();
    fireEvent.click(renames[0]);
    expect(list.getByRole('textbox', { name: en.passkey.renameLabel })).toBeDefined();
    fireEvent.click(list.getByRole('button', { name: en.parts.cancel }));
    await waitFor(() =>
      expect(list.queryByRole('textbox', { name: en.passkey.renameLabel })).toBeNull(),
    );
    expect(list.queryByText(en.ownPasskeys.removeAsk)).toBeNull();
    expect(list.queryByRole('status')).toBeNull();
    // 2. The question: what removing does, the press and the way to keep it.
    const asked = bodyOf('A removal asked', true);
    expect(asked.getByText(en.ownPasskeys.removeAsk)).toBeDefined();
    expect(
      asked
        .getByRole('button', { name: en.ownPasskeys.removeConfirm })
        .getAttribute('data-variant'),
    ).toBe('filled');
    expect(asked.getByRole('button', { name: en.ownPasskeys.removeCancel })).toBeDefined();
    // 3. Removed: the message, one row fewer.
    const removed = bodyOf('A passkey removed', true);
    expect(removed.getByRole('status').textContent).toContain(en.ownPasskeys.removed);
    expect(removed.getAllByRole('row')).toHaveLength(3);
    expect(removed.queryByText(en.ownPasskeys.removeAsk)).toBeNull();
    // 4. Renaming: the box over the page, holding the name, the way to save and to leave.
    const renaming = bodyOf('Renaming a passkey', true);
    const box = renaming.getByRole('textbox', { name: en.passkey.renameLabel });
    expect((box as HTMLInputElement).value).toBe('iPhone · Safari');
    expect(renaming.getByRole('button', { name: en.parts.save })).toBeDefined();
    expect(renaming.getByRole('button', { name: en.parts.cancel })).toBeDefined();
    fireEvent.click(renaming.getByRole('button', { name: en.parts.save }));
    await waitFor(() =>
      expect(renaming.queryByRole('textbox', { name: en.passkey.renameLabel })).toBeNull(),
    );
    expect(words.passkey.inUse).toBe('Khóa đang dùng');
    expect(words.passkey.rename).toBe('Đổi tên');
    // 5. None yet: the line and the way to add, no table.
    const none = bodyOf('No passkey yet', true);
    expect(none.getByText(en.ownPasskeys.none)).toBeDefined();
    expect(none.queryByRole('table')).toBeNull();
    expect(none.getByRole('link', { name: en.ownPasskey.submit }).getAttribute('href')).toBe(
      '/passkey',
    );
    // 6. The root's passkeys line on the Sign-in tab, then its confirm, pressed open, at a PC's width.
    const name = spokenName({ name: SAMPLES.en.person, shortName: undefined });
    const panel = bodyOf('A person’s passkeys', false);
    expect(panel.getByRole('heading', { name: en.person.passkeysTitle })).toBeDefined();
    expect(panel.getByText(en.person.passkeysCount).parentElement?.textContent).toContain('2');
    expect(panel.getByText(en.person.passkeysText.replace('{{name}}', name))).toBeDefined();
    expect(panel.getByRole('button', { name: en.person.passkeysRemoveAll })).toBeDefined();
    expect(panel.queryByRole('button', { name: en.person.passkeysCancel })).toBeNull();
    const theirs = bodyOf('Their removal asked', false);
    expect(theirs.queryByRole('button', { name: en.person.passkeysCancel })).toBeNull();
    fireEvent.click(
      theirs.getByRole('button', { name: en.person.passkeysAsk.replace('{{name}}', name) }),
    );
    expect(
      theirs.getByRole('button', { name: en.person.passkeysConfirm.replace('{{name}}', name) }),
    ).toBeDefined();
    expect(theirs.getByRole('button', { name: en.person.passkeysCancel })).toBeDefined();
    fireEvent.click(theirs.getByRole('button', { name: en.person.passkeysCancel }));
    expect(theirs.queryByRole('button', { name: en.person.passkeysCancel })).toBeNull();
    // 7. The words: Vietnamese beside English, and the removal's question names the other devices.
    expect(words.ownPasskeys.title).toBe('Khóa truy cập');
    expect(words.person.passkeysCancel).toBe('Hủy');
    expect(en.ownPasskeys.removeAsk).toContain('other devices will be signed out');
    expect(en.person.passkeysFailed).toContain("Couldn't remove");
  });

  it('241.5 case 19: the gallery draws the sign-up’s three states, the unknown and waiting screens and the console’s waiting rows in the dictionary’s words', () => {
    window.localStorage.clear();
    const { vi: words } = DICTIONARIES;
    const fill = (text: string, values: Record<string, string>) =>
      Object.entries(values).reduce((made, [name, v]) => made.replaceAll(`{{${name}}}`, v), text);
    const NAME = 'Gạch Men Phú Quý';
    // 1. The door card's three: the form, the address taken, the card sent.
    open(`${BASE}/organisms/door-card`);
    const card = (name: string) => within(part().getByRole('figure', { name }));
    expect(stateNames().slice(8)).toEqual(DOOR_CARD_STATES.slice(8));
    const form = card('A company’s sign-up');
    expect(form.getByRole('heading', { name: words.signUp.title })).toBeDefined();
    expect(form.getByText(words.signUp.intro)).toBeDefined();
    for (const label of [
      words.signUp.name,
      words.signUp.code,
      words.signUp.contactName,
      words.signUp.contactPhone,
    ]) {
      expect(form.getByRole('textbox', { name: label }), label).toBeDefined();
    }
    expect(form.getByLabelText(words.signUp.password, { exact: false })).toBeDefined();
    expect(form.getByText(words.signUp.codeHint)).toBeDefined();
    expect(form.getByRole('button', { name: words.signUp.submit })).toBeDefined();
    expect(form.queryByText(words.signUp.taken)).toBeNull();
    const taken = card('An address taken');
    expect(taken.getByText(words.signUp.taken)).toBeDefined();
    expect(taken.getByRole('button', { name: words.signUp.submit })).toBeDefined();
    const sent = card('Sent for approval');
    expect(sent.getByRole('heading', { name: words.signUp.sentTitle })).toBeDefined();
    expect(
      sent.getByText(fill(words.signUp.sentText, { name: NAME, address: 'phu-quy.example.test' })),
    ).toBeDefined();
    expect(sent.queryByRole('textbox')).toBeNull();
    cleanup();
    // 2. The unknown address and the waiting screen, on the door's page.
    const doorPage = ENTRIES.find((each) => each.name === 'DoorPage')!;
    expect(doorPage.states.slice(3).map((state) => state.name)).toEqual([
      'An address with no company',
      'Waiting for approval',
    ]);
    drawn(doorPage);
    // The door plates' language is the one the page last picked, which an earlier test may have
    // changed: read it off the plate.
    const unknown = card('An address with no company');
    const shown = unknown.getAllByRole('heading', { level: 2 })[0]?.textContent;
    const dict = shown === DICTIONARIES.en.unknownClient.title ? DICTIONARIES.en : words;
    expect(unknown.getByText(dict.unknownClient.title)).toBeDefined();
    expect(unknown.getByRole('link', { name: dict.signUp.title }).getAttribute('href')).toBe(
      '/sign-up',
    );
    const waiting = card('Waiting for approval');
    expect(waiting.getByRole('heading', { name: dict.signUp.waitingTitle })).toBeDefined();
    expect(waiting.getByText(dict.signUp.waitingText)).toBeDefined();
    expect(waiting.queryByRole('link')).toBeNull();
    cleanup();
    // 3. The list page's two: the waiting rows above the companies, and a refusal asked.
    const list = ENTRIES.find((each) => each.name === 'The list page')!;
    expect(list.states.slice(9).map((state) => state.name)).toEqual([
      'Waiting for approval',
      'A refusal asked',
    ]);
    drawn(list);
    const rows = card('Waiting for approval');
    expect(rows.getByRole('heading', { name: dict.operator.waitingTitle })).toBeDefined();
    expect(rows.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(
      expect.arrayContaining([dict.operator.colContact, dict.operator.colAsked]),
    );
    expect(rows.getByText(NAME)).toBeDefined();
    expect(
      rows.getByRole('button', { name: dict.operator.approve }).getAttribute('data-variant'),
    ).toBe('filled');
    expect(rows.getByRole('button', { name: dict.person.moreActs })).toBeDefined();
    expect(rows.queryByRole('dialog')).toBeNull();
    fireEvent.click(rows.getByRole('button', { name: dict.operator.approve }));
    const asked = card('A refusal asked');
    expect(
      asked.getByRole('dialog', {
        name: new RegExp(fill(dict.operator.refuseTitle, { name: NAME })),
      }),
    ).toBeDefined();
    expect(asked.getByText(fill(dict.operator.refuseAsk, { code: 'phu-quy' }))).toBeDefined();
    expect(asked.getByRole('button', { name: dict.operator.refuseConfirm })).toBeDefined();
    expect(asked.getByRole('button', { name: dict.operator.refuseCancel })).toBeDefined();
    // 4. The words: Vietnamese beside English.
    expect(words.signUp.title).toBe('Đăng ký công ty của bạn');
    expect(words.operator.approve).toBe('Duyệt');
    expect(words.signUp.waitingTitle).toBe(words.operator.waitingTitle);
  });

  it('241.1 case 18: DoorCard and DoorPage say they are built and in use, and no line says a screen draws a card of its own', () => {
    for (const [slug, name] of [
      ['door-card', 'DoorCard'],
      ['door-page', 'DoorPage'],
    ] as const) {
      open(`${BASE}/organisms/${slug}`);
      expect(
        about().getByText(/Built and in use; .* open item 651 moves them\./),
        name,
      ).toBeDefined();
      expect(about().queryByText(/Not yet: no screen draws it/), name).toBeNull();
      expect(about().getByText(/Drawn by `SignInFrame`/), name).toBeDefined();
      const contract = GUIDELINE.contracts.find((each) => each.part === name)!;
      expect(contract.used, name).toBe(true);
      expect(contract.fixes.join(' '), name).not.toContain('card of its own');
      cleanup();
    }
    const entry = ENTRIES.find((each) => each.name === 'DoorCard')!;
    expect(entry.dontUseWhen.join(' ')).not.toContain('draws for itself');
  });

  it('231 case 12: Menus draws the language menu and the person menu, each opened by a press', async () => {
    open(`${BASE}/foundations/menus`);

    expect(stateNames()).toEqual(['Language menu', 'Person menu']);
    const { vi: words } = DICTIONARIES;
    const language = within(part().getByRole('figure', { name: 'Language menu' }));
    expect(language.queryByRole('menuitem')).toBeNull();
    await userEvent.click(language.getByRole('button', { name: 'VI' }));
    const picks = language.getAllByRole('menuitem');
    expect(picks.map((item) => item.textContent)).toEqual([LANGUAGE_NAMES.en, LANGUAGE_NAMES.vi]);
    expect(picks.map((item) => item.getAttribute('aria-current'))).toEqual(['false', 'true']);
    expect(language.getByText(words.user.language, { selector: 'div' })).toBeDefined();

    const person = within(part().getByRole('figure', { name: 'Person menu' }));
    expect(person.queryByRole('menuitem')).toBeNull();
    await userEvent.click(person.getByRole('button', { name: SAMPLES.vi.person }));
    expect(person.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.password,
      words.user.passkey,
      words.user.signOut,
    ]);
  });

  it('231 case 12: Photos and codes draws the photo and its choose button, the proof, the logo and the QR code', async () => {
    open(`${BASE}/foundations/photos-and-codes`);

    expect(stateNames()).toEqual([
      'A person’s photo',
      'A delivery’s proof',
      'A company’s logo',
      'The sign-in QR code',
    ]);
    const { vi: words } = DICTIONARIES;
    const person = within(part().getByRole('figure', { name: 'A person’s photo' }));
    // The picture as it will be kept: the square and the circle, both named by the person.
    const kept = person.getAllByRole('img', { name: SAMPLES.vi.person });
    expect(kept).toHaveLength(2);
    expect(kept[0].getAttribute('src')).toContain('data:image/svg+xml');
    expect(person.getByText(words.person.photoSquare)).toBeDefined();
    expect(person.getByText(words.person.photoSmall)).toBeDefined();
    expect(person.getByRole('button', { name: words.person.photoChoose })).toBeDefined();
    // A file chosen on the device reaches the button's callback, and the sample keeps nothing.
    const picture = new File(['x'], 'photo.png', { type: 'image/png' });
    await userEvent.upload(
      part()
        .getByRole('figure', { name: 'A person’s photo' })
        .querySelector<HTMLInputElement>('input[type=file]')!,
      picture,
    );
    const proof = within(part().getByRole('figure', { name: 'A delivery’s proof' }));
    expect(proof.getByRole('heading', { level: 3, name: words.orders.proofTitle })).toBeDefined();
    expect(proof.getByRole('img', { name: words.orders.proofAlt })).toBeDefined();
    const logo = within(part().getByRole('figure', { name: 'A company’s logo' }));
    expect(logo.getByRole('button', { name: words.settings.logoChoose })).toBeDefined();
    await userEvent.upload(
      part()
        .getByRole('figure', { name: 'A company’s logo' })
        .querySelector<HTMLInputElement>('input[type=file]')!,
      picture,
    );
    expect(
      part()
        .getByRole('figure', { name: 'A company’s logo' })
        .querySelector('img')
        ?.getAttribute('alt'),
    ).toBe('');
    const code = within(part().getByRole('figure', { name: 'The sign-in QR code' }));
    expect(code.getByRole('img', { name: words.person.qrImage })).toBeDefined();
  });

  it('241.3 case 11: the gallery draws the card’s QR button, the scan page’s seven views in the dictionary’s words', () => {
    window.localStorage.clear();
    const { vi: words } = DICTIONARIES;
    // 1. The card: "Use a QR code" under the same "or" as the passkey button.
    const card = open(`${BASE}/organisms/door-card`);
    const view = (name: string) => within(part().getByRole('figure', { name }));
    expect(view('Sign-in').getByRole('button', { name: words.qrScan.button })).toBeDefined();
    // 2. The scan page: the first view's two choices, then each state's own words.
    const first = view('Login link');
    expect(first.getByRole('heading', { name: words.qrScan.title })).toBeDefined();
    expect(first.getByText(words.qrScan.text)).toBeDefined();
    expect(first.getByRole('button', { name: words.qrScan.scan })).toBeDefined();
    expect(first.getByRole('button', { name: words.qrScan.byHand })).toBeDefined();
    const camera = view('The camera');
    expect(camera.getByText(words.qrScan.scanning)).toBeDefined();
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

  it('231 case 12: Links draws a name link in a row, a phone link and a link in a sentence', () => {
    open(`${BASE}/foundations/links`);

    expect(stateNames()).toEqual(['A name link in a row', 'A phone link', 'A link in a sentence']);
    const { vi: words } = DICTIONARIES;
    const name = within(part().getByRole('figure', { name: 'A name link in a row' }));
    expect(name.getByRole('link', { name: SAMPLES.vi.person }).getAttribute('href')).toBe(
      '/staff/1',
    );
    const phone = within(part().getByRole('figure', { name: 'A phone link' }));
    const call = phone.getByRole('link', {
      name: words.myDeliveries.call.replace('{{phone}}', SAMPLES.vi.phone),
    });
    expect(call.getAttribute('href')).toBe(`tel:${SAMPLES.vi.phone.replace(/\s/g, '')}`);
    const sentence = within(part().getByRole('figure', { name: 'A link in a sentence' }));
    expect(sentence.getByText(words.orders.fromOrder, { exact: false })).toBeDefined();
    expect(sentence.getByRole('link', { name: 'DH-0001' }).getAttribute('href')).toBe(
      '/orders/2026-11-22/1',
    );
  });

  it('the dialog is drawn at each state its contract names, closed until a press opens it, in the dictionary’s words, and each closes', async () => {
    open(`${BASE}/organisms/dialog`);

    expect(stateNames()).toEqual([
      'A form',
      'A form with a fold',
      'A made value shown once',
      'A countdown',
      'As a bottom sheet',
      'A confirm',
      'A refusal',
      'On a phone',
    ]);
    const { vi: words } = DICTIONARIES;
    const state = (name: string) => within(part().getByRole('figure', { name }));
    const press = async (name: string) => {
      expect(state(name).queryByRole('dialog')).toBeNull();
      await userEvent.click(state(name).getByRole('button', { name }));
      return within(await state(name).findByRole('dialog'));
    };

    const form = await press('A form');
    expect(form.getByRole('heading', { name: new RegExp(words.person.codeTitle) })).toBeDefined();
    expect(form.getByLabelText(words.person.codeNew)).toBeDefined();
    expect(form.getByRole('button', { name: words.parts.cancel })).toBeDefined();
    await userEvent.click(form.getByRole('button', { name: words.person.codeSet }));
    await waitFor(() => expect(state('A form').queryByRole('dialog')).toBeNull());

    const folded = await press('A form with a fold');
    expect(folded.getByRole('heading', { name: words.addPerson.title })).toBeDefined();
    expect(folded.getByLabelText(new RegExp(`^${words.addPerson.name}`))).toBeDefined();
    const fold = folded.getByRole('button', { name: new RegExp(words.addPerson.more) });
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(folded.queryByRole('textbox', { name: words.addPerson.shortName })).toBeNull();
    await userEvent.click(fold);
    expect(await folded.findByRole('textbox', { name: words.addPerson.shortName })).toBeDefined();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(state('A form with a fold').queryByRole('dialog')).toBeNull());

    const made = await press('A made value shown once');
    expect(made.getByLabelText(words.person.passwordShown)).toBeDefined();
    expect(made.getByText(words.person.passwordOnce)).toBeDefined();
    await userEvent.click(made.getByRole('button', { name: words.parts.done }));
    await waitFor(() => expect(state('A made value shown once').queryByRole('dialog')).toBeNull());

    const countdown = await press('A countdown');
    expect(countdown.getByRole('img', { name: words.person.qrImage })).toBeDefined();
    expect(
      countdown.getByText(words.parts.countdownMinutes.replace('{{count}}', '9')),
    ).toBeDefined();
    expect(countdown.getByLabelText(words.person.qrLink)).toBeDefined();
    await userEvent.click(countdown.getByRole('button', { name: words.person.qrNewConfirm }));
    await waitFor(() => expect(state('A countdown').queryByRole('dialog')).toBeNull());

    const confirm = await press('A confirm');
    expect(confirm.getAllByRole('listitem')).toHaveLength(3);
    expect(confirm.getByRole('button', { name: words.person.switchOffConfirm })).toBeDefined();
    await userEvent.click(confirm.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(state('A confirm').queryByRole('dialog')).toBeNull());

    const refused = await press('A refusal');
    expect(refused.getByRole('alert').textContent).toBe(words.person.codeFailed);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(state('A refusal').queryByRole('dialog')).toBeNull());

    // the phone's plates are drawn in a frame as wide as a phone
    expect(part().getByTitle('On a phone, at the phone’s width')).toBeDefined();
    expect(part().getByTitle('As a bottom sheet, at the phone’s width')).toBeDefined();
    expect(about().getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
  });

  it('the danger zone’s samples press with no effect', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/danger-zone`);
    for (const name of ['Two rows', 'One row']) {
      const zone = within(part().getByRole('figure', { name }));
      for (const button of zone.getAllByRole('button')) await userEvent.click(button);
      expect(zone.getByRole('button', { name: words.person.delete })).toBeDefined();
    }
  });

  it('the check list, the countdown and the act menu are drawn at each state their contracts name, in the picked language', async () => {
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
    cleanup();

    open(`${BASE}/atoms/countdown`);
    expect(stateNames()).toEqual(['In minutes', 'In seconds', 'Ended']);
    const left = (name: string) => within(part().getByRole('figure', { name }));
    expect(
      left('In minutes').getByText(words.parts.countdownMinutes.replace('{{count}}', '9')),
    ).toBeDefined();
    expect(left('In seconds').getByText(/^Còn \d\d:\d\d$/)).toBeDefined();
    expect(left('Ended').getByText(words.person.qrEnded)).toBeDefined();
    cleanup();

    open(`${BASE}/atoms/action-menu`);
    expect(stateNames()).toEqual(['Plain acts', 'With a danger']);
    const plain = within(part().getByRole('figure', { name: 'Plain acts' }));
    await userEvent.click(plain.getByRole('button', { name: words.person.moreActs }));
    expect(plain.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.person.openCode,
      words.person.openPassword,
    ]);
    const danger = within(part().getByRole('figure', { name: 'With a danger' }));
    await userEvent.click(danger.getByRole('button', { name: words.person.moreActs }));
    expect(danger.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.person.openCode,
      words.person.switchOff,
    ]);
    // each act of a sample does nothing, and pressing it closes the menu
    await userEvent.click(danger.getByRole('menuitem', { name: words.person.switchOff }));
    expect(danger.queryByRole('menuitem')).toBeNull();
    await userEvent.click(danger.getByRole('button', { name: words.person.moreActs }));
    await userEvent.click(danger.getByRole('menuitem', { name: words.person.openCode }));
    await userEvent.click(plain.getByRole('button', { name: words.person.moreActs }));
    await userEvent.click(plain.getByRole('menuitem', { name: words.person.openCode }));
    await userEvent.click(plain.getByRole('button', { name: words.person.moreActs }));
    await userEvent.click(plain.getByRole('menuitem', { name: words.person.openPassword }));
  });

  it('the page tabs, the save bar, the header’s person and the detail field’s mark are drawn at each state their contracts name, in the picked language', async () => {
    const { vi: words } = DICTIONARIES;
    open(`${BASE}/organisms/page-tabs`);
    expect(stateNames()).toEqual(['First open', 'Another open']);
    const first = within(part().getByRole('figure', { name: 'First open' }));
    expect(first.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      words.person.tab.profile,
      words.person.tab.signIn,
      words.person.tab.permissions,
      words.person.tab.history,
    ]);
    expect(first.getByRole('tab', { name: words.person.tab.profile }).ariaSelected).toBe('true');
    const later = within(part().getByRole('figure', { name: 'Another open' }));
    expect(later.getByRole('tab', { name: words.person.tab.history }).ariaSelected).toBe('true');
    await userEvent.click(later.getByRole('tab', { name: words.person.tab.signIn }));
    expect(later.getByRole('tab', { name: words.person.tab.signIn }).ariaSelected).toBe('true');
    cleanup();

    open(`${BASE}/organisms/save-bar`);
    expect(stateNames()).toEqual(['Changes', 'A problem']);
    const changes = barIn('Changes');
    expect(changes.getByTestId('save-bar').textContent).toContain(
      `2 thay đổi chưa lưu trong ${SAMPLES.vi.person}: ${words.person.phone}, ${words.person.note}`,
    );
    // Undo in a sample does nothing
    await userEvent.click(changes.getByRole('button', { name: words.settings.undo }));
    expect(changes.getByTestId('save-bar')).toBeDefined();
    const problem = barIn('A problem');
    expect(problem.getByText(words.fields.invalidDate)).toBeDefined();
    expect(
      problem.getByRole('button', { name: words.settings.save }).hasAttribute('disabled'),
    ).toBe(true);
    cleanup();

    open(`${BASE}/organisms/page-header`);
    const person = within(part().getByRole('figure', { name: 'A person' }));
    expect(person.getByRole('heading', { level: 2, name: SAMPLES.vi.person })).toBeDefined();
    expect(person.getByText(SAMPLES.vi.shortName)).toBeDefined();
    expect(person.getByText(words.person.edit)).toBeDefined();
    cleanup();

    open(`${BASE}/molecules/detail-field`);
    expect(stateNames()).toEqual(['With a value, and with none', 'With a mark']);
    const mark = within(part().getByRole('figure', { name: 'With a mark' }));
    expect(mark.getByText(words.person.licenceLeft.replace('{{count}}', '78'))).toBeDefined();
  });

  it('the record list, the sheet, the status switch and the icon action are drawn at each state their contracts name, pressed, in the picked language', async () => {
    const { vi: words } = DICTIONARIES;
    const framed = (title: string, width: Width) => {
      const frame = part().getByTitle<HTMLIFrameElement>(title);
      atWidth(width);
      act(() => {
        fireEvent.load(frame);
      });
      return within(frame.contentDocument!.body);
    };
    open(`${BASE}/organisms/record-list`);
    expect(stateNames()).toEqual(['A table', 'Rows', 'Cards', 'Plain titles']);
    const table = framed('A table, at the PC’s width', 'wide');
    expect(table.getAllByRole('columnheader')).toHaveLength(5);
    fireEvent.click(table.getAllByRole('button', { name: SAMPLES.vi.person })[0]);
    fireEvent.click(table.getAllByRole('switch')[0]);
    fireEvent.click(table.getAllByRole('button', { name: words.person.openQr })[0]);
    fireEvent.click(table.getAllByRole('button', { name: words.person.moreActs })[0]);
    fireEvent.click(table.getAllByRole('menuitem', { name: words.staff.viewQuick })[0]);
    const rows = framed('Rows, at the tablet’s width', 'rows');
    expect(rows.getAllByTestId('record')).toHaveLength(3);
    const cards = framed('Cards, at the phone’s width', 'phone');
    expect(cards.getAllByRole('link', { name: words.staff.call })).toHaveLength(3);
    cleanup();

    open(`${BASE}/organisms/sheet`);
    expect(stateNames()).toEqual(['From the right', 'Bottom sheet']);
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
    const bottom = framed('Bottom sheet, at the phone’s width', 'phone');
    fireEvent.click(bottom.getByRole('button', { name: words.staff.viewQuick }));
    expect(bottom.getByRole('dialog', { name: SAMPLES.vi.person })).toBeDefined();
    cleanup();

    open(`${BASE}/atoms/status-switch`);
    expect(stateNames()).toEqual(['Working', 'Left']);
    const working = within(part().getByRole('figure', { name: 'Working' }));
    expect(working.getByRole<HTMLInputElement>('switch').checked).toBe(true);
    expect(working.getByText(words.staff.chipActive)).toBeDefined();
    fireEvent.click(working.getByRole('switch'));
    expect(working.getByRole<HTMLInputElement>('switch').checked).toBe(false);
    const left = within(part().getByRole('figure', { name: 'Left' }));
    expect(left.getByRole<HTMLInputElement>('switch').checked).toBe(false);
    cleanup();

    open(`${BASE}/atoms/icon-action`);
    expect(stateNames()).toEqual(['An act', 'A call', 'A main act', 'A title row’s add']);
    fireEvent.click(
      within(part().getByRole('figure', { name: 'An act' })).getByRole('button', {
        name: words.person.openQr,
      }),
    );
    expect(
      within(part().getByRole('figure', { name: 'A call' }))
        .getByRole('link', { name: words.staff.call })
        .getAttribute('href'),
    ).toBe('tel:0901234567');
    const main = within(part().getByRole('figure', { name: 'A main act' })).getByRole('button', {
      name: words.operator.approve,
    });
    expect(main.getAttribute('data-variant')).toBe('filled');
    fireEvent.click(main);
    const add = within(part().getByRole('figure', { name: 'A title row’s add' })).getByRole(
      'link',
      {
        name: words.staff.add,
      },
    );
    expect(add.getAttribute('href')).toBe('/staff/new');
    expect(add.getAttribute('data-variant')).toBe('subtle');
    cleanup();

    open(`${BASE}/molecules/column-menu`);
    expect(stateNames()).toEqual(['Sort', 'Values', 'Formula']);
    const menu = framed('Formula, at the PC’s width', 'wide');
    const column = 'Ngày ký hợp đồng';
    await userEvent.click(
      menu.getByRole('button', { name: words.column.filterBy.replace('{{column}}', column) }),
    );
    await userEvent.type(menu.getByRole('textbox', { name: words.column.formula }), 'soon');
    await userEvent.click(menu.getByRole('button', { name: words.column.apply }));
    expect(menu.getByText(words.column.formulaInvalid)).toBeDefined();
    await userEvent.clear(menu.getByRole('textbox', { name: words.column.formula }));
    await userEvent.type(menu.getByRole('textbox', { name: words.column.formula }), '>=01/01/2025');
    await userEvent.click(menu.getByRole('button', { name: words.column.apply }));
    expect(
      await menu.findByRole('button', {
        name: words.column.filterByOn.replace('{{column}}', column),
      }),
    ).toBeDefined();
  });

  it('the phone’s parts are drawn at each state their contracts name, in the picked language, and answer a press', async () => {
    const { vi: words } = DICTIONARIES;
    const framed = (title: string) => {
      const frame = part().getByTitle<HTMLIFrameElement>(title);
      atWidth('phone');
      act(() => {
        fireEvent.load(frame);
      });
      return within(frame.contentDocument!.body);
    };
    open(`${BASE}/molecules/title-row`);
    expect(stateNames()).toEqual(['A list’s title', 'With a way back']);
    const title = framed('A list’s title, at the phone’s width');
    expect(title.getByRole('heading', { level: 2, name: words.staff.title })).toBeDefined();
    expect(title.getByRole('link', { name: words.staff.add }).getAttribute('href')).toBe(
      '/staff/new',
    );
    fireEvent.click(title.getByRole('button', { name: words.staff.searchOpen }));
    const back = framed('With a way back, at the phone’s width');
    expect(back.getByRole('link', { name: words.staff.back })).toBeDefined();
    fireEvent.click(back.getByRole('button', { name: words.person.edit }));
    cleanup();

    open(`${BASE}/organisms/list-head`);
    expect(stateNames()).toEqual(['Title', 'Search open']);
    const head = framed('Title, at the phone’s width');
    fireEvent.click(head.getByRole('button', { name: words.staff.searchOpen }));
    expect(head.getByRole('textbox', { name: words.staff.search })).toBeDefined();
    fireEvent.click(head.getByRole('button', { name: words.parts.cancel }));
    expect(head.getByRole('heading', { name: words.staff.title })).toBeDefined();
    const open2 = framed('Search open, at the phone’s width');
    fireEvent.change(open2.getByRole('textbox', { name: words.staff.search }), {
      target: { value: 'an' },
    });
    expect(open2.getByRole<HTMLInputElement>('textbox').value).toBe('an');
    cleanup();

    open(`${BASE}/atoms/filter-chip`);
    expect(stateNames()).toEqual(['Unset', 'Set']);
    expect(
      within(part().getByRole('figure', { name: 'Unset' })).getByRole('button', {
        name: words.staff.filterDepartment,
      }),
    ).toBeDefined();
    const set = within(part().getByRole('figure', { name: 'Set' })).getByRole('button');
    fireEvent.click(set);
    expect(set.getAttribute('data-set')).toBe('true');
    cleanup();

    open(`${BASE}/molecules/filter-chips`);
    expect(stateNames()).toEqual(['Overflowing']);
    const chips = framed('Overflowing, at the phone’s width');
    expect(chips.getByRole('group', { name: words.staff.filters })).toBeDefined();
    fireEvent.click(chips.getByRole('button', { name: words.staff.filterPosition }));
    cleanup();

    open(`${BASE}/organisms/picker-sheet`);
    expect(stateNames()).toEqual(['A choice made']);
    const picker = framed('A choice made, at the phone’s width');
    expect(picker.queryByRole('dialog')).toBeNull();
    fireEvent.click(picker.getByRole('button', { name: words.staff.filterDepartment }));
    const sheet = within(picker.getByRole('dialog', { name: words.staff.filterDepartment }));
    fireEvent.click(sheet.getByRole('radio', { name: words.staff.noDepartment }));
    await waitFor(() => expect(picker.queryByRole('dialog')).toBeNull());
    fireEvent.click(
      picker.getByRole('button', {
        name: `${words.staff.filterDepartment}: ${words.staff.noDepartment}`,
      }),
    );
    fireEvent.click(picker.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(picker.queryByRole('dialog')).toBeNull());
    expect(
      picker.getByRole('button', {
        name: `${words.staff.filterDepartment}: ${words.staff.noDepartment}`,
      }),
    ).toBeDefined();
    cleanup();

    open(`${BASE}/organisms/menu-sheet`);
    expect(stateNames()).toEqual(['Opened by the user mark']);
    const menu = framed('Opened by the user mark, at the phone’s width');
    expect(menu.queryByRole('dialog')).toBeNull();
    fireEvent.click(menu.getByRole('button', { name: SAMPLES.vi.person }));
    expect(menu.getByRole('dialog', { name: SAMPLES.vi.person })).toBeDefined();
    fireEvent.click(menu.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(menu.queryByRole('dialog')).toBeNull());
    cleanup();

    open(`${BASE}/atoms/list-row`);
    expect(stateNames()).toEqual(['Plain', 'Placeholder', 'With a tag', 'Swiped open']);
    const placeholder = framed('Placeholder, at the phone’s width');
    expect(placeholder.getByText(words.staff.noPosition)).toBeDefined();
    expect(
      framed('With a tag, at the phone’s width').getByText(words.staff.chipInactive),
    ).toBeDefined();
    const swiped = framed('Swiped open, at the phone’s width');
    expect(swiped.getByRole('link', { name: words.staff.call })).toBeDefined();
    fireEvent.click(swiped.getByRole('button', { name: words.person.openQr }));
    fireEvent.click(
      framed('Plain, at the phone’s width').getByRole('button', {
        name: SAMPLES.vi.people[1].name,
      }),
    );
    cleanup();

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
    cleanup();

    open(`${BASE}/organisms/grouped-list`);
    expect(stateNames()).toEqual(['Groups', 'With its foot']);
    const groups = framed('Groups, at the phone’s width');
    expect(groups.getAllByRole('heading', { level: 3 })).toHaveLength(2);
    const foot = framed('With its foot, at the phone’s width');
    fireEvent.click(foot.getByRole('button', { name: words.staff.filtersClear }));
    expect(
      foot.getByText(words.staff.shownOf.replace('{{shown}}', '3').replace('{{total}}', '7')),
    ).toBeDefined();
  });

  it('the record page is a kind of page whose four states read first, edit in place with the bar, show the newer values after a lost save, and fit a phone', async () => {
    const { en } = DICTIONARIES;
    const entry = ENTRIES.find((each) => each.name === 'The record page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    expect(entry.mustHave).toHaveLength(6);
    expect(entry.states.map((state) => state.name)).toEqual([
      'Read first',
      'Editing with the bar',
      'A save that lost',
      'On a phone',
    ]);
    expect(entry.states.map((state) => 'phone' in state && state.phone)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    // Read first: text, no boxes, no bar, "Edit" the main act, the tabs.
    const read = figure('Read first');
    expect(read.queryAllByRole('textbox')).toHaveLength(0);
    expect(read.queryByTestId('save-bar')).toBeNull();
    expect(read.getByRole('button', { name: en.person.edit }).getAttribute('data-variant')).toBe(
      'filled',
    );
    expect(read.getAllByRole('tab')).toHaveLength(4);
    // Editing: boxes, the bar counting the one change, Cancel quiet.
    const editing = figure('Editing with the bar');
    expect(editing.getAllByRole('textbox').length).toBeGreaterThan(0);
    expect(editing.getByTestId('save-bar').textContent).toContain('1 unsaved change');
    expect(editing.getByRole('button', { name: en.person.stopEdit })).toBeDefined();
    // Lost: the message and the newer phone under its box.
    const lost = figure('A save that lost');
    expect(lost.getByRole('alert').textContent).toContain(en.person.conflict);
    expect(lost.getByText(en.person.latest.replace('{{value}}', '0903 111 999'))).toBeDefined();
    // Pressing Edit opens the boxes; typing back the first phone and pressing Undo reads again.
    fireEvent.click(read.getByRole('button', { name: en.person.edit }));
    expect(read.getAllByRole('textbox').length).toBeGreaterThan(0);
    expect(read.queryByTestId('save-bar')).toBeNull();
    const phone = read.getByRole('textbox', { name: en.person.phone });
    fireEvent.change(phone, { target: { value: '0901 000 000' } });
    expect(read.getByTestId('save-bar')).toBeDefined();
    fireEvent.click(read.getByRole('button', { name: en.settings.undo }));
    expect(read.queryAllByRole('textbox')).toHaveLength(0);
    // The menu's act does nothing and closes it.
    await userEvent.click(read.getByRole('button', { name: en.person.moreActs }));
    await userEvent.click(read.getByRole('menuitem', { name: en.person.openCode }));
    expect(read.queryByRole('menuitem')).toBeNull();
    // Another tab is a placeholder panel.
    fireEvent.click(read.getByRole('tab', { name: en.person.tab.history }));
    expect(read.getByText(en.person.tab.history, { selector: 'p' })).toBeDefined();
    // On a phone: the title row's way back and pencil, the row of acts, the tabs; the presses do nothing.
    const frame = part().getByTitle<HTMLIFrameElement>('On a phone, at the phone’s width');
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    const onPhone = within(frame.contentDocument!.body);
    expect(onPhone.getByRole('link', { name: en.staff.back }).textContent).toBe(en.staff.title);
    fireEvent.click(onPhone.getByRole('button', { name: en.person.edit }));
    fireEvent.click(onPhone.getByRole('button', { name: en.person.openQr }));
    expect(onPhone.getByRole('link', { name: en.staff.call })).toBeDefined();
    expect(onPhone.getAllByRole('tab')).toHaveLength(4);
  });

  it('11: draws the door card’s sign-in and its scan page’s first view in sentence case', () => {
    open(`${BASE}/organisms/door-card`);

    expect(part().getByRole('heading', { name: 'Đăng nhập vào tài khoản của bạn' })).toBeDefined();
    expect(part().getByRole('heading', { name: DICTIONARIES.vi.qrScan.title })).toBeDefined();
    expect(part().getAllByText('hoặc')).toHaveLength(2);
    // The scan page's way back is the password sign-in's own words, drawn on its first view.
    expect(
      within(part().getByRole('figure', { name: 'Login link' })).getByRole('link', {
        name: DICTIONARIES.vi.qrSignIn.password,
      }),
    ).toBeDefined();
  });

  it('213 case 7: a rule says in words what holds it and whether the app follows it, or the item that moves it', () => {
    expect(heldWords('review')).toBe('Held by review.');
    expect(heldWords({ check: 'a/b.test.ts' })).toBe('Held by a/b.test.ts.');
    expect(followedWords('yes')).toBe('The app follows it.');
    expect(followedWords({ item: 12 })).toBe('Not yet: open item 12 moves it.');
  });

  it('11: draws the values', () => {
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

  it('213 case 8: Values gives each role, on-brand value, wash, style and meaning its use line, from the guideline', () => {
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

  it('213 case 8: Values gives each spacing step, width, icon size, corner, shadow and format its use line, from the guideline, next to its value', () => {
    open(`${BASE}/foundations/values`);
    const { spacing, widths, icons, corners, shadows, formats } = GUIDELINE.values;
    const tables = [
      [spacing, Object.keys(SPACING), 5],
      [widths, Object.keys(WIDTHS), 7],
      [icons, Object.keys(ICON_SIZES), 5],
      [corners, Object.keys(RADII), 5],
      [shadows, ['lg', 'xl', 'bar-shadow', 'header-shadow'], 4],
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
    // The value drawn is the table's, not a copy: its own text, beside its name.
    const valueOf = (name: string, value: string) =>
      part()
        .getAllByText(name, { exact: true })
        .some((el) => el.nextElementSibling?.textContent === value);
    expect(valueOf('md', SPACING.md)).toBe(true);
    expect(valueOf('card', `${WIDTHS.card} px`)).toBe(true);
    expect(valueOf('mark', `${ICON_SIZES.mark} px`)).toBe(true);
    expect(valueOf('xl', RADII.xl)).toBe(true);
  });

  it('213 case 9: Values draws each role’s value as credoVariables writes it for the chosen colour, and it follows the colour', async () => {
    const written = (colour: string) =>
      credoVariables({ colors: { brand: shadesOf(colour) } } as never).variables;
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

    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: 'Colour theme' }));
    await user.click(
      within(await screen.findByRole('listbox')).getByRole('option', { name: 'Emerald' }),
    );
    const emerald = written(PALETTES.find(({ name }) => name === 'emerald')!.shades[7]);
    expect(read()).toEqual(
      Object.fromEntries(names.map((role) => [role, emerald[`--credo-${role}`]])),
    );
    // A value that follows the colour moves with it: some stock colour writes a role differently.
    expect(
      PALETTES.some(({ shades }) =>
        names.some((role) => written(shades[7])[`--credo-${role}`] !== steel[`--credo-${role}`]),
      ),
    ).toBe(true);
    window.localStorage.clear();
  });

  it('213 case 10: Values draws each text style’s size, line height, weight and spacing, its name in plain letters', () => {
    open(`${BASE}/foundations/values`);
    const FACTS: Record<keyof typeof TYPE, string> = {
      pageTitle: 'size 22 px · line height 1.4 · weight 700 · spacing 0 px',
      listTitle: 'size 28 px · line height 1.3 · weight 700 · spacing 0 px',
      groupLabel: 'size 12 px · line height 1.4 · weight 600 · spacing 0.72 px',
      sectionLabel: 'size 12 px · line height 1.4 · weight 700 · spacing 0.5 px',
      fieldLabel: 'size 12 px · line height 1.4 · weight 600 · spacing 0.3 px',
      body: 'size 16 px · line height 1.55 · weight 400 · spacing 0 px',
      bodyStrong: 'size 16 px · line height 1.55 · weight 600 · spacing 0 px',
      caption: 'size 14 px · line height 1.45 · weight 400 · spacing 0 px',
    };
    for (const [name, facts] of Object.entries(FACTS)) {
      const plain = part().getByText(name, { exact: true });
      // The name is written as typed, outside any style that would change its letters.
      expect(plain.style.textTransform).toBe('');
      expect(plain.nextElementSibling?.textContent).toBe(facts);
    }
    expect(Object.keys(FACTS)).toEqual(Object.keys(TYPE));
  });

  it('213 case 8: Values draws each note at the top of the state it is about, and no state draws another’s', () => {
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

  it('213 case 8: Values draws the four meanings, each with the Mantine colour that draws it and its line', () => {
    open(`${BASE}/foundations/values`);
    for (const [tone, colour] of Object.entries(TONES)) {
      const name = part().getByText(tone, { exact: true });
      expect(name.nextElementSibling?.textContent).toBe(colour);
      expect(name.nextElementSibling?.nextElementSibling?.textContent).toBe(
        GUIDELINE.values.tones[tone as keyof typeof TONES],
      );
    }
    expect(Object.values(TONES)).toEqual(['red', 'green', 'orange', 'gray']);
  });

  it('9: On the brand draws the six colours’ header, buttons and menu, before the rule and after, each with its ratio', () => {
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
        const tuple = shadesOf(shades[7]);
        const said = (pick: ReturnType<typeof onBrand>) => `${pick.ink} ${pick.least.toFixed(2)}:1`;
        expect(row.getAllByText(/:1$/).map((node) => node.textContent)).toEqual([
          said(beforeOf(tuple, surface)),
          said(onBrand(tuple, surface)),
        ]);
      }
    }
    // Two typed colours follow the six on each surface: the walks' company's moves a shade under
    // white, and a light one gets dark text.
    for (const [state, surface] of surfaces) {
      const plate = within(part().getByRole('figure', { name: state }));
      for (const colour of [DEMO_CONFIG.colour, '#d97757']) {
        const row = within(
          plate.getByRole('rowheader', { name: `Typed ${colour}` }).closest('tr')!,
        );
        const tuple = shadesOf(colour);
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
      .getByRole('rowheader', { name: 'Typed #2f7d6d' })
      .closest('tr')!;
    expect(within(company).getByText('white 4.91:1')).toBeDefined();
    // Emerald's buttons, the one stock change: white fails at 3.77, dark reads at 4.71.
    const emerald = within(part().getByRole('figure', { name: 'Buttons' }))
      .getByRole('rowheader', { name: 'Emerald' })
      .closest('tr')!;
    expect(within(emerald).getByText(/^white [0-3]\.\d\d:1$/)).toBeDefined();
    expect(within(emerald).getByText(/^dark [4-9]\.\d\d:1$/)).toBeDefined();
  });

  it('19: On the brand draws a links row, before and after, each with its ratio', () => {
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
      [`Typed ${DEMO_CONFIG.colour}`, DEMO_CONFIG.colour],
      ['Typed #d97757', '#d97757'],
    ];
    for (const [label, colour] of labels) {
      const shades = shadesOf(colour);
      const row = within(plate.getByRole('rowheader', { name: label }).closest('tr')!);
      expect(row.getAllByText(/:1$/).map((node) => node.textContent)).toEqual([
        `shade 6 ${contrast('#ffffff', shades[6]).toFixed(2)}:1`,
        said(onWhite(shades, 6)),
      ]);
    }
    // Emerald's links, the stock change: shade 6 reads 3.77 on white, shade 7 reads 5.48.
    const emerald = within(plate.getByRole('rowheader', { name: 'Emerald' }).closest('tr')!);
    expect(emerald.getByText('shade 6 3.77:1')).toBeDefined();
    expect(emerald.getByText('shade 7 5.48:1')).toBeDefined();
  });

  it('12: draws no picture of the old app beside any part', () => {
    open(`${BASE}/organisms/door-card`);

    expect(screen.queryByText('Legacy')).toBeNull();
    expect(screen.queryAllByRole('img', { name: /^The legacy/ })).toHaveLength(0);
  });

  it('12: is light whatever the device asks', () => {
    window.localStorage.setItem('mantine-color-scheme-value', 'dark');
    open(BASE);

    expect(document.documentElement.getAttribute('data-mantine-color-scheme')).toBe('light');
  });

  it('the side list: a button hides the whole list so the part takes the width, and shows it again', async () => {
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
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
    const user = userEvent.setup();
    open(`${BASE}/atoms/field-label`);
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
      const user = userEvent.setup();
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
      const user = userEvent.setup();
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
      const user = userEvent.setup();
      await user.click(picker());
      await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name }));
    };
    const page = () => within(part().getByRole('figure', { name: 'A page, from parts' }));

    it('231 case 1: the samples are Vietnamese first, English once picked, the pick is kept, and an unknown one opens on Vietnamese', async () => {
      open(`${BASE}/pages/the-page-base`);
      expect(picker().value).toBe(LANGUAGE_NAMES.vi);
      expect(
        page().getByRole('columnheader', { name: DICTIONARIES.vi.lists.columns.name }),
      ).toBeDefined();
      expect(page().getByRole('link', { name: SAMPLES.vi.people[1].name })).toBeDefined();
      // The picker sits beside the colour theme, in one section of the right column.
      expect(picker().closest('section')).toBe(
        about().getByRole('combobox', { name: 'Colour theme' }).closest('section'),
      );

      await choose(LANGUAGE_NAMES.en);
      expect(picker().value).toBe(LANGUAGE_NAMES.en);
      expect(
        page().getByRole('columnheader', { name: DICTIONARIES.en.lists.columns.name }),
      ).toBeDefined();
      expect(page().getByRole('link', { name: SAMPLES.en.people[1].name })).toBeDefined();
      expect(page().queryByRole('link', { name: SAMPLES.vi.people[1].name })).toBeNull();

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

    it('231 case 1: the picker is on the page of no part, and with no browser storage the gallery opens on Vietnamese and still switches', async () => {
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

    it('231 case 2: a sample a screen says reads the dictionary by key, one no screen says reads samples.ts, each in the picked language', async () => {
      // The ListTable's own entry, first in Vietnamese: its headings are the dictionary's.
      open(`${BASE}/pages/list-table`);
      expect(
        part().getByRole('columnheader', { name: DICTIONARIES.vi.lists.columns.phone }),
      ).toBeDefined();
      cleanup();
      open(`${BASE}/pages/the-page-base`);
      for (const language of ['vi', 'en'] as const) {
        if (language === 'en') await choose(LANGUAGE_NAMES.en);
        const words = DICTIONARIES[language];
        // By key: the back link, the save button, the labels and the status are the screens' own.
        expect(page().getByRole('link', { name: words.staff.back })).toBeDefined();
        expect(page().getByRole('button', { name: words.person.save })).toBeDefined();
        expect(page().getAllByText(words.person.phone).length).toBeGreaterThan(0);
        expect(page().getByText(words.staff.chipActive)).toBeDefined();
        // By samples.ts: the title, the person and the message are no screen's.
        expect(
          page().getByRole('heading', { level: 2, name: SAMPLES[language].staffMember }),
        ).toBeDefined();
        expect(page().getAllByText(SAMPLES[language].person).length).toBeGreaterThan(0);
        expect(page().getByText(SAMPLES[language].changesKept)).toBeDefined();
      }
      // The ListTable's own entry draws the same table in the picked language, English now.
      cleanup();
      open(`${BASE}/pages/list-table`);
      expect(
        part().getByRole('columnheader', { name: DICTIONARIES.en.lists.columns.phone }),
      ).toBeDefined();
    });

    it('231 case 3: the gallery’s own words stay English whatever the pick, the plates’ words follow it', async () => {
      open(`${BASE}/organisms/page-header`);
      const entry = ENTRIES.find((each) => each.name === 'PageHeader')!;
      for (const language of ['vi', 'en'] as const) {
        if (language === 'en') await choose(LANGUAGE_NAMES.en);
        expect(about().getByText(entry.description)).toBeDefined();
        expect(about().getByText(entry.props)).toBeDefined();
        expect(about().getByRole('heading', { level: 3, name: 'Use when' })).toBeDefined();
        expect(stateNames()).toEqual([
          'With actions',
          'Title only',
          'With status and subtitle',
          'A person',
          'On a phone',
          'A person on a phone',
        ]);
        expect(
          part().getAllByRole('heading', { level: 2, name: DICTIONARIES[language].nav.staff }),
        ).toHaveLength(2);
        expect(
          part().getByRole('button', { name: DICTIONARIES[language].staff.add }),
        ).toBeDefined();
      }
    });

    it('231 case 4: the Formats state draws a price, a number’s marks, a day and a time in the picked language', async () => {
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
    expect(bar().queryByRole('combobox')).toBeNull();
  });

  it('the workbench: a part with no kind has its group and name for a path, and an address naming no part has none', () => {
    open(`${BASE}/foundations/values`);
    expect(bar().getByText('Foundations /')).toBeDefined();
    expect(bar().getByText('Values')).toBeDefined();
    cleanup();

    open(`${BASE}/organisms/no-such-part`);
    expect(bar().queryByText(/\//)).toBeNull();
  });

  it('the workbench: the right column holds the part’s name, description, props, the Show switch, the states to pick and the theme picker', async () => {
    const user = userEvent.setup();
    open(`${BASE}/organisms/door-card`);

    expect(about().getByRole('heading', { level: 2, name: 'DoorCard' })).toBeDefined();
    expect(about().getByText(/^A door’s card|^A door's card/)).toBeDefined();
    expect(about().getByRole('heading', { level: 3, name: 'Props' })).toBeDefined();
    expect(
      about().getByText(
        'name: string · logo?: string · formatted?: string · description?: string · changed?: ChangedTexts · children: ReactNode',
      ),
    ).toBeDefined();
    expect(about().getByRole('heading', { level: 3, name: 'Show' })).toBeDefined();
    expect(about().getByRole('combobox', { name: 'Colour theme' })).toBeDefined();
    expect(about().queryAllByRole('figure')).toHaveLength(0);

    await user.click(about().getByRole('button', { name: 'One at a time' }));
    expect(about().getByRole('button', { name: 'Login link' })).toBeDefined();
  });

  it('232: the right column puts the controls (Show, the states, the theme picker) before the part’s notes', async () => {
    const user = userEvent.setup();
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
      about().getByRole('button', { name: 'Side by side' }),
      about().getByRole('group', { name: 'States' }),
      about().getByRole('combobox', { name: 'Colour theme' }),
    ];
    for (const control of controls) {
      for (const note of notes) expect(before(control, note)).toBe(true);
    }
  });

  it('the workbench: each state is a plate on the stage with its name under it, outside the right column', () => {
    open(`${BASE}/organisms/door-card`);

    const plate = part().getByRole('figure', { name: 'Sign-in' });
    expect(within(plate).getByText('Sign-in').tagName).toBe('FIGCAPTION');
    expect(plate.closest('aside')).toBeNull();
  });

  it('the workbench: an address that names no part keeps the theme picker beside its message', () => {
    open(`${BASE}/organisms/no-such-part`);

    expect(screen.getByRole('combobox', { name: 'Colour theme' })).toBeDefined();
    expect(screen.queryByRole('complementary', { name: 'About this part' })).toBeNull();
  });

  it('505: an entry outside the three levels that names a part names a file of `parts/` that exports it, and the files with an entry are the page base’s and the branding’s', () => {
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
    // the page base's four (PageShell, DetailColumns, FieldPair, ListTable) and the branding four
    expect(files).toEqual([
      'BrandPreview.tsx',
      'DetailCards.tsx',
      'IconPreview.tsx',
      'IdentityFields.tsx',
      'ListTable.tsx',
      'PageShell.tsx',
      'PictureField.tsx',
    ]);
    expect(named.map(({ name }) => name).sort()).toEqual([
      'BrandPreview',
      'DetailColumns',
      'FieldPair',
      'IconPreview',
      'IdentityFields',
      'ListTable',
      'PageShell',
      'PictureField',
    ]);
  });

  it('213 case 1: every entry carries one to three use lines and one to three don’t-use lines', () => {
    expect(ENTRIES).toHaveLength(91);
    for (const entry of ENTRIES) {
      for (const lines of [entry.useWhen, entry.dontUseWhen]) {
        expect(lines.length, entry.name).toBeGreaterThanOrEqual(1);
        expect(lines.length, entry.name).toBeLessThanOrEqual(3);
        for (const line of lines) expect(line.trim(), entry.name).not.toBe('');
      }
    }
  });

  // Walks every entry: 30 s (item 671). 4.2 s alone on the Mac, 8.6 s under the gate's load
  // (cmd-bc9ee9); the runner's whole ui step ran about six times slower than the Mac's (527 s
  // against 85 s, 2026-12-01), so about 25 s there: 30 s keeps the margin.
  it('213 case 2: an entry’s “instead” names an entry that exists, and the panel links to its address', () => {
    const withInstead = ENTRIES.filter((entry) => entry.instead !== undefined);
    expect(withInstead.length).toBeGreaterThan(0);
    for (const entry of withInstead) {
      const target = ENTRIES.find(({ name }) => name === entry.instead);
      expect(target, `${entry.name} instead ${entry.instead}`).toBeDefined();
      expect(target?.name).not.toBe(entry.name);

      open(`${BASE}/${slugOf(entry.group)}/${slugOf(entry.name)}`);
      const link = about().getByRole('link', { name: entry.instead });
      expect(link.getAttribute('href')).toBe(
        `${BASE}/${slugOf(target!.group)}/${slugOf(target!.name)}`,
      );
      cleanup();
    }

    open(`${BASE}/atoms/field-label`);
    expect(about().queryByText(/^Instead:/)).not.toBeNull();
    cleanup();
    open(`${BASE}/atoms/back-link`);
    expect(about().queryByText(/^Instead:/)).toBeNull();
  }, 30_000);

  // Walks every entry: 30 s (item 671). One test a group, so each walks a share: the slowest took
  // 1.5 s alone on the Mac (2026-12-01); six times slower on the runner (527 s against 85 s) is
  // about 9 s, near the old 10 s, so it is lifted to 30 s too.
  it.each([...new Set(ENTRIES.map((entry) => entry.group))])(
    '213 case 3: the side panel shows the part’s use lines under its description, before its props, %s',
    (group) => {
      for (const entry of ENTRIES.filter((each) => each.group === group)) {
        open(`${BASE}/${slugOf(entry.group)}/${slugOf(entry.name)}`);
        const side = about();
        const use = side.getByRole('heading', { level: 3, name: 'Use when' });
        const dont = side.getByRole('heading', { level: 3, name: 'Don’t use when' });
        for (const line of [...entry.useWhen, ...entry.dontUseWhen]) {
          expect(side.getByText(line), entry.name).toBeDefined();
        }
        const before = (a: Node, b: Node) =>
          Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        expect(before(side.getByText(entry.description), use), entry.name).toBe(true);
        expect(before(use, dont), entry.name).toBe(true);
        expect(
          before(dont, side.getByRole('heading', { level: 3, name: 'Props' })),
          entry.name,
        ).toBe(true);
        cleanup();
      }
    },
    30_000,
  );

  it('3: asks search engines not to list it and carries its title', () => {
    open(BASE);

    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex',
    );
    expect(document.title).toBe('Credo: the design system’s gallery');
  });

  it('213 case 21: Values gives each weight and each size its use line, from the guideline, beside its value', () => {
    open(`${BASE}/foundations/values`);
    const { weights, sizes } = GUIDELINE.values;
    for (const [table, values, unit] of [
      [weights, WEIGHTS, ''],
      [sizes, SIZES, ' px'],
    ] as const) {
      expect(Object.keys(table)).toEqual(Object.keys(values));
      for (const [name, line] of Object.entries(table)) {
        const row = part().getAllByText(line)[0]?.parentElement;
        expect(row?.textContent, name).toContain(name);
        expect(row?.textContent, name).toContain(
          `${String(values[name as keyof typeof values])}${unit}`,
        );
      }
    }
  });

  it('213 case 13: the entries of FormMessage and PageState draw each kind and state at its contract’s tone and role', () => {
    const states = (name: string) =>
      GUIDELINE.contracts.find((contract) => contract.part === name)!.states;
    // A contract that lost its states would quiet the loops below.
    expect(states('FormMessage').map((state) => state.name)).toEqual([
      'Error',
      'Warning',
      'Success',
      'Info',
      'Saved',
      'Standing',
    ]);
    expect(states('PageState').map((state) => state.name)).toEqual([
      'Loading',
      'Failed',
      'Forbidden',
      'Nothing',
      'Empty',
      'Not found',
    ]);
    const entry = (name: string) => ENTRIES.find((each) => each.name === name)!;
    expect(entry('FormMessage').states).toBe(FormMessageStates);
    expect(entry('PageState').states).toBe(PageStateStates);
    let toned = 0;
    for (const name of ['FormMessage', 'PageState']) {
      open(`${BASE}/${slugOf(entry(name).group)}/${slugOf(name)}`);
      for (const { name: state, tone, role } of states(name)) {
        const plate = within(part().getByRole('figure', { name: state }));
        if (role) {
          const spoken = plate.getByRole(role);
          if (tone) {
            toned += 1;
            expect(spoken.getAttribute('class') ?? '', state).toContain('Alert');
            expect(spoken.getAttribute('style'), state).toContain(
              `--mantine-color-${TONES[tone]}-`,
            );
          }
        }
      }
      cleanup();
    }
    expect(toned).toBe(7);
    // The spoken roles split as the contract says: an error and a warning alert, the rest are status.
    open(`${BASE}/molecules/form-message`);
    expect(part().getAllByRole('alert')).toHaveLength(2);
    expect(part().getAllByRole('status')).toHaveLength(3);
    expect(part().getAllByRole('note')).toHaveLength(1);
    cleanup();
    open(`${BASE}/organisms/page-state`);
    expect(part().getAllByRole('alert')).toHaveLength(1);
    expect(part().getAllByRole('status')).toHaveLength(4);
    // The failed plate's sample retry acts without a page behind it: the press changes nothing.
    fireEvent.click(within(part().getByRole('figure', { name: 'Failed' })).getByRole('button'));
    expect(part().getAllByRole('alert')).toHaveLength(1);
    // The loader is named by the dictionary's words, in the language the gallery draws in.
    expect(
      within(part().getByRole('figure', { name: 'Loading' })).getByLabelText(
        DICTIONARIES.vi.common.loading,
      ),
    ).toBeDefined();
  });

  it('213 case 13: a part’s panel shows what it takes and what it decides, and the item that moves the screens', () => {
    open(`${BASE}/molecules/form-message`);
    const side = about();
    const takes = side.getByRole('heading', { level: 3, name: 'Takes from a screen' });
    const decides = side.getByRole('heading', { level: 3, name: 'Decides itself' });
    expect(takes.compareDocumentPosition(decides) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const { takes: given, decides: decided } = GUIDELINE.contracts[0];
    for (const { prop } of given) expect(side.getByText(prop, { exact: true })).toBeDefined();
    for (const { what } of decided)
      expect(side.getByText(new RegExp(what.slice(0, 20)))).toBeDefined();
    expect(side.getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
    cleanup();
    // A page with no contract has neither section: Values is no part.
    open(`${BASE}/foundations/values`);
    expect(about().queryByRole('heading', { name: 'Takes from a screen' })).toBeNull();
  });

  it('213 case 15: the entry of ActionButton draws a button at each meaning’s look, a danger red', () => {
    const states = GUIDELINE.contracts.find((contract) => contract.part === 'ActionButton')!.states;
    expect(states.map((state) => state.look)).toEqual(['filled', 'default', 'subtle', 'red']);
    open(`${BASE}/atoms/action-button`);
    const looks = states.map(({ name }) =>
      within(part().getByRole('figure', { name })).getByRole('button'),
    );
    expect(looks.map((button) => button.getAttribute('data-variant'))).toEqual([
      'filled',
      'default',
      'subtle',
      'filled',
    ]);
    expect(looks[3].getAttribute('style')).toContain(`--mantine-color-${TONES.danger}-`);
    expect(looks[0].getAttribute('style') ?? '').not.toContain(`--mantine-color-${TONES.danger}-`);
    expect(about().getByText(/The app follows it\./)).toBeDefined();
  });

  it('213 case 14: the entry of StatusBadge draws each status of the records in its word, a built part’s panel saying it is in use', () => {
    open(`${BASE}/atoms/status-badge`);
    expect(stateNames()).toEqual(['An order', 'A delivery request', 'A person']);
    const chips = [...document.querySelectorAll('[data-status]')];
    expect(chips.map((chip) => chip.getAttribute('data-status'))).toEqual([
      'draft',
      'confirmed',
      'fulfilled',
      'cancelled',
      'waiting',
      'delivered',
      'cancelled',
      'active',
      'inactive',
    ]);
    const { state } = DICTIONARIES.vi.orders;
    expect(chips.map((chip) => chip.textContent)).toEqual([
      state.draft,
      state.confirmed,
      state.fulfilled,
      state.cancelled,
      state.waiting,
      state.delivered,
      state.cancelled,
      DICTIONARIES.vi.staff.chipActive,
      DICTIONARIES.vi.staff.chipInactive,
    ]);
    expect(about().getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
  });

  it('213 case 13: a built part’s contract says the app follows it, and has no “to come”', () => {
    render(
      <CredoMantine colour={CREDO_COLOUR} test>
        <ContractPanel contract={{ ...GUIDELINE.contracts[0], followed: 'yes' }} />
      </CredoMantine>,
    );
    expect(screen.getByText(/The app follows it\./)).toBeDefined();
    expect(screen.queryByText(/To come/)).toBeNull();
  });

  it('213 case 13: a part not yet built has its panel say it is to come, and the item that builds it', () => {
    render(
      <CredoMantine colour={CREDO_COLOUR} test>
        <ContractPanel contract={{ ...GUIDELINE.contracts[0], followed: { item: 651 } }} />
      </CredoMantine>,
    );
    expect(screen.getByText(/To come: open item 651 builds it\./)).toBeDefined();
  });

  it('213 case 16: each slot of the page base is an entry with a contract, and the base draws a page from them', async () => {
    const SLOTS = [
      'PageShell',
      'PageHeader',
      'SectionCard',
      'DetailColumns',
      'FieldPair',
      'BackLink',
      'ListTable',
    ];
    // The Pages group holds the base and four of the slots; the other three sit in their levels.
    const inPages = ENTRIES.filter((entry) => entry.group === 'Pages').map((entry) => entry.name);
    expect(inPages).toEqual([
      'The page base',
      'PageShell',
      'DetailColumns',
      'FieldPair',
      'ListTable',
      'The list page',
      'The form page',
      'The phone page',
      'The day sheet',
      'The import page',
      'The menu page',
      'The confirm page',
      'The ticks page',
      'The record page',
      'The settings page',
      'BrandPreview',
      'IconPreview',
      'IdentityFields',
      'PictureField',
    ]);
    for (const name of SLOTS) {
      const entry = ENTRIES.find((each) => each.name === name);
      expect(entry, name).toBeDefined();
      expect(
        GUIDELINE.contracts.find((contract) => contract.part === name),
        name,
      ).toBeDefined();
      open(`${BASE}/${slugOf(entry!.group)}/${slugOf(name)}`);
      expect(about().getByRole('heading', { level: 3, name: 'Takes from a screen' })).toBeDefined();
      expect(about().getByRole('heading', { level: 3, name: 'Decides itself' })).toBeDefined();
      cleanup();
    }
    // The table's least width is a key of `WIDTHS`, with its use line (item 653).
    const table = GUIDELINE.contracts.find((contract) => contract.part === 'ListTable')!;
    expect(table.decides.flatMap((decision) => decision.from)).toContainEqual({
      table: 'WIDTHS',
      key: 'table',
    });
    expect(GUIDELINE.values.widths.table.length).toBeGreaterThan(20);
    // The base draws the frame, then a page whose every slot is a part.
    open(`${BASE}/pages/the-page-base`);
    expect(stateNames()).toEqual(['The frame', 'A page, from parts']);
    const frame = within(part().getByRole('figure', { name: 'The frame' }));
    for (const slot of ['Header', 'Menu', 'Phone bar', 'Page']) {
      expect(frame.getByText(slot)).toBeDefined();
    }
    const page = within(part().getByRole('figure', { name: 'A page, from parts' }));
    expect(page.getByRole('link', { name: DICTIONARIES.vi.staff.back })).toBeDefined();
    expect(page.getByRole('heading', { level: 2, name: SAMPLES.vi.staffMember })).toBeDefined();
    expect(page.getByRole('button', { name: DICTIONARIES.vi.person.save })).toBeDefined();
    expect(page.getAllByRole('heading', { level: 3 })).toHaveLength(3);
    expect(page.getByRole('table')).toBeDefined();
    expect(page.getAllByRole('row')).toHaveLength(4);
    expect(page.getByText(DICTIONARIES.vi.staff.chipActive)).toBeDefined();
    expect(page.getByRole('status')).toBeDefined();
    cleanup();
    // A built part the screens draw says so; one no screen draws says it is not used yet.
    open(`${BASE}/pages/page-shell`);
    expect(stateNames()).toEqual(['Ready', 'Loading', 'Failed']);
    await userEvent.click(
      within(part().getByRole('figure', { name: 'Failed' })).getByRole('button', {
        name: DICTIONARIES.vi.common.retry,
      }),
    );
    expect(about().getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
    cleanup();
    open(`${BASE}/atoms/back-link`);
    expect(about().getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
  });

  it('the side switch is drawn at each of its sides, in the picked language, and a side pressed is chosen', async () => {
    open(`${BASE}/atoms/side-switch`);

    expect(stateNames()).toEqual(['First side', 'Second side', 'With counts']);
    const first = within(part().getByRole('figure', { name: 'First side' }));
    expect(
      first.getByRole<HTMLInputElement>('radio', { name: DICTIONARIES.vi.history.side.to }).checked,
    ).toBe(true);
    await userEvent.click(first.getByText(DICTIONARIES.vi.history.side.by));
    expect(
      first.getByRole<HTMLInputElement>('radio', { name: DICTIONARIES.vi.history.side.by }).checked,
    ).toBe(true);
    expect(
      within(part().getByRole('figure', { name: 'Second side' })).getByRole<HTMLInputElement>(
        'radio',
        { name: DICTIONARIES.vi.history.side.by },
      ).checked,
    ).toBe(true);
    // the counts follow each side's words
    const counted = within(part().getByRole('figure', { name: 'With counts' }));
    expect(
      counted.getByRole('radio', { name: `${DICTIONARIES.vi.history.side.to} 7` }),
    ).toBeDefined();
    expect(
      counted.getByRole('radio', { name: `${DICTIONARIES.vi.history.side.by} 1` }),
    ).toBeDefined();
    expect(about().getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
  });

  it('222 case 19: the contracts of the page base’s new takes and its two new parts are drawn, each take a content or a meaning', () => {
    const shell = GUIDELINE.contracts.find((contract) => contract.part === 'PageShell')!;
    expect(shell.takes.filter(({ prop }) => ['back', 'recordStatus'].includes(prop))).toEqual([
      expect.objectContaining({ prop: 'back', is: 'content' }),
      expect.objectContaining({ prop: 'recordStatus', is: 'meaning' }),
    ]);
    open(`${BASE}/atoms/action-row`);
    expect(stateNames()).toEqual(['Two or more', 'One', 'On a phone']);
    expect(
      within(part().getByRole('figure', { name: 'Two or more' }))
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([SAMPLES.vi.cancel, SAMPLES.vi.saveDraft, SAMPLES.vi.send]);
    expect(about().getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
    cleanup();
    open(`${BASE}/atoms/table-scroll`);
    expect(stateNames()).toEqual(['Default']);
    expect(about().getByText(/The app follows it\./)).toBeDefined();
    const decided = GUIDELINE.contracts.find(
      (contract) => contract.part === 'TableScroll',
    )!.decides;
    expect(decided.flatMap((decision) => decision.from)).toEqual([
      { table: 'WIDTHS', key: 'table' },
    ]);
  });

  /** The entries that are parts: each draws its contract on its own page. */
  const contractParts = ENTRIES.filter(
    (entry) =>
      ['Atoms', 'Molecules', 'Organisms', 'Pages'].includes(entry.group) &&
      entry.name !== 'The page base' &&
      entry.kind !== KIND_OF_PAGE,
  );

  it('213 case 17: the parts are the contracts’ parts, none missing and none more', () => {
    // A set that found nothing would quiet the loop below.
    expect(contractParts.length).toBe(71);
    expect(GUIDELINE.contracts.map((contract) => contract.part).sort()).toEqual(
      contractParts.map((entry) => entry.name).sort(),
    );
  });

  it.each(contractParts.map((entry) => [entry.name, entry.group] as const))(
    '213 case 17: the entry of %s draws its contract',
    (name, group) => {
      open(`${BASE}/${slugOf(group)}/${slugOf(name)}`);
      expect(
        about().getByRole('heading', { level: 3, name: 'Takes from a screen' }),
        name,
      ).toBeDefined();
      expect(
        about().getByRole('heading', { level: 3, name: 'Decides itself' }),
        name,
      ).toBeDefined();
      cleanup();
    },
  );

  it('213 case 17: each duplicate’s winner is named on the other’s entry', () => {
    const words = (name: string) => {
      const entry = ENTRIES.find((each) => each.name === name)!;
      return [...entry.useWhen, ...entry.dontUseWhen].join(' ');
    };
    // The screens’ frame draws the door card: the entry names the frame.
    expect(words('DoorCard')).toContain('SignInFrame');
    expect(words('DetailField')).toContain('FieldPair');
    expect(words('FieldPair')).toContain('DetailField');
    // The table of ours and the kind's list each name the other.
    expect(words('DataTable')).toContain('ListTable');
    expect(words('ListTable')).toContain('DataTable');
    // The panel of ours and the card with a section title each name the other.
    expect(words('Panel')).toContain('SectionCard');
    expect(words('SectionCard')).toContain('Panel');
    // The tag and the status badge each name the other.
    expect(words('Tag')).toContain('StatusBadge');
    expect(words('StatusBadge')).toContain('Tag');
    // The copy button names the button of ours it is made of.
    expect(words('CopyText')).toContain('ActionButton');
    // The frame’s menus of Mantine’s own and the page’s menu row name each other.
    expect(words('MenuRow')).toContain('Menus');
    expect(words('Menus')).toContain('MenuRow');
  });

  const drawn = (entry: Entry, language: 'vi' | 'en' = 'en') =>
    render(
      <MemoryRouter>
        <CredoMantine colour={CREDO_COLOUR} test>
          <Part entry={entry} picker={null} language={language} colour={CREDO_COLOUR} test />
        </CredoMantine>
      </MemoryRouter>,
    );
  const sample = (mustHave?: string[]): Entry => ({
    group: 'Pages',
    kind: KIND_OF_PAGE,
    name: 'A sample page',
    description: 'A page.',
    props: '',
    useWhen: ['When.'],
    dontUseWhen: ['Not.'],
    mustHave,
    states: [
      { name: 'At the phone', node: <p>drawn at the phone</p>, phone: true },
      { name: 'On the computer', node: <p>drawn on the computer</p> },
    ],
  });

  it('236 case 1: a phone plate draws its page in a frame 390 wide, in the gallery’s colour and language, and any other plate beside it', () => {
    drawn(sample(), 'vi');

    const frame = screen.getByTitle<HTMLIFrameElement>('At the phone, at the phone’s width');
    act(() => {
      fireEvent.load(frame);
    });

    expect(frame.getAttribute('width')).toBe('390');
    expect(frame.contentDocument!.documentElement.lang).toBe('vi');
    expect(frame.contentDocument!.body.textContent).toContain('drawn at the phone');
    expect(part().queryByText('drawn at the phone')).toBeNull();
    expect(part().getByText('drawn on the computer')).toBeDefined();
    expect(part().getAllByTitle(/at the phone’s width/)).toHaveLength(1);
  });

  it('236 case 3: a kind of page’s entry draws its must-have lines under their heading, and a part with none draws no heading', () => {
    drawn(sample(['The first line.', 'The second line.']));

    const lines = within(
      about()
        .getByRole('heading', { level: 3, name: 'A new page of this kind must have' })
        .closest('section')!,
    );
    expect(lines.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'The first line.',
      'The second line.',
    ]);
    cleanup();

    drawn(sample());

    expect(about().queryByRole('heading', { name: /must have/ })).toBeNull();
  });

  it('236 case 3: every entry under the kind of page has one to a handful of must-have lines, and no other entry has any', () => {
    for (const entry of ENTRIES) {
      if (entry.kind === KIND_OF_PAGE) {
        expect(entry.mustHave?.length, entry.name).toBeGreaterThanOrEqual(1);
        for (const line of entry.mustHave ?? []) expect(line.trim(), entry.name).not.toBe('');
      } else {
        expect(entry.mustHave, entry.name).toBeUndefined();
      }
    }
  });

  it('236 case 5: the phone page draws the walk’s six screens at the phone’s width: the cards each opening its request, one main press a state, the photo’s send and take again, the proof', () => {
    const entry = ENTRIES.find((each) => each.name === 'The phone page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    drawn(entry);
    const frames = part().getAllByTitle<HTMLIFrameElement>(/at the phone’s width/);
    expect(frames).toHaveLength(6);
    for (const frame of frames) {
      act(() => {
        fireEvent.load(frame);
      });
      expect(frame.getAttribute('width')).toBe('390');
    }
    const at = (index: number) => within(frames[index].contentDocument!.body);
    const pressesOf = (index: number) => at(index).queryAllByRole('button');

    // 1. The day's requests: a card each, a link opening its request, no press.
    const cards = at(0).getAllByRole('link');
    expect(cards.map((card) => card.getAttribute('href'))).toEqual([
      '/my-deliveries/2026-11-23/r1',
      '/my-deliveries/2026-11-23/r2',
    ]);
    expect(cards[0].textContent).toContain('GH-0001');
    expect(pressesOf(0)).toHaveLength(0);
    // 2. One request: the customer's call, the goods, the money in bold under them, one main press.
    expect(at(1).getByRole('link', { name: 'Call 0901 234 567' }).getAttribute('href')).toBe(
      'tel:0901234567',
    );
    expect(at(1).getAllByRole('row')).toHaveLength(5);
    const collect = at(1).getByText('Amount to collect: 945,000 VND');
    expect(collect.style.fontWeight).toBe('700');
    expect(
      at(1).getByRole('table').compareDocumentPosition(collect) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(pressesOf(1).map((press) => press.textContent)).toEqual(['Mark as delivered']);
    // 3. The photo taken: Submit the main, Retake the other under it.
    expect(at(2).getByRole('img', { name: 'Captured delivery photo' })).toBeDefined();
    expect(pressesOf(2).map((press) => press.textContent)).toEqual(['Submit', 'Retake photo']);
    expect(pressesOf(2)[0].getAttribute('data-variant')).toBe('filled');
    expect(pressesOf(2)[1].getAttribute('data-variant')).toBe('default');
    // 4. Delivered: the proof, no press.
    expect(at(3).getByRole('status').textContent).toBe('Delivered successfully. Thank you!');
    expect(at(3).getByRole('img', { name: 'Delivery verification photo' })).toBeDefined();
    expect(pressesOf(3)).toHaveLength(0);
    // 5. A send that failed: the message, the photo kept, Submit again.
    expect(at(4).getByRole('alert').textContent).toContain("Couldn't submit photo");
    expect(at(4).getByRole('img', { name: 'Captured delivery photo' })).toBeDefined();
    expect(pressesOf(4).map((press) => press.textContent)).toEqual(['Submit', 'Retake photo']);
    // 6. Cancelled by the office: told so, nothing to press.
    expect(at(5).getByRole('alert').textContent).toContain('cancelled by dispatch');
    expect(pressesOf(5)).toHaveLength(0);
    // Every press is ActionButton's, at the one size that stands at least 36 px.
    for (let index = 0; index < 6; index += 1) {
      for (const press of pressesOf(index)) expect(press.getAttribute('data-size')).toBe('sm');
    }
  });

  it('236 case 6: the list page draws its acts, table, status column, filter bar, empty, loading and failed, and a card a row at the phone width', () => {
    const entry = ENTRIES.find((each) => each.name === 'The list page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    // 1. A list: the acts beside the title, the add the main, the kind's records in a table.
    const list = figure('A list');
    expect(list.getByRole('heading', { name: 'Customers' }).textContent).toBe('Customers');
    const acts = list.getAllByRole('link');
    expect(acts.slice(0, 2).map((link) => link.textContent)).toEqual([
      'Import from Excel',
      'Add customer',
    ]);
    expect(acts[1].getAttribute('data-variant')).toBe('filled');
    expect(list.getAllByRole('row')).toHaveLength(4);
    expect(list.getByRole('columnheader', { name: 'Code' })).toBeDefined();
    // 2. Filtered, with a status: the filter bar over a table whose last column is the chip.
    const filtered = figure('Filtered, with a status');
    expect(filtered.getByRole('textbox', { name: 'Search' })).toBeDefined();
    expect(filtered.getByRole('combobox', { name: 'Status' })).toBeDefined();
    const rows = filtered.getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getAllByRole('cell').at(-1)!.textContent).toBe(
      DICTIONARIES.en.staff.chipActive,
    );
    // 3. Empty: said by the page state, with its add.
    const empty = figure('Empty');
    expect(empty.getByRole('status').textContent).toContain('No customers found');
    expect(empty.getAllByRole('link', { name: 'Add customer' })).toHaveLength(1);
    expect(empty.queryByRole('table')).toBeNull();
    // 4. Loading, 5. failed: the body is the state.
    expect(figure('Loading').getByLabelText('Loading...')).toBeDefined();
    expect(figure('Loading').queryByRole('table')).toBeNull();
    expect(figure('Failed').getByRole('alert').textContent).toContain('Unable to load page');
    expect(figure('Failed').getByRole('button', { name: 'Try again' })).toBeDefined();
    // 6. The staff list's four: the table with its quick acts, the rows, the quick view open, the cards.
    expect(entry.states.slice(5, 9).map((state) => state.name)).toEqual([
      'Staff, quick acts',
      'Staff, rows',
      'Staff, quick view open',
      'At the phone',
    ]);
    const framed = (name: string, width: Width, title: string) => {
      const frame = part().getByTitle<HTMLIFrameElement>(title);
      atWidth(width);
      act(() => {
        fireEvent.load(frame);
      });
      return within(frame.contentDocument!.body);
    };
    const en = DICTIONARIES.en;
    const table = framed('Staff, quick acts', 'wide', 'Staff, quick acts, at the PC’s width');
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      en.staff.colPerson,
      en.staff.colDepartmentPosition,
      en.staff.colPhone,
      en.staff.colStatus,
      en.staff.colActs,
    ]);
    expect(
      table.getByText(en.staff.summary.replace('{{working}}', '24').replace('{{left}}', '2')),
    ).toBeDefined();
    expect(table.getAllByRole('switch')).toHaveLength(2);
    expect(table.getByText(en.staff.noteLeftLast)).toBeDefined();
    const tablet = framed('Staff, rows', 'rows', 'Staff, rows, at the tablet’s width');
    expect(tablet.queryByRole('table')).toBeNull();
    expect(tablet.getAllByTestId('record')).toHaveLength(3);
    const quick = framed(
      'Staff, quick view open',
      'wide',
      'Staff, quick view open, at the PC’s width',
    );
    expect(quick.getByRole('dialog', { name: 'An Nguyen' })).toBeDefined();
    const phone = framed('At the phone', 'phone', 'At the phone, at the phone’s width');
    expect(phone.queryByRole('table')).toBeNull();
    // the phone's parts: one title row with its search and add, the status switch with its counts, the chips, the groups
    expect(phone.getByRole('heading', { level: 2, name: en.staff.title })).toBeDefined();
    expect(phone.getByRole('button', { name: en.staff.searchOpen })).toBeDefined();
    expect(phone.getByRole('link', { name: en.staff.add })).toBeDefined();
    expect(phone.getByRole('radio', { name: `${en.staff.statusActive} 3` })).toBeDefined();
    expect(phone.getByRole('radio', { name: `${en.staff.statusInactive} 1` })).toBeDefined();
    expect(phone.getByRole('group', { name: en.staff.filters })).toBeDefined();
    expect(phone.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual([
      'Sales · 2',
      `${en.staff.noDepartment} · 1`,
    ]);
    expect(phone.queryByText(/0901 234 567/)).toBeNull();
    expect(phone.getByRole('button', { name: 'An Nguyen' })).toBeDefined();
    // a press on each control answers: the chips, the status, the search and a row
    fireEvent.click(phone.getByRole('button', { name: en.staff.filterDepartment }));
    fireEvent.click(
      phone.getByRole('button', { name: new RegExp(`^${en.staff.filterPosition}:`) }),
    );
    fireEvent.click(phone.getByText(en.staff.statusInactive));
    fireEvent.click(phone.getByRole('button', { name: en.staff.searchOpen }));
    fireEvent.change(phone.getByRole('textbox', { name: en.staff.search }), {
      target: { value: 'an' },
    });
    fireEvent.click(phone.getByRole('button', { name: 'An Nguyen' }));
  });

  it('236 case 7: the form page draws blocks of fields, a field’s refusal on the field and a whole form’s above, one main at the foot, the made state', () => {
    const entry = ENTRIES.find((each) => each.name === 'The form page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    // 1. A new record: the way back above the title, three titled blocks, one main at the foot.
    const fresh = figure('A new record');
    const back = fresh.getByRole('link', { name: 'Back to staff directory' });
    const title = fresh.getByRole('heading', { name: 'Add staff member' });
    expect(back.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      fresh.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Basic information', 'Contact details', 'Internal notes']);
    expect(fresh.getAllByRole('button')).toHaveLength(1);
    expect(fresh.getByRole('button', { name: 'Add employee' }).getAttribute('data-variant')).toBe(
      'filled',
    );
    expect(fresh.queryByRole('alert')).toBeNull();
    expect(fresh.getByRole('textbox', { name: /Staff code/ }).hasAttribute('data-error')).toBe(
      false,
    );
    // 2. Refused: the whole form's message above the blocks, the code's refusal on its field.
    const refused = figure('Refused');
    const message = refused.getByRole('alert');
    expect(message.textContent).toContain("Couldn't add employee");
    const first = refused.getAllByRole('heading', { level: 3 })[0];
    expect(message.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(refused.getByRole('textbox', { name: /Staff code/ }).hasAttribute('data-error')).toBe(
      true,
    );
    expect(
      refused.getByText('Code must be 2–20 alphanumeric characters or hyphens.'),
    ).toBeDefined();
    expect(refused.getAllByRole('button')).toHaveLength(1);
    // 3. One block: the own pages' head, its fields in one block, one main.
    const one = figure('One block');
    expect(one.getAllByRole('heading')).toHaveLength(1);
    const press = one.getByRole('button', { name: 'Update password' });
    expect(press.getAttribute('data-variant')).toBe('filled');
    expect(one.getAllByRole('button').filter((button) => button !== press)).toHaveLength(3);
    // 4. Made: what was made, read-only, with the way on.
    const made = figure('Made');
    expect(made.getByRole('status').textContent).toContain('only displayed once');
    expect(made.getByRole('textbox', { name: 'Login username' }).hasAttribute('readonly')).toBe(
      true,
    );
    expect(made.getByRole('textbox', { name: 'Initial password' }).hasAttribute('readonly')).toBe(
      true,
    );
    expect(made.getByRole('link', { name: 'Open profile' })).toBeDefined();
  });

  it('236 case 8: the day sheet draws a panel a driver and a part of the day, totals at the right, the cash field and the close’s ask', () => {
    const entry = ENTRIES.find((each) => each.name === 'The day sheet')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    // 1. The day's drivers: the day in its field, a titled panel a driver, no close asked.
    const drivers = figure('The day’s drivers');
    expect(drivers.getByLabelText('Delivery date').getAttribute('type')).toBe('date');
    expect(
      drivers.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['An Nguyen', 'Binh Tran']);
    expect(drivers.getByText('Reconciliation open')).toBeDefined();
    expect(drivers.getByText('Reconciled · Balanced: exact match')).toBeDefined();
    expect(drivers.getAllByRole('link', { name: /^Reconcile driver: / })).toHaveLength(2);
    expect(drivers.queryByRole('button', { name: 'Yes, finalize day' })).toBeNull();
    // 2. One driver's day: a panel a part, the total at the right, the cash field, the close asked once.
    const one = figure('One driver’s day');
    expect(one.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(
      ['Delivered orders', 'Pending delivery', 'Actual cash received', 'Close and finalize day'],
    );
    const total = one.getByText('Total COD to collect').closest('tr')!;
    const cells = total.querySelectorAll('td');
    expect(cells[2].getAttribute('style') ?? '').toContain('right');
    expect(cells[2].textContent).toBe('480,000 VND');
    expect(one.getByRole('textbox', { name: /Remitted cash/ }).hasAttribute('readonly')).toBe(true);
    expect(one.getAllByText(/^Finalize reconciliation for /)).toHaveLength(1);
    const main = one.getByRole('button', { name: 'Yes, finalize day' });
    expect(main.getAttribute('data-variant')).toBe('filled');
    expect(one.getByRole('button', { name: 'Keep open' })).toBeDefined();
    // 3. Closed: what it closed with, no ask and no cash field.
    const closed = figure('Closed');
    expect(closed.getByRole('status').textContent).toContain('Reconciliation finalized');
    expect(closed.getByRole('heading', { level: 3, name: 'Reconciled & closed' })).toBeDefined();
    expect(closed.queryByRole('button')).toBeNull();
    expect(closed.queryByRole('textbox', { name: /Remitted cash/ })).toBeNull();
  });

  it('236 case 9: the import page draws choose, the preview with each row’s result by meaning, and done, one main each', () => {
    const entry = ENTRIES.find((each) => each.name === 'The import page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    const mains = (name: string) =>
      [...part().getByRole('figure', { name }).querySelectorAll('[data-variant="filled"]')].map(
        (one) => one.textContent,
      );
    // 1. Choose: the file field and its hint, the template, one main to read the file.
    const choose = figure('Choose');
    expect(choose.getByLabelText('Excel file').getAttribute('type')).toBe('file');
    expect(
      choose.getByText('.xlsx or .csv (UTF-8) format, up to 2 MB and 500 rows.'),
    ).toBeDefined();
    expect(choose.getByRole('button', { name: 'Download template' })).toBeDefined();
    expect(mains('Choose')).toEqual(['Read file']);
    expect(choose.queryByRole('table')).toBeNull();
    // 2. The preview: the count of what will be added, each row's result in its meaning's tone.
    const preview = figure('The preview');
    expect(preview.getByText('2 of 3 rows ready to import. 1 rows have errors.')).toBeDefined();
    const ready = preview.getAllByText('Ready to import');
    expect(ready).toHaveLength(2);
    for (const one of ready)
      expect(one.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.success}-`);
    const refused = preview.getByText("Department “Sales” doesn't exist.");
    expect(refused.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.danger}-`);
    expect(mains('The preview')).toEqual(['Import 2 people']);
    expect(preview.queryByLabelText('Excel file')).toBeNull();
    // 3. Done: what was added and skipped, one main back to the list.
    const done = figure('Done');
    expect(done.getByText('Successfully imported 2 people.')).toBeDefined();
    expect(done.getByText('1 rows skipped: codes were assigned concurrently.')).toBeDefined();
    expect(mains('Done')).toEqual(['Back to staff directory']);
    expect(done.queryByRole('table')).toBeNull();
  });

  it('236 case 10: the menu page draws its rows in panels, sign-out last, at the phone width', () => {
    const entry = ENTRIES.find((each) => each.name === 'The menu page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    expect(entry.states.map((state) => state.name)).toEqual([
      'The company’s More',
      'No other pages',
    ]);
    drawn(entry);
    const rowsOf = (name: string) => {
      const frame = part().getByTitle<HTMLIFrameElement>(`${name}, at the phone’s width`);
      act(() => {
        fireEvent.load(frame);
      });
      expect(frame.getAttribute('width')).toBe('390');
      const body = frame.contentDocument!.body;
      return {
        body,
        panels: [...body.querySelectorAll('.mantine-Paper-root')],
        rows: [...body.querySelectorAll('a[href], button')].map((row) => ({
          words: row.textContent,
          href: row.getAttribute('href'),
          arrow: row.querySelector('svg.tabler-icon-chevron-right') !== null,
        })),
      };
    };
    // 1. The company's More: the pages first, then the link and sign-out last, in two panels.
    const more = rowsOf('The company’s More');
    expect(within(more.body).getByRole('heading', { level: 2, name: 'More' })).toBeDefined();
    expect(more.panels).toHaveLength(2);
    expect(more.rows).toEqual([
      { words: 'Customers', href: '/customers', arrow: true },
      { words: 'Products', href: '/products', arrow: true },
      { words: 'Change password', href: '/password', arrow: true },
      { words: 'Passkeys', href: '/passkeys', arrow: true },
      { words: 'Sign out', href: null, arrow: false },
    ]);
    expect(more.panels[1].lastElementChild!.textContent).toContain('Sign out');
    // 2. No other pages: the one panel of the person's link and sign-out.
    const bare = rowsOf('No other pages');
    expect(bare.panels).toHaveLength(1);
    expect(bare.rows.map((row) => row.words)).toEqual(['Change password', 'Passkeys', 'Sign out']);
  });

  it('236 case 11: the confirm page draws the warning first, red only on a delete, the made value with its copy button', () => {
    const entry = ENTRIES.find((each) => each.name === 'The confirm page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    expect(entry.states.map((state) => state.name)).toEqual([
      'A delete',
      'A change',
      'Made',
      'A passkey to add',
      'A passkey added',
      ...NEW_PASSKEY_STATES,
    ]);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    const reds = (name: string) =>
      [...part().getByRole('figure', { name }).querySelectorAll('button, a')]
        .filter((one) => one.getAttribute('data-variant') === 'filled')
        .map((one) => one.textContent);
    // 1. A delete: the standing warning before the code field, the red press last but for the way back.
    const erase = figure('A delete');
    const warning = erase.getByRole('note');
    expect(warning.textContent).toContain('This cannot be undone');
    const typed = erase.getByRole('textbox', { name: /Type client code to confirm deletion/ });
    expect(warning.compareDocumentPosition(typed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const press = erase.getByRole('button', { name: 'Delete client and all data' });
    expect(press.getAttribute('data-variant')).toBe('filled');
    // The red press stays shut until the code is typed.
    expect(press.hasAttribute('disabled')).toBe(true);
    fireEvent.change(typed, { target: { value: 'sample-shop' } });
    expect(press.hasAttribute('disabled')).toBe(false);
    expect(press.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.danger}-`);
    expect(erase.getByRole('link', { name: 'Clients' })).toBeDefined();
    expect(erase.getByRole('link', { name: 'Cancel' })).toBeDefined();
    // 2. A change: what will happen first, the code to type, a main press that is not red.
    const change = figure('A change');
    expect(change.queryByRole('note')).toBeNull();
    expect(change.getByText(/This sets a new password for/)).toBeDefined();
    expect(change.getByRole('textbox', { name: /Type client code to confirm/ })).toBeDefined();
    const update = change.getByRole('button', { name: 'Update root password' });
    expect(update.getAttribute('style') ?? '').not.toContain(`--mantine-color-${TONES.danger}-`);
    expect(reds('A change')).toEqual(['Update root password']);
    // 3. Made: the value read-only in its field, the copy button at its right, no code to type.
    const made = figure('Made');
    const field = made.getByRole<HTMLInputElement>('textbox', { name: 'New password' });
    expect(field.hasAttribute('readonly')).toBe(true);
    expect(field.value).toBe('k7Tq-92xv-Lm4d');
    expect(made.getByRole('button', { name: 'Copy: New password' })).toBeDefined();
    expect(made.queryByRole('textbox', { name: /Type client code/ })).toBeNull();
    expect(made.getByRole('status').textContent).toContain('Share this password');
  });

  it('the ticks page draws the way back, the ticks and the save bar; a tick changes, the mark and a failed save are said', () => {
    const entry = ENTRIES.find((each) => each.name === 'The ticks page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    expect(entry.states.map((state) => state.name)).toEqual([
      'Ticks changed',
      'Saved',
      'A save that failed',
    ]);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    const first = figure('Ticks changed');
    expect(first.getByRole('link', { name: 'Clients' })).toBeDefined();
    expect(first.getByTestId('save-bar')).toBeDefined();
    expect(first.getByRole('button', { name: DICTIONARIES.en.settings.save })).toBeDefined();
    for (const name of [
      DICTIONARIES.en.setup.fieldShortName,
      DICTIONARIES.en.setup.fieldPhoto,
      DICTIONARIES.en.setup.fieldPersonalPhone,
      DICTIONARIES.en.setup.fieldLicence,
    ]) {
      const box = first.getByRole<HTMLInputElement>('checkbox', { name: new RegExp(`^${name}`) });
      const was = box.checked;
      fireEvent.click(box);
      expect(box.checked).toBe(!was);
    }
    // The save and Undo are a sample's: they send nothing and leave the page where it is.
    fireEvent.click(first.getByRole('button', { name: DICTIONARIES.en.settings.save }));
    fireEvent.click(first.getByRole('button', { name: DICTIONARIES.en.settings.undo }));
    // The id card was ticked: unticking it takes it out of the group.
    const card = first.getByRole<HTMLInputElement>('checkbox', {
      name: DICTIONARIES.en.setup.fieldIdCard,
    });
    expect(card.checked).toBe(true);
    fireEvent.click(card);
    expect(card.checked).toBe(false);
    const saved = figure('Saved');
    expect(saved.getByRole('status').textContent).toBe(DICTIONARIES.en.settings.savedMark);
    expect(saved.queryByTestId('save-bar')).toBeNull();
    const failed = figure('A save that failed');
    expect(failed.getByRole('alert').textContent).toBe(DICTIONARIES.en.operator.switchesFailed);
    expect(failed.getByTestId('save-bar')).toBeDefined();
  });

  it('236 case 12: the settings page draws its fields and choices in four titled blocks beside a preview, saved, and a refusal as a message', async () => {
    const settings = DICTIONARIES.en.settings;
    const entry = ENTRIES.find((each) => each.name === 'The settings page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    expect(entry.states.map((state) => state.name)).toEqual([
      'The landing',
      'A group still to come',
      'The basics',
      'Saved',
      'Refused',
      'A formatted name',
      'A colour of its own',
    ]);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    // 0. The landing: a card a group, the one with an unsaved change marked; a group still to come: its empty state and way back.
    const landing = figure('The landing');
    expect(landing.getAllByRole('link')).toHaveLength(6);
    expect(landing.getAllByText(settings.unsaved)).toHaveLength(1);
    const coming = figure('A group still to come');
    expect(coming.getByRole('heading', { level: 2 }).textContent).toContain('Settings › ');
    // a colour of the company's own: none of the six checked, its tag beside the heading
    const own = figure('A colour of its own');
    expect(
      own.getAllByRole('radio').filter((radio) => (radio as HTMLInputElement).checked),
    ).toHaveLength(0);
    expect(own.getByText('Custom color #2f7d6d')).toBeDefined();
    // pressing a palette picks it: the tag goes and that palette is checked
    await userEvent.click(own.getAllByRole('radio')[0]);
    expect(own.queryByText('Custom color #2f7d6d')).toBeNull();
    expect((own.getAllByRole('radio')[0] as HTMLInputElement).checked).toBe(true);
    // 1. The basics: four titled blocks in order and a preview, one main, no message.
    const basics = figure('The basics');
    expect(
      basics.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Name and description', 'Images', 'Color and layout', 'Languages', 'Preview']);
    expect(basics.getByRole('textbox', { name: new RegExp(settings.name) })).toBeDefined();
    expect(basics.getByRole('textbox', { name: settings.colour })).toBeDefined();
    expect(basics.getAllByRole('radio')).toHaveLength(6);
    expect(basics.getAllByRole('checkbox')).toHaveLength(2);
    expect(basics.getAllByRole('switch')).toHaveLength(3);
    // the four fields' pictures, then the two previews' four, which are hidden from a reader
    expect(part().getByRole('figure', { name: 'The basics' }).querySelectorAll('img')).toHaveLength(
      8,
    );
    expect(basics.getByRole('button', { name: settings.tabIconChoose })).toBeDefined();
    expect(basics.getByRole('button', { name: settings.appIconChoose })).toBeDefined();
    expect(basics.getByRole('button', { name: settings.logoChoose })).toBeDefined();
    expect(basics.getByRole('button', { name: settings.logoOnColourChoose })).toBeDefined();
    expect(basics.queryByRole('status')).toBeNull();
    expect(basics.queryByRole('alert')).toBeNull();
    expect(basics.getAllByRole('button', { name: settings.save })).toHaveLength(1);
    // 2. Saved: the message says so and the form stays.
    const saved = figure('Saved');
    expect(saved.getByRole('status').textContent).toBe(settings.savedMark);
    expect(saved.getByRole('textbox', { name: new RegExp(settings.name) })).toBeDefined();
    expect(saved.getByRole('button', { name: settings.save })).toBeDefined();
    // 3. Refused: the whole form's message above the blocks, the logo's under the logo, both errors.
    const refused = figure('Refused');
    const alerts = refused.getAllByRole('alert');
    expect(alerts.map((one) => one.textContent)).toEqual([
      "Settings couldn't be validated. Please check the logo, name, and color.",
      "File exceeds 200 KB and wasn't uploaded.",
    ]);
    const block = refused.getByRole('heading', { level: 3, name: 'Images' });
    expect(
      alerts[0].compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      block.compareDocumentPosition(alerts[1]) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('250.1 case 10: BrandPreview draws a coloured header, a white one and a card with no logo, hidden from a reader', () => {
    const entry = ENTRIES.find((each) => each.name === 'BrandPreview')!;
    expect(entry.group).toBe('Pages');
    expect(entry.states.map((state) => state.name)).toEqual([
      'A coloured header',
      'A white header',
      'A card with no logo',
      'A formatted name',
      'A logo for the coloured header',
    ]);
    drawn(entry);
    const figures = ['A coloured header', 'A white header', 'A card with no logo'].map((name) =>
      part().getByRole('figure', { name }),
    );
    const [coloured, white, noLogo] = figures;
    expect(coloured.querySelector('[data-preview="header"]')?.hasAttribute('data-white')).toBe(
      false,
    );
    expect(white.querySelector('[data-preview="header"]')?.getAttribute('data-white')).toBe('true');
    expect(coloured.querySelector('[data-preview="card"] img')).not.toBeNull();
    expect(noLogo.querySelector('[data-preview="card"] img')).toBeNull();
    for (const each of figures) {
      expect(within(each).queryAllByRole('heading')).toEqual([]);
    }
  });

  it('250.4 case 15: IconPreview draws an uploaded icon, the drawn one and a long name, hidden from a reader', () => {
    const entry = ENTRIES.find((each) => each.name === 'IconPreview')!;
    expect(entry.group).toBe('Pages');
    expect(entry.states.map((state) => state.name)).toEqual(['Uploaded', 'Drawn', 'A long name']);
    drawn(entry);
    const [uploaded, drawnOne, long] = ['Uploaded', 'Drawn', 'A long name'].map((name) =>
      part().getByRole('figure', { name }),
    );
    const src = (figure: HTMLElement, which: 'tab' | 'home') =>
      figure.querySelector(`[data-preview="${which}"] img`)?.getAttribute('src') ?? '';
    // an uploaded picture is the sample's; the drawn ones are PNGs the shared drawer made
    expect(src(uploaded, 'tab')).toContain('image/svg+xml');
    for (const which of ['tab', 'home'] as const)
      expect(src(drawnOne, which)).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
    expect(src(drawnOne, 'tab')).not.toBe(src(drawnOne, 'home'));
    expect(long.querySelector('[data-preview="tab"]')?.textContent).toContain(
      'Rice and food, delivered to your door',
    );
    for (const each of [uploaded, drawnOne, long])
      for (const which of ['tab', 'home']) {
        const shown = each.querySelector(`[data-preview="${which}"]`)!;
        expect(shown.getAttribute('aria-hidden')).toBe('true');
        expect(shown.hasAttribute('inert')).toBe(true);
      }
  });

  it('250.4 case 15: the settings page’s sample takes and removes each icon, and keeps nothing', async () => {
    const entry = ENTRIES.find((each) => each.name === 'The settings page')!;
    drawn(entry);
    const basics = within(part().getByRole('figure', { name: 'The basics' }));
    const inputs = part()
      .getByRole('figure', { name: 'The basics' })
      .querySelectorAll<HTMLInputElement>('input[type=file]');
    const picture = new File(['x'], 'icon.png', { type: 'image/png' });
    for (const [at, remove] of [
      [2, 'Remove tab icon'],
      [3, 'Remove phone icon'],
    ] as const) {
      await userEvent.click(basics.getByRole('button', { name: remove }));
      expect(basics.queryByRole('button', { name: remove })).toBeNull();
      await userEvent.upload(inputs[at], picture);
      expect(basics.getByRole('button', { name: remove })).toBeDefined();
    }
  });

  it('250.1 case 10: DetailColumns draws a state with the side first', () => {
    const entry = ENTRIES.find((each) => each.name === 'DetailColumns')!;
    expect(entry.props).toContain('sideFirst?: boolean');
    expect(entry.states.map((state) => state.name)).toEqual([
      'Main and side',
      'Main only',
      'Side first',
    ]);
    drawn(entry);
    const side = part().getByRole('figure', { name: 'Side first' });
    expect(side.querySelector('[class*="stuck"]')).not.toBeNull();
  });

  it('236 case 13: Panel’s new take, the address its block opens, is a content in its contract and drawn on its entry', () => {
    const panel = GUIDELINE.contracts.find((contract) => contract.part === 'Panel')!;
    expect(panel.takes.find(({ prop }) => prop === 'to')?.is).toBe('content');
    expect(ENTRIES.find((entry) => entry.name === 'Panel')!.props).toContain('to?: string');

    open(`${BASE}/organisms/panel`);

    const takes = about().getByRole('heading', { level: 3, name: 'Takes from a screen' });
    expect(within(takes.closest('section')!).getByText('to')).toBeDefined();
  });

  it('236 case 13: Fields draws a file field, with its hint, its error and read-only', () => {
    expect(ENTRIES.find((entry) => entry.name === 'Fields')!.props).toContain('FileInput');
    open(`${BASE}/foundations/fields`);

    const file = part().getByRole('figure', { name: 'File' });
    const inputs = file.querySelectorAll('input[type="file"]');
    expect(inputs).toHaveLength(3);
    expect(file.querySelectorAll('button[disabled]')).toHaveLength(1);
    expect(file.querySelectorAll('[data-error]').length).toBeGreaterThan(0);
  });

  it('236 case 13: Fields draws a colour field, with its hint, its error and read-only', () => {
    expect(ENTRIES.find((entry) => entry.name === 'Fields')!.props).toContain('ColorInput');
    open(`${BASE}/foundations/fields`);

    const colour = part().getByRole('figure', { name: 'Colour' });
    const inputs = colour.querySelectorAll('input.mantine-ColorInput-input');
    expect(inputs).toHaveLength(3);
    expect(colour.querySelectorAll('[readonly]')).toHaveLength(1);
    expect(colour.querySelectorAll('[data-error]').length).toBeGreaterThan(0);
  });

  it('250.2 case 15: the gallery draws the company’s name plain, formatted, on the coloured header and with nothing left', () => {
    const entry = ENTRIES.find((each) => each.name === 'BrandName')!;
    expect(entry.group).toBe('Atoms');
    expect(entry.props).toBe('name: string · formatted?: string · colours?: boolean');
    open(`${BASE}/atoms/brand-name`);

    expect(stateNames()).toEqual(['Plain', 'Formatted', 'On the coloured header', 'Nothing left']);
    const at = (name: string) => part().getByRole('figure', { name });
    expect(at('Plain').querySelector('[aria-hidden="true"]')).toBeNull();
    expect(at('Plain').textContent).toContain(SAMPLES.vi.shop);
    const formatted = at('Formatted');
    expect(formatted.querySelector('[aria-hidden="true"] b')).not.toBeNull();
    expect(formatted.querySelector('[aria-hidden="true"] br')).not.toBeNull();
    expect(formatted.querySelector('[style*="rgb(29, 53, 87)"]')).not.toBeNull();
    expect(within(formatted).getByText(SAMPLES.vi.shop)).toBeDefined();
    const header = at('On the coloured header');
    expect(header.querySelector('[aria-hidden="true"] b')).not.toBeNull();
    expect(header.querySelector('[style*="rgb(29, 53, 87)"]')).toBeNull();
    expect(at('Nothing left').querySelector('[aria-hidden="true"]')).toBeNull();
    expect(at('Nothing left').textContent).toContain(SAMPLES.vi.shop);
  });

  it('250.2 case 15: BrandBand, BrandPreview and the settings page each draw a formatted name', async () => {
    const formattedIn = (figure: HTMLElement) => figure.querySelector('[aria-hidden="true"] b');
    open(`${BASE}/molecules/brand-band`);
    expect(stateNames()).toEqual(['Default', 'Formatted, with a description']);
    const band = part().getByRole('figure', { name: 'Formatted, with a description' });
    expect(formattedIn(band)).not.toBeNull();
    expect(within(band).getByText(SAMPLES.vi.shopDescription)).toBeDefined();
    expect(
      part().getByRole('figure', { name: 'Default' }).querySelector('[aria-hidden="true"]'),
    ).toBeNull();
    cleanup();

    open(`${BASE}/pages/brand-preview`);
    expect(stateNames()).toEqual([
      'A coloured header',
      'A white header',
      'A card with no logo',
      'A formatted name',
      'A logo for the coloured header',
    ]);
    const preview = part().getByRole('figure', { name: 'A formatted name' });
    const header = preview.querySelector('[data-preview="header"]')!;
    expect(header.querySelector('[aria-hidden="true"] b')).not.toBeNull();
    expect(header.querySelector('[style*="rgb(29, 53, 87)"]')).toBeNull();
    const card2 = preview.querySelector('[data-preview="card"]')!;
    expect(card2.querySelector('[style*="rgb(29, 53, 87)"]')).not.toBeNull();
    expect(within(card2 as HTMLElement).getByText(SAMPLES.vi.shopDescription)).toBeDefined();
    cleanup();

    open(`${BASE}/pages/the-settings-page`);
    expect(stateNames()).toEqual([
      'The landing',
      'A group still to come',
      'The basics',
      'Saved',
      'Refused',
      'A formatted name',
      'A colour of its own',
    ]);
    const page = part().getByRole('figure', { name: 'A formatted name' });
    // the formatted name sits under the advanced fold
    await userEvent.click(
      within(page).getByRole('button', { name: DICTIONARIES.vi.settings.formattedNameAdvanced }),
    );
    const typed = await within(page).findByRole<HTMLTextAreaElement>('textbox', {
      name: DICTIONARIES.vi.settings.formattedName,
    });
    expect(typed.value).toContain('<b>');
    await userEvent.type(
      within(page).getByRole('textbox', { name: DICTIONARIES.vi.settings.name }),
      'X',
    );
    expect(page.querySelector('[data-preview="card"]')?.textContent).toContain(
      `${SAMPLES.vi.shop}X`,
    );
    expect(page.querySelector('[data-preview="header"] [aria-hidden="true"] b')).not.toBeNull();
  });

  it('250.2 case 15: IdentityFields draws the name, the formatted name with its hint and preview, and the description, and typing redraws the preview', async () => {
    const user = userEvent.setup();
    const entry = ENTRIES.find((each) => each.name === 'IdentityFields')!;
    expect(entry.group).toBe('Pages');
    open(`${BASE}/pages/identity-fields`);

    expect(stateNames()).toEqual(['Empty', 'A formatted name']);
    const words = DICTIONARIES.vi.settings;
    const empty = part().getByRole('figure', { name: 'Empty' });
    expect(within(empty).getByRole('textbox', { name: words.name })).toBeDefined();
    expect(within(empty).getByText(words.formattedNameHint)).toBeDefined();
    expect(within(empty).getByRole('textbox', { name: words.description })).toBeDefined();
    expect(empty.querySelector('b')).toBeNull();
    // the formatted name sits under the advanced fold, in each state
    await user.click(within(empty).getByRole('button', { name: words.formattedNameAdvanced }));
    await user.type(
      await within(empty).findByRole('textbox', { name: words.formattedName }),
      '<b>x</b>',
    );
    expect(empty.querySelector('[aria-hidden="true"] b')?.textContent).toBe('x');
    await user.type(within(empty).getByRole('textbox', { name: words.name }), 'Z');
    await user.type(within(empty).getByRole('textbox', { name: words.description }), 'D');
    expect(within(empty).getByDisplayValue('D')).toBeDefined();
    const filled = part().getByRole('figure', { name: 'A formatted name' });
    expect(filled.querySelector('[aria-hidden="true"] b')).not.toBeNull();
    expect(within(filled).getByText(words.formattedNamePreview)).toBeDefined();
  });

  it('250.3 case 22: HeaderLogo draws each of the header’s four cases on a coloured and a white ground', () => {
    const entry = ENTRIES.find((each) => each.name === 'HeaderLogo')!;
    expect(entry.group).toBe('Atoms');
    expect(entry.props).toBe('logo?: string · logoOnColour?: string · white: boolean');
    open(`${BASE}/atoms/header-logo`);

    expect(stateNames()).toEqual([
      'Both set',
      'Only the logo',
      'Only the coloured header’s',
      'None',
    ]);
    const ground = (state: string, on: 'coloured' | 'white') =>
      part()
        .getByRole('figure', { name: state })
        .querySelector<HTMLElement>(`[data-ground="${on}"]`)!;
    const src = (state: string, on: 'coloured' | 'white') =>
      ground(state, on).querySelector('img')?.getAttribute('src') ?? null;
    const standIn = (state: string, on: 'coloured' | 'white') =>
      ground(state, on).querySelector('svg.tabler-icon-brand-adobe') !== null;

    expect(ground('None', 'coloured').getAttribute('data-white')).toBeNull();
    expect(ground('None', 'white').getAttribute('data-white')).toBe('true');
    expect(src('Both set', 'coloured')).toBe(PICTURE_ON_COLOUR);
    expect(src('Both set', 'white')).not.toBeNull();
    expect(src('Both set', 'white')).not.toBe(PICTURE_ON_COLOUR);
    expect(src('Only the logo', 'coloured')).toBe(src('Only the logo', 'white'));
    expect(
      ground('Only the logo', 'coloured').querySelector('img')!.style.backgroundColor,
    ).toContain('white');
    expect(src('Only the coloured header’s', 'coloured')).toBe(PICTURE_ON_COLOUR);
    expect(standIn('Only the coloured header’s', 'white')).toBe(true);
    expect(standIn('None', 'coloured')).toBe(true);
    expect(standIn('None', 'white')).toBe(true);
    expect(standIn('Both set', 'coloured')).toBe(false);
  });

  it('250.3 case 22: PictureField draws a picture with its choose and remove, none, a refusal and a saved message, and the sample follows each press', async () => {
    const user = userEvent.setup();
    const entry = ENTRIES.find((each) => each.name === 'PictureField')!;
    expect(entry.group).toBe('Pages');
    open(`${BASE}/pages/picture-field`);

    expect(stateNames()).toEqual(['With a picture', 'None', 'Refused', 'Saved']);
    const words = DICTIONARIES.vi.settings;
    const at = (name: string) => part().getByRole('figure', { name });
    const withOne = within(at('With a picture'));
    expect(withOne.getByText(words.logoOnColour)).toBeDefined();
    expect(withOne.getByText(words.logoOnColourHint)).toBeDefined();
    expect(at('With a picture').querySelector('img')).not.toBeNull();
    expect(withOne.getByRole('button', { name: words.logoOnColourChoose })).toBeDefined();
    await user.click(withOne.getByRole('button', { name: words.logoOnColourRemove }));
    expect(at('With a picture').querySelector('img')).toBeNull();
    expect(withOne.getByRole('img', { name: words.logoOnColourNone })).toBeDefined();
    expect(withOne.queryByRole('button', { name: words.logoOnColourRemove })).toBeNull();
    const none = within(at('None'));
    expect(none.getByRole('img', { name: words.logoOnColourNone })).toBeDefined();
    await user.upload(
      at('None').querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'mark.png', { type: 'image/png' }),
    );
    expect(at('None').querySelector('img')).not.toBeNull();
    expect(within(at('Refused')).getByRole('alert').textContent).toContain('200');
    expect(within(at('Saved')).getByRole('status').textContent).toBe(
      DICTIONARIES.vi.settings.saved,
    );
  });

  it('250.3 case 22: BrandPreview draws the logo for the coloured header in its header and the logo alone on its card; the settings page’s two fields draw both', async () => {
    open(`${BASE}/pages/brand-preview`);
    const light = part().getByRole('figure', { name: 'A logo for the coloured header' });
    const header = light.querySelector('[data-preview="header"]')!;
    expect(header.hasAttribute('data-white')).toBe(false);
    expect(header.querySelector('img')?.getAttribute('src')).toBe(PICTURE_ON_COLOUR);
    expect(light.querySelector('[data-preview="card"] img')?.getAttribute('src')).not.toBe(
      PICTURE_ON_COLOUR,
    );
    cleanup();

    open(`${BASE}/pages/the-settings-page`);
    const page = part().getByRole('figure', { name: 'A formatted name' });
    const words = DICTIONARIES.vi.settings;
    expect(within(page).getByText(words.logo)).toBeDefined();
    expect(within(page).getByText(words.logoOnColour)).toBeDefined();
    expect(page.querySelector('[data-preview="header"] img')?.getAttribute('src')).toBe(
      PICTURE_ON_COLOUR,
    );

    // the preview follows each field: removing the light logo draws the logo on a tile, choosing it again the light one
    const user = userEvent.setup();
    const headerPicture = () => page.querySelector('[data-preview="header"] img')!;
    await user.click(within(page).getByRole('button', { name: words.logoOnColourRemove }));
    expect(headerPicture().getAttribute('src')).not.toBe(PICTURE_ON_COLOUR);
    await user.upload(
      page.querySelectorAll<HTMLInputElement>('input[type="file"]')[1],
      new File(['x'], 'mark.png', { type: 'image/png' }),
    );
    expect(headerPicture().getAttribute('src')).toBe(PICTURE_ON_COLOUR);
    await user.click(within(page).getByRole('button', { name: words.logoRemove }));
    expect(page.querySelectorAll('[data-preview="card"] img')).toHaveLength(0);
    await user.upload(
      page.querySelectorAll<HTMLInputElement>('input[type="file"]')[0],
      new File(['x'], 'mark.png', { type: 'image/png' }),
    );
    expect(page.querySelectorAll('[data-preview="card"] img')).toHaveLength(1);
  });

  it('the tick group, the openable row and the row list answer a press in their plates, as a screen’s would', async () => {
    const user = userEvent.setup();
    // the stage starts in Vietnamese
    const dictionary = DICTIONARIES.vi.setup;
    const shop = SAMPLES.vi.shop;
    const plate = (name: string) => within(part().getByRole('figure', { name }));

    open(`${BASE}/molecules/tick-group`);
    const some = plate('Some ticked');
    const address = some.getByRole<HTMLInputElement>('checkbox', { name: dictionary.fieldAddress });
    expect(address.checked).toBe(false);
    await user.click(address);
    expect(address.checked).toBe(true);
    cleanup();

    open(`${BASE}/molecules/openable-row`);
    const closed = plate('Closed');
    expect(closed.queryByRole('group')).toBeNull();
    await user.click(
      closed.getByRole('button', { name: dictionary.edit.replace('{{name}}', shop) }),
    );
    expect(closed.getByRole('group')).toBeDefined();
    cleanup();

    open(`${BASE}/organisms/row-list`);
    const full = plate('Full');
    const pencil = full.getAllByRole('button', {
      name: dictionary.edit.replace('{{name}}', shop),
    })[0];
    await user.click(pencil);
    expect(pencil.getAttribute('aria-expanded')).toBe('true');
    await user.click(pencil);
    expect(pencil.getAttribute('aria-expanded')).toBe('false');
    await user.click(full.getByRole('button', { name: dictionary.add }));
  });

  it('the avatar and the group’s note draw each state, at both places, in the picked language', () => {
    const plate = (name: string) => within(part().getByRole('figure', { name }));
    open(`${BASE}/atoms/person-avatar`);
    expect(stateNames()).toEqual(['A photo', 'Two letters', 'One letter', 'A camera']);
    const photo = plate('A photo');
    expect(photo.getAllByRole('img', { hidden: true })).toHaveLength(3);
    expect(photo.queryByRole('button')).toBeNull();
    expect(plate('Two letters').getAllByText('NA')).toHaveLength(3);
    expect(plate('One letter').getAllByText('N')).toHaveLength(3);
    // The camera is drawn on the page's avatar alone, named for what it does.
    expect(
      plate('A camera').getAllByRole('button', { name: DICTIONARIES.vi.person.photoChange }),
    ).toHaveLength(1);
    // the sample's press changes nothing
    fireEvent.click(
      plate('A camera').getByRole('button', { name: DICTIONARIES.vi.person.photoChange }),
    );
    cleanup();

    open(`${BASE}/molecules/photo-preview`);
    expect(stateNames()).toEqual(['A photo', 'Letters']);
    expect(plate('A photo').getAllByRole('img', { hidden: true })).toHaveLength(2);
    expect(plate('Letters').getAllByText('NA')).toHaveLength(2);
    expect(plate('Letters').getByText(DICTIONARIES.vi.person.photoSquare)).toBeDefined();
    cleanup();

    open(`${BASE}/atoms/fold`);
    expect(stateNames()).toEqual(['Closed']);
    const folded = plate('Closed');
    expect(folded.queryByRole('textbox', { name: DICTIONARIES.vi.addPerson.note })).toBeNull();
    fireEvent.click(
      folded.getByRole('button', { name: new RegExp(DICTIONARIES.vi.addPerson.more) }),
    );
    expect(folded.getByLabelText(DICTIONARIES.vi.addPerson.note)).toBeDefined();
    cleanup();

    open(`${BASE}/organisms/page-state`);
    const hinted = plate('Empty').getByRole('link', {
      name: DICTIONARIES.vi.staff.emptyHintLink,
    });
    expect(hinted.getAttribute('href')).toBe('/settings/staff');
    expect(plate('Forbidden').queryByRole('link')).toBeNull();
    cleanup();

    open(`${BASE}/molecules/tick-group`);
    expect(stateNames()).toEqual(['All ticked', 'Some ticked', 'None ticked', 'With its note']);
    expect(plate('With its note').getByText(DICTIONARIES.vi.setup.fieldPersonalNote)).toBeDefined();
    expect(plate('Some ticked').queryByText(DICTIONARIES.vi.setup.fieldPersonalNote)).toBeNull();
  });
});
