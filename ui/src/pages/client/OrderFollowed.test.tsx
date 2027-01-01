import { addDays, madeOn } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { saves } from '../../../tests/orderMixes';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const LAN = 'EMP-0001';
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const user = userEvent.setup({ delay: null });

/** The draft's page at a computer's width, with the fake as it was before the spies: what somebody else calls. */
function open(as: string | undefined = LAN) {
  atWidth('wide');
  let real!: Api;
  const drawn = openApp(`/orders/${draft.id}`, {
    ...(as ? { as } : {}),
    language: 'vi',
    plain: true,
    override: (_api, original) => {
      real = original;
    },
  });
  return { ...drawn, real: () => real };
}
const noteBox = () =>
  screen.findByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note }, SLOW);
const save = () => screen.getByRole<HTMLButtonElement>('button', { name: words.orders.saveDraft });
const saved = () => screen.findByText(words.orders.done.saved, {}, SLOW);
const said = () => screen.queryByText(words.orders.moved);

describe('a draft followed as it moves under its form', () => {
  it('says nothing of the person’s own save, stored otherwise than typed', async () => {
    open();
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW));
    await user.type(
      screen.getByRole('textbox', { name: new RegExp(`^${words.orders.walkInName}`) }),
      '  Anh Ba  ',
    );
    await user.type(
      screen.getByRole('textbox', { name: words.lists.columns.phone }),
      '0901 234 567',
    );
    await user.type(await noteBox(), '  Gọi trước  ');
    await user.click(save());
    await saved();
    await waitFor(async () => expect((await noteBox()).value).toBe('Gọi trước'), SLOW);
    expect(said()).toBeNull();
  });

  it('says what another changed where a save meets it, and no more once the next save went through', async () => {
    const page = open();
    await user.type(await noteBox(), 'của tôi');
    const read = await page.real().ordersCopy(madeOn(draft.id)!, '');
    const held = read.changed && read.data.records.find(({ record }) => record.id === draft.id);
    if (!held) throw new Error('the draft is not on its day');
    const [first, ...rest] = held.record.lines.map(({ productId, quantity }) => ({
      productId,
      quantity,
    }));
    await page.real().saveOrder(draft.id, {
      version: held.v,
      customerId: (held.record.customer as { id: string }).id,
      lines: [{ ...first, quantity: first.quantity + 3 }, ...rest],
      extra: held.record.extra,
    });
    await user.click(save());
    await screen.findByText(words.orders.moved, {}, SLOW);
    expect((await noteBox()).value).toBe('của tôi');
    await user.click(save());
    await saved();
    await waitFor(() => expect(said()).toBeNull(), SLOW);
  });

  it('sends the save again by itself where another changed nothing of the form, and once only', async () => {
    let touches = 1;
    let real!: Api;
    atWidth('wide');
    const drawn = openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      plain: true,
      override: (spied, original) => {
        real = original;
        spied.saveOrder.mockImplementation(async (id, request) => {
          if (touches > 0) {
            touches -= 1;
            // somebody marks it urgent: a newer version with nothing of the form in it
            const read = await real.ordersCopy(madeOn(id)!, '');
            const held = read.changed && read.data.records.find(({ record }) => record.id === id);
            if (!held) throw new Error('the draft is not on its day');
            await real.markOrderUrgent(id, { version: held.v, urgent: !held.record.urgent });
          }
          return original.saveOrder(id, request);
        });
      },
    });
    await user.type(await noteBox(), 'của tôi');
    await user.click(save());
    await saved();
    expect(drawn.api.saveOrder).toHaveBeenCalledTimes(2);
    expect(said()).toBeNull();

    // moved again under the second try too: refused, with what was typed kept
    touches = 2;
    await user.type(await noteBox(), ' nữa');
    await user.click(save());
    expect(await screen.findByText(words.orders.conflict, {}, SLOW)).toBeTruthy();
    expect((await noteBox()).value).toBe('của tôi nữa');
    // their order shown, the form follows it and keeps what was typed
    await user.click(screen.getByRole('button', { name: words.orders.showTheirs }));
    expect((await noteBox()).value).toBe('của tôi nữa');
  });

  it('says each part another changed as it was and as it is, with what the person typed, and that the order can no longer be changed once it is confirmed', async () => {
    const page = open();
    await user.type(await noteBox(), 'của tôi');
    const theirs = async () => {
      const read = await page.real().ordersCopy(madeOn(draft.id)!, '');
      const held = read.changed && read.data.records.find(({ record }) => record.id === draft.id);
      if (!held) throw new Error('the draft is not on its day');
      return held;
    };
    const held = await theirs();
    const [first] = held.record.lines;
    const other = DEMO_CUSTOMERS.find(
      (one) => one.id !== (held.record.customer as { id: string }).id,
    )!;
    const added = DEMO_PRODUCTS.find(
      (one) => !held.record.lines.some((line) => line.productId === one.id),
    )!;
    await page.real().saveOrder(draft.id, {
      version: held.v,
      customerId: other.id,
      note: 'của họ',
      orderedOn: addDays(DEMO_TODAY, -1),
      deliverOn: addDays(DEMO_TODAY, 1),
      lines: [{ productId: added.id, quantity: 4 }],
      extra: held.record.extra,
    });
    await user.click(save());
    await screen.findByText(words.orders.moved, {}, SLOW);
    const line = (part: string, was: string, now: string) =>
      words.orders.movedPart
        .replace('{{part}}', part)
        .replace('{{was}}', was)
        .replace('{{now}}', now);
    const none = words.orders.movedNone;
    for (const text of [
      `${line(words.orders.note, held.record.note ? `“${held.record.note}”` : none, '“của họ”')}. ${words.orders.movedYours.replace('{{mine}}', '“của tôi”')}`,
      line(words.orders.customer, held.record.customer.name, other.name),
      line(first.name, String(first.quantity), none),
      line(added.name, none, '4'),
      line(words.orders.deliverOn, none, shownDay(addDays(DEMO_TODAY, 1), 'vi')),
      line(words.orders.day, shownDay(DEMO_TODAY, 'vi'), shownDay(addDays(DEMO_TODAY, -1), 'vi')),
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }

    const moved = await theirs();
    await page.real().confirmOrder(draft.id, { version: moved.v });
    await user.click(save());
    await screen.findByText(words.orders.confirmedMeanwhile, {}, SLOW);
    // "Hủy" lets what was typed go and reads the order as it stands
    await user.click(screen.getByRole('button', { name: words.parts.cancel }));
    await waitFor(
      () => expect(screen.queryByText(words.orders.confirmedMeanwhile)).toBeNull(),
      SLOW,
    );
  });

  it('says the walk-in buyer another gave the order by name, phone and address', async () => {
    const page = open();
    await user.type(await noteBox(), 'của tôi');
    const read = await page.real().ordersCopy(madeOn(draft.id)!, '');
    const held = read.changed && read.data.records.find(({ record }) => record.id === draft.id);
    if (!held) throw new Error('the draft is not on its day');
    await page.real().saveOrder(draft.id, {
      version: held.v,
      walkIn: { name: 'Anh Ba', phone: '0901234567', address: '12 Lê Lợi' },
      lines: held.record.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: held.record.extra,
    });
    await user.click(save());
    await screen.findByText(words.orders.moved, {}, SLOW);
    expect(screen.getByText(/Anh Ba · 0901234567 · 12 Lê Lợi/)).toBeTruthy();
  });

  it('calls a buyer with no name another gave the order as everywhere, by the phone', async () => {
    // the owner: who may turn the setting on
    const page = open('');
    await user.type(await noteBox(), 'của tôi');
    await saves({ api: page.real() }, { walkInNoName: true });
    const read = await page.real().ordersCopy(madeOn(draft.id)!, '');
    const held = read.changed && read.data.records.find(({ record }) => record.id === draft.id);
    if (!held) throw new Error('the draft is not on its day');
    await page.real().saveOrder(draft.id, {
      version: held.v,
      walkIn: {
        name: 'Khách lẻ · 0903-111-001',
        unnamed: true,
        phone: '0903111001',
        address: '12 Lê Lợi',
      },
      lines: held.record.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: held.record.extra,
    });
    await user.click(save());
    await screen.findByText(words.orders.moved, {}, SLOW);
    expect(screen.getByText(/Khách lẻ · 0903-111-001 · 12 Lê Lợi/)).toBeTruthy();
  });

  it('says the company’s own field another changed, keeps what was typed in it, and a phone’s folded draft says what it holds', async () => {
    const field = {
      key: 'po',
      label: { vi: 'Số PO', en: 'PO' },
      kind: 'text' as const,
      options: [],
      inList: false,
    };
    atWidth('wide');
    let real!: Api;
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      plain: true,
      override: (spied, original) => {
        real = original;
        spied.listFieldsCopy.mockImplementation(async (version) => {
          const read = await original.listFieldsCopy(version);
          if (read.changed) read.data.orders = [field];
          return read;
        });
      },
    });
    const box = () => screen.findByRole<HTMLInputElement>('textbox', { name: /^Số PO/ }, SLOW);
    await user.type(await box(), 'của tôi');
    const read = await real.ordersCopy(madeOn(draft.id)!, '');
    const held = read.changed && read.data.records.find(({ record }) => record.id === draft.id);
    if (!held) throw new Error('the draft is not on its day');
    await real.saveOrder(draft.id, {
      version: held.v,
      customerId: (held.record.customer as { id: string }).id,
      lines: held.record.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      extra: { po: 'của họ' },
    });
    await user.click(save());
    const text = `${words.orders.movedPart
      .replace('{{part}}', 'Số PO')
      .replace('{{was}}', words.orders.movedNone)
      .replace('{{now}}', 'của họ')}. ${words.orders.movedYours.replace('{{mine}}', 'của tôi')}`;
    expect(await screen.findByText(text, {}, SLOW)).toBeTruthy();
    expect((await box()).value).toBe('của tôi');

    act(() => atWidth('phone'));
    const folded = screen.getByText(words.own.title).closest('[role="button"], button');
    expect(folded?.textContent).toContain('của tôi');
  });
});
