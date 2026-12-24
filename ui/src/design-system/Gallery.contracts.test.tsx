import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { COLOUR_SLOTS, CREDO_COLOUR, FLOW_COLOURS } from '@credo/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atWidth, backToWide, hideByWidthNow, type Width } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { Part } from './Gallery';
import { ENTRIES, KIND_OF_PAGE, slugOf, type Entry } from './entries';
import { GUIDELINE } from './guideline';
import { ContractPanel, FormMessageStates, PageStateStates } from './Contract';
import { CredoMantine } from './CredoMantine';
import { SIZES, TONES, WEIGHTS } from './tokens';
import { PICTURE_ON_COLOUR } from './Photos';
import { SAMPLES } from './samples';
import {
  priceMoved,
  BASE,
  user,
  NEW_PASSKEY_STATES,
  open,
  list,
  part,
  barIn,
  inSample,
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
  it('asks search engines not to list it and carries its title', () => {
    open(BASE);

    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex',
    );
    expect(document.title).toBe('Credo: the design system’s gallery');
  });

  it('Values gives each weight and each size its use line, from the guideline, beside its value', () => {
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

  it('the entries of FormMessage and PageState draw each kind and state at its contract’s tone and role', () => {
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
      'With an act',
      'With a cross',
    ]);
    expect(states('PageState').map((state) => state.name)).toEqual([
      'Loading',
      'Failed',
      'Forbidden',
      'Nothing',
      'Empty',
      'First time',
      'Not found',
      'No match, on a phone',
      'No match, on the other side, on a phone',
      'First time, on a phone',
    ]);
    const entry = (name: string) => ENTRIES.find((each) => each.name === name)!;
    expect(entry('FormMessage').states).toBe(FormMessageStates);
    expect(entry('PageState').states).toBe(PageStateStates);
    let toned = 0;
    for (const name of ['FormMessage', 'PageState']) {
      open(`${BASE}/${slugOf(entry(name).group)}/${slugOf(name)}`);
      for (const { name: state, tone, role } of states(name)) {
        // A phone's plate is drawn inside its frame.
        const plate = state.endsWith('on a phone')
          ? framed(`${state}, at the phone’s width`, 'phone')
          : within(part().getByRole('figure', { name: state }));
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
      backToWide();
      cleanup();
    }
    expect(toned).toBe(9);
    // The spoken roles split as the contract says: an error and a warning alert, the rest are status.
    open(`${BASE}/molecules/form-message`);
    expect(part().getAllByRole('alert')).toHaveLength(3);
    expect(part().getAllByRole('status')).toHaveLength(4);
    expect(part().getAllByRole('note')).toHaveLength(1);
    cleanup();
    open(`${BASE}/organisms/page-state`);
    expect(part().getAllByRole('alert')).toHaveLength(1);
    expect(part().getAllByRole('status')).toHaveLength(5);
    // The phone's first-time list is the phone block with its mark and a full-width add.
    const phoneFirst = framed('First time, on a phone, at the phone’s width', 'phone');
    expect(phoneFirst.getByRole('status').querySelector('svg.tabler-icon-users')).not.toBeNull();
    expect(phoneFirst.getByText(DICTIONARIES.vi.staff.emptyTitle)).toBeTruthy();
    expect(phoneFirst.getByRole('link', { name: DICTIONARIES.vi.staff.add })).toBeTruthy();
    expect(
      framed('No match, on a phone, at the phone’s width', 'phone').getByRole('heading', {
        name: 'Không tìm thấy “Hùng”',
      }),
    ).toBeTruthy();
    const otherSide = framed(
      'No match, on the other side, on a phone, at the phone’s width',
      'phone',
    );
    expect(otherSide.getByRole('heading', { name: 'Không tìm thấy “Hùng”' })).toBeTruthy();
    expect(
      otherSide.getByText(DICTIONARIES.vi.staff.otherLockedMany.replace('{{count}}', '3')),
    ).toBeTruthy();
    expect(otherSide.getByRole('button', { name: DICTIONARIES.vi.staff.showLocked })).toBeTruthy();
    backToWide();
    // The first-time list begins with the round mark of the people icon.
    expect(
      within(part().getByRole('figure', { name: 'First time' }))
        .getByRole('status')
        .querySelector('svg.tabler-icon-users'),
    ).not.toBeNull();
    // The loader is named by the dictionary's words, in the language the gallery draws in.
    expect(
      within(part().getByRole('figure', { name: 'Loading' })).getByLabelText(
        DICTIONARIES.vi.common.loading,
      ),
    ).toBeDefined();
  });

  it('a part’s panel shows what it takes and what it decides, and the item that moves the screens', () => {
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

  it('the entry of ActionButton draws a button at each meaning’s look, a danger red', () => {
    const states = GUIDELINE.contracts.find((contract) => contract.part === 'ActionButton')!.states;
    expect(states.slice(0, 4).map((state) => state.look)).toEqual([
      'filled',
      'default',
      'subtle',
      'red',
    ]);
    open(`${BASE}/atoms/action-button`);
    const looks = states
      .slice(0, 4)
      .map(({ name }) => within(part().getByRole('figure', { name })).getByRole('button'));
    expect(looks.map((button) => button.getAttribute('data-variant'))).toEqual([
      'filled',
      'default',
      'subtle',
      'filled',
    ]);
    expect(looks[3].getAttribute('style')).toContain(`--mantine-color-${TONES.danger}-`);
    expect(looks[0].getAttribute('style') ?? '').not.toContain(`--mantine-color-${TONES.danger}-`);
    // the quiet danger comes after the first four: red words, no fill
    const quietDanger = within(part().getByRole('figure', { name: 'Quiet danger' })).getByRole(
      'button',
    );
    expect(quietDanger.getAttribute('data-meaning')).toBe('quietDanger');
    expect(quietDanger.getAttribute('data-variant')).toBe('subtle');
    expect(quietDanger.getAttribute('style')).toContain(`--mantine-color-${TONES.danger}-`);
    expect(about().getByText(/The app follows it\./)).toBeDefined();
  });

  it('the entry of StatusBadge draws each status of the records in its word, a built part’s panel saying it is in use', () => {
    open(`${BASE}/atoms/status-badge`);
    expect(stateNames()).toEqual([
      'An order',
      'A delivery request',
      'A person',
      'With the company’s own word',
      'In the company’s colours',
      'The thirteen colours',
    ]);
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
      'confirmed',
      'waiting',
      'fulfilled',
      'confirmed',
      'waiting',
      'fulfilled',
      ...FLOW_COLOURS.map(() => 'confirmed'),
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
      // the company's own words, in the colours of the states they stand for
      'Đang giao',
      'Chờ lấy hàng',
      'Hoàn tất',
      'Chờ soạn hàng',
      'Chờ lấy hàng',
      'Hoàn tất',
      ...FLOW_COLOURS,
    ]);
    expect(about().getByText(/Built and in use; .* open item 651 moves them\./)).toBeDefined();
  });

  it('a built part’s contract says the app follows it, and has no “to come”', () => {
    render(
      <CredoMantine colour={CREDO_COLOUR} test>
        <ContractPanel contract={{ ...GUIDELINE.contracts[0], followed: 'yes' }} />
      </CredoMantine>,
    );
    expect(screen.getByText(/The app follows it\./)).toBeDefined();
    expect(screen.queryByText(/To come/)).toBeNull();
  });

  it('a part not yet built has its panel say it is to come, and the item that builds it', () => {
    render(
      <CredoMantine colour={CREDO_COLOUR} test>
        <ContractPanel contract={{ ...GUIDELINE.contracts[0], followed: { item: 651 } }} />
      </CredoMantine>,
    );
    expect(screen.getByText(/To come: open item 651 builds it\./)).toBeDefined();
  });

  it('each slot of the page base is an entry with a contract, and the base draws a page from them', async () => {
    const SLOTS = [
      'PageShell',
      'PageHeader',
      'SectionCard',
      'DetailColumns',
      'FieldPair',
      'BackLink',
    ];
    // The Pages group holds the base and three of the slots; the other three sit in their levels.
    const inPages = ENTRIES.filter((entry) => entry.group === 'Pages').map((entry) => entry.name);
    expect(inPages).toEqual([
      'The page base',
      'PageShell',
      'DetailColumns',
      'FieldPair',
      'CopyAge',
      'FlowView',
      'FlowEditor',
      'ProductStock',
      'MadeDays',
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
    const table = GUIDELINE.contracts.find((contract) => contract.part === 'DataTable')!;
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
    await user.click(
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
    await user.click(first.getByText(DICTIONARIES.vi.history.side.by));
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
    expect(about().getByText(/The app follows it\./)).toBeDefined();
    expect(about().queryByText(/Built and in use/)).toBeNull();
  });

  it('the contracts of the page base’s new takes and its two new parts are drawn, each take a content or a meaning', () => {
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

  it('the parts are the contracts’ parts, none missing and none more', () => {
    // A set that found nothing would quiet the loop below.
    expect(contractParts.length).toBeGreaterThan(0);
    expect(GUIDELINE.contracts.map((contract) => contract.part).sort()).toEqual(
      contractParts.map((entry) => entry.name).sort(),
    );
  });

  it.each(contractParts.map((entry) => [entry.name, entry.group] as const))(
    'the entry of %s draws its contract',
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

  it('each duplicate’s winner is named on the other’s entry', () => {
    const words = (name: string) => {
      const entry = ENTRIES.find((each) => each.name === name)!;
      return [...entry.useWhen, ...entry.dontUseWhen].join(' ');
    };
    // The screens’ frame draws the door card: the entry names the frame.
    expect(words('DoorCard')).toContain('SignInFrame');
    expect(words('DetailField')).toContain('FieldPair');
    expect(words('FieldPair')).toContain('DetailField');
    // The table of ours and the kind's list each name the other.
    expect(words('DataTable')).toContain('RecordList');
    expect(words('RecordList')).toContain('DataTable');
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

  it('a phone plate draws its page in a frame 390 wide, in the gallery’s colour and language, and any other plate beside it', () => {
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

  it('a kind of page’s entry draws its must-have lines under their heading, and a part with none draws no heading', () => {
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

  it('every entry under the kind of page has one to a handful of must-have lines, and no other entry has any', () => {
    for (const entry of ENTRIES) {
      if (entry.kind === KIND_OF_PAGE) {
        expect(entry.mustHave?.length, entry.name).toBeGreaterThanOrEqual(1);
        for (const line of entry.mustHave ?? []) expect(line.trim(), entry.name).not.toBe('');
      } else {
        expect(entry.mustHave, entry.name).toBeUndefined();
      }
    }
  });

  it('the phone page draws the walk’s six screens at the phone’s width: the cards each opening its request, one main press a state, the photo’s send and take again, the proof', () => {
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
      '/my-deliveries/r1',
      '/my-deliveries/r2',
    ]);
    expect(cards[0].textContent).toContain('GH-261216-001');
    expect(pressesOf(0)).toHaveLength(0);
    // 2. One request: the customer's call, the goods, the money in bold under them, one main press.
    expect(
      at(1)
        .getByRole('link', {
          name: DICTIONARIES.en.phone.call.replace('{{phone}}', '0901-234-567'),
        })
        .getAttribute('href'),
    ).toBe('tel:0901234567');
    expect(at(1).getAllByRole('row')).toHaveLength(5);
    const collect = at(1).getByText(
      DICTIONARIES.en.orders.collect.replace('{{total}}', '945,000 VND'),
    );
    expect(collect.style.fontWeight).toBe('600');
    expect(
      at(1).getByRole('table').compareDocumentPosition(collect) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(pressesOf(1).map((press) => press.textContent)).toEqual([
      DICTIONARIES.en.myDeliveries.deliver,
    ]);
    // 3. The photo taken: Mark as delivered the main, Retake the other under it.
    expect(at(2).getByRole('img', { name: DICTIONARIES.en.myDeliveries.photoAlt })).toBeDefined();
    expect(pressesOf(2).map((press) => press.textContent)).toEqual([
      DICTIONARIES.en.myDeliveries.send,
      DICTIONARIES.en.myDeliveries.again,
    ]);
    expect(pressesOf(2)[0].getAttribute('data-variant')).toBe('filled');
    expect(pressesOf(2)[1].getAttribute('data-variant')).toBe('default');
    // 4. Delivered: the proof, no press.
    expect(at(3).getByRole('status').textContent).toBe(DICTIONARIES.en.myDeliveries.done);
    expect(at(3).getByRole('img', { name: DICTIONARIES.en.orders.proofAlt })).toBeDefined();
    expect(at(3).getByText(/^Taken by .+ at 10:42, /)).toBeDefined();
    expect(pressesOf(3)).toHaveLength(0);
    // 5. A send that failed: the message, the photo kept, Mark as delivered again.
    expect(at(4).getByRole('alert').textContent).toContain(
      DICTIONARIES.en.myDeliveries.sendFailed.split('.')[0],
    );
    expect(at(4).getByRole('img', { name: DICTIONARIES.en.myDeliveries.photoAlt })).toBeDefined();
    expect(pressesOf(4).map((press) => press.textContent)).toEqual([
      DICTIONARIES.en.myDeliveries.send,
      DICTIONARIES.en.myDeliveries.again,
    ]);
    // 6. Cancelled by the office: told so, nothing to press.
    expect(at(5).getByRole('alert').textContent).toContain(
      DICTIONARIES.en.myDeliveries.cancelled.split('.')[0],
    );
    expect(pressesOf(5)).toHaveLength(0);
    // Every press is ActionButton's, at the one size that stands at least 36 px.
    for (let index = 0; index < 6; index += 1) {
      for (const press of pressesOf(index)) expect(press.getAttribute('data-size')).toBe('sm');
    }
  });

  it('the list page draws its acts, table, status column, filter bar, empty, loading and failed, and a card a row at the phone width', () => {
    const entry = ENTRIES.find((each) => each.name === 'The list page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    drawn(entry);
    // 1. A list: the acts beside the title, the add the main, the kind's records in a table.
    const list = barIn('A list');
    expect(list.getByRole('heading', { name: 'Customers' }).textContent).toBe('Customers');
    const acts = list.getAllByRole('link');
    expect(acts.slice(0, 2).map((link) => link.textContent)).toEqual([
      'Import from Excel',
      'Add customer',
    ]);
    expect(acts[1].getAttribute('data-variant')).toBe('filled');
    expect(list.getAllByRole('row')).toHaveLength(4);
    expect(list.getByRole('columnheader', { name: 'Name' })).toBeDefined();
    expect(list.getByRole('columnheader', { name: 'Phone' })).toBeDefined();
    // 2. Filtered, with a status: the filter bar over a table whose last column is the chip.
    const filtered = barIn('Filtered, with a status');
    expect(filtered.getByRole('textbox', { name: 'Search' })).toBeDefined();
    expect(filtered.getByRole('combobox', { name: 'Status' })).toBeDefined();
    const rows = filtered.getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getAllByRole('cell').at(-1)!.textContent).toBe(
      DICTIONARIES.en.staff.chipActive,
    );
    // 3. Empty: said by the page state, with its add.
    const empty = barIn('Empty');
    expect(empty.getByRole('status').textContent).toContain('No customers found');
    expect(empty.getAllByRole('link', { name: 'Add customer' })).toHaveLength(1);
    expect(empty.queryByRole('table')).toBeNull();
    // 4. Loading, 5. failed: the body is the state.
    const loading = barIn('Loading');
    expect(loading.getByLabelText('Loading...')).toBeDefined();
    expect(loading.queryByRole('table')).toBeNull();
    const failed = barIn('Failed');
    expect(failed.getByRole('alert').textContent).toContain('Unable to load page');
    expect(failed.getByRole('button', { name: 'Try again' })).toBeDefined();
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
    // The sample is drawn as the staff list draws it: the root may switch every person, the one who left included.
    expect(table.getAllByRole('switch')).toHaveLength(3);
    const tablet = framed('Staff, rows', 'rows', 'Staff, rows, at the tablet’s width');
    expect(tablet.queryByRole('table')).toBeNull();
    expect(tablet.getAllByTestId('record')).toHaveLength(3);
    const quick = framed(
      'Staff, quick view open',
      'wide',
      'Staff, quick view open, at the PC’s width',
    );
    const sheet = quick.getByRole('dialog', { name: SAMPLES.vi.person });
    // a working person is drawn with no status tag, as the app's quick view draws it: only a locked one carries it
    expect(within(sheet).queryByText(en.staff.chipActive)).toBeNull();
    const phone = framed('At the phone', 'phone', 'At the phone, at the phone’s width');
    expect(phone.queryByRole('table')).toBeNull();
    // the phone's parts: one title row with its search and add, the chips (the status the last), the groups
    expect(phone.getByRole('heading', { level: 2, name: en.staff.title })).toBeDefined();
    expect(phone.getByRole('textbox', { name: en.staff.search })).toBeDefined();
    expect(phone.getByRole('link', { name: en.staff.add })).toBeDefined();
    expect(phone.queryByRole('radiogroup', { name: en.staff.status })).toBeNull();
    expect(
      phone.getByRole('button', { name: new RegExp(`^${en.staff.filterButton}`) }),
    ).toBeDefined();
    expect(phone.queryByRole('group', { name: en.staff.filters })).toBeNull();
    expect(phone.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    expect(phone.queryByText(/0901 234 567/)).toBeNull();
    expect(phone.getByRole('button', { name: SAMPLES.vi.person })).toBeDefined();
    // the search box types, and the drawer opens, holds a draft and applies it
    fireEvent.change(phone.getByRole('textbox', { name: en.staff.search }), {
      target: { value: 'an' },
    });
    expect(phone.getByRole<HTMLInputElement>('textbox').value).toBe('an');
    fireEvent.click(phone.getByRole('button', { name: new RegExp(`^${en.staff.filterButton}`) }));
    const drawer = within(phone.getByRole('dialog', { name: en.staff.filterDrawerTitle }));
    fireEvent.click(drawer.getAllByRole('radio')[1]);
    fireEvent.click(drawer.getByRole('button', { name: /^Show/ }));
  });

  it('the form page draws blocks of fields, a field’s refusal on the field and a whole form’s above, one main at the foot, the made state', () => {
    hideByWidthNow();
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

  it('the day sheet draws a panel a driver and a part of the day, totals at the right, the cash field and the close’s ask', () => {
    const entry = ENTRIES.find((each) => each.name === 'The day sheet')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    // 1. The day's drivers: the day in its field, a titled panel a driver, no close asked.
    const drivers = figure('The day’s drivers');
    expect(drivers.getByLabelText(DICTIONARIES.en.orders.sendDay).textContent).toBe('23/11/2026');
    expect(
      drivers.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([SAMPLES.vi.people[0].name, SAMPLES.vi.people[1].name]);
    expect(drivers.getByText('Reconciliation open')).toBeDefined();
    expect(drivers.getByText('Reconciled · Exact, no difference')).toBeDefined();
    expect(drivers.getAllByRole('link', { name: /^Reconcile driver: / })).toHaveLength(2);
    expect(drivers.queryByRole('button', { name: 'Finalize day' })).toBeNull();
    // 2. One driver's day: a panel a part, the total at the right, the cash field, the close asked once.
    const one = figure('One driver’s day');
    expect(one.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(
      ['Delivered orders', 'Pending delivery', 'Actual cash received', 'Close and finalize day'],
    );
    const total = one.getByText('Total to collect').closest('tr')!;
    const cells = total.querySelectorAll('td');
    expect(cells[2].getAttribute('style') ?? '').toContain('right');
    expect(cells[2].textContent).toBe('480,000 VND');
    expect(
      one.getByRole('textbox', { name: /Cash the driver remitted/ }).hasAttribute('readonly'),
    ).toBe(true);
    expect(one.getAllByText(/^Finalize reconciliation for /)).toHaveLength(1);
    const main = one.getByRole('button', { name: 'Finalize day' });
    expect(main.getAttribute('data-variant')).toBe('filled');
    expect(one.getByRole('button', { name: 'Keep open' })).toBeDefined();
    // 3. Closed: what it closed with, no ask and no cash field.
    const closed = figure('Closed');
    expect(closed.getByRole('status').textContent).toContain('Reconciliation finalized');
    expect(closed.getByRole('heading', { level: 3, name: 'Reconciled & closed' })).toBeDefined();
    expect(closed.queryByRole('button')).toBeNull();
    expect(closed.queryByRole('textbox', { name: /Cash the driver remitted/ })).toBeNull();
  });

  it('the import page draws choose, the preview with each row’s result by meaning, and done, one main each', () => {
    const entry = ENTRIES.find((each) => each.name === 'The import page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    const mains = (name: string) =>
      [...part().getByRole('figure', { name }).querySelectorAll('[data-variant="filled"]')].map(
        (one) => one.textContent,
      );
    // 1. Choose: the file field, the template, one main to read the file.
    const choose = figure('Choose');
    // the box a person presses, and the file input behind it, which carries the same name
    expect(choose.getAllByLabelText('Excel file').map((one) => one.getAttribute('type'))).toContain(
      'file',
    );
    expect(choose.getByRole('button', { name: 'Download template' })).toBeDefined();
    expect(mains('Choose')).toEqual(['Read file']);
    expect(choose.queryByRole('table')).toBeNull();
    // 2. The preview: the count of what will be added, each row's result in its meaning's tone.
    const preview = figure('The preview');
    expect(preview.getByText('2 rows ready, 1 with errors.')).toBeDefined();
    const ready = preview.getAllByText('Ready to import');
    expect(ready).toHaveLength(2);
    for (const one of ready)
      expect(one.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.success}-`);
    const refused = preview.getByText(`Department “${SAMPLES.vi.departmentValue}” doesn't exist.`);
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

  it('the menu page draws its rows in groups of plain rows, sign-out last, at the phone width', () => {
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
      const all = [...body.querySelectorAll('a[href], button')];
      return {
        body,
        panels: [...new Set(all.map((row) => row.parentElement!))],
        rows: all.map((row) => ({
          words: row.textContent,
          href: row.getAttribute('href'),
          arrow: row.querySelector('svg.tabler-icon-chevron-right') !== null,
        })),
      };
    };
    // 1. The company's More: the pages first, then the link and sign-out last, in three groups: the pages, the own profile, sign-out.
    const more = rowsOf('The company’s More');
    expect(within(more.body).getByRole('heading', { level: 2, name: 'More' })).toBeDefined();
    expect(more.panels).toHaveLength(3);
    expect(more.rows).toEqual([
      { words: 'Customers', href: '/customers', arrow: true },
      { words: 'Products', href: '/products', arrow: true },
      { words: 'My profile', href: '/me', arrow: true },
      { words: 'Sign out', href: null, arrow: false },
    ]);
    expect(more.panels[2].lastElementChild!.textContent).toContain('Sign out');
    // 2. No other pages: the own profile, then sign-out.
    const bare = rowsOf('No other pages');
    expect(bare.panels).toHaveLength(2);
    expect(bare.rows.map((row) => row.words)).toEqual(['My profile', 'Sign out']);
  });

  it('the confirm page draws the warning first, red only on a delete, the made value with its copy button', () => {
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
    const press = erase.getByRole('button', { name: 'Delete client' });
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
    expect(
      change.getByText(/The root account is signed out of every device at once/),
    ).toBeDefined();
    expect(change.getByRole('textbox', { name: /Type client code to confirm/ })).toBeDefined();
    const update = change.getByRole('button', { name: 'Set password' });
    expect(update.getAttribute('style') ?? '').not.toContain(`--mantine-color-${TONES.danger}-`);
    expect(reds('A change')).toEqual(['Set password']);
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
      'The eleven sections',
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
    // Save is a sample's: it sends nothing and leaves the page where it is.
    fireEvent.click(first.getByRole('button', { name: DICTIONARIES.en.settings.save }));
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
    // The eleven sections: a tick row each, one off and just changed; pressing a row ticks it.
    const sections = figure('The eleven sections');
    expect(sections.getAllByRole('checkbox')).toHaveLength(11);
    const flow = sections.getByRole<HTMLInputElement>('checkbox', {
      name: DICTIONARIES.en.settings.group.flow.name,
    });
    expect(flow.checked).toBe(false);
    fireEvent.click(flow);
    expect(flow.checked).toBe(true);
    // Save is a sample's: it sends nothing.
    fireEvent.click(sections.getByRole('button', { name: DICTIONARIES.en.settings.save }));
  });

  it('the settings page draws its fields and choices in four titled blocks beside a preview, saved, and a refusal as a message', async () => {
    const settings = DICTIONARIES.en.settings;
    const entry = ENTRIES.find((each) => each.name === 'The settings page')!;
    expect(entry.kind).toBe(KIND_OF_PAGE);
    expect(entry.states.map((state) => state.name)).toEqual([
      'The landing',
      'The console’s company page',
      'The landing, three open',
      'The landing, eleven open',
      'The basics',
      'Saved',
      'On a phone',
      'On a phone, saved',
      'Refused',
      'A formatted name',
      'A colour of its own',
      'The prices, required',
      'The prices, optional and edited',
      'The stock, on',
      'The stock, off and edited',
      'Reconciling, on',
      'Reconciling, off and edited',
      'The prices question',
      'The customers’ own fields',
      'The products’ own fields',
    ]);
    drawn(entry);
    const figure = (name: string) => within(part().getByRole('figure', { name }));
    // 0. The landing: a row a section open, the one with an unsaved change marked; four or three open as one group of rows, ten as the four groups under their labels.
    const landing = figure('The landing');
    expect(inSample(landing.getAllByRole('link'))).toHaveLength(4);
    expect(landing.getAllByText(settings.unsaved)).toHaveLength(1);
    expect(landing.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    // The console's company page: three blocks, the eleven sections under their four groups with "Root" on the seven the root may set.
    const company = figure('The console’s company page');
    expect(
      company.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      DICTIONARIES.en.operator.sectionBrand,
      DICTIONARIES.en.operator.sectionOperator,
      DICTIONARIES.en.operator.sectionDanger,
    ]);
    expect(
      company.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent),
    ).toEqual([
      settings.groupsCompany,
      settings.groupsPeople,
      settings.groupsOrders,
      settings.groupsProducts,
      DICTIONARIES.en.operator.sectionSignIn,
      DICTIONARIES.en.operator.sectionStorage,
    ]);
    expect(company.getAllByText(settings.rootTag)).toHaveLength(7);
    const three = figure('The landing, three open');
    expect(inSample(three.getAllByRole('link'))).toHaveLength(3);
    const eleven = figure('The landing, eleven open');
    expect(inSample(eleven.getAllByRole('link'))).toHaveLength(11);
    expect(
      eleven.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      settings.groupsCompany,
      settings.groupsPeople,
      settings.groupsOrders,
      settings.groupsProducts,
    ]);
    // a colour of the company's own: none of the six checked, its tag beside the heading
    const own = figure('A colour of its own');
    expect(
      own.getAllByRole('radio').filter((radio) => (radio as HTMLInputElement).checked),
    ).toHaveLength(0);
    expect(own.getByText('Custom color').textContent).toBe('Custom color #2f7d6d');
    // pressing a palette picks it: the tag goes and that palette is checked
    await user.click(own.getAllByRole('radio')[0]);
    expect(own.queryByText('Custom color')).toBeNull();
    expect((own.getAllByRole('radio')[0] as HTMLInputElement).checked).toBe(true);
    // the prices' page: its one switch, on, and off with its change marked
    const required = figure('The prices, required');
    expect(required.getByRole<HTMLInputElement>('switch').checked).toBe(true);
    expect(required.queryByText(settings.edited)).toBeNull();
    const optional = figure('The prices, optional and edited');
    expect(optional.getByRole<HTMLInputElement>('switch').checked).toBe(false);
    expect(optional.getByText(settings.edited)).toBeDefined();
    await user.click(optional.getByRole('switch'));
    expect(optional.getByRole<HTMLInputElement>('switch').checked).toBe(true);
    // the stock's page: the same one switch, on, and off with its change marked
    const kept = figure('The stock, on');
    expect(kept.getByRole<HTMLInputElement>('switch').checked).toBe(true);
    expect(kept.queryByText(settings.edited)).toBeNull();
    const unkept = figure('The stock, off and edited');
    expect(unkept.getByRole<HTMLInputElement>('switch').checked).toBe(false);
    expect(unkept.getByText(settings.edited)).toBeDefined();
    await user.click(unkept.getByRole('switch'));
    expect(unkept.getByRole<HTMLInputElement>('switch').checked).toBe(true);
    // reconciling's page: the same one switch
    const reconciled = figure('Reconciling, on');
    expect(reconciled.getByRole<HTMLInputElement>('switch').checked).toBe(true);
    const unreconciled = figure('Reconciling, off and edited');
    expect(unreconciled.getByRole<HTMLInputElement>('switch').checked).toBe(false);
    await user.click(unreconciled.getByRole('switch'));
    expect(unreconciled.getByRole<HTMLInputElement>('switch').checked).toBe(true);
    // the prices question: opened by a press, answered (kept at once) and closed by "Cancel"
    const asking = figure('The prices question');
    const ask = settings.prices;
    await user.click(asking.getByRole('button', { name: ask.askTitle }));
    const question = within(screen.getByRole('dialog', { name: ask.askTitle }));
    await user.click(question.getByRole('radio', { name: ask.askYes }));
    await user.click(question.getByRole('button', { name: ask.askContinue }));
    await user.click(question.getByRole('button', { name: DICTIONARIES.en.parts.cancel }));
    expect(screen.queryByRole('dialog', { name: ask.askTitle })).toBeNull();
    // 1. The basics: four titled blocks in order and a preview, one main, no message.
    const basics = figure('The basics');
    expect(
      basics.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual([
      'Name and description',
      'Formatted name (advanced)',
      'Images',
      'Color and layout',
      'Languages',
      'Preview',
    ]);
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

  it('BrandPreview draws a coloured header, a white one and a card with no logo, hidden from a reader', () => {
    const entry = ENTRIES.find((each) => each.name === 'BrandPreview')!;
    expect(entry.group).toBe('Pages');
    expect(entry.states.map((state) => state.name)).toEqual([
      'A coloured header',
      'A white header',
      'A card with no logo',
      'A formatted name',
      'A logo for the coloured header',
      'Two mark letters',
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
    expect(noLogo.querySelector('[data-preview="card"] img')?.getAttribute('src')).toMatch(
      /^data:image\/svg\+xml;base64,/,
    );
    for (const each of figures) {
      expect(within(each).queryAllByRole('heading')).toEqual([]);
    }
  });

  it('IconPreview draws an uploaded icon, the drawn one and a long name, hidden from a reader', () => {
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
      SAMPLES.vi.shopDescription,
    );
    for (const each of [uploaded, drawnOne, long])
      for (const which of ['tab', 'home']) {
        const shown = each.querySelector(`[data-preview="${which}"]`)!;
        expect(shown.getAttribute('aria-hidden')).toBe('true');
        expect(shown.hasAttribute('inert')).toBe(true);
      }
  });

  it('the settings page’s sample takes and removes each icon, and keeps nothing', async () => {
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
      await user.click(basics.getByRole('button', { name: remove }));
      expect(basics.queryByRole('button', { name: remove })).toBeNull();
      await user.upload(inputs[at], picture);
      expect(basics.getByRole('button', { name: remove })).toBeDefined();
    }
  });

  it('Panel’s new take, the address its block opens, is a content in its contract and drawn on its entry', () => {
    const panel = GUIDELINE.contracts.find((contract) => contract.part === 'Panel')!;
    expect(panel.takes.find(({ prop }) => prop === 'to')?.is).toBe('content');
    expect(ENTRIES.find((entry) => entry.name === 'Panel')!.props).toContain('to?: string');

    open(`${BASE}/organisms/panel`);

    const takes = about().getByRole('heading', { level: 3, name: 'Takes from a screen' });
    expect(within(takes.closest('section')!).getByText('to')).toBeDefined();
  });

  it('Fields draws a file field, with its hint, its error and read-only', () => {
    expect(ENTRIES.find((entry) => entry.name === 'Fields')!.props).toContain('FileInput');
    open(`${BASE}/foundations/fields`);

    const file = part().getByRole('figure', { name: 'File' });
    const inputs = file.querySelectorAll('input[type="file"]');
    expect(inputs).toHaveLength(3);
    expect([...inputs].map((input) => input.getAttribute('aria-label'))).toEqual(
      Array<string>(3).fill(DICTIONARIES.vi.import.file),
    );
    expect(file.querySelectorAll('button[disabled]')).toHaveLength(1);
    expect(file.querySelectorAll('[data-error]').length).toBeGreaterThan(0);
  });

  it('Fields draws a colour field, with its hint, its error and read-only', () => {
    expect(ENTRIES.find((entry) => entry.name === 'Fields')!.props).toContain('ColorInput');
    open(`${BASE}/foundations/fields`);

    const colour = part().getByRole('figure', { name: 'Colour' });
    const inputs = colour.querySelectorAll('input.mantine-ColorInput-input');
    expect(inputs).toHaveLength(3);
    expect(colour.querySelectorAll('[readonly]')).toHaveLength(1);
    expect(colour.querySelectorAll('[data-error]').length).toBeGreaterThan(0);
  });

  it('the gallery draws the company’s name plain, formatted, on the coloured header and with nothing left', () => {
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

  it('BrandBand, BrandPreview and the settings page each draw a formatted name', async () => {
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
      'Two mark letters',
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
      'The console’s company page',
      'The landing, three open',
      'The landing, eleven open',
      'The basics',
      'Saved',
      'On a phone',
      'On a phone, saved',
      'Refused',
      'A formatted name',
      'A colour of its own',
      'The prices, required',
      'The prices, optional and edited',
      'The stock, on',
      'The stock, off and edited',
      'Reconciling, on',
      'Reconciling, off and edited',
      'The prices question',
      'The customers’ own fields',
      'The products’ own fields',
    ]);
    const page = part().getByRole('figure', { name: 'A formatted name' });
    // the formatted name sits under the advanced fold
    await user.click(
      within(page).getByRole('button', { name: DICTIONARIES.vi.settings.formattedNameAdvanced }),
    );
    const typed = await within(page).findByRole<HTMLTextAreaElement>('textbox', {
      name: DICTIONARIES.vi.settings.formattedName,
    });
    expect(typed.value).toContain('<b>');
    await user.type(
      within(page).getByRole('textbox', { name: DICTIONARIES.vi.settings.name }),
      'X',
    );
    expect(page.querySelector('[data-preview="card"]')?.textContent).toContain(
      `${SAMPLES.vi.shop}X`,
    );
    expect(page.querySelector('[data-preview="header"] [aria-hidden="true"] b')).not.toBeNull();
  });

  it('IdentityFields draws the name, the formatted name with its hint and preview, and the description, and typing redraws the preview', async () => {
    const entry = ENTRIES.find((each) => each.name === 'IdentityFields')!;
    expect(entry.group).toBe('Pages');
    open(`${BASE}/pages/identity-fields`);

    expect(stateNames()).toEqual(['Empty', 'A formatted name']);
    const words = DICTIONARIES.vi.settings;
    const empty = part().getByRole('figure', { name: 'Empty' });
    expect(within(empty).getByRole('textbox', { name: words.name })).toBeDefined();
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

  it('HeaderLogo draws each of the header’s four cases on a coloured and a white ground', () => {
    const entry = ENTRIES.find((each) => each.name === 'HeaderLogo')!;
    expect(entry.group).toBe('Atoms');
    expect(entry.props).toBe(
      'logo?: string · logoOnColour?: string · drawn?: { logo: string · onColour: string } · white: boolean',
    );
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
    const drawn = (state: string, on: 'coloured' | 'white') =>
      src(state, on)?.startsWith('data:image/svg+xml;base64,') === true;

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
    expect(drawn('Only the coloured header’s', 'white')).toBe(true);
    expect(drawn('None', 'coloured')).toBe(true);
    expect(drawn('None', 'white')).toBe(true);
    expect(drawn('Both set', 'coloured')).toBe(false);
  });

  it('PictureField draws a picture with its choose and remove, none, a refusal and a saved message, and the sample follows each press', async () => {
    const entry = ENTRIES.find((each) => each.name === 'PictureField')!;
    expect(entry.group).toBe('Pages');
    open(`${BASE}/pages/picture-field`);

    expect(stateNames()).toEqual(['With a picture', 'None', 'Refused', 'Saved']);
    const words = DICTIONARIES.vi.settings;
    const at = (name: string) => part().getByRole('figure', { name });
    const withOne = within(at('With a picture'));
    expect(withOne.getByText(words.logoOnColour)).toBeDefined();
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

  it('BrandPreview draws the logo for the coloured header in its header and the logo alone on its card; the settings page’s two fields draw both', async () => {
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
    const headerPicture = () => page.querySelector('[data-preview="header"] img')!;
    await user.click(within(page).getByRole('button', { name: words.logoOnColourRemove }));
    expect(headerPicture().getAttribute('src')).not.toBe(PICTURE_ON_COLOUR);
    await user.upload(
      page.querySelectorAll<HTMLInputElement>('input[type="file"]')[1],
      new File(['x'], 'mark.png', { type: 'image/png' }),
    );
    expect(headerPicture().getAttribute('src')).toBe(PICTURE_ON_COLOUR);
    await user.click(within(page).getByRole('button', { name: words.logoRemove }));
    // with no logo the card wears the drawn one; a chosen logo takes its place
    const cardPicture = () => page.querySelector('[data-preview="card"] img')?.getAttribute('src');
    expect(cardPicture()).toMatch(/^data:image\/svg\+xml;base64,/);
    await user.upload(
      page.querySelectorAll<HTMLInputElement>('input[type="file"]')[0],
      new File(['x'], 'mark.png', { type: 'image/png' }),
    );
    expect(page.querySelectorAll('[data-preview="card"] img')).toHaveLength(1);
    expect(cardPicture()).not.toMatch(/^data:image\/svg\+xml;base64,/);
  });

  it('the tick group, the openable row and the row list answer a press in their plates, as a screen’s would', async () => {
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
    // a row with a tick shows its words and ticks without opening
    const ticked = plate('With a tick');
    const box = ticked.getByRole<HTMLInputElement>('checkbox', {
      name: `${dictionary.ownInList}: ${shop}`,
    });
    expect(ticked.getByText(dictionary.ownInList)).toBeDefined();
    expect(box.checked).toBe(true);
    await user.click(box);
    expect(box.checked).toBe(false);
    expect(ticked.queryByRole('group')).toBeNull();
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
    await user.click(pencil);
    expect(pencil.getAttribute('aria-expanded')).toBe('true');
    // Add closes the open row
    await user.click(full.getByRole('button', { name: dictionary.add }));
    expect(pencil.getAttribute('aria-expanded')).toBe('false');
    // a fixed list holds one row that opens, and offers no add
    const fixed = plate('Fixed');
    expect(fixed.getAllByRole('button', { name: /^Edit|^Sửa/ })).toHaveLength(1);
    expect(fixed.queryByRole('button', { name: dictionary.add })).toBeNull();
  });

  it('the avatar and the group’s note draw each state, at both places, in the picked language', () => {
    const plate = (name: string) => within(part().getByRole('figure', { name }));
    open(`${BASE}/atoms/person-avatar`);
    expect(stateNames()).toEqual([
      'A photo',
      'A department',
      'No department',
      'Locked',
      'One letter',
      'A name of one word',
      'Not named yet',
      'A camera',
      'On a phone',
    ]);
    const photo = plate('A photo');
    expect(photo.getAllByRole('img', { hidden: true })).toHaveLength(3);
    expect(photo.queryByRole('button')).toBeNull();
    // Each department's avatar stands beside its words; none is a dashed ring, a locked one a padlock, at each place.
    expect(plate('A department').getAllByText('A')).toHaveLength(COLOUR_SLOTS);
    // The departments are named as a person names them, and each avatar and words pair is one of the colours, no two alike.
    const departments = plate('A department')
      .getAllByText(/^[A-ZÀ-Ỹ][\p{L} ]+$/u)
      .filter((each) => !['A', 'A department', SAMPLES.vi.person].includes(each.textContent));
    expect(departments).toHaveLength(COLOUR_SLOTS);
    const slotOf = (style: string | null, from: string) =>
      Number(new RegExp(`${from} var\\(--credo-dept-(\\d)\\)`).exec(style ?? '')?.[1]);
    const badges = departments.map((each) => slotOf(each.getAttribute('style'), 'color:'));
    expect([...badges].sort()).toEqual(Array.from({ length: COLOUR_SLOTS }, (_, at) => at + 1));
    const avatars = [...plate('A department').getAllByText('A')].map((each) =>
      slotOf(each.closest('.mantine-Avatar-root')!.getAttribute('style'), '--avatar-bg:'),
    );
    expect(avatars).toEqual(badges);
    expect(plate('No department').getAllByText('A')).toHaveLength(3);
    expect(
      part().getByRole('figure', { name: 'Locked' }).querySelectorAll('svg.tabler-icon-lock'),
    ).toHaveLength(3);
    expect(plate('One letter').getAllByText('A')).toHaveLength(3);
    expect(plate('A name of one word').getAllByText('N')).toHaveLength(3);
    // A person not named yet has the person icon where the letter would be, at each place.
    expect(
      part()
        .getByRole('figure', { name: 'Not named yet' })
        .querySelectorAll('svg.tabler-icon-user'),
    ).toHaveLength(3);
    // The camera is drawn on the page's avatar alone, named for what it does.
    expect(
      plate('A camera').getAllByRole('button', { name: DICTIONARIES.vi.person.photoChange }),
    ).toHaveLength(1);
    cleanup();

    open(`${BASE}/molecules/photo-preview`);
    expect(stateNames()).toEqual(['A photo', 'Letters']);
    expect(plate('A photo').getAllByRole('img', { hidden: true })).toHaveLength(2);
    expect(plate('Letters').getAllByText('A')).toHaveLength(2);
    expect(plate('Letters').getByText(DICTIONARIES.vi.person.photoLarge)).toBeDefined();
    cleanup();

    open(`${BASE}/atoms/fold`);
    expect(stateNames()).toEqual([
      'Closed',
      'Open',
      'One fact, open',
      'A number and its call',
      'A row of a list',
      'Nothing held',
      'Held open',
      'In red',
    ]);
    const folded = plate('Closed');
    expect(folded.queryByRole('textbox', { name: DICTIONARIES.vi.addPerson.note })).toBeNull();
    fireEvent.click(
      folded.getByRole('button', { name: new RegExp(DICTIONARIES.vi.addPerson.more) }),
    );
    expect(folded.getByLabelText(DICTIONARIES.vi.addPerson.note)).toBeDefined();
    expect(plate('Open').getByLabelText(DICTIONARIES.vi.addPerson.note)).toBeDefined();
    // an open row of one fact says it once: the grey line is left out, the fact stays inside
    const once = plate('One fact, open');
    expect(once.getAllByText(SAMPLES.vi.shopAddress)).toHaveLength(1);
    expect(
      once
        .getByRole('button', { name: DICTIONARIES.vi.lists.customers.address })
        .getAttribute('aria-describedby'),
    ).toBeNull();
    // a folded number has its call beside it, outside the press
    const called = plate('A number and its call');
    const call = called.getByRole('link', { name: DICTIONARIES.vi.staff.call });
    expect(call.getAttribute('href')).toContain('tel:');
    expect(
      called
        .getByRole('button', { name: new RegExp(`^${DICTIONARIES.vi.person.contacts}`) })
        .contains(call),
    ).toBe(false);
    const row = plate('A row of a list').getByRole('button', {
      name: new RegExp(`^${DICTIONARIES.vi.person.contacts}`),
    });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(plate('Nothing held').getByText(DICTIONARIES.vi.person.nothingYet).style.fontStyle).toBe(
      'italic',
    );
    expect(plate('Held open').queryByRole('button')).toBeNull();
    expect(
      plate('Held open').getByRole('heading', { name: DICTIONARIES.vi.person.contacts }),
    ).toBeDefined();
    expect(
      plate('In red').getByRole('button', {
        name: new RegExp(`^${DICTIONARIES.vi.parts.dangerZone}`),
      }),
    ).toBeDefined();
    cleanup();

    open(`${BASE}/organisms/page-state`);
    expect(inSample(plate('Empty').queryAllByRole('link'))).toHaveLength(0);
    expect(inSample(plate('Forbidden').queryAllByRole('link'))).toHaveLength(0);
    cleanup();

    open(`${BASE}/molecules/tick-group`);
    expect(stateNames()).toEqual(['All ticked', 'Some ticked', 'None ticked']);
  });

  it('the tick list answers a press in its plates: a tick changes', async () => {
    open(`${BASE}/atoms/tick-list`);
    const plain = within(part().getAllByRole('figure')[0]);
    const box = plain.getAllByRole<HTMLInputElement>('checkbox')[1];
    const was = box.checked;
    await user.click(box);
    expect(box.checked).toBe(!was);
  });

  describe('the search box over the side list', () => {
    const pagesOf = (word: string) =>
      ENTRIES.filter((each) =>
        [each.name, each.kind ?? '', each.description, ...each.states.map(({ name }) => name)]
          .join('\n')
          .toLowerCase()
          .includes(word),
      );

    it('keeps the parts that hold the typed words, counts what is kept, and says when nothing matches', async () => {
      open(`${BASE}/atoms/field-label`);
      const box = () => list().getByRole('textbox', { name: 'Search the parts' });
      const total = list().getAllByRole('link').length;

      // A fold the person closed, not the open part's own: that one never folds shut.
      await user.click(list().getByRole('button', { name: 'Molecules' }));
      await user.type(box(), 'PassKey');
      const kept = pagesOf('passkey');
      expect(kept.length).toBeGreaterThan(0);
      expect(kept.length).toBeLessThan(total);
      // Every match shows, whatever the folds, and only the matches: those that hold the word in
      // their name, description or states, and any part whose use lines, props or contract hold it.
      const shown = list()
        .getAllByRole('link')
        .map((each) => each.textContent);
      for (const each of kept) expect(shown).toContain(each.name);
      expect(shown.length).toBeLessThan(total);
      for (const group of new Set(
        ENTRIES.filter((each) => shown.includes(each.name)).map((each) => each.group),
      )) {
        const heading = within(list().getByRole('region', { name: group }));
        expect(heading.getByText(String(heading.getAllByRole('link').length))).toBeDefined();
      }
      expect(list().queryByRole('region', { name: 'Atoms' })).toBeNull();

      await user.clear(box());
      await user.type(box(), 'passkey nonesuch');
      expect(list().queryAllByRole('link')).toHaveLength(0);
      expect(list().getByRole('status').textContent).toContain('No part matches');

      // An empty box gives today's list, the folds as they were.
      await user.clear(box());
      expect(list().queryByRole('status')).toBeNull();
      expect(list().getByRole('button', { name: 'Molecules' }).getAttribute('aria-expanded')).toBe(
        'false',
      );
      expect(list().getByRole('link', { name: 'DoorCard' })).toBeDefined();
    });

    it('brings the open part’s link into the list’s view where the browser can', () => {
      const scrolled = vi.fn();
      // jsdom has no scrollIntoView: a stand-in is set for this one open, then taken away.
      Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        value(this: Element, arg: unknown) {
          if (this.getAttribute('aria-current') === 'page') scrolled(this.textContent, arg);
        },
      });
      try {
        open(`${BASE}/organisms/door-card`);
      } finally {
        Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
      }

      expect(scrolled).toHaveBeenCalledWith('DoorCard', { block: 'nearest' });
    });
  });
});

describe('the card of a record named by its number', () => {
  it('draws an order’s title with its chip beside it and the customer as its line, no code face, no pencil', () => {
    const entry = ENTRIES.find((one) => one.name === 'PageHeader')!;
    const state = entry.states.find(
      (one) => one.name === 'A record named by its number, on a phone',
    )!;
    expect('phone' in state && state.phone).toBe(true);
    render(
      <MemoryRouter>
        <CredoMantine colour={CREDO_COLOUR} test>
          <Part entry={{ ...entry, states: [state] }} language="vi" colour={CREDO_COLOUR} test />
        </CredoMantine>
      </MemoryRouter>,
    );
    const frame = screen.getByTitle<HTMLIFrameElement>(
      'A record named by its number, on a phone, at the phone’s width',
    );
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    const onPhone = within(frame.contentDocument!.body);

    const title = onPhone.getByRole('heading', {
      name: DICTIONARIES.vi.orders.orderTitle.replace('{{number}}', 'DH-261216-015'),
    });
    expect(frame.contentDocument!.querySelector('[data-status="draft"]')!.parentElement).toBe(
      title.parentElement,
    );
    const line = onPhone.getByText(SAMPLES.vi.shop);
    expect(line.textContent).toBe(SAMPLES.vi.shop);
    expect(line.querySelector('[style*="font-family"]')).toBeNull();
    expect(onPhone.getByRole('link', { name: DICTIONARIES.vi.nav.orders })).toBeDefined();
    expect(onPhone.queryByRole('button')).toBeNull();
  });
});

describe('the day sheet on a phone', () => {
  const { en } = DICTIONARIES;
  const phoneState = (name: string) => {
    const entry = ENTRIES.find((one) => one.name === 'The day sheet')!;
    const state = entry.states.find((one) => one.name === name)!;
    expect('phone' in state && state.phone).toBe(true);
    render(
      <MemoryRouter>
        <CredoMantine colour={CREDO_COLOUR} test>
          <Part entry={{ ...entry, states: [state] }} language="en" colour={CREDO_COLOUR} test />
        </CredoMantine>
      </MemoryRouter>,
    );
    const frame = screen.getByTitle<HTMLIFrameElement>(`${name}, at the phone’s width`);
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    return within(frame.contentDocument!.body);
  };

  it('draws one driver’s day from the page’s parts: the card’s head, the delivered and the waiting folded with their lines, the cash and the close open with no head', () => {
    const onPhone = phoneState('One driver’s day on a phone');

    expect(onPhone.getByRole('heading', { level: 2, name: en.reconcile.open })).toBeDefined();
    expect(onPhone.getByRole('button', { name: en.dock.back })).toBeDefined();
    for (const name of [en.reconcile.deliveredTitle, en.reconcile.waitingTitle]) {
      expect(onPhone.getByRole('button', { name }).getAttribute('aria-expanded')).toBe('false');
    }
    expect(onPhone.getByText(en.orders.requestCount.replace('{{n}}', '1'))).toBeDefined();
    // the cash and the close are open, named by their box and their act, with no fold's press
    expect(onPhone.getByRole('textbox', { name: en.reconcile.cash })).toBeDefined();
    expect(onPhone.getByRole('button', { name: en.reconcile.closeConfirm })).toBeDefined();
    expect(onPhone.queryByRole('button', { name: en.reconcile.cashTitle })).toBeNull();
    expect(onPhone.queryByRole('heading', { level: 3, name: en.reconcile.close })).toBeNull();
    expect(onPhone.queryByRole('table')).toBeNull();
    // a fold opens to the rows with their sum
    fireEvent.click(onPhone.getByRole('button', { name: en.reconcile.deliveredTitle }));
    expect(onPhone.getByText(new RegExp(`^${en.reconcile.toCollect} `))).toBeDefined();
  });

  it('draws the closed day’s figures as fields, with no table', () => {
    const onPhone = phoneState('Closed, on a phone');

    expect(
      onPhone.getByRole('heading', { level: 3, name: en.reconcile.closedTitle }),
    ).toBeDefined();
    for (const label of [
      en.reconcile.toCollect,
      en.reconcile.handedIn,
      en.reconcile.difference,
      en.reconcile.closedBy,
    ]) {
      expect(onPhone.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(onPhone.queryByRole('table')).toBeNull();
  });
});

describe('the delivery request on a phone', () => {
  const stateOf = (name: string, which: string) => {
    const entry = ENTRIES.find((one) => one.name === name)!;
    const state = entry.states.find((one) => one.name === which)!;
    expect('phone' in state && state.phone).toBe(true);
    render(
      <MemoryRouter>
        <CredoMantine colour={CREDO_COLOUR} test>
          <Part entry={{ ...entry, states: [state] }} language="vi" colour={CREDO_COLOUR} test />
        </CredoMantine>
      </MemoryRouter>,
    );
    const frame = screen.getByTitle<HTMLIFrameElement>(`${which}, at the phone’s width`);
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    return within(frame.contentDocument!.body);
  };
  const words = DICTIONARIES.vi;

  it('draws the office’s request as a card and a register: its title whole over the day, the call, the driver and the order open, the customer and the goods folded, the cancel the red row', () => {
    const onPhone = stateOf('The record page', 'A delivery request on a phone');
    expect(
      onPhone.getByRole('heading', {
        name: words.orders.requestTitle.replace('{{number}}', 'GH-261216-001'),
      }),
    ).toBeDefined();
    expect(onPhone.getByRole('link', { name: words.reconcile.back })).toBeDefined();
    expect(onPhone.getByRole('link', { name: words.staff.call }).getAttribute('href')).toMatch(
      /^tel:/,
    );
    expect(onPhone.getByRole('group', { name: words.orders.requestActs })).toBeDefined();
    // The driver as a field and the order it came from as one press, open with no fold of their own.
    expect(onPhone.getByText(words.orders.driver)).toBeDefined();
    expect(onPhone.getByRole('link', { name: new RegExp(words.orders.fromOrder) })).toBeDefined();
    expect(onPhone.queryByRole('button', { name: words.orders.driver })).toBeNull();
    // The customer and the goods are folds with their grey lines, closed.
    for (const title of [words.orders.customer, words.orders.lines]) {
      expect(onPhone.getByRole('button', { name: title }).getAttribute('aria-expanded')).toBe(
        'false',
      );
    }
    expect(onPhone.getByRole('button', { name: words.parts.dangerZone })).toBeDefined();
  });

  it('draws the driver’s request with nothing folded: the customer and the goods open under their titles, the main press full width', () => {
    const onPhone = stateOf('The phone page', 'One request');
    expect(onPhone.getByRole('button', { name: words.dock.back })).toBeDefined();
    for (const title of [words.orders.customer, words.orders.lines]) {
      expect(onPhone.getByRole('heading', { level: 3, name: title })).toBeDefined();
      expect(onPhone.queryByRole('button', { name: title })).toBeNull();
    }
    const main = onPhone.getByRole('button', { name: words.myDeliveries.deliver });
    expect(main.style.width).toBe('100%');
  });
});

describe('the draft on a phone and the goods being edited', () => {
  const stateOf = (which: string) => {
    const entry = ENTRIES.find((one) => one.name === 'The record page')!;
    const state = entry.states.find((one) => one.name === which)!;
    expect('phone' in state && state.phone).toBe(true);
    render(
      <MemoryRouter>
        <CredoMantine colour={CREDO_COLOUR} test>
          <Part entry={{ ...entry, states: [state] }} language="vi" colour={CREDO_COLOUR} test />
        </CredoMantine>
      </MemoryRouter>,
    );
    const frame = screen.getByTitle<HTMLIFrameElement>(`${which}, at the phone’s width`);
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    return within(frame.contentDocument!.body);
  };
  const words = DICTIONARIES.vi;

  it('join the record page’s states at its end, after the request’s, each at the phone’s width', () => {
    const entry = ENTRIES.find((one) => one.name === 'The record page')!;
    expect(entry.states.slice(-5, -3).map((state) => state.name)).toEqual([
      'A draft on a phone',
      'A draft being edited on a phone',
    ]);
    expect(entry.states.slice(-5, -3).every((state) => 'phone' in state && state.phone)).toBe(true);
  });

  it('end with the customer’s and the product’s page for whoever may delete, the first two from 768 and the third on a phone', () => {
    const entry = ENTRIES.find((one) => one.name === 'The record page')!;
    const last = entry.states.slice(-3);
    expect(last.map((state) => state.name)).toEqual([
      'A customer who may delete',
      'A product who may delete',
      'A product who may delete, on a phone',
    ]);
    expect(last.map((state) => 'pc' in state && state.pc)).toEqual([true, true, false]);
    expect(last.map((state) => 'phone' in state && state.phone)).toEqual([false, false, true]);
  });

  it('draws a customer being edited on a computer: boxes, the save bar at a change and its Undo reading the customer again', () => {
    const entry = ENTRIES.find((one) => one.name === 'The record page')!;
    const state = entry.states.find((one) => one.name === 'A customer being edited')!;
    expect('pc' in state && state.pc).toBe(true);
    render(
      <MemoryRouter>
        <CredoMantine colour={CREDO_COLOUR} test>
          <Part entry={{ ...entry, states: [state] }} language="en" colour={CREDO_COLOUR} test />
        </CredoMantine>
      </MemoryRouter>,
    );
    const frame = screen.getByTitle<HTMLIFrameElement>(
      'A customer being edited, at the PC’s width',
    );
    atWidth('wide');
    act(() => {
      fireEvent.load(frame);
    });
    const page = within(frame.contentDocument!.body);
    expect(page.getByRole('textbox', { name: DICTIONARIES.en.lists.columns.phone })).toBeDefined();
    expect(page.queryByTestId('save-bar')).toBeNull();
    fireEvent.change(page.getByRole('textbox', { name: DICTIONARIES.en.lists.columns.address }), {
      target: { value: 'Số 1' },
    });
    fireEvent.click(
      within(page.getByTestId('save-bar')).getByRole('button', {
        name: DICTIONARIES.en.settings.undo,
      }),
    );
    expect(page.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('draws a product being edited on a computer: boxes, the code a box of the form, the save bar at a change and its Undo reading the product again', () => {
    const entry = ENTRIES.find((one) => one.name === 'The record page')!;
    const state = entry.states.find((one) => one.name === 'A product being edited')!;
    expect('pc' in state && state.pc).toBe(true);
    render(
      <MemoryRouter>
        <CredoMantine colour={CREDO_COLOUR} test>
          <Part entry={{ ...entry, states: [state] }} language="en" colour={CREDO_COLOUR} test />
        </CredoMantine>
      </MemoryRouter>,
    );
    const frame = screen.getByTitle<HTMLIFrameElement>('A product being edited, at the PC’s width');
    atWidth('wide');
    act(() => {
      fireEvent.load(frame);
    });
    const page = within(frame.contentDocument!.body);
    expect(
      page.getByRole<HTMLInputElement>('textbox', {
        name: new RegExp(`^${DICTIONARIES.en.lists.columns.code}`),
      }).value,
    ).not.toBe('');
    expect(page.queryByTestId('save-bar')).toBeNull();
    fireEvent.change(page.getByRole('textbox', { name: DICTIONARIES.en.lists.columns.unit }), {
      target: { value: 'bao' },
    });
    fireEvent.click(
      within(page.getByTestId('save-bar')).getByRole('button', {
        name: DICTIONARIES.en.settings.undo,
      }),
    );
    expect(page.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('draws a product read by someone who may not change it as text, with no box, no hint and no pencil or save', () => {
    const entry = ENTRIES.find((one) => one.name === 'The record page')!;
    const state = entry.states.find(
      (one) => one.name === 'A product read by someone who may not change it',
    )!;
    expect('pc' in state && state.pc).toBe(true);
    const name = 'A product read by someone who may not change it';
    render(
      <MemoryRouter>
        <CredoMantine colour={CREDO_COLOUR} test>
          <Part entry={{ ...entry, states: [state] }} language="vi" colour={CREDO_COLOUR} test />
        </CredoMantine>
      </MemoryRouter>,
    );
    const frame = screen.getByTitle<HTMLIFrameElement>(`${name}, at the PC’s width`);
    atWidth('wide');
    act(() => {
      fireEvent.load(frame);
    });
    const page = within(frame.contentDocument!.body);
    expect(page.queryByRole('textbox')).toBeNull();
    expect(page.queryByRole('switch')).toBeNull();
    expect(page.getAllByText(words.lists.columns.stocked).length).toBeGreaterThan(0);
    expect(page.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect(page.queryByRole('button', { name: words.person.edit })).toBeNull();
  });

  it('draws the delete on a phone as a folded row in the danger zone, opened to the one act named for the product', async () => {
    const page = stateOf('A product who may delete, on a phone');
    const zone = page.getByRole('button', { name: words.parts.dangerZone });
    expect(zone.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(zone);
    expect(await page.findByRole('button', { name: words.lists.products.delete })).toBeDefined();
    expect(page.getByText(words.lists.deleteLine)).toBeDefined();
  });

  it('draws a draft read: the pencil in its card, the call and Confirm, the three rows folded, the danger row last', () => {
    const onPhone = stateOf('A draft on a phone');
    expect(onPhone.getByText(words.orders.state.draft)).toBeDefined();
    expect(onPhone.getByRole('button', { name: words.person.edit })).toBeDefined();
    expect(onPhone.getByRole('button', { name: words.orders.confirm })).toBeDefined();
    expect(onPhone.getByRole('link', { name: words.staff.call })).toBeDefined();
    for (const title of [words.orders.details, words.orders.lines, words.orders.sentTitle]) {
      expect(onPhone.getByRole('button', { name: title, expanded: false })).toBeDefined();
    }
    expect(onPhone.queryByRole('button', { name: words.orders.saveDraft })).toBeNull();
  });

  it('draws a draft being edited: Hủy in the pencil’s place, every row open with its boxes, a moved price said, each line with its removal, the save full width, no quick act', () => {
    const onPhone = stateOf('A draft being edited on a phone');
    expect(onPhone.getByRole('button', { name: words.person.stopEdit })).toBeDefined();
    expect(onPhone.queryByRole('group', { name: words.orders.acts })).toBeNull();
    expect(onPhone.getByRole('combobox', { name: words.orders.customer })).toBeDefined();
    expect(onPhone.getByRole('combobox', { name: words.orders.product })).toBeDefined();
    expect(onPhone.getAllByText(priceMoved)).toHaveLength(1);
    const removals = onPhone.getAllByRole('button', { name: /^Xóa / });
    expect(removals).toHaveLength(SAMPLES.vi.lines.length);
    expect(onPhone.getByRole('button', { name: words.orders.saveDraft }).style.width).toBe('100%');
    expect(onPhone.queryByRole('button', { name: words.orders.details })).toBeNull();
  });

  it('draws RecordLines being edited as a table with the removal in a last column, and the read one with none', () => {
    open(`${BASE}/organisms/record-lines`);

    expect(stateNames()).toEqual([
      'From 768',
      'On a phone',
      'Being edited',
      'Being edited, on a phone',
      'In a narrow panel',
    ]);
    const framed = (state: string) => {
      const frame = part().getByTitle<HTMLIFrameElement>(`${state}, at the PC’s width`);
      atWidth('wide');
      act(() => {
        fireEvent.load(frame);
      });
      return within(frame.contentDocument!.body);
    };
    const edited = framed('Being edited');
    expect(edited.getAllByRole('button', { name: /^Xóa / })).toHaveLength(SAMPLES.vi.lines.length);
    expect(edited.getAllByText(priceMoved)).toHaveLength(1);
    expect(framed('From 768').queryByRole('button')).toBeNull();
    // in a narrow panel the goods are the ruled list at the PC's width, no table
    const narrow = framed('In a narrow panel');
    expect(narrow.queryByRole('table')).toBeNull();
    expect(narrow.getAllByRole('listitem')).toHaveLength(SAMPLES.vi.lines.length + 1);
  });
});
