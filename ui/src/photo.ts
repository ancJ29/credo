import {
  photoIsValid,
  photoPlaceSchema,
  PHOTO_SIDE,
  type PlaceMissing,
  proofIsValid,
  PROOF_SIDE,
} from '@credo/shared';
import type { Camera, CameraFeed, Picture, PlaceReader, PlaceReading } from './photoTypes';

/** JPEG qualities tried in turn, the first that keeps the picture within the photo's limit wins. */
const QUALITIES = [0.85, 0.7, 0.55, 0.4, 0.25];
/** The qualities a delivery's photo is tried at, from the best down to the lowest that is still a picture. */
const PROOF_QUALITIES = [0.8, 0.7, 0.6, 0.5, 0.4];

/** How long a shot waits for a fix that has not come, past the shutter. */
export const PLACE_WAIT_MS = 3000;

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
 * at most `PROOF_SIDE` pixels on its long side and kept as a JPEG at the first quality that holds it within the
 * proof's limit. A frame is drawn before anything is awaited, so the camera may be stopped as soon as this is
 * called. Throws when the file is no picture the browser reads, or stays too large at the lowest quality.
 */
export async function shrinkToProof(picture: Picture): Promise<string> {
  const source: ImageBitmap | HTMLVideoElement =
    picture instanceof File
      ? await createImageBitmap(picture, { imageOrientation: 'from-image' })
      : (picture as HTMLVideoElement);
  const width = 'videoWidth' in source ? source.videoWidth : source.width;
  const height = 'videoHeight' in source ? source.videoHeight : source.height;
  if (width === 0 || height === 0) throw new Error('the camera has given no picture yet');
  const scale = Math.min(1, PROOF_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const quality of PROOF_QUALITIES) {
    const photo = canvas.toDataURL('image/jpeg', quality);
    if (proofIsValid(photo)) return photo;
  }
  throw new Error('the picture stays larger than a delivery’s photo may be');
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
    if (!navigator.geolocation) return resolve({ missing: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(placeOf(position, Date.now())),
      (error) => resolve({ missing: missingOf(error.code) }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  });
/* v8 ignore stop */
