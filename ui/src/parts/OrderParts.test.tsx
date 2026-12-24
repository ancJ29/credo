import { CANCEL_REASON_MAX } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import {
  CancelAsk,
  CustomerBlock,
  linesLine,
  LinesTable,
  MovePanel,
  noRequestOf,
  outsideLine,
  outsideTag,
  outsideWords,
  ProofPhotos,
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

describe('the move panel', () => {
  const move = (day: string, onMove = vi.fn(), onDay = vi.fn()) =>
    draw(
      <MovePanel
        title="Move"
        label="Day"
        minDay="2026-11-01"
        maxDay="2026-11-30"
        current="2026-11-10"
        day={day}
        busy={false}
        onDay={onDay}
        onMove={onMove}
      />,
    );

  it('always draws its press, which waits for another day; a submit of the form on the day it has moves nothing', () => {
    const onMove = vi.fn();
    const press = () =>
      screen.getByRole<HTMLButtonElement>('button', { name: words.moveDaySubmit });
    const same = move('2026-11-10', onMove);
    expect(press().disabled).toBe(true);

    fireEvent.submit(document.querySelector('form')!);
    expect(onMove).not.toHaveBeenCalled();
    same.unmount();

    move('2026-11-12', onMove);
    expect(press().disabled).toBe(false);
    fireEvent.submit(document.querySelector('form')!);
    expect(onMove).toHaveBeenCalledExactlyOnceWith('2026-11-12');
  });

  it('holds an empty box for a day cleared, and tells the page the day is none when the box is emptied', async () => {
    const onDay = vi.fn();
    const cleared = move('', vi.fn(), onDay);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: words.moveDaySubmit }).disabled,
    ).toBe(true);
    cleared.unmount();

    move('2026-11-12', vi.fn(), onDay);
    await user.clear(screen.getByRole('textbox'));

    expect(onDay).toHaveBeenCalledWith('');
  });
});

