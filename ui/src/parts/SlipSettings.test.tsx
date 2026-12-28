import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openApp } from '../../tests/open';
import { SLOW } from '../../tests/wait';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
const PATH = '/settings/deliveries';
const PHONE = '0907500001';
const tick = () => screen.findByRole<HTMLInputElement>('checkbox', { name: words.slip.tick }, SLOW);
const phone = () => screen.queryByRole<HTMLInputElement>('textbox', { name: words.slip.phone });
const save = () => screen.getByRole('button', { name: words.settings.save });

describe('Settings › Delivery notes, the paper slip', () => {
  it('stores the tick with the shop’s phone, refuses a wrong phone, and keeps the phone when the tick is taken off', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = openApp(PATH);
    const stored = async () => (await api.getConfig()).config.deliverySlip;

    expect((await tick()).checked).toBe(false);
    expect(phone()).toBeNull();
    await user.click(await tick());
    await user.type(phone()!, '12');
    await user.click(save());
    expect(await stored()).toBeUndefined();

    await user.clear(phone()!);
    await user.type(phone()!, PHONE);
    await user.click(save());
    await waitFor(async () => expect((await stored())?.on).toBe(true));
    expect((await stored())?.phone?.replace(/\D/g, '')).toBe(PHONE);
    const kept = (await stored())?.phone;

    await user.click(await tick());
    await user.click(save());
    await waitFor(async () => expect((await stored())?.on).toBe(false));
    expect((await stored())?.phone).toBe(kept);
  }, 30_000);

  it('takes a change back by “Undo”, and reads the settings again where another saved first', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = openApp(PATH);
    await user.click(await tick());
    await user.type(phone()!, PHONE);
    await user.click(screen.getByRole('button', { name: words.settings.undo }));
    expect((await tick()).checked).toBe(false);
    expect(phone()).toBeNull();

    vi.spyOn(api, 'saveConfig').mockResolvedValueOnce({ kind: 'conflict' });
    const reads = vi.spyOn(api, 'getConfig');
    await user.click(await tick());
    await user.click(save());
    await user.click(await screen.findByRole('button', { name: words.setup.conflictReload }));
    await waitFor(() => expect(screen.queryByText(words.setup.conflict)).toBeNull());
    expect(reads).toHaveBeenCalled();
    expect((await tick()).checked).toBe(false);
  }, 30_000);

  it('stores the tick alone where no phone was given, and takes it off again', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = openApp(PATH);
    const stored = async () => (await api.getConfig()).config.deliverySlip;
    await user.click(await tick());
    await user.click(save());
    await waitFor(async () => expect(await stored()).toEqual({ on: true }));

    await user.click(await tick());
    await user.click(save());
    await waitFor(async () => expect(await stored()).toEqual({ on: false }));
  }, 30_000);
});
