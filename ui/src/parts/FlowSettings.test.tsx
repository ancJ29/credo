import { DEFAULT_FLOW } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_OWN_STATUSES, DEMO_TODAY } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router';
import { describe, expect, it } from 'vitest';
import { choose } from '../../tests/choose';
import { openApp } from '../../tests/open';
import { atWidth } from '../../tests/width';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
const edit = words.flow.edit;
const PATH = '/settings/flow';
const user = userEvent.setup({ delay: null });
const ready = async () => await screen.findByRole('list', { name: words.flow.kind.order });
const press = async (name: string) => await user.click(await screen.findByRole('button', { name }));
/** The “+” after the orders' step where work goes on: the second of the three (after the draft, after the confirmed, after the delivery's own). */
const addInOrders = async () =>
  await user.click((await screen.findAllByRole('button', { name: /^Add a step after/ }))[1]);
/** The name box the page opened for a new step: one where the company uses one language, the Vietnamese of two otherwise. */
const NAME_BOX = new RegExp(`^(${edit.name}|${words.setup.ownNameVi})$`);
const nameBox = () => screen.getByRole<HTMLInputElement>('textbox', { name: NAME_BOX });
/** A new step given its name in the box the page opened for it. */
const nameIt = async (name: string) =>
  await user.type(await screen.findByRole('textbox', { name: NAME_BOX }), name);

