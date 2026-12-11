import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { pointer } from '../../../tests/pointer';
import { draw } from '../../../tests/render';
import { GroupedList, type RowGroup } from './GroupedList';
import { DICTIONARIES } from '../../i18n';

const actsFor = (name: string) => DICTIONARIES.en.parts.rowActs.replace('{{name}}', name);
const actsPrefix = new RegExp(`^${DICTIONARIES.en.parts.rowActs.split('{{')[0]}`);

const acts = [{ label: 'QR code', icon: <svg />, onClick: vi.fn() }];

const groups = (onOpen = vi.fn()): RowGroup[] => [
  {
    key: 'kho',
    title: 'WAREHOUSE · 2',
    rows: [
      { key: 'a', name: 'Châu', line: 'Manager', acts, onOpen },
      { key: 'b', name: 'Bảo', placeholder: 'No position', acts, onOpen },
    ],
  },
  { key: '~', title: 'NO DEPARTMENT · 1', rows: [{ key: 'c', name: 'Anh', onOpen }] },
];

const slide = (name: string) => screen.getByRole('button', { name }).parentElement!;
const swipe = (name: string) => {
  pointer(slide(name), 'pointerdown', { x: 300, y: 20 });
  pointer(slide(name), 'pointermove', { x: 100, y: 20 });
  pointer(slide(name), 'pointerup');
};

