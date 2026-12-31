import { madeOn } from '@credo/shared';
import { DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { pressMenuAct } from '../../../tests/orderMenu';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const order = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const user = userEvent.setup({ delay: null });
const heading = () =>
  screen.findByRole(
    'heading',
    { level: 2, name: words.orders.orderTitle.replace('{{number}}', order.number) },
    SLOW,
  );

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

const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const noteBox = () =>
  screen.findByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note }, SLOW);

describe('a draft’s edit typed at a computer’s width, the page loaded again', () => {
  it('comes back filled, and “Bỏ” asks and then lets it go', async () => {
    atWidth('wide');
    const kv = memory();
    const open = () =>
      openApp(`/orders/${draft.id}`, {
        as: 'EMP-0001',
        language: 'vi',
        plain: true,
        heldStore: kv,
      });
    const first = open();
    await user.type(await noteBox(), 'của tôi');
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();

    open();
    await waitFor(async () => expect((await noteBox()).value).toBe('của tôi'), SLOW);
    await user.click(await screen.findByRole('button', { name: words.orders.letGo }, SLOW));
    expect(screen.queryByRole('button', { name: words.orders.editGoOn })).toBeNull();
    const asked = await screen.findByRole(
      'dialog',
      {
        name: new RegExp(`^${words.orders.letGoEditAsk.replace('?', '\\?')}`),
      },
      SLOW,
    );
    // "Hủy" keeps it
    await user.click(within(asked).getByRole('button', { name: words.parts.cancel }));
    expect(kv.held.size).toBe(1);
    // and so does Escape
    await user.click(screen.getByRole('button', { name: words.orders.letGo }));
    await screen.findByRole('dialog', {}, SLOW);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);
    expect(kv.held.size).toBe(1);
    await user.click(screen.getByRole('button', { name: words.orders.letGo }));
    const again = await screen.findByRole('dialog', {}, SLOW);
    await user.click(within(again).getByRole('button', { name: words.orders.letGo }));
    await waitFor(async () => expect((await noteBox()).value).toBe(draft.note ?? ''), SLOW);
    expect(kv.held.size).toBe(0);
  });
});

const quantity = async () =>
  (await screen.findAllByLabelText<HTMLInputElement>(words.orders.quantity, {}, SLOW))[0];

describe('a correction left with boxes emptied, the order then taken back to a draft', () => {
  it('brings no quantity nobody typed: the line keeps the order’s own', async () => {
    atWidth('wide');
    const kv = memory();
    let real!: Api;
    const free = DEMO_PRODUCTS.find(
      (one) => !order.lines.some((line) => line.productId === one.id),
    )!;
    const first = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override: (_api, original) => {
        real = original;
      },
    });
    await pressMenuAct(user, words.orders.correct);
    await user.clear(await quantity());
    // a line added, and its box emptied too
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(free.name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    const added = screen.getAllByLabelText(words.orders.quantity).at(-2)!;
    await user.clear(added);
    await waitFor(
      () => expect([...kv.held.values()].join().match(/"quantity":0/g)).toHaveLength(2),
      SLOW,
    );
    first.unmount();

    const read = await real.ordersCopy(madeOn(order.id)!, '');
    const held = read.changed && read.data.records.find(({ record }) => record.id === order.id);
    if (!held) throw new Error('the order is not on its day');
    await real.reopenOrder(order.id, { version: held.v });

    const again = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override: (api) => {
        for (const name of Object.keys(api) as (keyof Api)[]) {
          const call = real[name].bind(real) as (...sent: unknown[]) => never;
          api[name].mockImplementation(call);
        }
      },
    });
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }, SLOW));
    await waitFor(() => expect(again.api.saveOrder).toHaveBeenCalledOnce(), SLOW);
    expect(again.api.saveOrder.mock.calls[0][1].lines.map((line) => line.quantity)).toEqual([
      ...order.lines.map((line) => line.quantity),
      // the added line has none of its own: an empty quantity counts as one, as the add row's does
      1,
    ]);
  });
});

