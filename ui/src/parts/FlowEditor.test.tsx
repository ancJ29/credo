import { DEFAULT_FLOW, FLOW_KINDS, type FlowConfig } from '@credo/shared';
import { DEMO_OWN_STATUSES } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { choose } from '../../tests/choose';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { addStatus, draftOf, type FlowDraft, sent, setRule } from '../flowEdit';
import { FlowEditor } from './FlowEditor';

const words = DICTIONARIES.en;
const edit = words.flow.edit;
const states = words.orders.state;
const user = userEvent.setup({ delay: null });

afterEach(() => atWidth('wide'));

/** The editor over a draft kept as a page keeps one, and what a save would send beside it. */
function Page({
  start,
  open: first = null,
  asked,
}: {
  start: FlowDraft;
  open?: string | null;
  asked?: readonly string[];
}) {
  const [draft, setDraft] = useState(start);
  const [open, setOpen] = useState(first);
  return (
    <>
      <FlowEditor draft={draft} onChange={setDraft} open={open} onOpen={setOpen} asked={asked} />
      <output data-testid="sent">{JSON.stringify(sent(FLOW_KINDS, draft))}</output>
    </>
  );
}
const show = (start: FlowConfig | FlowDraft, open?: string, asked?: readonly string[]) =>
  draw(<Page start={'config' in start ? start : draftOf(start)} open={open} asked={asked} />);
const sentNow = () => JSON.parse(screen.getByTestId('sent').textContent) as FlowConfig;
/** A status's row opened: the `at`th of those with its name (a delivery's “On its way” follows the order's). */
const openRow = (name: string, at = 0) =>
  user.click(
    screen.getAllByRole('button', { name: words.setup.edit.replace('{{name}}', name) })[at],
  );
const panel = (name: string) =>
  within(screen.getByRole('group', { name: words.setup.edit.replace('{{name}}', name) }));
const addUnder = async (at: number) =>
  await user.click(screen.getAllByRole('button', { name: edit.add })[at]);

/** The orders' stage where work goes on holds the example's two statuses; the add under it is the second of three. */
const ORDERS_CONFIRMED = 1;