describe('GroupedList', () => {
  it('draws each group under its header as a section named by it, the rows in order, and no divider above a group’s first row', () => {
    const { container } = draw(<GroupedList groups={groups()} />);

    const first = screen.getByRole('region', { name: 'WAREHOUSE · 2' });
    expect(within(first).getByRole('heading', { level: 3 }).textContent).toBe('WAREHOUSE · 2');
    expect(
      within(first)
        .getAllByRole('button')
        .filter((button) => button.getAttribute('aria-labelledby'))
        .map((button) => button.textContent),
    ).toEqual(['ChâuManager', 'BảoNo position']);
    expect(screen.getByRole('region', { name: 'NO DEPARTMENT · 1' })).toBeDefined();
    // one divider, above the second row of the first group only
    expect(container.querySelectorAll('[class*="divider"]')).toHaveLength(1);
  });

  it('draws a group with no title as rows with no header', () => {
    draw(<GroupedList groups={[{ key: 'all', rows: groups()[1].rows }]} />);

    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByRole('button', { name: 'Anh' })).toBeDefined();
  });

  it('a press on a row opens its record', async () => {
    const onOpen = vi.fn();
    draw(<GroupedList groups={groups(onOpen)} />);

    await userEvent.click(screen.getByRole('button', { name: 'Anh' }));

    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('one row is open at a time: swiping another shuts the first, and a press anywhere else shuts it', () => {
    draw(
      <div>
        <p>Elsewhere</p>
        <GroupedList groups={groups()} />
      </div>,
    );

    swipe('Châu');
    expect(slide('Châu').style.transform).toBe('translateX(-80px)');
    swipe('Bảo');
    expect(slide('Châu').style.transform).toBe('translateX(0px)');
    expect(slide('Bảo').style.transform).toBe('translateX(-80px)');
    // a press inside the open row (its own acts) keeps it, a press elsewhere shuts it
    fireEvent.pointerDown(screen.getAllByRole('button', { name: 'QR code' })[1]);
    expect(slide('Bảo').style.transform).toBe('translateX(-80px)');
    fireEvent.pointerDown(screen.getByText('Elsewhere'));
    expect(slide('Bảo').style.transform).toBe('translateX(0px)');
  });

  it('stops listening for presses elsewhere once nothing is open', () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const view = draw(<GroupedList groups={groups()} />);
    swipe('Châu');
    view.unmount();

    expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    remove.mockRestore();
  });

  it('draws the action icon only where the sheet holds two acts or more', () => {
    const two = [...acts, { label: 'Call', icon: <svg />, onClick: vi.fn() }];
    draw(
      <GroupedList
        groups={[
          {
            key: 'all',
            rows: [
              { key: 'a', name: 'Châu', acts, onOpen: vi.fn() },
              { key: 'b', name: 'Bảo', acts: two, onOpen: vi.fn() },
              { key: 'c', name: 'Anh', acts, menu: two, onOpen: vi.fn() },
            ],
          },
        ]}
      />,
    );
    const dots = (name: string) => screen.queryByRole('button', { name: actsFor(name) });
    expect(dots('Châu')).toBeNull();
    expect(dots('Bảo')).not.toBeNull();
    expect(dots('Anh')).not.toBeNull();
  });

  it('opens a row’s sheet from its action icon, follows a call’s address and closes', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const two = [...acts, { label: 'Call', icon: <svg />, href: 'tel:1' } as never];
    draw(
      <GroupedList
        groups={[{ key: 'all', rows: [{ key: 'b', name: 'Bảo', acts: two, onOpen: vi.fn() }] }]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: actsFor('Bảo') }));
    fireEvent.click(screen.getByRole('button', { name: 'Call' }));
    expect(assign).toHaveBeenCalledWith('tel:1');
    vi.unstubAllGlobals();
  });

  it('a row with acts has the action icon, opening them as a sheet titled by its name; a press on an act does it and closes the sheet, a call following its address', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const onClick = vi.fn();
    draw(
      <GroupedList
        groups={[
          {
            key: 'g',
            rows: [
              {
                key: 'a',
                name: 'Châu',
                acts: [
                  { label: 'QR code', icon: <svg />, onClick },
                  { label: 'Call', icon: <svg />, href: 'tel:0903111001' },
                  { label: 'Bare', icon: <svg /> },
                ],
                onOpen: vi.fn(),
              },
            ],
          },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: actsFor('Châu') }));
    let sheet = within(await screen.findByRole('dialog', { name: 'Châu' }));
    await userEvent.click(sheet.getByRole('button', { name: 'QR code' }));
    expect(onClick).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await userEvent.click(screen.getByRole('button', { name: actsFor('Châu') }));
    sheet = within(await screen.findByRole('dialog', { name: 'Châu' }));
    await userEvent.click(sheet.getByRole('button', { name: 'Call' }));
    expect(assign).toHaveBeenCalledWith('tel:0903111001');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // an act with neither does nothing, and still closes
    await userEvent.click(screen.getByRole('button', { name: actsFor('Châu') }));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Châu' })).getByRole('button', {
        name: 'Bare',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    vi.unstubAllGlobals();
  });

  it('a row’s own `menu` is its sheet instead of its swipe’s acts, and a row with neither has no action icon, nor one whose menu is empty or holds one act', async () => {
    const own = vi.fn();
    draw(
      <GroupedList
        groups={[
          {
            key: 'g',
            rows: [
              {
                key: 'a',
                name: 'Châu',
                acts,
                menu: [
                  { label: 'Open profile', icon: <svg />, onClick: own },
                  { label: 'Remove', icon: <svg />, onClick: vi.fn() },
                ],
                onOpen: vi.fn(),
              },
              { key: 'b', name: 'Anh', onOpen: vi.fn() },
              { key: 'c', name: 'Bảo', acts, menu: [], onOpen: vi.fn() },
            ],
          },
        ]}
      />,
    );

    expect(screen.getAllByRole('button', { name: actsPrefix })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: actsFor('Châu') }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Châu' }));
    expect(sheet.queryByRole('button', { name: 'QR code' })).toBeNull();
    await userEvent.click(sheet.getByRole('button', { name: 'Open profile' }));
    expect(own).toHaveBeenCalledOnce();
  });

  it('calm: each row is drawn calm and one hairline stands under each group’s last row; none asked, none drawn', () => {
    const calm = draw(<GroupedList groups={groups()} look="calm" />);
    expect(calm.container.querySelectorAll('[data-look="calm"]')).toHaveLength(3);
    expect(calm.container.querySelectorAll('section > [data-group-end]')).toHaveLength(2);
    expect(
      calm.container.querySelector('section > [data-group-end]')!.getAttribute('aria-hidden'),
    ).toBe('true');
    calm.unmount();
    const plain = draw(<GroupedList groups={groups()} />);
    expect(plain.container.querySelectorAll('[data-look="calm"]')).toHaveLength(0);
    expect(plain.container.querySelectorAll('[data-group-end]')).toHaveLength(0);
    plain.unmount();
    const none = draw(<GroupedList groups={[{ key: 'x', rows: [] }]} look="calm" />);
    expect(none.container.querySelectorAll('[data-group-end]')).toHaveLength(0);
  });
});
