import type { CustomField, OrderDoc, Product } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { PageProps } from '../page';
import type { TypedBoxes, TypedForm } from '../typedOrders';
import { linesAndNoteAlone, restoredAddRow, restoredEdit } from './keptEdit';
import { useFormStart, useSpentForm } from './useTypedOrder';

const boxes: TypedBoxes = {
  customerId: 'c1',
  walkInOn: false,
  buyer: { name: '', phone: '', address: '', mapUrl: '' },
  lines: [],
  note: '',
  orderedOn: '2026-12-01',
  deliverOn: '',
  own: { po: 'PO-1' },
};
const kept = (now: Partial<TypedBoxes>): TypedForm => ({
  boxes: { ...boxes, ...now },
  addRow: { productId: '', productText: '', quantityText: '' },
  urgent: false,
  language: 'vi',
  at: 0,
  from: { v: '1', boxes },
});

describe('a kept edit on a confirmed order', () => {
  it('goes on where the lines and the note alone changed, and not where an own field did', () => {
    expect(linesAndNoteAlone(kept({ note: 'new', lines: [{ productId: 'p', quantity: 2 }] }))).toBe(
      true,
    );
    // the customer's words are a correction's too
    expect(linesAndNoteAlone(kept({ message: '10 áo' }))).toBe(true);
    expect(linesAndNoteAlone(kept({ own: { po: 'PO-2' } }))).toBe(false);
    expect(linesAndNoteAlone(kept({ deliverOn: '2026-12-09' }))).toBe(false);
  });
});

describe('the add row as it comes back', () => {
  const addRow = { productId: 'p', productText: 'P', quantityText: '3' };
  const picked = [{ productId: 'p', quantity: 2, cells: [{ of: { size: 'M' }, quantity: 2 }] }];

  it('is none where its product’s line is picked, since the box never adds to a picked line', () => {
    expect(restoredAddRow(addRow, picked, undefined)).toBeUndefined();
  });

  it('stays where the line is not picked, or its grid is open', () => {
    expect(restoredAddRow(addRow, [{ productId: 'p', quantity: 2 }], undefined)).toBe(addRow);
    expect(restoredAddRow(addRow, picked, { productId: 'p', texts: {} })).toBe(addRow);
  });
});

describe('a kept edit read off the device with no order day', () => {
  const doc: OrderDoc = { v: '2', record: DEMO_ORDERS[0] };

  // the device's reader takes a day of none (`TypedBoxes`), whatever wrote it
  it('stands on the day of the version it was typed on, else on none', () => {
    const found = kept({ orderedOn: null, own: {} });
    expect(restoredEdit(found, doc, [], 'vi').boxes.orderedOn).toBe(
      doc.record.orderedOn ?? doc.record.day,
    );
    const undated = {
      ...found,
      from: { v: '1', boxes: { ...boxes, orderedOn: null, own: {} } },
    };
    expect(restoredEdit(undated, doc, [], 'vi').boxes.orderedOn).toBe(
      doc.record.orderedOn ?? doc.record.day,
    );
  });
});

describe('a correction kept with boxes left empty, over a draft again', () => {
  const size: CustomField = {
    key: 'size',
    label: { vi: 'Size', en: 'Size' },
    kind: 'words',
    options: [],
    inList: false,
    pickedOnOrder: true,
  };
  const product = (id: string, extra: Record<string, unknown>) =>
    ({ id, code: id, name: id, unit: 'cái', extra }) as unknown as Product;

  it('holds none of a card with nothing chosen, and one of a plain product the order does not hold', () => {
    const doc: OrderDoc = { v: '2', record: DEMO_ORDERS[0] };
    const lines = [
      { productId: 'sized', quantity: 0 },
      { productId: 'plain', quantity: 0 },
    ];
    const { result } = renderHook(() =>
      useFormStart({
        doc,
        found: kept({ lines, own: {} }),
        copy: undefined,
        customers: [],
        products: [product('sized', { size: ['M', 'L'] }), product('plain', {})],
        fields: [],
        productFields: [size],
        judged: false,
        tomorrow: '',
      }),
    );
    expect(
      result.current.lines.filter(({ productId }) =>
        lines.some((one) => one.productId === productId),
      ),
    ).toEqual([
      { productId: 'sized', quantity: 0 },
      { productId: 'plain', quantity: 1 },
    ]);
  });
});

describe('a kept draft whose line by size had its figures erased', () => {
  it('comes back with none of it, not the order’s quantity with no size', () => {
    const [first] = DEMO_ORDERS[0].lines;
    const cells = [{ of: { size: 'M' }, quantity: first.quantity }];
    const doc: OrderDoc = {
      v: '2',
      record: { ...DEMO_ORDERS[0], lines: [{ ...first, picks: { fields: [], cells } }] },
    };
    const lines = [{ productId: first.productId, quantity: 0 }];
    const { result } = renderHook(() =>
      useFormStart({
        doc,
        found: kept({ lines, own: {} }),
        copy: undefined,
        customers: [],
        products: [],
        fields: [],
        productFields: [],
        judged: false,
        tomorrow: '',
      }),
    );
    expect(result.current.lines.filter((line) => line.productId === first.productId)).toEqual(
      lines,
    );
  });
});

describe('a new order’s form once its saved order’s page is asked for', () => {
  const router = ({ children }: { children: ReactNode }) =>
    createElement(MemoryRouter, {
      initialEntries: ['/orders', '/orders/new?typed=a', '/orders/new?typed=a&step=2'],
      initialIndex: 2,
      children,
    });
  /** The form still on the screen, on step 2. */
  const drawn = () =>
    renderHook(
      () => ({
        ...useSpentForm({} as PageProps, 'a'),
        go: useNavigate(),
        path: useLocation().pathname,
      }),
      { wrapper: router },
    ).result;

  it('walks on past a way back made before that page is drawn', () => {
    const form = drawn();
    act(() => form.current.opened());
    act(() => void form.current.go(-1));
    expect(form.current.path).toBe('/orders');
  });

  it('stays through any other change of its address', () => {
    const form = drawn();
    act(() => form.current.opened());
    act(() => void form.current.go('/orders/new?typed=a&step=1', { replace: true }));
    expect(form.current.path).toBe('/orders/new');
  });
});
