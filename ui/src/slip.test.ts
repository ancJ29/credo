import type { CustomField, Picks } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { type SlipNote, type SlipSight, slipOf } from './slip';

const own = (key: string, vi: string, en: string): CustomField => ({
  key,
  label: { vi, en },
  kind: 'words',
  options: [],
  inList: false,
});

const picks: Picks = {
  fields: [
    { key: 'size', label: { vi: 'Cỡ', en: 'Size' } },
    { key: 'colour', label: { vi: 'Màu', en: 'Colour' } },
  ],
  cells: [
    { of: { size: 'M', colour: 'Đen' }, quantity: 10 },
    { of: { size: 'L', colour: 'Xám' }, quantity: 20 },
  ],
};

const line = (code: string, unit: string, quantity: number, price?: number) => ({
  productId: `p-${code}`,
  code,
  name: `Product ${code}`,
  unit,
  quantity,
  ...(price === undefined ? {} : { price, amount: Math.round(price * quantity) }),
});

/** A note with the shop's own talk on it, and a whole customer's copy. */
const note = (over: Partial<SlipNote> = {}): SlipNote => {
  const made = {
    id: 'n1',
    number: 'GH-001',
    day: '2026-12-28',
    state: 'waiting' as const,
    driver: { id: 'd1', code: 'NV-004', name: 'Tài' },
    order: { id: 'o1', day: '2026-12-27', number: 'DH-012', extra: { channel: 'Zalo' } },
    customer: {
      id: 'c1',
      code: 'KH-1',
      name: 'Sơn Hải',
      extra: { phone: '0908500029', address: 'Nhà xe Đông Hải, Bình Dương (gửi đi Nha Trang)' },
    },
    lines: [{ ...line('AK', 'cái', 30, 100000), picks }, line('VO', 'đôi', 50, 2000)],
    extra: { parcels: '3', seal: '' },
    total: 3100000,
    note: 'ORDER-TALK',
    driverNote: 'DRIVER-TALK',
    ...over,
  };
  return made;
};

const sight = (over: Partial<SlipSight> = {}): SlipSight => ({
  fields: {
    order: [own('channel', 'Kênh đặt hàng', 'Channel')],
    note: [own('parcels', 'Số kiện', 'Parcels'), own('seal', 'Niêm', 'Seal')],
  },
  codeOf: ({ code }) => `${code}-01`,
  language: 'vi',
  prices: true,
  collects: true,
  ...over,
});

describe('what the paper says', () => {
  it('never holds the memo for the driver nor the order’s note', () => {
    expect(JSON.stringify(slipOf(note(), sight()))).not.toMatch(/TALK/);
  });

  it('shows the money only to who may see it, though the lines hold it', () => {
    const blind = slipOf(note(), sight({ prices: false, collects: false }));
    expect(blind).toMatchObject({ priced: false, total: undefined, collect: undefined });
    expect(JSON.stringify(blind)).not.toMatch(/"price"|"amount"|100000|3100000/);
    expect(slipOf(note(), sight())).toMatchObject({
      priced: true,
      total: 3100000,
      collect: 3100000,
      lines: [{ price: 100000, amount: 3000000 }, { price: 2000 }],
    });
    expect(slipOf(note(), sight({ prices: false }))).toMatchObject({
      priced: false,
      total: undefined,
      collect: 3100000,
    });
  });

  it('draws no money where no line holds a price', () => {
    const slip = slipOf(note({ lines: [line('AK', 'cái', 1)], total: undefined }), sight());
    expect(slip).toMatchObject({ priced: false, total: undefined, collect: undefined });
  });

  it('adds the quantities by unit, thousandths too', () => {
    const lines = [
      line('A', 'cái', 0.1),
      line('B', 'đôi', 20),
      line('C', 'cái', 0.2),
      line('D', 'cái', 12345),
    ];
    expect(slipOf(note({ lines }), sight()).totals).toEqual(['12.345,3 cái', '20 đôi']);
  });

  it('holds the fields that hold a value, the order’s first, and no field not ticked', () => {
    const { fields } = slipOf(note(), sight());
    expect(fields.map(({ label, value }) => `${label}: ${value}`)).toEqual([
      'Kênh đặt hàng: Zalo',
      'Số kiện: 3',
    ]);
    const unticked = sight({ fields: { order: [], note: [] } });
    expect(slipOf(note(), unticked).fields).toEqual([]);
  });

  it('keeps the nhà xe’s address as the note holds it, and writes the lines with their picks', () => {
    const slip = slipOf(note(), sight());
    expect(slip.customer).toEqual({
      name: 'Sơn Hải',
      phone: '0908-500-029',
      address: 'Nhà xe Đông Hải, Bình Dương (gửi đi Nha Trang)',
    });
    expect(slip.lines[0]).toMatchObject({
      code: 'AK-01',
      name: 'Product AK',
      quantity: '30 cái',
      picks: {
        columns: ['M', 'L'],
        rows: [
          { name: 'Đen', figures: [10, undefined], total: 10 },
          { name: 'Xám', figures: [undefined, 20], total: 20 },
        ],
        totalled: true,
      },
    });
    expect(slip.lines[1].picks).toBeUndefined();
  });

  it('stands a line’s columns in the products’ own options’ order', () => {
    const goods = [
      {
        ...own('size', 'Cỡ', 'Size'),
        options: ['L', 'M'].map((value) => ({ value, label: { vi: value, en: value } })),
      },
    ];
    const slip = slipOf(note(), sight({ fields: { order: [], note: [], goods } }));
    expect(slip.lines[0].picks!.columns).toEqual(['L', 'M']);
  });

  it('is written in the company’s language', () => {
    const en = slipOf(note({ lines: [line('A', 'cái', 1.5)] }), sight({ language: 'en' }));
    expect(en).toMatchObject({ day: '28 Dec 2026', totals: ['1.5 cái'] });
    expect(en.fields[0].label).toBe('Channel');
    expect(slipOf(note(), sight()).day).toBe('28/12/2026');
  });

  it('fills a waiting note’s empty phone from the record, and no other note’s', () => {
    const customer = { id: 'c1', code: 'KH-1', name: 'Sơn Hải', extra: {} };
    const record = { ...customer, extra: { phone: '0908500029' } };
    const filled = (state: SlipNote['state']) =>
      slipOf(note({ state, customer }), sight({ record })).customer.phone;
    expect(filled('waiting')).toBe('0908-500-029');
    expect(filled('delivered')).toBe('');
  });
});

describe('the paper of a note with no lines', () => {
  const bare = () => note({ lines: [], total: undefined, message: { text: '10 áo đen\n5 quần' } });

  it('no lines, no total: the customer’s words stand where the lines would', () => {
    expect(slipOf(bare(), sight())).toMatchObject({
      lines: [],
      totals: [],
      total: undefined,
      priced: false,
      message: '10 áo đen\n5 quần',
    });
    expect(slipOf(note({ message: { text: 'x' } }), sight()).message).toBeUndefined();
  });
});
