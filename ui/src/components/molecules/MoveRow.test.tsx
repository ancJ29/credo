import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth, backToWide } from '../../../tests/width';
import { MoveRow } from './MoveRow';

const moves = [
  { key: 'on-the-way', word: 'Đang giao' },
  { key: 'confirmed', word: 'Chờ giao' },
];

describe('MoveRow', () => {
  it('status-colors#S14: a move given a colour is drawn in it, the main filled and the others outlined, and one given none keeps the default look', () => {
    draw(
      <MoveRow
        arranged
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
    expect(main.getAttribute('data-look')).toBe('filled');
    expect(main.getAttribute('data-colour')).toBe('hue-2');
    const coloured = screen.getByRole('button', { name: 'Bắt đầu giao' });
    expect(coloured.getAttribute('data-look')).toBe('outline');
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
        arranged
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
        arranged
        moves={[]}
        main={{ key: 'on-the-way', word: 'Chuyển sang Đang giao' }}
        busy={false}
        onMove={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByText('Chuyển sang')).toBeNull();

    rerender(<MoveRow arranged label="Chuyển sang" moves={moves} busy={false} onMove={vi.fn()} />);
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

describe('MoveRow, the page’s own presses', () => {
  afterEach(() => {
    backToWide();
    vi.clearAllMocks();
  });

  const give = vi.fn();
  const confirm = vi.fn();
  const spare = vi.fn();
  const onMove = vi.fn();
  const row = (props: Partial<React.ComponentProps<typeof MoveRow>> = {}) => (
    <MoveRow
      label="Presses"
      moves={[{ key: 'b', word: 'Bắt đầu giao', colour: 'success', icon: 'truck' }]}
      acts={[
        {
          key: 'confirm',
          word: 'Xác nhận',
          colour: 'info',
          icon: 'check',
          main: true,
          onPress: confirm,
        },
        { key: 'give', word: 'Giao đơn này', uiIcon: true, onPress: give },
        { key: 'again', word: 'Giao lại', colour: 'hue-3', onPress: vi.fn() },
      ]}
      busy={false}
      onMove={onMove}
      {...props}
    />
  );

  it('draws in the plain row the moves alone, never a main or a page’s press, on a phone as on a PC', async () => {
    atWidth('phone');
    draw(row({ main: { key: 'a', word: 'Chốt đơn' }, hint: 'A hint', says: <p>Said</p> }));

    const buttons = screen.getAllByRole('button');
    expect(buttons.map((one) => one.textContent)).toEqual(['Bắt đầu giao']);
    expect(buttons[0].getAttribute('data-look')).toBe('outline');
    expect(screen.getByText('A hint')).toBeTruthy();
    expect(screen.getByText('Said')).toBeTruthy();
    await userEvent.click(buttons[0]);
    expect(onMove).toHaveBeenCalledWith('b');
  });

  it('plain and inline, joins the acts row it stands in with the moves alone', () => {
    draw(row({ inline: true }));

    const group = screen.getByRole('group', { name: 'Presses' });
    expect(group.getAttribute('data-act')).toBe('through');
    expect(
      within(group)
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toEqual(['Bắt đầu giao']);
  });

  it('arranged, on a PC: one line in the fixed order, the main step, the plain press, the moves, the coloured presses', async () => {
    draw(row({ arranged: true, hint: 'A hint', says: <p>Said</p> }));

    const group = screen.getByRole('group', { name: 'Presses' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toEqual(['Xác nhận', 'Giao đơn này', 'Bắt đầu giao', 'Giao lại']);
    expect(screen.getByRole('button', { name: 'Xác nhận' }).getAttribute('data-look')).toBe(
      'filled',
    );
    expect(screen.getByRole('button', { name: 'Giao lại' }).getAttribute('data-look')).toBe(
      'outline',
    );
    const plain = screen.getByRole('button', { name: 'Giao đơn này' });
    expect(plain.getAttribute('data-look')).toBe('plain');
    expect(plain.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('A hint')).toBeTruthy();
    expect(screen.getByText('Said')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Giao đơn này' }));
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu giao' }));
    await userEvent.click(screen.getByRole('button', { name: 'Giao lại' }));
    expect(give).toHaveBeenCalledOnce();
    expect(onMove).toHaveBeenCalledWith('b');
  });

  it('arranged, draws on the filled press made from an act the give’s icon, and none unasked', () => {
    const give = { key: 'give', word: 'Giao', main: true, onPress: vi.fn() };
    const drawn = () => screen.getByRole('button', { name: 'Giao' }).querySelector('svg');
    const { rerender } = draw(row({ arranged: true, acts: [{ ...give, uiIcon: true }] }));
    expect(drawn()).not.toBeNull();

    rerender(row({ arranged: true, acts: [give] }));
    expect(drawn()).toBeNull();
  });

  it('arranged, with a main move given: it leads, and the marked act is drawn among the others', async () => {
    draw(row({ arranged: true, main: { key: 'a', word: 'Chốt đơn' } }));

    expect(screen.getAllByRole('button').map((one) => one.textContent)).toEqual([
      'Chốt đơn',
      'Giao đơn này',
      'Bắt đầu giao',
      'Xác nhận',
      'Giao lại',
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Chốt đơn' }));
    expect(onMove).toHaveBeenCalledWith('a');
  });

  it('arranged, below 1200: the main beside the plain press, each as wide as its words, the rest in rows of two and a lone one the whole width', () => {
    atWidth('rows');
    const moves = [
      { key: 'b', word: 'Bắt đầu giao' },
      { key: 'c', word: 'Đã đến nơi' },
    ];
    const { container } = draw(row({ arranged: true, moves }));

    const lines = [...(container.querySelector('[role="group"]')?.children ?? [])];
    const wordsOf = (line: Element) =>
      [...line.querySelectorAll('button')].map((one) => one.textContent);
    expect(lines.map(wordsOf)).toEqual([
      ['Xác nhận', 'Giao đơn này'],
      ['Bắt đầu giao', 'Đã đến nơi'],
      ['Giao lại'],
    ]);
    const first = [...lines[0].children] as HTMLElement[];
    // each as wide as its words, the two on one line when they fit and one a line when they do not
    expect(first[0].style.flex).toBe('1 1 auto');
    expect(first[1].style.flex).toBe('1 1 auto');
    expect((first[0].parentElement as HTMLElement).style.flexWrap).toBe('wrap');
    // the rest in rows of two share the line evenly, and take a line each where their words do not fit it
    const second = [...lines[1].children] as HTMLElement[];
    expect(second.map((one) => one.style.flex)).toEqual(['1 1 0px', '1 1 0px']);
    expect(second.map((one) => one.style.minWidth)).toEqual(['fit-content', 'fit-content']);
    expect((lines[1] as HTMLElement).style.flexWrap).toBe('wrap');
    // a lone one is the whole width already
    expect((lines[2] as HTMLElement).style.flexWrap).toBe('');
    expect((lines[2].children[0] as HTMLElement).style.minWidth).toBe('0px');
  });

  it('arranged, below 1200 with no main and no plain press: the rows hold the rest only', () => {
    atWidth('rows');
    const { container } = draw(row({ arranged: true, acts: [] }));

    const lines = [...(container.querySelector('[role="group"]')?.children ?? [])];
    expect(lines).toHaveLength(1);
    expect([...lines[0].querySelectorAll('button')].map((one) => one.textContent)).toEqual([
      'Bắt đầu giao',
    ]);
    expect((lines[0].children[0] as HTMLElement).style.flex).toBe('1 1 0px');
  });

  it('on a phone marks the row that lets a button wider than the screen break its words, in both rows', () => {
    atWidth('phone');
    // jsdom draws no stylesheet: the walk and the pins hold the look
    for (const arranged of [false, true]) {
      const { unmount } = draw(row({ arranged }));
      expect(screen.getByRole('group').hasAttribute('data-breaks')).toBe(true);
      unmount();
    }
  });

  it('draws nothing where there is no move and no act, takes no press of a move while busy or held, and keeps an open press', async () => {
    const { container, rerender } = draw(
      <MoveRow label="Presses" moves={[]} busy={false} onMove={onMove} />,
    );
    expect(container.querySelector('[role="group"]')).toBeNull();

    onMove.mockClear();
    const acts = [{ key: 'spare', word: 'Chép đơn', open: true, onPress: spare }];
    rerender(row({ disabled: true, arranged: true, acts }));
    await userEvent.click(screen.getByRole('button', { name: 'Chép đơn' }));
    expect(spare).toHaveBeenCalledOnce();
    rerender(row({ busy: true, disabled: true, arranged: true }));
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu giao' }));
    expect(onMove).not.toHaveBeenCalled();
  });
});
