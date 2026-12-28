import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { signUrl } from '@credo/bff/photo-store';

/**
 * The walks' base pictures and their private bucket (R2), where each is one object named by its sha256 alone:
 *   pictures check --list <file> --root <folder>   the folder holds every line of the list, byte for byte
 *   pictures send  --list <file> --root <folder>   each picture of the list the bucket lacks is sent and confirmed
 *   pictures fetch --list <file> --root <folder>   each picture of the list the folder lacks is brought from the bucket
 * The list is the walk's `bases.sha256`: a line a picture, its sum, two spaces, its path from the root.
 * `send` and `fetch` take the bucket's S3 address and its key from the environment (PICTURES_ENDPOINT,
 * PICTURES_KEY_ID, PICTURES_KEY_SECRET) and print neither, nor a signed address, nor a header: a failure names the
 * picture, the status and the store's error code alone. Nothing here deletes or overwrites an object.
 * Exit 0 done, 1 a failure, 2 a call or a list that cannot be read (SC5).
 */

export const BUCKET = 'credo-walk-pictures';
const AT_ONCE = 16;
const TRIES = 4;
const TRY_MS = 60_000;
const ADDRESS_SECONDS = 300;
const USAGE = 'usage: pictures check|send|fetch --list <file> --root <folder>';
const SETTINGS = ['PICTURES_ENDPOINT', 'PICTURES_KEY_ID', 'PICTURES_KEY_SECRET'] as const;

export type PicturesIo = {
  env: Readonly<Record<string, string | undefined>>;
  out: (line: string) => void;
  err: (line: string) => void;
  now: () => number;
  /** The pause before a request is tried again. */
  wait: (ms: number) => Promise<void>;
};

type Picture = { sum: string; path: string };
type Store = { url: string; keyId: string; keySecret: string };
type Answer = { status: number; length: string | null; bytes: Buffer };

const sumOf = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const n = (count: number) => count.toLocaleString('en-US');

/** The list's lines; a line of another form, a path that leaves the root or no line at all is no list. */
function readList(file: string): Picture[] | string {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return `the list ${file} cannot be read`;
  }
  const lines = text.split('\n').filter((line) => line !== '');
  if (lines.length === 0) return 'the list names no picture';
  const pictures: Picture[] = [];
  for (const [at, line] of lines.entries()) {
    const [, sum, path] = /^([0-9a-f]{64}) {2}(.+)$/.exec(line) ?? [];
    if (!path || isAbsolute(path) || path.split('/').includes('..'))
      return `line ${at + 1} of the list is not "<sha256>  <path under the root>"`;
    pictures.push({ sum, path });
  }
  return pictures;
}

/** The picture's bytes where they are as the list says, else what is wrong with them. */
function readPicture(root: string, { sum, path }: Picture): Buffer | 'missing' | 'altered' {
  let bytes: Buffer;
  try {
    bytes = readFileSync(join(root, path));
  } catch {
    return 'missing';
  }
  return sumOf(bytes) === sum ? bytes : 'altered';
}

function check(pictures: Picture[], root: string, io: PicturesIo) {
  let wrong = 0;
  for (const picture of pictures) {
    const found = readPicture(root, picture);
    if (typeof found !== 'string') continue;
    wrong += 1;
    io.err(`== ${found}: ${picture.path}`);
  }
  if (wrong > 0) {
    io.err(`== pictures: red: ${n(wrong)} of ${n(pictures.length)} missing or altered`);
    return 1;
  }
  io.out(`== pictures: ${n(pictures.length)} of ${n(pictures.length)} as the list says`);
  return 0;
}

/** One request, its body read whole: tried again on a dropped connection, a time run out or a 5xx. A status of 0
 * is no answer at all, and `bytes` then holds the connection error's own short code. */
async function ask(
  store: Store,
  io: PicturesIo,
  method: 'HEAD' | 'GET' | 'PUT',
  sum: string,
  body?: Buffer,
): Promise<Answer> {
  const signed = body && {
    'content-type': 'image/png',
    'content-length': String(body.length),
    'content-md5': createHash('md5').update(body).digest('base64'),
  };
  for (let tried = 1; ; tried += 1) {
    let answer: Answer;
    try {
      const address = signUrl({
        method,
        url: `${store.url}/${BUCKET}/${sum}`,
        accessKeyId: store.keyId,
        secretAccessKey: store.keySecret,
        region: 'auto',
        now: new Date(io.now()),
        expiresSeconds: ADDRESS_SECONDS,
        ...(signed ? { headers: signed } : {}),
      });
      const response = await fetch(address, {
        method,
        signal: AbortSignal.timeout(TRY_MS),
        ...(signed
          ? {
              body: new Uint8Array(body),
              headers: {
                'content-type': signed['content-type'],
                'content-md5': signed['content-md5'],
                'if-none-match': '*',
              },
            }
          : {}),
      });
      answer = {
        status: response.status,
        length: response.headers.get('content-length'),
        bytes: Buffer.from(await response.arrayBuffer()),
      };
    } catch (error) {
      // never the message: it can hold the address
      const { name, cause } = error as { name: string; cause?: { code?: string } };
      answer = { status: 0, length: null, bytes: Buffer.from(cause?.code ?? name) };
    }
    if ((answer.status !== 0 && answer.status < 500) || tried === TRIES) return answer;
    await io.wait(500 * tried);
  }
}

/** What the store said, for a red line: the status and its error code alone. */
function said({ status, bytes }: Answer) {
  if (status === 0) return `no answer (${bytes.toString()})`;
  const code = /<Code>([A-Za-z0-9]+)<\/Code>/.exec(bytes.toString())?.[1];
  return code ? `${status} ${code}` : String(status);
}

