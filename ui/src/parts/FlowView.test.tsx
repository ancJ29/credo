import { DEFAULT_FLOW } from '@credo/shared';
import { DEMO_OWN_STATUSES, DEMO_PREPARED } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { FlowView } from './FlowView';

const words = DICTIONARIES.en;
const flow = words.flow;
const states = words.orders.state;

afterEach(() => atWidth('wide'));

describe('FlowView', () => {
  it('own-statuses#flow-screen: says a company that set nothing uses credo’s default, with today’s statuses, the buttons that leave each stage and the default’s two rules', () => {
    draw(<FlowView config={DEFAULT_FLOW} />);

    expect(screen.getByText(flow.default)).toBeTruthy();
    const orders = screen.getByRole('table', { name: flow.kind.order });
    const [draft, confirmed, fulfilled] = within(orders).getAllByRole('row').slice(1);
    // a stage that is only its own status is not said twice: no stage column
    expect(within(orders).queryByText(flow.stage)).toBeNull();
    expect(within(draft).getByText(flow.button.order.confirm)).toBeTruthy();
    expect(within(draft).getByText(flow.button.order.cancel)).toBeTruthy();
    expect(within(confirmed).getAllByText('—')).toHaveLength(1);
    // a finished status says it is the end
    expect(within(fulfilled).getByText(flow.end)).toBeTruthy();
    expect(screen.getAllByText(flow.when.replace('{{kind}}', flow.of.request))).toHaveLength(2);
    expect(screen.getByText(flow.always.order.cancelled)).toBeTruthy();
    expect(screen.getByText(flow.always.request.cancelled)).toBeTruthy();
    expect(screen.getByText(flow.fixed)).toBeTruthy();
  });

  it('own-statuses#flow-screen: draws the company’s own words in the stage’s colour with the moves the map allows, and no key', () => {
    draw(<FlowView config={DEMO_OWN_STATUSES} />);

    expect(screen.queryByText(flow.default)).toBeNull();
    const orders = screen.getByRole('table', { name: flow.kind.order });
    // the stage is said once, on its first status's row, where the stage holds more than its own status
    const [, confirmed, onTheWay] = within(orders).getAllByRole('row').slice(1);
    expect(within(confirmed).getByText(states.confirmed)).toBeTruthy();
    expect(within(onTheWay).queryByText(states.confirmed)).toBeNull();
    // the company's word is drawn in its stage's colour
    expect(
      within(confirmed)
        .getAllByText('To deliver')[0]
        .closest('[data-status]')
        ?.getAttribute('data-status'),
    ).toBe('confirmed');
    // what may follow "To deliver" is "On its way"
    expect(within(confirmed).getByText('On its way')).toBeTruthy();
    expect(screen.queryByText('on-the-way')).toBeNull();
    // the rules, in the company's words
    expect(screen.getAllByText(flow.then.replace('{{kind}}', flow.of.order))).toHaveLength(
      DEMO_OWN_STATUSES.rules.filter(({ then }) => then.link === 'order').length,
    );
  });

  it('own-statuses#flow-screen: shows each status’s key beside its word where it is asked to', () => {
    draw(<FlowView config={DEMO_OWN_STATUSES} keys />);

    expect(screen.getAllByText('on-the-way').length).toBeGreaterThan(0);
    expect(screen.getAllByText('picked-up').length).toBeGreaterThan(0);
  });

  it('own-statuses#flow-screen: stacks a status’s facts on a phone, with no table', () => {
    atWidth('phone');
    draw(<FlowView config={DEMO_OWN_STATUSES} keys />);

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByText(flow.moves).length).toBeGreaterThan(3);
    expect(screen.getAllByText(flow.buttons).length).toBeGreaterThan(3);
    expect(screen.getAllByText(states.confirmed).length).toBeGreaterThan(0);
    expect(screen.getByText(flow.always.order.cancelled)).toBeTruthy();
  });

  it('own-stock#S17: says in a column where the order’s goods are at each status, and nothing of it for the delivery', () => {
    draw(<FlowView config={DEMO_PREPARED} />);

    const orders = screen.getByRole('table', { name: flow.kind.order });
    expect(within(orders).getAllByText(flow.goods.heading)).toHaveLength(1);
    const [, , prepared, onTheWay] = within(orders).getAllByRole('row').slice(1);
    expect(within(prepared).getByText(flow.goods.held)).toBeTruthy();
    expect(within(onTheWay).getByText(flow.goods.out)).toBeTruthy();
    const deliveries = screen.getByRole('table', { name: flow.kind.request });
    expect(within(deliveries).queryByText(flow.goods.heading)).toBeNull();
    expect(screen.queryByText(flow.goods.none)).toBeNull();
  });

  it('own-stock#S17: with no table says one quiet line in the column’s place, and shows a word it does not know as written', () => {
    draw(<FlowView config={DEFAULT_FLOW} />);
    expect(screen.getByText(flow.goods.none)).toBeTruthy();
    expect(screen.queryByText(flow.goods.heading)).toBeNull();
  });

  it('own-stock#S17: shows an unknown word as the file wrote it, and the goods on a phone as a line of the status', () => {
    atWidth('phone');
    const odd = {
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        order: { ...DEMO_OWN_STATUSES.kinds.order, goods: { confirmed: 'in', fulfilled: 'out' } },
      },
    };
    draw(<FlowView config={odd} />);
    expect(screen.getAllByText(flow.goods.heading).length).toBeGreaterThan(3);
    expect(screen.getByText('in')).toBeTruthy();
  });
});
