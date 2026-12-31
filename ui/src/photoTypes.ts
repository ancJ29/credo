import type { Language, PhotoPlace, PlaceMissing } from '@credo/shared';

/** The camera view's frame as the page and the shrink read it: the video element, by its size alone, so that a page that only
 * passes it on needs no browser types. */
type Frame = { readonly videoWidth: number; readonly videoHeight: number };

/** A picture to make small: a file chosen, or the camera view's frame. */
export type Picture = File | Frame;

/** The video element a feed puts its picture in. */
type VideoSink = Frame & { srcObject: unknown; play: () => Promise<void> };

/** What a camera view shows: the live picture put in a video element and stopped, or (where a page has no
 * camera of its own, as the gallery and the walks page) a still picture drawn in its place. */
export type CameraFeed = {
  show: (video: VideoSink) => void;
  stop: () => void;
  still?: string;
};
/** The page's way to the camera: opens one, or fails with the browser's own error. */
export type Camera = () => Promise<CameraFeed>;

/** Where the phone was, or why not: what one read of the place gives. */
export type PlaceReading = { place: PhotoPlace } | { missing: PlaceMissing };
/** The page's way to the place: one read, which never fails. */
export type PlaceReader = () => Promise<PlaceReading>;

/** The place of a fix in words (a street, a ward, a city) in a language, or none where a lookup gave nothing; the page's
 * lookup never fails. */
export type PlaceWords = (
  place: Pick<PhotoPlace, 'lat' | 'lng'>,
  language: Language,
) => Promise<string | null>;

/** What is written on a delivery's photo, line by line: the note and the driver, the place, the date and time by the
 * phone's clock, and the credit where the place's words came from OpenStreetMap. */
export type Stamp = { head: string; place: string; time: string; credit: string | null };
