import { z } from 'zod';
import { imageDataUrl } from './config';
import { filedIdSchema, idSchema } from './ids';
import { cancelReasonSchema, MESSAGE_PHOTOS_MAX } from './orders';
import { pointSchema } from './point';
import { nameSchema, photoKindSchema, PHOTO_MIME_TYPES } from './records';
import { closerSchema } from './reconciliations';
import { type RecordKind, schemaVersionSchema, storedRecordOf } from './schema-forms';
import { storedOf } from './stored';
import { tagSchema } from './wire';

const PHOTO_TYPES = ['jpeg', 'png', 'webp'];

/** A person's photo is one square image the browser made small: at most this many bytes, kept as a
 * record of its own beside the person. */
export const MAX_PHOTO_BYTES = 50 * 1024;
/** The side, in pixels, the browser shrinks a photo to. */
export const PHOTO_SIDE = 256;

/** A delivery's photo is the same kind of picture, at most this many bytes. */
export const MAX_PROOF_BYTES = 200 * 1024;
/** The long side, in pixels, the phone shrinks a delivery's photo to. */
export const PROOF_SIDE = 1280;
/** The most photos one delivery note keeps. */
export const PROOF_MAX = 5;
/** The most photo addresses one delivery may have asked for before it is delivered (the ones sent and
 * then removed count: the delivery keeps the `PROOF_MAX` it names). */
export const PROOF_ASKS_MAX = 20;

/** The size rule of a photo of what the customer sent (a screenshot, a paper list), whose words are to be read at a
 * phone's full width: the short side at most `ORDER_PHOTO_SHORT` pixels and the long at most `ORDER_PHOTO_LONG`, a JPEG
 * at the first of `ORDER_PHOTO_QUALITIES` that keeps it within `MAX_ORDER_PHOTO_BYTES`; where none does, once more at
 * `ORDER_PHOTO_AGAIN` of the size. The byte bound is an estimate: it is measured by choosing real screenshots in the
 * order form and reading each request's `content-length` to the photo store. */
export const MAX_ORDER_PHOTO_BYTES = 600 * 1024;
export const ORDER_PHOTO_SHORT = 1080;
export const ORDER_PHOTO_LONG = 4096;
export const ORDER_PHOTO_QUALITIES = [0.8, 0.7, 0.6, 0.5] as const;
export const ORDER_PHOTO_AGAIN = 0.8;

