import { DAY_CLOSED, PHOTOS_FULL } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY, DEMO_WALK_PROOF, demoId } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { changeRequests, deliveryAt } from '../../../tests/deliveries';
import { openApp, type Spied } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import type { KeyValue } from '../../copies';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.en;
const mine = DEMO_DELIVERIES.filter(
  (one) => one.day === DEMO_TODAY && one.driver.code === 'EMP-0005',
);
const waiting = mine.find((one) => one.state === 'waiting')!;
const delivered = mine.find((one) => one.state === 'delivered')!;
const at = ({ id }: { id: string }) => `/my-deliveries/${id}`;

function memory(): KeyValue & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

const take = async () => {
  const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
  await userEvent.upload(
    await screen.findByLabelText(words.myDeliveries.photoField),
    new File([bytes], 'photo.png', { type: 'image/png' }),
  );
};
const held = () => screen.findByRole('img', { name: words.myDeliveries.photoAlt });
const notSent = (count: number) => words.myDeliveries.notSent.replace('{{count}}', String(count));
const resend = () => screen.queryByRole('button', { name: words.myDeliveries.resend });
/** The page left, as a reload or a closed tab leaves it. */
const left = (drawn: ReturnType<typeof openApp>) => {
  drawn.unmount();
  document.body.innerHTML = '';
};

describe('a photo held on the phone', () => {
  it('is there again when the delivery is opened again, its list row says it is not sent, another person reads none of it, and the report lets it go', async () => {
    const heldStore = memory();
    const first = openApp(at(waiting), { as: 'EMP-0005', heldStore });
    await take();
    await held();
    await waitFor(() => expect(heldStore.held.size).toBe(1));
    left(first);

    const list = openApp('/my-deliveries', { as: 'EMP-0005', heldStore });
    const mark = await screen.findByText(words.myDeliveries.notSentMark);
    expect(mark.closest('a')!.getAttribute('href')).toContain(waiting.id);
    left(list);

    const other = openApp('/my-deliveries', { as: 'EMP-0006', heldStore });
    await screen.findByRole('tablist');
    expect(screen.queryByText(words.myDeliveries.notSentMark)).toBeNull();
    left(other);

    openApp(at(waiting), { as: 'EMP-0005', heldStore });
    await held();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));
    expect(await screen.findByRole('img', { name: words.orders.proofAlt })).toBeTruthy();
    await waitFor(() => expect(heldStore.held.size).toBe(0));
  });

  it('leaves the phone when it is removed', async () => {
    const heldStore = memory();
    openApp(at(waiting), { as: 'EMP-0005', heldStore });
    await take();
    await held();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.removePhoto }));
    await waitFor(() => expect(heldStore.held.size).toBe(0));
  });
});

describe('a photo added after the delivery', () => {
  it('goes as it is taken, joins the proof and leaves the phone', async () => {
    const heldStore = memory();
    const drawn = openApp(at(delivered), { as: 'EMP-0005', heldStore });
    const before = (await screen.findAllByRole('img', { name: words.orders.proofAlt })).length;
    expect(await screen.findByRole('button', { name: words.myDeliveries.addPhoto })).toBeTruthy();
    await take();
    await waitFor(() =>
      expect(screen.getAllByRole('img', { name: words.orders.proofAlt })).toHaveLength(before + 1),
    );
    expect(drawn.api.photoSent).toHaveBeenCalledOnce();
    await waitFor(() => expect(heldStore.held.size).toBe(0));
    expect(screen.queryByText(notSent(1))).toBeNull();
  });

  it('that no answer took stays in view and on the phone, says to check the network, and is sent again by its own press', async () => {
    const heldStore = memory();
    openApp(at(delivered), { as: 'EMP-0005', heldStore, cue: 'putPhoto:silent' });
    await screen.findByRole('button', { name: words.myDeliveries.addPhoto });
    await take();
    expect((await screen.findByRole('alert')).textContent).toBe(
      notSent(1) + words.myDeliveries.unsentText,
    );
    expect(await held()).toBeTruthy();
    expect(screen.getByText(notSent(1))).toBeTruthy();
    expect(heldStore.held.size).toBe(1);
    await userEvent.click(resend()!);
    await waitFor(() => expect(heldStore.held.size).toBe(0));
  });

  it('that is refused says the true reason and stays: the most reached, and a closed day, which takes no press', async () => {
    for (const [detail, said] of [
      [PHOTOS_FULL, words.myDeliveries.photoFull.replace('{{max}}', '5')],
      [DAY_CLOSED, words.myDeliveries.photoClosed],
    ]) {
      const heldStore = memory();
      const drawn = openApp(at(delivered), {
        as: 'EMP-0005',
        heldStore,
        override: (spied) =>
          spied.askPhotoAddress.mockRejectedValue(new ApiError(400, true, null, detail)),
      });
      await screen.findByRole('button', { name: words.myDeliveries.addPhoto });
      await take();
      expect((await screen.findByRole('alert')).textContent).toBe(notSent(1) + said);
      expect(await held()).toBeTruthy();
      expect(heldStore.held.size).toBe(1);
      expect(resend() === null).toBe(detail === DAY_CLOSED);
      left(drawn);
    }
  });

  it('is not offered once the server says the day is closed', async () => {
    openApp(at(delivered), {
      as: 'EMP-0005',
      override: (spied) => spied.getDeliveryPhoto.mockResolvedValue({ photos: [], closed: true }),
    });
    const bar = await screen.findByTestId('bottom-bar');
    expect(within(bar).getByRole('link', { name: words.myDeliveries.toList })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.takePhoto })).toBeNull();
    expect(screen.queryByRole('button', { name: words.myDeliveries.addPhoto })).toBeNull();
  });
});

