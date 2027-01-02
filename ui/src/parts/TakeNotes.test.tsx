import { addDays } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY, DEMO_WALK_PROOF } from '@credo/shared/demo';
import { demoKindOf } from '@credo/shared/demo-kinds';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { openApp, saves } from '../../tests/open';
import { atWidth } from '../../tests/width';
import { ApiError } from '../api';
import { memoryKeyValue } from '../heldPhotos';
import { DICTIONARIES } from '../i18n';

// A driver who takes the goods first, by the sportswear shop's line read as any company's.

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LINE = demoKindOf('sportswear')!.flow!.line;
// one driver with several notes waiting, and one with a single one and a cancelled one
const MANY = 'EMP-0006';
const ONE = 'EMP-0005';
const waitingOf = (code: string) =>
  DEMO_DELIVERIES.filter((one) => one.driver.code === code && one.state === 'waiting');
const waiting = waitingOf(MANY);
const mine = DEMO_DELIVERIES.filter((one) => one.driver.code === ONE);
const cancelled = mine.filter(
  (one) => one.state === 'cancelled' && !one.failed && one.day > addDays(DEMO_TODAY, -7),
);
const open = (path: string, options: Parameters<typeof openApp>[1] = {}) =>
  openApp(path, {
    as: MANY,
    language: 'vi',
    ...options,
    override: (spied, original, device) => {
      saves(LINE)(spied, original, device);
      options.override?.(spied, original, device);
    },
  });
const tick = (number: string) =>
  screen.getByRole('checkbox', { name: words.myDeliveries.tick.replace('{{number}}', number) });
const press = (count: number) =>
  screen.queryByRole('button', {
    name: words.myDeliveries.takeNotes
      .replace('{{act}}', 'Đã lấy hàng')
      .replace('{{count}}', String(count)),
  });
const ticked = () => screen.getAllByRole<HTMLInputElement>('checkbox').filter((one) => one.checked);
const ready = () => screen.findAllByRole('checkbox');
const takeAll = async () => {
  for (const one of waiting) await user.click(tick(one.number));
  await user.click(press(waiting.length)!);
};

