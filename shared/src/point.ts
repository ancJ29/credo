import { z } from 'zod';

/** The most letters of an address. */
export const ADDRESS_MAX = 500;

/** Whether two addresses are the same place: trimmed, runs of spaces as one, letter case ignored; the map link is not compared. */
export const samePlace = (a: { address: string }, b: { address: string }) => {
  const norm = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();
  return norm(a.address) === norm(b.address);
};

/** A point on the map, in degrees. */
export const pointSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type Point = z.infer<typeof pointSchema>;

/** The Earth's mean radius, in metres. */
const EARTH_M = 6_371_000;

/** How far two points are apart, in metres, over the distances of a town (the ground taken as flat). */
export const metresBetween = (a: Point, b: Point) => {
  const radians = Math.PI / 180;
  return (
    EARTH_M *
    radians *
    Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(((a.lat + b.lat) / 2) * radians))
  );
};

/** A point beside an address in an object of typed fields: `lat` and `lng`, both or neither (`bothOrNeither`). */
export const pointFields = {
  lat: pointSchema.shape.lat.optional(),
  lng: pointSchema.shape.lng.optional(),
};
/** The rule over `pointFields`. */
export const bothOrNeither = ({ lat, lng }: { lat?: unknown; lng?: unknown }) =>
  (lat === undefined) === (lng === undefined);
export const POINT_RULE = { path: ['lat'], error: 'a latitude and a longitude, both or neither' };

/** The point held beside an address (`extra.lat`, `extra.lng`), none where either is missing or out of range. */
export const pointOf = (held: { lat?: unknown; lng?: unknown }): Point | undefined => {
  const read = pointSchema.safeParse({ lat: held.lat, lng: held.lng });
  return read.success ? read.data : undefined;
};

/** A point as a form holds it: with the address it was confirmed for. */
export type Pin = Point & { address: string };

/** The point of a form's pin for the address now typed: only while that is the place it was confirmed for, else none.
 * A form of a company that pins nothing stores through it, so a changed address drops its point (`savedPoint`, the app's
 * `pin.ts`); where the company pins, the place chosen stands whatever the address says. */
export const pinnedAt = (pin: Pin | undefined, address: string): Point | undefined =>
  pin && samePlace(pin, { address }) ? pointOf(pin) : undefined;
