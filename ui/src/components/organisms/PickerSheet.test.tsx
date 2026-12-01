import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { en } from '../../i18n/en';
import { PickerSheet } from './PickerSheet';

const choices = [
  { value: '', label: 'All', count: 7 },
  { value: 'kho', label: 'Warehouse', count: 2 },
  { value: '~', label: 'No department' },
];

const sheet = (over: Partial<Parameters<typeof PickerSheet>[0]> = {}) => (
  <PickerSheet
    opened
    onClose={vi.fn()}
    title="Department"
    choices={choices}
    chosen="kho"
    onPick={vi.fn()}
    {...over}
  />
);

/** A pointer event at a height: jsdom’s own pointer events carry no position. */
function pointer(target: Element, type: string, clientY: number) {
  const event = new Event(type, { bubbles: true });
  Object.defineProperty(event, 'clientY', { value: clientY });
  fireEvent(target, event);
}

describe('PickerSheet', () => {
  it('draws a dialog named by the filter where it stands, with a close and one radio a choice, the chosen one checked, each with its count', () => {
    const { container } = draw(sheet());

    const dialog = screen.getByRole('dialog', { name: 'Department' });
    expect(container.contains(dialog)).toBe(true);
    expect(within(dialog).getByRole('button', { name: en.parts.close })).toBeDefined();
    const group = within(dialog).getByRole('radiogroup', { name: 'Department' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
    ]);
    // named by the words alone, the count its description; a choice with none has none
    expect(
      within(group).getByRole('radio', { name: 'Warehouse' }).getAttribute('aria-describedby'),
    ).not.toBeNull();
    expect(radios[0]!.textContent).toBe('All7');
    expect(radios[2]!.getAttribute('aria-describedby')).toBeNull();
    expect(radios[2]!.textContent).toBe('No department');
    expect(radios[1]!.className).toContain('chosen');
    expect(radios[0]!.className).not.toContain('chosen');
  });

  it('applies the choice pressed, the chosen one again too, and says nothing else', async () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    draw(sheet({ onPick, onClose }));

    await userEvent.click(screen.getByRole('radio', { name: 'No department' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Warehouse' }));

    expect(onPick.mock.calls).toEqual([['~'], ['kho']]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes unchanged by the close button and by Escape', async () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    draw(sheet({ onPick, onClose }));

    await userEvent.click(screen.getByRole('button', { name: en.parts.close }));
    expect(onClose).toHaveBeenCalledOnce();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('closes on a pull down of the handle past 48 px once, not on a short pull, a pull up or a pull let go', () => {
    const onClose = vi.fn();
    draw(sheet({ onClose }));
    const handle = screen.getByTestId('picker-handle');

    // moving with no press, then a short pull, then a pull up
    pointer(handle, 'pointermove', 500);
    pointer(handle, 'pointerdown', 100);
    pointer(handle, 'pointermove', 140);
    pointer(handle, 'pointermove', 40);
    expect(onClose).not.toHaveBeenCalled();
    // let go, and a move after it is no pull
    pointer(handle, 'pointerup', 140);
    pointer(handle, 'pointermove', 400);
    expect(onClose).not.toHaveBeenCalled();
    // cancelled the same
    pointer(handle, 'pointerdown', 100);
    pointer(handle, 'pointercancel', 100);
    pointer(handle, 'pointermove', 400);
    expect(onClose).not.toHaveBeenCalled();
    // a long pull closes once
    pointer(handle, 'pointerdown', 100);
    pointer(handle, 'pointermove', 170);
    pointer(handle, 'pointermove', 220);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('draws nothing while closed', () => {
    draw(sheet({ opened: false }));

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
