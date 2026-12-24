import {
  BARE_FLOW,
  DEFAULT_FLOW,
  type FlowColour,
  type FlowConfig,
  type FlowKinds,
} from '@credo/shared';
import { DEMO_OWN_STATUSES, DEMO_PREPARED, DEMO_WAREHOUSE } from '@credo/shared/demo';
import { cleanup, isInaccessible, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { SAMPLE_DEPARTMENTS, TURN_FLOW } from '../design-system/flowSample';
import { flowTone } from '../design-system/tokens';
import { FlowPath } from './FlowPath';
import { FlowView } from './FlowView';

const words = DICTIONARIES.vi;
const flow = words.flow;
const states = words.orders.state;

afterEach(() => atWidth('wide'));

/** One kind's card: its list of steps, named by the kind. */
const pathOf = (kind: 'order' | 'request') => screen.getByRole('list', { name: flow.kind[kind] });
/** The step whose own badge reads `name` (a name is also read at the steps that lead to it, in “Chuyển được sang”). */
const stepItem = (list: HTMLElement, name: string) => {
  const found = within(list)
    .getAllByRole('listitem')
    .find((one) => one.querySelector('[data-status]')?.textContent === name);
  expect(found, name).toBeDefined();
  return found!;
};
const stepOf = (list: HTMLElement, name: string) => within(stepItem(list, name));
/** The names in the marks a step draws after “Chuyển được sang”; none where it draws no marks. */
const marksOf = (item: HTMLElement) => {
  const label = within(item).queryByText(flow.path.goesTo);
  return label === null
    ? []
    : [...label.parentElement!.querySelectorAll('[data-status]')].map((one) => one.textContent);
};
/** A badge's ground, the tint of its colour's fixed values (the design's table), as the badge writes it. */
const tintOf = (colour: FlowColour) => `--badge-bg: ${flowTone(colour)!.tint}`;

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
  /** The style of each badge that reads `name`: the step's own and the lines that name the step. */
  const styleOf = (name: string, list: HTMLElement) =>
    within(list)
      .getAllByText(name)
      .map((one) => one.closest('[data-status]')?.getAttribute('style') ?? '');

  it('status-colors#S1: draws each step’s name as its badge in the colour the company gave it, the stage’s where none, and the line to the other kind in the colour of the step it names', () => {
    draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');
    // the order's “Đang giao” has a hue; its “Chờ giao” reads its stage's (the table's values, no variable)
    expect(styleOf('Đang giao', pathOf('order'))).toEqual([
      expect.stringContaining(tintOf('hue-3')),
      expect.stringContaining(tintOf('hue-3')),
    ]);
    expect(
      stepItem(pathOf('order'), 'Chờ giao').querySelector('[data-status]')?.getAttribute('style'),
    ).toContain(tintOf('info'));
    // the delivery's “Đang giao” is read at the step before it (“Chuyển được sang”), at its own and, as the order moves to its own “Đang giao”, in that line: each in the same hue
    expect(styleOf('Đang giao', pathOf('request'))).toEqual([
      expect.stringContaining(tintOf('hue-3')),
      expect.stringContaining(tintOf('hue-3')),
      expect.stringContaining(tintOf('hue-3')),
    ]);
    cleanup();
    // credo's default gives each of its steps its own colour: the draft's slate, “Mới” the blue, “Đã giao” the green
    draw(<FlowView config={DEFAULT_FLOW} />, 'vi');
    const own = (name: string) =>
      stepItem(pathOf('order'), name).querySelector('[data-status]')?.getAttribute('style');
    expect(own(states.draft)).toContain(tintOf('hue-1'));
    expect(own('Mới')).toContain(tintOf('info'));
    expect(own('Đã gửi')).toContain(tintOf('warning'));
    expect(own('Đã giao')).toContain(tintOf('success'));
    expect(own('Đã hủy')).toContain(tintOf('danger'));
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

  it('status-colors#S14: the button a step is pressed with is drawn at that step beside its name, filled in the step’s colour (outlined at an exit), and its line says how it is pressed in plain words', () => {
    draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');
    const previewOf = (item: HTMLElement) => item.querySelector<HTMLElement>('[data-colour]');
    // a step of the company’s own: its act, in its own hue
    const way = previewOf(stepItem(pathOf('order'), 'Đang giao'));
    expect(way?.textContent).toBe('Bắt đầu giao');
    expect(way?.getAttribute('data-colour')).toBe('hue-3');
    expect(way?.getAttribute('data-look')).toBe('filled');
    // the press line says the same name, as one plain text
    expect(stepOf(pathOf('order'), 'Đang giao').getByText('Khi bấm “Bắt đầu giao”')).toBeTruthy();
    // an exit: outlined, in the colour of the stage’s own name, and “at any step”
    const cancel = previewOf(stepItem(pathOf('order'), 'Đã hủy'));
    expect(cancel?.textContent).toBe(flow.button.order.cancel);
    expect(cancel?.getAttribute('data-colour')).toBe('danger');
    expect(cancel?.getAttribute('data-look')).toBe('outline');
    expect(
      stepOf(pathOf('order'), 'Đã hủy').getByText(
        flow.path.pressAny.replace('{{button}}', flow.button.order.cancel),
      ),
    ).toBeTruthy();
    // the delivery's own “Đã lấy hàng” takes the demo's hue
    expect(previewOf(stepItem(pathOf('request'), 'Đang giao'))?.getAttribute('data-colour')).toBe(
      'hue-3',
    );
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
    expect(orders.map((one) => one.textContent?.slice(0, 1))).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '×',
    ]);
    // the legacy app's statuses by their words, the four of one stage going forward
    expect(orders.map((one) => one.querySelector('[data-status]')?.textContent)).toEqual([
      states.draft,
      'Mới',
      'Đã xác nhận',
      'Có hàng',
      'Đã gửi',
      'Đã giao',
      'Đã hủy',
    ]);
    // the other end stands under the steps, with an × and no number
    const cancelled = stepOf(pathOf('order'), 'Đã hủy');
    expect(cancelled.getByText('×')).toBeTruthy();
    // no table, no rules section, no stage column
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('Quy tắc')).toBeNull();
    expect(screen.queryByText('Giai đoạn')).toBeNull();
    expect(screen.queryByText('Việc credo luôn làm, không đổi được')).toBeNull();
  });

  it('flow-ux#3: says at a step how a record gets there: the buttons that land there and every rule that leads there', () => {
    draw(<FlowView config={BARE_FLOW} />, 'vi');

    const confirmed = stepOf(pathOf('order'), states.confirmed);
    expect(confirmed.getByText(`Khi bấm “${flow.button.order.confirm}”`)).toBeTruthy();
    // the delivery cancelled leaves the order where a confirmed order stands: said at that step, with the delivery's icon before it
    expect(confirmed.getByText(/Tự động, khi/)).toBeTruthy();
    expect(confirmed.getByText(`phiếu giao hàng chuyển sang “${states.cancelled}”`)).toBeTruthy();
    // a button that may be pressed at every step before the end says so
    const cancelled = stepOf(pathOf('order'), states.cancelled);
    expect(
      cancelled.getByText(`Khi bấm “${flow.button.order.cancel}”, ở bất kỳ bước nào trước đó`),
    ).toBeTruthy();
    // a kind with one step before the end says no such thing
    const deliveryCancelled = stepOf(pathOf('request'), states.cancelled);
    expect(deliveryCancelled.getByText(`Khi bấm “${flow.button.request.cancel}”`)).toBeTruthy();
  });

  it('flow-ux#3: says at each step of credo’s default the name of the press that reaches it, a cancelled delivery leaving the order where it stands, and the way back to draft at every step but the last', () => {
    draw(<FlowView config={DEFAULT_FLOW} />, 'vi');

    const orders = pathOf('order');
    expect(stepOf(orders, 'Mới').getByText('Khi bấm “Chốt đơn”')).toBeTruthy();
    expect(stepOf(orders, 'Đã xác nhận').getByText('Khi bấm “Xác nhận”')).toBeTruthy();
    expect(stepOf(orders, 'Có hàng').getByText('Khi bấm “Có hàng”')).toBeTruthy();
    expect(stepOf(orders, 'Đã gửi').getByText('Khi bấm “Gửi hàng”')).toBeTruthy();
    expect(
      stepOf(orders, states.draft).getByText(`Khi bấm “${flow.button.order.reopen}”`),
    ).toBeTruthy();
    expect(
      stepOf(orders, 'Đã hủy').getByText('Khi bấm “Hủy”, ở bất kỳ bước nào trước đó'),
    ).toBeTruthy();
    // a delivery that is cancelled changes nothing of the order: no rule is said at any step
    expect(
      within(orders).queryByText(/Tự động, khi phiếu giao hàng chuyển sang “Đã hủy”/),
    ).toBeNull();
    expect(stepOf(orders, 'Đã giao').getByText(/Tự động, khi/).textContent).toContain('“Đã giao”');
    // the four steps of one stage each lead to the next one only; the last leads nowhere
    expect(marksOf(stepItem(orders, 'Có hàng'))).toEqual(['Đã gửi']);
    expect(stepOf(orders, 'Đã gửi').getByText(flow.path.goesNone)).toBeTruthy();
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
    // the company's word is the second step, its own badge
    expect(stepItem(pathOf('order'), 'Chờ giao').textContent?.startsWith('2')).toBe(true);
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
    expect(prepared.getByText(flow.path.goesTo)).toBeTruthy();
    expect(prepared.queryByText(/Đã xác nhận/)).toBeNull();
  });

  it('flow-goes: a step says “Chuyển được sang” once, with its marks, at every width; a step with no way says so instead', () => {
    for (const width of ['wide', 'rows', 'phone'] as const) {
      atWidth(width);
      const { unmount } = draw(<FlowView config={DEFAULT_FLOW} />, 'vi');
      for (const item of within(pathOf('order')).getAllByRole('listitem')) {
        const said = item.textContent?.split(flow.path.goesTo).length;
        expect(said, `${width} ${item.textContent}`).toBeLessThanOrEqual(2);
      }
      const way = stepItem(pathOf('order'), 'Có hàng');
      expect(way.textContent?.split(flow.path.goesTo), width).toHaveLength(2);
      expect(within(way).queryByText(flow.path.goesNone), width).toBeNull();
      const last = stepItem(pathOf('order'), 'Đã gửi');
      expect(within(last).getByText(flow.path.goesNone), width).toBeTruthy();
      expect(marksOf(last), width).toEqual([]);
      unmount();
    }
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

  it('stock-steps#2: a company that keeps no stock sees no goods at any step, and the same config with it kept still does', () => {
    const { unmount } = draw(<FlowView config={DEMO_PREPARED} stockKept={false} />, 'vi');
    expect(screen.queryByText(flow.goods.held)).toBeNull();
    expect(screen.queryByText(flow.goods.out)).toBeNull();
    expect(stepOf(pathOf('order'), 'Đã soạn hàng')).toBeDefined();
    unmount();
    draw(<FlowView config={DEMO_PREPARED} stockKept />, 'vi');
    expect(screen.getAllByText(flow.goods.held).length).toBeGreaterThan(0);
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

  it('flow-tabs#1: on a phone the kinds are two tabs named by the dictionaries, one path open at a time with no heading of its own; a step with two ways or more holds them in a closed fold whose line is their count', async () => {
    atWidth('phone');
    draw(<FlowView config={BARE_FLOW} />, 'vi');

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      flow.kind.order,
      flow.kind.request,
    ]);
    // the tab names the kind: the card says it no second time, and the list keeps it as its name
    expect(screen.queryByRole('heading', { name: flow.kind.order })).toBeNull();
    expect(screen.queryByRole('list', { name: flow.kind.request })).toBeNull();
    const confirmed = stepOf(pathOf('order'), states.confirmed);
    const fold = confirmed.getByRole('button', { name: flow.path.how });
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(confirmed.getByText(flow.path.howCount.replace('{{count}}', '2'))).toBeTruthy();
    const pressed = `Khi bấm “${flow.button.order.confirm}”`;
    expect(isInaccessible(confirmed.getByText(pressed))).toBe(true);
    await userEvent.click(fold);
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    await waitFor(() => expect(isInaccessible(confirmed.getByText(pressed))).toBe(false));

    await userEvent.click(screen.getByRole('tab', { name: flow.kind.request }));
    expect(screen.getByRole('list', { name: flow.kind.request })).toBeTruthy();
    expect(screen.queryByRole('list', { name: flow.kind.order })).toBeNull();
    expect(screen.queryByRole('heading', { name: flow.kind.request })).toBeNull();
  });

  it('flow-tabs#3: on a phone a step with exactly one way says it in its own line, a press or a rule alike, with no fold', () => {
    atWidth('phone');
    draw(<FlowView config={DEFAULT_FLOW} />, 'vi');

    const way = stepOf(pathOf('order'), 'Mới');
    expect(way.queryByRole('button', { name: flow.path.how })).toBeNull();
    expect(isInaccessible(way.getByText('Khi bấm “Chốt đơn”'))).toBe(false);
    const delivered = stepOf(pathOf('order'), 'Đã giao');
    expect(delivered.queryByRole('button', { name: flow.path.how })).toBeNull();
    expect(isInaccessible(delivered.getByText(/Tự động, khi/))).toBe(false);
  });

  it('flow-tabs#2: from 768 the kinds are cards with their headings, no tabs and no fold, the “Khi bấm” lines drawn as before', () => {
    for (const width of ['wide', 'rows'] as const) {
      atWidth(width);
      const { unmount } = draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');
      expect(screen.queryAllByRole('tab'), width).toHaveLength(0);
      expect(screen.getByRole('heading', { name: flow.kind.order }), width).toBeTruthy();
      expect(screen.queryAllByRole('button', { name: flow.path.how }), width).toHaveLength(0);
      expect(within(pathOf('order')).getAllByText(/^Khi bấm “/).length, width).toBeGreaterThan(0);
      unmount();
    }
  });

  it('flow-ux#8: draws the cards one under another below 1200, and two a row from it', () => {
    // the cards stand in one wrapping row (its CSS: the first takes the room, the others a narrower share), the same at every width
    for (const width of ['wide', 'rows'] as const) {
      atWidth(width);
      const { container, unmount } = draw(<FlowView config={DEMO_OWN_STATUSES} />, 'vi');
      const cards = container.querySelector('[class*="cards"]');
      expect(cards, width).not.toBeNull();
      expect(cards?.children).toHaveLength(2);
      expect(cards?.contains(pathOf('order'))).toBe(true);
      expect(cards?.contains(pathOf('request'))).toBe(true);
      unmount();
    }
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
    // “sent” is the step’s own badge and, at the step before it, the step it leads to
    expect(within(list).getAllByText('sent')).toHaveLength(2);
    expect(stepItem(list, 'sent').textContent).toContain('sent');
  });

  it('flow-unknown-kind: leaves out a rule to a kind this version does not know and draws the rest', () => {
    const config = {
      ...DEFAULT_FLOW,
      rules: [
        ...DEFAULT_FLOW.rules,
        {
          key: 'ghost',
          when: { kind: 'order', status: 'confirmed' },
          then: { link: 'ghost', status: 'x' },
        },
      ],
    };
    const { container } = draw(<FlowPath kind="order" config={config} />, 'vi');
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1);
    expect(container.textContent).not.toContain('ghost');
  });

  it('flow-ux#3: a step that is an exit, with a button of its own back to a numbered step, says it goes there; an exit whose buttons leave nothing says nothing', () => {
    const toy: FlowKinds = {
      parcel: {
        starts: ['packed'],
        ends: ['sent', 'lost'],
        stands: { packed: null, sent: null, lost: null },
        buttons: {
          post: { from: ['packed'], to: 'sent' },
          retry: { from: ['lost'], to: 'packed' },
        },
        link: { kind: 'parcel', idOf: () => null, live: () => false },
      },
    };
    draw(<FlowPath kind="parcel" kinds={toy} config={{ kinds: {}, rules: [] }} />, 'vi');
    const list = screen.getByRole('list', { name: 'parcel' });
    // “lost” is an exit (no number): its button leads back to the first step, so its line says so; “sent” leads nowhere
    expect(within(stepItem(list, 'lost')).getByText(flow.path.goesTo)).toBeTruthy();
    expect(within(stepItem(list, 'sent')).queryByText(flow.path.goesTo)).toBeNull();
  });

  it('says nothing of what the code does at a stage that has no sentence of its own', () => {
    const toy: FlowKinds = {
      parcel: {
        starts: ['packed'],
        ends: ['sent'],
        stands: { packed: null, sent: null },
        buttons: { post: { from: ['packed'], to: 'sent' } },
        link: { kind: 'parcel', idOf: () => null, live: () => false },
        enter: { sent: () => null },
      } as unknown as FlowKinds[string],
    };
    draw(<FlowPath kind="parcel" kinds={toy} config={{ kinds: {}, rules: [] }} />, 'vi');
    const list = screen.getByRole('list', { name: 'parcel' });
    expect(stepItem(list, 'sent').textContent).not.toContain('Credo');
    expect(stepItem(list, 'sent').textContent).not.toContain('always');
  });

  it('words-details#1: each button the page names is worded as the button the screen draws, in both languages', () => {
    for (const language of ['vi', 'en'] as const) {
      const dictionary = DICTIONARIES[language];
      expect(dictionary.flow.button).toEqual({
        order: {
          confirm: dictionary.orders.confirm,
          // the press that takes a confirmed order back to a draft, worded here alone
          reopen: language === 'vi' ? 'Chuyển về nháp' : 'Back to draft',
          cancel: dictionary.orders.cancelOrder,
        },
        request: { deliver: dictionary.myDeliveries.send, cancel: dictionary.orders.cancelRequest },
      });
    }
  });

  it('flow-goes: a step whose button lands further on, in a stage with no way of the company’s, says where it goes and not also that no button moves it', () => {
    const toy: FlowKinds = {
      parcel: {
        starts: ['packed'],
        ends: ['sent'],
        stands: { packed: null, sent: null },
        buttons: { post: { from: ['packed'], to: 'sent' } },
        link: { kind: 'parcel', idOf: () => null, live: () => false },
      },
    };
    const config = {
      kinds: {
        parcel: {
          statuses: [{ key: 'checked', stage: 'packed', word: { vi: 'checked', en: 'checked' } }],
          moves: [],
        },
      },
      rules: [],
    };
    draw(<FlowPath kind="parcel" kinds={toy} config={config} />, 'vi');
    const list = screen.getByRole('list', { name: 'parcel' });
    expect(marksOf(stepItem(list, 'packed'))).toEqual(['sent']);
    expect(within(stepItem(list, 'packed')).queryByText(flow.path.goesNone)).toBeNull();
    // the company’s own step has no way at all
    expect(within(stepItem(list, 'checked')).getByText(flow.path.goesNone)).toBeTruthy();
  });
});

describe('the line a page adds under a step', () => {
  it('leaves the markup as it is where none is added, and draws it under each step where one is', async () => {
    const html = (node: ReactNode) => {
      const drawn = draw(node);
      const out = drawn.container.innerHTML.replace(/mantine-[a-z0-9]+/g, 'm');
      drawn.unmount();
      return out;
    };
    const bare = html(<FlowView config={DEFAULT_FLOW} />);

    expect(html(<FlowView config={DEFAULT_FLOW} under={() => null} />)).toBe(bare);
    expect(
      html(<FlowView config={DEFAULT_FLOW} under={(kind, step) => `${kind}/${step.key}!`} />),
    ).toContain('order/draft!');
  });
});
