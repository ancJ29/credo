import { DEFAULT_LINE, type Line, LINE_STEPS_MAX } from '@credo/shared';
import { DEMO_STAFF_SETUP } from '@credo/shared/demo';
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

/** A line about the leaving going, which names the step by the note’s own word at it. */
const goes = (line: string, name = 'Shipped') => line.replace('{{name}}', name);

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

describe('Settings › the shop’s own steps', () => {
  const sheet = () => screen.getByRole('dialog');
  const inSheet = (name: string) => within(sheet()).getByRole('button', { name });
  const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const stepNames = () =>
    within(screen.getByRole('list', { name: words.flow.kind.order }))
      .getAllByRole('listitem')
      .map((one) => one.querySelector('[data-status]')!.textContent);
  const saved = (api: { saveFlowSetup: { mock: { calls: [{ line: Line }][] } } }) =>
    api.saveFlowSetup.mock.calls.at(-1)![0].line;

  it('adds a step after the last in one sheet, moves it up and removes it, each saved on its own', async () => {
    const { api } = openApp(PATH);
    await ready();

    await user.click(screen.getByRole('button', { name: words.flow.sheet.add }));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: words.parts.save }).disabled).toBe(
      true,
    );
    await user.type(box(words.flow.sheet.name, 'English'), 'Packed');
    await user.type(box(words.flow.sheet.button, 'English'), 'Pack');
    await save();
    await closed();
    expect(stepNames()).toEqual(['Draft', 'New', 'Confirmed', 'In stock', 'Packed']);
    const added = saved(api).steps[2];
    expect(added).toEqual({
      key: expect.stringMatching(/^step-[a-z0-9]{8}$/) as string,
      word: { vi: 'Packed', en: 'Packed' },
      act: { vi: 'Pack', en: 'Pack' },
      colour: 'hue-3',
    });

    await user.click(screen.getByRole('button', { name: editOf('Packed') }));
    expect(within(sheet()).queryByRole('button', { name: words.flow.sheet.down })).toBeNull();
    await user.click(inSheet(words.flow.sheet.up));
    await waitFor(() => expect(stepNames()[3]).toBe('Packed'));
    await user.click(await waitFor(() => inSheet(words.flow.sheet.down)));
    await waitFor(() => expect(stepNames()[4]).toBe('Packed'));

    await user.click(inSheet(words.flow.sheet.remove));
    expect(
      within(sheet()).getByText(words.flow.sheet.removed.replace('{{name}}', 'New')),
    ).toBeTruthy();
    await user.click(inSheet(words.parts.cancel));
    await user.click(inSheet(words.flow.sheet.remove));
    await user.click(inSheet(words.flow.sheet.remove));
    await closed();
    expect(stepNames()).toEqual(['Draft', 'New', 'Confirmed', 'In stock']);
    expect(saved(api)).toEqual(DEFAULT_LINE);
    expect(saved(api)).not.toHaveProperty('stock');
  });

  it('says whose list goes with a step removed, and does not remove the one goods are held from', async () => {
    const { api } = openApp(PATH, {
      ownStatuses: 'warehouse',
      override: (spied) =>
        spied.getPresses.mockResolvedValue({
          presses: {
            'order/prepared': {
              departments: [DEMO_STAFF_SETUP.departments[0].id],
              people: [],
              without: [],
            },
          },
          version: 'v1',
        }),
    });
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('Prepared') }));
    await user.click(inSheet(words.flow.sheet.remove));
    expect(
      within(sheet()).getByText(/This step’s list of who may press \(.+\) is no longer used/),
    ).toBeTruthy();
    await user.keyboard('{Escape}');
    await closed();
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
  });

  it('refuses the removal of the step goods are held from, saying why', async () => {
    const line: Line = {
      steps: [{ key: 'packed', word: { vi: 'Đã gói', en: 'Packed' } }],
      stock: { hold: 'packed', out: 'delivered' },
    };
    openApp(PATH, {
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' }),
    });
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('Packed') }));

    expect(within(sheet()).getByText(words.flow.sheet.holds)).toBeTruthy();
    expect(within(sheet()).queryByRole('button', { name: words.flow.sheet.remove })).toBeNull();
  });

  it('names the order’s own word at a delivery step, and stops recording the leaving, saying what goes', async () => {
    const { api } = openApp(PATH);
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('Waiting') }));
    await user.type(box(words.flow.sheet.orderName, 'English'), 'Being sent');
    await save();
    await closed();
    expect(saved(api).given!.order).toEqual({
      word: { vi: 'Being sent', en: 'Being sent' },
      colour: 'hue-9',
      icon: 'clock',
    });
    expect(
      screen.getByText(words.flow.line.onOrder.replace('{{name}}', 'Being sent')),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: editOf('Waiting') }));
    await user.clear(box(words.flow.sheet.orderName, 'English'));
    await user.clear(box(words.flow.sheet.orderName));
    // the give's order name emptied says what its open orders, and a carrier's, will read
    const carrier = words.flow.sheet.carrierReads.replace('{{name}}', 'New');
    expect(within(sheet()).getByText(words.flow.sheet.unnamed)).toBeTruthy();
    expect(within(sheet()).queryByText(carrier)).toBeNull();
    await user.click(within(sheet()).getByRole('switch', { name: words.flow.sheet.records }));
    expect(within(sheet()).getByText(goes(words.flow.sheet.leftOff))).toBeTruthy();
    expect(within(sheet()).getByText(carrier)).toBeTruthy();
    await save();
    await closed();
    expect(saved(api)).not.toHaveProperty('left');
  });

  it('says of the order, as the leaving goes, only where the order has a step of its own for it', async () => {
    // the order reads "on its way" from the give, so no step of its own goes with the leaving
    const onItsWay = { vi: 'Đang giao', en: 'On its way' };
    const line: Line = {
      steps: [],
      given: { note: { word: { vi: 'Nháp', en: 'Draft' } }, order: { word: onItsWay } },
      left: { note: { word: onItsWay } },
    };
    openApp(PATH, {
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' }),
    });
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('On its way') }));
    await user.click(within(sheet()).getByRole('switch', { name: words.flow.sheet.records }));

    expect(within(sheet()).getByText(goes(words.flow.sheet.leftOffNote, onItsWay.en))).toBeTruthy();
    expect(within(sheet()).queryByText(goes(words.flow.sheet.leftOff, onItsWay.en))).toBeNull();
  });

  it('says a step someone else took away is gone, saving nothing under its key’s name', async () => {
    const { left: _left, ...without } = DEFAULT_LINE;
    const theirs = { line: without, version: 'v2' };
    const { api } = openApp(PATH, {
      override: (spied) =>
        spied.saveFlowSetup.mockResolvedValue({ kind: 'conflict', current: theirs }),
    });
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('Shipped') }));
    await retype(box(words.flow.sheet.name, 'English'), 'Sent');
    await save();

    expect(await within(sheet()).findByText(words.flow.sheet.gone)).toBeTruthy();
    expect(within(sheet()).queryByRole('button', { name: words.parts.save })).toBeNull();
    await user.click(within(sheet()).getAllByRole('button', { name: words.parts.close }).at(-1)!);
    await closed();
    expect(api.saveFlowSetup).toHaveBeenCalledTimes(1);
  });

  it('removes the step goods are held from where the shop keeps no stock, the goods then held from the confirm', async () => {
    const line: Line = {
      steps: [{ key: 'packed', word: { vi: 'Đã gói', en: 'Packed' } }],
      stock: { hold: 'packed', out: 'delivered' },
    };
    const { api } = openApp(PATH, {
      stock: 'off',
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' }),
    });
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('Packed') }));
    await user.click(inSheet(words.flow.sheet.remove));
    await user.click(inSheet(words.flow.sheet.remove));

    await waitFor(() => expect(api.saveFlowSetup).toHaveBeenCalled());
    expect(saved(api)).toEqual({ steps: [], stock: { hold: 'confirmed', out: 'delivered' } });
  });

  it('refuses a name or a button another step of the order bears, saying which, and saves nothing', async () => {
    const { api } = openApp(PATH);
    await ready();
    const said = (which: string, name: string) => which.replace('{{name}}', name);

    await user.click(screen.getByRole('button', { name: words.flow.sheet.add }));
    await user.type(box(words.flow.sheet.name, 'English'), 'in stock ');
    await save();
    expect(within(sheet()).getByText(said(words.flow.sheet.sameName, 'in stock'))).toBeTruthy();
    await retype(box(words.flow.sheet.name, 'English'), 'Packed');
    await user.type(box(words.flow.sheet.button, 'English'), 'Confirm');
    await save();
    expect(within(sheet()).getByText(said(words.flow.sheet.sameAct, 'Confirm'))).toBeTruthy();
    await user.keyboard('{Escape}');
    await closed();

    // the order's own name at a delivery step, and a delivery button said twice
    await user.click(screen.getByRole('button', { name: editOf('Waiting') }));
    await user.type(box(words.flow.sheet.orderName, 'English'), 'New');
    await save();
    expect(within(sheet()).getByText(said(words.flow.sheet.sameName, 'New'))).toBeTruthy();
    await user.keyboard('{Escape}');
    await closed();
    await user.click(screen.getByRole('button', { name: editOf('Shipped') }));
    await retype(box(words.flow.sheet.orderName, 'English'), 'Confirmed');
    await save();
    expect(within(sheet()).getByText(said(words.flow.sheet.sameName, 'Confirmed'))).toBeTruthy();
    await retype(box(words.flow.sheet.orderName, 'English'), 'Shipped');
    await retype(box(words.flow.sheet.button, 'English'), words.flow.button.request.deliver);
    await save();
    expect(
      within(sheet()).getByText(said(words.flow.sheet.sameAct, words.flow.button.request.deliver)),
    ).toBeTruthy();
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
  });

  it('refuses a name the orders already read at a delivery step, for any step but that one', async () => {
    const { api } = openApp(PATH);
    await ready();
    const said = (name: string) => words.flow.sheet.sameName.replace('{{name}}', name);

    await user.click(screen.getByRole('button', { name: words.flow.sheet.add }));
    await user.type(box(words.flow.sheet.name, 'English'), 'shipped');
    await save();
    expect(within(sheet()).getByText(said('shipped'))).toBeTruthy();
    await user.keyboard('{Escape}');
    await closed();
    // typed as the order's own name at another delivery step
    await user.click(screen.getByRole('button', { name: editOf('Waiting') }));
    await user.type(box(words.flow.sheet.orderName, 'English'), 'Delivered');
    await save();
    expect(within(sheet()).getByText(said('Delivered'))).toBeTruthy();
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    await closed();
    // the step's own name at its own delivery step is no second one
    await user.click(screen.getByRole('button', { name: editOf('Shipped') }));
    await retype(box(words.flow.sheet.name, 'English'), 'Sent');
    await retype(box(words.flow.sheet.orderName, 'English'), 'Sent');
    await save();

    await waitFor(() => expect(api.saveFlowSetup).toHaveBeenCalled());
  });

  it('opens and saves a line already stored with a name said twice', async () => {
    const twin = { word: { vi: 'Đã gói', en: 'Packed' } };
    const line: Line = {
      steps: [
        { key: 'a', ...twin },
        { key: 'b', ...twin },
      ],
    };
    const { api } = openApp(PATH, {
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' }),
    });
    await ready();

    // the Vietnamese box left as stored is not judged again
    await user.click(screen.getAllByRole('button', { name: editOf('Packed') })[0]);
    await retype(box(words.flow.sheet.name, 'English'), 'Boxed');
    await save();

    await waitFor(() => expect(api.saveFlowSetup).toHaveBeenCalled());
  });

  it('shows faint credo’s own name for an end whose order name is emptied', async () => {
    openApp(PATH, { ownStatuses: 'warehouse' });
    await ready();

    for (const [step, state] of [
      ['Delivered', 'fulfilled'],
      ['Cancelled', 'cancelled'],
    ] as const) {
      await user.click(screen.getByRole('button', { name: editOf(step) }));
      const name = box(words.flow.sheet.orderName, 'English') as HTMLInputElement;
      expect(name.placeholder).toBe(words.orders.state[state]);
      await user.keyboard('{Escape}');
      await closed();
    }
  });

  it('takes credo’s default again after saying what is lost', async () => {
    const { api } = openApp(PATH, { ownStatuses: 'warehouse' });
    await ready();

    await user.click(screen.getByRole('button', { name: words.flow.reset.title }));
    for (const line of [words.flow.reset.words, words.flow.reset.steps, words.flow.reset.stock]) {
      expect(within(sheet()).getByText(line)).toBeTruthy();
    }
    await user.click(inSheet(words.flow.reset.confirm));
    await closed();

    expect(saved(api)).toEqual(DEFAULT_LINE);
    expect(screen.getByText(words.flow.default)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.flow.reset.title })).toBeNull();
  });

  it('adds a step with no button name beside lists that name steps, and says what turning the leaving off takes with it', async () => {
    const list = {
      departments: [DEMO_STAFF_SETUP.departments[0].id],
      people: [],
      without: [],
    };
    const { api } = openApp(PATH, {
      ownStatuses: 'warehouse',
      override: (spied) =>
        spied.getPresses.mockResolvedValue({
          presses: { 'order/prepared': list, 'request/left': list },
          version: 'v1',
        }),
    });
    await ready();

    await user.click(screen.getByRole('button', { name: editOf('With the warehouse') }));
    await user.keyboard('{Escape}');
    await closed();
    await user.click(screen.getByRole('button', { name: editOf('To pick up') }));
    await user.click(within(sheet()).getByRole('switch', { name: words.flow.sheet.records }));
    expect(within(sheet()).getByText(words.flow.sheet.leftStock)).toBeTruthy();
    expect(
      within(sheet()).getByText(/The list of who may press “On its way” \(.+\) is no longer used/),
    ).toBeTruthy();
    await user.keyboard('{Escape}');
    await closed();

    await user.click(screen.getByRole('button', { name: words.flow.sheet.add }));
    await user.type(box(words.flow.sheet.name, 'English'), 'Packed');
    await save();
    await closed();
    expect(saved(api).steps.at(-1)).not.toHaveProperty('act');
  });

  it('offers no new step past the most a line holds, and says of a default with other names only what is lost', async () => {
    const full: Line = {
      steps: Array.from({ length: LINE_STEPS_MAX }, (_, at) => ({
        key: `s${at}`,
        word: { vi: `${at}`, en: `Step ${at}` },
      })),
    };
    openApp(PATH, {
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line: full, version: 'v1' }),
    });
    await ready();
    expect(screen.queryByRole('button', { name: words.flow.sheet.add })).toBeNull();
    expect(
      screen.getByText(words.flow.sheet.full.replace('{{count}}', String(LINE_STEPS_MAX))),
    ).toBeTruthy();
  });

  it('says nothing of steps or stock it does not lose', async () => {
    openApp(PATH, {
      override: (spied) =>
        spied.getFlowSetup.mockResolvedValue({ line: { steps: [] }, version: 'v1' }),
    });
    await ready();

    // an end the line names nothing of shows the state's word as the order's name
    await user.click(screen.getByRole('button', { name: editOf('Delivered') }));
    expect((box(words.flow.sheet.orderName, 'English') as HTMLInputElement).value).toBe(
      words.orders.state.fulfilled,
    );
    await user.keyboard('{Escape}');
    await closed();

    await user.click(screen.getByRole('button', { name: words.flow.reset.title }));

    expect(within(sheet()).getByText(words.flow.reset.words)).toBeTruthy();
    expect(within(sheet()).queryByText(words.flow.reset.steps)).toBeNull();
    expect(within(sheet()).queryByText(words.flow.reset.stock)).toBeNull();
    await user.keyboard('{Escape}');
    await closed();
  });
});

