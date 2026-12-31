import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { customerIdOf, isWalkIn, type OrderDoc } from '@credo/shared';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const source = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && !isWalkIn(one.customer) && one.lines.length > 1,
)!;
const removed = words.orders.removeLine.replace('{{name}}', source.lines[0].name);
const first = DEMO_CUSTOMERS.find((one) => one.id === customerIdOf(source.customer))!;
const second = DEMO_CUSTOMERS.find((one) => one.id !== first.id)!;
const NOTE = 'Gói riêng từng màu';
/** The original with a note and a photo, which the data set's orders lack. */
const noted = (order: OrderDoc): OrderDoc =>
  order.record.id === source.id
    ? { ...order, record: { ...order.record, note: NOTE, message: { photos: ['ph'] } } }
    : order;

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

/** The browser's own Back, beside the app. */
function Back() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate(-1)}>
      browser back
    </button>
  );
}

const stage = (n: number) =>
  screen.findByText(
    // the copy's number follows the step at step 1
    new RegExp(`^${words.orders.stepHead.replace('{{n}}', String(n)).replace('{{count}}', '2')}`),
    {},
    SLOW,
  );
const next = async () => {
  const press = await screen.findByRole<HTMLButtonElement>(
    'button',
    { name: words.orders.stepNext },
    SLOW,
  );
  await waitFor(() => expect(press.disabled).toBe(false), SLOW);
  await user.click(press);
};
const line = () => screen.queryByRole('button', { name: removed });

/** A phone picks in a sheet: the box pressed, then the row. */
const pick = async (box: string, name: string) => {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${box}`) }, SLOW));
  const sheet = within(await screen.findByRole('dialog', {}, SLOW));
  await user.click(await sheet.findByText(name, {}, SLOW));
};

const open = (path: string, kv: KeyValue, change = (order: OrderDoc) => order) => {
  atWidth('phone');
  return openApp(path, {
    as: 'EMP-0001',
    language: 'vi',
    heldStore: kv,
    beside: <Back />,
    override: (spied, original) => changeOrders(spied, original, change),
  });
};

const noteBox = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note });
/** From step 2 to step 1, another customer chosen (picked in the sheet), and on again. */
const choose = async (name: string) => {
  await user.click(screen.getByRole('button', { name: words.dock.back }));
  await stage(1);
  await user.click(
    await screen.findByRole('button', { name: new RegExp(`^${words.orders.customer}`) }, SLOW),
  );
  const sheet = within(await screen.findByRole('dialog', {}, SLOW));
  await user.click(await sheet.findByText(name, {}, SLOW));
  await next();
  await stage(2);
};

beforeEach(hideByWidthNow);

const ways = [
  ['“‹”', () => screen.getByRole('button', { name: words.dock.back })],
  ['the browser’s Back', () => screen.getByRole('button', { name: 'browser back' })],
] as const;

describe.each(ways)('an order in steps on a phone, gone back with %s', (_way, back) => {
  it('keeps what was changed of a copy at step 2', async () => {
    const kv = memory();
    open(`/orders/new?copy=${source.id}`, kv);
    await stage(1);
    await next();
    await stage(2);
    await user.click(screen.getByRole('button', { name: removed }));
    await user.click(back());
    await stage(1);
    await next();
    await stage(2);
    expect(line()).toBeNull();
  });

  it('keeps an order typed from empty', async () => {
    const kv = memory();
    open('/orders/new', kv);
    await stage(1);
    await pick(words.orders.customer, DEMO_CUSTOMERS[0].name);
    await next();
    await stage(2);
    await pick(words.orders.product, DEMO_PRODUCTS[0].name);
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await user.click(back());
    await stage(1);
    await next();
    await stage(2);
    expect(
      screen.getByRole('button', {
        name: words.orders.removeLine.replace('{{name}}', DEMO_PRODUCTS[0].name),
      }),
    ).toBeTruthy();
  });

  it('leaves nothing on the device for a copy nobody touched', async () => {
    const kv = memory();
    open(`/orders/new?copy=${source.id}`, kv);
    // the number copied from stands beside the step
    expect((await stage(1)).textContent).toContain(source.number);
    await next();
    await stage(2);
    await user.click(back());
    await stage(1);
    expect(kv.held.size).toBe(0);
    expect(screen.queryByText(words.orders.unsaved)).toBeNull();
  });
});

describe('a copy’s note and what stays behind', () => {
  it('takes the note off with another customer and puts it back with the first', async () => {
    const kv = memory();
    const { api } = open(`/orders/new?copy=${source.id}`, kv, noted);
    await stage(1);
    expect(screen.queryByText(words.orders.copyPhotosLeft)).toBeNull();
    await next();
    await stage(2);
    expect(screen.getByText(words.orders.copyPhotosLeft)).toBeTruthy();
    expect(noteBox().value).toBe(NOTE);
    await choose(second.name);
    expect(noteBox().value).toBe('');
    await choose(first.name);
    expect(noteBox().value).toBe(NOTE);
    // back as it started: nothing of it is kept
    await waitFor(() => expect(kv.held.size).toBe(0));
    await choose(second.name);
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${words.orders.toPreview}`) }),
    );
    const preview = within(await screen.findByRole('dialog', { name: words.orders.preview }));
    expect(preview.queryByText(NOTE)).toBeNull();
    expect(preview.queryByText(source.number, { exact: false })).toBeNull();
    await user.click(preview.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(api.createOrder).toHaveBeenCalledOnce());
    const sent = api.createOrder.mock.calls[0][0];
    expect(sent).toMatchObject({ copiedFrom: source.id, customerId: second.id });
    for (const part of ['note', 'message', 'urgent', 'orderedOn'])
      expect(sent).not.toHaveProperty(part);
  });

  it('never touches a note somebody typed over', async () => {
    open(`/orders/new?copy=${source.id}`, memory(), noted);
    await stage(1);
    await next();
    await stage(2);
    await user.type(noteBox(), ' nhé');
    await choose(second.name);
    expect(noteBox().value).toBe(`${NOTE} nhé`);
    await user.clear(noteBox());
    await choose(first.name);
    expect(noteBox().value).toBe('');
  });

  it('holds the note back through a form opened again from the device', async () => {
    const kv = memory();
    open(`/orders/new?copy=${source.id}`, kv, noted);
    await stage(1);
    await next();
    await stage(2);
    await choose(second.name);
    await waitFor(() => expect([...kv.held.values()].join()).toContain(second.id));
    const id = [...kv.held.keys()][0].split('|').at(-1)!;
    cleanup();
    open(`/orders/new?typed=${id}`, kv);
    await stage(1);
    await next();
    await stage(2);
    expect(noteBox().value).toBe('');
    await choose(first.name);
    expect(noteBox().value).toBe(NOTE);
  });
});
