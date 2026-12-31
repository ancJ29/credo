import type { CustomField, OrderDoc, Product } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { adopted, takesPicks } from './useLinePicks';

const field = (key: string, label: string): CustomField => ({
  key,
  label: { vi: label, en: label },
  kind: 'words',
  options: [],
  inList: false,
  pickedOnOrder: true,
});
const FIELDS = [field('size', 'Size'), field('colour', 'Màu')];
const product = (id: string, extra: Record<string, unknown>) =>
  ({ id, code: id, name: id, unit: 'cái', extra }) as unknown as Product;
// one size and two colours: the window asked the colour alone
const PRODUCTS = [product('one', { size: ['FreeSize'], colour: ['Đen', 'Trắng'] })];
const source = { products: PRODUCTS, fields: FIELDS, drawn: null, language: 'vi' as const };
const cell = (colour: string, quantity: number) => ({
  of: { size: 'FreeSize', colour },
  quantity,
});

describe('a table kept on the device, over the lines the form starts from', () => {
  it('puts the figures of a window’s boxes on the line, made where there is none', () => {
    const found = adopted([], { productId: 'one', texts: { '["Trắng"]': '7' } }, source);
    expect(found.lines).toEqual([{ productId: 'one', quantity: 7, cells: [cell('Trắng', 7)] }]);
    expect(Object.values(found.grid!.texts)).toEqual(['7']);
  });

  it('keeps a line’s own quantity with nothing typed, and none beside a wrong figure', () => {
    const lines = [{ productId: 'one', quantity: 4 }];
    expect(adopted(lines, { productId: 'one', texts: {} }, source).lines).toEqual(lines);
    const wrong = { productId: 'one', texts: { '["FreeSize","Đen"]': 'x' } };
    expect(adopted(lines, wrong, source).lines).toEqual([{ productId: 'one', quantity: 0 }]);
  });

  it('leaves the lines where there is no table: none kept, the product gone, nothing to choose', () => {
    const lines = [{ productId: 'gone', quantity: 2 }];
    expect(adopted(lines, undefined, source).lines).toBe(lines);
    expect(adopted(lines, { productId: 'gone', texts: {} }, source).lines).toBe(lines);
  });

  it('takes a saved order’s own words for a line it holds', () => {
    const picks = {
      fields: [{ key: 'colour', label: { vi: 'Màu cũ', en: 'Old' } }],
      cells: [cell('Đen', 1)],
    };
    const drawn = { record: { lines: [{ productId: 'one', quantity: 1, picks }] } } as unknown;
    const lines = [{ productId: 'one', quantity: 1, cells: [cell('Đen', 1)] }];
    const found = adopted(
      lines,
      { productId: 'one', texts: { '["FreeSize","Đen"]': '3' } },
      { ...source, drawn: drawn as OrderDoc },
    );
    expect(found.lines).toEqual([{ productId: 'one', quantity: 3, cells: [cell('Đen', 3)] }]);
  });

  it('says whether a product has something to choose', () => {
    expect(takesPicks('one', PRODUCTS, FIELDS)).toBe(true);
    expect(takesPicks('one', PRODUCTS, [])).toBe(false);
    expect(takesPicks('gone', PRODUCTS, FIELDS)).toBe(false);
  });
});
