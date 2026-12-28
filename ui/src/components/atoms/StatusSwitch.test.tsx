import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { vi as vietnamese } from '../../i18n/vi';
import { StatusSwitch } from './StatusSwitch';

describe('StatusSwitch', () => {
  it('is on with no word beside it for a person working, the normal state, and off with “Left” for one who left, named for the person', () => {
    const { unmount } = draw(<StatusSwitch name="Lan" on onPress={vi.fn()} />);
    const on = screen.getByRole<HTMLInputElement>('switch', {
      name: DICTIONARIES.en.staff.switchFor.replace('{{name}}', 'Lan'),
    });
    expect(on.checked).toBe(true);
    expect(screen.queryByText(DICTIONARIES.en.staff.chipActive)).toBeNull();
    unmount();

    draw(<StatusSwitch name="Lan" on={false} onPress={vi.fn()} />);
    expect(
      screen.getByRole<HTMLInputElement>('switch', {
        name: DICTIONARIES.en.staff.switchFor.replace('{{name}}', 'Lan'),
      }).checked,
    ).toBe(false);
    expect(screen.getByText(DICTIONARIES.en.staff.chipInactive)).toBeDefined();
  });

  it('never flips by itself: a press asks the screen, and the switch keeps the state it was given', async () => {
    const press = vi.fn();
    draw(<StatusSwitch name="Lan" on onPress={press} />);

    await userEvent.click(screen.getByRole('switch'));

    expect(press).toHaveBeenCalledOnce();
    expect(screen.getByRole<HTMLInputElement>('switch').checked).toBe(true);
  });

  it('says its words in Vietnamese and keeps them on one line', () => {
    draw(<StatusSwitch name="Lan" on={false} onPress={vi.fn()} />, 'vi');

    expect(screen.getByText(vietnamese.staff.chipInactive).style.whiteSpace).toBe('nowrap');
    expect(
      screen.getByRole('switch', { name: vietnamese.staff.switchFor.replace('{{name}}', 'Lan') }),
    ).toBeDefined();
  });
});
