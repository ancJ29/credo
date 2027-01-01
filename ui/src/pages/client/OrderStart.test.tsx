// Whom an order is for and when it goes: a walk-in with a phone and no name (`walkInNoName`), "Chưa hẹn" for the
// delivery day (`deliverTomorrow`), and the chosen customer's phone and address under their name.
import { isUnnamed, newFiledId } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { CEMENT, company, saves, written } from '../../../tests/orderMixes';
import { dayPills } from '../../../tests/pickSheet';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const PHONE = '0903111001';
const WRITTEN = `${words.orders.walkIn} · 0903-111-001`;

beforeEach(hideByWidthNow);
beforeEach(unhurried);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${DEMO_TODAY}T09:00:00`));
});
afterEach(() => vi.useRealTimers());

const textBox = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: new RegExp(`^${name}`) });
const walkInSwitch = () => screen.findByRole('switch', { name: words.orders.walkIn }, SLOW);
const next = () => screen.getByRole<HTMLButtonElement>('button', { name: words.orders.stepNext });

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

/** The settings a sportswear-like company ticked, over its own fake server. */
async function ticked(walkInNoName = true) {
  const shop = company();
  await saves(shop, { walkInNoName, deliverTomorrow: true });
  return shop;
}

describe('a walk-in buyer who gives a phone and no name', () => {
  it('is saved by the phone, marked, and read as "Khách lẻ · phone" with no customer made; "Chưa hẹn" saves no day', async () => {
    atWidth('phone');
    const drawn = openApp('/orders/new', {
      language: 'vi',
      override: (spied, original) =>
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          const config = { ...read.config, walkInNoName: true, deliverTomorrow: true };
          return { ...read, config };
        }),
    });
    const made = drawn.api.createOrder;
    const added = drawn.api.addCustomer;
    await user.click(await walkInSwitch());
    // the fake server judges by its own settings
    await saves(drawn, { walkInNoName: true, deliverTomorrow: true });

    expect(next().disabled).toBe(true);
    // both empty, said once the two boxes are left
    await user.click(textBox(words.orders.walkInName));
    expect(screen.queryByText(words.orders.walkInNeeds)).toBeNull();
    await user.click(textBox(words.lists.columns.phone));
    expect(screen.queryByText(words.orders.walkInNeeds)).toBeNull();
    await user.click(textBox(words.lists.columns.address));
    expect(screen.getByText(words.orders.walkInNeeds)).toBeTruthy();
    await user.type(textBox(words.lists.columns.phone), PHONE);
    expect(screen.queryByText(words.orders.walkInNeeds)).toBeNull();
    const days = await dayPills(words.orders.deliverOn);
    expect(days.filled()).toBe(words.fields.presetTomorrow);
    await user.click(days.getByRole('button', { name: words.fields.dayNone }));
    expect(days.filled()).toBe(words.fields.dayNone);
    // pressed again it stays the answer
    await user.click(days.getByRole('button', { name: words.fields.dayNone }));
    expect(days.filled()).toBe(words.fields.dayNone);

    await user.click(next());
    expect(await screen.findByText(WRITTEN)).toBeTruthy();
    expect(screen.getByText(words.orders.noDeliverDay)).toBeTruthy();
    const product = (
      await screen.findAllByRole('button', { name: named(words.orders.lines) })
    ).find((one) => one.getAttribute('aria-haspopup') === 'dialog')!;
    await user.click(product);
    const sheet = within(await screen.findByRole('dialog', { name: words.orders.product }, SLOW));
    await user.click(await sheet.findByRole('radio', { name: named(CEMENT.name) }));
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    await waitFor(() => expect(made).toHaveBeenCalledOnce());
    const sent = made.mock.calls[0][0];
    expect(sent.walkIn).toEqual({ name: WRITTEN, unnamed: true, phone: PHONE });
    expect(sent.deliverOn).toBeUndefined();
    expect(added).not.toHaveBeenCalled();
    // the order's page: the card says "Khách lẻ" once, with no tag beside, and the day "Chưa hẹn"
    expect(await screen.findByText(words.orders.deliverOnNone, {}, SLOW)).toBeTruthy();
    expect(screen.getAllByText(words.orders.walkIn)).toHaveLength(1);
    const saved = await drawn.api.createOrder(sent);
    expect(saved.kind === 'done' && isUnnamed(saved.doc.record.customer)).toBe(true);
  });

  it('is written in the company’s language by somebody who reads the app in another', async () => {
    const en = DICTIONARIES.en;
    const drawn = openApp('/orders/new', {
      language: 'en',
      override: (spied, original) =>
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return { ...read, config: { ...read.config, walkInNoName: true } };
        }),
    });
    await user.click(await screen.findByRole('switch', { name: en.orders.walkIn }, SLOW));
    await saves(drawn, { walkInNoName: true });
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${en.lists.columns.phone}`) }),
      PHONE,
    );
    await user.click(screen.getByRole('combobox', { name: new RegExp(`^${en.orders.product}`) }));
    await user.click(await screen.findByRole('option', { name: named(CEMENT.name) }));
    await user.click(screen.getByRole('button', { name: en.orders.saveDraft }));

    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(vi.mocked(drawn.api.createOrder).mock.calls[0][0].walkIn?.name).toBe(WRITTEN);
  });

  it('is asked a name, as before, by a company that did not turn it on, which has no "Chưa hẹn" either', async () => {
    atWidth('phone');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await user.click(await walkInSwitch());
    await user.type(textBox(words.lists.columns.phone), PHONE);
    await user.click(textBox(words.lists.columns.address));

    expect(textBox(words.orders.walkInName).required).toBe(true);
    expect(textBox(words.lists.columns.phone).required).toBe(false);
    expect(next().disabled).toBe(true);
    expect(screen.queryByText(words.orders.walkInNeeds)).toBeNull();
    const days = await dayPills(words.orders.deliverOn);
    expect(days.queryByRole('button', { name: words.fields.dayNone })).toBeNull();
    expect(days.filled()).toBeNull();
  });

  it('is kept on the device, its name box empty as it comes back', async () => {
    const shop = await ticked();
    const kv = memory();
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override: (spied) =>
        spied.getConfig.mockImplementation(async () => {
          const read = await shop.api.getConfig();
          return { ...read, config: { ...read.config, walkInNoName: true } };
        }),
    });
    await user.click(await walkInSwitch());
    await user.type(textBox(words.lists.columns.phone), PHONE);
    const key = () => [...kv.held.keys()].find((one) => one.startsWith('typed|'))!;
    await waitFor(() => expect(kv.held.get(key())).toContain(PHONE));
    const id = key().split('|').at(-1)!;
    cleanup();

    openApp(`/orders/new?typed=${id}`, { as: 'EMP-0001', language: 'vi', heldStore: kv });

    await waitFor(() => expect(textBox(words.lists.columns.phone).value).toBe(PHONE), SLOW);
    expect(textBox(words.orders.walkInName).value).toBe('');
    expect(((await walkInSwitch()) as HTMLInputElement).checked).toBe(true);
    cleanup();

    // beside another new order it is named by the phone
    openApp('/orders/new', {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override: (spied) =>
        spied.getConfig.mockImplementation(async () => {
          const read = await shop.api.getConfig();
          return { ...read, config: { ...read.config, walkInNoName: true } };
        }),
    });
    expect(await screen.findByText(WRITTEN, {}, SLOW)).toBeTruthy();
  });

  it('is refused in words once the company turned it off under the open form, which stays', async () => {
    const shop = await ticked();
    shop.draw('/orders/new');
    await user.click(await walkInSwitch());
    await user.type(textBox(words.lists.columns.phone), PHONE);
    await user.click(
      screen.getByRole('combobox', { name: new RegExp(`^${words.orders.product}`) }),
    );
    await user.click(await screen.findByRole('option', { name: named(CEMENT.name) }));
    await saves(shop, {});
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    expect(await screen.findByText(words.orders.walkInNameNeeded, {}, SLOW)).toBeTruthy();
    expect(textBox(words.lists.columns.phone).value).toBe('0903111001');
  });

  it('opens and is saved again on a draft once the company turned it off', async () => {
    const shop = await ticked();
    const { id } = await written(shop, {
      customerId: undefined,
      walkIn: { name: WRITTEN, unnamed: true, phone: PHONE },
    });
    await saves(shop, {});
    const saved = vi.spyOn(shop.api, 'saveOrder');
    shop.draw(`/orders/${id}`);

    await waitFor(() => expect(textBox(words.lists.columns.phone).value).toBe(PHONE), SLOW);
    expect(textBox(words.orders.walkInName).required).toBe(false);
    await user.type(screen.getByLabelText(words.orders.note), 'gọi trước');
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));

    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(saved.mock.calls[0][1].walkIn).toEqual({ name: WRITTEN, unnamed: true, phone: PHONE });
    await expect(saved.mock.results[0].value).resolves.toMatchObject({ kind: 'done' });
  });

  it('is copied with the phone and the empty name', async () => {
    const shop = await ticked();
    const { id } = await written(shop, {
      customerId: undefined,
      walkIn: { name: WRITTEN, unnamed: true, phone: PHONE },
    });
    shop.draw(`/orders/new?copy=${id}`);

    await waitFor(() => expect(textBox(words.lists.columns.phone).value).toBe(PHONE), SLOW);
    expect(textBox(words.orders.walkInName).value).toBe('');
  });
});

