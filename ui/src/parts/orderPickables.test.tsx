import type { Product } from '@credo/shared';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { expect, test } from 'vitest';
import { createI18n } from '../i18n';
import { usePickables } from './orderPickables';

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
