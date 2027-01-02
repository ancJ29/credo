import { describe, expect, it } from 'vitest';
import { demoId } from './demo';
import { newFiledId } from './ids';
import { stamped } from './schema-forms';
import {
  deliverSentRequestSchema,
  deliveryPhotoRecordSchema,
  deliveryPhotoItemSchema,
  deliveryPhotoLinkSchema,
  deliveryPhotoReplySchema,
  PROOF_ASKS_MAX,
  PROOF_MAX,
  photoLinkOf,
  storedDeliveryPhotoLinkSchema,
  MAX_PHOTO_BYTES,
  MAX_PLACE_WORDS,
  MAX_PROOF_BYTES,
  photoAddressReplySchema,
  photoAddressRequestOf,
  photoAddressRequestSchema,
  photoIsValid,
  photoPlaceSchema,
  photoSourceSchema,
  PHOTO_SOURCES,
  PLACE_MISSING,
  MAX_ACCURACY,
  PHOTO_RECORD_KIND,
  photoRecordSchema,
  storedPhotoRecordSchema,
  photoReplySchema,
  PROOF_SIDE,
  proofIsValid,
  savePhotoRequestSchema,
  storedPhotoSchema,
  MAX_ORDER_PHOTO_BYTES,
  orderPhotoAddressRequestSchema,
  orderPhotoIsValid,
  orderPhotoSize,
  photoTooOld,
  messagePhotosReplySchema,
} from './photo';

/** A data URL whose payload decodes to exactly `bytes` bytes. */
const image = (bytes: number, type = 'png') =>
  `data:image/${type};base64,${Buffer.alloc(bytes, 1).toString('base64')}`;

describe('a photo', () => {
  it('A photo is an image of at most 50 KB in its own record; anything else is a 400', () => {
    expect(MAX_PHOTO_BYTES).toBe(51_200);
    expect(photoIsValid(image(MAX_PHOTO_BYTES))).toBe(true);
    expect(photoIsValid(image(MAX_PHOTO_BYTES + 1))).toBe(false);
    for (const type of ['jpeg', 'png', 'webp'])
      expect(photoIsValid(image(10, type)), type).toBe(true);
    // not an image of a kind a browser makes, not base64, no payload
    for (const bad of [
      image(10, 'svg+xml'),
      image(10, 'gif'),
      'data:text/plain;base64,AAAA',
      'data:image/png;base64,',
      'data:image/png;base64,@@@@',
      'data:image/png;base64,AAA',
      'https://example.com/x.png',
      '',
    ]) {
      expect(photoIsValid(bad), bad).toBe(false);
    }
  });

  it('is read with the version it was at, none yet being null and an empty version, and saved over the version read', () => {
    const photo = image(10);

    expect(photoReplySchema.parse({ photo: null, version: '' })).toEqual({
      photo: null,
      version: '',
    });
    expect(
      photoReplySchema.safeParse({ photo: image(MAX_PHOTO_BYTES + 1), version: 'v' }).success,
    ).toBe(false);
    const tag = demoId(99);
    expect(savePhotoRequestSchema.safeParse({ photo, version: tag }).success).toBe(true);
    expect(savePhotoRequestSchema.safeParse({ photo, version: '' }).success).toBe(true);
    expect(savePhotoRequestSchema.safeParse({ photo, version: 'nope' }).success).toBe(false);
    expect(savePhotoRequestSchema.safeParse({ photo: null, version: tag }).success).toBe(false);
  });

  it('is kept in a record that holds the photo and nothing else', () => {
    expect(storedPhotoSchema.safeParse({ photo: image(10) }).success).toBe(true);
    expect(storedPhotoSchema.safeParse({ photo: image(MAX_PHOTO_BYTES + 1) }).success).toBe(false);
    expect(storedPhotoSchema.safeParse({ photo: image(10), version: 'x' }).success).toBe(false);
  });
});

