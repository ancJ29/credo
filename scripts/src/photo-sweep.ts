import { createHash } from 'node:crypto';
import { listClients } from '@credo/bff/clients';
import { tenantStorage } from '@credo/bff/company-copy';
import { canonicalRequest, hex, hmac, type PhotoStore, photoStoreOf } from '@credo/bff/photo-store';
import { readSettings } from '@credo/bff/settings';
import {
  clientCodeSchema,
  type CStorageClient,
  envNameSchema,
  HOME_BOX,
  isMoving,
  PHOTO_ENDS,
  PHOTO_KINDS,
  photoDayOf,
  photoTooOld,
  photoYearsOf,
  recordKeys,
  storedClientSchema,
  vietnamDay,
} from '@credo/shared';
import { Refused } from './refused';

/** How many days past its company's time a photo is still kept: under an unchanged setting, what is deleted has
 * read as too old on the app's pages for this long. */
const PHOTO_GRACE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const USAGE =
  'usage: photo-sweep list <env> | photo-sweep delete <env> <the mark the list ended with> (PHOTO_STORE_URL, PHOTO_STORE_KEY_ID and PHOTO_STORE_KEY_SECRET in the environment)';

const encode = (text: string) =>
  encodeURIComponent(text).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
/** A query as it is both sent and signed: each part encoded, in the order of the names. */
const queryOf = (pairs: readonly (readonly [string, string])[]) =>
  pairs
    .map(([name, value]) => `${encode(name)}=${encode(value)}`)
    .sort()
    .join('&');

/**
 * The headers that sign one call to the photo store with no body (Signature Version 4, in the headers): the
 * listing and the delete, which the back end's own signer cannot make. It lives here, in no bundle of the app.
 * The stand-in store checks a call with it.
 */
export function signStoreCall(call: {
  method: 'GET' | 'DELETE';
  url: string;
  keyId: string;
  keySecret: string;
  region: string;
  now: Date;
}) {
  const { host, pathname, searchParams } = new URL(call.url);
  const stamp = call.now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = stamp.slice(0, 8);
  const scope = `${day}/${call.region}/s3/aws4_request`;
  const empty = hex('');
  const headers = { host, 'x-amz-content-sha256': empty, 'x-amz-date': stamp };
  const canonical = canonicalRequest({
    method: call.method,
    path: pathname
      .split('/')
      .map((part) => encode(decodeURIComponent(part)))
      .join('/'),
    query: queryOf([...searchParams]),
    headers,
    payload: empty,
  });
  const key = [day, call.region, 's3', 'aws4_request'].reduce(
    (held, part) => hmac(held, part),
    Buffer.from(`AWS4${call.keySecret}`),
  );
  const toSign = ['AWS4-HMAC-SHA256', stamp, scope, hex(canonical)].join('\n');
  return {
    'x-amz-content-sha256': empty,
    'x-amz-date': stamp,
    authorization: `AWS4-HMAC-SHA256 Credential=${call.keyId}/${scope}, SignedHeaders=${Object.keys(headers).join(';')}, Signature=${hmac(key, toSign).toString('hex')}`,
  };
}

