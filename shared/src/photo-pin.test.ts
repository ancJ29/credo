import { describe, expect, it } from 'vitest';
import { EXTRA_MAX_BYTES } from './extra';
import {
  fromPhoto,
  noteUnplaced,
  PIN_ACCURACY_M,
  PIN_APART_M,
  PIN_FIX_MS,
  PIN_SHOP_M,
  type PinPhoto,
  photoPoint,
  pinnedByPhoto,
  placesToPin,
} from './photo-pin';
import { metresBetween, type Point } from './point';

const SHOP = { lat: 10.8, lng: 106.6 };
/** A degree of latitude in metres, so that a distance is written as one. */
const DEGREE_M = metresBetween({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
const north = (of: Point, metres: number) => ({ lat: of.lat + metres / DEGREE_M, lng: of.lng });
const AWAY = north(SHOP, 2000);

const photo = (
  point: Point = AWAY,
  over: { accuracy?: number; late?: number; source?: PinPhoto['source'] } = {},
): PinPhoto => ({
  source: over.source ?? 'camera',
  takenAt: 1_000_000,
  place: { ...point, accuracy: over.accuracy ?? 10, at: 1_000_000 - (over.late ?? 0) },
});

describe('the point the photos of a delivery say it was made at', () => {
  it('measures metres over the ground, a degree of longitude narrowed by the latitude', () => {
    expect(metresBetween({ lat: 0, lng: 0 }, { lat: 0.001, lng: 0 })).toBeCloseTo(111.19, 1);
    expect(metresBetween({ lat: 60, lng: 0 }, { lat: 60, lng: 0.001 })).toBeCloseTo(55.6, 1);
  });

  it('takes a camera photo with a place, never a file’s, one with no source or one with no place', () => {
    expect(photoPoint([photo()], SHOP)).toEqual(AWAY);
    expect(photoPoint([photo(AWAY, { source: 'file' })], SHOP)).toBeUndefined();
    expect(photoPoint([{ takenAt: 0, place: photo().place }], SHOP)).toBeUndefined();
    expect(photoPoint([{ source: 'camera', takenAt: 0 }], SHOP)).toBeUndefined();
    expect(photoPoint([], SHOP)).toBeUndefined();
  });

  it('takes a fix at most 50 m off', () => {
    expect(photoPoint([photo(AWAY, { accuracy: PIN_ACCURACY_M })], SHOP)).toEqual(AWAY);
    expect(photoPoint([photo(AWAY, { accuracy: PIN_ACCURACY_M + 0.1 })], SHOP)).toBeUndefined();
  });

  it('takes a fix within 2 minutes of the picture, before it or after', () => {
    for (const late of [PIN_FIX_MS, -PIN_FIX_MS]) {
      expect(photoPoint([photo(AWAY, { late })], SHOP)).toEqual(AWAY);
    }
    for (const late of [PIN_FIX_MS + 1, -PIN_FIX_MS - 1]) {
      expect(photoPoint([photo(AWAY, { late })], SHOP)).toBeUndefined();
    }
  });

  it('takes no photo 100 m from the shop or nearer', () => {
    expect(photoPoint([photo(north(SHOP, PIN_SHOP_M - 1))], SHOP)).toBeUndefined();
    expect(photoPoint([photo(north(SHOP, PIN_SHOP_M + 1))], SHOP)).toEqual(
      north(SHOP, PIN_SHOP_M + 1),
    );
  });

  it('takes the most exact of good photos, and none where two are more than 100 m apart', () => {
    const near = north(AWAY, PIN_APART_M - 1);
    const far = north(AWAY, PIN_APART_M + 1);
    expect(photoPoint([photo(AWAY, { accuracy: 30 }), photo(near, { accuracy: 8 })], SHOP)).toEqual(
      near,
    );
    expect(photoPoint([photo(AWAY), photo(far)], SHOP)).toBeUndefined();
    // a photo that is not good counts neither way
    expect(photoPoint([photo(AWAY), photo(far, { accuracy: 500 })], SHOP)).toEqual(AWAY);
  });
});

const ADDRESS = '12 Lê Lợi';
const note = { address: ADDRESS };
const BOOK_A = '01ARZ3NDEKTSV4RRFFQ69G5FA1';
const BOOK_B = '01ARZ3NDEKTSV4RRFFQ69G5FA2';
const book = (over: object = {}) => ({ id: BOOK_A, address: ' 12  lê lợi ', ...over });

describe('the places a photo pins', () => {
  it('writes the main address, a book entry and both, by the note’s words', () => {
    expect(pinnedByPhoto({ address: ADDRESS, phone: '1' }, note, AWAY)).toEqual({
      address: ADDRESS,
      phone: '1',
      ...AWAY,
      photoPins: [AWAY],
    });
    const other = { id: BOOK_B, address: '1 Hai Bà Trưng' };
    expect(pinnedByPhoto({ address: 'Kho', addresses: [other, book()] }, note, AWAY)).toEqual({
      address: 'Kho',
      addresses: [other, { ...book(), ...AWAY }],
      photoPins: [AWAY],
    });
    expect(pinnedByPhoto({ address: ADDRESS, addresses: [book()] }, note, AWAY)).toEqual({
      address: ADDRESS,
      addresses: [{ ...book(), ...AWAY }],
      ...AWAY,
      photoPins: [AWAY],
    });
  });

  it('writes nothing where no place holds the note’s words, or the note has none', () => {
    expect(pinnedByPhoto({ address: 'Kho' }, note, AWAY)).toBeNull();
    expect(pinnedByPhoto({}, note, AWAY)).toBeNull();
    expect(pinnedByPhoto({ address: ADDRESS }, {}, AWAY)).toBeNull();
    expect(noteUnplaced({ address: '  ' })).toBe(false);
  });

  it('leaves all alone where the note or any place with those words holds a point or a link', () => {
    const link = { mapUrl: 'https://maps.app.goo.gl/x' };
    for (const given of [SHOP, link]) {
      expect(pinnedByPhoto({ address: ADDRESS }, { ...note, ...given }, AWAY)).toBeNull();
      expect(pinnedByPhoto({ address: ADDRESS, ...given }, note, AWAY)).toBeNull();
      expect(pinnedByPhoto({ address: ADDRESS, addresses: [book(given)] }, note, AWAY)).toBeNull();
    }
    // a place with other words keeps its own point and stops nothing
    const elsewhere = { id: BOOK_B, address: 'Kho', ...SHOP };
    expect(placesToPin({ address: ADDRESS, addresses: [elsewhere] }, note)).toHaveLength(1);
  });

  it('calls a place from a photo only while its point is listed, and drops marks no place holds', () => {
    const marked = pinnedByPhoto({ address: ADDRESS }, note, AWAY)!;
    expect(fromPhoto(marked, AWAY)).toBe(true);
    expect(fromPhoto(marked, north(AWAY, 5))).toBe(false);
    expect(fromPhoto(marked, undefined)).toBe(false);
    expect(fromPhoto({ address: ADDRESS, ...AWAY }, AWAY)).toBe(false);
    // the pencil moved the pin: the old mark goes at the next write
    const moved = {
      ...marked,
      ...north(AWAY, 500),
      addresses: [{ id: BOOK_B, address: 'Kho' }],
    };
    const next = north(AWAY, 900);
    expect(pinnedByPhoto(moved, { address: 'kho' }, next)?.['photoPins']).toEqual([next]);
    // one a place still holds stays
    const two = { ...marked, addresses: [{ id: BOOK_B, address: 'Kho' }] };
    expect(pinnedByPhoto(two, { address: 'Kho' }, next)?.['photoPins']).toEqual([AWAY, next]);
  });

  it('writes nothing past the bound of the bag', () => {
    const full = { address: ADDRESS, note: 'x'.repeat(EXTRA_MAX_BYTES - 60) };
    expect(pinnedByPhoto(full, note, AWAY)).toBeNull();
  });
});
