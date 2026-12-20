import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CACHE_SIZE,
  lookUpPlace,
  LOOKUP_GAP_MS,
  NOMINATIM_REVERSE,
  placeWordsWith,
  wordsOf,
} from './placeWords';

const ANSWER = {
  address: {
    house_number: '12',
    road: 'Nguyễn Huệ',
    quarter: 'Bến Nghé',
    city_district: 'Quận 1',
    city: 'Thành phố Hồ Chí Minh',
    postcode: '700000',
    country: 'Việt Nam',
  },
};
const WORDS = '12 Nguyễn Huệ, Bến Nghé, Quận 1, Thành phố Hồ Chí Minh';
const PLACE = { lat: 10.7769, lng: 106.7009, accuracy: 20, at: 0 };

describe('the words of an answer', () => {
  it('are the house number and road, the ward, the district and the city, with no postcode and no country', () => {
    expect(wordsOf(ANSWER)).toBe(WORDS);
  });

  it('take the first part held of each kind, each once, skipping what is empty or not words', () => {
    expect(
      wordsOf({
        address: {
          road: 'Lê Lợi',
          suburb: ' ',
          neighbourhood: 'Phường 7',
          village: 'ignored',
          county: 'Quận 3',
          town: 'ignored',
          state: 'Thành phố Hồ Chí Minh',
        },
      }),
    ).toBe('Lê Lợi, Phường 7, Quận 3, Thành phố Hồ Chí Minh');
    expect(wordsOf({ address: { road: 'A', hamlet: 'Ấp 1', city: 'A', state: 'B' } })).toBe(
      'A, Ấp 1',
    );
    expect(wordsOf({ address: { house_number: '5', suburb: 'Phường 2', town: 7 } })).toBe(
      'Phường 2',
    );
  });

  it('are none where the answer holds none of them, and at most 300 characters', () => {
    for (const none of [null, 'x', {}, { address: null }, { address: { postcode: '1' } }])
      expect(wordsOf(none)).toBeNull();
    expect(wordsOf({ address: { road: 'x'.repeat(400) } })).toHaveLength(300);
  });
});

describe('the lookup', () => {
  const made = (answers: (() => Promise<Partial<Response>>)[], start = 10_000) => {
    let clock = start;
    const waits: number[] = [];
    const fetcher = vi.fn(() => {
      const next = answers.shift()!;
      return next() as Promise<Response>;
    });
    const look = placeWordsWith({
      fetcher,
      now: () => clock,
      wait: (ms) => {
        waits.push(ms);
        clock += ms;
        return Promise.resolve();
      },
    });
    return { look, fetcher, waits, tick: (ms: number) => (clock += ms) };
  };
  const ok =
    (body: unknown = ANSWER) =>
    () =>
      Promise.resolve({ ok: true, json: () => Promise.resolve(body) });

  it('asks the public reverse lookup once, for the language, with no credentials, and gives the words', async () => {
    const { look, fetcher } = made([ok()]);

    expect(await look(PLACE, 'vi')).toBe(WORDS);

    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      `${NOMINATIM_REVERSE}?format=jsonv2&lat=10.7769&lon=106.7009&zoom=18&addressdetails=1&accept-language=vi`,
    );
    expect(init.credentials).toBe('omit');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init).not.toHaveProperty('referrerPolicy');
    expect(init).not.toHaveProperty('headers');
  });

  it('answers a second shot within about 11 metres from what it kept, in the same language only', async () => {
    const { look, fetcher } = made([ok(), ok({ address: { road: 'Other' } })]);

    expect(await look(PLACE, 'vi')).toBe(WORDS);
    expect(await look({ ...PLACE, lat: 10.77694, lng: 106.70094 }, 'vi')).toBe(WORDS);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await look(PLACE, 'en')).toBe('Other');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('makes one call at a time, a second or more apart', async () => {
    const { look, fetcher, waits, tick } = made([ok(), ok(), ok()]);

    const first = look(PLACE, 'vi');
    const second = look({ ...PLACE, lat: 11 }, 'vi');
    await Promise.all([first, second]);
    expect(waits).toEqual([LOOKUP_GAP_MS]);
    tick(5000);
    await look({ ...PLACE, lat: 12 }, 'vi');
    expect(waits).toEqual([LOOKUP_GAP_MS]);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('keeps the last 50 answers only', async () => {
    const { look, fetcher } = made(Array.from({ length: CACHE_SIZE + 3 }, () => ok()));
    for (let at = 0; at <= CACHE_SIZE; at++) await look({ ...PLACE, lat: 10 + at }, 'vi');
    expect(fetcher).toHaveBeenCalledTimes(CACHE_SIZE + 1);
    await look({ ...PLACE, lat: 10 }, 'vi');
    expect(fetcher).toHaveBeenCalledTimes(CACHE_SIZE + 2);
    await look({ ...PLACE, lat: 11 + CACHE_SIZE - 1 }, 'vi');
    expect(fetcher).toHaveBeenCalledTimes(CACHE_SIZE + 2);
  });

  it('gives none, never an error, where the call fails or is refused or the answer is not words, and asks again next time', async () => {
    const { look, fetcher } = made([
      () => Promise.reject(new Error('offline')),
      () => Promise.resolve({ ok: false }),
      () => Promise.resolve({ ok: true, json: () => Promise.reject(new Error('not json')) }),
      ok({ nothing: true }),
      ok(),
    ]);

    for (let at = 0; at < 3; at++) expect(await look(PLACE, 'vi')).toBeNull();
    // an answer with no words is kept as none; a failure is not
    expect(await look(PLACE, 'vi')).toBeNull();
    expect(await look(PLACE, 'vi')).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
});

describe('the browser’s own lookup', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('goes through the browser’s fetch, waiting a second between two calls', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(ANSWER) }));
    vi.stubGlobal('fetch', fetcher);

    expect(await lookUpPlace(PLACE, 'vi')).toBe(WORDS);
    const second = lookUpPlace({ ...PLACE, lat: 20 }, 'vi');
    await vi.advanceTimersByTimeAsync(LOOKUP_GAP_MS);

    expect(await second).toBe(WORDS);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
