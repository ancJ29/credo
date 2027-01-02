import type { AddressInfo } from 'node:net';
import { createClient } from '@credo/bff/clients';
import { newId } from '@credo/bff/ids';
import { memoryStorage } from '@credo/bff/tests/memory-storage';
import { photoAddress } from '@credo/bff/photo-store';
import { partOf, putPart } from '@credo/bff/tests/settings';
import {
  type PhotoKind,
  photoObjectKey,
  recordKeys,
  storedClientSchema,
  type TenantConfig,
} from '@credo/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { runPhotoSweep, signStoreCall } from './photo-sweep';
import { Refused } from './refused';
import { createPhotoStore, newPhotoKey, type PhotoStoreSettings } from './running/photo-store';

/** Noon in Vietnam on 15 March 2028: thirty days back is 14 February, so under one year the last day deleted
 * is 13 February 2027. */
const NOW = Date.UTC(2028, 2, 15, 5);
const OLD = '2027-02-13';
const GRACE = '2027-02-14';

const key = newPhotoKey();
let stand: ReturnType<typeof createPhotoStore>;
let settings: PhotoStoreSettings;
let memory: ReturnType<typeof memoryStorage>;

const servers: ReturnType<typeof createPhotoStore>['server'][] = [];
beforeEach(async () => {
  stand = createPhotoStore({ keyId: key.keyId, secret: key.secret, allowedOrigin: () => '' });
  await new Promise<void>((resolve) => stand.server.listen(0, '127.0.0.1', resolve));
  settings = stand.settingsAt((stand.server.address() as AddressInfo).port);
  memory = memoryStorage();
  servers.push(stand.server);
});
afterAll(() => {
  for (const server of servers) {
    server.closeAllConnections();
    server.close();
  }
});

/** A company of the store, keeping its photos for `years` where given. */
async function company(code: string, years?: TenantConfig['photoYears']) {
  const made = await createClient(memory.storage, { code, name: code, madeAt: NOW });
  if (made === 'taken') throw new Error('taken');
  if (years !== undefined) await keeps(made.id, years);
  return made.id;
}
async function keeps(id: string, years: TenantConfig['photoYears']) {
  const config = (await partOf(memory.storage, id, 'config'))!.record as TenantConfig;
  await putPart(memory.storage, id, 'config', { ...config, photoYears: years });
}
async function line(code: string, change: object) {
  const at = recordKeys.client(code);
  const held = (await memory.storage.getRecord(at))!;
  await memory.storage.putRecord(
    at,
    { ...storedClientSchema.parse(held.data), ...change },
    held.tag,
  );
}

const held = new Set<string>();
beforeEach(() => held.clear());
function keep(name: string) {
  stand.keep(`${settings.url}/${name}`, Buffer.from('x'), 'image/jpeg');
  held.add(name);
  return name;
}
const photo = (code: string, day: string, kind: PhotoKind = 'delivery', env = 'fjord') =>
  keep(photoObjectKey({ env, code, kind, day, id: newId(), type: 'image/jpeg' }));

/** The names the stand-in still has, of those put. */
async function left() {
  const names: string[] = [];
  for (const name of held) {
    const answer = await fetch(photoAddress(settings, name, Date.now()));
    await answer.arrayBuffer();
    if (answer.status === 200) names.push(name);
  }
  return names.sort();
}

async function sweep(argv: string[], send?: typeof fetch) {
  const out: string[] = [];
  const err: string[] = [];
  const status = await runPhotoSweep(
    argv,
    {
      PHOTO_STORE_URL: settings.url,
      PHOTO_STORE_KEY_ID: settings.keyId,
      PHOTO_STORE_KEY_SECRET: settings.keySecret,
    },
    memory.storage,
    { out: (one) => out.push(one), err: (one) => err.push(one), now: () => NOW, fetch: send },
  );
  return { status, out, err };
}
const markIn = (lines: string[]) => /\(list (.+)\)$/.exec(lines.at(-1)!)![1];
const listThenDelete = async () =>
  sweep(['delete', 'fjord', markIn((await sweep(['list', 'fjord'])).out)]);

