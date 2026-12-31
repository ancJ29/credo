import type { CustomField } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byRoot, editing, openApp, person, type Spied } from '../../tests/open';
import { SLOW } from '../../tests/wait';
import { draw } from '../../tests/render';
import { atWidth, hideByWidthNow } from '../../tests/width';
import type { Api } from '../api';
import { DICTIONARIES } from '../i18n';
import { choose, named } from '../../tests/choose';
import { RecordOwn, useOwnBoxes } from './RecordOwn';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = person('EMP-0005');

const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.id === TUNG.id,
)!;
const sent = DEMO_ORDERS.find((one) => one.id === waiting.order.id)!;

const field = (key: string, vi: string, more: Partial<CustomField> = {}): CustomField => ({
  key,
  label: { vi, en: vi },
  kind: 'text',
  options: [],
  inList: false,
  ...more,
});
const CHANNEL = field('channel', 'Kênh đặt hàng', { onNote: true });
const CRATES = field('crates', 'Số thùng', { kind: 'number' });
const TAKER = field('taker', 'Người nhận');
const HOUR = field('hour', 'Giờ giao');
const THREE = [CHANNEL, CRATES, TAKER];
const FOUR = [...THREE, HOUR];

/** The company has these fields of its orders, and the order `valued`, where one is named, these values. */
const having =
  (
    fields: CustomField[],
    valued?: { id: string; day: string; extra: Record<string, unknown> },
    noteFields: CustomField[] = [],
  ) =>
  (_spied: Spied, original: Api, device: Parameters<typeof byRoot>[0]) => {
    void byRoot(device, async () => {
      await original.saveDocumentFields('orders', { customFields: fields }, '');
    });
    if (noteFields.length > 0) {
      void byRoot(device, async () => {
        await original.saveDocumentFields('deliveries', { customFields: noteFields }, '');
      });
    }
    if (!valued) return;
    // each press is made as the root, at the moment it is made
    void byRoot(device, () => original.ordersCopy(valued.day, '')).then((read) => {
      const held = read.changed
        ? read.data.records.find(({ record }) => record.id === valued.id)!
        : undefined;
      return byRoot(device, () =>
        original.saveOrderFields(valued.id, { version: held!.v, extra: valued.extra }),
      );
    });
  };

const open = (path: string, override: ReturnType<typeof having>, as?: string) =>
  openApp(path, { language: 'vi', override, ...(as ? { as } : {}) });
const number = () => screen.findAllByText(new RegExp(draft.number));
const boxOf = (name: string) => screen.findByRole('textbox', { name });
/** The one card of a record read from 768. */
const card = () => within(document.querySelector<HTMLElement>('[data-part="record-facts"]')!);
const folded = () => screen.findByRole('button', { name: words.own.title });

beforeEach(hideByWidthNow);

