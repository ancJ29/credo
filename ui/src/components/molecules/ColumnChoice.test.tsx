import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { ColumnChoice, type ColumnTicks } from './ColumnChoice';

const user = userEvent.setup({ delay: null });
const words = { button: 'Columns', name: 'Choose the columns shown', reset: 'Back to default' };
const groups: ColumnTicks[] = [
  {
    key: 'basic',
    label: 'Basic',
    items: [
      { key: 'unit', label: 'Department', ticked: true },
      { key: 'phone', label: 'Phone', ticked: false },
    ],
  },
  { key: 'own', label: 'Own', items: [{ key: 'plate', label: 'Plate', ticked: true }] },
];
const opener = () => screen.getByRole('button', { name: words.name });

describe('ColumnChoice', () => {
  it('draws one button, “Columns”, named for a reader, and the ticks only once it is pressed', async () => {
    draw(<ColumnChoice words={words} groups={groups} onTick={vi.fn()} />);

    expect(opener().textContent).toBe(words.button);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(opener().getAttribute('aria-expanded')).toBe('false');
    await user.click(opener());
    const popover = await screen.findByRole('dialog');
    expect(opener().getAttribute('aria-expanded')).toBe('true');
    expect(within(popover).getAllByRole('checkbox')).toHaveLength(3);
  });

  it('puts each group’s ticks under its small heading, in the order given, each ticked as it is drawn', async () => {
    draw(<ColumnChoice words={words} groups={groups} onTick={vi.fn()} />);

    await user.click(opener());
    const basic = await screen.findByRole('group', { name: 'Basic' });
    expect(within(basic).getByText('Basic')).toBeDefined();
    expect(
      within(basic)
        .getAllByRole('checkbox')
        .map((box) => [
          (box as HTMLInputElement).labels?.[0].textContent,
          (box as HTMLInputElement).checked,
        ]),
    ).toEqual([
      ['Department', true],
      ['Phone', false],
    ]);
    expect(screen.getAllByRole('group').map((group) => group.getAttribute('aria-label'))).toEqual([
      'Basic',
      'Own',
    ]);
  });

  it('a press on a tick tells the screen which one and whether it is ticked now, and the popover stays open', async () => {
    const onTick = vi.fn();
    draw(<ColumnChoice words={words} groups={groups} onTick={onTick} />);

    await user.click(opener());
    await user.click(await screen.findByRole('checkbox', { name: 'Phone' }));
    expect(onTick).toHaveBeenLastCalledWith('phone', true);
    await user.click(screen.getByRole('checkbox', { name: 'Plate' }));
    expect(onTick).toHaveBeenLastCalledWith('plate', false);
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('“Back to default” stands at the foot only while the screen gives a press for it, and a press calls it', async () => {
    const onReset = vi.fn();
    const { rerender } = draw(<ColumnChoice words={words} groups={groups} onTick={vi.fn()} />);
    await user.click(opener());
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: words.reset })).toBeNull();

    rerender(<ColumnChoice words={words} groups={groups} onTick={vi.fn()} onReset={onReset} />);
    await user.click(screen.getByRole('button', { name: words.reset }));
    expect(onReset).toHaveBeenCalledOnce();
  });

  it('Escape closes it and gives the focus back to the button; a press outside closes it too, and a press on the button again', async () => {
    draw(
      <>
        <input aria-label="Elsewhere" />
        <ColumnChoice words={words} groups={groups} onTick={vi.fn()} />
      </>,
    );

    await user.click(opener());
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(opener());

    await user.click(opener());
    await screen.findByRole('dialog');
    await user.click(screen.getByLabelText('Elsewhere'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(opener());
    await screen.findByRole('dialog');
    await user.click(opener());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Escape heard in the popover itself, with the focus on a tick
    await user.click(opener());
    await user.click(await screen.findByRole('checkbox', { name: 'Phone' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('applies a tick at once when the screen holds the ticks', async () => {
    function Held() {
      const [ticked, setTicked] = useState(false);
      return (
        <ColumnChoice
          words={words}
          groups={[{ key: 'g', label: 'G', items: [{ key: 'k', label: 'K', ticked }] }]}
          onTick={(_key, now) => setTicked(now)}
        />
      );
    }
    draw(<Held />);
    await user.click(opener());
    const box = await screen.findByRole('checkbox', { name: 'K' });
    expect((box as HTMLInputElement).checked).toBe(false);
    await user.click(box);
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'K' }).checked).toBe(true);
  });
});