describe('a delivery’s photo', () => {
  it('A delivery’s photo is a JPEG, PNG or WebP of at most 200 KB shrunk to 1280 px on its long side, and the photo’s record holds an object’s name alone', () => {
    expect(MAX_PROOF_BYTES).toBe(204_800);
    expect(PROOF_SIDE).toBe(1280);
    expect(proofIsValid(image(MAX_PROOF_BYTES))).toBe(true);
    expect(proofIsValid(image(MAX_PROOF_BYTES + 1))).toBe(false);
    expect(proofIsValid(image(MAX_PHOTO_BYTES + 1))).toBe(true);
    expect(proofIsValid(image(10, 'gif'))).toBe(false);
    expect(proofIsValid('')).toBe(false);
    expect(deliveryPhotoRecordSchema.safeParse({ name: 'a/b/c.jpg' }).success).toBe(true);
    expect(deliveryPhotoRecordSchema.safeParse({ name: '' }).success).toBe(false);
    expect(deliveryPhotoRecordSchema.safeParse({ name: 'x', photo: image(10) }).success).toBe(
      false,
    );
    // a link written before the photo had a record of its own has no id, and one written after names it
    expect(deliveryPhotoRecordSchema.safeParse({ name: 'x', photo: demoId(3) }).success).toBe(true);
  });
});

describe('a delivery’s link to its photos', () => {
  const entry = { name: 'a/b.jpg', photo: demoId(3) };
  it('is a list, at most 20 entries, and the one-link form from before reads as a list of one', () => {
    expect(PROOF_ASKS_MAX).toBe(20);
    expect(deliveryPhotoLinkSchema.safeParse({ photos: [entry] }).success).toBe(true);
    expect(deliveryPhotoLinkSchema.safeParse({ photos: Array(21).fill(entry) }).success).toBe(
      false,
    );
    expect(
      photoLinkOf(storedDeliveryPhotoLinkSchema.parse({ photos: [entry, entry] })),
    ).toHaveLength(2);
    expect(photoLinkOf(storedDeliveryPhotoLinkSchema.parse({ name: 'a/b.jpg' }))).toEqual([
      { name: 'a/b.jpg' },
    ]);
    // a field a later version added is kept
    expect(storedDeliveryPhotoLinkSchema.parse({ photos: [entry], later: 1 })).toHaveProperty(
      'later',
    );
  });
});

describe('a delivery’s photo, sent by address', () => {
  it('Asking where to send a delivery’s photo names its type and exact length (at most 200 KB), the reply is an address and never the picture, and delivering after it takes the version alone', () => {
    const tag = demoId(99);
    const ask = photoAddressRequestOf(image(1234, 'jpeg'));
    expect(ask).toEqual({ type: 'image/jpeg', bytes: 1234 });
    expect(photoAddressRequestSchema.safeParse(ask).success).toBe(true);
    expect(
      photoAddressRequestSchema.safeParse({ type: 'image/jpeg', bytes: MAX_PROOF_BYTES }).success,
    ).toBe(true);
    expect(
      photoAddressRequestSchema.safeParse({ type: 'image/jpeg', bytes: MAX_PROOF_BYTES + 1 })
        .success,
    ).toBe(false);
    expect(photoAddressRequestSchema.safeParse({ type: 'image/jpeg', bytes: 0 }).success).toBe(
      false,
    );
    expect(photoAddressRequestSchema.safeParse({ type: 'image/gif', bytes: 5 }).success).toBe(
      false,
    );
    // the types are the ones the key's extension map holds: a PNG is none of them, and the ask is always a JPEG's
    expect(photoAddressRequestSchema.safeParse({ type: 'image/png', bytes: 5 }).success).toBe(
      false,
    );
    expect(photoAddressRequestOf(image(10, 'png'))).toEqual({ type: 'image/jpeg', bytes: 10 });
    // the phone's time rides with the ask, optional so a page from before a release still asks
    expect(
      photoAddressRequestSchema.safeParse({
        type: 'image/jpeg',
        bytes: 5,
        takenAt: 1_766_000_000_000,
      }).success,
    ).toBe(true);
    expect(
      photoAddressRequestSchema.safeParse({ type: 'image/jpeg', bytes: 5, takenAt: -1 }).success,
    ).toBe(false);
    expect(
      photoAddressRequestSchema.safeParse({ type: 'image/jpeg', bytes: 5, takenAt: 1.5 }).success,
    ).toBe(false);
    expect(
      photoAddressReplySchema.safeParse({ url: 'https://photos.example/a?sig=1' }).success,
    ).toBe(true);
    expect(photoAddressReplySchema.safeParse({ url: 'not an address' }).success).toBe(false);
    expect(
      photoAddressReplySchema.safeParse({ url: 'https://photos.example/a', photo: image(5) })
        .success,
    ).toBe(false);
    expect(deliverSentRequestSchema.safeParse({ version: tag }).success).toBe(true);
    expect(deliverSentRequestSchema.safeParse({ version: tag, photo: image(5) }).success).toBe(
      false,
    );
    expect(deliverSentRequestSchema.safeParse({ version: 'nope' }).success).toBe(false);
    // the photos kept: 1 to 5 ids, each once; the ask may name its photo's id
    const ids = [demoId(1), demoId(2), demoId(3), demoId(4), demoId(5), demoId(6)];
    expect(PROOF_MAX).toBe(5);
    expect(
      deliverSentRequestSchema.safeParse({ version: tag, photos: ids.slice(0, 5) }).success,
    ).toBe(true);
    for (const photos of [[], ids, [ids[0], ids[0]], ['nope']])
      expect(deliverSentRequestSchema.safeParse({ version: tag, photos }).success).toBe(false);
    expect(photoAddressRequestSchema.safeParse({ ...ask, id: ids[0] }).success).toBe(true);
    expect(photoAddressRequestSchema.safeParse({ ...ask, id: 'nope' }).success).toBe(false);
  });
});

