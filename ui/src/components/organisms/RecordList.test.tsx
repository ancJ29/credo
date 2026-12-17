import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLayoutEffect, useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { drawInFrame } from '../../../tests/frame';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { RecordList, type RecordGroup, type RecordItem } from './RecordList';

const words = {
  name: 'Staff',
  status: 'Status',
  acts: 'Quick actions',
  menu: 'More',
  call: 'Call',
};
const columns = [{ heading: 'Department · Position' }, { heading: 'Phone', oneLine: true }];

const item = (key: string, over: Partial<RecordItem> = {}): RecordItem => ({
  key,
  lead: <span data-testid={`lead-${key}`}>L</span>,
  title: `Name ${key}`,
  onOpen: vi.fn(),
  tags: <span>TAG {key}</span>,
  subtitle: `CODE-${key}`,
  line: `CODE-${key} · Office · Manager`,
  cells: [['Office', 'Manager'], '0903 111 001'],
  status: <span>switch {key}</span>,
  quick: [
    { label: 'QR code', icon: <svg data-icon="qr" />, onClick: vi.fn() },
    { label: 'Password', icon: <svg data-icon="lock" />, onClick: vi.fn() },
  ],
  call: 'tel:0903111001',
  menu: [
    { label: 'Quick view', onClick: vi.fn() },
    { label: 'Mark as left…', onClick: vi.fn(), danger: true },
  ],
  ...over,
});

const list = (items: RecordItem[], note?: string[]) =>
  draw(<RecordList words={words} columns={columns} items={items} note={note} />);

const list2 = (items: RecordItem[], groups: RecordGroup[]) =>
  draw(<RecordList words={words} columns={columns} items={items} groups={groups} />);

const itemsOf = (...keys: string[]) => keys.map((key) => item(key));

/** A lead that records, at the first commit, whether the tablet's ⋯ menu button is already in the page: the form the list was first drawn in. */
function FirstForm({ seen }: { seen: boolean[] }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    seen.push(ref.current!.ownerDocument.querySelector('button[aria-label="More"]') !== null);
  }, [seen]);
  return <span ref={ref}>L</span>;
}

