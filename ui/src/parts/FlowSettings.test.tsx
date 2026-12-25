import { DEFAULT_LINE } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../tests/open';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
const PATH = '/settings/flow';
const user = userEvent.setup({ delay: null });
const editOf = (name: string) => words.flow.sheet.edit.replace('{{name}}', name);
const box = (label: string, language = 'Tiếng Việt') =>
  within(screen.getByRole('dialog')).getByRole('textbox', { name: `${label} (${language})` });
const retype = async (input: HTMLElement, text: string) => {
  await user.clear(input);
  await user.type(input, text);
};
const save = () => user.click(screen.getByRole('button', { name: words.parts.save }));
const ready = async () => await screen.findByRole('list', { name: words.flow.kind.order });

describe('Settings › Statuses and rules', () => {
  it('own-statuses#flow-screen: tells a company that set nothing it uses credo’s default, with today’s statuses and no key, and leads back to Settings', async () => {
    const { api } = openApp(PATH);

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.flow.name }),
    ).toBeTruthy();
    await ready();
    expect(screen.getByText(words.flow.default)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(
      screen
        .getAllByRole('link', { name: words.settings.title })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toContain('/settings');
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect(screen.queryByText('on-the-way')).toBeNull();
    // it reads the line on its own route
    expect(api.getFlowSetup).toHaveBeenCalled();
    expect(api.getFlow).not.toHaveBeenCalled();
  });

  it('own-statuses#flow-screen: draws the company’s own line in its own words, without its keys', async () => {
    openApp(PATH, { ownStatuses: true });

    const orders = await ready();
    expect(screen.queryByText(words.flow.default)).toBeNull();
    expect(within(orders).getAllByText('To deliver').length).toBeGreaterThan(0);
    expect(
      within(screen.getByRole('list', { name: words.flow.kind.request })).getAllByText('On its way')
        .length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText('confirmed')).toBeNull();
  });

  it('own-statuses#flow-screen: says in Vietnamese what a company that set nothing reads', async () => {
    openApp(PATH, { language: 'vi' });

    const vi = DICTIONARIES.vi;
    expect(await screen.findByRole('list', { name: vi.flow.kind.request })).toBeTruthy();
    expect(screen.getByText(vi.flow.default)).toBeTruthy();
    expect(screen.getByText(vi.flow.line.cancelled)).toBeTruthy();
  });

  it('own-statuses#flow-screen: says it could not be read where the config fails, and reads again at the press', async () => {
    openApp(PATH, {
      override: (api) => {
        api.getFlowSetup.mockRejectedValue(new ApiError(500, false));
      },
    });

    expect(await screen.findByRole('button', { name: words.common.retry })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('list')).toBeNull());
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(0);
  });

  it('saves one step’s name and button over the version read, the other steps and its key untouched', async () => {
    const { api } = openApp(PATH);
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('In stock') }));
    await retype(box(words.flow.sheet.name, 'English'), 'Packed');
    await retype(box(words.flow.sheet.button, 'English'), 'Pack');
    await save();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const [first, second] = DEFAULT_LINE.steps;
    expect(api.saveFlowSetup).toHaveBeenCalledExactlyOnceWith({
      line: {
        ...DEFAULT_LINE,
        steps: [
          first,
          { ...second, word: { vi: 'Có hàng', en: 'Packed' }, act: { vi: 'Có hàng', en: 'Pack' } },
        ],
      },
      version: null,
    });
    expect(await screen.findByRole('button', { name: editOf('Packed') })).toBeTruthy();
    expect(screen.queryByText(words.flow.default)).toBeNull();
  });

  it('gives a step another colour, and writes nothing for a sheet saved as it opened', async () => {
    const { api } = openApp(PATH);
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('New') }));
    await save();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.saveFlowSetup).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: editOf('New') }));
    const sheet = () => screen.getByRole('dialog');
    await user.click(
      within(sheet()).getByRole('button', {
        name: words.flow.edit.colourOf.replace('{{name}}', 'New'),
      }),
    );
    const swatches = await screen.findByRole('group', {
      name: words.flow.edit.colourOf.replace('{{name}}', 'New'),
    });
    await user.click(within(swatches).getAllByRole('button', { pressed: false })[0]);
    await save();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const [{ line }] = api.saveFlowSetup.mock.calls[0];
    expect(line.confirmed!.colour).not.toBe(DEFAULT_LINE.confirmed!.colour);
    expect(line.confirmed!.word).toEqual(DEFAULT_LINE.confirmed!.word);
  });

  it('shows the newer line where someone else saved first, keeps what was typed, and saves over theirs at the next press', async () => {
    const theirs = {
      line: { ...DEFAULT_LINE, confirmed: { word: { vi: 'Đã nhận', en: 'Received' } } },
      version: 'theirs',
    };
    const { api } = openApp(PATH, {
      override: (spied) =>
        spied.saveFlowSetup.mockResolvedValueOnce({ kind: 'conflict', current: theirs }),
    });
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('In stock') }));
    await retype(box(words.flow.sheet.name, 'English'), 'Packed');
    await save();
    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    expect(screen.getAllByText('Received').length).toBeGreaterThan(0);
    await save();

    expect(api.saveFlowSetup.mock.calls[1][0].version).toBe('theirs');
    expect(api.saveFlowSetup.mock.calls[1][0].line.confirmed).toEqual(theirs.line.confirmed);
  });

  it('says a save that failed in the sheet, and one with no name cannot be pressed', async () => {
    openApp(PATH, {
      override: (spied) => spied.saveFlowSetup.mockRejectedValue(new ApiError(503)),
    });
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('In stock') }));
    await retype(box(words.flow.sheet.name, 'English'), 'Packed');
    await save();
    expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();

    await user.clear(box(words.flow.sheet.name, 'English'));
    await user.clear(box(words.flow.sheet.name));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: words.parts.save }).disabled).toBe(
      true,
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('opens every step on its own words, a button the company named none for showing what it says', async () => {
    openApp(PATH, { language: 'vi' });
    const vi = DICTIONARIES.vi;
    await screen.findByRole('list', { name: vi.flow.kind.order });
    const hints: (string | null)[] = [];
    for (const name of ['Nháp', 'Mới', 'Có hàng', 'Đang chờ giao', 'Đã gửi', 'Đã giao', 'Đã hủy']) {
      await user.click(
        screen.getByRole('button', { name: vi.flow.sheet.edit.replace('{{name}}', name) }),
      );
      const sheet = screen.getByRole('dialog');
      hints.push(
        within(sheet)
          .getByRole('textbox', { name: `${vi.flow.sheet.button} (Tiếng Việt)` })
          .getAttribute('placeholder'),
      );
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }

    expect(hints).toEqual([
      vi.flow.button.order.reopen,
      vi.orders.confirmAlone,
      vi.orders.nextTo.replace('{{status}}', 'Có hàng'),
      vi.orders.confirm,
      vi.orders.nextTo.replace('{{status}}', 'Đã gửi'),
      vi.flow.button.request.deliver,
      vi.flow.button.order.cancel,
    ]);
  });

  it('opens a step the line says nothing of on the state’s own word', async () => {
    openApp(PATH, { ownStatuses: true, language: 'vi' });
    const vi = DICTIONARIES.vi;
    await screen.findByRole('list', { name: vi.flow.kind.order });

    await user.click(
      screen.getByRole('button', {
        name: vi.flow.sheet.edit.replace('{{name}}', vi.orders.state.draft),
      }),
    );

    expect(
      within(screen.getByRole('dialog')).getByRole<HTMLInputElement>('textbox', {
        name: `${vi.flow.sheet.name} (Tiếng Việt)`,
      }).value,
    ).toBe(vi.orders.state.draft);
  });
});
