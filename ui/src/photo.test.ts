import { describe, expect, it, vi } from 'vitest';
import {
  beganLookup,
  beganRead,
  feedOf,
  missingOf,
  placeBy,
  placeOf,
  PLACE_WAIT_MS,
  WORDS_WAIT_MS,
  wordsBy,
  fitOrderPhoto,
} from './photo';
import type { PlaceReading } from './photoTypes';

describe('the camera’s stream as a feed', () => {
  it('is shown in a video element and played, and stops every track of the stream', () => {
    const stops = [vi.fn(), vi.fn()];
    const stream = { getTracks: () => stops.map((stop) => ({ stop })) } as unknown as MediaStream;
    const video = { srcObject: null, play: vi.fn(() => Promise.resolve()) };

    const feed = feedOf(stream);
    expect(feed.still).toBeUndefined();
    feed.show(video as unknown as HTMLVideoElement);
    expect(video.srcObject).toBe(stream);
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(stops[0]).not.toHaveBeenCalled();
    feed.stop();
    for (const stop of stops) expect(stop).toHaveBeenCalledTimes(1);
  });
});

describe('the place', () => {
  it('names why a read failed by the browser’s own code', () => {
    expect(missingOf(1)).toBe('denied');
    expect(missingOf(2)).toBe('unavailable');
    expect(missingOf(3)).toBe('timeout');
    expect(missingOf(99)).toBe('unavailable');
  });

  it('is a fix as the back end takes it, with the time it was read, and a fix it would refuse is none', () => {
    const fix = (latitude: number, longitude: number, accuracy: number) => ({
      coords: { latitude, longitude, accuracy },
    });
    expect(placeOf(fix(10.7769, 106.7009, 18.5), 1_766_000_000_000)).toEqual({
      place: { lat: 10.7769, lng: 106.7009, accuracy: 18.5, at: 1_766_000_000_000 },
    });
    for (const bad of [
      fix(91, 0, 1),
      fix(0, 181, 1),
      fix(0, 0, 100_001),
      fix(0, 0, Number.POSITIVE_INFINITY),
      fix(Number.NaN, 0, 1),
    ])
      expect(placeOf(bad, 5), JSON.stringify(bad)).toEqual({ missing: 'unavailable' });
  });

  it('is waited for no longer than the time given, and none begun is none', async () => {
    expect(PLACE_WAIT_MS).toBe(3000);
    const fix: PlaceReading = { place: { lat: 1, lng: 2, accuracy: 3, at: 4 } };
    expect(await placeBy(Promise.resolve(fix))).toEqual(fix);
    expect(await placeBy(Promise.resolve({ missing: 'denied' }))).toEqual({ missing: 'denied' });
    // a read that never answers is given up on after the wait
    expect(await placeBy(new Promise<PlaceReading>(() => {}), 5)).toEqual({ missing: 'timeout' });
    expect(await placeBy(null)).toEqual({ missing: 'unavailable' });
    // a read begun only where the page has a way to one
    expect(beganRead(undefined)).toBeNull();
    expect(await beganRead(() => Promise.resolve(fix))).toEqual(fix);
  });

  it('has the words of the place at the shutter as the lookup gives them, no longer than the time given, and none begun is none', async () => {
    expect(WORDS_WAIT_MS).toBe(2000);
    expect(await wordsBy(Promise.resolve('12 Nguyễn Huệ'))).toBe('12 Nguyễn Huệ');
    expect(await wordsBy(Promise.resolve(null))).toBeNull();
    // a lookup that never answers is given up on after the wait
    expect(await wordsBy(new Promise<string | null>(() => {}), 5)).toBeNull();
    expect(await wordsBy(null)).toBeNull();
  });

  it('begins the lookup of the words as the fix comes: none where no read was begun, the fix is no place or the page has no lookup', async () => {
    const fix: PlaceReading = { place: { lat: 1, lng: 2, accuracy: 3, at: 4 } };
    const look = vi.fn(() => Promise.resolve('a street'));
    expect(beganLookup(null, look, 'vi')).toBeNull();
    expect(await beganLookup(Promise.resolve(fix), look, 'vi')).toBe('a street');
    expect(look).toHaveBeenCalledExactlyOnceWith(fix.place, 'vi');
    expect(await beganLookup(Promise.resolve({ missing: 'denied' }), look, 'vi')).toBeNull();
    expect(await beganLookup(Promise.resolve(fix), undefined, 'en')).toBeNull();
    expect(look).toHaveBeenCalledTimes(1);
  });
});

describe('a photo of an order', () => {
  const jpeg = (bytes: number) => `data:image/jpeg;base64,${'A'.repeat(Math.ceil(bytes / 3) * 4)}`;

  it('is kept at the first quality that fits, else once more smaller, else refused', () => {
    const tried: string[] = [];
    const drawing = (fits: (width: number, quality: number) => boolean) =>
      fitOrderPhoto(1170, 2532, ({ width, height }) => (quality) => {
        tried.push(`${width}x${height}@${quality}`);
        return jpeg(fits(width, quality) ? 1000 : 700 * 1024);
      });
    expect(drawing((_width, quality) => quality === 0.6)).toBe(jpeg(1000));
    expect(tried).toEqual(['1080x2337@0.8', '1080x2337@0.7', '1080x2337@0.6']);
    tried.length = 0;
    drawing((width) => width < 1080);
    expect(tried.at(-1)).toBe('864x1870@0.8');
    expect(() => drawing(() => false)).toThrow(/larger/);
  });
});
