import {
  type Language,
  photoIsValid,
  photoPlaceSchema,
  ORDER_PHOTO_AGAIN,
  ORDER_PHOTO_QUALITIES,
  orderPhotoIsValid,
  orderPhotoSize,
  PHOTO_SIDE,
  type PlaceMissing,
  proofIsValid,
  PROOF_SIDE,
} from '@credo/shared';
import type {
  Camera,
  CameraFeed,
  Picture,
  PlaceReader,
  PlaceReading,
  PlaceWords,
  Stamp,
} from './photoTypes';
import { STAMP_BAND } from './design-system/tokens';
import { wrapLines } from './stamp';

/** JPEG qualities tried in turn, the first that keeps the picture within the photo's limit wins. */
const QUALITIES = [0.85, 0.7, 0.55, 0.4, 0.25];
/** The qualities a delivery's photo is tried at, from the best down to the lowest that is still a picture. */
const PROOF_QUALITIES = [0.8, 0.7, 0.6, 0.5, 0.4];

/** How long a shot waits for a fix that has not come, past the shutter. */
export const PLACE_WAIT_MS = 3000;

/** How long the words of the place are waited for at the shutter, past the place itself. */
export const WORDS_WAIT_MS = 2000;

/** A stream as a feed: shown in the video element and played, and every track stopped with the feed. */
export function feedOf(stream: MediaStream): CameraFeed {
  return {
    show: (video) => {
      video.srcObject = stream;
      void video.play();
    },
    stop: () => {
      for (const track of stream.getTracks()) track.stop();
    },
  };
}

/** Why a read of the place failed, by the browser's own code: 1 refused, 3 out of time, anything else none. */
export function missingOf(code: number): PlaceMissing {
  return code === 1 ? 'denied' : code === 3 ? 'timeout' : 'unavailable';
}

/** A fix as the place the back end takes. A fix the back end would refuse (an accuracy out of bound, no number)
 * is no place: a delivery is never stopped for one. */
export function placeOf(
  position: { coords: { latitude: number; longitude: number; accuracy: number } },
  now: number,
): PlaceReading {
  const { latitude: lat, longitude: lng, accuracy } = position.coords;
  const place = photoPlaceSchema.safeParse({ lat, lng, accuracy, at: now });
  return place.success ? { place: place.data } : { missing: 'unavailable' };
}

/** The read of the place as the camera opens: begun where the page has a way to it, else none begun. */
export const beganRead = (read: PlaceReader | undefined) => (read ? read() : null);

/** The place at the shutter: the read the camera's opening began, or, if no fix has come, the one it gives within
 * `wait` milliseconds more; none begun or none in time goes without one. */
