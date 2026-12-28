import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { isWalkIn } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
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
    words.orders.stepHead.replace('{{n}}', String(n)).replace('{{count}}', '4'),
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

const open = (path: string, kv: KeyValue) => {
  atWidth('phone');
  openApp(path, { as: 'EMP-0001', language: 'vi', heldStore: kv, beside: <Back /> });
};

beforeEach(hideByWidthNow);

const ways = [
  ['“Quay lại”', () => screen.getByRole('button', { name: words.orders.stepBack })],
  ['the browser’s Back', () => screen.getByRole('button', { name: 'browser back' })],
] as const;

describe.each(ways)('an order in stages on a phone, gone back with %s', (_way, back) => {
  it('keeps what was changed of a copy at stage 3', async () => {
    const kv = memory();
    open(`/orders/new?copy=${source.id}`, kv);
    await stage(1);
    await next();
    await stage(2);
    await next();
    await stage(3);
    await user.click(screen.getByRole('button', { name: removed }));
    await user.click(back());
    await stage(2);
    await next();
    await stage(3);
    expect(line()).toBeNull();
  });

  it('keeps an order typed from empty', async () => {
    const kv = memory();
    open('/orders/new', kv);
    await stage(1);
    await pick(words.orders.customer, DEMO_CUSTOMERS[0].name);
    await next();
    await stage(2);
    await next();
    await stage(3);
    await pick(words.orders.product, DEMO_PRODUCTS[0].name);
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await user.click(back());
    await stage(2);
    await next();
    await stage(3);
    expect(
      screen.getByRole('button', {
        name: words.orders.removeLine.replace('{{name}}', DEMO_PRODUCTS[0].name),
      }),
    ).toBeTruthy();
  });

  it('leaves nothing on the device for a copy nobody touched', async () => {
    const kv = memory();
    open(`/orders/new?copy=${source.id}`, kv);
    await stage(1);
    await next();
    await stage(2);
    await next();
    await stage(3);
    await user.click(back());
    await stage(2);
    await user.click(back());
    await stage(1);
    expect(kv.held.size).toBe(0);
    expect(screen.queryByText(words.orders.unsaved)).toBeNull();
  });
});