const refusedKey = ({ status }: Answer) => status === 401 || status === 403;

/** Runs `one` over the items, `AT_ONCE` at a time, until none is left or one says to stop. */
async function each<T>(items: T[], one: (item: T) => Promise<'stop' | void>) {
  let next = 0;
  let stopped = false;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (!stopped && next < items.length) {
        const item = items[next++];
        if ((await one(item)) === 'stop') stopped = true;
      }
    }),
  );
}

/** The pictures by their sum: one object for two names of the same content. */
function bySum(pictures: Picture[]) {
  const found = new Map<string, Picture[]>();
  for (const picture of pictures)
    found.set(picture.sum, [...(found.get(picture.sum) ?? []), picture]);
  return [...found.values()];
}

async function send(pictures: Picture[], root: string, store: Store, io: PicturesIo) {
  let inStore = 0;
  let sent = 0;
  let wrong = 0;
  let done = 0;
  let refused = false;
  const groups = bySum(pictures);
  await each(groups, async (group) => {
    const [picture] = group as [Picture];
    const red = (what: string) => {
      wrong += group.length;
      io.err(`== ${picture.path}: ${what}`);
    };
    const bytes = readPicture(root, picture);
    if (typeof bytes === 'string') return red(`${bytes} here, so not sent`);
    const there = (answer: Answer) =>
      answer.status === 200 && answer.length === String(bytes.length);
    const before = await ask(store, io, 'HEAD', picture.sum);
    if (refusedKey(before)) {
      refused = true;
      red(`the store refuses the key: HEAD answered ${said(before)}`);
      return 'stop';
    }
    if (before.status === 200 && !there(before))
      return red('in the store with another length than the picture');
    if (before.status !== 200 && before.status !== 404) return red(`HEAD answered ${said(before)}`);
    if (before.status === 404) {
      const put = await ask(store, io, 'PUT', picture.sum, bytes);
      if (put.status === 200) sent += 1;
      // refused: it may be there already (another run's send, or this one's own that lost its answer)
      else if (!there(await ask(store, io, 'HEAD', picture.sum))) {
        if (refusedKey(put)) refused = true;
        red(`the send answered ${said(put)}, and the picture is not in the store`);
        return refused ? 'stop' : undefined;
      }
    }
    inStore += group.length;
    done += 1;
    if (done % 250 === 0) io.out(`== pictures: ${n(done)} of ${n(groups.length)} objects`);
  });
  const all = `${n(inStore)} of ${n(pictures.length)} in the store (${n(sent)} sent now)`;
  if (inStore === pictures.length) {
    io.out(`== pictures: ${all}`);
    return 0;
  }
  const why = refused ? 'the key is refused' : `${n(wrong)} failed`;
  io.err(`== pictures: red: ${why}; ${all}`);
  return 1;
}

async function fetchThem(pictures: Picture[], root: string, store: Store, io: PicturesIo) {
  let here = 0;
  let fetched = 0;
  let wrong = 0;
  let refused = false;
  await each(pictures, async (picture) => {
    const red = (what: string) => {
      wrong += 1;
      io.err(`== ${picture.path}: ${what}`);
    };
    if (typeof readPicture(root, picture) !== 'string') {
      here += 1;
      return;
    }
    const got = await ask(store, io, 'GET', picture.sum);
    if (refusedKey(got)) {
      refused = true;
      red(`the store refuses the key: GET answered ${said(got)}`);
      return 'stop';
    }
    if (got.status === 404) return red('missing from the store');
    if (got.status !== 200) return red(`GET answered ${said(got)}`);
    if (sumOf(got.bytes) !== picture.sum) return red('altered in the store: another sum');
    const file = join(root, picture.path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.part`, got.bytes);
    renameSync(`${file}.part`, file);
    fetched += 1;
  });
  const all = `${n(here + fetched)} of ${n(pictures.length)} here (${n(fetched)} fetched now)`;
  if (here + fetched === pictures.length) {
    io.out(`== pictures: ${all}`);
    return 0;
  }
  const why = refused ? 'the key is refused' : `${n(wrong)} failed`;
  io.err(`== pictures: red: ${why}; ${all}`);
  return 1;
}

export async function runPictures(argv: string[], io: PicturesIo): Promise<number> {
  const [act, listFlag, list, rootFlag, root, ...more] = argv;
  const known = act === 'check' || act === 'send' || act === 'fetch';
  if (!known || listFlag !== '--list' || rootFlag !== '--root' || !list || !root || more.length) {
    io.err(USAGE);
    return 2;
  }
  const pictures = readList(list);
  if (typeof pictures === 'string') {
    io.err(`== pictures: red: ${pictures}`);
    return 2;
  }
  if (act === 'check') return check(pictures, root, io);
  const missing = SETTINGS.filter((name) => !io.env[name]);
  if (missing.length) {
    io.err(`== pictures: red: no value for ${missing.join(', ')}`);
    return 1;
  }
  const [url, keyId, keySecret] = SETTINGS.map((name) => io.env[name] as string) as [
    string,
    string,
    string,
  ];
  if (!URL.canParse(url)) {
    io.err('== pictures: red: PICTURES_ENDPOINT is not an address');
    return 1;
  }
  const store = { url: url.replace(/\/$/, ''), keyId, keySecret };
  return act === 'send' ? send(pictures, root, store, io) : fetchThem(pictures, root, store, io);
}
