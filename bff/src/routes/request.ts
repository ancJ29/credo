import {
  CLIENT_HEADER,
  daySchema,
  DEVICE_HEADER,
  deviceIdSchema,
  type Employee,
  type FiledKind,
  filedIdSchema,
  idSchema,
  pictureIsValid,
  pictureKindSchema,
  type PictureKind,
  savePictureRequestSchema,
  type PermissionId,
  type StoredUser,
  type UserView,
} from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { HttpError, parse } from '../errors';
import type { readSetup } from '../records/staff-records';

type SetupRead = Awaited<ReturnType<typeof readSetup>>;

/** Who is calling, with the setup the check read when it had to (never for the root). */
export type Who = {
  /** The person's name, or the root's sign-in name. */
  name: string;
  root: boolean;
  permissions: Record<PermissionId, boolean>;
  /** The person's id; none for the root. */
  employeeId?: string | null;
  /** The person's department's id, none for a person in none: a step's list may name it. Not sent to the page. */
  department?: string | null;
  /** The person's code, set where the sign-in check has the person in hand; none for a root with no person. */
  code?: string | null;
  /** True only for a person whose record holds `signedIn: false`: the sign-in that ends here is their first. */
  neverSignedIn?: true;
  setup?: SetupRead;
};

/** What a caller has read already of who signs in, so that it is not read again. */
export type Handed = { person?: Employee | null; setup?: SetupRead };

/** Who is calling, with what the routes over one's own sign-in read of the session. */
export type SignedIn = Who & {
  employeeId: string | null;
  /** Whose sign-in record it is: the person's id, or `ROOT_NAME`. */
  signInName: string;
  /** The sign-in record as the check read it, with its tag: what a new one is written over. */
  signIn: { user: StoredUser; tag: string | null };
  issuedAt: number;
  /** The id of the passkey that signed the session in, none for any other way. */
  passkey: string | null;
};

export type Deps = {
  now: () => number;
};

/** A route's path parameters as the URL carries them, unchecked: each is a string. */
export const paramsOf = (request: FastifyRequest) => request.params as Record<string, string>;

/** A route's `:id` that is no id names no record. */
export function idOf(request: FastifyRequest) {
  const id = idSchema.safeParse(paramsOf(request).id);
  if (!id.success) throw new HttpError(404, 'Not found');
  return id.data;
}

/** A route's `:day` that is no real day names no record. */
export function dayOf(request: FastifyRequest) {
  const { day } = paramsOf(request);
  if (!daySchema.safeParse(day).success) throw new HttpError(404, 'Not found');
  return day;
}

/** A route's `:id` that is no id of this filed kind (a delivery's, or a malformed one) names no record of it. */
export function filedIdOf(request: FastifyRequest, kind: FiledKind) {
  const id = filedIdSchema(kind).safeParse(paramsOf(request).id);
  if (!id.success) throw new HttpError(404, 'Not found');
  return id.data;
}

/** The company's code as the app sent it: the company step of the route's guard has checked it names a company. */
export const codeOf = (request: FastifyRequest) => request.headers[CLIENT_HEADER] as string;

/** The device a call names, a 400 where it names none. */
export function deviceOf(request: FastifyRequest) {
  const device = deviceIdSchema.safeParse(request.headers[DEVICE_HEADER]);
  if (!device.success) throw new HttpError(400, 'Bad request', { details: DEVICE_HEADER });
  return device.data;
}

/** The answer for a person's own view: no more than the app shows. */
export const userViewOf = ({ name, root, permissions, employeeId }: Who): UserView => ({
  name,
  root,
  permissions,
  ...(employeeId ? { person: employeeId } : {}),
});

/** A picture's kind from the URL, or a 404 where it is none of them. */
export function pictureKindOf(kindParam: string | undefined): PictureKind {
  const kind = pictureKindSchema.safeParse(kindParam);
  if (!kind.success) throw new HttpError(404, 'Not found');
  return kind.data;
}

/** A picture's save body under its schema (400), and the picture's own check: an icon is a PNG of its
 * kind's side, the phone-app icon with its smaller size beside it, and a size beside a removal is
 * refused (400). */
export function pictureBodyOf(kind: PictureKind, raw: unknown) {
  const body = parse(savePictureRequestSchema, raw);
  if (
    body.picture === null
      ? body.small !== undefined
      : !pictureIsValid(kind, body.picture, body.small)
  )
    throw new HttpError(400, 'Bad request');
  return body;
}