describe('the notes a driver takes together', () => {
  it('tick a note waiting alone as the list opens, and never again after it is taken', async () => {
    const [alone, ...more] = waitingOf(ONE);
    expect(more).toEqual([]);
    open('/my-deliveries?tab=waiting', { as: ONE });
    await ready();
    await waitFor(() => expect(ticked()).toHaveLength(1));
    await user.click(tick(alone.number));
    expect(press(1)).toBeNull();
    expect(ticked()).toHaveLength(0);
  });

  it('are ticked and taken with one press, the one left unticked staying, and those on their way call and map', async () => {
    const { api } = open('/my-deliveries');
    await ready();
    expect(press(1)).toBeNull();
    const [left, ...taken] = waiting;
    for (const one of taken) await user.click(tick(one.number));
    await user.click(press(taken.length)!);

    await waitFor(() => expect(screen.queryAllByRole('checkbox')).toHaveLength(1));
    expect(tick(left.number)).toBeTruthy();
    expect(api.moveDeliveryStatus.mock.calls.map(([id, body]) => [id, body.status])).toEqual(
      expect.arrayContaining(taken.map((one) => [one.id, 'left'])),
    );
    expect(api.moveDeliveryStatus).toHaveBeenCalledTimes(taken.length);
    await user.click(screen.getByRole('tab', { name: `Đang giao${taken.length}` }));
    expect(
      (await screen.findAllByRole('link', { name: words.myDeliveries.call })).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('opens the tab of those on their way where none is left to take', async () => {
    open('/my-deliveries?tab=waiting');
    await ready();
    await takeAll();

    await waitFor(() =>
      expect(screen.getByRole('tab', { selected: true }).textContent).toContain('Đang giao'),
    );
  });

  it('stop where no answer comes, the rest still ticked, and are said not recorded', async () => {
    let calls = 0;
    const { api } = open('/my-deliveries', {
      override: (spied, original) => {
        spied.moveDeliveryStatus.mockImplementation((id, body) => {
          calls += 1;
          return calls === 2
            ? Promise.reject(new ApiError(null))
            : original.moveDeliveryStatus(id, body);
        });
      },
    });
    await ready();
    await takeAll();

    const rest = waiting.length - 1;
    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.notesUnsent.replace('{{count}}', String(rest)),
    );
    expect(api.moveDeliveryStatus).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(ticked()).toHaveLength(rest));
  });

  it('say the one the office cancelled meanwhile by its number, and take the next', async () => {
    let calls = 0;
    const { api } = open('/my-deliveries', {
      override: (spied, original) => {
        spied.moveDeliveryStatus.mockImplementation(async (id, body) => {
          calls += 1;
          if (calls !== 1) return original.moveDeliveryStatus(id, body);
          const note = waiting.find((one) => one.id === id)!;
          return {
            kind: 'conflict',
            current: { v: body.version, record: { ...note, state: 'cancelled' } },
          };
        });
      },
    });
    await ready();
    await takeAll();

    expect((await screen.findByRole('alert')).textContent).toMatch(
      words.myDeliveries.noteGone.replace('{{number}}: ', ''),
    );
    expect(api.moveDeliveryStatus).toHaveBeenCalledTimes(waiting.length);
  });

  it('stop at a session that has ended, and ask to sign in', async () => {
    const { api } = open('/my-deliveries', {
      override: (spied) =>
        spied.moveDeliveryStatus.mockImplementation(() => Promise.reject(new ApiError(401))),
    });
    await ready();
    await takeAll();

    expect(await screen.findByLabelText(words.auth.password)).toBeTruthy();
    expect(api.moveDeliveryStatus).toHaveBeenCalledOnce();
  });

  it('count a note that stands on its way already as taken', async () => {
    const { api } = open('/my-deliveries', {
      override: (spied) => {
        spied.moveDeliveryStatus.mockImplementation((id, body) => {
          const note = waiting.find((one) => one.id === id)!;
          const record = { ...note, status: 'left' };
          return Promise.resolve({ kind: 'conflict', current: { v: body.version, record } });
        });
      },
    });
    await ready();
    await takeAll();

    await waitFor(() => expect(api.moveDeliveryStatus).toHaveBeenCalledTimes(waiting.length));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('say a note that changed by its number, still ticked', async () => {
    open('/my-deliveries', {
      override: (spied) => {
        spied.moveDeliveryStatus.mockImplementation((id, body) => {
          const record = waiting.find((one) => one.id === id)!;
          return Promise.resolve({ kind: 'conflict', current: { v: body.version, record } });
        });
      },
    });
    await ready();
    await takeAll();

    expect((await screen.findByRole('alert')).textContent).toContain(
      words.myDeliveries.noteMoved.replace('{{number}}', waiting[0].number),
    );
    expect(ticked()).toHaveLength(waiting.length);
  });

  it('say the network to be checked where the call gave no answer of any kind', async () => {
    open('/my-deliveries', {
      override: (spied) => {
        spied.moveDeliveryStatus.mockRejectedValue(new TypeError('offline'));
      },
    });
    await ready();
    await takeAll();

    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.notesUnsent.replace('{{count}}', String(waiting.length)),
    );
  });

  it('are taken by credo’s own words where the company named no button for the step', async () => {
    const { word } = LINE.left!.note;
    openApp('/my-deliveries', {
      as: MANY,
      language: 'vi',
      override: saves({ ...LINE, left: { first: true, note: { word } } }),
    });
    await ready();
    await user.click(tick(waiting[0].number));
    const act = words.orders.nextTo.replace('{{status}}', word.vi);
    expect(
      await screen.findByRole('button', {
        name: words.myDeliveries.takeNotes.replace('{{act}}', act).replace('{{count}}', '1'),
      }),
    ).toBeTruthy();
  });

  it.each([
    [403, words.myDeliveries.noteForbidden, 0],
    [500, words.myDeliveries.noteFailed, 1],
  ])(
    'say a note refused (%s) by its number and take the next',
    async (status, said, stillTicked) => {
      let calls = 0;
      const { api } = open('/my-deliveries', {
        override: (spied, original) => {
          spied.moveDeliveryStatus.mockImplementation((id, body) => {
            calls += 1;
            return calls === 1
              ? Promise.reject(new ApiError(status))
              : original.moveDeliveryStatus(id, body);
          });
        },
      });
      await ready();
      await takeAll();

      const [refused] = waiting;
      expect((await screen.findByRole('alert')).textContent).toBe(
        said.replace('{{number}}', refused.number),
      );
      expect(api.moveDeliveryStatus).toHaveBeenCalledTimes(waiting.length);
      await waitFor(() => expect(screen.queryAllByRole('checkbox')).toHaveLength(1));
      expect(ticked()).toHaveLength(stillTicked);
    },
  );

  it('drop a note the office gave to another meanwhile, once its press is refused and the days are asked again', async () => {
    const [gone, ...kept] = waiting;
    let given = false;
    open('/my-deliveries', {
      override: (spied, original) => {
        // the server refuses the driver it left, and sends them its day without it from then on (`partSent`)
        spied.moveDeliveryStatus.mockImplementation((id, body) => {
          if (id !== gone.id) return original.moveDeliveryStatus(id, body);
          given = true;
          return Promise.reject(new ApiError(403));
        });
        spied.checkCopies.mockImplementation(async (held) => {
          const blank = Object.fromEntries(Object.keys(held).map((name) => [name, '']));
          const read = await original.checkCopies(given ? blank : held);
          for (const one of Object.values(read.moved)) {
            const day = one!.data as { records?: { record: { id: string } }[] };
            if (given && day.records) {
              day.records = day.records.filter(({ record }) => record.id !== gone.id);
            }
          }
          return read;
        });
      },
    });
    await ready();
    await takeAll();

    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.noteForbidden.replace('{{number}}', gone.number),
    );
    await waitFor(() => expect(screen.queryByText(gone.customer.name)).toBeNull());
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getByRole('tab', { name: `Đang giao${kept.length}` })).toBeTruthy();
  });

  it('count no note answered "done" that is another’s by now', async () => {
    const other = DEMO_DELIVERIES.find((one) => one.driver.code === ONE)!.driver;
    const { api } = open('/my-deliveries', {
      override: (spied, original) => {
        spied.moveDeliveryStatus.mockImplementation(async (id, body) => {
          const done = await original.moveDeliveryStatus(id, body);
          if (done.kind !== 'done') return done;
          const record = { ...done.doc.record, driver: other };
          return { ...done, doc: { ...done.doc, record } };
        });
      },
    });
    await ready();
    await takeAll();

    expect((await screen.findByRole('alert')).textContent).toContain(
      words.myDeliveries.noteOther.replace('{{number}}', waiting[0].number),
    );
    expect(api.moveDeliveryStatus).toHaveBeenCalledTimes(waiting.length);
    expect(screen.getByRole('tab', { selected: true }).textContent).not.toContain('Đang giao');
  });

  it('say one note not recorded in its own words', async () => {
    open('/my-deliveries', {
      override: (spied) => {
        spied.moveDeliveryStatus.mockRejectedValue(new ApiError(null));
      },
    });
    await ready();
    await user.click(tick(waiting[0].number));
    await user.click(press(1)!);

    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.notesUnsentOne.replace('{{count}}', '1'),
    );
  });

  it('leave the hand where the person put it meanwhile', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    const { api } = open('/my-deliveries', {
      override: (spied, original) => {
        spied.moveDeliveryStatus.mockImplementation(async (id, body) => {
          await held;
          return original.moveDeliveryStatus(id, body);
        });
      },
    });
    await ready();
    await takeAll();
    const elsewhere = screen.getByRole('button', { name: words.nav.hideMenu });
    elsewhere.focus();
    answer();

    await waitFor(() => expect(api.moveDeliveryStatus).toHaveBeenCalledTimes(waiting.length));
    await waitFor(() => expect(screen.queryAllByRole('checkbox')).toHaveLength(0));
    expect(document.activeElement).toBe(elsewhere);
  });

  it('say the take as a status and put the hand on the open tab', async () => {
    open('/my-deliveries?tab=waiting');
    await ready();
    await takeAll();

    const said = words.myDeliveries.taken
      .replace('{{act}}', 'Đã lấy hàng')
      .replace('{{count}}', String(waiting.length));
    await waitFor(() => expect(screen.getByText(said).getAttribute('aria-live')).toBe('polite'));
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('tab', { selected: true }));
      expect(document.activeElement?.textContent).toContain('Đang giao');
    });
  });

  /** A note's page opened from the phone's list, and the way back taken. */
  const openAndBack = async (number: string) => {
    await user.click(screen.getByRole('link', { name: new RegExp(number) }));
    const [back] = await screen.findAllByRole('link', { name: words.myDeliveries.back });
    await user.click(back);
    await ready();
  };

  it('keep their ticks as a note is opened and the list come back to', async () => {
    atWidth('phone');
    open('/my-deliveries');
    await ready();
    await user.click(tick(waiting[0].number));
    await user.click(tick(waiting[1].number));
    await openAndBack(waiting[2].number);

    expect(ticked()).toHaveLength(2);
    atWidth('wide');
  });

  it('leave a note waiting alone unticked once the driver unticked it', async () => {
    atWidth('phone');
    const [alone] = waitingOf(ONE);
    open('/my-deliveries?tab=waiting', { as: ONE });
    await ready();
    await waitFor(() => expect(ticked()).toHaveLength(1));
    await user.click(tick(alone.number));
    await openAndBack(alone.number);

    expect(ticked()).toHaveLength(0);
    atWidth('wide');
  });
});

