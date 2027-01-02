import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { newId } from '@credo/bff/ids';
import { signUrl } from '@credo/bff/photo-store';
import type { PhotoPlace, Point } from '@credo/shared';
import { signStoreCall } from '../photo-sweep';

/** What the back end is handed to sign with: the bucket's address by path, and its key. */
export type PhotoStoreSettings = { url: string; keyId: string; keySecret: string };

/** What the seed sends a picture through: the settings its back end signs with, and where the
 * bytes go once an address is asked. The seed's clock is the data set's past, so its addresses are
 * long expired by the stand-in's clock: the seed hands the bytes in by the address's path. */
export type PhotoSink = {
  store: PhotoStoreSettings;
  keep: (address: string, bytes: Buffer, type: string) => void;
};

/** The sink a seed uses when no stand-in is given (the demo's stack, a test): the address is asked, the
 * picture is not kept anywhere. */
export const FORGETTING_SINK: PhotoSink = {
  store: { url: 'http://photos.invalid/seed', keyId: 'seed', keySecret: 'seed' },
  keep: () => undefined,
};

/** The bucket's name in an address, as it is by path at the S3 endpoint. */
const BUCKET = 'photos';

const send = (response: ServerResponse, status: number, headers: Record<string, string> = {}) =>
  response.writeHead(status, headers);

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/**
 * The local stand-in for the photo bucket (R2), beside the front that stands for CloudFront: it keeps
 * pictures in memory behind the same signed addresses the back end makes, checks each with the back
 * end's own signer, and answers the browser's cross-origin preflight as the bucket will, for the
 * app's address alone. An address that is expired, signed for another method, name, type or length,
 * or made with another key, is a 403, as the bucket answers it. It also lists and deletes, as the sweep asks it
 * (signed in the headers), a page of at most 1,000 names; no page of the app may. Given a `folder`, the pictures are kept in it instead, so
 * a stand-in made again over the same folder (the local copy, stopped and started) still holds them.
 */
