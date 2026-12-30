import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../tests/open';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.vi.track;
const user = userEvent.setup({ delay: null });

beforeEach(() => {
  hideByWidthNow();
  atWidth('wide');
});

describe('the settings of orders: customers follow their orders', () => {
  it('ticks it with the phone customers call, refusing a wrong one, and keeps the phone of a tick taken off', async () => {
    const { api } = openApp('/settings/orders', { language: 'vi' });
    const tick = await screen.findByRole('checkbox', { name: words.tick });
    expect(screen.queryByLabelText(words.phone)).toBeNull();
    await user.click(tick);
    await user.click(screen.getByRole('button', { name: DICTIONARIES.vi.settings.undo }));
    expect(screen.queryByLabelText(words.phone)).toBeNull();
    await user.click(tick);
    await user.type(screen.getByLabelText(words.phone), '123');
    const save = () => screen.getByRole('button', { name: DICTIONARIES.vi.settings.save });
    await user.click(save());
    expect(api.saveConfig).not.toHaveBeenCalled();
    await user.clear(screen.getByLabelText(words.phone));
    await user.type(screen.getByLabelText(words.phone), '0907500001');
    await user.click(save());
    await vi.waitFor(() =>
      expect(api.saveConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({ customerTracking: { on: true, phone: '0907500001' } }),
        expect.anything(),
      ),
    );
    await user.click(await screen.findByRole('checkbox', { name: words.tick }));
    await user.click(save());
    await vi.waitFor(() =>
      expect(api.saveConfig).toHaveBeenLastCalledWith(
        expect.objectContaining({ customerTracking: { on: false, phone: '0907500001' } }),
        expect.anything(),
      ),
    );
  });

  it('saves the tick with no phone, and takes it off again', async () => {
    const { api } = openApp('/settings/orders', { language: 'vi' });
    const tick = () => screen.findByRole('checkbox', { name: words.tick });
    const save = () => screen.getByRole('button', { name: DICTIONARIES.vi.settings.save });
    const saved = (on: boolean) =>
      vi.waitFor(() =>
        expect(api.saveConfig).toHaveBeenLastCalledWith(
          expect.objectContaining({ customerTracking: { on } }),
          expect.anything(),
        ),
      );
    await user.click(await tick());
    await user.click(save());
    await saved(true);
    await user.click(await tick());
    await user.click(save());
    await saved(false);
  });
});