describe('RecordList', () => {
  it('on a phone is the rows from its first draw, never the tablet’s rows first', () => {
    const seen: boolean[] = [];
    const drawn = drawInFrame(
      <RecordList
        words={words}
        columns={columns}
        items={[item('a', { lead: <FirstForm seen={seen} /> })]}
      />,
      true,
    );

    expect(seen).toEqual([false]);
    drawn.leave();
  });

  it('from 1200 draws a table: the person (lead, name, tag, code), the columns it is given, the status and every quick act as an icon, with the menu after them', async () => {
    atWidth('wide');
    const first = item('a');
    list([first, item('b', { cells: ['Warehouse', '0903 111 002'] })]);

    expect(screen.getAllByRole('columnheader').map((heading) => heading.textContent)).toEqual([
      'Staff',
      'Department · Position',
      'Phone',
      'Status',
      'Quick actions',
    ]);
    const row = within(screen.getAllByRole('row')[1]);
    expect(row.getByTestId('lead-a')).toBeDefined();
    expect(row.getByText('TAG a')).toBeDefined();
    expect(row.getByText('CODE-a')).toBeDefined();
    // a code never splits at its dash
    expect(row.getByText('CODE-a').style.whiteSpace).toBe('nowrap');
    // two lines in one cell: the first plain, the second dimmed
    expect(row.getByText('Office').getAttribute('style') ?? '').not.toContain('dimmed');
    expect(row.getByText('Manager').getAttribute('style') ?? '').toContain('dimmed');
    expect(row.getByText('switch a')).toBeDefined();
    expect(row.getByRole('button', { name: 'QR code' })).toBeDefined();
    expect(row.getByRole('button', { name: 'Password' })).toBeDefined();
    expect(within(screen.getAllByRole('row')[2]).getByText('Warehouse')).toBeDefined();
    // pressing the name opens, and the phone stays on one line
    await userEvent.click(row.getByRole('button', { name: 'Name a' }));
    expect(first.onOpen).toHaveBeenCalledOnce();
    await userEvent.click(row.getByRole('button', { name: 'QR code' }));
    expect(first.quick[0].onClick).toHaveBeenCalledOnce();
    expect(screen.getAllByRole('cell', { name: '0903 111 001' })[0].style.whiteSpace).toBe(
      'nowrap',
    );
    // the menu holds the record's acts only, the danger last
    await userEvent.click(row.getByRole('button', { name: 'More' }));
    expect(screen.getAllByRole('menuitem').map((menuItem) => menuItem.textContent)).toEqual([
      'Quick view',
      'Mark as left…',
    ]);
  });

  it('from 768 draws one row a record: the avatar, the name, the tag and the first line, then the status, the first quick act as an icon, and a menu that holds the other quick acts first', async () => {
    atWidth('rows');
    const first = item('a');
    list([first, item('b')]);

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByTestId('record')).toHaveLength(2);
    const row = within(screen.getAllByTestId('record')[0]);
    expect(row.getByTestId('lead-a')).toBeDefined();
    expect(row.getByText('CODE-a · Office · Manager')).toBeDefined();
    expect(row.queryByText('0903 111 001')).toBeNull();
    expect(row.getByText('switch a')).toBeDefined();
    expect(row.getByRole('button', { name: 'QR code' })).toBeDefined();
    expect(row.queryByRole('button', { name: 'Password' })).toBeNull();
    await userEvent.click(row.getByRole('button', { name: 'More' }));
    expect(screen.getAllByRole('menuitem').map((menuItem) => menuItem.textContent)).toEqual([
      'Password',
      'Quick view',
      'Mark as left…',
    ]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Password' }));
    expect(first.quick[1].onClick).toHaveBeenCalledOnce();
  });

  it('on a phone draws plain rows, no card: the lead, the name by itself as the press, the tag and the first line under it, the quick acts and the call on a left swipe', async () => {
    atWidth('phone');
    const first = item('a');
    list([first, item('b')]);

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryAllByTestId('record')).toHaveLength(0);
    expect(document.querySelector('.mantine-Paper-root')).toBeNull();
    expect(screen.getByTestId('lead-a')).toBeDefined();
    expect(screen.getByText('CODE-a · Office · Manager')).toBeDefined();
    expect(screen.getByText('TAG a')).toBeDefined();
    expect(screen.queryByText('switch a')).toBeNull();
    // one group with no header
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
    // the acts wait behind the row, the call after the quick acts
    expect(screen.getAllByRole('button', { name: 'QR code' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Password' })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'Call' })[0].getAttribute('href')).toBe(
      'tel:0903111001',
    );
    await userEvent.click(screen.getAllByRole('button', { name: 'QR code' })[0]);
    expect(first.quick[0].onClick).toHaveBeenCalledOnce();
    // a press opens the record
    await userEvent.click(screen.getByRole('button', { name: 'Name a' }));
    expect(first.onOpen).toHaveBeenCalledOnce();
  });

  it('on a phone a record with no press opens its acts on a press, in a bottom sheet: its quick acts, then its menu, the dangers last; a danger is never on a swipe', async () => {
    atWidth('phone');
    const { onOpen: _press, tags: _tags, ...waiting } = item('a', { call: undefined });
    list([waiting]);

    expect(screen.getByText('switch a')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'QR code' })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Name a' }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(
      sheet
        .getAllByRole('button')
        .map((button) => button.textContent)
        .filter(Boolean),
    ).toEqual(['QR code', 'Password', 'Quick view', 'Mark as left…']);
    await userEvent.click(sheet.getByRole('button', { name: 'Password' }));
    expect(waiting.quick[1].onClick).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('on a phone a record with no press keeps its call on a swipe, and the sheet closes on its own close', async () => {
    atWidth('phone');
    const { onOpen: _press, ...waiting } = item('a');
    list([waiting]);

    expect(screen.getByRole('link', { name: 'Call' })).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Name a' }));
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('on a phone closing the sheet gives the focus back to the row that opened it, and the sheet is titled by the record', async () => {
    atWidth('phone');
    const { onOpen: _press, ...waiting } = item('a');
    list([waiting]);

    const row = screen.getByRole('button', { name: 'Name a' });
    await userEvent.click(row);
    expect((await screen.findByRole('dialog', { name: 'Name a' })).textContent).toContain(
      'QR code',
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(row));
  });

  it('on a phone a group naming a key no record has skips it', () => {
    atWidth('phone');
    list2(itemsOf('a'), [{ key: 'g', title: 'Group', keys: ['missing', 'a'] }]);

    expect(screen.getAllByRole('button', { name: /^Name / })).toHaveLength(1);
  });

  it('on a phone draws a record’s own row where it gives one: its lead, line, placeholder and tag, its swipe acts and its press', async () => {
    atWidth('phone');
    const open = vi.fn();
    const swipe = vi.fn();
    list([
      item('a', {
        row: {
          lead: <span data-testid="own-lead">O</span>,
          line: 'Own line',
          tag: <span>own tag</span>,
          acts: [{ label: 'Own act', icon: <svg />, onClick: swipe }],
          onOpen: open,
        },
      }),
      item('b', { row: { placeholder: 'No position', acts: [], onOpen: vi.fn() } }),
    ]);

    expect(screen.getByTestId('own-lead')).toBeDefined();
    expect(screen.queryByTestId('lead-a')).toBeNull();
    expect(screen.getByText('Own line')).toBeDefined();
    expect(screen.getByText('own tag')).toBeDefined();
    expect(screen.getByText('No position')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'QR code' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Own act' }));
    expect(swipe).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Name a' }));
    expect(open).toHaveBeenCalledOnce();
    // a record with its own row never opens the sheet
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('on a phone draws its groups as given: a header each, the records in the order of the keys, those it does not name left out', () => {
    atWidth('phone');
    list2(itemsOf('a', 'b', 'c'), [
      { key: 'x', title: 'FIRST · 2', keys: ['c', 'a'] },
      { key: 'y', keys: ['b'] },
    ]);

    const first = screen.getByRole('region', { name: 'FIRST · 2' });
    expect(
      within(first)
        .getAllByRole('button')
        .filter((button) => button.getAttribute('aria-labelledby'))
        .map((button) => within(button).getByText(/^Name/).textContent),
    ).toEqual(['Name c', 'Name a']);
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Name b' })).toBeDefined();
  });

  it('draws no quick act, no call and no first line for a record that has none', () => {
    atWidth('phone');
    list([item('a', { quick: [], call: undefined, line: '' })]);

    expect(screen.queryByRole('link', { name: 'Call' })).toBeNull();
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'LName aTAG a',
    ]);
  });

  it('a main quick act is drawn filled as an icon in the table', () => {
    const main = [{ label: 'Approve', icon: <svg />, onClick: vi.fn(), main: true }];
    atWidth('wide');
    list([item('a', { quick: main })]);
    expect(screen.getByRole('button', { name: 'Approve' }).getAttribute('data-variant')).toBe(
      'filled',
    );
  });

  it('says the note under the list, each line in its place, at every width, and none when it has none', () => {
    atWidth('rows');
    const { unmount } = list(itemsOf('a'), ['8 of 26 people', 'People who left come last']);
    expect(screen.getByText('8 of 26 people')).toBeDefined();
    expect(screen.getByText('People who left come last')).toBeDefined();
    unmount();

    atWidth('wide');
    const wide = list(itemsOf('a'), ['8 of 26 people']);
    expect(screen.getByText('8 of 26 people')).toBeDefined();
    wide.unmount();

    atWidth('phone');
    const bare = list(itemsOf('a'));
    expect(screen.queryByText('8 of 26 people')).toBeNull();
    bare.unmount();
    list(itemsOf('a'), []);
    expect(screen.queryByText('8 of 26 people')).toBeNull();
  });

  it('draws a title as plain words where it has no press, and no status column where no record has a status', () => {
    atWidth('wide');
    const { onOpen: _press, status: _status, ...plain } = item('a');
    list([plain]);

    expect(screen.queryByRole('button', { name: 'Name a' })).toBeNull();
    expect(screen.getByText('Name a')).toBeDefined();
    expect(screen.getAllByRole('columnheader').map((heading) => heading.textContent)).toEqual([
      'Staff',
      'Department · Position',
      'Phone',
      'Quick actions',
    ]);
  });

  it('frames the table as the rows are framed', () => {
    atWidth('wide');
    list([item('a')]);

    expect(screen.getByRole('table').closest('.mantine-Paper-root')).not.toBeNull();
  });

  it('keeps a row’s menu open when the width changes and the list is drawn in another form', async () => {
    atWidth('wide');
    list([item('a'), item('b')]);
    await userEvent.click(
      within(screen.getAllByRole('row')[2]).getByRole('button', { name: 'More' }),
    );
    expect(screen.getByRole('menuitem', { name: 'Quick view' })).toBeDefined();

    // the width turns under the list already drawn, as a tablet turns: the table gives way to the rows
    act(() => atWidth('rows'));

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByRole('menuitem', { name: 'Quick view' })).toHaveLength(1);
  });

  it.each(['wide', 'rows'] as const)(
    'at %s the row’s quick act and its menu are described by the record’s name, so a reader of the screen hears whose row they stand in',
    (width) => {
      atWidth(width);
      list([item('a'), item('b')]);

      const described = (button: HTMLElement) =>
        (button.getAttribute('aria-describedby') ?? '')
          .split(' ')
          .map((id) => document.getElementById(id)?.textContent)
          .join('');
      const rowsOf =
        width === 'wide' ? screen.getAllByRole('row').slice(1) : screen.getAllByTestId('record');
      expect(rowsOf).toHaveLength(2);
      ['a', 'b'].forEach((key, at) => {
        const row = within(rowsOf[at]);
        const quick = row.getByRole('button', { name: 'QR code' });
        const menu = row.getByRole('button', { name: 'More' });
        expect(described(quick)).toContain(`Name ${key}`);
        expect(described(menu)).toContain(`Name ${key}`);
      });
    },
  );

  it('the person heading takes its control, after its last word, and the quick-acts heading stays on one line; a narrower width draws no heading, so no control', () => {
    atWidth('wide');
    const { unmount } = draw(
      <RecordList
        words={words}
        columns={[{ heading: 'Contract', control: <button>menu-c</button> }, { heading: 'Phone' }]}
        nameControl={<button>menu-p</button>}
        items={itemsOf('a')}
      />,
    );
    const heads = screen.getAllByRole('columnheader');
    expect(within(heads[0]).getByRole('button', { name: 'menu-p' })).toBeDefined();
    expect(within(heads[1]).getByRole('button', { name: 'menu-c' })).toBeDefined();
    expect(heads.at(-1)!.style.whiteSpace).toBe('nowrap');
    unmount();

    atWidth('rows');
    draw(
      <RecordList
        words={words}
        columns={[{ heading: 'Contract', control: <button>menu-c</button> }, { heading: 'Phone' }]}
        nameControl={<button>menu-p</button>}
        items={itemsOf('a')}
      />,
    );
    expect(screen.queryByRole('button', { name: 'menu-p' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'menu-c' })).toBeNull();
  });

  it('a phone’s rows are drawn with a hairline under the last; the tablet’s rows and the table have none', () => {
    atWidth('phone');
    const phone = draw(<RecordList words={words} columns={columns} items={itemsOf('a', 'b')} />);
    expect(phone.container.querySelectorAll('[data-group-end]')).toHaveLength(1);
    phone.unmount();
    atWidth('rows');
    const rows = draw(<RecordList words={words} columns={columns} items={itemsOf('a', 'b')} />);
    expect(rows.container.querySelectorAll('[data-group-end]')).toHaveLength(0);
  });

  it('a record given an address draws its name as a link to it, at the table and the rows; a record with an act in neither menu nor quick acts has no "⋯", and a list with none has no acts column', () => {
    const plain = (key: string) =>
      item(key, { onOpen: undefined, to: `/people/${key}`, quick: [], menu: [] });
    atWidth('wide');
    const table = list([plain('a'), plain('b')]);
    expect(screen.getAllByRole('columnheader').map((heading) => heading.textContent)).toEqual([
      'Staff',
      'Department · Position',
      'Phone',
      'Status',
    ]);
    expect(screen.getByRole('link', { name: 'Name a' }).getAttribute('href')).toBe('/people/a');
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
    table.unmount();

    atWidth('rows');
    list([plain('a'), item('b', { quick: [], menu: [{ label: 'Open', onClick: vi.fn() }] })]);
    expect(screen.getByRole('link', { name: 'Name a' }).getAttribute('href')).toBe('/people/a');
    // only the record that has an act has the menu button
    expect(screen.getAllByRole('button', { name: 'More' })).toHaveLength(1);
  });

  it('a record given an address and a press draws a link whose plain press is the press and not the page; a press with Ctrl, Cmd, Shift or Alt and a middle press are left to the browser', () => {
    const open = vi.fn();
    atWidth('rows');
    list([item('a', { onOpen: open, to: '/people/a' })]);
    const link = screen.getByRole('link', { name: 'Name a' });
    expect(link.getAttribute('href')).toBe('/people/a');

    expect(fireEvent.click(link)).toBe(false);
    expect(open).toHaveBeenCalledOnce();

    for (const keys of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { altKey: true },
    ]) {
      expect(fireEvent.click(link, keys)).toBe(true);
    }
    expect(fireEvent.click(link, { button: 1 })).toBe(true);
    expect(open).toHaveBeenCalledOnce();
  });

  it('the name column stays in sight while the table scrolls sideways where the list asks, and not otherwise', () => {
    atWidth('wide');
    const sticky = () =>
      [...document.querySelectorAll('th')].filter((cell) => cell.style.position === 'sticky');
    const kept = { widths: () => ({}), onWidths: () => undefined };
    const drawn = draw(
      <RecordList words={words} columns={columns} items={itemsOf('a')} stickyName {...kept} />,
    );
    expect(sticky()).toHaveLength(1);
    expect(document.querySelectorAll('th')[0]).toBe(sticky()[0]);
    drawn.unmount();
    draw(<RecordList words={words} columns={columns} items={itemsOf('a')} {...kept} />);
    expect(sticky()).toHaveLength(0);
  });

  it('a table with a firm column is at least as wide as every start width, and one with none keeps the table’s own least', () => {
    atWidth('wide');
    const least = () =>
      /--table-min-width: ([^;]+);/.exec(
        document.querySelector('[style*="--table-min-width"]')!.getAttribute('style')!,
      )![1];
    const drawn = draw(<RecordList words={words} columns={columns} items={itemsOf('a')} />);
    const own = least();
    drawn.unmount();
    draw(
      <RecordList
        words={words}
        columns={columns.map((one) => ({ ...one, width: 500, firm: true }))}
        items={itemsOf('a')}
      />,
    );
    // 200 the name, 900 the column, then the status and the acts (140 and 135) where the records have them
    expect(least()).not.toBe(own);
    expect(parseFloat(/([\d.]+)rem/.exec(least())![1])).toBeGreaterThanOrEqual(1100 / 16);
  });

  it('the name column starts at the width it is given, 200 where none is', () => {
    atWidth('wide');
    const onWidths = vi.fn();
    const drawn = draw(
      <RecordList words={words} columns={columns} items={itemsOf('a')} onWidths={onWidths} />,
    );
    expect(screen.getAllByRole('columnheader')[0].style.width).toBe('200px');
    drawn.unmount();
    draw(
      <RecordList
        words={words}
        columns={columns}
        items={itemsOf('a')}
        onWidths={onWidths}
        nameWidth={300}
      />,
    );
    expect(screen.getAllByRole('columnheader')[0].style.width).toBe('300px');
  });
});
