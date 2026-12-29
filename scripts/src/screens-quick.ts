import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { FRONT_DOOR_HEADER, ROUTES } from '@credo/shared';
import { type Channel, channelOf, type Check } from './screens';

/** The two names the quick check's browser is told are the front: the screens' and the server's, one
 * word under one domain, so the server counts the screens' as one of its environment's own names. */
export const SITE_HOST = 'review.test';
export const SERVER_HOST = 'operator.test';

/** The older server's environment is not an address of its own: the check's front stands for it. */
export const APP_ORIGIN = `https://${SERVER_HOST}`;

/** What a server that judges no address answers to the browser's question: said in these words. */
export const OLD_SERVER =
  'the environment runs a server from before the allowed addresses: deploy it first';

/** Which check a push of the channel takes: the line's own where it is `quick` and the server's
 * environment is known and its branch is on GitHub, else `look`, said in one line. */
export async function planOf(
  { name, env, check }: Pick<Channel, 'name' | 'env' | 'check'>,
  onGitHub: (env: string) => Promise<boolean>,
): Promise<{ check: Check; env: string; said: string }> {
  const look = (why: string) => ({ check: 'look' as const, env: '', said: `check: look (${why})` });
  if (check !== 'quick') return look(`the channel ${name} takes it`);
  if (env === null) return look(`the channel ${name} names no environment`);
  if (!(await onGitHub(env))) return look(`deploy/${env} is not on GitHub`);
  return { check, env, said: `check: quick, against the server of deploy/${env}` };
}

/** `screens-quick plan <channel> <ops/screens-channels>`: the check and its environment, for the
 * workflow's next steps. */
export async function planCommand(
  [name, list, ...extra]: string[],
  io: {
    out: (line: string) => void;
    outputs: (lines: string) => Promise<void>;
    onGitHub: (env: string) => Promise<boolean>;
  },
) {
  try {
    if (!name || !list || extra.length > 0)
      throw new Error('usage: screens-quick plan <channel> <ops/screens-channels>');
    const plan = await planOf(channelOf(await readFile(list, 'utf8'), name), io.onGitHub);
    await io.outputs(`check=${plan.check}\nenv=${plan.env}\n`);
    io.out(plan.said);
    return 0;
  } catch (error) {
    io.out(`error: ${(error as Error).message}`);
    return 1;
  }
}

/** The paths Netlify's `_redirects` passes on to the server: each rule `<path>/* <server>… 200`. */
export function passedOn(redirects: string) {
  return redirects
    .split('\n')
    .map((line) => line.split(' '))
    .filter(([from, to]) => from?.endsWith('/*') && to?.startsWith('https://'))
    .map(([from]) => from.slice(0, -1));
}

/** The address a browser asks before its first call, as Chrome sends the question. */
export const questionOf = (bffUrl: string, doorKey: string) => ({
  url: `${bffUrl}${ROUTES.request}`,
  init: {
    method: 'OPTIONS',
    headers: {
      origin: `https://${SITE_HOST}`,
      'access-control-request-method': 'POST',
      [FRONT_DOOR_HEADER]: doorKey,
    },
  },
});

/** Told from the answer to that question, never from a commit: the message where the server gives the
 * screens' address no permission, null where it does. */
export const refusalOf = (answer: Pick<Response, 'headers'>) =>
  answer.headers.get('access-control-allow-origin') === `https://${SITE_HOST}` ? null : OLD_SERVER;

/** The variables the older server is started with: those its Lambda reads, so it judges callers as
 * a deployed one does. The named bucket is never read: the screens' name is one of its own. */
export function serverEnvironment(
  activity: {
    audit: { url: string; key: string };
    storage: { baseUrl: string; internalAccessKey: string; serviceCode: string; accessKey: string };
  },
  doorKey: string,
) {
  return {
    C_STORAGE_URL: activity.storage.baseUrl,
    INTERNAL_ACCESS_KEY: activity.storage.internalAccessKey,
    SERVICE_CODE: activity.storage.serviceCode,
    SERVICE_ACCESS_KEY: activity.storage.accessKey,
    AUDIT_URL: activity.audit.url,
    AUDIT_KEY: activity.audit.key,
    APP_ORIGIN,
    FRONT_DOOR_KEYS: doorKey,
    BODY_ENCODING: 'on',
    ENV_NAME: 'local',
    ORIGINS_BUCKET: 'quick-check',
  };
}

const TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** Headers each hop sets for itself; the body is read whole and decoded, so its own go too. */
const HOP = ['host', 'connection', 'content-length', 'transfer-encoding', 'content-encoding'];

/**
 * The front of the quick check, told apart by the name a call asks: the server's name passes `/api/`
 * to the older server, with the door's key, and hands its answer back whole, the permission headers
 * among them; the screens' name serves the prepared folder as Netlify would, its `_redirects`
 * included. It intercepts nothing, so the browser asks its own question before a call.
 */
export function frontHandler({
  folder,
  passed,
  bffUrl,
  doorKey,
}: {
  folder: string;
  passed: string[];
  bffUrl: string;
  doorKey: string;
}) {
  const root = resolve(folder);
  async function pass(request: IncomingMessage, response: ServerResponse) {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const headers = Object.entries(request.headers).flatMap(([name, value]) =>
      HOP.includes(name) || typeof value !== 'string' ? [] : [[name, value] as [string, string]],
    );
    headers.push([FRONT_DOOR_HEADER, doorKey]);
    const writes = request.method !== 'GET' && request.method !== 'HEAD';
    const answer = await fetch(`${bffUrl}${request.url}`, {
      method: request.method as string,
      headers,
      body: writes && chunks.length > 0 ? new Uint8Array(Buffer.concat(chunks)) : null,
    });
    const back = Object.fromEntries([...answer.headers].filter(([name]) => !HOP.includes(name)));
    response.writeHead(answer.status, back);
    response.end(Buffer.from(await answer.arrayBuffer()));
  }
  async function file(path: string, response: ServerResponse) {
    // A path with no extension is the page's own route.
    const wanted = resolve(root, `.${extname(path) ? path : '/index.html'}`);
    if (!wanted.startsWith(root + sep)) {
      response.writeHead(404);
      return response.end();
    }
    // A missing file is the page too, as `_redirects` answers it (Chrome asks for `/favicon.ico` by
    // itself). A missing script stays red: Chrome refuses to run the page as a module.
    const found = await readFile(wanted).catch(() => null);
    const served = found ? wanted : resolve(root, 'index.html');
    response.writeHead(200, { 'content-type': TYPES[extname(served)] ?? 'text/plain' });
    return response.end(found ?? (await readFile(served)));
  }
  return (request: IncomingMessage, response: ServerResponse) => {
    const path = (request.url as string).split('?')[0];
    const host = request.headers.host;
    const toServer =
      (host === SERVER_HOST && path.startsWith('/api/')) ||
      (host === SITE_HOST && passed.some((prefix) => path.startsWith(prefix)));
    const answered = toServer
      ? pass(request, response)
      : host === SITE_HOST
        ? file(path, response)
        : Promise.resolve(response.writeHead(404).end());
    void answered.catch(() => response.writeHead(502).end());
  };
}