/** The two calls of the store the sweep makes. No error of theirs holds an address or a key. */
function bucketOf(store: PhotoStore, send: typeof fetch, now: () => number) {
  async function call(method: 'GET' | 'DELETE', url: string) {
    const headers = signStoreCall({
      method,
      url,
      keyId: store.keyId,
      keySecret: store.keySecret,
      region: 'auto',
      now: new Date(now()),
    });
    try {
      const answer = await send(url, { method, headers });
      return { status: answer.status, text: await answer.text() };
    } catch {
      throw new Error('the photo store did not answer');
    }
  }

  /** Every name under `prefix`, every page of the store's answer; with a delimiter, the folders directly under it
   * as `folders`. An answer that does not say whether it is whole is an error, never a short list. */
  async function list(prefix: string, delimiter?: '/') {
    const names: string[] = [];
    const folders: string[] = [];
    let token: string | undefined;
    for (;;) {
      const query = queryOf([
        ['list-type', '2'],
        ['prefix', prefix],
        ...(delimiter ? [['delimiter', delimiter] as const] : []),
        ...(token === undefined ? [] : [['continuation-token', token] as const]),
      ]);
      const { status, text } = await call('GET', `${store.url}?${query}`);
      if (status !== 200) throw new Error(`the photo store refused a listing (HTTP ${status})`);
      const all = (pattern: RegExp) => [...text.matchAll(pattern)].map((found) => found[1]);
      names.push(...all(/<Key>([^<]*)<\/Key>/g));
      folders.push(...all(/<CommonPrefixes>\s*<Prefix>([^<]*)<\/Prefix>/g));
      const [truncated] = all(/<IsTruncated>([^<]*)<\/IsTruncated>/g);
      if (truncated === 'false' && text.includes('<ListBucketResult')) return { names, folders };
      const [next] = all(/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/g);
      if (truncated !== 'true' || !next || next === token)
        throw new Error('the photo store answered a listing that cannot be followed to its end');
      token = next;
    }
  }

  async function remove(name: string) {
    const { status } = await call('DELETE', `${store.url}/${name}`);
    if (status !== 204 && status !== 200)
      throw new Error(`the photo store refused a delete (HTTP ${status})`);
  }

  return { list, remove };
}

/** The key read back before it may be deleted: under this environment, company and kind, and on a real day past
 * the company's years and the days of grace together. Anything else stops the run. */