describe('a draft’s kept edit on a customer since deleted', () => {
  it('keeps the order’s own customer, and says none lost', async () => {
    atWidth('wide');
    const kv = memory();
    const first = openApp(`/orders/${draft.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      heldStore: kv,
    });
    await user.type(await noteBox(), 'x');
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();

    const customer = draft.customer as { id: string; name: string };
    openApp(`/orders/${draft.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      heldStore: kv,
      override: (spied, original) =>
        spied.customersCopy.mockImplementation(async (version) => {
          const read = await original.customersCopy(version);
          if (read.changed)
            read.data.records = read.data.records.filter(({ record }) => record.id !== customer.id);
          return read;
        }),
    });
    await waitFor(async () => expect((await noteBox()).value).toBe('x'), SLOW);
    expect(screen.queryByText(words.orders.customerLost)).toBeNull();
  });
});

describe('a draft’s edit typed on a phone, the page loaded again', () => {
  it('is offered to go on, which opens the form with what was typed', async () => {
    const kv = memory();
    const open = () =>
      openApp(`/orders/${draft.id}`, {
        as: 'EMP-0001',
        language: 'vi',
        plain: true,
        heldStore: kv,
      });
    // typed at a computer’s width, loaded again on a phone
    atWidth('wide');
    const first = open();
    await user.type(await noteBox(), ' của tôi');
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();

    atWidth('phone');
    const saving = open();
    expect(screen.queryByRole('button', { name: words.orders.saveDraft })).toBeNull();
    await user.click(await screen.findByRole('button', { name: words.orders.editGoOn }, SLOW));
    await user.click(await screen.findByRole('button', { name: words.orders.saveDraft }, SLOW));
    await waitFor(() => expect(saving.api.saveOrder).toHaveBeenCalledOnce(), SLOW);
    expect(saving.api.saveOrder.mock.calls[0][1].note).toBe(`${draft.note ?? ''} của tôi`.trim());
  });

  it('draws no form until the device has answered what it holds', async () => {
    atWidth('wide');
    const kv = memory();
    let answer!: () => void;
    const answered = new Promise<void>((done) => (answer = done));
    openApp(`/orders/${draft.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      heldStore: { ...kv, get: (key) => answered.then(() => kv.get(key)) },
    });
    await screen.findByRole(
      'heading',
      { level: 2, name: words.orders.orderTitle.replace('{{number}}', draft.number) },
      SLOW,
    );
    expect(screen.queryByRole('textbox', { name: words.orders.note })).toBeNull();
    answer();
    expect((await noteBox()).value).toBe(draft.note ?? '');
  });
});

describe('a correction typed, the page loaded again over a newer order', () => {
  it('keeps the person’s line, says theirs, and is let go by the save', async () => {
    atWidth('wide');
    const kv = memory();
    let real!: Api;
    const first = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      heldStore: kv,
      override: (_api, original) => {
        real = original;
      },
    });
    await heading();
    await pressMenuAct(user, words.orders.correct);
    await user.clear(await quantity());
    await user.type(await quantity(), '7');
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();

    // another changes the same line meanwhile
    const read = await real.ordersCopy(madeOn(order.id)!, '');
    const held = read.changed && read.data.records.find(({ record }) => record.id === order.id);
    if (!held) throw new Error('the order is not on its day');
    const [line, ...rest] = held.record.lines.map(({ productId, quantity: number }) => ({
      productId,
      quantity: number,
    }));
    await real.correctOrder(order.id, {
      version: held.v,
      lines: [{ ...line, quantity: line.quantity + 3 }, ...rest],
    });

    openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      plain: true,
      heldStore: kv,
      // the same back end as before
      override: (api) => {
        for (const name of Object.keys(api) as (keyof Api)[]) {
          const call = real[name].bind(real) as (...sent: unknown[]) => never;
          api[name].mockImplementation(call);
        }
      },
    });
    await user.click(await screen.findByRole('button', { name: words.orders.editGoOn }, SLOW));
    expect((await quantity()).value).toBe('7');
    await screen.findByText(words.orders.moved, {}, SLOW);
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(kv.held.size).toBe(0), SLOW);
  });
});

describe('a correction left with a quantity emptied', () => {
  it('comes back with that box empty and the save shut, never filled with a number nobody typed', async () => {
    atWidth('wide');
    const kv = memory();
    const open = () =>
      openApp(`/orders/${order.id}`, {
        as: 'EMP-0001',
        language: 'vi',
        plain: true,
        heldStore: kv,
      });
    const first = open();
    await heading();
    await pressMenuAct(user, words.orders.correct);
    await user.clear(await quantity());
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();

    open();
    await user.click(await screen.findByRole('button', { name: words.orders.editGoOn }, SLOW));
    expect((await quantity()).value).toBe('');
    expect(
      screen.getByRole('button', { name: words.orders.correctSave }).hasAttribute('disabled'),
    ).toBe(true);
  });
});

describe('a draft’s kept edit on an order confirmed since', () => {
  it.each([
    ['confirmed', 'confirmOrder', words.orders.confirmedKept],
    ['cancelled', 'cancelOrder', words.orders.locked],
  ] as const)(
    '%s: says it cannot go on as it is, offers no way on, and can still be let go',
    async (_state, act, said) => {
      atWidth('wide');
      const kv = memory();
      let real!: Api;
      const first = openApp(`/orders/${draft.id}`, {
        as: 'EMP-0001',
        language: 'vi',
        plain: true,
        heldStore: kv,
        override: (_api, original) => {
          real = original;
        },
      });
      // a buyer changed: more than the lines and the note a confirmed order takes
      await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW));
      await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
      first.unmount();

      const read = await real.ordersCopy(madeOn(draft.id)!, '');
      const held = read.changed && read.data.records.find(({ record }) => record.id === draft.id);
      if (!held) throw new Error('the draft is not on its day');
      await real[act](draft.id, { version: held.v });

      openApp(`/orders/${draft.id}`, {
        as: 'EMP-0001',
        language: 'vi',
        plain: true,
        heldStore: kv,
        override: (api) => {
          for (const name of Object.keys(api) as (keyof Api)[]) {
            const call = real[name].bind(real) as (...sent: unknown[]) => never;
            api[name].mockImplementation(call);
          }
        },
      });
      expect(await screen.findByText(said, {}, SLOW)).toBeTruthy();
      expect(screen.queryByRole('button', { name: words.orders.editGoOn })).toBeNull();
      await user.click(screen.getByRole('button', { name: words.orders.letGo }));
      const asked = await screen.findByRole('dialog', {}, SLOW);
      await user.click(within(asked).getByRole('button', { name: words.orders.letGo }));
      await waitFor(() => expect(kv.held.size).toBe(0), SLOW);
    },
  );
});

describe('a correction left typed, the order then taken back to a draft', () => {
  it('says nothing changed in the company’s own fields, which nobody touched', async () => {
    atWidth('wide');
    const kv = memory();
    const po = {
      key: 'po',
      label: { vi: 'Số PO', en: 'PO' },
      kind: 'text' as const,
      options: [],
      inList: false,
    };
    /** The company has a field of its own on orders, which this one fills, as `real` answers the rest. */
    const owned = (spied: Spied, real: Api) => {
      spied.listFieldsCopy.mockImplementation(async (version) => {
        const read = await real.listFieldsCopy(version);
        if (read.changed) read.data.orders = [po];
        return read;
      });
      changeOrders(spied, real, (doc) =>
        doc.record.id === order.id
          ? { ...doc, record: { ...doc.record, extra: { po: 'Đỏ' } } }
          : doc,
      );
    };
    let real!: Api;
    const first = openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override: (spied, original) => {
        real = original;
        owned(spied, original);
      },
    });
    await pressMenuAct(user, words.orders.correct);
    await user.type(await noteBox(), 'x');
    await waitFor(() => expect(kv.held.size).toBe(1), SLOW);
    first.unmount();

    const read = await real.ordersCopy(madeOn(order.id)!, '');
    const held = read.changed && read.data.records.find(({ record }) => record.id === order.id);
    if (!held) throw new Error('the order is not on its day');
    await real.reopenOrder(order.id, { version: held.v });

    openApp(`/orders/${order.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      heldStore: kv,
      override: (spied) => {
        for (const name of Object.keys(spied) as (keyof Api)[]) {
          const call = real[name].bind(real) as (...sent: unknown[]) => never;
          spied[name].mockImplementation(call);
        }
        // the fake's own calls, taken before the mocks above stand in for them
        owned(spied, { ...real });
      },
    });
    await waitFor(async () => expect((await noteBox()).value).toBe(`${order.note ?? ''}x`), SLOW);
    expect((await screen.findByRole<HTMLInputElement>('textbox', { name: /^Số PO/ })).value).toBe(
      'Đỏ',
    );
    expect(screen.queryByText(words.orders.moved)).toBeNull();
  });
});
