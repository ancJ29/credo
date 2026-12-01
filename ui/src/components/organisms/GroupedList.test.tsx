import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { pointer } from '../../../tests/pointer';
import { draw } from '../../../tests/render';
import { GroupedList, type RowGroup } from './GroupedList';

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

  it('draws the foot it is given under the last group, and none where it has none', () => {
    const view = draw(<GroupedList groups={groups()} foot={<span>Showing 2 of 7</span>} />);
    expect(screen.getByText('Showing 2 of 7')).toBeDefined();
    view.unmount();
    const bare = draw(<GroupedList groups={groups()} />);
    expect(bare.container.querySelector('[class*="foot"]')).toBeNull();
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
    expect(slide('Châu').style.transform).toBe('translateX(-160px)');
    swipe('Bảo');
    expect(slide('Châu').style.transform).toBe('translateX(0px)');
    expect(slide('Bảo').style.transform).toBe('translateX(-160px)');
    // a press inside the open row (its own acts) keeps it, a press elsewhere shuts it
    fireEvent.pointerDown(screen.getAllByRole('button', { name: 'QR code' })[1]!);
    expect(slide('Bảo').style.transform).toBe('translateX(-160px)');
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
});