describe('a report that the delivery could not be made', () => {
  it('sends the photos held first, shows them on the cancelled note and leaves none on the phone', async () => {
    const heldStore = memory();
    const drawn = openApp(at(waiting), { as: 'EMP-0005', heldStore });
    await take();
    await held();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.fail }));
    await userEvent.click(screen.getAllByRole('radio')[0]);
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.failMain }));
    expect(await screen.findByRole('img', { name: words.orders.proofAltAny })).toBeTruthy();
    expect(drawn.api.photoSent).toHaveBeenCalledOnce();
    await waitFor(() => expect(heldStore.held.size).toBe(0));
  });
});

describe('a report that meets a delivery no longer waiting', () => {
  it('leaves no photo on the phone: those sent reached it', async () => {
    const heldStore = memory();
    openApp(at(waiting), {
      as: 'EMP-0005',
      heldStore,
      // the office marked it delivered as the report was on its way
      override: (spied, original) =>
        spied.failDelivery.mockImplementation(async () => {
          const found = await deliveryAt(original, waiting.day, waiting.id);
          return {
            kind: 'conflict',
            current: { ...found, record: { ...found.record, state: 'delivered' } },
          };
        }),
    });
    await take();
    await held();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.fail }));
    await userEvent.click(screen.getAllByRole('radio')[0]);
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.failMain }));
    await waitFor(() => expect(heldStore.held.size).toBe(0));
  });
});

