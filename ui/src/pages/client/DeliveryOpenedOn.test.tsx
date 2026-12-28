import { addDays, type DeliveryDoc, madeOn } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_EMPLOYEES, DEMO_TODAY } from '@credo/shared/demo';
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { typeDay } from '../../../tests/typeDay';
import { SLOW } from '../../../tests/wait';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { CHECK_EVERY_MS } from '../../copies';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';

// the map's own window is another test's matter: a press answers it
vi.mock('../../parts/PinWindow', () => ({
  PinWindow: ({ onDone }: { onDone: (point: { lat: number; lng: number }) => void }) => (
    <button type="button" onClick={() => onDone({ lat: 10.5, lng: 106.5 })}>
      pin-done
    </button>
  ),
}));

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const waiting = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;
const other = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0002')!;
const NEXT = addDays(DEMO_TODAY, 1);
const LATER = addDays(DEMO_TODAY, 2);
const MEMO = 'Gọi trước khi đến';

type Record = DeliveryDoc['record'];

/** The delivery’s page of a company with a shop’s place that changes drivers; `moves` writes as a colleague would. */
const open = async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  atWidth('wide');
  let theirs: ((record: Record) => void) | undefined;
  let latest: DeliveryDoc | undefined;
  const change = (data: unknown) => {
    for (const doc of (data as { records: DeliveryDoc[] }).records) {
      if (doc.record.id !== waiting.id) continue;
      if (theirs) {
        theirs(doc.record);
        doc.v = 'theirs';
      }
      latest = structuredClone(doc);
    }
  };
  const conflict = () => Promise.resolve({ kind: 'conflict', current: latest }) as never;
  const drawn = openApp(`/deliveries/${waiting.id}`, {
    language: 'vi',
    override: (api: Spied, original: Api) => {
      api.getConfig.mockImplementation(async () => {
        const read = await original.getConfig();
        const shopPlace = { address: 'Shop', lat: 10, lng: 106 };
        return { ...read, config: { ...read.config, shopPlace, changeDriver: true } };
      });
      api.deliveriesCopy.mockImplementation(async (day) => {
        const read = await original.deliveriesCopy(day, '');
        if (read.changed) change(read.data);
        return read;
      });
      api.checkCopies.mockImplementation(async (held) => {
        const name = `deliveries/${madeOn(waiting.id)!}` as const;
        const reply = await original.checkCopies(name in held ? { ...held, [name]: '' } : held);
        const moved = reply.moved?.[name];
        if (moved) change(moved.data);
        return reply;
      });
      api.moveDelivery.mockImplementation(conflict);
      api.changeDriver.mockImplementation(conflict);
      api.setPoint.mockImplementation(conflict);
    },
  });
  await screen.findByRole('button', { name: words.orders.moveDay }, SLOW);
  const opened = latest!.v;
  /** A colleague's save, brought in by the check of a minute later. */
  const moves = async (write: (record: Record) => void, shown: () => void) => {
    theirs = write;
    vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await waitFor(shown, SLOW);
  };
  return { ...drawn, moves, opened };
};

const said = (text: string) => () => expect(document.body.textContent).toContain(text);
/** Something else of the note: its memo. */
const otherPart = (record: Record) => (record.driverNote = MEMO);
const inWindow = () => within(screen.getByRole('dialog'));
const save = () => user.click(inWindow().getByRole('button', { name: words.parts.save }));
const showTheirs = async () =>
  user.click(await screen.findByRole('button', { name: words.orders.showTheirs }, SLOW));

afterEach(() => {
  vi.useRealTimers();
  focusManager.setFocused(undefined);
});

describe('the window of a delivery’s day, open while the delivery moves', () => {
  const picked = async () => {
    const drawn = await open();
    await user.click(screen.getByRole('button', { name: words.orders.moveDay }));
    typeDay(inWindow().getByRole('textbox', { name: words.orders.moveDayLabel }), NEXT);
    return drawn;
  };

  it('saves over the version it opened on where a colleague moved the day, and over theirs once shown', async () => {
    const { api, moves, opened } = await picked();
    await moves((record) => (record.day = LATER), said(shownDay(LATER, 'vi')));
    await save();
    expect(api.moveDelivery.mock.lastCall![1]).toEqual({ version: opened, day: NEXT });
    await showTheirs();
    await save();
    expect(api.moveDelivery.mock.lastCall![1].version).toBe('theirs');
  });

  it('saves over the newer version where only something else moved', async () => {
    const { api, moves } = await picked();
    await moves(otherPart, said(MEMO));
    await save();
    expect(api.moveDelivery.mock.lastCall![1].version).toBe('theirs');
  });
});

describe('the window of a delivery’s driver, open while the delivery moves', () => {
  const picked = async () => {
    const drawn = await open();
    await user.click(screen.getByRole('button', { name: words.driverChange.change }));
    const choices = await inWindow().findAllByRole('radio', {}, SLOW);
    await user.click(choices[0]);
    return drawn;
  };

  it('saves over the version it opened on where a colleague changed the driver, and over theirs once shown', async () => {
    const { api, moves, opened } = await picked();
    // the page names a driver from the staff, so the memo written with it says the write has arrived
    await moves((record) => {
      record.driver = { ...record.driver, id: other.id, name: other.name };
      record.driverNote = MEMO;
    }, said(MEMO));
    await save();
    expect(api.changeDriver.mock.lastCall![1].version).toBe(opened);
    await showTheirs();
    await save();
    expect(api.changeDriver.mock.lastCall![1].version).toBe('theirs');
  });

  it('saves over the newer version where only something else moved', async () => {
    const { api, moves } = await picked();
    await moves(otherPart, said(MEMO));
    await save();
    expect(api.changeDriver.mock.lastCall![1].version).toBe('theirs');
  });
});

describe('the pin’s map, open while the delivery moves', () => {
  const pressed = async () => {
    const drawn = await open();
    await user.click(await screen.findByRole('button', { name: words.pin.press }, SLOW));
    return drawn;
  };
  const done = () => user.click(screen.getByRole('button', { name: 'pin-done' }));

  it('saves over the version it opened on where a colleague pinned the note', async () => {
    const { api, moves, opened } = await pressed();
    await moves(
      (record) => (record.customer.extra = { ...record.customer.extra, lat: 11, lng: 107 }),
      () => expect(screen.queryByText(words.stops.noPlace)).toBeNull(),
    );
    await done();
    expect(api.setPoint.mock.lastCall![1].version).toBe(opened);
  });

  it('saves over the newer version where only something else moved', async () => {
    const { api, moves } = await pressed();
    await moves(otherPart, said(MEMO));
    await done();
    expect(api.setPoint.mock.lastCall![1].version).toBe('theirs');
  });
});