export async function placeBy(
  reading: Promise<PlaceReading> | null,
  wait = PLACE_WAIT_MS,
): Promise<PlaceReading> {
  if (reading === null) return { missing: 'unavailable' };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<PlaceReading>((resolve) => {
    timer = setTimeout(() => resolve({ missing: 'timeout' }), wait);
  });
  try {
    return await Promise.race([reading, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The lookup of a fix's words, begun the moment the fix comes: none where no read was begun, or the fix is no place, or the page
 * has no lookup. */
export const beganLookup = (
  reading: Promise<PlaceReading> | null,
  look: PlaceWords | undefined,
  language: Language,
): Promise<string | null> | null =>
  reading === null
    ? null
    : reading.then((fix) => ('place' in fix && look ? look(fix.place, language) : null));

/** The words of the place at the shutter: the lookup begun as the fix came, or, if it has not answered, the one it gives
 * within `wait` milliseconds more; none begun, none in time or none found goes without. */
export async function wordsBy(
  looking: Promise<string | null> | null,
  wait = WORDS_WAIT_MS,
): Promise<string | null> {
  if (looking === null) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), wait);
  });
  try {
    return await Promise.race([looking, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** A photo of what a customer sent, by the rule of `shared`'s `orderPhotoSize`: `drawn` gives the picture at a size and
 * a quality; the first that fits is kept, at the rule's size and else once more smaller. Throws when none fits. */
export function fitOrderPhoto(
  width: number,
  height: number,
  drawn: (size: { width: number; height: number }) => (quality: number) => string,
): string {
  for (const part of [1, ORDER_PHOTO_AGAIN]) {
    const at = drawn(orderPhotoSize(width, height, part));
    for (const quality of ORDER_PHOTO_QUALITIES) {
      const photo = at(quality);
      if (orderPhotoIsValid(photo)) return photo;
    }
  }
  throw new Error('the picture stays larger than a photo of an order may be');
}

/* v8 ignore start -- untested: they draw on a canvas, which jsdom does not have, and the walks page and the page's tests put a stand-in for them; the walk's browser and the human's phone hold them */
/**
 * The middle square of a picture, made `PHOTO_SIDE` pixels wide and kept as a JPEG within the
 * photo's limit. Throws when the file is no picture the browser reads, or stays too large at the
 * lowest quality.
 */
export async function shrinkToPhoto(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIDE;
  canvas.height = PHOTO_SIDE;
  const context = canvas.getContext('2d');
  context?.drawImage(
    picture,
    (picture.width - side) / 2,
    (picture.height - side) / 2,
    side,
    side,
    0,
    0,
    PHOTO_SIDE,
    PHOTO_SIDE,
  );
  for (const quality of QUALITIES) {
    const photo = canvas.toDataURL('image/jpeg', quality);
    if (photoIsValid(photo)) return photo;
  }
  throw new Error('the picture stays larger than a photo may be');
}

/**
 * A delivery's photo: the whole picture, upright by its own orientation (a file's) or as the camera's frame is,
 * at most `PROOF_SIDE` pixels on its long side, with the stamp written in a band beneath it (the note and the driver, the
 * place, the date and time: near-black, white text, its size the picture's width ÷ 26, nothing of the scene covered),
 * kept as a JPEG at the first quality that holds it within the proof's limit. A frame is drawn before anything is
 * awaited, so the camera may be stopped as soon as this is called; the stamp's lines are waited for after. Throws when
 * the file is no picture the browser reads, or stays too large at the lowest quality.
 */
export async function shrinkToProof(picture: Picture, stamp?: Promise<Stamp>): Promise<string> {
  const source: ImageBitmap | HTMLVideoElement =
    picture instanceof File
      ? await createImageBitmap(picture, { imageOrientation: 'from-image' })
      : (picture as HTMLVideoElement);
  const width = 'videoWidth' in source ? source.videoWidth : source.width;
  const height = 'videoHeight' in source ? source.videoHeight : source.height;
  if (width === 0 || height === 0) throw new Error('the camera has given no picture yet');
  const scale = Math.min(1, PROOF_SIDE / Math.max(width, height));
  const frame = document.createElement('canvas');
  frame.width = Math.round(width * scale);
  frame.height = Math.round(height * scale);
  frame.getContext('2d')?.drawImage(source, 0, 0, frame.width, frame.height);
  const canvas = stamp ? bandBeneath(frame, await stamp) : frame;
  for (const quality of PROOF_QUALITIES) {
    const photo = canvas.toDataURL('image/jpeg', quality);
    if (proofIsValid(photo)) return photo;
  }
  throw new Error('the picture stays larger than a delivery’s photo may be');
}

/** A screenshot or a photo of a list, upright by its own orientation, made small enough to send and large enough to
 * read. Throws when the file is no picture the browser reads. */
export async function shrinkToOrderPhoto(file: File): Promise<string> {
  const source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  return fitOrderPhoto(source.width, source.height, ({ width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    // a transparent picture would turn black as a JPEG
    context.fillStyle = 'white';
    context.fillRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);
    return (quality) => canvas.toDataURL('image/jpeg', quality);
  });
}

/** The frame with its stamp's band added beneath it. */
function bandBeneath(frame: HTMLCanvasElement, stamp: Stamp): HTMLCanvasElement {
  const size = frame.width / 26;
  const pad = size * 0.6;
  const line = size * 1.3;
  const small = size * 0.7;
  const family = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = `${size}px ${family}`;
  const room = frame.width - 2 * pad;
  const place = wrapLines(stamp.place, (text) => measure.measureText(text).width <= room, 2);
  const rows = 1 + place.length + 1;
  const band = Math.ceil(pad * 2 + rows * line + (stamp.credit === null ? 0 : small * 1.3));
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height + band;
  const context = canvas.getContext('2d')!;
  context.drawImage(frame, 0, 0);
  context.fillStyle = STAMP_BAND.ground;
  context.fillRect(0, frame.height, canvas.width, band);
  context.fillStyle = STAMP_BAND.ink;
  context.textBaseline = 'top';
  let y = frame.height + pad + (line - size) / 2;
  context.font = `bold ${size}px ${family}`;
  context.fillText(stamp.head, pad, y, room);
  context.font = `${size}px ${family}`;
  for (const text of [...place, stamp.time]) {
    y += line;
    context.fillText(text, pad, y, room);
  }
  if (stamp.credit !== null) {
    context.font = `${small}px ${family}`;
    context.textAlign = 'right';
    context.fillText(stamp.credit, canvas.width - pad, y + line, room);
  }
  return canvas;
}

/** The back camera, no sound: the browser asks the driver; its refusal or lack is the camera view's to say. */
export const openCamera: Camera = async () => {
  if (!navigator.mediaDevices) throw new DOMException('no camera here', 'NotFoundError');
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' } },
    audio: false,
  });
  return feedOf(stream);
};

/** One high-accuracy read, within 10 seconds, taking a fix up to 30 seconds old; never followed and never failing. */
export const readPlace: PlaceReader = () =>
  new Promise((resolve) => {
    // a page that is not secure (a phone on the Mac's plain-http address) has no geolocation: none, never refused
    if (!window.isSecureContext || !navigator.geolocation)
      return resolve({ missing: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(placeOf(position, Date.now())),
      (error) => resolve({ missing: missingOf(error.code) }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  });
/* v8 ignore stop */
