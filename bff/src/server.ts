import { createHash } from 'node:crypto';
import { createActivityClient, createCStorageClient, FRONT_DOOR_HEADER } from '@credo/shared';
import { photoStoreOf } from './photo-store';
import { type AppDeps, buildApp } from './app';
import { plainKeyFrom } from './calling/plain-key';
import { BUILD } from './build';
import { constantTimeEqual } from './calling/constant-time';
import { createDeadline, type DeadlineOptions } from './deadline';
import { type BffEnv, readEnv } from './env';
import { judgeOrigins, listedOrigins } from './origins';

const digest = (value: string) => createHash('sha256').update(value).digest();

export type BffOptions = {
  now?: () => number;
  logger?: AppDeps['logger'];
  /** How each call's budget is made; a test hands a short one. */
  deadline?: DeadlineOptions;
};

/** A clock that stands at the instant a local stack holds, or `now` where it holds none. */
export function clockHeldAt(held: number | undefined, now: () => number) {
  return held === undefined ? now : () => held;
}

/** The BFF's app on its c-storage: the one build a listener and a Lambda share. */
export function buildBff(
  config: BffEnv,
  { now = Date.now, logger = true, deadline: budget }: BffOptions = {},
) {
  const deadline = createDeadline(budget);
  const storage = createCStorageClient({
    baseUrl: config.C_STORAGE_URL,
    internalAccessKey: config.INTERNAL_ACCESS_KEY,
    serviceCode: config.SERVICE_CODE,
    accessKey: config.SERVICE_ACCESS_KEY,
    fetch: deadline.fetch,
  });
  const boxes = Object.fromEntries(
    Object.entries(config.STORAGE_BOXES ?? {}).map(([name, box]) => [
      name,
      createCStorageClient({
        baseUrl: box.url,
        internalAccessKey: box.internalKey,
        serviceCode: config.SERVICE_CODE,
        accessKey: box.serviceKey,
        fetch: deadline.fetch,
      }),
    ]),
  );
  const activity =
    config.AUDIT_URL === undefined
      ? null
      : // The environment is read with the pair together, so a URL has its key.
        createActivityClient({
          baseUrl: config.AUDIT_URL,
          key: config.AUDIT_KEY as string,
          fetch: deadline.fetch,
        });
  const photoStore = photoStoreOf(config);
  const app = buildApp({
    storage,
    boxes,
    activity,
    photoStore,
    now,
    signUpNow: clockHeldAt(config.SIGN_UP_FIXED_TIME, now),
    today: clockHeldAt(config.TODAY_FIXED_TIME, now),
    origin: config.APP_ORIGIN,
    serviceKey: config.SERVICE_ACCESS_KEY,
    logger,
    build: BUILD,
    bodyEncoding: config.BODY_ENCODING,
    envName: config.ENV_NAME,
    plainKey: plainKeyFrom(config.INTERNAL_ACCESS_KEY),
    deadline,
  });
  // The first hook, on every route and on the not-found handler: a call the front door did not
  // pass on is refused before a company is looked up. Digests are compared, so the keys' lengths
  // and bytes are not told by timing, and nothing of the call is logged by this hook.
  const doorKeys = config.FRONT_DOOR_KEYS.split(',').map(digest);
  app.addHook('onRequest', async (request, reply) => {
    const sent = request.headers[FRONT_DOOR_HEADER];
    const sentDigest = digest(typeof sent === 'string' ? sent : '');
    // Every key is compared, so the time does not tell which one matched.
    const matches = doorKeys.map((key) => constantTimeEqual(key, sentDigest));
    if (!matches.includes(true)) return reply.code(403).send({ error: 'Forbidden' });
    return undefined;
  });
  // After the door, so that a call the door refuses makes no read of the list.
  if (config.ORIGINS_BUCKET) {
    const listed = listedOrigins({
      bucket: config.ORIGINS_BUCKET,
      keys: {
        accessKeyId: config.AWS_ACCESS_KEY_ID,
        secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
        sessionToken: config.AWS_SESSION_TOKEN,
        region: config.AWS_REGION,
      },
      fetch: deadline.fetch,
      now,
    });
    judgeOrigins(app, { appOrigin: config.APP_ORIGIN, listed });
  }
  return app;
}

/** The BFF as a process runs it: the environment to the app, the app to a listener. The Lambda
 * entry, `lambda.ts`, takes the same app to API Gateway instead. */
export async function startBff(env: Record<string, string | undefined>, options: BffOptions = {}) {
  const config = readEnv(env);
  const app = buildBff(config, options);
  await app.listen({ port: config.PORT, host: config.HOST });
  return app;
}
