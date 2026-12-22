import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { TickList } from './TickList';

const items = [
  { key: 'a', label: 'Mã số', ticked: true },
  { key: 'b', label: 'Ảnh', ticked: false },
];

describe('TickList', () => {
  it('draws a tick for each item in the order given, ticked as given, and a press says the key and the new state', async () => {
    const change = vi.fn();
    draw(<TickList items={items} onChange={change} />);

    const boxes = screen.getAllByRole<HTMLInputElement>('checkbox');
    expect(boxes.map((box) => box.checked)).toEqual([true, false]);
    expect(screen.getAllByText(/Mã số|Ảnh/).map((one) => one.textContent)).toEqual([
      'Mã số',
      'Ảnh',
    ]);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Ảnh' }));
    expect(change).toHaveBeenCalledWith('b', true);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mã số' }));
    expect(change).toHaveBeenCalledWith('a', false);
  });

  it('holds a tick that is disabled, with its line under its words', async () => {
    const change = vi.fn();
    draw(
      <TickList
        items={[
          { key: 'vi', label: 'Tiếng Việt', ticked: true, disabled: true, description: 'Mặc định' },
        ]}
        onChange={change}
        spacing="close"
      />,
    );

    expect(screen.getByText('Mặc định')).toBeDefined();
    await userEvent.click(screen.getByRole('checkbox', { name: /Tiếng Việt/ }));
    expect(change).not.toHaveBeenCalled();
  });
});
