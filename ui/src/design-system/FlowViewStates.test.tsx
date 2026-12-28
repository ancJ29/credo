import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { FlowViewStates, StepSheetStates } from './FlowViewStates';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });

describe('the gallery’s states of a company’s line', () => {
  it('draws each state of the page, and a press on a step’s pencil does nothing there', async () => {
    for (const { node } of FlowViewStates) {
      const drawn = draw(node);
      expect(screen.getByRole('list', { name: words.flow.kind.order })).toBeTruthy();
      // the gallery's presses on the page do nothing
      for (const one of screen.queryAllByRole('button')) await user.click(one);
      drawn.unmount();
    }
  });

  it('opens each state of the sheet at its press, takes each press it holds, and closes', async () => {
    const press = (name: string) => user.click(screen.getByRole('button', { name }));
    const { sheet } = words.flow;
    for (const { name, node } of StepSheetStates) {
      const drawn = draw(node);
      await press(name);
      if (screen.queryByRole('button', { name: sheet.up })) {
        await press(sheet.up);
        await press(sheet.down);
        await press(sheet.remove);
        await press(sheet.remove);
        // the removal's question has the window alone, and the sample holds it: “Cancel” is the way back to the boxes
        await press(words.parts.cancel);
      }
      if (screen.queryByRole('button', { name: words.flow.reset.confirm })) {
        await press(words.flow.reset.confirm);
      } else if (
        screen.getByRole<HTMLButtonElement>('button', { name: words.parts.save }).disabled
      ) {
        await user.keyboard('{Escape}');
      } else {
        await press(words.parts.save);
      }
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      drawn.unmount();
    }
  });
});
