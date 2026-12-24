import { readFileSync } from 'node:fs';
import { type StorageStatus } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import {
  FULL_COPY_MAX_SECONDS,
  readListing,
  RECORDS_DISK_WARN_MIB,
  runWatch,
  signListing,
  SYSTEM_DISK_WARN_MIB,
  WATCH_BUDGET_MS,
  type WatchDeps,
} from './watch';

const NOW = Date.parse('2026-12-22T10:00:00Z');
const MIB = 1048576;
const keys = {
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  sessionToken: 'token-of-the-role',
  region: 'ap-southeast-5',
};
const event = {
  watch: { bucket: 'the-copy', prefixes: ['Box/records/0009/', 'Box/activity/0009/'] },
};

const listing = (...times: string[]) =>
  `<?xml version="1.0"?><ListBucketResult>${times
    .map(
      (t, i) =>
        `<Contents><Key>Box/x/0009/${i}.ltx.lz4</Key><LastModified>${t}</LastModified></Contents>`,
    )
    .join('')}</ListBucketResult>`;
const hoursAgo = (h: number) => new Date(NOW - h * 3600_000).toISOString();

const sound: StorageStatus = {
  freeBytes: 9000 * MIB,
  systemFreeBytes: 5000 * MIB,
  lastWriteAt: null,
};

function deps(over: Partial<WatchDeps> & { answers?: Response[] } = {}) {
  const lines: Record<string, unknown>[] = [];
  const sent: { url: string; headers: Record<string, string> }[] = [];
  const answers = over.answers ?? [
    new Response(listing(hoursAgo(30), hoursAgo(3))),
    new Response(listing(hoursAgo(5))),
  ];
  const d: WatchDeps = {
    status: () => Promise.resolve(sound),
    keys,
    fetch: (url, init) => {
      sent.push({ url: String(url), headers: init?.headers as Record<string, string> });
      return Promise.resolve(answers.shift() as Response);
    },
    now: () => NOW,
    log: (line) => lines.push(line),
    ...over,
  };
  return { d, lines, sent };
}

describe('the signed listing', () => {
  it('signs a listing in the headers, for the bucket’s own address, with no session token where the role has none', () => {
    const out = signListing({
      bucket: 'examplebucket',
      prefix: 'J',
      keys: {
        accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
        secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
        region: 'us-east-1',
      },
      now: new Date('2013-05-24T00:00:00Z'),
    });
    expect(out.url).toBe('https://examplebucket.s3.us-east-1.amazonaws.com/?list-type=2&prefix=J');
    expect(out.headers['authorization']).toContain(
      'SignedHeaders=host;x-amz-content-sha256;x-amz-date',
    );
    expect(out.headers['x-amz-date']).toBe('20130524T000000Z');
    expect(out.headers['x-amz-security-token']).toBeUndefined();
    expect(out.headers['authorization']).toMatch(/Signature=[0-9a-f]{64}$/);
  });

  it('signs the role’s session token too, and the prefix’s slashes as they must be', () => {
    const out = signListing({ bucket: 'b', prefix: 'Box/records/0009/', keys, now: new Date(NOW) });
    expect(out.url).toBe(
      'https://b.s3.ap-southeast-5.amazonaws.com/?list-type=2&prefix=Box%2Frecords%2F0009%2F',
    );
    // The whole of what is sent, for one fixed input. The signature was worked out by a second signer
    // written from AWS's published steps, so a wrong scope, header or order is a red here.
    expect(out.headers).toEqual({
      'x-amz-content-sha256': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      'x-amz-date': '20261222T100000Z',
      'x-amz-security-token': 'token-of-the-role',
      authorization:
        'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20261222/ap-southeast-5/s3/aws4_request, ' +
        'SignedHeaders=host;x-amz-content-sha256;x-amz-date;x-amz-security-token, ' +
        'Signature=423164c1b5c8c352e964068463b2c9caf711bf05b0fdd7d263b79504a988a8f8',
    });
  });
});

describe('the listing read', () => {
  it('gives the newest time and the count, and none for an empty listing', () => {
    expect(readListing(listing('2026-12-22T01:00:00.000Z', '2026-12-22T03:00:00.000Z'))).toEqual({
      newest: Date.parse('2026-12-22T03:00:00.000Z') / 1000,
      count: 2,
    });
    expect(readListing('<ListBucketResult/>')).toEqual({ newest: null, count: 0 });
  });
});