describe('a photo’s own record and the answer that reads it', () => {
  const record = {
    id: demoId(7),
    kind: 'delivery',
    of: { kind: 'deliveries', id: newFiledId('deliveries', '2026-12-19', demoId(8)) },
    key: 'ridge/an-phat/delivery/2026-12-19/' + demoId(7) + '.jpg',
    type: 'image/jpeg',
    bytes: 1234,
    by: { id: demoId(2), code: 'EMP-1', name: 'Minh' },
    takenAt: 1_766_000_000_000,
    receivedAt: 1_766_000_001_000,
  };

  it('holds who took the photo, when and which delivery it is of, strictly, and is stamped and read with its first form', () => {
    expect(photoRecordSchema.safeParse(record).success).toBe(true);
    // the root has no person: its id and code are none, its sign-in name is kept
    expect(
      photoRecordSchema.safeParse({ ...record, by: { id: null, code: null, name: 'root' } })
        .success,
    ).toBe(true);
    for (const bad of [
      { ...record, kind: 'logo' },
      { ...record, type: 'image/png' },
      { ...record, bytes: 0 },
      { ...record, of: { kind: 'orders', id: record.of.id } },
      { ...record, of: { kind: 'deliveries', id: 'r1' } },
      { ...record, takenAt: -1 },
      { ...record, lat: 10.5 },
    ])
      expect(photoRecordSchema.safeParse(bad).success).toBe(false);
    const written = stamped(PHOTO_RECORD_KIND, record);
    expect((written as { schemaVersion?: string }).schemaVersion).toBe(
      PHOTO_RECORD_KIND.forms.at(-1)!.version,
    );
    expect(storedPhotoRecordSchema.parse(written)).toMatchObject(record);
    // read loosely: a field a later form adds does not stop an older page
    expect(storedPhotoRecordSchema.safeParse({ ...written, later: 1 }).success).toBe(true);
  });

  it('is kept with how it was made and where, or why not, all optional and the place strict', () => {
    expect(photoRecordSchema.safeParse({ ...record, source: 'camera' }).success).toBe(true);
    expect(
      photoRecordSchema.safeParse({
        ...record,
        source: 'file',
        place: { lat: 10.5, lng: 106.7, accuracy: 20, at: 1_766_000_000_000 },
      }).success,
    ).toBe(true);
    expect(photoRecordSchema.safeParse({ ...record, placeMissing: 'timeout' }).success).toBe(true);
    for (const bad of [
      { ...record, source: 'gallery' },
      { ...record, placeMissing: 'never' },
      { ...record, place: { lat: 91, lng: 0, accuracy: 1, at: 1 } },
    ])
      expect(photoRecordSchema.safeParse(bad).success).toBe(false);
    // the first form still reads it: no new form for fields that are optional and unreleased
    expect(
      storedPhotoRecordSchema.parse(stamped(PHOTO_RECORD_KIND, { ...record, source: 'camera' })),
    ).toMatchObject({ source: 'camera' });
  });

  it('is answered as an address with who, when and of a place its point alone, each optional', () => {
    const url = 'https://photos.example/a?sig=1';
    expect(deliveryPhotoItemSchema.safeParse({ url }).success).toBe(true);
    expect(
      deliveryPhotoItemSchema.safeParse({ url, taken: { by: 'Minh', at: 1_766_000_000_000 } })
        .success,
    ).toBe(true);
    // how it was made is `file` where an answer from before it names none
    expect(deliveryPhotoItemSchema.parse({ url, taken: { by: 'Minh', at: 1 } }).taken?.source).toBe(
      'file',
    );
    expect(
      deliveryPhotoItemSchema.parse({ url, taken: { by: 'Minh', at: 1, source: 'camera' } }).taken
        ?.source,
    ).toBe('camera');
    const placed = { by: 'Minh', at: 1, place: { lat: 1, lng: 2 } };
    expect(deliveryPhotoItemSchema.parse({ url, taken: placed }).taken?.place).toEqual(
      placed.place,
    );
    // the answer is the list, in the order kept, at least one photo
    expect(deliveryPhotoReplySchema.safeParse({ photos: [{ url }, { url }] }).success).toBe(true);
    expect(deliveryPhotoReplySchema.safeParse({ photos: [] }).success).toBe(true);
    expect(deliveryPhotoReplySchema.safeParse({ url }).success).toBe(false);
    for (const taken of [
      { by: 'Minh', at: 1, source: 'gallery' },
      { by: '', at: 1 },
      { by: 'Minh', at: -1 },
      // of the place an answer holds the point alone
      { by: 'Minh', at: 1, place: { lat: 1, lng: 2, accuracy: 5 } },
      { by: 'Minh', at: 1, place: { lat: 1 } },
      { by: 'Minh', at: 1, placeWords: 'a street' },
    ])
      expect(deliveryPhotoItemSchema.safeParse({ url, taken }).success).toBe(false);
  });
});

