import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { PickTableStates } from './PickTableStates';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });

describe('the gallery’s states of a line’s table', () => {
  it('draws each state, takes a figure in its first box, and its presses do nothing there', async () => {
    for (const { node } of PickTableStates) {
      const drawn = draw(node);
      const [box] = screen.queryAllByRole<HTMLInputElement>('textbox');
      if (box) {
        await user.clear(box);
        await user.type(box, '3');
        expect(box.value).toBe('3');
      }
      // the card folded has its “Edit”, the card open its own presses
      for (const name of [words.orders.pickEdit, words.orders.dropProduct]) {
        const press = screen.queryByRole('button', { name: new RegExp(`^${name}`) });
        if (press) await user.click(press);
      }
      drawn.unmount();
    }
  });
});
