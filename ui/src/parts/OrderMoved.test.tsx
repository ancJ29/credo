import { type CustomField, type OrderDoc } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { boxesOf, followOrder } from '../orderFollow';
import { OrderMoved, useOrderFollow } from './OrderMoved';
import { useOwnBoxes } from './RecordOwn';

const words = DICTIONARIES.vi.orders;
const user = userEvent.setup({ delay: null });
const record = DEMO_ORDERS.find((one) => one.state === 'confirmed')!;
const [line] = record.lines;
const doc: OrderDoc = { v: 'a', record };

/** What is said of a part: its name, as it was and as it is. */
const part = (name: string, was: string, now: string) =>
  words.movedPart.replace('{{part}}', name).replace('{{was}}', was).replace('{{now}}', now);

const field = (key: string, name: string): CustomField => ({
  key,
  label: { vi: name, en: name },
  kind: 'text',
  options: [],
  inList: false,
});

describe('what changed under the person', () => {
  it('says "none" for a customer, a product and a day it cannot name, and a buyer by what was typed', () => {
    const base = { ...boxesOf(doc), customerId: 'gone', deliverOn: '', lines: [] };
    const theirs = {
      ...base,
      walkInOn: true,
      buyer: { name: 'Lê Văn', phone: '', address: '9 Lê Lợi', mapUrl: '' },
      lines: [{ productId: 'unknown', quantity: Number.NaN }],
    };
    const { changes } = followOrder(base, theirs, base);
    draw(<OrderMoved changes={changes} docs={[doc]} products={[]} />, 'vi');
    expect(
      screen.getByText(part(words.customer, words.movedNone, 'Lê Văn · 9 Lê Lợi')),
    ).toBeTruthy();
    expect(screen.getByText(part(words.movedNone, words.movedNone, words.movedNone))).toBeTruthy();
  });

  it('says the customer’s words as they were and as they are, "none" for words taken off', () => {
    const base = { ...boxesOf(doc), message: 'áo đen' };
    const { changes } = followOrder(base, { ...base, message: '' }, base);
    draw(<OrderMoved changes={changes} docs={[doc]} products={[]} />, 'vi');
    expect(screen.getByText(part(words.message, '“áo đen”', words.movedNone))).toBeTruthy();
  });

  it('says a picked line by its quantity where the fields no longer name its figures', () => {
    const base = { ...boxesOf(doc), lines: [{ productId: line.productId, quantity: 2 }] };
    const theirs = {
      ...base,
      lines: [
        { productId: line.productId, quantity: 3, cells: [{ of: { size: 's' }, quantity: 3 }] },
      ],
    };
    const { changes } = followOrder(base, theirs, base);
    draw(<OrderMoved changes={changes} docs={[doc]} products={[]} />, 'vi');
    expect(screen.getByText(part(line.name, '2', '3'))).toBeTruthy();
  });

  it('says an own field by its name and value, and nothing of one the company no longer has', () => {
    const base = { ...boxesOf(doc), extra: {} };
    const { changes } = followOrder(base, { ...base, extra: { po: 'PO-1', old: 'x' } }, base);
    draw(
      <OrderMoved changes={changes} docs={[doc]} products={[]} fields={[field('po', 'PO')]} />,
      'vi',
    );
    expect(screen.getByText(part('PO', words.movedNone, 'PO-1'))).toBeTruthy();
    expect(screen.queryByText(/: x\b/)).toBeNull();
  });
});

const FIELDS = [field('po', 'PO'), field('dock', 'Dock')];

/** A form's two own boxes over a version of the order, and a press that lands a newer one. */
function Form({ latest }: { latest: OrderDoc }) {
  const [drawn, setDrawn] = useState(doc);
  const own = useOwnBoxes(FIELDS, drawn.record.extra);
  useOrderFollow({
    drawn,
    latest,
    boxes: boxesOf(drawn),
    own,
    draw: (_boxes, next) => setDrawn(next),
  });
  return (
    <>
      {FIELDS.map(({ key }) => (
        <input
          key={key}
          aria-label={key}
          value={own.texts[key]}
          onChange={(event) => own.set(key, event.currentTarget.value)}
        />
      ))}
    </>
  );
}

describe('a newer order under the form’s own boxes', () => {
  it('keeps the box typed in and shows theirs in the box left alone', async () => {
    const { rerender } = draw(<Form latest={doc} />, 'vi');
    await user.type(screen.getByLabelText('po'), 'mine');
    const newer = { v: 'b', record: { ...doc.record, extra: { po: 'theirs', dock: 'D2' } } };
    rerender(<Form latest={newer} />);
    expect(screen.getByLabelText<HTMLInputElement>('po').value).toBe('mine');
    expect(screen.getByLabelText<HTMLInputElement>('dock').value).toBe('D2');
  });
});