describe('how a photo was made and where', () => {
  const ask = { type: 'image/jpeg', bytes: 5 };
  const place = { lat: 10.7769, lng: 106.7009, accuracy: 18.5, at: 1_766_000_000_000 };

  it('names two sources and three reasons for no place, and takes a place only inside the earth and the accuracy’s bound', () => {
    expect(PHOTO_SOURCES).toEqual(['camera', 'file']);
    expect(PLACE_MISSING).toEqual(['denied', 'unavailable', 'timeout']);
    expect(photoSourceSchema.safeParse('camera').success).toBe(true);
    expect(photoSourceSchema.safeParse('gallery').success).toBe(false);
    expect(MAX_ACCURACY).toBe(100_000);
    for (const good of [
      place,
      { lat: -90, lng: -180, accuracy: 0, at: 0 },
      { lat: 90, lng: 180, accuracy: MAX_ACCURACY, at: 0 },
    ])
      expect(photoPlaceSchema.safeParse(good).success, JSON.stringify(good)).toBe(true);
    for (const bad of [
      { ...place, lat: 90.001 },
      { ...place, lat: -90.001 },
      { ...place, lng: 180.001 },
      { ...place, lng: -180.001 },
      { ...place, accuracy: -0.1 },
      { ...place, accuracy: MAX_ACCURACY + 1 },
      { ...place, at: -1 },
      { ...place, at: 1.5 },
      { ...place, altitude: 1 },
      { lat: 1, lng: 1, accuracy: 1 },
    ])
      expect(photoPlaceSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  it('may carry the place in words, 1 to 300 characters, beside a place only', () => {
    const words = '12 Nguyễn Huệ, Bến Nghé, Quận 1';
    expect(photoAddressRequestSchema.safeParse({ ...ask, place, placeWords: words }).success).toBe(
      true,
    );
    expect(
      photoAddressRequestSchema.safeParse({
        ...ask,
        place,
        placeWords: 'x'.repeat(MAX_PLACE_WORDS),
      }).success,
    ).toBe(true);
    for (const bad of [
      { ...ask, place, placeWords: '' },
      { ...ask, place, placeWords: 'x'.repeat(MAX_PLACE_WORDS + 1) },
      { ...ask, placeWords: words },
      { ...ask, placeMissing: 'denied', placeWords: words },
    ])
      expect(photoAddressRequestSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  it('rides with the ask, a place or why there is none and never both, and every part optional', () => {
    expect(photoAddressRequestSchema.safeParse({ ...ask, source: 'camera', place }).success).toBe(
      true,
    );
    expect(
      photoAddressRequestSchema.safeParse({ ...ask, source: 'file', placeMissing: 'denied' })
        .success,
    ).toBe(true);
    expect(photoAddressRequestSchema.safeParse(ask).success).toBe(true);
    expect(
      photoAddressRequestSchema.safeParse({ ...ask, place, placeMissing: 'timeout' }).success,
    ).toBe(false);
    expect(photoAddressRequestSchema.safeParse({ ...ask, source: 'roll' }).success).toBe(false);
    expect(
      photoAddressRequestSchema.safeParse({ ...ask, place: { ...place, lat: 100 } }).success,
    ).toBe(false);
  });
});

describe('a photo of what a customer sent', () => {
  it('has its short side at most 1080 and its long at most 4096, never made larger', () => {
    expect(orderPhotoSize(1170, 2532)).toEqual({ width: 1080, height: 2337 });
    expect(orderPhotoSize(2532, 1170)).toEqual({ width: 2337, height: 1080 });
    expect(orderPhotoSize(1000, 9000)).toEqual({ width: 455, height: 4096 });
    expect(orderPhotoSize(600, 800)).toEqual({ width: 600, height: 800 });
    expect(orderPhotoSize(1170, 2532, 0.8)).toEqual({ width: 864, height: 1870 });
  });

  it('is at most 600 KB, asked under the id its order names', () => {
    const picture = (bytes: number) => `data:image/jpeg;base64,${'A'.repeat((bytes / 3) * 4)}`;
    expect(orderPhotoIsValid(picture(MAX_ORDER_PHOTO_BYTES))).toBe(true);
    expect(orderPhotoIsValid(picture(MAX_ORDER_PHOTO_BYTES + 3))).toBe(false);
    expect(orderPhotoIsValid('data:image/gif;base64,AAAA')).toBe(false);
    expect(orderPhotoIsValid('no picture')).toBe(false);
    const ask = { id: demoId(1), type: 'image/jpeg', bytes: MAX_ORDER_PHOTO_BYTES };
    expect(orderPhotoAddressRequestSchema.safeParse(ask).success).toBe(true);
    expect(orderPhotoAddressRequestSchema.safeParse({ ...ask, bytes: ask.bytes + 1 }).success).toBe(
      false,
    );
  });
});

describe('a photo past the time its company keeps photos', () => {
  it('is kept through the same date that many years on, and old from the next day', () => {
    expect(photoTooOld('2026-01-02', '2027-01-02', 1)).toBe(false);
    expect(photoTooOld('2026-01-02', '2027-01-03', 1)).toBe(true);
    expect(photoTooOld('2026-01-02', '2029-01-02', 3)).toBe(false);
    expect(photoTooOld('2026-01-02', '2029-01-03', 3)).toBe(true);
  });

  it('counts a 29 February whichever side of the years it falls on', () => {
    // filed on it: kept through 28 February a year on, old from 1 March
    expect(photoTooOld('2028-02-29', '2029-02-28', 1)).toBe(false);
    expect(photoTooOld('2028-02-29', '2029-03-01', 1)).toBe(true);
    // read on it: the 28th of the year before is past its year, 1 March is not
    expect(photoTooOld('2027-02-28', '2028-02-29', 1)).toBe(true);
    expect(photoTooOld('2027-03-01', '2028-02-29', 1)).toBe(false);
  });

  it('is never old where the company chose no time or no day is known', () => {
    expect(photoTooOld('2000-01-01', '2027-01-02', undefined)).toBe(false);
    expect(photoTooOld(null, '2027-01-02', 1)).toBe(false);
  });

  it('is answered with no address: a stored photo has one or is old, never both or neither', () => {
    const url = 'https://photos.example/a?sig=1';
    const id = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    for (const [said, taken] of [
      [{ url }, true],
      [{ old: true }, true],
      [{}, false],
      [{ url, old: true }, false],
      [{ old: false }, false],
    ] as const) {
      expect(deliveryPhotoItemSchema.safeParse(said).success).toBe(taken);
      expect(messagePhotosReplySchema.safeParse({ photos: [{ id, ...said }] }).success).toBe(taken);
    }
  });
});
