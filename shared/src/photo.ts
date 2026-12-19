import { z } from 'zod';
import { imageDataUrl } from './config';
import { filedIdSchema, idSchema } from './ids';
import { nameSchema, photoKindSchema, PHOTO_MIME_TYPES } from './records';
import { closerSchema } from './reconciliations';
import { type RecordKind, schemaVersionSchema, storedRecordOf } from './schema-forms';
import { tagSchema } from './wire';

/** A person's photo is one square image the browser made small: at most this many bytes, kept as a
 * record of its own beside the person. */
export const MAX_PHOTO_BYTES = 50 * 1024;
/** The side, in pixels, the browser shrinks a photo to. */
export const PHOTO_SIDE = 256;

/** A delivery's photo is the same kind of picture, at most this many bytes. */
export const MAX_PROOF_BYTES = 200 * 1024;
/** The long side, in pixels, the phone shrinks a delivery's photo to. */
export const PROOF_SIDE = 1280;

const PHOTO_TYPES = ['jpeg', 'png', 'webp'];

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
  forms: [{ version: '20261219-1004-6d2b', migrate: null }],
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

/** The farthest a fix may say it is off, in metres. */
export const MAX_ACCURACY = 100_000;

/** Where a photo was taken: the latitude and longitude in degrees, how far off the fix says it may be (metres)
 * and the phone's clock when it was read. Kept in the company's own records and shown to no one. */
export const photoPlaceSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(MAX_ACCURACY),
  at: z.int().min(0),
});
export type PhotoPlace = z.infer<typeof photoPlaceSchema>;

/** Asking where one delivery's photo may be sent: the picture's type (the types `PHOTO_EXT` holds) and exact
 * length in bytes, the time the phone's clock gave the picture when it reached the page, how it was made, and
 * either where or why there is no place (never both). */
export const photoAddressRequestSchema = z
  .strictObject({
    type: z.enum(PHOTO_MIME_TYPES),
    bytes: z.int().min(1).max(MAX_PROOF_BYTES),
    takenAt: z.int().min(0).optional(),
    source: photoSourceSchema.optional(),
    place: photoPlaceSchema.optional(),
    placeMissing: placeMissingSchema.optional(),
  })
  .refine(
    (ask) => ask.place === undefined || ask.placeMissing === undefined,
    'a place or why none',
  );
export type PhotoAddressRequest = z.infer<typeof photoAddressRequestSchema>;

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
});
export type DeliveryPhotoRecord = z.infer<typeof deliveryPhotoRecordSchema>;

/** A photo's own record: which delivery it is of, the object's key, its type and exact length, who took it
 * (as it was at the time) and when (`takenAt` the phone's clock, `receivedAt` the back end's), how it was made
 * and where (or why not): the place is kept and shown to no one. */
export const photoRecordSchema = z.strictObject({
  id: idSchema,
  kind: photoKindSchema,
  of: z.strictObject({ kind: z.literal('deliveries'), id: filedIdSchema('deliveries') }),
  key: z.string().min(1).max(200),
  type: z.enum(PHOTO_MIME_TYPES),
  bytes: z.int().min(1).max(MAX_PROOF_BYTES),
  by: closerSchema,
  takenAt: z.int().min(0),
  receivedAt: z.int().min(0),
  source: photoSourceSchema.optional(),
  place: photoPlaceSchema.optional(),
  placeMissing: placeMissingSchema.optional(),
  schemaVersion: schemaVersionSchema.optional(),
});
export type PhotoRecord = z.infer<typeof photoRecordSchema>;
/** A photo's record as it is read from the store: migrated, then read loosely. */
export const storedPhotoRecordSchema = storedRecordOf(PHOTO_RECORD_KIND, photoRecordSchema);

/** An address for one picture, to send it to or to read it from: it lives five minutes. It is an
 * address, never the picture. */
export const photoAddressReplySchema = z.strictObject({ url: z.url() });
export type PhotoAddressReply = z.infer<typeof photoAddressReplySchema>;

/** The address a delivery's photo is read from, and who took it, when and how where its link names a record
 * (`by` is the name as it was at the time, `at` the phone's time, `source` `file` where the record has none, which
 * the wire's default says too). The place is never in an answer. */
export const deliveryPhotoReplySchema = z.strictObject({
  url: z.url(),
  taken: z
    .strictObject({
      by: nameSchema,
      at: z.int().min(0),
      source: photoSourceSchema.default('file'),
    })
    .optional(),
});
export type DeliveryPhotoReply = z.infer<typeof deliveryPhotoReplySchema>;

/** Marking a request delivered once its photo was sent: the version read, no picture. */
export const deliverSentRequestSchema = z.strictObject({ version: tagSchema });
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