/** A device's store whose keys a test can read. */
function memory() {
  const kv = memoryKeyValue();
  const held = new Set<string>();
  return {
    ...kv,
    held,
    set: (key: string, value: string) => {
      held.add(key);
      return kv.set(key, value);
    },
  };
}

describe('a note the office cancelled', () => {
  afterEach(() => {
    vi.useRealTimers();
    atWidth('wide');
  });
  it('is told over what is to do until its page is opened on this device', async () => {
    // the device keeps what was opened by its own clock: the demo's day
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${DEMO_TODAY}T09:00:00+07:00`));
    const [gone] = cancelled;
    const heldStore = memory();
    const told = words.myDeliveries.noteCancelled.replace('{{number}}', gone.number);
    const list = open('/my-deliveries?tab=waiting', { as: ONE, heldStore });
    await user.click(await screen.findByRole('link', { name: new RegExp(told) }));
    await waitFor(() => expect([...heldStore.held].join()).toContain(gone.id));
    list.unmount();
    document.body.innerHTML = '';

    open('/my-deliveries?tab=waiting', { as: ONE, heldStore });
    await ready();
    expect(screen.queryByText(told)).toBeNull();
  });

  it('opens its page from a phone’s list, as any note of it', async () => {
    const [gone] = cancelled;
    atWidth('phone');
    open('/my-deliveries?tab=waiting', { as: ONE });
    await user.click(await screen.findByRole('link', { name: new RegExp(gone.number) }));
    expect(await screen.findByRole('heading', { name: new RegExp(gone.number) })).toBeTruthy();
  });

  it('stands under "delivered" as its last card, not in the count, and has no tab', async () => {
    open('/my-deliveries?tab=delivered', { as: ONE });
    const card = await screen.findByRole('region', { name: words.myDeliveries.tabNot });
    expect(within(card).getAllByTestId('driver-card')).toHaveLength(
      mine.filter((one) => one.state === 'cancelled' && one.day > addDays(DEMO_TODAY, -7)).length,
    );
    expect(screen.queryByRole('tab', { name: new RegExp(words.myDeliveries.tabNot) })).toBeNull();
  });
});

describe('a note where the goods are taken first', () => {
  const [note] = waitingOf(ONE);
  const button = (name: string) => screen.queryByRole('button', { name });

  it('has that press alone before they are taken, then "could not deliver" beside "delivered"', async () => {
    open(`/my-deliveries/${note.id}`, { as: ONE });
    await user.click(await screen.findByRole('button', { name: 'Đã lấy hàng' }));

    await screen.findByRole('button', { name: 'Đã giao' });
    await user.click(button(words.myDeliveries.fail)!);
    expect(document.activeElement).toBe(button(words.myDeliveries.fail));
    expect(document.activeElement?.getAttribute('aria-expanded')).toBe('true');
    // the reasons open in the page, under a head that folds them again
    expect(button(words.myDeliveries.failMain)).toBeTruthy();
    await user.click(button(words.myDeliveries.fail)!);
    expect(button(words.myDeliveries.failMain)).toBeNull();
  });

  it('offers no photo and no report before they are taken', async () => {
    open(`/my-deliveries/${note.id}`, { as: ONE });
    await screen.findByRole('button', { name: 'Đã lấy hàng' });

    expect(button(words.myDeliveries.fail)).toBeNull();
    expect(button(words.myDeliveries.deliver)).toBeNull();
    expect(button('Đã giao')).toBeNull();
  });

  it('keeps in view the photos held as the line changed, the goods taken first, then reported', async () => {
    const heldStore = memoryKeyValue();
    const before = openApp(`/my-deliveries/${note.id}`, { as: ONE, language: 'vi', heldStore });
    const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
    await user.upload(
      await screen.findByLabelText(words.myDeliveries.photoField),
      new File([bytes], 'photo.png', { type: 'image/png' }),
    );
    await screen.findByRole('img', { name: words.myDeliveries.photoAlt });
    before.unmount();
    document.body.innerHTML = '';

    const { api } = open(`/my-deliveries/${note.id}`, { as: ONE, heldStore });
    await screen.findByRole('img', { name: words.myDeliveries.photoAlt });
    expect(button('Xong, đã giao')).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Đã lấy hàng' }));
    await user.click(await screen.findByRole('button', { name: 'Xong, đã giao' }));

    await waitFor(() => expect(api.deliver).toHaveBeenCalledOnce());
    expect(api.deliver.mock.calls[0][1].photos).toHaveLength(1);
  });

  it('sends "could not deliver" with the photos still held, one removed left out', async () => {
    const { api } = open(`/my-deliveries/${note.id}`, { as: ONE });
    await user.click(await screen.findByRole('button', { name: 'Đã lấy hàng' }));
    await screen.findByRole('button', { name: 'Đã giao' });
    const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
    for (const name of ['one.png', 'two.png']) {
      await user.upload(
        screen.getByLabelText(words.myDeliveries.photoField),
        new File([bytes], name, { type: 'image/png' }),
      );
    }
    // the second is drawn whole, the first as its thumb
    await screen.findByRole('button', { name: /^Ảnh 1$/ });
    await user.click(screen.getAllByRole('button', { name: words.myDeliveries.removePhoto })[0]);
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Ảnh 1$/ })).toBeNull());
    expect(screen.getByRole('img', { name: words.myDeliveries.photoAlt })).toBeTruthy();
    await user.click(button(words.myDeliveries.fail)!);
    await user.click(await screen.findByRole('radio', { name: 'Khách không nhận' }));
    await user.click(button(words.myDeliveries.failMain)!);

    await waitFor(() => expect(api.failDelivery).toHaveBeenCalledOnce());
    // the one still held was sent first, under its own id, and is the one named
    expect(api.askPhotoAddress).toHaveBeenCalledOnce();
    expect(api.failDelivery.mock.calls[0][1].photos).toEqual([
      api.askPhotoAddress.mock.calls[0][1].id,
    ]);
  });
});
