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
 * Every form stores through it, so a changed address drops its point and the old text typed back finds it again. */
export const pinnedAt = (pin: Pin | undefined, address: string): Point | undefined =>
  pin && samePlace(pin, { address }) ? pointOf(pin) : undefined;