function readBack(
  name: string,
  { prefix, upTo, years }: { prefix: string; upTo: string; years: number },
) {
  if (!name.startsWith(prefix) || !photoTooOld(photoDayOf(name), upTo, years))
    throw new Error(
      'the store listed a name that is not a photo of that company past its time: stopped',
    );
  return name;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const shown = (day: string) => day.split('-').reverse().join('/');

/** One company's years, none where it chose none; it throws where the company is moving or elsewhere, saying so,
 * and where its records cannot be read. */
async function yearsOf(store: CStorageClient, code: string) {
  const held = await store.getRecord(recordKeys.client(code));
  const line = storedClientSchema.parse(held?.data);
  if (isMoving(line)) throw new Refused('it is moving to another box');
  if ((line.box ?? HOME_BOX) !== HOME_BOX) throw new Refused('it is on another box');
  const config = (await readSettings(tenantStorage(store, line.id)))?.part('config')?.record;
  return config && photoYearsOf(config);
}

type Bucket = ReturnType<typeof bucketOf>;

/** What the sweep of one environment would delete, as lines to read and the names themselves, and how many
 * companies it could not read. Nothing is deleted here. */
async function plan(
  store: CStorageClient,
  bucket: Bucket,
  { env, today, out }: { env: string; today: string; out: (line: string) => void },
) {
  const due: string[] = [];
  let skipped = 0;
  const companies = (await listClients(store)).sort((a, b) => a.code.localeCompare(b.code));
  for (const { code } of companies) {
    const skip = (why: string) => {
      skipped += 1;
      out(`${code}    skipped, nothing of it is deleted: ${why}`);
    };
    let years: number | undefined;
    try {
      years = await yearsOf(store, code);
    } catch (error) {
      skip(error instanceof Refused ? error.message : 'its records could not be read');
      continue;
    }
    if (years === undefined) continue;
    const kinds: string[] = [];
    for (const kind of PHOTO_KINDS.filter((one) => PHOTO_ENDS[one])) {
      const prefix = `${env}/${code}/${kind}/`;
      const names = (await bucket.list(prefix)).names
        .filter((name) => photoTooOld(photoDayOf(name), today, years))
        .map((name) => readBack(name, { prefix, upTo: today, years }))
        .sort();
      due.push(...names);
      const days = [...new Set(names.map((name) => photoDayOf(name)!))].sort();
      kinds.push(
        days.length === 0
          ? `${kind}: none`
          : `${kind}: ${count(days.length, 'day')}, ${shown(days[0])} to ${shown(days.at(-1)!)}, ${count(names.length, 'photo')}`,
      );
    }
    out(`${code}    ${count(years, 'year')}    ${kinds.join('    ')}`);
  }
  // A folder whose company is not in the list. The demo's shared pictures are under no company's code.
  const known = new Set(companies.map((company) => company.code));
  for (const folder of (await bucket.list(`${env}/`, '/')).folders) {
    const code = folder.slice(env.length + 1, -1);
    if (!clientCodeSchema.safeParse(code).success || known.has(code)) continue;
    const held = (await bucket.list(folder)).names.length;
    out(`${code}    no company of this code: ${count(held, 'photo')}, left as they are`);
  }
  return { due, skipped };
}

/** What the list ends with and a delete is handed back: the count and a fingerprint of the names, so a delete is
 * of exactly the photos that were shown. */
const markOf = (names: readonly string[]) =>
  `${names.length}-${createHash('sha256').update(names.join('\n')).digest('hex').slice(0, 16)}`;

/**
 * `photo-sweep list <env>` says, company by company, the days of photos past the time the company keeps them and
 * the days of grace; `photo-sweep delete <env> <mark>` says it again and, only where it is still the list that
 * mark was made of, deletes those photos. No record is read but the companies' list and settings, and none is
 * written. A company with no setting is not listed. Returns 0, 1 where a company was skipped or a call failed,
 * 2 where the list is no longer the one shown or the call cannot be read.
 */
export async function runPhotoSweep(
  argv: string[],
  env: Record<string, string | undefined>,
  store: CStorageClient,
  io: {
    out: (line: string) => void;
    err: (line: string) => void;
    fetch?: typeof fetch | undefined;
    now?: (() => number) | undefined;
  },
) {
  const [verb, name, mark, ...extra] = argv;
  const environment = envNameSchema.safeParse(name);
  const asked = (verb === 'list' && mark === undefined) || (verb === 'delete' && mark);
  if (!asked || !environment.success || extra.length > 0) throw new Refused(USAGE);
  const { PHOTO_STORE_URL, PHOTO_STORE_KEY_ID, PHOTO_STORE_KEY_SECRET } = env;
  if (!PHOTO_STORE_URL || !PHOTO_STORE_KEY_ID || !PHOTO_STORE_KEY_SECRET) throw new Refused(USAGE);
  const now = io.now ?? Date.now;
  const bucket = bucketOf(
    photoStoreOf({ PHOTO_STORE_URL, PHOTO_STORE_KEY_ID, PHOTO_STORE_KEY_SECRET })!,
    io.fetch ?? fetch,
    now,
  );
  const { due, skipped } = await plan(store, bucket, {
    env: environment.data,
    // The day as of which a photo must already have been too old.
    today: vietnamDay(now() - PHOTO_GRACE_DAYS * DAY_MS),
    out: io.out,
  });
  const status = skipped === 0 ? 0 : 1;
  if (verb === 'list') {
    io.out(`to delete: ${count(due.length, 'photo')} (list ${markOf(due)})`);
    return status;
  }
  if (markOf(due) !== mark) {
    io.err(
      `error: the list is not the one that was shown (it holds ${count(due.length, 'photo')} now): nothing was deleted`,
    );
    return 2;
  }
  let done = 0;
  try {
    for (const one of due) {
      await bucket.remove(one);
      done += 1;
    }
  } catch (error) {
    throw new Error(
      `${(error as Error).message}: stopped after ${done} of ${due.length}; run it again`,
      { cause: error },
    );
  }
  io.out(`deleted: ${count(done, 'photo')}`);
  return status;
}