describe('the sweep of photos past the time their company keeps them', () => {
  it('lists the days past their time, company by company, and deletes nothing', async () => {
    await company('an-sport', 1);
    await company('forever');
    await company('quiet', 5);
    photo('an-sport', '2025-12-23');
    photo('an-sport', '2025-12-23');
    photo('an-sport', OLD);
    photo('an-sport', GRACE);
    photo('forever', '2020-01-01');
    photo('shop-cu', '2027-12-01', 'order');
    const listed = await sweep(['list', 'fjord']);
    expect(listed.status).toBe(0);
    expect(listed.out.slice(0, -1)).toEqual([
      'an-sport    1 year    delivery: 2 days, 23/12/2025 to 13/02/2027, 3 photos    order: none',
      'quiet    5 years    delivery: none    order: none',
      'shop-cu    no company of this code: 1 photo, left as they are',
    ]);
    expect(listed.out.at(-1)).toMatch(/^to delete: 3 photos \(list 3-[0-9a-f]{16}\)$/);
    expect(await left()).toHaveLength(held.size);
    // No key, address or object's name in what is said.
    const said = listed.out.join('\n');
    for (const secret of [key.secret, key.keyId, settings.url, 'fjord/', '.jpg'])
      expect(said).not.toContain(secret);
  });

  it('deletes only what is past a company’s years and the 30 days: never a company with no setting, the shared pictures, another environment or a folder with no company', async () => {
    await company('an-sport', 1);
    await company('forever');
    const gone = [photo('an-sport', OLD), photo('an-sport', '2026-01-01', 'order')];
    const kept = [
      photo('an-sport', GRACE),
      photo('an-sport', '2028-03-15'),
      photo('forever', '2020-01-01'),
      photo('shop-cu', '2020-01-01'),
      photo('an-sport', '2020-01-01', 'delivery', 'taiga'),
      keep('fjord/_demo/delivery/2020-01-01/door.jpg'),
      keep('fjord/an-sport/delivery/2020-01-01/not-a-photo.txt'),
    ];
    const done = await listThenDelete();
    expect(done.status).toBe(0);
    expect(done.out.at(-1)).toBe('deleted: 2 photos');
    expect(await left()).toEqual(kept.sort());
    expect(gone).toHaveLength(2);
    expect((await sweep(['list', 'fjord'])).out.at(-1)).toMatch(/^to delete: 0 photos /);
  });

  it('deletes nothing where the list is no longer the one shown, and says so: a time lengthened in between', async () => {
    const id = await company('an-sport', 1);
    photo('an-sport', OLD);
    photo('an-sport', '2020-01-01');
    const mark = markIn((await sweep(['list', 'fjord'])).out);
    await keeps(id, 5);
    const done = await sweep(['delete', 'fjord', mark]);
    expect(done.status).toBe(2);
    expect(done.err).toEqual([
      'error: the list is not the one that was shown (it holds 1 photo now): nothing was deleted',
    ]);
    expect(await left()).toHaveLength(2);
  });

  it('deletes nothing where the count is the same and the photos are others', async () => {
    await company('an-sport', 1);
    const first = photo('an-sport', OLD);
    const mark = markIn((await sweep(['list', 'fjord'])).out);
    await fetch(`${settings.url}/${first}`, {
      method: 'DELETE',
      headers: signStoreCall({
        method: 'DELETE',
        url: `${settings.url}/${first}`,
        keyId: key.keyId,
        keySecret: key.secret,
        region: 'auto',
        now: new Date(),
      }),
    });
    const other = photo('an-sport', OLD);
    expect((await sweep(['delete', 'fjord', mark])).status).toBe(2);
    expect(await left()).toEqual([other]);
  });

  it('ends the work when a stopped run is run again, and ends red where a delete is refused', async () => {
    await company('an-sport', 1);
    for (let n = 0; n < 3; n += 1) photo('an-sport', OLD);
    let deletes = 0;
    const refusing: typeof fetch = (input, init) =>
      init?.method === 'DELETE' && (deletes += 1) > 1
        ? Promise.resolve(new Response('', { status: 403 }))
        : fetch(input, init);
    const mark = markIn((await sweep(['list', 'fjord'])).out);
    await expect(sweep(['delete', 'fjord', mark], refusing)).rejects.toThrow(
      'the photo store refused a delete (HTTP 403): stopped after 1 of 3; run it again',
    );
    expect(await left()).toHaveLength(2);
    expect((await listThenDelete()).out.at(-1)).toBe('deleted: 2 photos');
    expect(await left()).toEqual([]);
  });

  it('follows every page of a listing of over 1,000 names', async () => {
    await company('an-sport', 1);
    for (let n = 0; n < 1500; n += 1) photo('an-sport', OLD);
    // and over a page of companies' folders
    for (let n = 0; n < 1001; n += 1) photo(`gone-${String(n).padStart(4, '0')}`, OLD);
    const listed = await sweep(['list', 'fjord']);
    expect(listed.out[0]).toContain('1500 photos');
    expect(listed.out).toHaveLength(1 + 1001 + 1);
    expect(listed.out.at(-2)).toBe(
      'gone-1000    no company of this code: 1 photo, left as they are',
    );
    const done = await sweep(['delete', 'fjord', markIn(listed.out)]);
    expect(done.out.at(-1)).toBe('deleted: 1500 photos');
    expect((await sweep(['list', 'fjord'])).out.at(-1)).toMatch(/^to delete: 0 photos /);
  }, 30_000);

  it('names and skips a company that is moving, on another box or unreadable, keeps its photos and ends red', async () => {
    await company('moving', 1);
    await line('moving', { move: { form: 'copying', to: 'b2', markedAt: NOW } });
    await company('away', 1);
    await line('away', { box: 'b2' });
    const broken = await company('broken', 1);
    await putPart(memory.storage, broken, 'config', { nonsense: true });
    await company('well', 1);
    const kept = ['moving', 'away', 'broken'].map((code) => photo(code, OLD));
    photo('well', OLD);
    const done = await listThenDelete();
    expect(done.status).toBe(1);
    expect(done.out).toEqual([
      'away    skipped, nothing of it is deleted: it is on another box',
      'broken    skipped, nothing of it is deleted: its records could not be read',
      'moving    skipped, nothing of it is deleted: it is moving to another box',
      'well    1 year    delivery: 1 day, 13/02/2027 to 13/02/2027, 1 photo    order: none',
      'deleted: 1 photo',
    ]);
    expect(await left()).toEqual(kept.sort());
    expect((await sweep(['list', 'fjord'])).status).toBe(1);
  });

  const answers = (body: string, status = 200): typeof fetch => {
    return () => Promise.resolve(new Response(body, { status }));
  };
  const listing = (inside: string) =>
    `<ListBucketResult>${inside}<IsTruncated>false</IsTruncated></ListBucketResult>`;

  it.each([
    ['another company’s', 'fjord/forever/delivery/2020-01-01/01J00000000000000000000000.jpg'],
    ['another environment’s', 'taiga/an-sport/delivery/2020-01-01/01J00000000000000000000000.jpg'],
    ['another kind’s', 'fjord/an-sport/order/2020-01-01/01J00000000000000000000000.jpg'],
  ])('stops, deleting nothing, at a listing that names %s photo', async (_of, name) => {
    await company('an-sport', 1);
    const sent: string[] = [];
    const lying: typeof fetch = (_input, init) => {
      sent.push(init!.method!);
      return answers(listing(`<Contents><Key>${name}</Key></Contents>`))(_input, init);
    };
    await expect(sweep(['delete', 'fjord', '1-x'], lying)).rejects.toThrow('stopped');
    expect(sent).toEqual(['GET']);
  });

  it.each([
    ['no word of whether it is whole', '<ListBucketResult></ListBucketResult>'],
    ['another answer than a listing', '<Error><IsTruncated>false</IsTruncated></Error>'],
    [
      'more to come and no way to it',
      '<ListBucketResult><IsTruncated>true</IsTruncated></ListBucketResult>',
    ],
    [
      'the same way on twice',
      '<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>a</NextContinuationToken></ListBucketResult>',
    ],
  ])('takes a listing with %s as no list at all', async (_with, body) => {
    await expect(sweep(['list', 'fjord'], answers(body))).rejects.toThrow('cannot be followed');
  });

  it('ends red where the store refuses a listing or does not answer, naming no address', async () => {
    await expect(sweep(['list', 'fjord'], answers('', 403))).rejects.toThrow(
      'the photo store refused a listing (HTTP 403)',
    );
    await expect(
      sweep(['list', 'fjord'], () => Promise.reject(new Error(`no route to ${settings.url}`))),
    ).rejects.toThrow(/^the photo store did not answer$/);
  });

  it('refuses a call it cannot read, and one without the store’s three values, before anything', async () => {
    for (const argv of [
      [],
      ['list'],
      ['list', 'Fjord'],
      ['list', 'fjord', 'x'],
      ['delete', 'fjord'],
      ['delete', 'fjord', '1-x', 'more'],
      ['drop', 'fjord'],
    ])
      await expect(sweep(argv)).rejects.toThrow(Refused);
    await expect(
      runPhotoSweep(['list', 'fjord'], {}, memory.storage, { out: () => {}, err: () => {} }),
    ).rejects.toThrow(Refused);
  });
});