/** The pixels a picture of `width` by `height` is kept at, at `part` of the rule's size; never made larger. */
export function orderPhotoSize(width: number, height: number, part = 1) {
  const scale =
    part *
    Math.min(
      1,
      ORDER_PHOTO_SHORT / Math.min(width, height),
      ORDER_PHOTO_LONG / Math.max(width, height),
    );
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** A JPEG, PNG or WebP data URL of at most `MAX_ORDER_PHOTO_BYTES`. */
export function orderPhotoIsValid(photo: string) {
  const image = imageDataUrl(photo);
  return image !== null && PHOTO_TYPES.includes(image.type) && image.bytes <= MAX_ORDER_PHOTO_BYTES;
}

/** A JPEG, PNG or WebP data URL of at most `MAX_PHOTO_BYTES`. */
export function photoIsValid(photo: string) {
  const image = imageDataUrl(photo);
  return image !== null && PHOTO_TYPES.includes(image.type) && image.bytes <= MAX_PHOTO_BYTES;
}

/** A JPEG, PNG or WebP data URL of at most `MAX_PROOF_BYTES`: the photo of a delivery. */
export function proofIsValid(photo: string) {
  const image = imageDataUrl(photo);
  return image !== null && PHOTO_TYPES.includes(image.type) && image.bytes <= MAX_PROOF_BYTES;
}

/** The forms a photo's record has had (`schema-forms.ts`, `kinds.ts`). */
export const PHOTO_RECORD_KIND: RecordKind = {
  forms: [
    { version: '20261219-1004-6d2b', migrate: null },
    { version: '20261230-0940-afed', migrate: null },
  ],
};

/** How a photo came to be: `camera` the app's own camera, `file` the file input (the phone's own camera app
 * included). A photo with no source reads as `file`. */
export const PHOTO_SOURCES = ['camera', 'file'] as const;
export const photoSourceSchema = z.enum(PHOTO_SOURCES);
export type PhotoSource = z.infer<typeof photoSourceSchema>;

/** Why a photo has no place: the driver refused it, the phone had none, or no fix came in time. */
export const PLACE_MISSING = ['denied', 'unavailable', 'timeout'] as const;
export const placeMissingSchema = z.enum(PLACE_MISSING);
export type PlaceMissing = z.infer<typeof placeMissingSchema>;

/** The most characters of a place's words a photo keeps. */
export const MAX_PLACE_WORDS = 300;
/** A place in words (a street, a ward, a city): what a lookup of the place's coordinates gave. */
export const placeWordsSchema = z.string().min(1).max(MAX_PLACE_WORDS);

/** The farthest a fix may say it is off, in metres. */
export const MAX_ACCURACY = 100_000;

/** Where a photo was taken: the latitude and longitude in degrees, how far off the fix says it may be (metres)
 * and the phone's clock when it was read. Kept in the company's own records; of it, an answer gives the point alone,
 * and a company that ticked `placeFromPhoto` may copy that point to an unpinned customer's record (`photo-pin.ts`),
 * where whoever sees customers reads it. */
export const photoPlaceSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(MAX_ACCURACY),
  at: z.int().min(0),
});
export type PhotoPlace = z.infer<typeof photoPlaceSchema>;

/** Asking where one delivery's photo may be sent: the photo's own id where the phone made one (the same id
 * again overwrites that photo, never a second copy), the picture's type (the types `PHOTO_EXT` holds) and exact
 * length in bytes, the time the phone's clock gave the picture when it reached the page, how it was made, and
 * either where (with the place in words, if a lookup gave them) or why there is no place (never both). */
export const photoAddressRequestSchema = z
  .strictObject({
    id: idSchema.optional(),
    type: z.enum(PHOTO_MIME_TYPES),
    bytes: z.int().min(1).max(MAX_PROOF_BYTES),
    takenAt: z.int().min(0).optional(),
    source: photoSourceSchema.optional(),
    place: photoPlaceSchema.optional(),
    placeWords: placeWordsSchema.optional(),
    placeMissing: placeMissingSchema.optional(),
    /** The page says afterwards that the picture arrived (`photoSentRequestSchema`): until then the photo is
     * in no answer and counts toward no limit. A page that sends none is listed from its ask, as before. */
    confirm: z.literal(true).optional(),
  })
  .refine((ask) => ask.place === undefined || ask.placeMissing === undefined, 'a place or why none')
  .refine((ask) => ask.placeWords === undefined || ask.place !== undefined, 'words need a place');
export type PhotoAddressRequest = z.infer<typeof photoAddressRequestSchema>;

/** The picture of an asked photo arrived at its address: the photo joins its delivery's photos. */
export const photoSentRequestSchema = z.strictObject({ id: idSchema });
export type PhotoSentRequest = z.infer<typeof photoSentRequestSchema>;

/** The ask of a photo `proofIsValid` holds: the type the back end takes (the phone makes JPEG alone) and
 * the length it will be sent at. */
export function photoAddressRequestOf(photo: string): PhotoAddressRequest {
  return { type: 'image/jpeg', bytes: imageDataUrl(photo)!.bytes };
}

/** A delivery's photo link: the name of the one object that holds the picture, never the picture, and the
 * id of the photo's own record. A link written before the record existed has no id. */
