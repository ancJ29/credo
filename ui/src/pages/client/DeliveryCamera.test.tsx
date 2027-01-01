import { photoAddressRequestOf } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY, DEMO_WALK_PROOF } from '@credo/shared/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import type {
  Camera,
  CameraFeed,
  PlaceReader,
  PlaceReading,
  PlaceWords,
  Stamp,
} from '../../photoTypes';

const vi_ = DICTIONARIES.vi;
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.driver.code === 'EMP-0005' && one.state === 'waiting',
)!;
const at = `/my-deliveries/${waiting.id}`;
const WORDS = '12 Nguyễn Huệ, Bến Nghé, Quận 1';
const FIX: PlaceReading = { place: { lat: 10.7769, lng: 106.7009, accuracy: 18.5, at: 5 } };

/** A camera that opens on a still picture, each opening a feed of its own to see stopped. */
function stillCamera() {
  const feeds: CameraFeed[] = [];
  const camera: Camera = () => {
    const feed: CameraFeed = { show: vi.fn(), stop: vi.fn(), still: DEMO_WALK_PROOF };
    feeds.push(feed);
    return Promise.resolve(feed);
  };
  return { camera, feeds };
}
const refusing =
  (name: string): Camera =>
  () =>
    Promise.reject(Object.assign(new Error('no camera'), { name }));
const deliverPress = () => screen.findByRole('button', { name: vi_.myDeliveries.deliver });
const shutter = async () => {
  const press = await screen.findByRole('button', { name: vi_.camera.shutter });
  await waitFor(() => expect(press.hasAttribute('disabled')).toBe(false));
  return press;
};
/** The press that keeps the taken picture, ready once the picture is made. */
const keepPress = (words: typeof vi_ = vi_) =>
  screen.findByRole('button', { name: words.camera.use });
/** The taken picture kept: the view closes and the page holds it. */
const keepShot = async (words: typeof vi_ = vi_, timeout?: number) => {
  const press = await keepPress(words);
  await waitFor(() => expect(press.hasAttribute('disabled')).toBe(false), { timeout });
  await userEvent.click(press);
  await screen.findByRole('img', { name: words.myDeliveries.photoAlt });
};
const file = () => {
  const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
  return new File([bytes], 'photo.png', { type: 'image/png' });
};

// a test presses faster than a hand: the camera's and the bar's second tap is held off
beforeEach(unhurried);
afterEach(() => vi.restoreAllMocks());

