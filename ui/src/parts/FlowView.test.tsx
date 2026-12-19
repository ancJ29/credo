import { DEFAULT_FLOW, type FlowConfig, type FlowKinds } from '@credo/shared';
import { DEMO_OWN_STATUSES, DEMO_PREPARED, DEMO_WAREHOUSE } from '@credo/shared/demo';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { SAMPLE_DEPARTMENTS, TURN_FLOW } from '../design-system/flowSample';
import { FlowPath } from './FlowPath';
import { FlowView } from './FlowView';

const words = DICTIONARIES.vi;
const flow = words.flow;
const states = words.orders.state;

afterEach(() => atWidth('wide'));

/** One kind's card: its list of steps, named by the kind. */
const pathOf = (kind: 'order' | 'request') => screen.getByRole('list', { name: flow.kind[kind] });
const stepOf = (list: HTMLElement, name: string) => {
  const found = within(list)
    .getAllByText(name)
    .map((one) => one.closest('li'))
    .find((one) => one !== null);
  return within(found!);
};

describe('FlowView, whose turn', () => {
  it('whose-turn#2: says at a step whose turn it is, in the department’s colour, and says nothing where the page knows no department or a department is gone', () => {
    draw(<FlowView config={TURN_FLOW} departments={SAMPLE_DEPARTMENTS} />, 'vi');
    const sayings = within(pathOf('order')).getAllByText(new RegExp(`^${flow.turn}:`));
    expect(sayings).toHaveLength(2);
    const warehouse = within(stepOf(pathOf('order'), 'Chờ giao').getByText('Kho').parentElement!);
    expect(warehouse.getByText('Kho').getAttribute('style')).toContain('--credo-dept-1');
    expect(within(pathOf('request')).getAllByText(new RegExp(`^${flow.turn}:`))).toHaveLength(1);
    cleanup();
    draw(<FlowView config={TURN_FLOW} />, 'vi');
    expect(screen.queryByText(new RegExp(`^${flow.turn}:`))).toBeNull();
    cleanup();
    draw(<FlowView config={TURN_FLOW} departments={[SAMPLE_DEPARTMENTS[0]]} />, 'vi');
    expect(screen.getAllByText(new RegExp(`^${flow.turn}:`))).toHaveLength(1);
  });
});

describe('FlowView, a step’s colour', () => {
  const styleOf = (name: string, list: HTMLElement) =>
    within(list)
      .getAllByText(name)
      .map((one) => one.closest('[data-status]')?.getAttribute('style') ?? '');

  it('status-colors#S1: draws each step’s name as its badge in the colour the company gave it, the stage’s where none, and the line to the other kind in the colour of the step it names', () => {
    draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');
    // the order's “Đang giao” has a hue; its “Chờ giao” and “Hoàn tất” read their stage's
    expect(styleOf('Đang giao', pathOf('order'))[0]).toContain('--credo-dept-3');
    expect(styleOf('Chờ giao', pathOf('order'))[0]).toContain('--mantine-color-warning-');
    // the delivery's “Đang giao” says that the order moves to its own “Đang giao”, a badge in the same hue
    expect(styleOf('Đang giao', pathOf('request'))).toEqual([
      expect.stringContaining('--credo-dept-3'),
      expect.stringContaining('--credo-dept-3'),
    ]);
    cleanup();
    draw(<FlowView config={DEFAULT_FLOW} />, 'vi');
    for (const one of styleOf(states.draft, pathOf('order')))
      expect(one).not.toContain('--credo-dept');
  });
});

