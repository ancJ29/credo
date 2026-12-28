import { CANCEL_REASON_MAX } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import {
  CancelAsk,
  deliveryReasons,
  orderReasons,
  linesLine,
  LinesTable,
  noRequestOf,
  outsideLine,
  outsideTag,
  outsideWords,
} from './OrderParts';
import { createI18n } from '../i18n';

const words = DICTIONARIES.en.orders;
const user = userEvent.setup({ delay: null });
const ask = (over: { reasons?: readonly string[]; onCancel?: (reason?: string) => void }) => {
  const onClose = vi.fn();
  draw(
    <CancelAsk
      asking
      title={words.cancelRequest}
      text={words.cancelRequestText}
      confirm="Yes, cancel"
      busy={false}
      onCancel={over.onCancel ?? vi.fn()}
      onClose={onClose}
      {...(over.reasons ? { reasons: over.reasons } : {})}
    />,
  );
  return onClose;
};

describe('the question of a cancel', () => {
  it('with no reasons asks no why, and tells the act no reason', async () => {
    atWidth('wide');
    const onCancel = vi.fn();
    ask({ onCancel });

    expect(screen.queryByRole('radio')).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Yes, cancel' }));

    expect(onCancel).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it('with reasons its main waits, and the words typed after "another reason" are told, trimmed', async () => {
    atWidth('phone');
    const onCancel = vi.fn();
    ask({ reasons: ['Not there', 'Wrong address'], onCancel });

    const sheet = await screen.findByRole('dialog');
    const main = within(sheet).getByRole('button', { name: 'Yes, cancel' });
    expect(main.hasAttribute('disabled')).toBe(true);
    await user.click(within(sheet).getByRole('radio', { name: words.reasonOther }));
    expect(
      within(sheet).getByRole('textbox', { name: words.reasonTyped }).getAttribute('maxlength'),
    ).toBe(String(CANCEL_REASON_MAX));
    await user.type(
      within(sheet).getByRole('textbox', { name: words.reasonTyped }),
      ' Call later ',
    );
    await user.click(within(sheet).getByRole('button', { name: 'Yes, cancel' }));

    expect(onCancel).toHaveBeenCalledExactlyOnceWith('Call later');
  });

  it('closes on “keep” without cancelling', async () => {
    atWidth('wide');
    const onCancel = vi.fn();
    const onClose = ask({ onCancel });

    await user.click(await screen.findByRole('button', { name: words.keep }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe('the grey line of the goods’ row', () => {
  it('says one item, and several, with no total', () => {
    const t = DICTIONARIES.en.orders;
    const say = (count: number, total: string | null) =>
      linesLine(((key: string) => key) as never, count, total);

    expect(say(1, null)).toBe('orders.linesCountOne');
    expect(say(2, null)).toBe('orders.linesCount');
    expect(say(1, '10')).toBe('orders.linesHeldOne');
    expect(say(2, '10')).toBe('orders.linesHeld');
    expect(t.linesCount).toBeTruthy();
  });
});

describe('how an order left with no company delivery', () => {
  const say = createI18n('vi').getFixedT('vi');
  const vi = DICTIONARIES.vi.orders;
  const counter = { outside: { how: 'counter' } } as const;
  const carrier = { outside: { how: 'carrier', carrier: 'GHN' } } as const;
  const coded = { outside: { how: 'carrier', carrier: 'GHN', code: 'A1' } } as const;

  it('is said as one line: the counter, or the carrier with its code where there is one; an order that did not leave so says nothing', () => {
    expect(outsideLine(say, {})).toBeUndefined();
    expect(outsideLine(say, counter)).toBe(vi.outsideCounter);
    expect(outsideLine(say, carrier)).toBe('Nhà vận chuyển: GHN');
    expect(outsideLine(say, coded)).toBe('Nhà vận chuyển: GHN · Mã vận đơn: A1');
  });

  it('is read by a search as the carrier and its code, and the counter and an order that did not leave so give none', () => {
    expect(outsideWords({})).toEqual([]);
    expect(outsideWords(counter)).toEqual([]);
    expect(outsideWords(carrier)).toEqual(['GHN', '']);
    expect(outsideWords(coded)).toEqual(['GHN', 'A1']);
  });

  it('is said in a list where the driver would be, none for an order that did not', () => {
    expect(outsideTag(say, {})).toBeUndefined();
    expect(outsideTag(say, counter)).toBe('Giao ngoài · tại quầy');
    expect(outsideTag(say, carrier)).toBe('Giao ngoài · GHN');
  });

  it('is what the order says where its delivery would be; a cancel’s reason is said by its own box, not here', () => {
    const order = { ...DEMO_ORDERS.find((one) => one.state === 'confirmed')!, request: null };
    expect(noRequestOf(say, { ...order, ...coded })).toBe('Nhà vận chuyển: GHN · Mã vận đơn: A1');
    const cancelled = { ...order, state: 'cancelled' as const, cancelReason: 'Đổi ý' };
    expect(noRequestOf(say, cancelled)).toBe(vi.noRequest);
    expect(noRequestOf(say, { ...cancelled, ...counter })).toBe(vi.outsideCounter);
  });
});

describe('the lines’ total', () => {
  const table = (total: number, zero?: string) =>
    draw(
      <LinesTable
        lines={DEMO_ORDERS[0].lines}
        total={total}
        codes={() => ''}
        {...(zero === undefined ? {} : { zero })}
      />,
    );

  it('is drawn as before without the words for nothing, and reads them only at 0', () => {
    const plain = table(5);
    const before = plain.container.innerHTML;
    plain.unmount();
    const given = table(5, 'Nothing');
    expect(given.container.innerHTML).toBe(before);
    given.unmount();

    table(0, 'Nothing');
    expect(screen.getAllByText('Nothing').length).toBeGreaterThan(0);
  });
});

describe('the reasons offered', () => {
  const en = createI18n('en').t;
  const vi_ = createI18n('vi').t;

  it('reads a saved line that is credo’s own in the reader’s language, and another as typed', () => {
    const saved = [...deliveryReasons(vi_), 'Kho đóng cửa'];
    expect(deliveryReasons(en, saved)).toEqual([...deliveryReasons(en), 'Kho đóng cửa']);
    expect(orderReasons(vi_, orderReasons(en))).toEqual(orderReasons(vi_));
  });

  it('offers one line of two that read the same, and nothing of an empty list', () => {
    const [first] = deliveryReasons(en);
    expect(deliveryReasons(en, [first, deliveryReasons(vi_)[0]])).toEqual([first]);
    expect(orderReasons(en, [])).toEqual([]);
  });
});