export const deliveryPhotoRecordSchema = z.strictObject({
  name: z.string().min(1),
  photo: idSchema.optional(),
  /** Asked for and not yet said to have arrived: in no answer until it is. */
  pending: z.literal(true).optional(),
});
export type DeliveryPhotoRecord = z.infer<typeof deliveryPhotoRecordSchema>;

/** A delivery's photos as the link keeps them: one entry a photo, in the order the delivery shows them. */
export const deliveryPhotoLinkSchema = z.strictObject({
  photos: z.array(deliveryPhotoRecordSchema).max(PROOF_ASKS_MAX),
});
export type DeliveryPhotoLink = z.infer<typeof deliveryPhotoLinkSchema>;

/** The link as it is read back: the list, or the one link written before there was a list. */
export const storedDeliveryPhotoLinkSchema = storedOf(
  z.union([deliveryPhotoLinkSchema, deliveryPhotoRecordSchema]),
);

/** The entries of a link as it was read back: the one-link form is a list of one. */
export function photoLinkOf(link: z.infer<typeof storedDeliveryPhotoLinkSchema>) {
  return 'photos' in link ? link.photos : [link];
}

/** A photo's own record: which delivery or order it is of, the object's key, its type and exact length, who took it
 * (as it was at the time) and when (`takenAt` the phone's clock, `receivedAt` the back end's), how it was made
 * and where (or why not): of the place an answer gives its point alone. An order's photo is `pending` from its ask
 * until the page says it arrived; a delivery's says so in its link. */
export const photoRecordSchema = z.strictObject({
  id: idSchema,
  kind: photoKindSchema,
  of: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('deliveries'), id: filedIdSchema('deliveries') }),
    z.strictObject({ kind: z.literal('orders'), id: filedIdSchema('orders') }),
  ]),
  key: z.string().min(1).max(200),
  type: z.enum(PHOTO_MIME_TYPES),
  bytes: z.int().min(1).max(MAX_ORDER_PHOTO_BYTES),
  by: closerSchema,
  takenAt: z.int().min(0),
  receivedAt: z.int().min(0),
  source: photoSourceSchema.optional(),
  place: photoPlaceSchema.optional(),
  placeWords: placeWordsSchema.optional(),
  placeMissing: placeMissingSchema.optional(),
  pending: z.literal(true).optional(),
  schemaVersion: schemaVersionSchema.optional(),
});
export type PhotoRecord = z.infer<typeof photoRecordSchema>;
/** A photo's record as it is read from the store: migrated, then read loosely. */
export const storedPhotoRecordSchema = storedRecordOf(PHOTO_RECORD_KIND, photoRecordSchema);

/** Asking where one photo of an order's message may be sent: the id the order names, the picture's type and exact
 * length in bytes. */
export const orderPhotoAddressRequestSchema = z.strictObject({
  id: idSchema,
  type: z.enum(PHOTO_MIME_TYPES),
  bytes: z.int().min(1).max(MAX_ORDER_PHOTO_BYTES),
});
export type OrderPhotoAddressRequest = z.infer<typeof orderPhotoAddressRequestSchema>;

/**
 * Whether a photo filed on `day` is past the `years` its company keeps photos, as of `today` (both `YYYY-MM-DD`, in
 * Vietnam): kept through the same date that many years on, old from the next day. One of 29 February is old from
 * 1 March. Never old where the company chose no time, or the day is not known.
 */
export const photoTooOld = (day: string | null, today: string, years: number | undefined) =>
  years !== undefined &&
  day !== null &&
  // compared as texts, so `29 February` of a year that has none stands between the 28th and 1 March
  day < `${Number(today.slice(0, 4)) - years}${today.slice(4)}`;

/** What a stored photo is answered with: the address it is read from, which lives five minutes, or `old`, said by
 * the server alone, of one past the time its company keeps photos, which gets no address. */
const photoSource = { url: z.url().optional(), old: z.literal(true).optional() };
const oneSource = ({ url, old }: { url?: string | undefined; old?: true | undefined }) =>
  (url === undefined) === (old === true);