describe('the customer block', () => {
  const kept = (extra: Record<string, unknown>, more: Record<string, unknown> = {}) =>
    ({
      id: 'c1',
      code: 'KH-0001',
      name: 'Chị Lan',
      extra,
      ...more,
    }) as never;

  it('says the customer’s own code unless the page gives one, and a walk-in buyer’s tag, with the map link of an address', () => {
    const own = draw(
      <CustomerBlock
        customer={kept({ address: '12 Nguyễn Trãi', mapUrl: 'https://maps.app.goo.gl/abc' })}
      />,
    );
    expect(screen.getByText('KH-0001')).toBeTruthy();
    expect(screen.getByRole('link', { name: DICTIONARIES.en.places.view })).toBeTruthy();
    own.unmount();

    draw(
      <CustomerBlock
        customer={
          {
            walkIn: true,
            name: 'Khách lẻ',
            extra: { address: '5 Hai Bà Trưng', mapUrl: 'https://maps.app.goo.gl/def' },
          } as never
        }
      />,
    );
    expect(screen.getByText(words.walkIn)).toBeTruthy();
    expect(screen.getByRole('link', { name: DICTIONARIES.en.places.view })).toBeTruthy();
  });

  it('labelled, says each of the customer, the phone and the address as a row, and leaves out the phone, the address and the map link a customer lacks', () => {
    const lists = DICTIONARIES.en.lists.columns;
    const full = draw(
      <CustomerBlock
        labelled
        customer={kept({
          phone: '0903 111 001',
          address: '12 Nguyễn Trãi',
          mapUrl: 'https://maps.app.goo.gl/abc',
        })}
      />,
    );
    expect(screen.getByText(words.customer)).toBeTruthy();
    expect(screen.getByText('KH-0001')).toBeTruthy();
    expect(screen.getByText(lists.phone)).toBeTruthy();
    expect(screen.getByText(lists.address)).toBeTruthy();
    expect(screen.getByText('12 Nguyễn Trãi')).toBeTruthy();
    expect(screen.getByRole('link', { name: DICTIONARIES.en.places.view })).toBeTruthy();
    full.unmount();

    const bare = draw(<CustomerBlock labelled customer={kept({})} />);
    expect(screen.getByText(words.customer)).toBeTruthy();
    expect(screen.queryByText(lists.phone)).toBeNull();
    expect(screen.queryByText(lists.address)).toBeNull();
    expect(screen.queryByRole('link', { name: DICTIONARIES.en.places.view })).toBeNull();
    bare.unmount();

    draw(
      <CustomerBlock labelled customer={{ walkIn: true, name: 'Khách lẻ', extra: {} } as never} />,
    );
    expect(screen.getByText(words.walkIn)).toBeTruthy();
  });

  it('labelled and headed, draws nothing where all it would say is the code, and keeps the code beside what the head lacks or a map, and the walk-in tag', () => {
    const lists = DICTIONARIES.en.lists.columns;
    const head = { phone: '0903 111 001', address: '12 Nguyễn Trãi' };
    const same = draw(
      <CustomerBlock
        labelled
        headed={head}
        customer={kept({ phone: head.phone, address: head.address })}
      />,
    );
    expect(screen.queryByText(words.customer)).toBeNull();
    expect(screen.queryByText('KH-0001')).toBeNull();
    same.unmount();

    const mapped = draw(
      <CustomerBlock
        labelled
        headed={head}
        customer={kept({ ...head, mapUrl: 'https://maps.app.goo.gl/abc' })}
      />,
    );
    expect(screen.getByText(words.customer)).toBeTruthy();
    expect(screen.getByText('KH-0001')).toBeTruthy();
    expect(screen.getByRole('link', { name: DICTIONARIES.en.places.view })).toBeTruthy();
    expect(screen.queryByText('Chị Lan')).toBeNull();
    expect(screen.queryByText(lists.phone)).toBeNull();
    expect(screen.queryByText(lists.address)).toBeNull();
    mapped.unmount();

    const lacking = draw(
      <CustomerBlock
        labelled
        headed={{ phone: '', address: '' }}
        customer={kept({ phone: '0903 111 001', address: '12 Nguyễn Trãi' })}
      />,
    );
    expect(screen.getByText(lists.phone)).toBeTruthy();
    expect(screen.getByText(lists.address)).toBeTruthy();
    lacking.unmount();

    const noCode = draw(
      <CustomerBlock labelled headed={{ phone: '', address: '' }} code="" customer={kept({})} />,
    );
    expect(screen.queryByText(words.customer)).toBeNull();
    noCode.unmount();

    draw(
      <CustomerBlock
        labelled
        headed={{ phone: '', address: '' }}
        customer={{ walkIn: true, name: 'Khách lẻ', extra: {} } as never}
      />,
    );
    expect(screen.getByText(words.walkIn)).toBeTruthy();
    expect(screen.queryByText('Khách lẻ')).toBeNull();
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

describe('the proof of a delivery', () => {
  const proof = (reply: {
    photos: { url: string; taken?: { by: string; at: number; source: 'camera' | 'file' } }[];
  }) => {
    const page = {
      api: { getDeliveryPhoto: vi.fn().mockResolvedValue(reply) },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
    } as unknown as PageProps;
    return draw(<ProofPhotos page={page} id="d1" />);
  };
  const URL = 'https://photos.example/a?sig=1';

  it('says who took it and when', async () => {
    atWidth('wide');
    proof({
      photos: [{ url: URL, taken: { by: 'Minh', at: 1_766_000_000_000, source: 'camera' } }],
    });

    expect(await screen.findByText(/Taken by Minh/)).toBeTruthy();
  });

  it('is drawn on a phone too, saying it was sent from a file', async () => {
    atWidth('phone');
    proof({ photos: [{ url: URL, taken: { by: 'Minh', at: 1_766_000_000_000, source: 'file' } }] });

    expect(await screen.findByText(/Sent from a file by Minh/)).toBeTruthy();
  });

  it('is the photo alone, and says nothing of who where that is not known', async () => {
    atWidth('wide');
    proof({ photos: [{ url: URL }] });

    await waitFor(() => expect(document.querySelector('img')).not.toBeNull());
    expect(screen.queryByText(words.proofTitle)).toBeNull();
    expect(screen.queryByText(/Taken by/)).toBeNull();
  });

  it('stacks several photos in the order kept, each with its own line, and one that never arrived says so in its own place', async () => {
    atWidth('wide');
    const second = 'https://photos.example/b?sig=1';
    proof({
      photos: [
        { url: URL, taken: { by: 'Minh', at: 1_766_000_000_000, source: 'camera' } },
        { url: second, taken: { by: 'Minh', at: 1_766_000_060_000, source: 'file' } },
      ],
    });

    await waitFor(() => expect(document.querySelectorAll('img')).toHaveLength(2));
    expect([...document.querySelectorAll('img')].map((one) => one.getAttribute('src'))).toEqual([
      URL,
      second,
    ]);
    expect(screen.getByText(/Taken by Minh/)).toBeTruthy();
    expect(screen.getByText(/Sent from a file by Minh/)).toBeTruthy();
    fireEvent.error(document.querySelectorAll('img')[1]);
    expect(await screen.findByText(words.proofMissing)).toBeTruthy();
    expect(document.querySelectorAll('img')).toHaveLength(1);
    expect(screen.getByText(/Taken by Minh/)).toBeTruthy();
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

  it('is what the order says where its delivery would be, after a cancel’s reason', () => {
    const order = { ...DEMO_ORDERS.find((one) => one.state === 'confirmed')!, request: null };
    expect(noRequestOf(say, { ...order, ...coded })).toBe('Nhà vận chuyển: GHN · Mã vận đơn: A1');
    expect(
      noRequestOf(say, { ...order, state: 'cancelled', cancelReason: 'Đổi ý', ...counter }),
    ).toBe(vi.cancelledWhy.replace('{{reason}}', 'Đổi ý'));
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
