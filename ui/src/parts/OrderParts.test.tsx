import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { CancelPanel } from './OrderParts';

const words = DICTIONARIES.en.orders;
const user = userEvent.setup({ delay: null });
const panel = (over: { reasons?: readonly string[]; onCancel?: (reason?: string) => void }) =>
  draw(
    <CancelPanel
      title={words.cancelRequest}
      text={words.cancelRequestText}
      confirm="Yes, cancel"
      busy={false}
      onCancel={over.onCancel ?? vi.fn()}
      {...(over.reasons ? { reasons: over.reasons } : {})}
    />,
  );

describe('the cancel panel without reasons draws and acts as it did, and with them asks why first', () => {
  it('from 768 with no reasons asks no why, and tells the act no reason', async () => {
    atWidth('wide');
    const onCancel = vi.fn();
    panel({ onCancel });

    await user.click(screen.getByRole('button', { name: words.cancelRequest }));
    expect(screen.queryByRole('radio')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }));

    expect(onCancel).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it('on a phone with reasons the sheet holds the choice, its main waits, and the words typed after "another reason" are told, trimmed', async () => {
    atWidth('phone');
    const onCancel = vi.fn();
    panel({ reasons: ['Not there', 'Wrong address'], onCancel });

    await user.click(await screen.findByRole('button', { name: DICTIONARIES.en.parts.dangerZone }));
    await user.click(await screen.findByRole('button', { name: words.cancelRequest }));
    const sheet = await screen.findByRole('dialog');
    const main = within(sheet).getByRole('button', { name: 'Yes, cancel' });
    expect(main.hasAttribute('disabled')).toBe(true);
    await user.click(within(sheet).getByRole('radio', { name: words.reasonOther }));
    await user.type(
      within(sheet).getByRole('textbox', { name: words.reasonTyped }),
      ' Call later ',
    );
    await user.click(within(sheet).getByRole('button', { name: 'Yes, cancel' }));

    expect(onCancel).toHaveBeenCalledExactlyOnceWith('Call later');
  });
});