/** The photos of an order's or a note's message that arrived, each with where it is read from: in the order the
 * message names them. */
export const messagePhotosReplySchema = z.strictObject({
  photos: z
    .array(z.strictObject({ id: idSchema, ...photoSource }).refine(oneSource, 'a url or old'))
    .max(MESSAGE_PHOTOS_MAX),
});
export type MessagePhotosReply = z.infer<typeof messagePhotosReplySchema>;

/** An address for one picture, to send it to or to read it from: it lives five minutes. It is an
 * address, never the picture. */
export const photoAddressReplySchema = z.strictObject({ url: z.url() });
export type PhotoAddressReply = z.infer<typeof photoAddressReplySchema>;

/** Where one of a delivery's photos is read from (an address, or `old`), and who took it, when and how where its link names a
 * record (`by` is the name as it was at the time, `at` the phone's time, `source` `file` where the record has
 * none, which the wire's default says too). `place` is the point it was taken at, where the record has one: never how
 * far off the fix was, its clock, the place's words or why there is none. */
export const deliveryPhotoItemSchema = z
  .strictObject({
    ...photoSource,
    taken: z
      .strictObject({
        by: nameSchema,
        at: z.int().min(0),
        source: photoSourceSchema.default('file'),
        place: pointSchema.optional(),
      })
      .optional(),
  })
  .refine(oneSource, 'a url or old');
export type DeliveryPhotoItem = z.infer<typeof deliveryPhotoItemSchema>;

/** A delivery's photos, in the order it keeps them; none for a cancelled one nobody photographed. */
export const deliveryPhotoReplySchema = z.strictObject({
  photos: z.array(deliveryPhotoItemSchema).max(PROOF_ASKS_MAX),
  /** Said to a delivered note's own driver alone: its day is closed, so it takes no more photos. */
  closed: z.literal(true).optional(),
});
export type DeliveryPhotoReply = z.infer<typeof deliveryPhotoReplySchema>;

/** Marking a request delivered once its photos were sent: the version read, no picture, and the ids of the
 * photos kept (1 to `PROOF_MAX`, each once, each one asked for); none named keeps the last `PROOF_MAX` asked. */
// The photos a driver's report names: each once, up to the most a note holds.
const reportedPhotos = (least: number) =>
  z
    .array(idSchema)
    .min(least)
    .max(PROOF_MAX)
    .refine((ids) => new Set(ids).size === ids.length, 'each photo once');

export const deliverSentRequestSchema = z.strictObject({
  version: tagSchema,
  photos: reportedPhotos(1).optional(),
});

/** A driver's own waiting delivery that could not be made, over the version read: the reason is required. */
export const failDeliveryRequestSchema = z.strictObject({
  version: tagSchema,
  reason: cancelReasonSchema,
  /** The photos the report keeps, none too; left out (a page of before), the link stays as it was. */
  photos: reportedPhotos(0).optional(),
});
export type FailDeliveryRequest = z.infer<typeof failDeliveryRequestSchema>;
export type DeliverSentRequest = z.infer<typeof deliverSentRequestSchema>;

const photoSchema = z.string().refine(photoIsValid, 'an image of at most 50 KB');

/** A person's photo and the version it was read at; none yet is `null` and `''`. */
export const photoReplySchema = z.strictObject({
  photo: photoSchema.nullable(),
  version: z.string(),
});
export type PhotoReply = z.infer<typeof photoReplySchema>;

/** Saving a photo over the version read; `''` names a person who has none. */
export const savePhotoRequestSchema = z.strictObject({
  photo: photoSchema,
  version: tagSchema.or(z.literal('')),
});
export type SavePhotoRequest = z.infer<typeof savePhotoRequestSchema>;

/** What the record of a person's photo holds. */
export const storedPhotoSchema = z.strictObject({ photo: photoSchema });
export type StoredPhoto = z.infer<typeof storedPhotoSchema>;