describe('the signing of the sweep’s calls', () => {
  it('signs as AWS’s published example of a listing does', () => {
    const headers = signStoreCall({
      method: 'GET',
      url: 'https://examplebucket.s3.amazonaws.com/?max-keys=2&prefix=J',
      keyId: 'AKIAIOSFODNN7EXAMPLE',
      keySecret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      region: 'us-east-1',
      now: new Date('2013-05-24T00:00:00Z'),
    });
    expect(headers.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7',
    );
  });

  it('is what the stand-in takes a listing or a delete by: another key or no date is a 403', async () => {
    const name = photo('an-sport', OLD);
    const url = `${settings.url}/${name}`;
    const headers = signStoreCall({
      method: 'DELETE',
      url,
      keyId: key.keyId,
      keySecret: 'another',
      region: 'auto',
      now: new Date(),
    });
    expect((await fetch(url, { method: 'DELETE', headers })).status).toBe(403);
    const dateless = { authorization: headers.authorization };
    expect((await fetch(`${settings.url}?list-type=2`, { headers: dateless })).status).toBe(403);
    expect(await left()).toEqual([name]);
  });

  it('signs a name and a query with the characters encodeURIComponent leaves bare', async () => {
    const name = keep("fjord/odd/a (1)!*'.jpg");
    const url = `${settings.url}/${name}`;
    const signed = (method: 'GET' | 'DELETE', at: string) =>
      fetch(at, {
        method,
        headers: signStoreCall({
          method,
          url: at,
          keyId: key.keyId,
          keySecret: key.secret,
          region: 'auto',
          now: new Date(),
        }),
      });
    const listed = await signed('GET', `${settings.url}?list-type=2&prefix=fjord%2Fodd%2Fa%20%28`);
    expect(await listed.text()).toContain(`<Key>${name}</Key>`);
    // a listing that names no prefix is of the whole bucket
    expect(await (await signed('GET', `${settings.url}?list-type=2`)).text()).toContain(name);
    expect((await signed('DELETE', url)).status).toBe(204);
  });
});
