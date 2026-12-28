import { DEFAULT_LINE, type Line, settingsShownOf } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { draw } from '../../../tests/render';
import { ApiError } from '../../api';
import { StockChoicesStates } from '../../design-system/StockChoicesStates';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const stock = words.flow.stock;
const user = userEvent.setup({ delay: null });
const PATH = '/settings/stock';
const toggle = () => screen.findByRole('switch', { name: stock.switch });
const group = (name: string) => screen.getByRole('radiogroup', { name });
const card = (name: string, option: string) =>
  within(group(name)).getByRole('radio', { name: option });

describe('Settings › Tồn kho, when goods are held and leave', () => {
  it('is off for a company that chose nothing, turns on from the confirm and the leaving, and saves each change over the version read', async () => {
    const { api } = openApp(PATH, { language: 'vi' });
    const sent = () => api.saveFlowSetup.mock.calls.at(-1)![0].line.stock;

    const box = await toggle();
    expect((box as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    await user.click(box);
    await waitFor(() => expect(sent()).toEqual({ hold: 'confirmed', out: 'left' }));
    expect(await screen.findByText(stock.on)).toBeTruthy();

    await user.click(card(stock.hold, stock.atStep.replace('{{name}}', 'Có hàng')));
    await waitFor(() => expect(sent()).toEqual({ hold: 'ready', out: 'left' }));
    await user.click(card(stock.hold, stock.never));
    await waitFor(() => expect(sent()).toEqual({ hold: null, out: 'left' }));
    await user.click(card(stock.out, stock.atDelivered));
    await waitFor(() => expect(sent()).toEqual({ hold: null, out: 'delivered' }));
    await user.click(card(stock.hold, stock.atConfirm.replace('{{button}}', 'Chốt đơn')));
    await waitFor(() => expect(sent()).toEqual({ hold: 'confirmed', out: 'delivered' }));
    expect((await api.getFlowSetup()).line.steps).toEqual(DEFAULT_LINE.steps);

    await user.click(await toggle());
    await waitFor(() => expect(screen.queryByRole('radiogroup')).toBeNull());
    expect(api.saveFlowSetup.mock.calls.at(-1)![0].line).toEqual(DEFAULT_LINE);
    expect(screen.getByText(stock.off)).toBeTruthy();
  });

  it('offers no leaving where the line records none, and says a save that failed', async () => {
    const line: Line = { steps: [], stock: { hold: 'confirmed', out: 'delivered' } };
    openApp(PATH, {
      language: 'vi',
      override: (spied) => {
        spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' });
        spied.saveFlowSetup.mockRejectedValue(new ApiError(503));
      },
    });

    await toggle();
    await screen.findByRole('radiogroup', { name: stock.out });
    expect(within(group(stock.out)).queryByRole('radio', { name: stock.atLeft })).toBeNull();
    await user.click(card(stock.hold, stock.never));
    expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();
    await user.click(await toggle());
    await user.click(await toggle());
    expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();
  });

  it('turns on with the customer’s own end where no leaving is recorded, and shows theirs where saved first', async () => {
    const theirs = {
      line: { steps: [], stock: { hold: null, out: 'delivered' as const } },
      version: 'v2',
    };
    const { api } = openApp(PATH, {
      language: 'vi',
      override: (spied) => {
        spied.getFlowSetup.mockResolvedValue({ line: { steps: [] }, version: 'v1' });
        spied.saveFlowSetup.mockResolvedValue({ kind: 'conflict', current: theirs });
      },
    });

    await user.click(await toggle());

    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    expect(api.saveFlowSetup.mock.calls[0][0].line.stock).toEqual({
      hold: 'confirmed',
      out: 'delivered',
    });
    expect(card(stock.hold, stock.never).getAttribute('aria-checked')).toBe('true');
  });

  it('says nothing of them while the company keeps no stock, while credo does not show it its steps, or to who may not set them', async () => {
    const off = openApp(PATH, { language: 'vi', stock: 'off' });
    await screen.findByRole('switch', { name: words.settings.stock.switch });
    expect(screen.queryByRole('switch', { name: stock.switch })).toBeNull();
    expect(off.api.getFlowSetup).not.toHaveBeenCalled();
    off.unmount();

    // the server reads the steps to the root whether or not credo shows them, and refuses only the save
    const closed = openApp(PATH, {
      language: 'vi',
      override: (spied, original) =>
        spied.getConfig.mockImplementation(async () => ({
          ...(await original.getConfig()),
          shown: { ...settingsShownOf(), flow: false },
        })),
    });
    await screen.findByRole('switch', { name: words.settings.stock.switch });
    expect(screen.queryByRole('switch', { name: stock.switch })).toBeNull();
    expect(closed.api.getFlowSetup).not.toHaveBeenCalled();
    closed.unmount();

    const { api } = openApp(PATH, {
      language: 'vi',
      override: (spied) => spied.getFlowSetup.mockRejectedValue(new ApiError(403)),
    });
    await screen.findByRole('switch', { name: words.settings.stock.switch });
    await waitFor(() => expect(api.getFlowSetup).toHaveBeenCalled());
    expect(screen.queryByRole('switch', { name: stock.switch })).toBeNull();
  });

  it('draws each gallery state of them, each change kept', async () => {
    for (const { name, node } of StockChoicesStates) {
      const drawn = draw(node, 'vi');
      const box = screen.getByRole<HTMLInputElement>('switch', { name: stock.switch });
      const was = box.checked;
      await user.click(box);
      expect(box.checked, name).toBe(!was);
      drawn.unmount();
    }
  });
});
