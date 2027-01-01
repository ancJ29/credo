// What the two files of the order's mixes share (`OrderMixes*.test.tsx`): a company over its own fake server, the
// app drawn on it, and an order written by the server's own call.
import { newFiledId, type TenantConfig } from '@credo/shared';
import { DEMO_CONFIG, DEMO_CUSTOMERS, DEMO_PRODUCTS, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import { expect } from 'vitest';
import { App } from '../src/App';
import { DICTIONARIES } from '../src/i18n';
import { sceneParts } from '../src/scene';
import './open';
import { drawApp } from './render';
import { SLOW } from './wait';

const words = DICTIONARIES.vi;
/** A product of the data set whose stock is kept. */
export const CEMENT = DEMO_PRODUCTS[1];
export const BUYER = DEMO_CUSTOMERS[0];
/** The data set's today is 4 November: an order of the 1st, planned for the 3rd, is a day past. */
export const PAST = { orderedOn: '2026-11-01', deliverOn: '2026-11-03' };
export const LATE = words.orders.late;
export const PRICE = words.orders.price;

/** A company of the data set over its own fake server, and the app drawn on it, signed in as the root. */
export function company() {
  const parts = sceneParts({ language: 'vi' });
  const { api, device } = parts;
  const draw = (path: string) =>
    drawApp(
      <App
        api={api}
        device={device}
        passkeys={parts.passkeys}
        build={parts.build}
        today={parts.today}
        shrink={parts.shrink}
        shrinkOrderPhoto={parts.shrinkOrderPhoto}
        camera={parts.camera}
        place={parts.place}
        placeWords={parts.placeWords}
        test
      />,
      path,
    );
  return { api, device, draw };
}
export type Shop = ReturnType<typeof company>;

let made = 0;
/** An order written by the server's own call, not by the form. */
export async function written(
  { api }: Shop,
  body: Partial<Parameters<Shop['api']['createOrder']>[0]> = {},
  confirmed = false,
) {
  made += 1;
  const id = newFiledId('orders', DEMO_TODAY, demoId(1000 + made));
  const reply = await api.createOrder({
    id,
    customerId: BUYER.id,
    lines: [{ productId: CEMENT.id, quantity: 2 }],
    extra: {},
    ...body,
  });
  if (reply.kind !== 'done') throw new Error('not written');
  if (!confirmed) return { id, v: reply.doc.v };
  const done = await api.confirmOrder(id, { version: reply.doc.v });
  if (done.kind !== 'done') throw new Error('not confirmed');
  return { id, v: done.doc.v };
}

/** The settings saved over the company as it stands. */
export async function saves({ api }: Pick<Shop, 'api'>, settings: Partial<TenantConfig>) {
  const { version } = await api.getConfig();
  const reply = await api.saveConfig({ ...DEMO_CONFIG, ...settings }, version);
  expect(reply.kind).toBe('saved');
}

export const readyNumbers = (root: HTMLElement = document.body) =>
  within(root)
    .queryAllByRole('group', { name: words.quantityPicks.title })
    .flatMap((group) =>
      within(group)
        .getAllByRole('button')
        .map((button) => button.textContent),
    );
export const customerBox = () =>
  screen.findByRole('combobox', { name: new RegExp(`^${words.orders.customer}`) }, SLOW);
export const headings = () => screen.queryAllByRole('columnheader').map((cell) => cell.textContent);