describe('Delivered on a phone opens the app’s own camera', () => {
  it('opens the camera and not the file chooser, reads the place once as it opens, and the shutter holds the picture up to use or take again, kept only once used', async () => {
    atWidth('phone');
    const { camera, feeds } = stillCamera();
    const place = vi.fn<PlaceReader>(() => Promise.resolve(FIX));
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click');
    openApp(at, { as: 'EMP-0005', language: 'vi', camera, place });

    await userEvent.click(await deliverPress());
    expect(clicked).not.toHaveBeenCalled();
    expect(place).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: vi_.camera.title })).toBeTruthy();
    expect(screen.getByRole('button', { name: vi_.camera.close })).toBeTruthy();

    await userEvent.click(await shutter());
    const taken = await screen.findByRole('img', { name: vi_.camera.photo });
    expect(taken.getAttribute('src')).toBe(DEMO_WALK_PROOF);
    // the stream is stopped and nothing is held yet
    expect(feeds).toHaveLength(1);
    expect(vi.mocked(feeds[0].stop)).toHaveBeenCalled();
    expect(screen.queryByRole('img', { name: vi_.myDeliveries.photoAlt })).toBeNull();

    // take again opens the camera afresh and asks for the place afresh
    await userEvent.click(screen.getByRole('button', { name: vi_.camera.retake }));
    const again = await shutter();
    expect(place).toHaveBeenCalledTimes(2);
    expect(feeds).toHaveLength(2);
    await userEvent.click(again);

    await keepShot();
    expect(screen.queryByRole('dialog', { name: vi_.camera.title })).toBeNull();
    const preview = screen.getByRole('img', { name: vi_.myDeliveries.photoAlt });
    expect(preview.getAttribute('src')).toBe(DEMO_WALK_PROOF);

    // one more opens the camera again, the same way
    await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.addPhoto }));
    expect(await screen.findByRole('dialog', { name: vi_.camera.title })).toBeTruthy();
    expect(place).toHaveBeenCalledTimes(3);
    expect(feeds).toHaveLength(3);
    expect(clicked).not.toHaveBeenCalled();
  });

  it('makes no report by a second tap where “Use” was, within half a second of it', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    const drawn = openApp(at, { as: 'EMP-0005', language: 'vi', camera });
    await userEvent.click(await deliverPress());
    await userEvent.click(await shutter());
    const use = await keepPress();
    await waitFor(() => expect(use.hasAttribute('disabled')).toBe(false));
    // the taps' own clock, moved by the test alone
    let now = 100_000;
    vi.spyOn(Event.prototype, 'timeStamp', 'get').mockImplementation(() => now);
    // two taps at one place, made one right after the other, so that no timer of the guard's runs between them
    const tap = (target: Element) => fireEvent.click(target, { detail: 1 });

    tap(use);
    const send = screen.getByRole('button', { name: vi_.myDeliveries.send });
    now += 499;
    tap(send);
    expect(drawn.api.askPhotoAddress).not.toHaveBeenCalled();
    expect(drawn.api.deliver).not.toHaveBeenCalled();

    now += 1;
    tap(send);
    await waitFor(() => expect(drawn.api.deliver).toHaveBeenCalledOnce());
  });

  it('sends the shot marked a camera’s with its place, and the line under the photo says who took it', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    const drawn = openApp(at, {
      as: 'EMP-0005',
      language: 'vi',
      camera,
      place: () => Promise.resolve(FIX),
    });
    await userEvent.click(await deliverPress());
    await userEvent.click(await shutter());
    await keepShot();

    await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.send }));

    expect(drawn.api.askPhotoAddress).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      ...photoAddressRequestOf(DEMO_WALK_PROOF),
      // the page says afterwards that the picture arrived
      confirm: true,
      id: expect.any(String) as string,
      takenAt: expect.any(Number) as number,
      source: 'camera',
      place: FIX.place,
      placeWords: WORDS,
    });
    expect(await screen.findByText(new RegExp(vi_.orders.deliveredAt.split('{{')[0]))).toBeTruthy();
    // the answer names how it was made and the point it was taken at
    const read = await drawn.api.getDeliveryPhoto(waiting.id);
    expect(read.photos[0].taken).toMatchObject({
      source: 'camera',
      place: { lat: FIX.place.lat, lng: FIX.place.lng },
    });
    expect(
      (await screen.findByText(new RegExp(`^${waiting.driver.name} chụp lúc `))).textContent,
    ).toContain(waiting.driver.name);
  });

  it('writes the shot’s time from the clock the app is given, and from the browser’s own when it has none', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    const drawn = openApp(at, {
      as: 'EMP-0005',
      language: 'vi',
      camera,
      now: () => 4_321,
      place: () => Promise.resolve(FIX),
    });
    await userEvent.click(await deliverPress());
    await userEvent.click(await shutter());
    await keepShot();
    await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.send }));

    expect(drawn.api.askPhotoAddress).toHaveBeenCalledWith(
      waiting.id,
      expect.objectContaining({ takenAt: 4_321 }),
    );
  });

  it('says nothing of a shot that fails after the camera was closed on it', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    let fail = () => {};
    const shrink = () =>
      new Promise<string>((_done, refuse) => {
        fail = () => refuse(new Error('no'));
      });
    openApp(at, { as: 'EMP-0005', language: 'vi', camera, shrink });

    await userEvent.click(await deliverPress());
    await userEvent.click(await shutter());
    await userEvent.click(screen.getByRole('button', { name: vi_.camera.close }));
    await act(async () => {
      fail();
      await Promise.resolve();
    });

    expect(screen.queryByText(vi_.myDeliveries.unusable)).toBeNull();
    expect(screen.queryByRole('dialog', { name: vi_.camera.title })).toBeNull();
  });

  it('closes on Close with nothing taken, stops the stream and leaves the press to try again', async () => {
    atWidth('phone');
    const { camera, feeds } = stillCamera();
    const drawn = openApp(at, { as: 'EMP-0005', language: 'vi', camera });

    await userEvent.click(await deliverPress());
    await shutter();
    await userEvent.click(screen.getByRole('button', { name: vi_.camera.close }));

    expect(screen.queryByRole('dialog', { name: vi_.camera.title })).toBeNull();
    expect(vi.mocked(feeds[0].stop)).toHaveBeenCalled();
    expect(await deliverPress()).toBeTruthy();
    expect(screen.queryByRole('button', { name: vi_.myDeliveries.send })).toBeNull();
    expect(drawn.api.askPhotoAddress).not.toHaveBeenCalled();
  });

  it('sends why there is no place where the read gave none, and the delivery goes on', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    const drawn = openApp(at, {
      as: 'EMP-0005',
      language: 'vi',
      camera,
      place: () => Promise.resolve({ missing: 'denied' }),
    });
    await userEvent.click(await deliverPress());
    await userEvent.click(await shutter());
    await keepShot();
    await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.send }));

    expect(drawn.api.askPhotoAddress).toHaveBeenCalledExactlyOnceWith(waiting.id, {
      ...photoAddressRequestOf(DEMO_WALK_PROOF),
      // the page says afterwards that the picture arrived
      confirm: true,
      id: expect.any(String) as string,
      takenAt: expect.any(Number) as number,
      source: 'camera',
      placeMissing: 'denied',
    });
    expect(await screen.findByText(new RegExp(vi_.orders.deliveredAt.split('{{')[0]))).toBeTruthy();
  });

  it('goes without a place where the page has no way to one, and gives up a fix that has not come three seconds after the shutter', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    const drawn = openApp(at, {
      as: 'EMP-0005',
      language: 'vi',
      camera,
      place: () => new Promise(() => undefined),
    });
    await userEvent.click(await deliverPress());
    await userEvent.click(await shutter());
    await keepShot(vi_, 10_000);
    await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.send }));

    expect(drawn.api.askPhotoAddress).toHaveBeenCalledExactlyOnceWith(
      waiting.id,
      expect.objectContaining({ source: 'camera', placeMissing: 'timeout' }) as object,
    );
  }, 20_000);

  it('says the camera was refused and leads on to the phone’s own camera app, whose picture is marked a file’s with no place', async () => {
    atWidth('phone');
    const place = vi.fn<PlaceReader>(() => Promise.resolve(FIX));
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click');
    const drawn = openApp(at, {
      as: 'EMP-0005',
      language: 'vi',
      camera: refusing('NotAllowedError'),
      place,
    });

    await userEvent.click(await deliverPress());
    expect((await screen.findByRole('status')).textContent).toBe(vi_.camera.refused);
    expect(screen.queryByRole('button', { name: vi_.camera.shutter })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: vi_.camera.useFile }));
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: vi_.camera.title })).toBeNull();

    await userEvent.upload(await screen.findByLabelText(vi_.myDeliveries.photoField), file());
    await screen.findByRole('img', { name: vi_.myDeliveries.photoAlt });
    await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.send }));
    const [, ask] = drawn.api.askPhotoAddress.mock.calls[0];
    expect(ask.source).toBe('file');
    expect(ask).not.toHaveProperty('place');
    expect(ask).not.toHaveProperty('placeMissing');
    expect(await screen.findByText(new RegExp(vi_.orders.deliveredAt.split('{{')[0]))).toBeTruthy();
    // the office reads that it was sent from a file
    expect(
      await screen.findByText(new RegExp(`^${waiting.driver.name} gửi từ tệp lúc `)),
    ).toBeTruthy();
  });

  it('opens the app’s camera on a phone held sideways or shown as a desktop site, which is still a phone by its device', async () => {
    atWidth('sideways');
    const { camera, feeds } = stillCamera();
    const place = vi.fn<PlaceReader>(() => Promise.resolve(FIX));
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click');
    openApp(at, { as: 'EMP-0005', language: 'vi', camera, place });

    await userEvent.click(await deliverPress());
    expect(clicked).not.toHaveBeenCalled();
    expect(place).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('dialog', { name: vi_.camera.title })).toBeTruthy();
    expect(feeds).toHaveLength(1);
  });

  it('a retake the page cannot use leaves the first photo with its own time and place, and sends them', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const first = Date.UTC(2026, 11, 19, 3, 42);
    vi.setSystemTime(first);
    atWidth('phone');
    const { camera } = stillCamera();
    let shots = 0;
    const shrink = () =>
      ++shots === 1 ? Promise.resolve(DEMO_WALK_PROOF) : Promise.reject(new Error('no'));
    const drawn = openApp(at, {
      as: 'EMP-0005',
      language: 'vi',
      camera,
      shrink,
      place: () => Promise.resolve(FIX),
    });
    try {
      await userEvent.click(await deliverPress());
      await userEvent.click(await shutter());
      await keepShot();

      vi.setSystemTime(first + 60_000);
      await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.addPhoto }));
      await userEvent.click(await shutter());
      expect((await screen.findByRole('alert')).textContent).toBe(vi_.myDeliveries.unusable);
      expect(screen.getByRole('img', { name: vi_.myDeliveries.photoAlt })).toBeTruthy();

      await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.send }));
      expect(drawn.api.askPhotoAddress).toHaveBeenCalledExactlyOnceWith(waiting.id, {
        ...photoAddressRequestOf(DEMO_WALK_PROOF),
        // the page says afterwards that the picture arrived
        confirm: true,
        id: expect.any(String) as string,
        takenAt: first,
        source: 'camera',
        place: FIX.place,
        placeWords: WORDS,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a second shot still waiting for its place when the camera is closed is dropped: the first photo alone is sent, with its own time and place', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const first = Date.UTC(2026, 11, 19, 3, 42);
    vi.setSystemTime(first);
    atWidth('phone');
    const { camera } = stillCamera();
    let reads = 0;
    let found: (place: PlaceReading) => void = () => undefined;
    const late = new Promise<PlaceReading>((resolve) => (found = resolve));
    const place = vi.fn<PlaceReader>(() => (++reads === 1 ? Promise.resolve(FIX) : late));
    const drawn = openApp(at, { as: 'EMP-0005', language: 'vi', camera, place });
    try {
      await userEvent.click(await deliverPress());
      await userEvent.click(await shutter());
      await keepShot();

      vi.setSystemTime(first + 60_000);
      await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.addPhoto }));
      await userEvent.click(await shutter());
      // no press keeps a picture still being made; the camera closed, its late place changes nothing
      expect((await keepPress()).hasAttribute('disabled')).toBe(true);
      await userEvent.click(screen.getByRole('button', { name: vi_.camera.close }));
      found(FIX);
      await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.send }));
      expect(drawn.api.askPhotoAddress).toHaveBeenCalledExactlyOnceWith(waiting.id, {
        ...photoAddressRequestOf(DEMO_WALK_PROOF),
        // the page says afterwards that the picture arrived
        confirm: true,
        id: expect.any(String) as string,
        takenAt: first,
        source: 'camera',
        place: FIX.place,
        placeWords: WORDS,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('has no camera where the browser has none: the same way on', async () => {
    atWidth('phone');
    openApp(at, { as: 'EMP-0005', language: 'vi', camera: refusing('NotFoundError') });

    await userEvent.click(await deliverPress());
    expect((await screen.findByRole('status')).textContent).toBe(vi_.camera.none);
    expect(screen.getByRole('button', { name: vi_.camera.useFile })).toBeTruthy();
  });

  it('from 768 the press opens the file chooser as before, with no camera and no place read', async () => {
    const { camera } = stillCamera();
    const place = vi.fn<PlaceReader>(() => Promise.resolve(FIX));
    const clicked = vi.spyOn(HTMLInputElement.prototype, 'click');
    openApp(at, { as: 'EMP-0005', language: 'vi', camera, place });

    await userEvent.click(await deliverPress());
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(place).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: vi_.camera.title })).toBeNull();
    fireEvent.change(await screen.findByLabelText(vi_.myDeliveries.photoField), {
      target: { files: [] },
    });
    expect(screen.queryByRole('img', { name: vi_.myDeliveries.photoAlt })).toBeNull();
  });
});

