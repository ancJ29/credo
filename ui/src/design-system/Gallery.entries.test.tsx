import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { DICTIONARIES, LANGUAGE_NAMES } from '../i18n';
import { ENTRIES } from './entries';
import { GUIDELINE } from './guideline';
import { ROLES, TONES } from './tokens';
import { PALETTES } from './palettes';
import { SAMPLES } from './samples';
import { spokenName } from '../staffNames';
import {
  found,
  PARTS,
  SOURCES,
  HEADINGS,
  BASE,
  user,
  DOOR_CARD_STATES,
  NEW_PASSKEY_STATES,
  open,
  list,
  part,
  barIn,
  inSample,
  about,
  stateNames,
  drawn,
} from '../../tests/gallery';

/** What a part's doc comment says once its description is written in the gallery's row alone. */
const SEE_ENTRY = 'See its gallery entry.';

// The side list remembers its folds in the browser: none carries over to the next test.
afterEach(() => {
  window.localStorage.removeItem('credo-gallery-folds');
});

describe('Gallery', () => {
  it("writes the roles' variables the swatches read, as the app does", () => {
    open(`${BASE}/foundations/values`);

    const style = document.querySelector('style[data-mantine-styles]')?.textContent ?? '';
    const names = Object.keys(ROLES);
    expect(names.length).toBeGreaterThan(1);
    for (const name of names) expect(style).toContain(`--credo-${name}: `);
  });

  it('lists Start here, Foundations, Pages, Atoms, Molecules and Organisms in order, each with its count and every component file of its level', () => {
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

  it('atomic levels: each molecule imports an atom of ours, but the four named here, which hold none and move when next touched', () => {
    // The level test (`guideline.ts`): an atom holds no part of ours, a molecule at least one atom.
    const NO_ATOM = ['ChoiceCard', 'FormMessage', 'NumberingFields', 'SectionTitle'];
    const holdsAtom = (source: string) => /from '\.\.\/atoms\//.test(source);
    expect(holdsAtom("import { Tag } from '../atoms/Tag';")).toBe(true);
    expect(holdsAtom("import { Table } from '@mantine/core';")).toBe(false);
    const molecules = found.filter((file) => file.level === 'molecules').map(({ name }) => name);
    expect(molecules.length).toBeGreaterThan(5);
    const bare = molecules.filter(
      (name) => !holdsAtom(String(SOURCES[`../src/components/molecules/${name}.tsx`])),
    );
    expect(bare).toEqual(NO_ATOM);
  });

  it('a part’s address opens that part alone, with its group, name, description, props and states', () => {
    open(`${BASE}/organisms/door-card`);

    expect(part().getByRole('heading', { level: 2, name: 'DoorCard' })).toBeDefined();
    expect(part().getByText(/^A door’s card|^A door's card/)).toBeDefined();
    expect(
      part().getByText(
        'name: string · logo?: string · drawn?: string · formatted?: string · description?: string · changed?: ChangedTexts · children: ReactNode',
      ),
    ).toBeDefined();
    expect(stateNames()).toEqual(DOOR_CARD_STATES);
    expect(screen.queryByRole('heading', { level: 2, name: 'FieldLabel' })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('the bare address opens the charter and the list marks it current', () => {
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

  it('the charter draws its words from guideline.ts, the same text', () => {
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
    // The gallery-first rule is followed only partly: open item 704 moves the rest.
    expect(
      rules.find((rule) =>
        rule.says.startsWith('Every look a screen needs is a part in the gallery first'),
      )!.followed,
    ).toEqual({ item: 704 });
    expect(plate.getAllByText(/Not yet: open item 704 moves it\.$/)).toHaveLength(1);
  });

  it('an address that names no part says so beside the list and draws no part', () => {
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
    'each component’s description and props in the table are its file’s doc comment and props, %s',
    async (level) => {
      open(BASE);

      for (const [path, source] of Object.entries(SOURCES).filter(
        ([each]) => each.split('/').slice(-2)[0] === level,
      )) {
        const text = source;
        const name = path.split('/').pop()!.replace('.tsx', '');
        // The last doc comment before `export function`: a type's own doc may stand above it.
        const docMatch = /\/\*\* ((?:(?!\*\/)[\s\S])*?) \*\/\nexport function/.exec(text);
        expect(
          docMatch,
          `${path}: a one-block doc comment over \`export function\``,
        ).not.toBeNull();
        // The part's own function: a file may export a helper before it (`StatusButton`, above `ActionButton`).
        const typedMatch = new RegExp(
          `export function ${name}\\(\\{[^}]*\\}: \\{([\\s\\S]*?)\\}\\) \\{`,
        ).exec(text);
        expect(typedMatch, `${path}: props typed inline as \`({ ... }: { ... })\``).not.toBeNull();
        const doc = docMatch![1];
        const typed = typedMatch![1];
        // A comment is one piece: a `;` or a line end inside it splits nothing.
        const props = typed
          .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (comment) =>
            comment.replaceAll(';', '\u0001').replaceAll('\n', '\u0002'),
          )
          .split(/;|\n/)
          .map((line) => line.trim().replaceAll('\u0001', ';').replaceAll('\u0002', '\n'))
          .filter((line) => line !== '')
          .join(' · ');

        await user.click(list().getByRole('link', { name }));
        // A description of more than a sentence shows its first, the whole behind "More".
        const more = part().queryByRole('button', { name: 'More' });
        if (more !== null) await user.click(more);
        // A doc comment that says `See its gallery entry.` holds no description: the entry's row is the one copy.
        if (doc !== SEE_ENTRY) expect(part().getByText(doc)).toBeDefined();
        expect(part().getByText(props)).toBeDefined();
      }
    },
    30_000,
  );

  /** The props a part's source types inline, `export function <name>({ ... }: { ... })`: the typed block, comments and all, as the entries' props lines read it. */
  const typedBlock = (text: string, name: string) => {
    const at = text.indexOf(`export function ${name}(`);
    return /export function \w+\(\{[\s\S]*?\}: \{([\s\S]*?)\}\) \{/.exec(text.slice(at))?.[1];
  };

  /** The names of the props in a typed block, the ones at its top level, read past its comments and nested types. */
  const propNames = (typed: string) => {
    const bare = typed
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
      .replace(/=>/g, '=:');
    const names: string[] = [];
    let depth = 0;
    let chunk = '';
    const close = () => {
      const name = /^\s*(\w+\??)\s*:/.exec(chunk)?.[1];
      if (name !== undefined) names.push(name);
      chunk = '';
    };
    for (const char of bare) {
      if ('{[(<'.includes(char)) depth += 1;
      if ('}])>'.includes(char)) depth -= 1;
      if (depth === 0 && (char === ';' || char === '\n')) close();
      else chunk += char;
    }
    close();
    return names;
  };

  /** What `held` lacks of `typed` and what it has besides. */
  const differs = (held: string[], typed: string[]) => ({
    missing: typed.filter((name) => !held.includes(name)),
    extra: held.filter((name) => !typed.includes(name)),
  });

  it('the prop reader finds the top-level names, past comments and nested types', () => {
    expect(
      propNames(`
        /** A doc: with a colon. */
        a: string;
        b?: { c: number; d: string };
        e:
          | 'x'
          | 'y';
        f: (g: number) => void;
        h: Array<{ i: string }>;
      `),
    ).toEqual(['a', 'b?', 'e', 'f', 'h']);
  });

  /** The file of a part that a folder of sources exports as a function, whatever the file is called. */
  const exporter = (sources: Record<string, unknown>, part: string) =>
    Object.keys(sources).find((each) =>
      new RegExp(`export function ${part}\\(`).test(String(sources[each])),
    );

  /** A part of the contracts: the file that holds it, from the components' sources or the page parts'. */
  const sourceOf = (part: string) => {
    const path =
      Object.keys(SOURCES).find((each) => each.endsWith(`/${part}.tsx`)) ?? exporter(SOURCES, part);
    if (path) return String(SOURCES[path]);
    const own = exporter(PARTS, part);
    return own ? String(PARTS[own]) : undefined;
  };

  it('a second export of a component’s file is found by its name, not only a file of that name', () => {
    expect(sourceOf('RecordSections')).toContain('export function RecordSections(');
    expect(sourceOf('CopyCard')).toContain('export function CopyCard(');
    expect(sourceOf('NoSuchPart')).toBeUndefined();
  });

  it.each(GUIDELINE.contracts.map((contract) => [contract.part] as const))(
    'what %s’s contract takes from a screen are its part’s props',
    (part) => {
      const text = sourceOf(part);
      expect(text, `${part}: a file`).toBeDefined();
      const typed = typedBlock(text!, part);
      expect(typed, `${part}: props typed inline`).toBeDefined();
      const takes = GUIDELINE.contracts.find((contract) => contract.part === part)!.takes;
      expect(
        differs(
          takes.map(({ prop }) => prop),
          propNames(typed!).map((name) => name.replace('?', '')),
        ),
        part,
      ).toEqual({ missing: [], extra: [] });
    },
  );

  it.each(ENTRIES.filter(({ name }) => exporter(PARTS, name)).map(({ name }) => [name] as const))(
    'the entry of %s names its file’s props, as they are typed',
    (name) => {
      const line = ENTRIES.find((entry) => entry.name === name)!.props!;
      expect(
        differs(
          propNames(line.replaceAll(' · ', ';')),
          propNames(typedBlock(sourceOf(name)!, name)!),
        ),
        name,
      ).toEqual({ missing: [], extra: [] });
    },
  );

  it.each([
    ['atoms/person-avatar', 'On a phone'],
    ['organisms/page-tabs', 'On a phone'],
    ['molecules/detail-field', 'On a phone'],
    ['atoms/record-code', 'On a phone'],
    ['atoms/field-label', 'On a phone'],
  ])('the entry %s draws one state in the phone’s frame', (path, state) => {
    open(`${BASE}/${path}`);
    expect(stateNames()).toContain(state);
    expect(part().getByTitle(`${state}, at the phone’s width`)).toBeDefined();
    expect(stateNames().filter((name) => name === state)).toHaveLength(1);
  });

  it('the re-read’s age has an entry whose failure is a state of its own', () => {
    open(`${BASE}/pages/copy-age`);
    expect(stateNames()).toEqual([
      'Just checked',
      'Checked a while ago',
      'The check failed',
      'The failure alone',
    ]);
    expect(part().getAllByTestId('copy-age')).toHaveLength(3);
    expect(part().getAllByText(new RegExp(DICTIONARIES.vi.common.copyFailed))).toHaveLength(2);
    expect(part().getAllByTestId('copy-failed')).toHaveLength(1);
  });

  it('on a part of two states or more “One at a time” shows one state and a row to pick another; a part of one state has no switch; another part opens on all states', async () => {
    open(`${BASE}/organisms/door-card`);

    expect(stateNames()).toEqual(DOOR_CARD_STATES);
    await user.click(screen.getByRole('button', { name: 'One at a time' }));
    expect(stateNames()).toEqual(['Sign-in']);
    await user.click(screen.getByRole('button', { name: 'Login link' }));
    expect(stateNames()).toEqual(['Login link']);
    await user.click(screen.getByRole('button', { name: 'All' }));
    expect(stateNames()).toEqual(DOOR_CARD_STATES);

    await user.click(screen.getByRole('button', { name: 'One at a time' }));
    await user.click(list().getByRole('link', { name: 'PageHeader' }));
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

    await user.click(list().getByRole('link', { name: 'BackLink' }));
    expect(screen.queryByRole('button', { name: 'One at a time' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'All' })).toBeNull();
  });

  it('the door heading, the logo tile and the page header each draw the state the mock adds', () => {
    open(`${BASE}/atoms/door-heading`);
    expect(stateNames()).toEqual(['With subtitle', 'Title only']);
    expect(part().getAllByRole('heading', { level: 2, name: /^Đăng nhập/ })).toHaveLength(2);
    expect(part().getAllByText(/^Quét mã QR hoặc/)).toHaveLength(1);
  });

  it('the logo tile with no logo draws nothing, and the page header draws its title only', () => {
    open(`${BASE}/atoms/logo-tile`);
    expect(stateNames()).toEqual(['With a logo', 'No logo']);
    expect(part().getAllByRole('img')).toHaveLength(1);
    expect(part().getByText('draws nothing')).toBeDefined();
  });

  it('the page header draws its title alone beside the one with an action', () => {
    open(`${BASE}/organisms/page-header`);
    expect(
      part().getAllByRole('heading', { level: 2, name: DICTIONARIES.vi.nav.staff }),
    ).toHaveLength(2);
    expect(part().getAllByRole('button', { name: DICTIONARIES.vi.staff.add })).toHaveLength(1);
  });

  it('draws the gradient button, the default button and the divider worded “hoặc” under their part', () => {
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

  it('Fields draws the seven kinds each with a label and a hint, an error and read-only, and the staff list’s filter bar', () => {
    open(`${BASE}/foundations/fields`);

    expect(stateNames()).toEqual([
      'Text',
      'Password',
      'Number',
      'Long text',
      'Drop-down',
      'Searchable drop-down',
      'Multi-select',
      'File',
      'Colour',
      'Filter bar',
      'Filters folded',
    ]);
    const { vi } = DICTIONARIES;
    const kinds = [
      ['Text', vi.addPerson.code, SAMPLES.vi.codeHint, vi.addPerson.codeInvalid],
      ['Password', vi.auth.password, SAMPLES.vi.passwordHint, vi.auth.refused],
      ['Number', vi.lists.columns.price, vi.lists.write.price, vi.lists.products.priceInvalid],
      ['Long text', vi.lists.columns.note, vi.import.writeNote, vi.lists.tooLong],
      ['Drop-down', vi.addPerson.department, SAMPLES.vi.departmentHint, SAMPLES.vi.departmentError],
      ['File', vi.import.file, SAMPLES.vi.fileHint, vi.import.unreadable],
      ['Colour', vi.settings.colourBrand, SAMPLES.vi.colourHint, SAMPLES.vi.colourError],
    ];
    for (const [name, label, hint, error] of kinds) {
      const plate = within(part().getByRole('figure', { name }));
      expect(plate.getAllByText(label), name).toHaveLength(3);
      expect(plate.getByText(hint), name).toBeDefined();
      expect(plate.getByText(error), name).toBeDefined();
      const figure = part().getByRole('figure', { name });
      // A file field is read-only as Mantine draws it: its button is disabled.
      // A drop-down's box is read-only whenever it is not searchable, so all three of its samples are.
      const readOnly = name === 'File' ? 'button[disabled]' : '[readonly]';
      const count = name === 'Drop-down' ? 3 : 1;
      expect(figure.querySelectorAll(readOnly), name).toHaveLength(count);
      expect(figure.querySelectorAll('[data-error]').length, name).toBeGreaterThan(0);
    }
    const searchable = within(part().getByRole('figure', { name: 'Searchable drop-down' }));
    expect(searchable.getByRole('combobox', { name: vi.addPerson.department })).toBeDefined();
    const multi = within(part().getByRole('figure', { name: 'Multi-select' }));
    expect(multi.getByRole('combobox', { name: vi.staff.filterDepartment })).toBeDefined();
    const bar = within(part().getByRole('figure', { name: 'Filter bar' }));
    expect(bar.getByRole('textbox', { name: vi.staff.search })).toBeDefined();
    for (const name of [vi.staff.status, vi.staff.filterDepartment, vi.staff.filterPosition]) {
      expect(bar.getByRole('combobox', { name }), name).toBeDefined();
    }
    const folded = within(part().getByRole('figure', { name: 'Filters folded' }));
    expect(folded.getByRole('textbox', { name: vi.staff.search })).toBeDefined();
    expect(folded.getByRole('button', { name: vi.staff.filters })).toBeDefined();
  });

  it('DataTable draws an order’s lines under a bold total and a list whose names are links, in the picked language', () => {
    open(`${BASE}/molecules/data-table`);

    expect(stateNames()).toEqual(['Order lines', 'A list', 'Many columns', 'By day']);
    const { vi } = DICTIONARIES;
    const lines = within(part().getByRole('figure', { name: 'Order lines' }));
    for (const heading of [vi.orders.product, vi.orders.quantity, vi.orders.amount]) {
      expect(lines.getByRole('columnheader', { name: heading }), heading).toBeDefined();
    }
    const total = lines.getByRole('cell', { name: vi.orders.total }).closest('tr')!;
    expect(total.closest('tfoot')).not.toBeNull();
    expect(lines.getByRole('cell', { name: SAMPLES.vi.lines[0].name })).toBeDefined();
    const list = within(part().getByRole('figure', { name: 'A list' }));
    expect(inSample(list.getAllByRole('link')).map((link) => link.textContent)).toEqual(
      SAMPLES.vi.people.map((person) => person.name),
    );
    expect(list.queryByRole('cell', { name: vi.orders.total })).toBeNull();
    // a table wider than its frame keeps its first column in sight, and the other states do not
    const many = within(part().getByRole('figure', { name: 'Many columns' }));
    const sticky = (view: { queryAllByRole: (role: string) => HTMLElement[] }) =>
      view.queryAllByRole('columnheader').filter((head) => head.className.includes('first'));
    expect(sticky(many).map((head) => head.textContent)).toEqual([vi.staff.colName]);
    expect(sticky(lines)).toEqual([]);
  });

  it('Panel draws a titled panel and an untitled one, in the picked language', () => {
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

  it('Choices draws the tick boxes, the switches, the one-of-many list and the segmented pick, each in the settings page’s and the permission editor’s words', () => {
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

  it('MenuRow draws a way on with its icon, words and arrow, and an act with none', () => {
    open(`${BASE}/atoms/menu-row`);

    expect(stateNames()).toEqual([
      'A long grey line',
      'A way on',
      'An act',
      'In a section',
      'With a tag',
      'With a colour',
      'A danger',
      'A tick',
      'Even',
    ]);
    const { vi: words } = DICTIONARIES;
    const long = within(part().getByRole('figure', { name: 'A long grey line' }));
    const longRow = long.getByRole('link', { name: new RegExp(words.nav.settings) });
    expect(longRow.textContent).toContain(words.person.passwordHint);
    expect(longRow.children[0].getAttribute('class')).toMatch(/(^| )_icon_/);
    const way = within(part().getByRole('figure', { name: 'A way on' }));
    for (const name of [words.nav.settings, words.nav.staff]) {
      const row = way.getByRole('link', { name });
      expect(row.getAttribute('href')).toBe('/48b74d079/gallery/atoms/menu-row');
      expect(row.querySelectorAll('svg')).toHaveLength(2);
    }
    const act = within(part().getByRole('figure', { name: 'An act' }));
    const out = act.getByRole('button', { name: words.user.signOut });
    expect(out.querySelector('svg')).toBeNull();
    const inSection = within(part().getByRole('figure', { name: 'In a section' }));
    const link = inSection.getByRole('link', { name: new RegExp(words.orders.fromOrder) });
    expect(link.textContent).toContain('DH-261216-001');
    expect(link.querySelectorAll('svg')).toHaveLength(1);
    // the settings list's options, each opt-in, each shown
    const tagged = within(part().getByRole('figure', { name: 'With a tag' }));
    expect(tagged.getByRole('link', { name: new RegExp(words.nav.settings) }).textContent).toBe(
      `${words.nav.settings}${words.settings.rootTag}`,
    );
    const coloured = within(part().getByRole('figure', { name: 'With a colour' }));
    expect(coloured.getByText(words.settings.palettes.indigo)).toBeDefined();
    const danger = within(part().getByRole('figure', { name: 'A danger' }));
    expect(
      danger.getByRole('link', { name: new RegExp(words.operator.deleteClientMake) }).className,
    ).toContain('danger');
    const ticks = within(part().getByRole('figure', { name: 'A tick' }));
    expect(ticks.getAllByRole('checkbox').map((box) => (box as HTMLInputElement).checked)).toEqual([
      true,
      false,
    ]);
    const even = within(part().getByRole('figure', { name: 'Even' }));
    const evenRows = even
      .getAllByRole('link')
      .filter((row) => row.getAttribute('href') === '/48b74d079/gallery/atoms/menu-row');
    expect(evenRows).toHaveLength(2);
    expect(evenRows.every((row) => row.className.includes('even'))).toBe(true);
  });

  it('Tag draws its words in the brand’s tone and in each meaning’s', () => {
    open(`${BASE}/atoms/tag`);

    expect(stateNames()).toEqual(['In the brand’s tone', 'In a meaning’s tone', 'With a value']);
    const { vi: words } = DICTIONARIES;
    const brand = within(part().getByRole('figure', { name: 'In the brand’s tone' }));
    expect(brand.getByText(words.team.you)).toBeDefined();
    expect(brand.getByText(words.permissions.custom)).toBeDefined();
    const valued = within(part().getByRole('figure', { name: 'With a value' }));
    expect(valued.getByText(words.settings.colourOwn).textContent).toContain('#2f7d6d');
    const meant = within(part().getByRole('figure', { name: 'In a meaning’s tone' }));
    for (const [word, tone] of [
      [words.staff.statusActive, TONES.success],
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

  it('CopyText draws a button alone, the button in its card and the credentials in one card of two rows', async () => {
    open(`${BASE}/molecules/copy-text`);

    expect(stateNames()).toEqual(['Alone in a row', 'In its field', 'Two rows in one card']);
    const { vi: words } = DICTIONARIES;
    const alone = within(part().getByRole('figure', { name: 'Alone in a row' }));
    expect(alone.queryByRole('textbox')).toBeNull();
    expect(alone.getByRole('button', { name: `${words.operator.copy}: ${words.operator.link}` }));
    const field = within(part().getByRole('figure', { name: 'In its field' }));
    const input = field.getByRole<HTMLInputElement>('textbox', { name: words.operator.link });
    expect(input.readOnly).toBe(true);
    expect(input.value).toBe('https://an-phat.example/login');
    await user.click(
      field.getByRole('button', { name: `${words.operator.copy}: ${words.operator.link}` }),
    );
    expect(
      field.getByRole('button', { name: `${words.operator.copied}: ${words.operator.link}` }),
    ).toBeDefined();
    const card = within(part().getByRole('figure', { name: 'Two rows in one card' }));
    expect(card.getAllByRole('textbox').map((box) => (box as HTMLInputElement).value)).toEqual([
      'EMP-0001',
      'Lan-7429-Kho!',
    ]);
    expect(card.getAllByRole('button')).toHaveLength(2);
  });

  it('DoorPage draws a company’s door with its switch, credo’s own with no logo, and a door of one language with no switch; the switch changes the picked language', async () => {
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

  it('DoorCard’s Sign-in state holds the dictionary’s tick, ticked, in Vietnamese and in English', () => {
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

  it('the gallery draws the card’s passkey button under or, the menu’s line and the add page’s two states in the dictionary’s words', async () => {
    hideByWidthNow();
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
    await user.click(person.getByRole('button', { name: SAMPLES.vi.person }));
    expect(person.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.password,
      words.user.passkey,
      words.user.signOut,
    ]);
    cleanup();
    // 3. The menu page: the person’s one row, the profile (its page holds the password and the passkeys), in English.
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
    ).toContainEqual([en.user.profile, '/me']);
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

  it('the gallery draws the passkey list’s states, the removal’s question and the person’s panel in the dictionary’s words', async () => {
    hideByWidthNow();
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
    // 1. The list, drawn from `PasskeyList` as a row each: the heading, what a passkey is, three rows by name, each its menu of Rename and Remove.
    const list = bodyOf('Your passkeys', true);
    expect(list.getByRole('heading', { level: 2, name: en.ownPasskeys.title })).toBeDefined();
    const cards = list.getAllByRole('row').slice(1);
    expect(cards).toHaveLength(3);
    expect(cards[0].textContent).toContain('iPhone · Safari');
    expect(cards[1].textContent).toContain('Windows · Chrome');
    // The key in use carries its tag, once; one made before names reads as unnamed.
    expect(cards[0].textContent).toContain(en.passkey.inUse);
    expect(list.getAllByText(en.passkey.inUse)).toHaveLength(1);
    expect(cards[2].textContent).toContain(en.passkey.keyOf);
    const menus = list.getAllByRole('button', { name: en.person.moreActs });
    expect(menus).toHaveLength(3);
    expect(list.queryByRole('textbox', { name: en.passkey.renameLabel })).toBeNull();
    expect(list.queryByText(en.ownPasskeys.removeAsk)).toBeNull();
    expect(list.queryByRole('status')).toBeNull();
    // 2. The question: what removing does, the press and the way to keep it, opened over the list.
    const asked = bodyOf('A removal asked', true);
    expect(asked.getByText(en.ownPasskeys.removeAsk)).toBeDefined();
    expect(
      asked
        .getByRole('button', { name: en.ownPasskeys.removeConfirm })
        .getAttribute('data-variant'),
    ).toBe('filled');
    expect(asked.getByRole('button', { name: en.parts.cancel })).toBeDefined();
    fireEvent.click(asked.getByRole('button', { name: en.parts.cancel }));
    await waitFor(() => expect(asked.queryByText(en.ownPasskeys.removeAsk)).toBeNull());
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
    // On a phone the title row's "+" stays beside the state's own add.
    atWidth('phone');
    for (const add of none.getAllByRole('link', { name: en.ownPasskey.submit }))
      expect(add.getAttribute('href')).toBe('/passkey');
    // 6. The root's passkeys line on the Sign-in tab, then its confirm, pressed open, at a PC's width.
    const name = spokenName({ name: SAMPLES.en.person, shortName: undefined });
    const panel = bodyOf('A person’s passkeys', false);
    expect(panel.getByRole('heading', { name: en.person.passkeysTitle })).toBeDefined();
    expect(panel.getByText(en.person.passkeysCount).parentElement?.textContent).toContain('2');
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

  it('the gallery draws the sign-up’s three states, the unknown, waiting and refused screens and the console’s waiting rows in the dictionary’s words', () => {
    window.localStorage.clear();
    const { vi: words } = DICTIONARIES;
    const fill = (text: string, values: Record<string, string>) =>
      Object.entries(values).reduce((made, [name, v]) => made.replaceAll(`{{${name}}}`, v), text);
    const NAME = 'Gạch Men Phú Quý';
    // 1. The door card's two: the form with its three boxes, and the name refused as taken.
    open(`${BASE}/organisms/door-card`);
    const card = (name: string) => within(part().getByRole('figure', { name }));
    expect(stateNames().slice(8)).toEqual(DOOR_CARD_STATES.slice(8));
    const form = card('A company’s sign-up');
    expect(form.getByRole('heading', { name: words.signUp.title })).toBeDefined();
    expect(form.getByText(words.signUp.intro)).toBeDefined();
    for (const label of [words.signUp.name, words.signUp.contactName, words.signUp.contactPhone]) {
      expect(form.getByRole('textbox', { name: label }), label).toBeDefined();
    }
    expect(form.getAllByRole('textbox')).toHaveLength(3);
    expect(form.queryByLabelText(/Mật khẩu|Password/)).toBeNull();
    expect(
      part().getByRole('figure', { name: 'A company’s sign-up' }).querySelector('[data-proposal]'),
    ).toBeNull();
    expect(form.getByText(words.signUp.phoneHint)).toBeDefined();
    expect(form.getByRole('button', { name: words.signUp.submit })).toBeDefined();
    // The sample is drawn, not sent: a press on its button must not load the page again.
    const sample = form.getByRole('button', { name: words.signUp.submit }).closest('form')!;
    const sent = createEvent.submit(sample);
    fireEvent(sample, sent);
    expect(sent.defaultPrevented).toBe(true);
    expect(form.queryByText(words.signUp.taken)).toBeNull();
    const taken = card('A name taken');
    expect(taken.getByText(words.signUp.taken)).toBeDefined();
    expect(taken.getByRole('button', { name: words.signUp.submit })).toBeDefined();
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
    expect(inSample(waiting.queryAllByRole('link'))).toHaveLength(0);
    expect(waiting.getByRole('button', { name: dict.signUp.waitingOpen })).toBeDefined();
    cleanup();
    // 3. The list page's three: the waiting rows above the companies, a refusal asked, and an approval made.
    const list = ENTRIES.find((each) => each.name === 'The list page')!;
    expect(list.states.slice(9).map((state) => state.name)).toEqual([
      'Waiting for approval',
      'A refusal asked',
      'An approval made',
      'Customers, rows',
      'Customers, own columns',
      'Products',
      'Products, rows',
      'Products, own columns',
    ]);
    drawn(list);
    const rows = barIn('Waiting for approval');
    expect(rows.getByRole('heading', { name: dict.operator.waitingTitle })).toBeDefined();
    expect(rows.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(
      expect.arrayContaining([dict.operator.colContact, dict.operator.colAsked]),
    );
    expect(rows.getByText(NAME)).toBeDefined();
    // the customers' list, with the company's own field marked for the list as a column after the address
    const ownColumns = barIn('Customers, own columns');
    expect(ownColumns.getAllByRole('columnheader').map((cell) => cell.textContent)).toContain(
      'Customer group',
    );
    expect(ownColumns.getByText('Dealer')).toBeDefined();
    expect(ownColumns.getByText('—')).toBeDefined();
    // the products' list, its price column at the right and its own field marked for the list after the stock
    const products = barIn('Products, own columns');
    expect(products.getAllByRole('columnheader').map((cell) => cell.textContent)).toContain(
      'Brand',
    );
    expect(products.getByText('Hà Tiên')).toBeDefined();
    expect(
      rows.getByRole('button', { name: dict.operator.approve }).getAttribute('data-variant'),
    ).toBe('filled');
    expect(rows.getByRole('button', { name: dict.person.moreActs })).toBeDefined();
    expect(rows.queryByRole('dialog')).toBeNull();
    fireEvent.click(rows.getByRole('button', { name: dict.operator.approve }));
    const asked = barIn('A refusal asked');
    expect(
      asked.getByRole('dialog', {
        name: new RegExp(fill(dict.operator.refuseTitle, { name: NAME })),
      }),
    ).toBeDefined();
    expect(asked.getByText(dict.operator.refuseAsk)).toBeDefined();
    expect(asked.getByRole('button', { name: dict.operator.refuseConfirm })).toBeDefined();
    expect(asked.getByRole('button', { name: dict.operator.refuseCancel })).toBeDefined();
    const made = barIn('An approval made');
    expect(
      made.getByRole('dialog', {
        name: new RegExp(fill(dict.operator.approvedTitle, { name: NAME })),
      }),
    ).toBeDefined();
    expect(made.getByLabelText(dict.operator.firstPassword)).toBeDefined();
    expect(made.getByRole('button', { name: dict.parts.done })).toBeDefined();
    // 4. The words: Vietnamese beside English.
    expect(words.signUp.title).toBe('Đăng ký công ty của bạn');
    expect(words.operator.approve).toBe('Duyệt');
    expect(words.signUp.waitingTitle).toBe(words.operator.waitingTitle);
  });

  it('DoorCard and DoorPage say they are built and in use, and no line says a screen draws a card of its own', () => {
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
});
