import { bodyEncodingSchema, boxNameSchema, envNameSchema, HOME_BOX } from '@credo/shared';
import { z } from 'zod';
import { plainKeyFrom } from './calling/plain-key';

/** The boxes beyond the home box, as JSON: each box by name with its address, internal key and
 * service key. Absent, there is the home box alone. A malformed value is refused naming the
 * variable and never its text, which holds keys. */
const boxesSchema = z.record(
  boxNameSchema.refine((name) => name !== HOME_BOX),
  z.strictObject({
    url: z.url(),
    internalKey: z.string().min(1),
    serviceKey: z.string().min(1),
  }),
);
export type StorageBoxes = z.infer<typeof boxesSchema>;

/** What the BFF needs to reach c-storage, whether a listener or a Lambda runs it. */
const storageShape = {
  C_STORAGE_URL: z.url(),
  /** c-storage's `x-internal-access-key`, the stack's. */
  INTERNAL_ACCESS_KEY: z.string().min(1),
  /** The one service this BFF is, which is the tenant. */
  SERVICE_CODE: z.string().min(1),
  SERVICE_ACCESS_KEY: z.string().min(1),
  STORAGE_BOXES: z
    .string()
    .optional()
    .transform((raw, context) => {
      if (raw === undefined) return undefined;
      let json: unknown = null;
      try {
        json = JSON.parse(raw);
      } catch {
        // `json` stays null, which the boxes' schema refuses.
      }
      const read = boxesSchema.safeParse(json);
      if (read.success) return read.data;
      context.addIssue({ code: 'custom', message: 'not the boxes' });
      return z.NEVER;
    }),
};

/** The address the operator opens, which every passkey ceremony is checked against: an origin with
 * no path, `https`, or `localhost` for the local stack. */
const originShape = {
  APP_ORIGIN: z.string().refine((value) => {
    const url = URL.parse(value);
    return url?.origin === value && (url.protocol === 'https:' || url.hostname === 'localhost');
  }),
};
/** The keys the front door sends as `FRONT_DOOR_HEADER`: one, or two while a key is replaced. A
 * call without one of them is refused before anything is read. */
const frontDoorShape = {
  FRONT_DOOR_KEYS: z.string().regex(/^[^,\s]+(,[^,\s]+)?$/),
};
/** The audit service's keyed address and its key. Both or neither: without them the BFF saves a
 * change and logs that the log is not configured, so a release that lacks them keeps working. */
const auditShape = {
  AUDIT_URL: z.url().optional(),
  AUDIT_KEY: z.string().min(1).optional(),
};
/** One without the other is a half-set configuration, named by the one that is missing. */
const auditTogether = (env: { AUDIT_URL?: string | undefined; AUDIT_KEY?: string | undefined }) =>
  (env.AUDIT_URL === undefined) === (env.AUDIT_KEY === undefined);
const auditPair = { message: 'AUDIT_URL and AUDIT_KEY come together', path: ['AUDIT_KEY'] };

/** The photo store's address (the bucket, by path, at the S3 endpoint) and its key. All three or
 * none: without them a photo address is refused with a 503 and every other route runs. */
const photoStoreShape = {
  PHOTO_STORE_URL: z.url().optional(),
  PHOTO_STORE_KEY_ID: z.string().min(1).optional(),
  PHOTO_STORE_KEY_SECRET: z.string().min(1).optional(),
};
const photoStoreTogether = (env: Partial<Record<keyof typeof photoStoreShape, string>>) =>
  new Set(
    Object.keys(photoStoreShape).map(
      (name) => env[name as keyof typeof photoStoreShape] === undefined,
    ),
  ).size === 1;
const photoStorePair = {
  message: 'PHOTO_STORE_URL, PHOTO_STORE_KEY_ID and PHOTO_STORE_KEY_SECRET come together',
  path: ['PHOTO_STORE_URL'],
};

/** The bucket that holds the addresses whose pages may call (`origins.ts`), and the role's own keys that
 * read it, which Lambda puts in the environment. No bucket, nothing is judged: a laptop, a walk, an
 * environment whose stack has none yet. */
const originsShape = {
  ORIGINS_BUCKET: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_SESSION_TOKEN: z.string().optional(),
  AWS_REGION: z.string().optional(),
};

/** Whether every call to the BFF is one sealed `POST` (`on`) or names its own path (`off`). A
 * listener (a laptop, a test, a walk) defaults to `off`; the Lambda is refused without it named,
 * so a deploy cannot go plain by omission. */
const encodingShape = { BODY_ENCODING: bodyEncodingSchema.default('off') };

/** The environment's name as `ops/app.sh <env>` gives it (`ridge`): the first part of every photo's key. A
 * listener (a laptop, a test, a walk) defaults to `local`; the Lambda is refused without it, so a deploy
 * cannot file photos under a made-up name by omission. */