describe('FlowView, a step’s button name', () => {
  const withActs: FlowConfig = {
    ...DEMO_OWN_STATUSES,
    kinds: {
      ...DEMO_OWN_STATUSES.kinds,
      order: {
        ...DEMO_OWN_STATUSES.kinds.order,
        statuses: DEMO_OWN_STATUSES.kinds.order.statuses.map((one) =>
          one.key === 'confirmed' ? { ...one, act: { vi: 'Chốt đơn', en: 'Lock it' } } : one,
        ),
      },
    },
  };

  it('status-colors#S8: says at a step of the company’s own how it is pressed to, by its act, and at a stage’s own step the act in place of credo’s words', () => {
    draw(<FlowView config={withActs} />, 'vi');
    expect(stepOf(pathOf('order'), 'Đang giao').getByText('Khi bấm “Bắt đầu giao”')).toBeTruthy();
    const confirmed = stepOf(pathOf('order'), 'Chờ giao');
    expect(confirmed.getByText('Khi bấm “Chốt đơn”')).toBeTruthy();
    expect(confirmed.queryByText(`Khi bấm “${flow.button.order.confirm}”`)).toBeNull();
    cleanup();
    draw(<FlowView config={withActs} />, 'en');
    expect(
      stepOf(
        screen.getByRole('list', { name: DICTIONARIES.en.flow.kind.order }),
        'On its way',
      ).getByText(DICTIONARIES.en.flow.path.press.replace('{{button}}', 'Start delivery')),
    ).toBeTruthy();
  });

  it('status-colors#S14: a press’s name on the path is drawn in the colour given to its button, at a step of the company’s, at a stage’s own step and where it may be pressed at any step, and the rest of the line is plain', () => {
    const cancelled = {
      key: 'cancelled',
      stage: 'cancelled',
      word: { vi: 'Đã hủy', en: 'Cancelled' },
      actColour: 'danger' as const,
    };
    const config: FlowConfig = {
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        order: {
          ...DEMO_OWN_STATUSES.kinds.order,
          statuses: [
            ...DEMO_OWN_STATUSES.kinds.order.statuses.map((one) =>
              one.key === 'on-the-way' ? { ...one, actColour: 'hue-7' as const } : one,
            ),
            cancelled,
          ],
        },
      },
    };
    draw(<FlowView config={config} />, 'vi');
    const inColour = (list: HTMLElement, name: string, colour: string) => {
      const found = within(list)
        .getAllByText(name)
        .find((one) => one.getAttribute('data-colour') === colour);
      expect(found, name).toBeDefined();
      return found!;
    };
    const way = inColour(pathOf('order'), 'Bắt đầu giao', 'hue-7');
    expect(way.getAttribute('style')).toContain('--credo-dept-7');
    expect(way.parentElement?.textContent).toBe('Khi bấm “Bắt đầu giao”');
    const any = inColour(pathOf('order'), flow.button.order.cancel, 'danger');
    expect(any.parentElement?.textContent).toBe(
      flow.path.pressAny.replace('{{button}}', flow.button.order.cancel),
    );
    // the request's own Đã lấy hàng takes the demo's hue
    inColour(pathOf('request'), 'Đã lấy hàng', 'hue-3');
    // a coloured name breaks its line into parts: no element holds the whole line as one text
    expect(
      within(pathOf('order')).queryAllByText(flow.path.press.replace('{{button}}', 'Bắt đầu giao')),
    ).toHaveLength(0);
  });

  it('status-colors#S8: a company that confirms first reads “Xác nhận đơn” at the confirm, where it never shows “Giao đơn này”', () => {
    draw(<FlowView config={DEMO_WAREHOUSE} />, 'vi');
    const confirmed = stepOf(pathOf('order'), 'Chờ kho');
    expect(confirmed.getByText(`Khi bấm “${DICTIONARIES.vi.orders.confirmAlone}”`)).toBeTruthy();
    expect(confirmed.queryByText(`Khi bấm “${flow.button.order.confirm}”`)).toBeNull();
  });

  it('status-colors#S8: a step no way leads to says nothing of its act, and a step with none says nothing', () => {
    const lone: FlowConfig = {
      ...withActs,
      kinds: {
        ...withActs.kinds,
        order: {
          ...withActs.kinds.order,
          statuses: withActs.kinds.order.statuses.map((one) =>
            one.key === 'on-the-way' ? { ...one, act: undefined } : one,
          ),
          moves: [],
        },
      },
    };
    draw(<FlowView config={lone} />, 'vi');
    expect(stepOf(pathOf('order'), 'Đang giao').queryByText(/^Khi bấm/)).toBeNull();
  });
});

