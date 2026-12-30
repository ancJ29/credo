import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { FRONT_DOOR_HEADER, type RecordKind, ROUTES } from '@credo/shared';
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

/** The commit as the workflow's lines and refusals name it. */
const short = (commit: string) => commit.slice(0, 9);

/** A full commit id, the only form a server's page or a branch's tip is taken in. */
const COMMIT = /^[0-9a-f]{40}$/;

/** The commit the server's page says it was shipped from (`ops/app.sh` sends that file last), asked
 * `TRIES` times; null where no try read one. */
export async function servedCommit(
  server: string,
  get: (url: string) => Promise<Pick<Response, 'ok' | 'headers'>>,
  pause: () => Promise<unknown>,
) {
  for (let tried = 1; tried <= TRIES; tried++) {
    const answer = await get(`${server}/index.html`).catch(() => null);
    const commit = answer?.ok ? answer.headers.get('x-amz-meta-commit') : null;
    if (commit && COMMIT.test(commit)) return commit;
    if (tried < TRIES) await pause();
  }
  return null;
}
const TRIES = 3;

/** Which check a push of the channel takes: the line's own where it is `quick` and the server's
 * environment is known and its branch is on GitHub, else `look`, said in one line. For `quick`, the
 * server must run that branch's tip: between a push of it and a green deploy nothing is published.
 * `commit` is what the server runs, or the tip for a channel with no server (nothing is published). */
export async function planOf(
  { name, env, check, server }: Pick<Channel, 'name' | 'env' | 'check' | 'server'>,
  onGitHub: (env: string) => Promise<string | null>,
  served: (server: string) => Promise<string | null>,
): Promise<{ check: Check; env: string; commit: string; said: string; refused?: true }> {
  const look = (why: string) => ({
    check: 'look' as const,
    env: '',
    commit: '',
    said: `check: look (${why})`,
  });
  if (check !== 'quick') return look(`the channel ${name} takes it`);
  if (env === null) return look(`the channel ${name} names no environment`);
  const tip = await onGitHub(env);
  if (tip === null) return look(`deploy/${env} is not on GitHub`);
  const quick = {
    check,
    env,
    commit: tip,
    said: `check: quick, against the server of deploy/${env}`,
  };
  if (server === null) return quick;
  const refused = (said: string) => ({
    ...quick,
    said: `refused: ${said}`,
    refused: true as const,
  });
  const commit = await served(server);
  if (commit === null)
    return refused(
      `${env}'s page did not say which commit it runs: publish again once ${server}/index.html answers`,
    );
  if (commit !== tip)
    return refused(
      `${env} serves ${short(commit)} and deploy/${env} is at ${short(tip)}: its deploy is under way or did not end green; publish at a new commit once it is green`,
    );
  return quick;
}

/** `screens-quick plan <channel> <ops/screens-channels>`: the check, its environment and the commit
 * its server runs, for the workflow's next steps. */
export async function planCommand(
  [name, list, ...extra]: string[],
  io: {
    out: (line: string) => void;
    outputs: (lines: string) => Promise<void>;
    onGitHub: (env: string) => Promise<string | null>;
    served: (server: string) => Promise<string | null>;
  },
) {
  try {
    if (!name || !list || extra.length > 0)
      throw new Error('usage: screens-quick plan <channel> <ops/screens-channels>');
    const channel = channelOf(await readFile(list, 'utf8'), name);
    const plan = await planOf(channel, io.onGitHub, io.served);
    if (!plan.refused)
      await io.outputs(`check=${plan.check}\nenv=${plan.env}\nserver_commit=${plan.commit}\n`);
    io.out(plan.said);
    return plan.refused ? 1 : 0;
  } catch (error) {
    io.out(`error: ${(error as Error).message}`);
    return 1;
  }
}

/** The forms of each kind of record, by the kind's name: their versions, oldest first. */
export type Forms = Record<string, readonly string[]>;

export const formsOf = (kinds: Record<string, RecordKind>): Forms =>
  Object.fromEntries(
    Object.entries(kinds).map(([name, { forms }]) => [name, forms.map((form) => form.version)]),
  );

/**
 * Whether the page (`ours`) and the server (`theirs`) name the same newest form of every kind, the
 * server's own rule (`isBehind`, shared/src/kinds.ts): any difference refuses a save. Null where they
 * do, else which way they differ. A kind only one side knows counts for that side.
 */
export function formsApart(ours: Forms, theirs: Forms) {
  const names = [...new Set([...Object.keys(ours), ...Object.keys(theirs)])];
  const newest = (forms: Forms, name: string) => forms[name]?.at(-1);
  const kinds = names.filter((name) => newest(ours, name) !== newest(theirs, name));
  if (kinds.length === 0) return null;
  /** `a` is ahead on a kind where it holds `b`'s newest beside its own, or `b` has no such kind. */
  const ahead = (a: Forms, b: Forms) =>
    kinds.every((name) => {
      const other = newest(b, name);
      return other === undefined ? name in a : (a[name]?.includes(other) ?? false);
    });
  const way = ahead(ours, theirs) ? 'newer' : ahead(theirs, ours) ? 'older' : 'apart';
  return { way, kinds };
}

/** The one sentence of a page and a server out of step, with what to do. */
export function formsRefusal(
  { way, kinds }: NonNullable<ReturnType<typeof formsApart>>,
  env: string,
  commit: string,
) {
  const server = `${env}'s server (${short(commit)})`;
  const holds = `publish a commit that holds ${short(commit)}`;
  const named = kinds.join(', ');
  if (way === 'newer')
    return `refused: the screens hold newer forms of ${named} than ${server}: deploy the server first`;
  if (way === 'older')
    return `refused: the screens hold older forms of ${named} than ${server}: ${holds}`;
  return `refused: the screens and ${server} hold forms of ${named} that do not know each other: ${holds}`;
}

/** The folders whose code a server runs. */
export const SERVER_CODE = [
  'bff/src',
  'shared/src',
  'services/c-storage',
  'services/audit-backbone',
];

/**
 * `screens-quick in-step <older checkout> <server commit>`, the environment's name in `SERVER_ENV`:
 * the screens of this checkout against the code the server runs. Says whether the server code is the
 * same, and fails where a save of the screens would be refused for its form.
 */
export async function inStepCommand(
  [older, commit, ...extra]: string[],
  io: {
    out: (line: string) => void;
    env: string | undefined;
    ours: Forms;
    theirs: (checkout: string) => Promise<Forms>;
    head: (checkout: string) => Promise<string>;
    /** Each of `SERVER_CODE` the checkout holds, with its git tree's id. */
    trees: (checkout: string | null) => Promise<Record<string, string>>;
  },
) {
  try {
    if (!older || !commit || !COMMIT.test(commit) || !io.env || extra.length > 0)
      throw new Error(
        'usage: SERVER_ENV=<env> screens-quick in-step <older checkout> <server commit>',
      );
    const head = await io.head(older);
    if (head !== commit)
      throw new Error(
        `the older checkout is at ${short(head)}, not at the server's ${short(commit)}`,
      );
    const theirs = await io.theirs(older);
    const [mine, held] = [await io.trees(null), await io.trees(older)];
    const other = SERVER_CODE.filter((path) => mine[path] !== held[path]);
    io.out(
      `server: ${io.env} runs ${short(commit)}, ${
        other.length === 0
          ? 'the same server code'
          : `other server code (${other.join(', ')}): what is new there answers only once it is deployed`
      }`,
    );
    const apart = formsApart(io.ours, theirs);
    if (!apart) return 0;
    io.out(formsRefusal(apart, io.env, commit));
    return 1;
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