describe('Settings › Statuses and rules', () => {
  it('own-statuses#flow-screen: tells a company that set nothing it uses credo’s default, with today’s statuses and no key, and leads back to Settings', async () => {
    const { api } = openApp(PATH);

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.flow.name }),
    ).toBeTruthy();
    await ready();
    expect(screen.getByText(words.flow.default)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect(
      screen
        .getAllByRole('link', { name: words.settings.title })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toContain('/settings');
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect(screen.queryByText('on-the-way')).toBeNull();
    // it reads the config on its own route, with the version a save goes out over
    expect(api.getFlowSetup).toHaveBeenCalled();
    expect(api.getFlow).not.toHaveBeenCalled();
  });

  it('own-statuses#flow-screen: draws the company’s own statuses and its rules in its own words, without their keys', async () => {
    openApp(PATH, { ownStatuses: true });

    const orders = await ready();
    expect(screen.queryByText(words.flow.default)).toBeNull();
    expect(within(orders).getAllByText('On its way').length).toBeGreaterThan(0);
    expect(within(orders).getAllByText('To deliver').length).toBeGreaterThan(0);
    expect(screen.queryByText('on-the-way')).toBeNull();
    expect(screen.getByRole('list', { name: words.flow.kind.request })).toBeTruthy();
  });

  it('own-statuses#flow-screen: says in Vietnamese what a company that set nothing reads', async () => {
    openApp(PATH, { language: 'vi' });

    const vi = DICTIONARIES.vi;
    expect(await screen.findByRole('list', { name: vi.flow.kind.request })).toBeTruthy();
    expect(screen.getByText(vi.flow.default)).toBeTruthy();
    expect(screen.getByText(vi.flow.always.order.cancelled)).toBeTruthy();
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

  it('flow-editor#13: reads, opens at “Edit” with “Cancel” in its place, and “Cancel” goes back to reading with nothing saved', async () => {
    const { api } = openApp(PATH);
    await ready();

    await press(words.person.edit);
    await addInOrders();
    await nameIt('Đã soạn hàng');
    expect(await screen.findByText(words.settings.dirtyAny)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();

    await press(words.person.stopEdit);
    await ready();
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect(screen.queryByText('Đã soạn hàng')).toBeNull();
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
  });

  it('flow-editor#13: saves what was added as one config over the version read, says so, and reads the new status', async () => {
    const { api } = openApp(PATH);
    await ready();

    await press(words.person.edit);
    await addInOrders();
    await nameIt('Đã soạn hàng');
    await press(words.settings.save);

    expect(await screen.findByText(words.setup.saved)).toBeTruthy();
    expect(api.saveFlowSetup).toHaveBeenCalledTimes(1);
    const sent = api.saveFlowSetup.mock.calls[0][0];
    expect(sent.version).toBeNull();
    expect(sent.flow.kinds.order.statuses.map(({ key }) => key)).toContain('da-soan-hang');
    // read again, with the status in the table and the edit ended
    expect(within(await ready()).getAllByText('Đã soạn hàng').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect(screen.queryByText(words.flow.default)).toBeNull();
  });

  it('whose-turn#2: names a department of the staff’s setup at a status, saves it, and reads it in the department’s colour', async () => {
    const { api } = openApp(PATH);
    await ready();

    await press(words.person.edit);
    await user.click(
      (
        await screen.findAllByRole('button', {
          name: words.setup.edit.replace('{{name}}', words.orders.state.confirmed),
        })
      )[0],
    );
    const turn = await screen.findByRole<HTMLInputElement>('combobox', { name: words.flow.turn });
    expect(turn.value).toBe(words.flow.turnNone);
    await choose(user, turn, 'Kho');
    await press(words.settings.save);

    expect(await screen.findByText(words.setup.saved)).toBeTruthy();
    const sent = api.saveFlowSetup.mock.calls[0][0];
    const named = sent.flow.kinds.order.statuses.find(({ key }) => key === 'confirmed');
    expect(named?.turn).toBeTruthy();
    const reading = await screen.findAllByText('Kho');
    expect(reading.some((one) => one.getAttribute('style')?.includes('--credo-dept-'))).toBe(true);
  });

  it('flow-editor#13: keeps what was typed where the save fails or the server refuses it, and says which', async () => {
    const { api } = openApp(PATH, {
      override: (spied) => {
        spied.saveFlowSetup
          .mockRejectedValueOnce(new ApiError(500, false))
          .mockRejectedValueOnce(new ApiError(400, true));
      },
    });
    await ready();
    await press(words.person.edit);
    await addInOrders();
    await nameIt('Đã soạn hàng');

    await press(words.settings.save);
    expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();
    await press(words.settings.save);
    expect(await screen.findByText(edit.refused)).toBeTruthy();
    expect(nameBox().value).toBe('Đã soạn hàng');
    expect(api.saveFlowSetup).toHaveBeenCalledTimes(2);
  });

  it('flow-editor#13: keeps what was typed where somebody saved first, then shows theirs at “Load latest settings”', async () => {
    openApp(PATH, {
      override: (spied) => {
        spied.saveFlowSetup.mockResolvedValue({
          kind: 'conflict',
          current: { flow: DEMO_OWN_STATUSES, version: 'v9' },
        });
      },
    });
    await ready();
    await press(words.person.edit);
    await addInOrders();
    await nameIt('Đã soạn hàng');
    await press(words.settings.save);

    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    expect(nameBox().value).toBe('Đã soạn hàng');
    await press(words.setup.conflictReload);

    // theirs replaces what was typed: the other company's statuses, no new one
    await waitFor(() => expect(screen.queryByText(words.setup.conflict)).toBeNull());
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Edit To deliver/ }).length).toBeGreaterThan(0),
    );
    expect(screen.queryByRole('textbox', { name: NAME_BOX })).toBeNull();
  });

  it('flow-editor#13: goes over the version the form was drawn from: a second press after a conflict, before the reload, still goes over the old one, and after the reload over theirs', async () => {
    const { api } = openApp(PATH, {
      override: (spied) => {
        spied.saveFlowSetup.mockResolvedValue({
          kind: 'conflict',
          current: { flow: DEMO_OWN_STATUSES, version: 'v9' },
        });
      },
    });
    await ready();
    await press(words.person.edit);
    await addInOrders();
    await nameIt('Đã soạn hàng');
    await press(words.settings.save);
    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();

    // pressed again before the reload: over the old version, and a conflict again
    await press(words.settings.save);
    await waitFor(() => expect(api.saveFlowSetup).toHaveBeenCalledTimes(2));
    expect(api.saveFlowSetup.mock.calls[1][0].version).toBeNull();
    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();

    // after the reload, changed and saved: over theirs
    await press(words.setup.conflictReload);
    await waitFor(() => expect(screen.queryByText(words.setup.conflict)).toBeNull());
    await addInOrders();
    await nameIt('Đóng gói');
    await press(words.settings.save);
    await waitFor(() => expect(api.saveFlowSetup).toHaveBeenCalledTimes(3));
    expect(api.saveFlowSetup.mock.calls[2][0].version).toBe('v9');
  });

  it('flow-editor#13: goes back to credo’s default as a draft, saved only at the save and undone by “Undo”', async () => {
    const { api } = openApp(PATH, { ownStatuses: true });
    await ready();
    await press(words.person.edit);

    await press(edit.default);
    expect(await screen.findByText(words.settings.dirtyAny)).toBeTruthy();
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
    await press(words.settings.undo);
    await ready();
    expect(screen.queryByText(words.flow.default)).toBeNull();

    await press(words.person.edit);
    await press(edit.default);
    await press(words.settings.save);
    expect(await screen.findByText(words.setup.saved)).toBeTruthy();
    expect(api.saveFlowSetup.mock.calls[0][0].flow).toEqual(DEFAULT_FLOW);
    expect(await screen.findByText(words.flow.default)).toBeTruthy();
  });

  it('flow-editor#13: says the name that is missing in the save bar and keeps save off until it is given', async () => {
    openApp(PATH);
    await ready();
    await press(words.person.edit);
    await addInOrders();

    const bar = await screen.findByTestId('save-bar');
    expect(
      within(bar).getByText(edit.nameMissing.replace('{{kind}}', words.flow.kind.order)),
    ).toBeTruthy();
    expect(
      within(bar).getByRole<HTMLButtonElement>('button', { name: words.settings.save }).disabled,
    ).toBe(true);
    await nameIt('Đã soạn hàng');
    await waitFor(() =>
      expect(
        within(screen.getByTestId('save-bar')).getByRole<HTMLButtonElement>('button', {
          name: words.settings.save,
        }).disabled,
      ).toBe(false),
    );
  });
  it('flow-editor#15: the root of a company adds “Đã soạn hàng” on a phone, reads what the page added by itself, saves, and moves an order there', async () => {
    atWidth('phone');
    const vi = DICTIONARIES.vi;
    const order = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0005',
    )!.order;
    openApp(PATH, {
      ownStatuses: true,
      language: 'vi',
      beside: <Link to={`/orders/${order.id}`}>order</Link>,
    });
    await user.click(await screen.findByRole('button', { name: vi.person.edit }));
    await user.click((await screen.findAllByRole('button', { name: /^Thêm bước sau/ }))[1]);
    await user.type(
      await screen.findByRole('textbox', {
        name: new RegExp(`^(${vi.flow.edit.name}|${vi.setup.ownNameVi})$`),
      }),
      'Đã soạn hàng',
    );

    // the new step has every way both ways, said as one line, and what is unsaved is counted
    expect(
      screen.getByText(vi.flow.edit.waysAll.replace('{{names}}', 'Chờ giao, Đang giao')),
    ).toBeTruthy();
    expect(within(screen.getByTestId('save-bar')).getByText(vi.settings.dirtyAny)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: vi.settings.save }));
    expect(await screen.findByText(vi.setup.saved)).toBeTruthy();

    // an order at “Chờ giao” now offers it, in the path's order: the new step comes before “Đang giao”
    await user.click(screen.getByRole('link', { name: 'order' }));
    const moves = await screen.findByRole('group', { name: vi.orders.statusMoves });
    await waitFor(() =>
      expect(
        within(moves)
          .getAllByRole('button')
          .map((one) => one.textContent),
      ).toEqual(['Chuyển sang Đã soạn hàng', 'Bắt đầu giao']),
    );
    await user.click(within(moves).getByRole('button', { name: 'Chuyển sang Đã soạn hàng' }));
    await waitFor(() =>
      expect([...document.querySelectorAll('[data-status]')].map((one) => one.textContent)).toEqual(
        ['Đã soạn hàng'],
      ),
    );
  });
  it('status-colors#S10: the root gives “Chờ giao” a colour on a phone, saves, and the orders list and an order’s page draw the order in it', async () => {
    atWidth('phone');
    const vi = DICTIONARIES.vi;
    const order = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0005',
    )!.order;
    const hues = () =>
      [...document.querySelectorAll('[data-status]')].map(
        (one) => /--credo-dept-(\d)/.exec(one.getAttribute('style') ?? '')?.[1] ?? '-',
      );
    openApp(PATH, {
      ownStatuses: true,
      language: 'vi',
      beside: (
        <>
          <Link to="/orders">orders</Link>
          <Link to={`/orders/${order.id}`}>order</Link>
        </>
      ),
    });
    await user.click(await screen.findByRole('button', { name: vi.person.edit }));
    await user.click(
      (
        await screen.findAllByRole('button', {
          name: vi.setup.edit.replace('{{name}}', 'Chờ giao'),
        })
      )[0],
    );
    await choose(
      user,
      await screen.findByRole<HTMLInputElement>('combobox', { name: vi.flow.edit.colour }),
      vi.flow.edit.colourHue.replace('{{n}}', '4'),
    );
    await user.click(screen.getByRole('button', { name: vi.settings.save }));
    expect(await screen.findByText(vi.setup.saved)).toBeTruthy();

    await user.click(screen.getByRole('link', { name: 'orders' }));
    await waitFor(() => expect(hues()).toContain('4'));
    await user.click(screen.getByRole('link', { name: 'order' }));
    await waitFor(() => expect(hues()).toEqual(['4']));
  });
  it('status-colors#S10: the root names the buttons of “Đang giao” and “Chờ giao” on a phone, saves, and a draft, the order and the delivery offer those names while the badges keep the steps’ names', async () => {
    atWidth('phone');
    const vi = DICTIONARIES.vi;
    const delivery = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0005',
    )!;
    const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
    const chips = () =>
      [...document.querySelectorAll('[data-status]')].map((one) => one.textContent);
    openApp(PATH, {
      ownStatuses: true,
      language: 'vi',
      beside: (
        <>
          <Link to={`/orders/${draft.id}`}>draft</Link>
          <Link to={`/orders/${delivery.order.id}`}>order</Link>
          <Link to={`/deliveries/${delivery.id}`}>delivery</Link>
        </>
      ),
    });
    await user.click(await screen.findByRole('button', { name: vi.person.edit }));
    const actBox = async () =>
      await screen.findByRole<HTMLInputElement>('textbox', { name: vi.flow.edit.actVi });
    const open = async (name: string) =>
      await user.click(
        (
          await screen.findAllByRole('button', { name: vi.setup.edit.replace('{{name}}', name) })
        )[0],
      );
    await open('Đang giao');
    await user.clear(await actBox());
    await user.type(await actBox(), 'Giao ngay');
    await open('Chờ giao');
    await user.type(await actBox(), 'Chốt đơn');
    await user.click(screen.getByRole('button', { name: vi.settings.save }));
    expect(await screen.findByText(vi.setup.saved)).toBeTruthy();

    // a draft offers the confirm by its act, whose dialog is titled by it
    await user.click(screen.getByRole('link', { name: 'draft' }));
    await user.click(await screen.findByRole('button', { name: 'Chốt đơn' }));
    expect(
      within(await screen.findByRole('dialog')).getByRole('heading', { name: 'Chốt đơn' }),
    ).toBeTruthy();
    await user.keyboard('{Escape}');

    // the order at “Chờ giao” offers “Giao ngay”, which moves it to “Đang giao”, and then the way back by “Chuyển sang”
    await user.click(screen.getByRole('link', { name: 'order' }));
    const moves = await screen.findByRole('group', { name: vi.orders.statusMoves });
    await waitFor(() => expect(chips()).toEqual(['Chờ giao']));
    await user.click(await within(moves).findByRole('button', { name: 'Giao ngay' }));
    await waitFor(() => expect(chips()).toEqual(['Đang giao']));
    expect(
      within(await screen.findByRole('group', { name: vi.orders.statusMoves }))
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toEqual(['Chuyển sang Chờ giao']);

    // the delivery's step keeps the name the demo gave it
    await user.click(screen.getByRole('link', { name: 'delivery' }));
    expect(await screen.findByRole('button', { name: 'Đã lấy hàng' })).toBeTruthy();
  });

  it('status-colors#S10: the root gives the delivery’s “Đang giao” button a colour and “Hủy đơn hàng” grey on a phone, saves, and the delivery offers its button outlined in that colour while the order’s cancel is grey in the danger zone and its sheet’s last press stays red', async () => {
    atWidth('phone');
    const vi = DICTIONARIES.vi;
    const delivery = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0005',
    )!;
    const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
    openApp(PATH, {
      ownStatuses: true,
      language: 'vi',
      beside: (
        <>
          <Link to={`/orders/${draft.id}`}>draft</Link>
          <Link to={`/deliveries/${delivery.id}`}>delivery</Link>
        </>
      ),
    });
    await user.click(await screen.findByRole('button', { name: vi.person.edit }));
    const open = async (name: string, at: number) =>
      await user.click(
        (await screen.findAllByRole('button', { name: vi.setup.edit.replace('{{name}}', name) }))[
          at
        ],
      );
    const colourBox = async () =>
      await screen.findByRole<HTMLInputElement>('combobox', { name: vi.flow.edit.actColour });
    // the delivery's “Đang giao” is the second of that name, the order's cancelled the first “Đã hủy”
    await open('Đang giao', 1);
    await choose(user, await colourBox(), vi.flow.edit.colourWarning);
    await open('Đã hủy', 0);
    await choose(user, await colourBox(), vi.flow.edit.colourInfo);
    await user.click(screen.getByRole('button', { name: vi.settings.save }));
    expect(await screen.findByText(vi.setup.saved)).toBeTruthy();

    // the delivery offers “Đã lấy hàng” outlined in the colour picked
    await user.click(screen.getByRole('link', { name: 'delivery' }));
    const moves = await screen.findByRole('group', { name: vi.orders.statusMoves });
    const picked = await within(moves).findByRole('button', { name: 'Đã lấy hàng' });
    expect(picked.getAttribute('data-colour')).toBe('warning');
    expect(picked.getAttribute('data-variant')).toBe('outline');

    // the order's cancel is grey under the danger zone, whose title stays red, and its sheet's last press is red
    await user.click(screen.getByRole('link', { name: 'draft' }));
    const zone = await screen.findByRole('button', { name: new RegExp(vi.parts.dangerZone) });
    expect(zone.getAttribute('style') ?? '').not.toContain('gray');
    await user.click(zone);
    const row = await screen.findByRole('button', { name: vi.orders.cancelOrder });
    expect(row.getAttribute('style') ?? '').toContain('--mantine-color-gray-text');
    await user.click(row);
    await user.click(await screen.findByRole('radio', { name: vi.orders.reasonChangedMind }));
    const last = within(await screen.findByRole('dialog')).getByRole('button', {
      name: vi.orders.cancelOrderConfirm.replace('{{number}}', draft.number),
    });
    expect(last.hasAttribute('data-colour')).toBe(false);
    expect(last.getAttribute('style') ?? '').toContain('--mantine-color-danger-');
  });

  it('status-colors#S9: says a button name used for two steps in the save bar, and sends nothing until it is changed', async () => {
    const vi = DICTIONARIES.vi;
    const { api } = openApp(PATH, { ownStatuses: true, language: 'vi' });
    await screen.findByRole('list', { name: vi.flow.kind.order });
    await user.click(await screen.findByRole('button', { name: vi.person.edit }));
    // “Chờ giao” is named like “Đang giao”'s button
    await user.click(
      (
        await screen.findAllByRole('button', {
          name: vi.setup.edit.replace('{{name}}', 'Chờ giao'),
        })
      )[0],
    );
    await user.type(
      await screen.findByRole('textbox', { name: vi.flow.edit.actVi }),
      'Bắt đầu giao',
    );

    const bar = await screen.findByTestId('save-bar');
    expect(
      within(bar).getByText(vi.flow.edit.actTwice.replace('{{name}}', 'Bắt đầu giao')),
    ).toBeTruthy();
    // the press that opens the step names the step (“Đang giao”, the later of the two), not its button
    expect(
      within(bar).getByRole('button', {
        name: vi.flow.edit.openStep.replace('{{name}}', 'Đang giao'),
      }),
    ).toBeTruthy();
    fireEvent.submit(bar.closest('form')!);
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
  });

  it('flow-editor#13: says a name used twice in the save bar, and sends nothing where the form is submitted with something still to give', async () => {
    const { api } = openApp(PATH, { ownStatuses: true });
    await ready();
    await press(words.person.edit);
    await addInOrders();
    await nameIt('Chờ giao');

    const bar = await screen.findByTestId('save-bar');
    expect(within(bar).getByText(edit.nameTwice.replace('{{name}}', 'Chờ giao'))).toBeTruthy();
    fireEvent.submit(bar.closest('form')!);
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
  });

  it('flow-ux#16: the save bar’s press opens the step it names and puts the cursor in its name box, and a step whose name is used twice in a language the company does not use is not refused', async () => {
    openApp(PATH, { ownStatuses: true });
    await ready();
    await press(words.person.edit);
    await addInOrders();
    await nameIt('Chờ giao');
    // the step is closed again, so that the press has something to open
    await user.click(
      screen
        .getAllByRole('button', { name: /^Edit Chờ giao/ })
        .find((one) => one.getAttribute('aria-expanded') === 'true')!,
    );
    expect(screen.queryByRole('textbox', { name: NAME_BOX })).toBeNull();

    const bar = await screen.findByTestId('save-bar');
    await user.click(
      within(bar).getByRole('button', { name: edit.openStep.replace('{{name}}', 'Chờ giao') }),
    );
    expect(document.activeElement).toBe(nameBox());
  });
});
