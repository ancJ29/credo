import { type OrderDoc } from '@credo/shared';
import { DEMO_ORDERS } from '@credo/shared/demo';
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { CHECK_EVERY_MS } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const order = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;

type Record = OrderDoc['record'];

const field = (key: string, label: string) => ({
  key,
  label: { vi: label, en: label },
  kind: 'text' as const,
  options: [],
  inList: false,
});

/** The order sent with a carrier, with two fields of the company's own; `moves` writes it as a colleague would. */
function shared() {
  let theirs: ((record: Record) => void) | undefined;
  const change = (data: unknown) => {
    for (const doc of (data as { records: OrderDoc[] }).records) {
      if (doc.record.id !== order.id) continue;
      doc.record.outside = { how: 'carrier', carrier: 'Nhà xe Kim Long', code: 'KL1' };
      doc.record.extra = { po: 'A1', wh: 'B1' };
      if (theirs) {
        theirs(doc.record);
        doc.v = 'theirs';
      }
    }
  };
  const override = (api: Spied, original: Api) => {
    api.listFieldsCopy.mockImplementation(async (version) => {
      const read = await original.listFieldsCopy(version);
      if (read.changed) read.data.orders = [field('po', 'Số PO'), field('wh', 'Kho')];
      return read;
    });
    api.ordersCopy.mockImplementation(async (day) => {
      const read = await original.ordersCopy(day, '');
      if (read.changed) change(read.data);
      return read;
    });
    api.checkCopies.mockImplementation(async (held) => {
      const name = `orders/${order.day}` as const;
      const reply = await original.checkCopies(name in held ? { ...held, [name]: '' } : held);
      const moved = reply.moved?.[name];
      if (moved) change(moved.data);
      return reply;
    });
    api.mendCarrier.mockResolvedValue({ kind: 'conflict' } as never);
    api.saveOrderFields.mockResolvedValue({ kind: 'conflict' } as never);
  };
  return {
    override,
    /** A colleague's save, brought in by the check of a minute later. */
    moves: async (write: (record: Record) => void, shown: () => void) => {
      theirs = write;
      vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
      act(() => focusManager.setFocused(false));
      act(() => focusManager.setFocused(true));
      await waitFor(shown, SLOW);
    },
  };
}

const open = async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  atWidth('wide');
  const other = shared();
  const drawn = openApp(`/orders/${order.id}`, {
    as: 'EMP-0001',
    language: 'vi',
    plain: true,
    override: other.override,
  });
  await screen.findByText('KL1', {}, SLOW);
  const first = (await drawn.api.ordersCopy.mock.results[0].value) as {
    data: { records: OrderDoc[] };
  };
  const doc = first.data.records.find(({ record }) => record.id === order.id)!;
  return { ...drawn, ...other, doc, opened: doc.v };
};
/** The press that shows the colleague's record, after a save refused. */
const showTheirs = async () =>
  user.click(
    await within(screen.getByRole('dialog')).findByRole('button', {
      name: words.orders.showTheirs,
    }),
  );
/** The window's "Lưu". */
const save = () =>
  user.click(within(screen.getByRole('dialog')).getByRole('button', { name: words.parts.save }));

afterEach(() => {
  vi.useRealTimers();
  focusManager.setFocused(undefined);
});

/** A read of the page's copy that shows the colleague's write: the pieces of the page under the window. */
const said = (text: string) => () => expect(document.body.textContent).toContain(text);

describe('the tracking code’s pencil, open while the order moves', () => {
  const typed = async () => {
    const drawn = await open();
    await user.click(screen.getByRole('button', { name: words.orders.changeCode }));
    const box = within(await screen.findByRole('dialog')).getByRole('textbox', {
      name: words.orders.outsideCode,
    });
    await user.clear(box);
    await user.type(box, 'MINE');
    return drawn;
  };

  it('saves over the version it opened on where a colleague wrote the code, and over theirs once shown', async () => {
    const drawn = await typed();
    drawn.api.mendCarrier.mockResolvedValue({
      kind: 'conflict',
      current: {
        ...drawn.doc,
        v: 'theirs',
        record: {
          ...drawn.doc.record,
          outside: { how: 'carrier', carrier: 'Nhà xe Kim Long', code: 'THEIRS' },
        },
      },
    });
    await drawn.moves((record) => {
      if (record.outside?.how === 'carrier') record.outside.code = 'THEIRS';
    }, said('THEIRS'));
    await save();
    expect(drawn.api.mendCarrier.mock.lastCall![1].version).toBe(drawn.opened);
    await showTheirs();
    await save();
    expect(drawn.api.mendCarrier.mock.lastCall![1].version).toBe('theirs');
  });

  it('saves over the newer version where only something else moved', async () => {
    const drawn = await typed();
    await drawn.moves((record) => {
      if (record.outside?.how === 'carrier') record.outside.carrier = 'Nhà xe Khác';
    }, said('Nhà xe Khác'));
    await save();
    expect(drawn.api.mendCarrier.mock.lastCall![1]).toEqual({
      version: 'theirs',
      outside: { how: 'carrier', carrier: 'Nhà xe Khác', code: 'MINE' },
    });
  });
});

describe('the window of the order’s own fields, open while the order moves', () => {
  const typed = async () => {
    const drawn = await open();
    await user.click(await screen.findByRole('button', { name: words.own.edit }, SLOW));
    const box = within(await screen.findByRole('dialog')).getByRole('textbox', { name: 'Số PO' });
    await user.clear(box);
    await user.type(box, 'MINE');
    return drawn;
  };

  it('saves over the version it opened on where a colleague wrote the same field, and over theirs once shown', async () => {
    const drawn = await typed();
    drawn.api.saveOrderFields.mockResolvedValue({
      kind: 'conflict',
      current: {
        ...drawn.doc,
        v: 'theirs',
        record: { ...drawn.doc.record, extra: { po: 'THEIRS', wh: 'B1' } },
      },
    });
    await drawn.moves((record) => (record.extra = { po: 'THEIRS', wh: 'B1' }), said('THEIRS'));
    await save();
    expect(drawn.api.saveOrderFields.mock.lastCall![1].version).toBe(drawn.opened);
    await showTheirs();
    await save();
    expect(drawn.api.saveOrderFields.mock.lastCall![1].version).toBe('theirs');
  });

  it('saves over the newer version where a colleague wrote another field', async () => {
    const drawn = await typed();
    await drawn.moves((record) => (record.extra = { po: 'A1', wh: 'THEIRS' }), said('THEIRS'));
    await save();
    expect(drawn.api.saveOrderFields.mock.lastCall![1]).toEqual({
      version: 'theirs',
      extra: { po: 'MINE', wh: 'THEIRS' },
    });
  });
});
