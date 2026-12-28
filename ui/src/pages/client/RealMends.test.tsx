import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { CHECK_EVERY_MS } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

const changing = (api: Spied, original: Api) => {
  api.getConfig.mockImplementation(async () => {
    const doc = await original.getConfig();
    return { ...doc, config: { ...doc.config, changeDriver: true, deliverySlip: { on: true } } };
  });
};
const waiting = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;

afterEach(() => {
  vi.useRealTimers();
});

describe('a driver’s day whose change lost its answer', () => {
  it('says no waiting note is left, not that the change failed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    atWidth('wide');
    // the owner, who alone may turn the setting on in the fake
    const drawn = openApp('/deliveries', {
      language: 'vi',
      override: (api, original) => {
        changing(api, original);
        api.changeDayDriver.mockImplementation(async (day, request) => {
          // the fake keeps its own settings: on there too, so that the notes do move
          const { config, version } = await original.getConfig();
          await original.saveConfig({ ...config, changeDriver: true }, version);
          await original.changeDayDriver(day, request);
          throw new ApiError(503, false, null, null);
        });
      },
    });
    const driver = waiting.driver;
    const card = await screen.findByRole('region', { name: driver.name });
    const acts = await within(card).findByRole('button', {
      name: (name) =>
        name === words.driverChange.day ||
        name === words.parts.rowActs.replace('{{name}}', driver.name),
    });
    await user.click(acts);
    const item = screen.queryByRole('menuitem', { name: words.driverChange.day });
    if (item) await user.click(item);
    const dialog = await screen.findByRole('dialog');
    const choices = await within(dialog).findAllByRole('radio');
    await user.click(choices[0]);
    await user.click(within(dialog).getByRole('button', { name: words.parts.save }));
    await expect(drawn.api.changeDayDriver.mock.results[0].value).rejects.toThrow();
    expect(drawn.api.changeDayDriver).toHaveBeenCalledOnce();
    vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));

    await within(dialog).findByText(words.driverChange.gone.replace('{{name}}', driver.name));
    expect(within(dialog).queryByText(words.driverChange.failed)).toBeNull();
    expect(dialog.textContent).not.toContain('0 phiếu');
  });
});

describe('a paper slip after its print', () => {
  it('goes at the next key or press, so the browser’s own print gives the page; a print again works', async () => {
    atWidth('wide');
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    // the logo's decoding, which jsdom has not
    HTMLImageElement.prototype.decode = () => Promise.resolve();
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
    });
    openApp(`/deliveries/${waiting.id}`, { as: 'EMP-0001', language: 'vi', override: changing });
    const title = () => document.title;
    const marked = () => document.body.hasAttribute('data-slips');
    const paper = () => screen.queryByText(words.slip.receiver);
    // from 768 the print is a press of the note's row of acts
    const press = async () =>
      user.click(await screen.findByRole('button', { name: words.slip.print }));
    await screen.findByRole('button', { name: words.slip.print });
    const was = title();

    await press();
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect([marked(), paper() !== null, title()]).toEqual([true, true, waiting.number]);
    await user.keyboard('{Control}');
    expect([marked(), paper(), title()]).toEqual([false, null, was]);

    await press();
    await waitFor(() => expect(print).toHaveBeenCalledTimes(2));
    await user.click(document.body);
    expect([marked(), paper()]).toEqual([false, null]);
    await press();
    await waitFor(() => expect(print).toHaveBeenCalledTimes(3));
    expect(marked()).toBe(true);
    print.mockRestore();
  });
});

describe('a paper slip whose page is left before it is ready', () => {
  it('opens no print window', async () => {
    atWidth('wide');
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    HTMLImageElement.prototype.decode = () => Promise.resolve();
    let load = () => {};
    const loaded = new Promise<never[]>((done) => {
      load = () => done([]);
    });
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { ready: Promise.resolve(), load: () => loaded },
    });
    const drawn = openApp(`/deliveries/${waiting.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: changing,
    });
    await user.click(await screen.findByRole('button', { name: words.slip.print }));
    drawn.unmount();
    await act(async () => {
      load();
      await Promise.resolve();
    });

    expect(print).not.toHaveBeenCalled();
    expect(document.body.hasAttribute('data-slips')).toBe(false);
    print.mockRestore();
  });
});

describe('two order rules ticked together, the answer to the save lost', () => {
  it('saves them in one write, and the next press blames nobody', async () => {
    atWidth('wide');
    const drawn = openApp('/settings/orders', {
      language: 'vi',
      override: (api, original) => {
        api.saveConfig.mockImplementationOnce(async (config, version) => {
          await original.saveConfig(config, version);
          throw new ApiError(503, false, null, null);
        });
      },
    });
    await user.click(await screen.findByLabelText(words.orderRules.owedLate));
    await user.click(screen.getByLabelText(words.orderRules.usualPlaces));
    const save = () => screen.getByRole('button', { name: words.settings.save });
    await user.click(save());
    await screen.findByText(words.setup.saveFailed);
    expect(drawn.api.saveConfig).toHaveBeenCalledOnce();
    expect(drawn.api.saveConfig.mock.calls[0][0]).toMatchObject({
      owedLate: true,
      usualPlaces: true,
    });
    await user.click(save());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(screen.queryByText(words.setup.conflict)).toBeNull();
  });
});
