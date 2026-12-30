import type { OrderDoc } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import type { TypedBoxes, TypedForm } from '../typedOrders';
import { linesAndNoteAlone, restoredAddRow, restoredEdit } from './keptEdit';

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