describe('a photo that did not load', () => {
  it('says so, and reads the addresses again at its press', async () => {
    const drawn = openApp(at(delivered), { as: 'EMP-0005' });
    const [first] = await screen.findAllByRole('img', { name: words.orders.proofAlt });
    fireEvent.error(first);
    expect((await screen.findByRole('alert')).textContent).toContain(words.orders.proofMissing);
    const reads = drawn.api.getDeliveryPhoto.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    await waitFor(() =>
      expect(drawn.api.getDeliveryPhoto.mock.calls.length).toBeGreaterThan(reads),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is read again the same way on the office’s page of a note it marked delivered', async () => {
    const drawn = openApp(`/deliveries/${delivered.id}`, {
      override: (spied, original) =>
        changeRequests(spied, original, (request) =>
          request.id === delivered.id
            ? { ...request, markedBy: { id: null, name: 'Root' } }
            : request,
        ),
    });
    await userEvent.click(await screen.findByRole('tab', { name: words.orders.proofTitle }));
    const [first] = await screen.findAllByRole('img', { name: words.orders.proofAlt });
    fireEvent.error(first);
    const reads = drawn.api.getDeliveryPhoto.mock.calls.length;
    await userEvent.click(await screen.findByRole('button', { name: words.common.retry }));
    await waitFor(() =>
      expect(drawn.api.getDeliveryPhoto.mock.calls.length).toBeGreaterThan(reads),
    );
  });
});

describe('a sign-out', () => {
  it('takes the person’s held photos off the phone', async () => {
    const heldStore = memory();
    const first = openApp(at(waiting), { as: 'EMP-0005', heldStore });
    await take();
    await waitFor(() => expect(heldStore.held.size).toBe(1));
    left(first);
    atWidth('phone');
    openApp('/more', { as: 'EMP-0005', heldStore });
    await userEvent.click(await screen.findByRole('button', { name: words.user.signOut }));
    await waitFor(() => expect(heldStore.held.size).toBe(0));
  });
});

/** The days' copies without the note given to another, as its driver is sent them from then on (`partSent`). */
const leaveOut = (spied: Spied, original: Api, gone: () => boolean = () => true) =>
  spied.deliveriesCopy.mockImplementation(async (day, version) => {
    const read = await original.deliveriesCopy(day, gone() ? '' : version);
    if (!read.changed || !gone()) return read;
    const records = read.data.records.filter(({ record }) => record.id !== waiting.id);
    return { ...read, data: { ...read.data, records } };
  });

/** The driver's page of a note the office gave to another, in a company that changes drivers. */
const givenAway = (heldStore: KeyValue) =>
  openApp(at(waiting), {
    as: 'EMP-0005',
    heldStore,
    override: (spied, original) => {
      spied.getConfig.mockImplementation(async () => {
        const read = await original.getConfig();
        return { ...read, config: { ...read.config, changeDriver: true } };
      });
      leaveOut(spied, original);
    },
  });

describe('a note given to another driver', () => {
  it('counts two photos left on the phone', async () => {
    const heldStore = memory();
    const first = openApp(at(waiting), { as: 'EMP-0005', heldStore });
    await take();
    await held();
    await take();
    await waitFor(() =>
      expect((JSON.parse([...heldStore.held.values()][0]) as unknown[]).length).toBe(2),
    );
    left(first);

    const said = words.driverChange.photos.replace('{{count}}', '2');
    givenAway(heldStore);
    expect(await screen.findByText(said)).toBeTruthy();
  });

  it('is not read by the driver it left: the page says whose it is, keeps count of the photos on this phone, and reports nothing', async () => {
    const heldStore = memory();
    const first = openApp(at(waiting), { as: 'EMP-0005', heldStore });
    await take();
    await waitFor(() => expect(heldStore.held.size).toBe(1));
    left(first);

    givenAway(heldStore);
    expect(await screen.findByText(words.driverChange.otherDriver)).toBeTruthy();
    expect(
      await screen.findByText(words.driverChange.photosOne.replace('{{count}}', '1')),
    ).toBeTruthy();
    expect(screen.queryByText(waiting.customer.name)).toBeNull();
    expect(screen.queryByRole('button', { name: words.myDeliveries.send })).toBeNull();
    expect(screen.queryByRole('button', { name: words.myDeliveries.deliver })).toBeNull();
    // the photo is still held: nothing the office did takes it off the phone
    expect(heldStore.held.size).toBe(1);
  });

  it('is read again at once as a press of theirs is refused, and then says whose it is', async () => {
    let taken = false;
    openApp(at(waiting), {
      as: 'EMP-0005',
      override: (spied, original) => {
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return { ...read, config: { ...read.config, changeDriver: true } };
        });
        // the office gives the note away while the press is on its way: the next read of its day lacks it
        leaveOut(spied, original, () => taken);
        spied.failDelivery.mockImplementation(() => {
          taken = true;
          return Promise.reject(new ApiError(403, true, null, null));
        });
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: words.myDeliveries.fail }));
    await userEvent.click(screen.getAllByRole('radio')[0]);
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.failMain }));

    expect(await screen.findByText(words.driverChange.otherDriver)).toBeTruthy();
    expect(screen.queryByText(waiting.customer.name)).toBeNull();
  });
});

describe('a note the day still holds under another driver’s name', () => {
  it('is not this person’s either: the page says so', async () => {
    openApp(at(waiting), {
      as: 'EMP-0005',
      override: (spied, original) => {
        spied.getConfig.mockImplementation(async () => {
          const read = await original.getConfig();
          return { ...read, config: { ...read.config, changeDriver: true } };
        });
        changeRequests(spied, original, (request) =>
          request.id === waiting.id
            ? { ...request, driver: { ...request.driver, id: demoId(999) } }
            : request,
        );
      },
    });
    expect(await screen.findByText(words.driverChange.otherDriver)).toBeTruthy();
    expect(screen.queryByText(waiting.customer.name)).toBeNull();
  });
});

