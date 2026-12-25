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
      const pencil = screen.queryAllByRole('button')[0];
      if (pencil) await user.click(pencil);
      drawn.unmount();
    }
  });

  it('opens each state of the sheet at its press, and “Lưu” closes it', async () => {
    for (const { name, node } of StepSheetStates) {
      const drawn = draw(node);
      await user.click(screen.getByRole('button', { name }));
      await user.click(screen.getByRole('button', { name: words.parts.save }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      drawn.unmount();
    }
  });
});
