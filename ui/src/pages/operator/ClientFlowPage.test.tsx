import { ALL_SHOWN, DEFAULT_LINE, type Line } from '@credo/shared';
import { DEMO_CODE, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { newId } from '../../ids';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const NAME = 'Minh Phát';
const PATH = `/operator/clients/${DEMO_CODE}/flow`;
const open = (options: Parameters<typeof openApp>[1] = {}, path = PATH) =>
  openApp(path, { operator: true, ...options });

describe('a client’s statuses and rules, for the operator', () => {
  it('own-statuses#flow-screen: names the group, says it is saved in the root’s place, and leads back to the company', async () => {
    const { api } = open({
      override: (spied) =>
        spied.getSettingsShown.mockResolvedValue({
          shown: { ...ALL_SHOWN, customers: false },
          version: null,
        }),
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.flow.name }),
    ).toBeTruthy();
    expect(await screen.findByText(words.settings.rootTag)).toBeTruthy();
    expect(screen.queryByText(/in place of the root/)).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(
      screen
        .getAllByRole('link', { name: NAME })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}`]);
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect(api.getFlow).toHaveBeenCalledWith(DEMO_CODE);
  });

  it('own-statuses#flow-screen: reads a company that set nothing as the default, each of today’s statuses with its key', async () => {
    open();

    expect(await screen.findByText(words.flow.default)).toBeTruthy();
    expect(screen.getByRole('list', { name: words.flow.kind.order })).toBeTruthy();
    expect(screen.getAllByText('draft').length).toBeGreaterThan(0);
  });

  it('own-statuses#flow-screen: shows the company’s own statuses with each status’s key beside its word, the file’s', async () => {
    open({ ownStatuses: 'hand' });

    const orders = await screen.findByRole('list', { name: words.flow.kind.order });
    expect(screen.queryByText(words.flow.default)).toBeNull();
    expect(within(orders).getAllByText('on-the-way').length).toBeGreaterThan(0);
    expect(within(orders).getAllByText('On its way').length).toBeGreaterThan(0);
    expect(
      within(screen.getByRole('list', { name: words.flow.kind.request })).getAllByText('left')
        .length,
    ).toBeGreaterThan(0);
  });

  it('own-statuses#flow-screen: says why a stored line is refused, in the settings file’s words, above the map as far as it can be drawn', async () => {
    open({
      override: (api) => {
        api.getFlow.mockResolvedValue({
          line: DEFAULT_LINE,
          version: 'v1',
          problem: 'hold at packed',
        });
      },
    });

    const message = await screen.findByRole('alert');
    expect(message.textContent).toBe(
      words.settings.file.flow
        .replace('{{why}}', words.settings.file.flowWhy.hold)
        .replace('{{at}}', 'packed'),
    );
    expect(screen.getByRole('list', { name: words.flow.kind.order })).toBeTruthy();
  });

  it('own-statuses#flow-screen: says a reason it has no word for as it is written, and a place that is not named as none', async () => {
    open({
      override: (api) => {
        api.getFlow.mockResolvedValue({ line: DEFAULT_LINE, version: 'v1', problem: 'newer' });
      },
    });

    const message = await screen.findByRole('alert');
    expect(message.textContent).toBe(
      words.settings.file.flow.replace('{{why}}', 'newer').replace('{{at}}', ''),
    );
  });

  it('own-statuses#flow-screen: says a company that is not in the list is not, with the way back', async () => {
    open({}, '/operator/clients/nothere/flow');

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
  });
});

describe('who presses each step, on the operator’s page of a company’s statuses', () => {
  const who = words.flow.who;
  const kho = DEMO_STAFF_SETUP.departments.find((one) => one.name === 'Kho')!.id;
  const line = (said: string) => who.line.replace('{{who}}', said);
  const counted = (count: number) => who.members.replace('{{count}}', String(count));
  const held = {
    presses: {
      'order/confirmed': { departments: [kho], people: 2, without: 1 },
      'order/cancelled': { departments: [newId()], people: 0, without: 0 },
    },
    version: null,
  };
  // two presses stand at the cancelled step, so each line names its button
  const cancelled = who.lineOf.replace('{{button}}', 'Cancel').replace('{{who}}', who.owner);
  const confirmed = line(`Kho, ${counted(2)}, ${who.without.replace('{{names}}', counted(1))}`);
  const radio = (name: string) => screen.getByRole('radio', { name: new RegExp(name) });
  const save = () => user.click(screen.getByRole('button', { name: words.parts.save }));

  it('says each list by its departments and counts, and saves a department keeping the people and every other list', async () => {
    const { api } = open({
      override: (spied) => spied.getClientPresses.mockResolvedValue(held),
    });

    expect(await screen.findByRole('button', { name: cancelled })).toBeTruthy();
    expect(screen.getByText(who.nobodyLeft)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: confirmed }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).queryByRole('radio', { name: new RegExp(who.people) })).toBeNull();
    expect(within(sheet).getByText(counted(2))).toBeTruthy();
    expect(within(sheet).getByText(who.without.replace('{{names}}', counted(1)))).toBeTruthy();
    // the console knows no owner by name: their row stands ticked and locked
    const owner = within(sheet).getByRole<HTMLInputElement>('checkbox', { name: who.ownerRow });
    expect([owner.checked, owner.disabled]).toEqual([true, true]);
    expect(within(sheet).getByText(who.pressesAlways)).toBeTruthy();
    await user.click(within(sheet).getByRole('checkbox', { name: 'Kho' }));
    await save();

    // departments alone go back: the people are the server's to keep
    expect(api.setClientPresses).toHaveBeenCalledExactlyOnceWith(DEMO_CODE, {
      presses: {
        'order/confirmed': { departments: [] },
        'order/cancelled': { departments: held.presses['order/cancelled'].departments },
      },
      version: null,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says in the line itself when the order’s end is pressed, where both buttons of the step bear one name', async () => {
    const act = { vi: 'Đã giao', en: 'Delivered' };
    const { note, order } = DEFAULT_LINE.delivered!;
    const twin = {
      ...DEFAULT_LINE,
      delivered: { note: { ...note!, act }, order: { ...order!, act } },
    };
    open({
      override: (spied) => spied.getFlow.mockResolvedValue({ line: twin, version: 'v1' }),
    });

    const second = who.lineOfOutside
      .replace('{{button}}', act.en)
      .replace('{{who}}', who.everybody);
    expect(await screen.findByRole('button', { name: second })).toBeTruthy();
    expect(screen.queryByText(who.outside)).toBeNull();

    // its sheet says which of the two presses it is
    await user.click(screen.getByRole('button', { name: second }));
    const title = who.titleOutside.replace('{{button}}', act.en);
    expect(screen.getByRole('dialog', { name: title })).toBeTruthy();
  });

  it('takes a list off, and says a save that failed or met a newer one in the sheet', async () => {
    const { api } = open({
      override: (spied) => {
        spied.getClientPresses.mockResolvedValue(held);
        spied.setClientPresses.mockRejectedValueOnce(new ApiError(503)).mockResolvedValueOnce({
          kind: 'conflict',
          current: { presses: {}, version: 'newer-version' },
        });
      },
    });

    await user.click(await screen.findByRole('button', { name: cancelled }));
    await user.click(radio(who.everybody));
    // a list that names nobody has nobody to take off
    expect(screen.queryByText(who.dropped.replace('{{count}}', '0'))).toBeNull();
    await save();
    expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();
    expect(api.setClientPresses.mock.calls[0][1].presses).toEqual({
      'order/confirmed': { departments: [kho] },
    });
    await save();

    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: confirmed })).toBeNull();
  });

  it('says how many chosen people go with the list, as everybody with the right is chosen', async () => {
    open({ override: (spied) => spied.getClientPresses.mockResolvedValue(held) });
    const gone = who.dropped.replace('{{count}}', '2');

    await user.click(await screen.findByRole('button', { name: confirmed }));
    expect(screen.queryByText(gone)).toBeNull();
    await user.click(radio(who.everybody));

    expect(screen.getByText(gone)).toBeTruthy();
  });

  it('sends no person on the save after a 409, so whoever the owner left out meanwhile stays out', async () => {
    const newer = {
      presses: { 'order/confirmed': { departments: [kho], people: 2, without: 2 } },
      version: 'newer-version',
    };
    const { api } = open({
      override: (spied) => {
        spied.getClientPresses.mockResolvedValue(held);
        spied.setClientPresses
          .mockResolvedValueOnce({ kind: 'conflict', current: newer })
          .mockResolvedValueOnce({ kind: 'saved', doc: newer });
      },
    });

    await user.click(await screen.findByRole('button', { name: confirmed }));
    await save();
    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    await save();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.setClientPresses.mock.calls[1][1]).toEqual({
      presses: { 'order/confirmed': { departments: [kho] } },
      version: 'newer-version',
    });
  });

  it('opens a delivery note’s step, and has nothing chosen there until a department is', async () => {
    open();

    const notes = await screen.findByRole('list', { name: words.flow.kind.request });
    const cancel = await within(notes).findAllByRole('button', { name: line(who.everybody) });
    await user.click(cancel.at(-1)!);
    await user.click(radio(who.departments));
    expect(screen.getByText(who.nobody)).toBeTruthy();
  });

  it('draws no line of who may press for a company with no department, keeps a step’s other notes, and keeps the line where a list is held', async () => {
    const none = (spied: Spied) =>
      spied.getClientStaffSetup.mockResolvedValue({
        setup: { departments: [], positions: [], extra: {} },
        version: '',
        people: { departments: {}, positions: {} },
        stepsSet: false,
      });
    const first = open({ override: none });

    expect(await screen.findByText(who.outside)).toBeTruthy();
    expect(screen.queryByText(line(who.everybody))).toBeNull();
    // the delivery's report is its driver's alone, which is no default to leave out
    const driver = new RegExp(`${who.driverOnly}$`);
    expect(screen.getByText(driver)).toBeTruthy();
    expect(screen.queryByRole('button', { name: driver })).toBeNull();
    expect(first.api.getClientStaffSetup).toHaveBeenCalledWith(DEMO_CODE);
    first.unmount();

    open({
      override: (spied) => {
        none(spied);
        spied.getClientPresses.mockResolvedValue(held);
      },
    });
    expect(
      (await screen.findAllByRole('button', { name: /^Who may press/ })).length,
    ).toBeGreaterThan(0);
  });
});

describe('a step, renamed by the operator', () => {
  it('saves the company’s line over the version read, in the languages the company uses', async () => {
    const { api } = open();
    const edit = words.flow.sheet.edit.replace('{{name}}', 'In stock');

    await user.click(await screen.findByRole('button', { name: edit }));
    const boxes = within(screen.getByRole('dialog')).getAllByRole('textbox');
    await user.clear(boxes[0]);
    await user.type(boxes[0], 'Đã soạn');
    await user.click(screen.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const [code, request] = api.setFlow.mock.calls[0];
    expect(code).toBe(DEMO_CODE);
    expect(request.version).toBeNull();
    expect(JSON.stringify(request.line)).toContain('Đã soạn');
    expect(api.getClientSettings).toHaveBeenCalledWith(DEMO_CODE);
  });

  it('adds and removes a step too, saying whose list goes with it', async () => {
    const kho = DEMO_STAFF_SETUP.departments.find((one) => one.name === 'Kho')!.id;
    const { api } = open({
      override: (spied) =>
        spied.getClientPresses.mockResolvedValue({
          presses: { 'order/ready': { departments: [kho], people: 0, without: 0 } },
          version: null,
        }),
    });
    const edit = words.flow.sheet.edit.replace('{{name}}', 'In stock');

    await user.click(await screen.findByRole('button', { name: edit }));
    const remove = () =>
      within(screen.getByRole('dialog')).getByRole('button', { name: words.flow.sheet.remove });
    await user.click(remove());
    expect(
      within(screen.getByRole('dialog')).getByText(
        words.flow.sheet.listGoes.replace('{{who}}', 'Kho'),
      ),
    ).toBeTruthy();
    await user.click(remove());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.setFlow.mock.calls[0][1].line.steps.map(({ key }) => key)).toEqual(['accepted']);

    await user.click(screen.getByRole('button', { name: words.flow.sheet.add }));
    await user.type(within(screen.getByRole('dialog')).getAllByRole('textbox')[0], 'Đã gói');
    await user.click(screen.getByRole('button', { name: words.parts.save }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.setFlow.mock.calls[1][1].line.steps).toHaveLength(2);
  });
});

describe('the two stock choices, on the operator’s page', () => {
  const line: Line = {
    steps: [{ key: 'packed', word: { vi: 'Đã gói', en: 'Packed' } }],
    stock: { hold: 'packed', out: 'delivered' },
  };
  const edit = words.flow.sheet.edit.replace('{{name}}', 'Packed');
  const sheet = () => screen.getByRole('dialog');
  const held = (spied: Spied) => {
    spied.getFlow.mockResolvedValue({ line, version: 'v1' });
    spied.setFlow.mockImplementation((_code, request) =>
      Promise.resolve({ kind: 'saved', doc: { line: request.line, version: 'v2' } }),
    );
  };

  it('are set there, so a step goods are held from can be freed and removed', async () => {
    const { api } = open({ override: held });

    await user.click(await screen.findByRole('button', { name: edit }));
    expect(within(sheet()).getByText(words.flow.sheet.holdsHere)).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('radio', { name: words.flow.stock.never }));

    await waitFor(() => expect(api.setFlow).toHaveBeenCalledOnce());
    expect(api.setFlow).toHaveBeenCalledWith(DEMO_CODE, {
      line: { ...line, stock: { hold: null, out: 'delivered' } },
      version: 'v1',
    });
    await user.click(screen.getByRole('button', { name: edit }));
    expect(within(sheet()).getByRole('button', { name: words.flow.sheet.remove })).toBeTruthy();
  });

  it('are not drawn where the company keeps no stock, and no step is held back from removal', async () => {
    open({ stock: 'off', override: held });

    await user.click(await screen.findByRole('button', { name: edit }));

    expect(within(sheet()).getByRole('button', { name: words.flow.sheet.remove })).toBeTruthy();
    expect(within(sheet()).queryByText(words.flow.sheet.holdsHere)).toBeNull();
    expect(screen.queryByRole('switch', { name: words.flow.stock.switch })).toBeNull();
  });
});
