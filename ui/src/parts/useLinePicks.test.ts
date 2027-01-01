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

  it('keeps the lines’ figures where the table now names its boxes anew', () => {
    // typed as M 20 and L 30 on a product with sizes alone, which has two colours by now
    const products = [product('one', { size: ['M', 'L'], colour: ['Đen', 'Trắng'] })];
    const lines = [
      {
        productId: 'one',
        quantity: 50,
        cells: [
          { of: { size: 'M' }, quantity: 20 },
          { of: { size: 'L' }, quantity: 30 },
        ],
      },
    ];
    const kept = { productId: 'one', texts: { '["M"]': '20', '["L"]': '30' } };
    const found = adopted(lines, kept, { ...source, products });
    expect(found.lines).toBe(lines);
    expect(Object.values(found.grid!.texts)).toEqual(['20', '30']);
  });

  it('never undoes the figure somebody else gave the line meanwhile', () => {
    const lines = [{ productId: 'one', quantity: 9, cells: [cell('Đen', 9)] }];
    const kept = { productId: 'one', texts: { '["FreeSize","Đen"]': '3' } };
    const found = adopted(lines, kept, source);
    expect(found.lines).toBe(lines);
    expect(found.grid!.texts).toEqual({ '["FreeSize","Đen"]': '9' });
  });

  it('puts no line of the saved order back that was taken off meanwhile', () => {
    const drawn = { record: { lines: [{ productId: 'one', quantity: 1 }] } } as unknown;
    const kept = { productId: 'one', texts: { '["FreeSize","Đen"]': '3' } };
    const found = adopted([], kept, { ...source, drawn: drawn as OrderDoc });
    expect(found).toEqual({ lines: [], grid: undefined });
  });

  it('draws nothing of texts that fit no table where there is no line', () => {
    const found = adopted([], { productId: 'one', texts: { '["XL"]': '1' } }, source);
    expect(found).toEqual({ lines: [], grid: { productId: 'one', texts: {} } });
  });

  it('draws no table for an emptied line of a product with nothing to choose', () => {
    const lines = [{ productId: 'plain', quantity: 0 }];
    const products = [product('plain', {})];
    const found = adopted(lines, { productId: 'plain', texts: {} }, { ...source, products });
    expect(found.lines).toBe(lines);
  });

  it('takes a saved order’s own words for a line it holds', () => {
    const picks = {
      fields: [{ key: 'colour', label: { vi: 'Màu cũ', en: 'Old' } }],
      cells: [cell('Đen', 1)],
    };
    const drawn = { record: { lines: [{ productId: 'one', quantity: 1, picks }] } } as unknown;
    const lines = [{ productId: 'one', quantity: 3, cells: [cell('Đen', 3)] }];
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
