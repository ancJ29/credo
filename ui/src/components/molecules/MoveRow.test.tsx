import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { MoveRow } from './MoveRow';

const moves = [
  { key: 'on-the-way', word: 'Đang giao' },
  { key: 'confirmed', word: 'Chờ giao' },
];

describe('MoveRow', () => {
  it('status-colors#S14: a move given a colour is drawn in it, the main filled and the others outlined, and one given none keeps the default look', () => {
    draw(
      <MoveRow
        label="Chuyển trạng thái"
        main={{ key: 'a', word: 'Chốt đơn', colour: 'hue-2' }}
        moves={[
          { key: 'b', word: 'Bắt đầu giao', colour: 'success' },
          { key: 'c', word: 'Chuyển sang Chờ giao' },
        ]}
        busy={false}
        onMove={vi.fn()}
      />,
    );
    const main = screen.getByRole('button', { name: 'Chốt đơn' });
    expect(main.getAttribute('data-variant')).toBe('filled');
    expect(main.getAttribute('data-colour')).toBe('hue-2');
    const coloured = screen.getByRole('button', { name: 'Bắt đầu giao' });
    expect(coloured.getAttribute('data-variant')).toBe('outline');
    expect(coloured.getAttribute('data-colour')).toBe('success');
    const plain = screen.getByRole('button', { name: 'Chuyển sang Chờ giao' });
    expect(plain.getAttribute('data-variant')).toBe('default');
    expect(plain.hasAttribute('data-colour')).toBe(false);
  });

  it('own-statuses#8: draws its label and a button for each move, and a press says which status', async () => {
    const onMove = vi.fn();
    draw(<MoveRow label="Chuyển sang" moves={moves} busy={false} onMove={onMove} />);

    expect(screen.getByRole('group', { name: 'Chuyển sang' })).toBeTruthy();
    expect(screen.getAllByRole('button').map((one) => one.textContent)).toEqual([
      'Đang giao',
      'Chờ giao',
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Chờ giao' }));
    expect(onMove).toHaveBeenCalledExactlyOnceWith('confirmed');
  });

  it('own-statuses#8: draws nothing where the company allows no move', () => {
    draw(<MoveRow label="Chuyển sang" moves={[]} busy={false} onMove={vi.fn()} />);
    expect(screen.queryByText('Chuyển sang')).toBeNull();
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('own-statuses#8: takes no second press while a move is made, and says what the move left under the buttons', async () => {
    const onMove = vi.fn();
    draw(
      <MoveRow
        label="Chuyển sang"
        moves={moves}
        busy
        onMove={onMove}
        says={<p>Chưa chuyển được.</p>}
      />,
    );

    await userEvent.click(screen.getAllByRole('button')[0]);
    expect(onMove).not.toHaveBeenCalled();
    expect(screen.getByText('Chưa chuyển được.')).toBeTruthy();
  });

  it('own-statuses#8: takes no press while held, and says why under the buttons', async () => {
    const onMove = vi.fn();
    draw(
      <MoveRow
        label="Chuyển sang"
        moves={moves}
        busy={false}
        disabled
        hint="Lưu trước"
        onMove={onMove}
      />,
    );

    await userEvent.click(screen.getAllByRole('button')[0]);
    expect(onMove).not.toHaveBeenCalled();
    expect(screen.getByText('Lưu trước')).toBeTruthy();
    expect(screen.getAllByRole('button').every((one) => (one as HTMLButtonElement).disabled)).toBe(
      true,
    );
  });

  it('orders-round#next-step: draws the main move as the one filled button above the others, and a press says its status', async () => {
    const onMove = vi.fn();
    draw(
      <MoveRow
        label="Chuyển sang"
        moves={[moves[1]]}
        main={{ key: 'on-the-way', word: 'Chuyển sang Đang giao' }}
        busy={false}
        onMove={onMove}
      />,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons.map((one) => one.textContent)).toEqual(['Chuyển sang Đang giao', 'Chờ giao']);
    expect(buttons[0].getAttribute('data-variant')).toBe('filled');
    expect(buttons[1].getAttribute('data-variant')).toBe('default');
    expect(screen.queryByText('Chuyển sang')).toBeNull();
    await userEvent.click(buttons[0]);
    expect(onMove).toHaveBeenCalledExactlyOnceWith('on-the-way');
  });

  it('orders-round#next-step: with only a main move the row draws the one button, and without one it draws as before', () => {
    const { container, rerender } = draw(
      <MoveRow
        label="Chuyển sang"
        moves={[]}
        main={{ key: 'on-the-way', word: 'Chuyển sang Đang giao' }}
        busy={false}
        onMove={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText('Chuyển sang')).toBeNull();

    rerender(<MoveRow label="Chuyển sang" moves={moves} busy={false} onMove={vi.fn()} />);
    expect(
      screen
        .queryAllByRole('button')
        .every((one) => one.getAttribute('data-variant') === 'default'),
    ).toBe(true);
    expect(container.querySelectorAll('[data-variant="filled"]')).toHaveLength(0);
  });

  it('status-colors#S8: draws no caption, the label naming the group for a screen reader, and each button says an act, never a status’s name alone', async () => {
    const onMove = vi.fn();
    draw(
      <MoveRow
        label="Chuyển trạng thái"
        moves={[
          { key: 'on-the-way', word: 'Bắt đầu giao' },
          { key: 'confirmed', word: 'Chuyển sang Chờ giao' },
        ]}
        busy={false}
        onMove={onMove}
      />,
    );

    expect(screen.getByRole('group', { name: 'Chuyển trạng thái' })).toBeTruthy();
    expect(screen.queryByText('Chuyển trạng thái')).toBeNull();
    expect(screen.getAllByRole('button').map((one) => one.textContent)).toEqual([
      'Bắt đầu giao',
      'Chuyển sang Chờ giao',
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Chuyển sang Chờ giao' }));
    expect(onMove).toHaveBeenCalledExactlyOnceWith('confirmed');
  });
});