describe('a photo met by what happened meanwhile', () => {
  it('keeps one taken before the phone’s kept ones are read beside them', async () => {
    const heldStore = memory();
    const first = openApp(at(waiting), { as: 'EMP-0005', heldStore });
    await take();
    await waitFor(() => expect(heldStore.held.size).toBe(1));
    left(first);

    // the phone's store answers only when let go
    let letGo = () => {};
    const gate = new Promise<void>((done) => {
      letGo = done;
    });
    const get: KeyValue['get'] = (key) => gate.then(() => heldStore.get(key));
    openApp(at(waiting), { as: 'EMP-0005', heldStore: { ...heldStore, get } });
    await take();
    await held();
    // one photo alone has no thumbnail beside it
    const other = () => screen.queryByRole('button', { name: /^Photo \d/ });
    expect(other()).toBeNull();
    letGo();

    await waitFor(() => expect(other()).toBeTruthy());
  });

  it('shows the note as it stands now where a photo added after it met one that takes none', async () => {
    const drawn = openApp(at(delivered), {
      as: 'EMP-0005',
      override: (spied) =>
        spied.askPhotoAddress.mockResolvedValue({
          kind: 'conflict',
          current: {
            v: 'theirs',
            record: { ...delivered, state: 'cancelled', cancelReason: 'Returned' },
          },
        }),
    });
    await screen.findByRole('button', { name: words.myDeliveries.addPhoto });
    await take();

    expect(await screen.findByText(words.orders.state.cancelled)).toBeTruthy();
    expect(drawn.api.putPhoto).not.toHaveBeenCalled();
  });
});

/** “Could not deliver”, its first reason, pressed. */
const report = async () => {
  await userEvent.click(await screen.findByRole('button', { name: words.myDeliveries.fail }));
  await userEvent.click(screen.getAllByRole('radio')[0]);
  await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.failMain }));
};

describe('a send that did not go, its photo then removed', () => {
  /** A send refused so, then its one photo removed. */
  const removedAfter = async (refusal: ApiError) => {
    openApp(at(waiting), {
      as: 'EMP-0005',
      override: (spied) => spied.askPhotoAddress.mockRejectedValue(refusal),
    });
    await take();
    await held();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.removePhoto }));
    await waitFor(() =>
      expect(screen.queryByRole('img', { name: words.myDeliveries.photoAlt })).toBeNull(),
    );
  };

  it.each([
    ['a closed day', DAY_CLOSED, words.myDeliveries.dayClosed],
    ['the most reached', PHOTOS_FULL, words.myDeliveries.photoFull.replace('{{max}}', '5')],
  ])('still says why on the page, after %s', async (_name, detail, said) => {
    await removedAfter(new ApiError(400, true, null, detail));

    expect((await screen.findByRole('alert')).textContent).toContain(said);
  });

  it('says nothing of a press to send again after a lost answer: nothing is left to send', async () => {
    await removedAfter(new ApiError(null));

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says in its box that the report did not go, where its photo was removed while it was on its way', async () => {
    let lost = () => {};
    openApp(at(waiting), {
      as: 'EMP-0005',
      override: (spied) =>
        spied.askPhotoAddress.mockImplementation(
          () =>
            new Promise((_done, fail) => {
              lost = () => fail(new ApiError(null));
            }),
        ),
    });
    await take();
    await held();
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.send }));
    await userEvent.click(screen.getByRole('button', { name: words.myDeliveries.removePhoto }));
    lost();

    expect((await screen.findByRole('alert')).textContent).toBe(
      words.myDeliveries.unsent + words.myDeliveries.unsentText,
    );
  });
});

describe('a report whose photo meets a delivery that takes none', () => {
  it('reports nothing and shows the note as it stands now', async () => {
    const drawn = openApp(at(waiting), {
      as: 'EMP-0005',
      override: (spied) =>
        spied.askPhotoAddress.mockResolvedValue({
          kind: 'conflict',
          current: {
            v: 'theirs',
            record: { ...waiting, state: 'cancelled', cancelReason: 'Returned' },
          },
        }),
    });
    await take();
    await held();
    await report();

    await waitFor(() => expect(drawn.api.askPhotoAddress).toHaveBeenCalled());
    const shows = await screen.findByRole('button', { name: words.orders.showTheirs });
    expect(drawn.api.failDelivery).not.toHaveBeenCalled();

    await userEvent.click(shows);

    const why = words.orders.cancelledWhy.replace('{{reason}}', 'Returned');
    expect(await screen.findByText(why)).toBeTruthy();
  });
});

describe('the driver’s page of a note whose goods come in colours', () => {
  it('names them under the good', async () => {
    const colour = { key: 'colour', label: { vi: 'Màu', en: 'Colour' } };
    openApp(at(waiting), {
      as: 'EMP-0005',
      override: (spied, original) =>
        changeRequests(spied, original, (request) => ({
          ...request,
          lines: request.lines.map((line) => ({
            ...line,
            picks: { fields: [colour], cells: [{ of: { colour: 'Red' }, quantity: 1 }] },
          })),
        })),
    });

    // one field alone: one row named by the field, a column for each value
    expect((await screen.findAllByRole('columnheader', { name: 'Red' })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('rowheader', { name: 'Colour' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('cell', { name: '1' }).length).toBeGreaterThan(0);
  });
});