describe('FlowView', () => {
  it('confirm-first#3: says once, under the orders, that the company confirms them first, and says nothing of it otherwise', () => {
    draw(<FlowView config={DEMO_WAREHOUSE} />, 'vi');
    expect(screen.getAllByText(flow.confirmFirst)).toHaveLength(1);
    cleanup();
    draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');
    expect(screen.queryByText(flow.confirmFirst)).toBeNull();
  });

  it('flow-ux#1: says a company that set nothing uses credo’s default, and draws each kind as numbered steps, the first end last and the other an exit', () => {
    draw(<FlowView config={DEFAULT_FLOW} />, 'vi');

    expect(screen.getByText(flow.default)).toBeTruthy();
    const orders = within(pathOf('order')).getAllByRole('listitem');
    expect(orders.map((one) => one.textContent?.slice(0, 1))).toEqual(['1', '2', '3', '×']);
    expect(orders[0].textContent).toContain(states.draft);
    expect(orders[2].textContent).toContain(states.fulfilled);
    // the other end stands under the steps, with an × and no number
    const cancelled = stepOf(pathOf('order'), states.cancelled);
    expect(cancelled.getByText('×')).toBeTruthy();
    // no table, no rules section, no stage column
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('Quy tắc')).toBeNull();
    expect(screen.queryByText('Giai đoạn')).toBeNull();
    expect(screen.queryByText('Việc credo luôn làm, không đổi được')).toBeNull();
  });

  it('flow-ux#3: says at a step how a record gets there: the buttons that land there and every rule that leads there', () => {
    draw(<FlowView config={DEFAULT_FLOW} />, 'vi');

    const confirmed = stepOf(pathOf('order'), states.confirmed);
    expect(confirmed.getByText(`Khi bấm “${flow.button.order.confirm}”`)).toBeTruthy();
    // the delivery cancelled leaves the order where a confirmed order stands: said at that step, with the delivery's icon before it
    expect(confirmed.getByText(/Tự động, khi/)).toBeTruthy();
    expect(confirmed.getByText(`yêu cầu giao hàng chuyển sang “${states.cancelled}”`)).toBeTruthy();
    // a button that may be pressed at every step before the end says so
    const cancelled = stepOf(pathOf('order'), states.cancelled);
    expect(
      cancelled.getByText(`Khi bấm “${flow.button.order.cancel}”, ở bất kỳ bước nào trước đó`),
    ).toBeTruthy();
    // a kind with one step before the end says no such thing
    const deliveryCancelled = stepOf(pathOf('request'), states.cancelled);
    expect(deliveryCancelled.getByText(`Khi bấm “${flow.button.request.cancel}”`)).toBeTruthy();
  });

  it('flow-ux#4: says what a step does to the other kind, with its badge, and what the code always does in grey', () => {
    draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');

    const delivery = pathOf('request');
    const picked = stepOf(delivery, 'Đang giao');
    expect(picked.getByText(/đơn hàng chuyển sang/)).toBeTruthy();
    // the step's own name is its badge (its stage's), and the line beside the arrow holds the order's
    const badges = picked
      .getAllByText('Đang giao')
      .map((one) => one.closest('[data-status]')?.getAttribute('data-status'));
    expect(badges).toEqual(['waiting', 'confirmed']);
    // what the code always does stands at its own status too
    expect(screen.getByText(flow.always.order.cancelled)).toBeTruthy();
    expect(screen.getByText(flow.always.request.cancelled)).toBeTruthy();
  });

  it('flow-ux#6: says the free moves of a stage once at the foot with the numbers of its steps, and draws no key unless asked', () => {
    draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');

    expect(
      screen.getByText(flow.path.free.replace('{{steps}}', `2 ${flow.path.and} 3`)),
    ).toBeTruthy();
    expect(screen.queryByText('on-the-way')).toBeNull();
    // the company's word stands in its stage's colour
    expect(
      within(pathOf('order'))
        .getAllByText('Chờ giao')[0]
        .closest('li')
        ?.textContent?.startsWith('2'),
    ).toBe(true);
  });

  it('flow-ux#6: lists three free steps with “và” before the last, and, where a way is missing, says at each step where it may go and no free line', () => {
    draw(<FlowView config={DEMO_PREPARED} />, 'vi');
    expect(
      screen.getByText(flow.path.free.replace('{{steps}}', `2, 3 ${flow.path.and} 4`)),
    ).toBeTruthy();
  });

  it('flow-ux#6: a stage with a way missing says no free line, and each of its steps where a press moves it', () => {
    const limited = {
      ...DEMO_PREPARED,
      kinds: {
        ...DEMO_PREPARED.kinds,
        order: {
          ...DEMO_PREPARED.kinds.order,
          moves: DEMO_PREPARED.kinds.order.moves.filter(
            ([from, to]) => !(from === 'prepared' && to === 'confirmed'),
          ),
        },
      },
    };
    draw(<FlowView config={limited} />, 'vi');
    expect(screen.queryByText(new RegExp(flow.path.free.replace('{{steps}}', '2.*')))).toBeNull();
    const prepared = stepOf(pathOf('order'), 'Đã soạn hàng');
    expect(
      prepared.getByText(new RegExp(`^${flow.path.goes.replace('{{names}}', '')}`)),
    ).toBeTruthy();
    expect(prepared.queryByText(/Đã xác nhận/)).toBeNull();
  });

  it('flow-ux#6: a step that no press moves anywhere says so', () => {
    const none = {
      ...DEMO_PREPARED,
      kinds: { ...DEMO_PREPARED.kinds, order: { ...DEMO_PREPARED.kinds.order, moves: [] } },
    };
    draw(<FlowView config={none} />, 'vi');
    expect(screen.getAllByText(flow.path.goesNone).length).toBeGreaterThan(0);
  });

  it('flow-ux#5: says the goods only where they are held or taken out, in the drawing’s words, and nothing for a company with no table or for the delivery', () => {
    draw(<FlowView config={DEMO_PREPARED} />, 'vi');

    const orders = pathOf('order');
    expect(stepOf(orders, 'Đã soạn hàng').getByText(flow.goods.held)).toBeTruthy();
    expect(stepOf(orders, 'Đang giao').getByText(flow.goods.out)).toBeTruthy();
    expect(screen.queryByText(flow.goods.free)).toBeNull();
    expect(within(pathOf('request')).queryByText(flow.goods.held)).toBeNull();
    expect(within(pathOf('request')).queryByText(flow.goods.out)).toBeNull();
  });

  it('flow-ux#5: a company with no table sees nothing of goods, and a word this version does not know is shown as the file wrote it', () => {
    const { unmount } = draw(<FlowView config={DEFAULT_FLOW} />, 'vi');
    expect(screen.queryByText(flow.goods.held)).toBeNull();
    expect(screen.queryByText(flow.goods.out)).toBeNull();
    unmount();
    const odd = {
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        order: { ...DEMO_OWN_STATUSES.kinds.order, goods: { confirmed: 'in', fulfilled: 'out' } },
      },
    };
    draw(<FlowView config={odd} />, 'vi');
    expect(screen.getByText('in')).toBeTruthy();
  });

  it('flow-ux#7: shows each status’s key beside its word where it is asked to', () => {
    draw(<FlowView config={DEMO_OWN_STATUSES} keys />, 'vi');

    expect(screen.getAllByText('on-the-way').length).toBeGreaterThan(0);
    expect(screen.getAllByText('picked-up').length).toBeGreaterThan(0);
  });

  it('flow-ux#8: draws the same path as the register’s row on a phone, with no table', () => {
    atWidth('phone');
    draw(<FlowView config={DEMO_OWN_STATUSES} keys />, 'vi');

    expect(screen.queryByRole('table')).toBeNull();
    expect(within(pathOf('order')).getAllByRole('listitem').length).toBeGreaterThan(3);
    expect(screen.getByText(flow.always.order.cancelled)).toBeTruthy();
  });

  it('flow-ux#8: draws the cards one under another below 1200, and two a row from it', () => {
    const { container, unmount } = draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');
    expect(
      container.querySelector('[class*="SimpleGrid"], .mantine-SimpleGrid-root'),
    ).not.toBeNull();
    unmount();
    atWidth('rows');
    draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');
    expect(pathOf('order')).toBeTruthy();
    expect(pathOf('request')).toBeTruthy();
  });
});