const envNameShape = { ENV_NAME: envNameSchema.default('local') };

const instant = z.iso
  .datetime()
  .optional()
  .transform((value) => (value === undefined ? undefined : Date.parse(value)));

/** The one instant the sign-up route stamps a company with, instead of the clock: a local stack's
 * (a walk's) setting, so a picture of an approved company shows the same day on every run. And
 * `TODAY_FIXED_TIME`, its own name for the day the orders, deliveries, closes and stock read. Only a
 * listener reads them; the Lambda's environment refuses both by name (`readLambdaEnv`). */
const fixedTimeShape = { SIGN_UP_FIXED_TIME: instant, TODAY_FIXED_TIME: instant };

const envSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535),
    HOST: z.string().min(1).default('127.0.0.1'),
    ...storageShape,
    ...originShape,
    ...frontDoorShape,
    ...auditShape,
    ...photoStoreShape,
    ...encodingShape,
    ...envNameShape,
    ...fixedTimeShape,
  })
  .refine(auditTogether, auditPair)
  .refine(photoStoreTogether, photoStorePair);

/** The variables the BFF reads, and so the only ones it is given. */
export const BFF_ENV_KEYS = Object.keys(envSchema.shape);

export type StorageEnv = z.infer<z.ZodObject<typeof storageShape>>;
export type BffEnv = StorageEnv &
  z.infer<z.ZodObject<typeof originShape>> &
  z.infer<z.ZodObject<typeof frontDoorShape>> &
  z.infer<z.ZodObject<typeof auditShape>> &
  z.infer<z.ZodObject<typeof photoStoreShape>> &
  z.infer<z.ZodObject<typeof encodingShape>> &
  z.infer<z.ZodObject<typeof envNameShape>> &
  Partial<z.infer<z.ZodObject<typeof originsShape>>> &
  Partial<z.infer<z.ZodObject<typeof fixedTimeShape>>>;

function failure(error: z.ZodError): never {
  const names = [...new Set(error.issues.map((issue) => issue.path.join('.')))];
  throw new Error(`invalid environment: ${names.join(', ')}`);
}

/** The BFF's configuration from its environment. It never holds c-storage's super-admin key: that
 * key registers the service at stack start and is the stack's alone. An error names the variables
 * at fault and never a value, which may be a key. */
export function readEnv(env: Record<string, string | undefined>) {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) return failure(parsed.error);
  return parsed.data;
}

/** The Lambda's environment: the same four c-storage variables, the audit pair and the photo store's three if set, the app's address, the front door's keys, the body encoding and the environment's name named (never defaulted) and no
 * listener, since API Gateway is the listener. Errors as `readEnv` does. */
export function readLambdaEnv(env: Record<string, string | undefined>): BffEnv {
  // A held day is a local stack's: a deployment that carries it does not start.
  for (const name of ['SIGN_UP_FIXED_TIME', 'TODAY_FIXED_TIME'])
    if (env[name] !== undefined) throw new Error(`invalid environment: ${name}`);
  const parsed = z
    .object({
      ...storageShape,
      ...originShape,
      ...frontDoorShape,
      ...auditShape,
      ...photoStoreShape,
      ...originsShape,
      BODY_ENCODING: bodyEncodingSchema,
      ENV_NAME: envNameSchema,
    })
    .refine(auditTogether, auditPair)
    .refine(photoStoreTogether, photoStorePair)
    .safeParse(env);
  if (!parsed.success) return failure(parsed.error);
  return parsed.data;
}

/** The four c-storage variables alone: what the ops scripts reach c-storage with, through a
 * tunnel, with no app to serve. */
export function readStorageEnv(env: Record<string, string | undefined>): StorageEnv {
  const parsed = z.object(storageShape).safeParse(env);
  if (!parsed.success) return failure(parsed.error);
  return parsed.data;
}

/** The plain key of an environment, worked out from its internal key alone, for the two commands that
 * show it. Refused by name where the internal key is absent or empty; the key is never in the text. */
export function readPlainKey(env: Record<string, string | undefined>) {
  const parsed = z.object({ INTERNAL_ACCESS_KEY: storageShape.INTERNAL_ACCESS_KEY }).safeParse(env);
  if (!parsed.success) return failure(parsed.error);
  return plainKeyFrom(parsed.data.INTERNAL_ACCESS_KEY) as string;
}

/** The app's address alone, for the one ops command that shows a link. */
export function readAppOrigin(env: Record<string, string | undefined>) {
  const parsed = z.object(originShape).safeParse(env);
  if (!parsed.success) return failure(parsed.error);
  return parsed.data.APP_ORIGIN;
}
