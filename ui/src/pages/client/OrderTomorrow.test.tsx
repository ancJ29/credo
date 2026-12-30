import { addDays } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { dayPills, pickRow } from '../../../tests/pickSheet';
import { pressMenuAct } from '../../../tests/orderMenu';
import { boxDay, typeDay } from '../../../tests/typeDay';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { Api } from '../../api';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';
import type { TypedBoxes } from '../../typedOrders';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const TOMORROW = addDays(DEMO_TODAY, 1);
const draft = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'draft' && one.deliverOn === undefined,
)!;
const source = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.lines.length > 0)!;
const given = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;
const confirmed = DEMO_ORDERS.find((one) => one.id === given.order.id)!;

/** A company that ticked the setting. */
const ticked = (spied: Spied, original: Api) =>
  spied.getConfig.mockImplementation(async () => {
    const read = await original.getConfig();
    return { ...read, config: { ...read.config, deliverTomorrow: true } };
  });

function memory(): KeyValue & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

const open = (path: string, kv: KeyValue) =>
  openApp(path, { as: OFFICE, language: 'vi', heldStore: kv, override: ticked });

const plannedBox = () =>
  screen.findByRole<HTMLInputElement>(
    'textbox',
    { name: new RegExp(`^${words.orders.deliverOn}`) },
    SLOW,
  );
const noteBox = () => screen.getByLabelText<HTMLTextAreaElement>(words.orders.note);
/** The one order kept on the device: its form's id and what it holds. */
const keptOf = (kv: ReturnType<typeof memory>) => {
  const [entry] = [...kv.held].filter(([key]) => key.startsWith('typed|'));
  return (
    entry && {
      id: entry[0].split('|').at(-1)!,
      typed: JSON.parse(entry[1]) as { boxes: TypedBoxes },
    }
  );
};

beforeEach(hideByWidthNow);
afterEach(() => vi.useRealTimers());

describe('a company that starts a new order on tomorrow', () => {
  it.each([
    ['a new order', '/orders/new'],
    ['a copy', `/orders/new?copy=${source.id}`],
  ])('%s opens on tomorrow, and left untouched keeps nothing', async (_name, path) => {
    const kv = memory();
    open(path, kv);

    expect((await plannedBox()).value).toBe(boxDay(TOMORROW));
    await user.click(screen.getByRole('link', { name: words.parts.cancel }));

    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: words.orders.note })).toBeNull(),
    );
    expect(kv.held.size).toBe(0);
    expect(screen.queryByText(words.orders.unsaved)).toBeNull();
  });

  it('on a phone fills "Ngày mai" as the form opens, counted from the data set’s day', async () => {
    atWidth('phone');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${DEMO_TODAY}T09:00:00`));
    open('/orders/new', memory());
    await pickRow(user, words.orders.customer, named(DEMO_CUSTOMERS[0].name));
    await user.click(screen.getByRole('button', { name: words.orders.stepNext }));

    expect((await dayPills(words.orders.deliverOn)).filled()).toBe(words.fields.presetTomorrow);
  });

  it('a company that did not tick it opens with the box empty', async () => {
    openApp('/orders/new', { as: OFFICE, language: 'vi' });

    expect((await plannedBox()).value).toBe('');
  });

  it('what is typed and taken back leaves nothing kept, the filled day being no typed work', async () => {
    const kv = memory();
    open('/orders/new', kv);
    await plannedBox();
    await user.type(noteBox(), 'x');
    await waitFor(() => expect(keptOf(kv)?.typed.boxes.deliverOn).toBe(TOMORROW));
    const { id } = keptOf(kv);
    cleanup();

    // back from the device, then emptied of everything typed
    open(`/orders/new?typed=${id}`, kv);
    await plannedBox();
    await user.clear(noteBox());

    await waitFor(() => expect(kv.held.size).toBe(0));
  });

  it.each([
    ['an emptied day', ''],
    ['another day', addDays(DEMO_TODAY, 3)],
  ])('a kept order comes back with %s', async (_name, day) => {
    const kv = memory();
    open('/orders/new', kv);
    typeDay(await plannedBox(), day);
    await user.type(noteBox(), 'x');
    await waitFor(() => expect(keptOf(kv)?.typed.boxes.note).toBe('x'));
    const { id } = keptOf(kv);
    cleanup();

    open(`/orders/new?typed=${id}`, kv);

    expect((await plannedBox()).value).toBe(day && boxDay(day));
  });

  it('a draft with no planned day keeps its box empty', async () => {
    open(`/orders/${draft.id}`, memory());

    expect((await plannedBox()).value).toBe('');
  });

  it('a correction sends no planned day', async () => {
    const drawn = open(`/orders/${confirmed.id}`, memory());
    await screen.findByRole(
      'heading',
      { level: 2, name: words.orders.orderTitle.replace('{{number}}', confirmed.number) },
      SLOW,
    );
    await pressMenuAct(user, words.orders.correct);
    const box = (await screen.findAllByLabelText(words.orders.quantity))[0];
    await user.clear(box);
    await user.type(box, '8');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));

    await waitFor(() => expect(drawn.api.correctOrder).toHaveBeenCalledOnce());
    expect(drawn.api.correctOrder.mock.calls[0][1]).not.toHaveProperty('deliverOn');
  });
});