describe('FlowPath', () => {
  it('flow-ux#1: draws a toy kind the menu has no page for, with no icon and its words as written, and a rule from a kind the menu does not know', () => {
    const toy: FlowKinds = {
      parcel: {
        starts: ['packed'],
        ends: ['sent', 'lost'],
        stands: { packed: null, sent: null, lost: null },
        buttons: { post: { from: ['packed'], to: 'sent' } },
        link: { kind: 'parcel', idOf: () => null, live: () => false },
      },
    };
    const config = {
      kinds: {},
      rules: [
        {
          key: 'a',
          when: { kind: 'parcel', status: 'sent' },
          then: { link: 'parcel', status: 'packed' },
        },
      ],
    };
    const { container } = draw(<FlowPath kind="parcel" kinds={toy} config={config} />, 'vi');
    expect(container.querySelector('.tabler-icon')).toBeNull();
    const list = screen.getByRole('list', { name: 'parcel' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((one) => one.textContent?.slice(0, 1)),
    ).toEqual(['1', '2', '×']);
    expect(within(list).getByText('Khi bấm “post”')).toBeTruthy();
    expect(within(list).getByText('parcel chuyển sang “sent”')).toBeTruthy();
    expect(within(list).getByText('sent')).toBeTruthy();
  });

  it('words-details#1: each button the page names is worded as the button the screen draws, in both languages', () => {
    for (const language of ['vi', 'en'] as const) {
      const dictionary = DICTIONARIES[language];
      expect(dictionary.flow.button).toEqual({
        order: { confirm: dictionary.orders.confirm, cancel: dictionary.orders.cancelOrder },
        request: { deliver: dictionary.myDeliveries.send, cancel: dictionary.orders.cancelRequest },
      });
    }
  });
});