describe('an order of a buyer with no name, wherever it is read', () => {
  /** One confirmed, and given to a driver today. */
  async function sent() {
    const shop = await ticked();
    const order = await written(
      shop,
      { customerId: undefined, walkIn: { name: WRITTEN, unnamed: true, phone: PHONE } },
      true,
    );
    const note = newFiledId('deliveries', DEMO_TODAY, demoId(1500));
    const reply = await shop.api.sendOrder(order.id, {
      id: note,
      version: order.v,
      driverId: DEMO_DELIVERIES[0].driver.id,
      day: DEMO_TODAY,
    });
    if (reply.kind !== 'done') throw new Error('not sent');
    const { number, request } = reply.doc.record;
    return { shop, note, number, noteNumber: request!.number };
  }

  it.each([
    ['the order', '/orders', 'number'],
    ['its note', '/deliveries', 'noteNumber'],
  ] as const)('says the phone once in the quick view of %s', async (_what, path, key) => {
    const made = await sent();
    made.shop.draw(path);
    await user.click(await screen.findByRole('link', { name: made[key] }, SLOW));

    const sheet = await screen.findByRole('dialog', {}, SLOW);
    await within(sheet).findByText(/0903-111-001/);
    expect(sheet.textContent.split('0903-111-001')).toHaveLength(2);
  });

  it('says "Khách lẻ" once on the note’s card, the phone beside no tag', async () => {
    const { shop, note } = await sent();
    shop.draw(`/deliveries/${note}`);

    expect(await screen.findByText('0903-111-001', {}, SLOW)).toBeTruthy();
    expect(screen.getAllByText(words.orders.walkIn)).toHaveLength(1);
  });

  it.each(['wide', 'phone'] as const)(
    'stands by its written name in the list of orders, with no "Khách lẻ" beside, at %s',
    async (width) => {
      atWidth(width);
      const { shop } = await sent();
      shop.draw('/orders');

      expect(await screen.findByText(WRITTEN, {}, SLOW)).toBeTruthy();
      expect(screen.queryByText(words.orders.walkIn, { exact: true })).toBeNull();
    },
  );
});

describe('the chosen customer', () => {
  const chosen = async (phone: string, address: string) => {
    const shop = company();
    const name = 'Cửa hàng Đồ Tập Minh Khang';
    const added = await shop.api.addCustomer({
      name,
      extra: { ...(phone ? { phone } : {}), ...(address ? { address } : {}) },
    });
    expect(added.kind).toBe('added');
    shop.draw('/orders/new');
    await user.click(await screen.findByRole('combobox', { name: words.orders.customer }, SLOW));
    await user.click(await screen.findByRole('option', { name: named(name) }));
  };

  it.each([
    ['both', PHONE, '12 Lê Lợi', ['0903-111-001', '12 Lê Lợi']],
    ['no phone', '', '12 Lê Lợi', [words.contact.noPhone, '12 Lê Lợi']],
    ['no address', PHONE, '', ['0903-111-001', words.contact.noAddress]],
    ['neither', '', '', [words.contact.none]],
  ])('says under the name what can reach them: %s', async (_case, phone, address, lines) => {
    await chosen(phone, address);

    for (const line of lines) expect(await screen.findByText(line)).toBeTruthy();
  });
});
