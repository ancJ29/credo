import type { Customer, Product } from '@credo/shared';
import { renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, test } from 'vitest';
import { draw } from '../../tests/render';
import { sheetOf } from '../../tests/pickSheet';
import { atWidth } from '../../tests/width';
import { createI18n } from '../i18n';
import { usePickables } from './orderPickables';
import { RecordPicker } from './RecordPicker';

const products: Product[] = [
  {
    id: 'a',
    code: 'AK-01',
    name: 'Áo khoác',
    unit: 'cái',
    price: 120000,
    stocked: false,
    extra: {},
  },
  { id: 'b', code: 'NO-01', name: 'Nón', unit: 'cái', stocked: false, extra: {} },
];

const i18n = createI18n('vi');
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(I18nextProvider, { i18n }, children);

const linesOf = (prices: boolean) =>
  renderHook(() => usePickables([], products, prices), {
    wrapper,
  }).result.current.pickableProducts.map(({ line }) => line);

test('a product’s line is its code alone; a price says what it is for', () => {
  expect(linesOf(true)).toEqual([expect.stringMatching(/^120\.000\sđ \/ cái · AK-01$/), 'NO-01']);
  expect(linesOf(false)).toEqual(['AK-01', 'NO-01']);
});

test('a customer’s line is their phone and code', () => {
  const customers = [{ id: 'c', code: 'KH-001', name: 'Minh', extra: { phone: '0912345678' } }];
  const { result } = renderHook(() => usePickables(customers, [], false), { wrapper });
  expect(result.current.pickableCustomers[0]?.line).toBe('0912-345-678 · KH-001');
});

test('the customers stand A to Z, as Vietnamese orders them', () => {
  const customers = ['Ðức', 'Bình', 'Ân', 'An'].map((name, at) => ({
    id: String(at),
    code: `KH-${at}`,
    name,
    extra: {},
  }));
  const { result } = renderHook(() => usePickables(customers, [], false), { wrapper });
  expect(result.current.pickableCustomers.map(({ name }) => name)).toEqual([
    'An',
    'Ân',
    'Bình',
    'Ðức',
  ]);
});

const BUYERS: Customer[] = [
  ['KH-001', 'Shop Thể Thao Minh Quân', '0908500001', '327A Hà Huy Giáp, Quận 12'],
  ['KH-002', 'Thể Thao Gia Huy', '0908500002', '196 Hà Huy Giáp, Quận 12'],
  ['KH-003', 'Shop Bóng Rổ Gia Bảo', '0908500003', '272 Huỳnh Văn Lũy, Thủ Dầu Một'],
].map(([code, name, phone, address]) => ({
  id: code,
  code,
  name,
  extra: { phone, address },
}));
const ADD = 'Thêm khách hàng';
/** More than a phone's sheet searches past. */
const MANY: Customer[] = [
  ...BUYERS,
  ...Array.from({ length: 6 }, (_, at) => ({
    id: `c-${at}`,
    code: `KH-1${at}`,
    name: `Đại lý ${at}`,
    extra: {},
  })),
];

function BuyerBox() {
  const { pickableCustomers } = usePickables(MANY, [], false);
  return (
    <RecordPicker
      label="Khách hàng"
      placeholder="Chọn"
      records={pickableCustomers}
      value=""
      onChange={() => {}}
      add={{ bare: ADD, onAdd: () => {} }}
      noMatch="Không có"
    />
  );
}

describe.each(['wide', 'phone'] as const)('a new order’s customer looked for, %s', (width) => {
  const user = userEvent.setup({ delay: null });
  /** The customers' rows drawn for what is typed, and that the row that adds stands with them. */
  const found = async (typed: string) => {
    atWidth(width);
    draw(<BuyerBox />, 'vi');
    if (width === 'wide') {
      await user.type(screen.getByRole('combobox', { name: 'Khách hàng' }), typed);
      const rows = screen.getAllByRole('option').map((row) => row.textContent);
      expect(rows.at(-1)).toContain(typed);
      return rows.slice(0, -1);
    }
    await user.click(screen.getByRole('button', { name: /Khách hàng/ }));
    const sheet = await sheetOf('Khách hàng');
    await user.type(sheet.getByRole('searchbox'), typed);
    expect(sheet.getByRole('button', { name: new RegExp(typed) })).toBeTruthy();
    return sheet.queryAllByRole('radio').map((row) => row.textContent);
  };

  it.each(['Gia Huy', '0908 500 002'])('finds by name or phone alone: %s', async (typed) => {
    expect(await found(typed)).toEqual(['Thể Thao Gia Huy 0908-500-002 · KH-002']);
  });

  it.each(['Hà Huy Giáp', 'KH-002'])('finds nobody by address or code: %s', async (typed) => {
    expect(await found(typed)).toEqual([]);
  });
});