describe('an order’s own values on its page', () => {
  it('draws nothing where the company has no field', SLOW, async () => {
    open(`/orders/${sent.id}`, having([]));
    await screen.findAllByText(new RegExp(sent.number));
    expect(screen.queryByText(words.own.title)).toBeNull();
    expect(screen.queryByRole('button', { name: words.own.add })).toBeNull();
  });

  it(
    'adds them in a window, saves them over the version read and reads them in the card',
    SLOW,
    async () => {
      const { api } = open(`/orders/${sent.id}`, having(THREE));
      await user.click(await screen.findByRole('button', { name: words.own.add }));
      const window = within(await screen.findByRole('dialog', { name: words.own.title }));
      const save = window.getByRole<HTMLButtonElement>('button', { name: words.parts.save });
      expect(save.disabled).toBe(true);
      await user.type(window.getByRole('textbox', { name: CRATES.label.vi }), 'ba');
      await user.click(save);
      expect(await window.findByText(words.fields.invalidNumber)).toBeTruthy();
      expect(api.saveOrderFields).toHaveBeenCalledTimes(0);

      await user.clear(window.getByRole('textbox', { name: CRATES.label.vi }));
      await user.type(window.getByRole('textbox', { name: CRATES.label.vi }), '4');
      await user.click(save);

      expect(await screen.findByText(words.own.saved)).toBeTruthy();
      expect(api.saveOrderFields).toHaveBeenLastCalledWith(sent.id, {
        version: expect.any(String) as string,
        extra: { crates: 4 },
      });
      await waitFor(() => expect(card().getByText(CRATES.label.vi)).toBeTruthy());
      expect(card().getByRole('button', { name: words.own.edit })).toBeTruthy();
      expect(card().getByText('4')).toBeTruthy();
    },
  );

  it('closes the window at Escape, saving nothing', SLOW, async () => {
    const { api } = open(`/orders/${sent.id}`, having(THREE));
    await user.click(await screen.findByRole('button', { name: words.own.add }));
    const window = within(await screen.findByRole('dialog', { name: words.own.title }));
    await user.click(window.getByRole('textbox', { name: TAKER.label.vi }));
    expect(api.saveOrderFields).toHaveBeenCalledTimes(0);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the window and says so when the save fails', SLOW, async () => {
    const { api } = open(`/orders/${sent.id}`, having(THREE));
    await user.click(await screen.findByRole('button', { name: words.own.add }));
    api.saveOrderFields.mockRejectedValueOnce(new Error('down'));
    const window = within(await screen.findByRole('dialog', { name: words.own.title }));
    await user.type(window.getByRole('textbox', { name: TAKER.label.vi }), 'Lan');
    await user.click(window.getByRole('button', { name: words.parts.save }));
    expect(await window.findByText(words.own.failed)).toBeTruthy();
    await user.click(window.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('the boxes of a draft’s own values', () => {
  it('stand open for three, and a save sends the values', SLOW, async () => {
    const { api } = open(`/orders/${draft.id}`, having(THREE));
    await number();
    await user.type(await boxOf(TAKER.label.vi), 'Chị Lan');
    expect(screen.queryByRole('button', { name: words.own.title })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() =>
      expect(api.saveOrder).toHaveBeenLastCalledWith(
        draft.id,
        expect.objectContaining({ extra: { taker: 'Chị Lan' } }),
      ),
    );
  });

  it(
    'stand open in their card from 768 however many, a refused box holds the save and says why',
    SLOW,
    async () => {
      const { api } = open(`/orders/${draft.id}`, having(FOUR));
      await number();
      await user.type(await boxOf(CRATES.label.vi), 'x');
      expect(screen.queryByRole('button', { name: words.own.title })).toBeNull();
      await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
      expect(await screen.findByText(words.fields.invalidNumber)).toBeTruthy();
      expect(api.saveOrder).not.toHaveBeenCalled();
    },
  );

  it('stand in one fold on a phone too', SLOW, async () => {
    atWidth('phone');
    open(
      `/orders/${sent.id}`,
      having(FOUR, { id: sent.id, day: sent.day, extra: { taker: 'Lan' } }),
    );
    await user.click(await folded());
    expect(await screen.findByText('Lan')).toBeTruthy();
  });

  it('stand in one fold in a phone’s draft as it is edited', SLOW, async () => {
    atWidth('phone');
    openApp(editing(`/orders/${draft.id}`), { language: 'vi', override: having(FOUR) });
    await user.click(await folded());
    expect(await boxOf(TAKER.label.vi)).toBeTruthy();
  });

  it('says values too long together, and sends nothing', SLOW, async () => {
    const wide = Array.from({ length: 20 }, (_, at) => field(`f${at}`, `Trường ${at}`));
    const long = Object.fromEntries(wide.map(({ key }) => [key, 'a'.repeat(450)]));
    const { api } = open(`/orders/${draft.id}`, having(wide));
    await number();
    const boxes = await screen.findAllByRole('textbox', { name: /^Trường / });
    for (const box of boxes) {
      await user.click(box);
      await user.paste(long['f0']);
    }
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    expect(await screen.findByText(words.lists.tooLong)).toBeTruthy();
    expect(api.saveOrder).not.toHaveBeenCalled();
  });
});

describe('a delivery note’s pages', () => {
  const values = { id: sent.id, day: sent.day, extra: { channel: 'Zalo', crates: 4 } };

  it('show the driver the ticked value alone', SLOW, async () => {
    atWidth('phone');
    open(`/my-deliveries/${waiting.id}`, having(THREE, values), 'EMP-0005');
    expect(await screen.findByText('Zalo')).toBeTruthy();
    expect(screen.getByText(CHANNEL.label.vi)).toBeTruthy();
    expect(screen.queryByText(CRATES.label.vi)).toBeNull();
  });

  it('show the office the same, in the note’s card', SLOW, async () => {
    open(`/deliveries/${waiting.id}`, having(THREE, values));
    await waitFor(() => expect(card().getByText('Zalo')).toBeTruthy());
    expect(card().getByText(CHANNEL.label.vi)).toBeTruthy();
    expect(card().queryByText(CRATES.label.vi)).toBeNull();
  });

  it('show it in the list’s quick view', SLOW, async () => {
    open('/deliveries', having(THREE, values));
    await user.click(await screen.findByRole('link', { name: new RegExp(waiting.number) }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(await sheet.findByText('Zalo')).toBeTruthy();
    expect(sheet.queryByText(CRATES.label.vi)).toBeNull();
  });

  it('show the order’s values in the orders’ quick view', SLOW, async () => {
    open('/orders', having(THREE, values));
    await user.click(await screen.findByRole('link', { name: sent.number }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(await sheet.findByText('Zalo')).toBeTruthy();
    expect(sheet.getByText(CRATES.label.vi)).toBeTruthy();
    expect(sheet.queryByText(TAKER.label.vi)).toBeNull();
  });
});

describe('a delivery note’s own values', () => {
  const PACKS = field('packs', 'Số kiện', { kind: 'number' });

  it('end the give window, and go with the give', SLOW, async () => {
    const { api } = openApp(`/orders/${draft.id}`, {
      language: 'vi',
      confirmed: true,
      override: having([], undefined, [PACKS]),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const window = within(
      await screen.findByRole('dialog', { name: new RegExp(`^${words.orders.confirm}`) }),
    );
    await choose(
      user,
      await window.findByRole('combobox', { name: words.orders.driver }),
      named('Đặng Hoài Nam'),
    );
    const press = window.getByRole('button', { name: words.orders.confirmSubmit });
    await user.type(window.getByRole('textbox', { name: PACKS.label.vi }), 'x');
    await user.click(press);
    expect(await window.findByText(words.fields.invalidNumber)).toBeTruthy();
    expect(api.sendOrder).not.toHaveBeenCalled();
    await user.clear(window.getByRole('textbox', { name: PACKS.label.vi }));
    await user.type(window.getByRole('textbox', { name: PACKS.label.vi }), '3');
    await user.click(press);
    await waitFor(() =>
      expect(api.sendOrder).toHaveBeenLastCalledWith(
        draft.id,
        expect.objectContaining({ extra: { packs: 3 } }),
      ),
    );
  });

  it('stand in one fold in a phone’s give window, which opens to the boxes', SLOW, async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      language: 'vi',
      confirmed: true,
      override: having([], undefined, FOUR),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const window = within(
      await screen.findByRole('dialog', { name: new RegExp(`^${words.orders.confirm}`) }),
    );
    const fold = await window.findByRole('button', { name: words.own.title });
    expect(window.queryByRole('textbox', { name: TAKER.label.vi })).toBeNull();
    await user.click(fold);
    expect(await window.findByRole('textbox', { name: TAKER.label.vi })).toBeTruthy();
  });

  it('are changed on the note’s page by the office, and read by the driver', SLOW, async () => {
    const { api } = openApp(`/deliveries/${waiting.id}`, {
      language: 'vi',
      override: having([], undefined, [PACKS]),
    });
    await user.click(await screen.findByRole('button', { name: words.own.add }));
    const window = within(await screen.findByRole('dialog', { name: words.own.title }));
    await user.type(window.getByRole('textbox', { name: PACKS.label.vi }), '7');
    await user.click(window.getByRole('button', { name: words.parts.save }));
    expect(await screen.findByText(words.own.saved)).toBeTruthy();
    expect(api.saveDeliveryFields).toHaveBeenCalledOnce();
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByRole('button', { name: words.own.edit })).toBeTruthy();
  });
});

describe('the boxes of a form’s own values', () => {
  const PRICE = field('price', 'Giá', { kind: 'number' });
  const PACKS = field('packs', 'Kiện', { kind: 'number' });

  function Kept({ fields, texts }: { fields: CustomField[]; texts: Record<string, string> }) {
    const own = useOwnBoxes(fields, {}, { texts, language: 'en' });
    return <RecordOwn own={own} />;
  }

  it('write a number typed in the other language as the one shown writes it, and leave what does not read', () => {
    draw(<Kept fields={[PRICE, PACKS, TAKER]} texts={{ price: '1.5', packs: 'many' }} />, 'vi');
    const value = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name }).value;
    expect(value('Giá')).toBe('1,5');
    expect(value('Kiện')).toBe('many');
    expect(value(TAKER.label.vi)).toBe('');
  });

  it.each([
    [{}, ''],
    [{ channel: 'Zalo' }, words.person.heldCountOne],
    [{ channel: 'Zalo', taker: 'Lan' }, words.person.heldCount],
  ])('stand in one fold from the fourth field, which says how many hold a value', (texts, said) => {
    draw(<Kept fields={FOUR} texts={texts} />, 'vi');
    const fold = screen.getByRole('button', { name: words.own.title });
    const line = said.replace('{{count}}', String(Object.keys(texts).length));
    expect(fold.parentElement!.textContent).toContain(`${words.own.title}${line}`);
  });

  it('stand open where asked, however many, and are folded as before where not', () => {
    const extra = { channel: 'Zalo', hour: '8 giờ' };
    const plain = draw(<RecordOwn sources={[{ fields: FOUR, extra }]} titled />, 'vi');
    expect(screen.getByRole('button', { name: words.own.title })).toBeTruthy();
    plain.unmount();
    const whole = draw(<RecordOwn sources={[{ fields: FOUR, extra }]} titled open />, 'vi');
    expect(screen.queryByRole('button', { name: words.own.title })).toBeNull();
    for (const said of [words.own.title, CHANNEL.label.vi, 'Zalo', HOUR.label.vi, '8 giờ'])
      expect(screen.getByText(said)).toBeTruthy();
    expect(screen.queryByText(TAKER.label.vi)).toBeNull();
    whole.unmount();
    draw(<RecordOwn sources={[{ fields: FOUR, extra: {} }]} titled open />, 'vi');
    expect(screen.queryByText(words.own.title)).toBeNull();
  });

  it('keep only the press on a page of folds where no value is held', () => {
    const onPress = vi.fn();
    draw(
      <RecordOwn
        sources={[{ fields: THREE, extra: {} }]}
        folded
        act={{ words: 'Thêm', onPress }}
      />,
      'vi',
    );
    expect(screen.getByRole('button', { name: 'Thêm' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.own.title })).toBeNull();
  });
});