describe('the stamp written on a delivery’s photo', () => {
  /** A shrink that keeps the stamp it was given, and gives the picture back. */
  const shrinking = () => {
    const stamps: Promise<Stamp | undefined>[] = [];
    const shrink = vi.fn((_picture: unknown, stamp?: Promise<Stamp>) => {
      stamps.push(Promise.resolve(stamp));
      return Promise.resolve(DEMO_WALK_PROOF);
    });
    return { shrink, stamps };
  };

  it('names the note, the driver, the street in words with the credit, and the phone’s date and time; the lookup begins as the fix comes, before the shutter', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    const { shrink, stamps } = shrinking();
    const placeWords = vi.fn<PlaceWords>(() => Promise.resolve(WORDS));
    openApp(at, {
      as: 'EMP-0005',
      language: 'vi',
      camera,
      shrink,
      place: () => Promise.resolve(FIX),
      placeWords,
    });
    await userEvent.click(await deliverPress());
    await waitFor(() => expect(placeWords).toHaveBeenCalledExactlyOnceWith(FIX.place, 'vi'));
    await userEvent.click(await shutter());
    await keepShot();

    const stamp = await stamps[0];
    expect(stamp).toEqual({
      head: `Phiếu giao hàng ${waiting.number} · ${waiting.driver.name} (${waiting.driver.code})`,
      place: WORDS,
      time: expect.stringMatching(/^\d\d\/\d\d\/\d{4} \d\d:\d\d$/) as string,
      credit: '© OpenStreetMap',
    });
    expect(placeWords).toHaveBeenCalledTimes(1);
  });

  it('shows the coordinates where the lookup gives no words, and keeps no words on the photo', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    const { shrink, stamps } = shrinking();
    const drawn = openApp(at, {
      as: 'EMP-0005',
      language: 'vi',
      camera,
      shrink,
      place: () => Promise.resolve(FIX),
      placeWords: () => Promise.resolve(null),
    });
    await userEvent.click(await deliverPress());
    await userEvent.click(await shutter());
    await keepShot();

    expect(await stamps[0]).toMatchObject({ place: '10.77690, 106.70090 (±19 m)', credit: null });
    await userEvent.click(screen.getByRole('button', { name: vi_.myDeliveries.send }));
    await screen.findByText(new RegExp(vi_.orders.deliveredAt.split('{{')[0]));
    const ask = vi.mocked(drawn.api.askPhotoAddress).mock.calls[0][1];
    expect(ask.place).toEqual(FIX.place);
    expect(ask).not.toHaveProperty('placeWords');
  });

  it('says why there is no place where it was refused, and for a file never reads the place or its words', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    const { shrink, stamps } = shrinking();
    const placeWords = vi.fn<PlaceWords>(() => Promise.resolve(WORDS));
    openApp(at, {
      as: 'EMP-0005',
      language: 'en',
      camera,
      shrink,
      place: () => Promise.resolve({ missing: 'denied' }),
      placeWords,
    });
    await userEvent.click(
      await screen.findByRole('button', { name: DICTIONARIES.en.myDeliveries.deliver }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: DICTIONARIES.en.camera.shutter }),
    );
    await keepShot(DICTIONARIES.en);
    expect(await stamps[0]).toMatchObject({
      head: `Delivery note ${waiting.number} · ${waiting.driver.name} (${waiting.driver.code})`,
      place: 'No location: not allowed',
      credit: null,
    });
    expect(placeWords).not.toHaveBeenCalled();

    // the phone's own camera app, by the file input: a file's, whose place is never read
    await userEvent.upload(
      await screen.findByLabelText(DICTIONARIES.en.myDeliveries.photoField),
      file(),
    );
    await waitFor(() => expect(stamps).toHaveLength(2));
    expect(await stamps[1]).toMatchObject({ place: 'No location: photo chosen from a file' });
    expect(placeWords).not.toHaveBeenCalled();
  });

  it('a page with no way to the words, or none to the place, stamps what it has', async () => {
    atWidth('phone');
    const { camera } = stillCamera();
    const { shrink, stamps } = shrinking();
    openApp(at, {
      as: 'EMP-0005',
      language: 'vi',
      camera,
      shrink,
      place: () => Promise.resolve(FIX),
      placeWords: null,
    });
    await userEvent.click(await deliverPress());
    await userEvent.click(await shutter());
    await keepShot(vi_, 10_000);
    expect(await stamps[0]).toMatchObject({
      place: '10.77690, 106.70090 (±19 m)',
      credit: null,
    });
  });
});