export function createPhotoStore({
  secret,
  keyId,
  allowedOrigin,
  now = Date.now,
  folder,
}: {
  keyId: string;
  secret: string;
  /** The address the app is opened at, read at each request: the front binds after this does. */
  allowedOrigin: () => string;
  now?: () => number;
  folder?: string;
}) {
  type Held = { bytes: Buffer; type: string };
  const memory = new Map<string, Held>();
  // what a listing reads: the names put since this stand-in was made
  const names = new Set<string>();
  if (folder !== undefined) mkdirSync(folder, { recursive: true, mode: 0o700 });
  // a file is named by its object's own name hashed, and holds the type on its first line
  const fileOf = (folder: string, name: string) =>
    join(folder, createHash('sha256').update(name).digest('hex'));
  const hold = (name: string, { bytes, type }: Held) => {
    names.add(name);
    if (folder === undefined) memory.set(name, { bytes, type });
    else writeFileSync(fileOf(folder, name), Buffer.concat([Buffer.from(`${type}\n`), bytes]));
  };
  const held = (name: string): Held | undefined => {
    if (folder === undefined) return memory.get(name);
    const file = fileOf(folder, name);
    if (!existsSync(file)) return undefined;
    const content = readFileSync(file);
    const end = content.indexOf('\n');
    return { type: content.subarray(0, end).toString(), bytes: content.subarray(end + 1) };
  };

  const drop = (name: string) => {
    names.delete(name);
    if (folder === undefined) memory.delete(name);
    else rmSync(fileOf(folder, name), { force: true });
  };

  /** Whether a call signed in its headers is one this stand-in's key signed for this very request. */
  function signedInHeaders(request: IncomingMessage) {
    const stamp = String(request.headers['x-amz-date']);
    const at = Date.parse(
      stamp.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, '$1-$2-$3T$4:$5:$6Z'),
    );
    if (Number.isNaN(at)) return false;
    const expected = signStoreCall({
      method: request.method as 'GET' | 'DELETE',
      url: `http://${request.headers.host}${request.url}`,
      keyId,
      keySecret: secret,
      region: 'auto',
      now: new Date(at),
    });
    return request.headers.authorization === expected.authorization;
  }

  /** The bucket's `ListObjectsV2`: the names under a prefix, or the folders under it, a page at a time. */
  function listing(query: URLSearchParams) {
    const prefix = query.get('prefix') ?? '';
    const delimiter = query.get('delimiter');
    const root = `/${BUCKET}/`;
    const found = new Map<string, boolean>();
    for (const name of names) {
      if (!name.startsWith(root + prefix)) continue;
      const key = name.slice(root.length);
      const end = delimiter ? key.indexOf(delimiter, prefix.length) : -1;
      if (end < 0) found.set(key, false);
      else found.set(key.slice(0, end + 1), true);
    }
    const after = Buffer.from(query.get('continuation-token') ?? '', 'base64').toString();
    const rest = [...found].filter(([key]) => key > after).sort(([a], [b]) => (a < b ? -1 : 1));
    const page = rest.slice(0, 1000);
    const truncated = rest.length > page.length;
    const items = page.map(([key, isFolder]) =>
      isFolder
        ? `<CommonPrefixes><Prefix>${key}</Prefix></CommonPrefixes>`
        : `<Contents><Key>${key}</Key></Contents>`,
    );
    const next = truncated
      ? `<NextContinuationToken>${Buffer.from(page.at(-1)![0]).toString('base64')}</NextContinuationToken>`
      : '';
    return `<ListBucketResult><Prefix>${prefix}</Prefix>${items.join('')}<IsTruncated>${truncated}</IsTruncated>${next}</ListBucketResult>`;
  }

  /** The headers that let the app's page use the answer: only the app's own address is allowed. */
  const cors = (request: IncomingMessage): Record<string, string> =>
    request.headers.origin === allowedOrigin()
      ? { 'access-control-allow-origin': allowedOrigin(), vary: 'Origin' }
      : {};

  /** Whether the address is one this stand-in's key signed for this very request, still alive. */
  function signedFor(request: IncomingMessage, url: URL) {
    const query = url.searchParams;
    const stamp = query.get('X-Amz-Date') ?? '';
    const expires = Number(query.get('X-Amz-Expires'));
    const at = Date.parse(
      stamp.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, '$1-$2-$3T$4:$5:$6Z'),
    );
    // Written so a date or a length that is not a number refuses too: NaN is never `<=`.
    if (!(now() <= at + expires * 1000)) return false;
    const put = request.method === 'PUT';
    const expected = signUrl({
      method: put ? 'PUT' : 'GET',
      url: `http://${request.headers.host}${url.pathname}`,
      accessKeyId: keyId,
      secretAccessKey: secret,
      region: 'auto',
      now: new Date(at),
      expiresSeconds: expires,
      ...(put
        ? {
            headers: {
              'content-type': request.headers['content-type'] as string,
              'content-length': request.headers['content-length'] as string,
            },
          }
        : {}),
    });
    return expected === `http://${request.headers.host}${url.pathname}${url.search}`;
  }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url as string, 'http://photos');
    if (request.method === 'OPTIONS') {
      const allowed = cors(request);
      if (!allowed['access-control-allow-origin']) return send(response, 403);
      return send(response, 200, {
        ...allowed,
        'access-control-allow-methods': 'PUT, GET',
        'access-control-allow-headers': 'content-type',
        'access-control-max-age': '3600',
      });
    }
    const { authorization } = request.headers;
    if (authorization && (request.method === 'DELETE' || url.searchParams.has('list-type'))) {
      if (!signedInHeaders(request)) return send(response, 403);
      if (request.method === 'DELETE') {
        drop(decodeURIComponent(url.pathname));
        return send(response, 204);
      }
      send(response, 200, { 'content-type': 'application/xml' });
      return void response.end(listing(url.searchParams));
    }
    if (request.method !== 'PUT' && request.method !== 'GET') return send(response, 405);
    if (!signedFor(request, url)) return send(response, 403, cors(request));
    const name = decodeURIComponent(url.pathname);
    if (request.method === 'GET') {
      const found = held(name);
      if (!found) return send(response, 404, cors(request));
      send(response, 200, {
        ...cors(request),
        'content-type': found.type,
        'content-length': String(found.bytes.length),
      });
      return void response.end(found.bytes);
    }
    hold(name, {
      bytes: await readBody(request),
      type: request.headers['content-type'] as string,
    });
    return send(response, 200, cors(request));
  }

  const server = createServer((request, response) => {
    void handle(request, response).then(() => response.end());
  });

  /** What the back end is handed once the stand-in listens at `port`. */
  const settingsAt = (port: number): PhotoStoreSettings => ({
    url: `http://127.0.0.1:${port}/${BUCKET}`,
    keyId,
    keySecret: secret,
  });

  return {
    server,
    settingsAt,
    /** A picture put by the seed, by the path of the address it asked. */
    keep: (address: string, bytes: Buffer, type: string) =>
      hold(decodeURIComponent(new URL(address).pathname), { bytes, type }),
    /** How many pictures are held. */
    size: () => (folder === undefined ? memory.size : readdirSync(folder).length),
  };
}

/** A key pair made for one stack, held by the stand-in and the back end alone. */
export const newPhotoKey = () => ({
  keyId: randomBytes(8).toString('hex'),
  secret: randomBytes(24).toString('hex'),
});

/** How far off a seeded photo's fix says it may be, in metres. */
const SEEDED_ACCURACY = 12;

/**
 * One picture of the data set sent: the address asked for it under an id of its own (by `ask`, which makes the back
 * end's call and answers the address; the id is what the delivery names to keep the photo), then the bytes kept
 * where the address leads. Gives the id. The data set's pictures
 * are drawn PNGs and the back end takes a JPEG alone, so the ask says `image/jpeg` for the same
 * length; nothing here opens the picture. The ask carries the delivery's own time as the picture's, so
 * a caption under it reads true and steady. It says the picture was taken with the camera, as the fake's
 * data set does, so the caption reads the same on a stack. Given the point its note goes to, the picture says it
 * was taken there, at the delivery's time; with none, it says no place.
 */
export async function sendPicture(
  sink: PhotoSink,
  photo: string,
  takenAt: number,
  ask: (request: {
    id: string;
    type: 'image/jpeg';
    bytes: number;
    takenAt: number;
    source: 'camera';
    place?: PhotoPlace;
  }) => Promise<string>,
  point?: Point,
) {
  const bytes = Buffer.from(photo.split(',')[1], 'base64');
  const id = newId();
  sink.keep(
    await ask({
      id,
      type: 'image/jpeg',
      bytes: bytes.length,
      takenAt,
      source: 'camera',
      ...(point ? { place: { ...point, accuracy: SEEDED_ACCURACY, at: takenAt } } : {}),
    }),
    bytes,
    'image/jpeg',
  );
  return id;
}