describe('FlowEditor', () => {
  it('flow-editor#12: adds a status by its name: it opens by itself, with its three ways ticked and each saying why, and where it is reached from', async () => {
    show(DEMO_OWN_STATUSES);
    expect(screen.getAllByRole('button', { name: edit.add })).toHaveLength(3);

    await addUnder(ORDERS_CONFIRMED);
    const fresh = within(screen.getByRole('group', { name: /^Edit New status/ }));
    await user.type(fresh.getByRole('textbox', { name: words.setup.ownNameVi }), 'Đã soạn hàng');

    // the way back to the stage's own and the way on to the driver's status are held by rules
    const ticks = within(screen.getByRole('group', { name: `${words.flow.moves}: Đã soạn hàng` }));
    for (const name of ['To deliver', 'On its way']) {
      const tick = ticks.getByRole<HTMLInputElement>('checkbox', { name: new RegExp(name) });
      expect(tick.checked, name).toBe(true);
      expect(tick.disabled, name).toBe(true);
    }
    expect(ticks.getAllByText(edit.heldRule)).toHaveLength(2);
    expect(fresh.getByText(edit.from.replace('{{names}}', 'To deliver'))).toBeTruthy();
    const order = sentNow().kinds.order;
    expect(order.statuses.at(-1)).toMatchObject({
      key: 'da-soan-hang',
      stage: 'confirmed',
      word: { vi: 'Đã soạn hàng', en: 'Đã soạn hàng' },
    });
    expect(order.moves).toEqual(
      expect.arrayContaining([
        ['confirmed', 'da-soan-hang'],
        ['da-soan-hang', 'confirmed'],
        ['da-soan-hang', 'on-the-way'],
      ]),
    );
    // the status it comes after holds its way to it as the only one
    await openRow('To deliver');
    const own = within(screen.getByRole('group', { name: `${words.flow.moves}: To deliver` }));
    expect(own.getByText(edit.heldOnly)).toBeTruthy();
    expect(own.getByRole<HTMLInputElement>('checkbox', { name: 'Đã soạn hàng' }).disabled).toBe(
      true,
    );
  });

  it('flow-editor#12: keeps credo’s word as the placeholder of a stage’s own status, and gives it back when both boxes are emptied', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow('To deliver');
    const names = panel('To deliver');
    const vi = names.getByRole<HTMLInputElement>('textbox', { name: words.setup.ownNameVi });
    expect(vi.value).toBe('Chờ giao');
    await user.clear(vi);
    await user.clear(names.getByRole('textbox', { name: words.setup.ownNameEn }));

    // credo's word is back, and the status is no longer the company's
    expect(
      screen.getByRole('button', { name: words.setup.edit.replace('{{name}}', states.confirmed) }),
    ).toBeTruthy();
    expect(sentNow().kinds.order.statuses.some(({ key }) => key === 'confirmed')).toBe(false);
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: words.setup.ownNameVi }).placeholder,
    ).toBe(DICTIONARIES.vi.orders.state.confirmed);
  });

  it('flow-editor#12: removes a saved status and says what went with it, and a new one with its name alone', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow('On its way');
    await user.click(screen.getByRole('button', { name: `${words.setup.remove} On its way` }));

    expect(
      screen.getByText(
        /Removed “On its way” with 2 ways out and 1 rules\. Records there will read as “To deliver”\./,
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Edit On its way/ })).toHaveLength(1);
    expect(sentNow().kinds.order.statuses.map(({ key }) => key)).not.toContain('on-the-way');
    await addUnder(ORDERS_CONFIRMED);
    await user.click(
      screen.getByRole('button', { name: `${words.setup.remove} ${edit.newStatus}` }),
    );
    expect(screen.getByText(edit.removedNew.replace('{{name}}', edit.newStatus))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.parts.close }));
    expect(screen.queryByText(/Removed/)).toBeNull();
  });

  it('flow-editor#12: ticks and unticks a way nobody needs, and holds one that something does', async () => {
    const free: FlowConfig = {
      kinds: {
        order: {
          statuses: [
            { key: 'a-first', stage: 'draft', word: { vi: 'Một', en: 'First' } },
            { key: 'b-second', stage: 'draft', word: { vi: 'Hai', en: 'Second' } },
          ],
          moves: [
            ['draft', 'a-first'],
            ['a-first', 'b-second'],
            ['a-first', 'draft'],
          ],
        },
        request: DEFAULT_FLOW.kinds.request,
      },
      rules: DEFAULT_FLOW.rules,
    };
    show(free);
    await openRow('First');
    const ticks = within(screen.getByRole('group', { name: `${words.flow.moves}: First` }));
    const second = ticks.getByRole<HTMLInputElement>('checkbox', { name: 'Second' });
    expect(second.checked).toBe(true);
    expect(second.disabled).toBe(false);
    await user.click(second);
    expect(second.checked).toBe(false);
    expect(sentNow().kinds.order.moves).not.toContainEqual(['a-first', 'b-second']);
    await user.click(second);
    expect(sentNow().kinds.order.moves).toContainEqual(['a-first', 'b-second']);
    // the way back to the stage's own is held by nothing here, the way on to the status nothing reaches by the only path
    await openRow('Second');
    const reached = within(screen.getByRole('group', { name: `${words.flow.moves}: Second` }));
    expect(reached.getAllByRole('checkbox')).toHaveLength(2);
  });

  it('flow-editor#12: chooses where a status sends the linked record: “stay as it is” takes the rule away, a choice that would make a circle is greyed and says so, and one answer alone is a line', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow('To pick up');
    const choice = () =>
      screen.getByRole('combobox', {
        name: edit.rule.replace('{{kind}}', words.flow.of.order),
      });
    expect((choice() as HTMLInputElement).value).toBe('To deliver');
    await user.click(choice());
    await user.click(screen.getByRole('option', { name: edit.ruleKeep }));
    expect(sentNow().rules.map(({ key }) => key)).not.toContain('back-to-wait');
    await user.click(choice());
    await user.click(screen.getByRole('option', { name: 'On its way' }));
    expect(sentNow().rules.find(({ when }) => when.status === 'waiting')?.then.status).toBe(
      'on-the-way',
    );

    // a delivered delivery has one answer: the order's finish
    await openRow('Delivered');
    expect(
      screen.getByText(
        edit.ruleFixed.replace('{{kind}}', words.flow.of.order).replace('{{status}}', 'Done'),
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole('combobox', { name: edit.rule.replace('{{kind}}', words.flow.of.order) }),
    ).toBeNull();
  });

  it('flow-editor#12: greys the choice that would make the rules go round, with its line', async () => {
    show(
      setRule(FLOW_KINDS, draftOf(DEFAULT_FLOW), 'order', 'confirmed', 'waiting'),
      'request/waiting',
    );
    await user.click(
      screen.getByRole('combobox', { name: edit.rule.replace('{{kind}}', words.flow.of.order) }),
    );

    const circle = screen.getByRole('option', { name: states.confirmed });
    expect(circle.getAttribute('data-combobox-disabled')).toBe('true');
    expect(
      screen.getByRole('option', { name: edit.ruleKeep }).getAttribute('data-combobox-disabled'),
    ).toBeNull();
    expect(screen.getByText(edit.ruleCircle)).toBeTruthy();
  });

  it('flow-editor#12: offers no choice where no record can be found, no “stay” at a cancelled delivery, and its one answer as a line where it has no other', async () => {
    show(DEFAULT_FLOW);
    await openRow(states.fulfilled);
    expect(panel(states.fulfilled).queryByRole('combobox', { name: /goes to/ })).toBeNull();
    await openRow(states.draft);
    expect(screen.queryAllByRole('combobox', { name: /goes to/ })).toHaveLength(0);
    // the request's cancelled stage comes after the order's, the second "cancelled" row
    await openRow(states.cancelled, 1);
    expect(
      screen.getByText(
        edit.ruleFixed
          .replace('{{kind}}', words.flow.of.order)
          .replace('{{status}}', states.confirmed),
      ),
    ).toBeTruthy();
  });

  it('flow-editor#12: leaves a cancelled delivery no “stay” where it has other answers', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow(states.cancelled, 1);
    const choice = screen.getByRole('combobox', {
      name: edit.rule.replace('{{kind}}', words.flow.of.order),
    });
    expect((choice as HTMLInputElement).value).toBe('To deliver');
    await user.click(choice);
    expect(screen.queryByRole('option', { name: edit.ruleKeep })).toBeNull();
    expect(screen.getByRole('option', { name: 'On its way' })).toBeTruthy();
  });

  it('flow-editor#12: says a name missing under its box once the person has left it, at once where asked, and a name used twice', async () => {
    show(DEMO_OWN_STATUSES);
    await addUnder(ORDERS_CONFIRMED);
    const kind = edit.nameMissing.replace('{{kind}}', words.flow.kind.order);
    expect(screen.queryByText(kind)).toBeNull();
    const vi = screen.getByRole('textbox', { name: words.setup.ownNameVi });
    await user.click(vi);
    await user.tab();
    expect(screen.getByText(kind)).toBeTruthy();
    // a name another status holds
    await user.type(vi, 'Chờ giao');
    expect(screen.queryByText(kind)).toBeNull();
    expect(screen.getByText(edit.nameTwice)).toBeTruthy();
    await user.clear(vi);
    await user.type(vi, 'Soạn');
    expect(screen.queryByText(edit.nameTwice)).toBeNull();
  });

  it('flow-editor#12: says a name missing at once where the person has already left it', () => {
    const added = addStatus(FLOW_KINDS, draftOf(DEMO_OWN_STATUSES), 'order', 'confirmed');
    show(added, 'order/new-1', ['order/new-1']);
    expect(
      screen.getByText(edit.nameMissing.replace('{{kind}}', words.flow.kind.order)),
    ).toBeTruthy();
  });

  it('flow-editor#12: goes back to credo’s default whole, which is offered only where the draft is not already it', async () => {
    show(DEFAULT_FLOW);
    expect(screen.queryByRole('button', { name: edit.default })).toBeNull();
    await addUnder(ORDERS_CONFIRMED);
    await user.click(screen.getByRole('button', { name: edit.default }));

    expect(sentNow()).toEqual(DEFAULT_FLOW);
    expect(screen.queryByRole('button', { name: edit.default })).toBeNull();
    expect(screen.queryByRole('group', { name: /^Edit New status/ })).toBeNull();
  });

  it('flow-editor#12: offers no add where a kind holds the most statuses it may', () => {
    let full = draftOf(DEFAULT_FLOW);
    for (let at = 0; at < 20; at += 1) full = addStatus(FLOW_KINDS, full, 'order', 'confirmed');
    show(full);
    // only the request's stage that goes on is left to add under
    expect(screen.getAllByRole('button', { name: edit.add })).toHaveLength(1);
  });

  it('flow-editor#12: draws a config that holds no kind, in Vietnamese, with the other language’s name where one is empty, and closes a row pressed again', async () => {
    const bare: FlowConfig = { kinds: {}, rules: DEFAULT_FLOW.rules };
    draw(<Page start={draftOf(bare)} />, 'vi');
    const viStates = DICTIONARIES.vi.orders.state;
    const name = DICTIONARIES.vi.setup.edit.replace('{{name}}', viStates.confirmed);
    await user.click(screen.getByRole('button', { name }));
    expect(screen.getByRole('group', { name })).toBeTruthy();
    await user.click(screen.getByRole('button', { name }));
    expect(screen.queryByRole('group', { name })).toBeNull();
  });

  it('flow-editor#12: names a status by the other language where this one’s box is empty', () => {
    const english: FlowConfig = {
      ...DEFAULT_FLOW,
      kinds: {
        ...DEFAULT_FLOW.kinds,
        order: {
          statuses: [{ key: 'confirmed', stage: 'confirmed', word: { vi: 'Chờ giao', en: '' } }],
          moves: [],
        },
      },
    };
    show(english);
    expect(screen.getByRole('button', { name: 'Edit Chờ giao' })).toBeTruthy();
  });

  it('flow-editor#12: draws on a phone, where a remove first asks', async () => {
    atWidth('phone');
    show(DEMO_OWN_STATUSES);
    await openRow('On its way');
    await user.click(screen.getByRole('button', { name: `${words.setup.remove} On its way` }));

    expect(screen.getByRole('button', { name: words.setup.remove })).toBeTruthy();
    expect(screen.queryByText(/Removed/)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.setup.remove }));
    expect(screen.getByText(/Removed “On its way”/)).toBeTruthy();
  });
  it('flow-editor#14: keeps and deducts the orders’ goods by a tick: on, each status takes its stage’s word and says it; off, the table goes with one line', async () => {
    show(DEFAULT_FLOW);
    const tick = () => screen.getByRole<HTMLInputElement>('checkbox', { name: edit.goodsKeep });
    expect(tick().checked).toBe(false);
    expect(screen.getAllByRole('checkbox', { name: edit.goodsKeep })).toHaveLength(1);
    await openRow(states.confirmed);
    expect(screen.queryByRole('combobox', { name: edit.goodsAt })).toBeNull();

    await user.click(tick());
    expect(tick().checked).toBe(true);
    expect(sentNow().kinds.order.goods).toEqual({ confirmed: 'held', fulfilled: 'out' });
    expect(screen.getByRole<HTMLInputElement>('combobox', { name: edit.goodsAt }).value).toBe(
      words.flow.goods.held,
    );
    expect(screen.queryByText(edit.goodsOff)).toBeNull();
    // the tick turned on over what was read says to count the stock once the orders on the road are delivered
    expect(screen.getByText(edit.goodsOn)).toBeTruthy();

    await user.click(tick());
    expect(sentNow().kinds.order).not.toHaveProperty('goods');
    expect(screen.getByText(edit.goodsOff)).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: edit.goodsAt })).toBeNull();
  });

  it('flow-editor#14: chooses where the goods are at a status among the words its stage allows, and says the one word of a finished stage as a line', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow('On its way');
    const field = () => screen.getByRole('combobox', { name: edit.goodsAt });
    expect((field() as HTMLInputElement).value).toBe(words.flow.goods.held);
    await choose(user, field(), words.flow.goods.out);
    expect(sentNow().kinds.order.goods?.['on-the-way']).toBe('out');
    expect((field() as HTMLInputElement).value).toBe(words.flow.goods.out);

    await openRow('Done');
    expect(
      screen.getByText(edit.goodsFixed.replace('{{word}}', words.flow.goods.out)),
    ).toBeTruthy();
    expect(screen.queryAllByRole('combobox', { name: edit.goodsAt })).toHaveLength(0);
  });

  it('flow-editor#14: gives a new status its stage’s word at its row, and a removed one leaves the table', async () => {
    show(DEMO_OWN_STATUSES);
    await addUnder(ORDERS_CONFIRMED);
    const field = screen.getByRole<HTMLInputElement>('combobox', { name: edit.goodsAt });
    expect(field.value).toBe(words.flow.goods.held);
    expect(sentNow().kinds.order.goods).toMatchObject({ status: 'held' });

    await openRow('On its way');
    await user.click(screen.getByRole('button', { name: `${words.setup.remove} On its way` }));
    expect(sentNow().kinds.order.goods).not.toHaveProperty('on-the-way');
  });

  it('flow-editor#14: says the goods are no longer kept at the return to the default of a company that kept them', async () => {
    show(DEMO_OWN_STATUSES);
    await user.click(screen.getByRole('button', { name: edit.default }));
    expect(screen.getByText(edit.goodsOff)).toBeTruthy();
    expect(screen.getByText(edit.defaultOwn)).toBeTruthy();
    expect(sentNow()).toEqual(DEFAULT_FLOW);

    // a company that kept none is told nothing of goods
    show(setRule(FLOW_KINDS, draftOf(DEFAULT_FLOW), 'order', 'confirmed', 'waiting'));
    await user.click(screen.getAllByRole('button', { name: edit.default }).at(-1)!);
    expect(screen.getAllByText(edit.goodsOff)).toHaveLength(1);
  });

  it('flow-editor#3: says nothing of records at statuses of their own where the company has none', async () => {
    show(setRule(FLOW_KINDS, draftOf(DEFAULT_FLOW), 'order', 'confirmed', 'waiting'));
    await user.click(screen.getAllByRole('button', { name: edit.default }).at(-1)!);
    expect(screen.queryByText(edit.defaultOwn)).toBeNull();
  });

  it('flow-editor#14: gives the company’s own goods back when the tick is turned off and on again', async () => {
    show(DEMO_OWN_STATUSES);
    const tick = () => screen.getByRole<HTMLInputElement>('checkbox', { name: edit.goodsKeep });
    const before = sentNow().kinds.order.goods;
    await user.click(tick());
    await user.click(tick());
    expect(sentNow().kinds.order.goods).toEqual(before);
  });
});