describe('one watch', () => {
  it('writes one watch line with the numbers and no fault line when all is sound', async () => {
    const { d, lines, sent } = deps();
    expect(await runWatch(event, d)).toEqual({ ok: true, faults: [] });
    expect(lines).toEqual([
      {
        level: 30,
        time: NOW,
        msg: 'watch',
        recordsFreeMiB: 9000,
        systemFreeMiB: 5000,
        copies: [
          { copy: 'records', ageSeconds: 3 * 3600, count: 2 },
          { copy: 'activity', ageSeconds: 5 * 3600, count: 1 },
        ],
        faults: 0,
      },
    ]);
    expect(sent.map((s) => s.url)).toEqual([
      'https://the-copy.s3.ap-southeast-5.amazonaws.com/?list-type=2&prefix=Box%2Frecords%2F0009%2F',
      'https://the-copy.s3.ap-southeast-5.amazonaws.com/?list-type=2&prefix=Box%2Factivity%2F0009%2F',
    ]);
  });

  it('writes a fault line for each fault, in the check’s words, and a record of no company', async () => {
    const { d, lines } = deps({
      status: () =>
        Promise.resolve({ freeBytes: 100 * MIB, systemFreeBytes: 7 * MIB, lastWriteAt: null }),
      answers: [new Response(listing(hoursAgo(27))), new Response(listing())],
    });
    const result = await runWatch(event, d);
    expect(result.faults).toEqual([
      "the records disk has 100 MiB free, below the watch's limit of 2048 MiB",
      "the system disk has 7 MiB free, below the watch's limit of 2048 MiB",
      'the newest full copy of the records is 27 hours old, over 26 hours',
      'the bucket holds no full copy of the activity',
    ]);
    expect(lines.map((l) => l['msg'])).toEqual([
      'watch',
      'watch fault',
      'watch fault',
      'watch fault',
      'watch fault',
    ]);
    expect(lines[1]).toEqual({
      level: 40,
      time: NOW,
      msg: 'watch fault',
      fault: result.faults[0],
    });
    expect(lines[0]?.['faults']).toBe(4);
  });

  it('is a fault when the store does not answer, or does not say the system disk', async () => {
    const down = deps({ status: () => Promise.reject(new Error('down')) });
    expect((await runWatch(event, down.d)).faults).toEqual([
      "c-storage's /api/status did not answer",
    ]);
    expect(down.lines[0]).toMatchObject({ recordsFreeMiB: null, systemFreeMiB: null });
    const old = deps({
      status: () => Promise.resolve({ freeBytes: 9000 * MIB, lastWriteAt: null }),
    });
    expect((await runWatch(event, old.d)).faults).toEqual([
      'c-storage does not say how much the system disk has free',
    ]);
  });

  it('is a fault when a listing is refused, does not answer, or the function holds no role keys', async () => {
    const refused = deps({
      answers: [new Response('no', { status: 403 }), new Response(listing(hoursAgo(1)))],
    });
    expect((await runWatch(event, refused.d)).faults).toEqual([
      "the bucket's listing of the records full copies was refused or did not answer (403)",
    ]);
    const silent = deps({ fetch: () => Promise.reject(new Error('no route')) });
    expect((await runWatch(event, silent.d)).faults).toEqual([
      "the bucket's listing of the records full copies was refused or did not answer",
      "the bucket's listing of the activity full copies was refused or did not answer",
    ]);
    const lonely = deps({ keys: null });
    expect(
      (await runWatch({ watch: { bucket: 'b', prefixes: ['lonely'] } }, lonely.d)).faults,
    ).toEqual(["the bucket's lonely copy was not read: the function holds no role keys"]);
    const keyless = deps({ keys: null });
    expect((await runWatch(event, keyless.d)).faults).toEqual([
      "the bucket's records copy was not read: the function holds no role keys",
      "the bucket's activity copy was not read: the function holds no role keys",
    ]);
  });

  it('is a fault, and still one watch line, when the event names no bucket or the watch runs late', async () => {
    const bad = deps();
    expect((await runWatch({ watch: {} }, bad.d)).faults).toEqual([
      "the watch's event names no bucket or no prefix",
    ]);
    expect(bad.lines.map((l) => l['msg'])).toEqual(['watch', 'watch fault']);
    const slow = deps({ fetch: () => new Promise(() => undefined), budgetMs: 30 });
    const result = await runWatch(event, slow.d);
    expect(result.faults.at(-1)).toBe('the watch took longer than 0.03 seconds');
    expect(slow.lines[0]).toMatchObject({ msg: 'watch' });
    expect(slow.lines[0]).not.toHaveProperty('copies');
  });

  it('keeps its own limit under the function’s ten seconds', () => {
    expect(WATCH_BUDGET_MS).toBeLessThan(10_000);
    expect(FULL_COPY_MAX_SECONDS).toBe(26 * 3600);
  });
});

describe('the limits', () => {
  it('are twice the release’s floors in ops/lib.sh, so the warning comes while a release can still run', () => {
    const lib = readFileSync(new URL('../../ops/lib.sh', import.meta.url), 'utf8');
    const floor = (name: string) => Number(new RegExp(`^${name}=(\\d+)$`, 'm').exec(lib)?.[1]);
    expect(SYSTEM_DISK_WARN_MIB).toBe(2 * floor('FLOOR_DISK_MB'));
    expect(RECORDS_DISK_WARN_MIB).toBe(2 * floor('FLOOR_RECORDS_MB'));
  });
});
