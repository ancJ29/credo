import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { RecordList, type RecordItem } from './RecordList';

const words = {
  person: 'Staff',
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
  lines: [`CODE-${key} · Office · Manager`, '0903 111 001'],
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

const itemsOf = (...keys: string[]) => keys.map((key) => item(key));

describe('RecordList', () => {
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

  it('on a phone draws one card a record: the name, the tag and both lines, a menu, then under a line the status, the first quick act in words and the call', async () => {
    atWidth('phone');
    list([item('a')]);

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByTestId('record')).toHaveLength(1);
    expect(screen.getByText('CODE-a · Office · Manager')).toBeDefined();
    expect(screen.getByText('0903 111 001')).toBeDefined();
    expect(screen.getByText('switch a')).toBeDefined();
    const qr = screen.getByRole('button', { name: 'QR code' });
    expect(qr.textContent).toBe('QR code');
    expect(screen.getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:0903111001');
    expect(screen.queryByRole('button', { name: 'Password' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getAllByRole('menuitem').map((menuItem) => menuItem.textContent)).toEqual([
      'Password',
      'Quick view',
      'Mark as left…',
    ]);
  });

  it('compact, on a phone, draws one press a record: the name over one dimmed line and one act, with no menu, no status, no divider and no second line; the act does its own and the name is the press', async () => {
    atWidth('phone');
    const first = item('a', {
      card: {
        line: 'Office · Manager',
        act: { label: 'QR code', icon: <svg data-icon="qr" />, onClick: vi.fn() },
      },
    });
    draw(<RecordList words={words} columns={columns} items={[first]} compact />);

    const card = within(screen.getByTestId('record'));
    expect(card.getByText('Office · Manager')).toBeDefined();
    expect(card.queryByText(/CODE-a/)).toBeNull();
    expect(card.queryByText('0903 111 001')).toBeNull();
    expect(card.queryByText('switch a')).toBeNull();
    expect(card.queryByRole('button', { name: 'More' })).toBeNull();
    expect(card.getByRole('button', { name: 'Name a' }).className).toContain('press');
    await userEvent.click(card.getByRole('button', { name: 'Name a' }));
    expect(first.onOpen).toHaveBeenCalledOnce();
    const qr = card.getByRole('button', { name: 'QR code' });
    expect(qr.textContent).toBe('');
    await userEvent.click(qr);
    expect(first.card?.act?.onClick).toHaveBeenCalledOnce();
  });

  it('compact, the act is the call where the record has no act of its own and a number, and nothing where it has neither; a flag stands in the act’s place and dims the card', () => {
    atWidth('phone');
    draw(
      <RecordList
        words={words}
        columns={columns}
        compact
        items={[
          item('call', { card: { line: 'one', call: 'tel:0903111001' } }),
          item('none', { card: { line: 'two' } }),
          item('left', {
            card: {
              line: 'three',
              act: { label: 'QR code', icon: <svg />, onClick: vi.fn() },
              flag: <span>LEFT</span>,
            },
          }),
          item('plain', { onOpen: undefined, card: undefined }),
        ]}
      />,
    );

    const [call, none, left, plain] = screen.getAllByTestId('record').map((one) => within(one));
    expect(call.getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:0903111001');
    expect(none.queryByRole('link')).toBeNull();
    expect(none.queryByRole('button', { name: 'QR code' })).toBeNull();
    expect(left.getByText('LEFT')).toBeDefined();
    expect(left.queryByRole('button', { name: 'QR code' })).toBeNull();
    expect(left.getByTestId('lead-left').parentElement!.className).toContain('left');
    expect(call.getByTestId('lead-call').parentElement!.className).not.toContain('left');
    // a record with no card of its own says its first line
    expect(plain.getByText('CODE-plain · Office · Manager')).toBeDefined();
  });

  it('compact changes only the phone: a PC and a tablet keep the table and the rows', () => {
    atWidth('wide');
    const wide = draw(<RecordList words={words} columns={columns} items={itemsOf('a')} compact />);
    expect(screen.getByRole('table')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Name a' }).className).not.toContain('press');
    wide.unmount();
    atWidth('rows');
    draw(<RecordList words={words} columns={columns} items={itemsOf('a')} compact />);
    expect(screen.getByRole('button', { name: 'More' })).toBeDefined();
  });

  it('a main quick act is drawn filled, as an icon in the table and in words on a card', () => {
    const main = [{ label: 'Approve', icon: <svg />, onClick: vi.fn(), main: true }];
    atWidth('wide');
    const wide = list([item('a', { quick: main })]);
    expect(screen.getByRole('button', { name: 'Approve' }).getAttribute('data-variant')).toBe(
      'filled',
    );
    wide.unmount();

    atWidth('phone');
    list([item('a', { quick: main })]);
    const card = screen.getByRole('button', { name: 'Approve' });
    expect(card.textContent).toBe('Approve');
    expect(card.getAttribute('data-variant')).toBe('filled');
  });

  it('draws no quick act, no call and no phone line for a record that has none', () => {
    atWidth('phone');
    list([item('a', { quick: [], call: undefined, lines: ['CODE-a'] })]);

    expect(screen.queryByRole('link', { name: 'Call' })).toBeNull();
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Name a',
      '',
    ]);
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

  it('frames the table as the rows and the cards are framed', () => {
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

  it.each(['wide', 'rows', 'phone'] as const)(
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

  it('10: the person heading takes its control, after its last word, and the quick-acts heading stays on one line; a narrower width draws no heading, so no control', () => {
    atWidth('wide');
    const { unmount } = draw(
      <RecordList
        words={words}
        columns={[{ heading: 'Contract', control: <button>menu-c</button> }, { heading: 'Phone' }]}
        personControl={<button>menu-p</button>}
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
        personControl={<button>menu-p</button>}
        items={itemsOf('a')}
      />,
    );
    expect(screen.queryByRole('button', { name: 'menu-p' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'menu-c' })).toBeNull();
  });
});