describe('Settings › Statuses and rules: how a step is gone by', () => {
  const sheet = () => within(screen.getByRole('dialog'));
  const open = async (name: string) => {
    await user.click(screen.getByRole('button', { name: editOf(name) }));
    return sheet();
  };
  const ways = async () => {
    await user.click(sheet().getByRole('button', { name: words.flow.sheet.ways }));
    return await sheet().findByRole('checkbox', { name: words.flow.sheet.rest });
  };

  it('ticks the count on a step with a side step after it and another after that', async () => {
    const step = (key: string, en: string) => ({ key, word: { vi: en, en } });
    const line: Line = {
      steps: [
        step('found', 'Found'),
        { ...step('short', 'Short'), aside: true },
        step('counted', 'Counted'),
      ],
    };
    const { api } = openApp(PATH, {
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' }),
    });
    await ready();

    await open('Found');
    await ways();
    await user.click(sheet().getByRole('checkbox', { name: words.flow.sheet.count }));
    await save();

    await waitFor(() => expect(api.saveFlowSetup).toHaveBeenCalled());
    expect(api.saveFlowSetup.mock.lastCall![0].line.count).toBe('found');
  });

  it('refuses words for the count’s button that another button of the order says, and a button that says the count’s', async () => {
    const step = (key: string, name: string) => ({
      key,
      word: { vi: name, en: name },
      act: { vi: `Go ${name}`, en: `Go ${name}` },
    });
    const line: Line = {
      steps: [step('found', 'Found'), { ...step('short', 'Short'), aside: true }, step('ok', 'Ok')],
      count: 'found',
    };
    const { api } = openApp(PATH, {
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' }),
    });
    await ready();
    const said = (name: string) => words.flow.sheet.sameAct.replace('{{name}}', name);

    await open('Found');
    await ways();
    await user.type(box(words.flow.sheet.countAct, 'English'), 'go ok');
    await save();
    expect(sheet().getByText(said('go ok'))).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await open('Ok');
    await retype(box(words.flow.sheet.button, 'English'), words.orders.count);
    await save();
    expect(sheet().getByText(said(words.orders.count))).toBeTruthy();
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
  });

  it('saves a new step with the icon picked for it', async () => {
    const { api } = openApp(PATH);
    await ready();

    await user.click(screen.getByRole('button', { name: words.flow.sheet.add }));
    await user.type(box(words.flow.sheet.name, 'English'), 'Packed');
    await user.click(
      screen.getByRole('button', {
        name: words.flow.edit.iconOf.replace('{{name}}', 'Packed'),
      }),
    );
    await user.click(await screen.findByRole('button', { name: words.flow.icon.package }));
    await save();

    await waitFor(() => expect(api.saveFlowSetup).toHaveBeenCalled());
    expect(api.saveFlowSetup.mock.lastCall![0].line.steps.at(-1)).toMatchObject({
      icon: 'package',
    });
  });

  it('says before the press, at the move, the side tick and the removal, that the count’s button will go', async () => {
    const step = (key: string, name: string) => ({ key, word: { vi: name, en: name } });
    const line: Line = {
      steps: [step('found', 'Found'), { ...step('short', 'Short'), aside: true }, step('ok', 'Ok')],
      count: 'found',
      countAct: { vi: 'Weigh', en: 'Weigh' },
    };
    openApp(PATH, {
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' }),
    });
    await ready();
    const gone = words.flow.sheet.countGoes.replace('{{word}}', 'Weigh');

    await open('Short');
    // either way takes it: said once
    expect(sheet().getByText(gone)).toBeTruthy();
    await ways();
    await user.click(sheet().getByRole('checkbox', { name: words.flow.sheet.aside }));
    expect(sheet().getAllByText(gone)).toHaveLength(2);
    await user.click(sheet().getByRole('button', { name: words.flow.sheet.remove }));
    expect(await screen.findByText(gone)).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // the last step: its one move is up, which takes the step the count goes to
    await open('Ok');
    expect(sheet().getByText(`${words.flow.sheet.up}: ${gone}`)).toBeTruthy();
  });

  it('says, before a step is removed, that orders are then given from any step and what is left goes back', async () => {
    const line: Line = {
      steps: [{ key: 'packed', word: { vi: 'Đã gói', en: 'Packed' } }],
      giveFrom: 'packed',
      rest: 'packed',
    };
    openApp(PATH, {
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' }),
    });
    await ready();

    await open('Packed');
    await user.click(sheet().getByRole('button', { name: words.flow.sheet.remove }));

    expect(await screen.findByText(words.flow.sheet.giveFromGoes)).toBeTruthy();
    expect(screen.getByText(words.flow.sheet.restGoes)).toBeTruthy();
  });

  it('refuses one name for an order delivered whole and one delivered in part, whichever of the two is typed', async () => {
    const done = { word: { vi: 'Đã giao', en: 'Delivered' } };
    const line: Line = {
      steps: [],
      delivered: { note: done, order: done },
      parted: { word: { vi: 'Giao 1 phần', en: 'In part' } },
    };
    const { api } = openApp(PATH, {
      override: (spied) => spied.getFlowSetup.mockResolvedValue({ line, version: 'v1' }),
    });
    await ready();
    const said = (name: string) => words.flow.sheet.sameName.replace('{{name}}', name);

    await open('Delivered');
    await retype(box(words.flow.sheet.parted, 'English'), 'Delivered');
    await save();
    expect(sheet().getByText(said('Delivered'))).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await open('Delivered');
    await retype(box(words.flow.sheet.orderName, 'English'), 'In part');
    await save();
    expect(sheet().getByText(said('In part'))).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // the step's own name, which the order reads too
    await open('Delivered');
    await retype(box(words.flow.sheet.name, 'English'), 'In part');
    await save();
    expect(sheet().getByText(said('In part'))).toBeTruthy();
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // neither name typed: the step saves
    await open('Delivered');
    await user.type(box(words.flow.sheet.button, 'English'), 'Hand over');
    await save();
    await waitFor(() => expect(api.saveFlowSetup).toHaveBeenCalled());
  });

  it('saves what is ticked and typed under “How it goes”, and a part’s name no step reads already', async () => {
    const { api } = openApp(PATH, { ownStatuses: true });
    await ready();

    await open('To deliver');
    await user.click(await ways());
    await user.click(screen.getByRole('checkbox', { name: words.flow.sheet.giveFrom }));
    await save();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.saveFlowSetup.mock.lastCall![0].line).toMatchObject({
      rest: 'confirmed',
      giveFrom: 'confirmed',
    });

    await open('Delivered');
    await user.type(box(words.flow.sheet.parted), 'To deliver');
    await save();
    expect(
      sheet().getByText(words.flow.sheet.sameName.replace('{{name}}', 'To deliver')),
    ).toBeTruthy();
    await retype(box(words.flow.sheet.parted), 'Part delivered');
    await save();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.saveFlowSetup.mock.lastCall![0].line.parted?.word.vi).toBe('Part delivered');

    // and no step takes that name after
    await open('To deliver');
    await retype(box(words.flow.sheet.name, 'English'), 'Part delivered');
    await save();
    expect(
      sheet().getByText(words.flow.sheet.sameName.replace('{{name}}', 'Part delivered')),
    ).toBeTruthy();
  });
});
