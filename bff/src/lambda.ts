import { createCStorageClient, TUNNEL_TYPE } from '@credo/shared';
import awsLambdaFastify from '@fastify/aws-lambda';
import { readLambdaEnv } from './env';
import { type BffOptions, buildBff } from './server';
import { runWatch, type WatchDeps, type WatchEvent, type WatchResult } from './watch';

/** What a test hands the watch in place of the network, the clock and the log. */
export type LambdaOptions = BffOptions & {
  watch?: Partial<Pick<WatchDeps, 'fetch' | 'now' | 'log' | 'budgetMs'>>;
};

/** The BFF as API Gateway's HTTP API calls it (payload 2.0): the app `startBff` listens with,
 * handed events instead of sockets. Built once per cold start, so the environment is read, and
 * refused by name, before the first event. An event carrying `watch` (the scheduler's, every ten
 * minutes) is the watch's (`watch.ts`); every other event is a call. */
export function createLambdaHandler(
  env: Record<string, string | undefined>,
  options: LambdaOptions = {},
) {
  const config = readLambdaEnv(env);
  const proxy = awsLambdaFastify(buildBff(config, options), {
    // The adapter sends a body as text unless its type is listed binary, which turns a picture's
    // bytes to text on Lambda and in no local check. The BFF compresses no plain answer, so of those an
    // image is the one case. The tunnel's sealed answer is bytes too, and crosses as base64.
    enforceBase64: (response) => {
      const type = String(response.headers['content-type']);
      return type.startsWith('image/') || type.startsWith(TUNNEL_TYPE);
    },
  });
  const storage = createCStorageClient({
    baseUrl: config.C_STORAGE_URL,
    internalAccessKey: config.INTERNAL_ACCESS_KEY,
    serviceCode: config.SERVICE_CODE,
    accessKey: config.SERVICE_ACCESS_KEY,
  });
  const accessKeyId = env['AWS_ACCESS_KEY_ID'];
  const secretAccessKey = env['AWS_SECRET_ACCESS_KEY'];
  const region = env['AWS_REGION'];
  const deps: WatchDeps = {
    status: () => storage.status(),
    keys:
      accessKeyId && secretAccessKey && region
        ? { accessKeyId, secretAccessKey, sessionToken: env['AWS_SESSION_TOKEN'], region }
        : null,
    fetch: (url, init) => fetch(url, init),
    now: Date.now,
    log: (line) => process.stdout.write(`${JSON.stringify(line)}\n`),
    ...options.watch,
  };
  type Event = Parameters<typeof proxy>[0];
  type Context = Parameters<typeof proxy>[1];
  type Answer = Awaited<ReturnType<typeof proxy>>;
  function handler(event: WatchEvent, context: Context): Promise<WatchResult>;
  function handler(event: Event, context: Context): Promise<Answer>;
  function handler(event: Event, context: Context): Promise<WatchResult | Answer> {
    return typeof event === 'object' && event !== null && 'watch' in event
      ? runWatch(event, deps)
      : proxy(event, context);
  }
  return handler;
}
