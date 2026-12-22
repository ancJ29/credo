import { createHmac } from 'node:crypto';
import { type StorageStatus } from '@credo/shared';
import { z } from 'zod';
import { canonicalRequest, encode, hex, hmac } from './photo-store';

/** The watch: the back end's own function, handed an event by AWS's scheduler every ten minutes,
 * reads what no alarm of AWS's own sees (the records' copy, the two disks) and writes one `watch`
 * line with the numbers and one `watch fault` line for each fault. The alarms read those lines
 * (`ops/env.yml`, `WatchFaultFilter` and `WatchRanFilter`); the box can reach neither CloudWatch nor
 * Slack, and this function reaches the box and S3's free door. It holds no company: every line is
 * about the stack's two disks and its two copies. */

const MIB = 1048576;

/** The limits, twice the release's floors (`FLOOR_DISK_MB` and `FLOOR_RECORDS_MB` in `ops/lib.sh`,
 * which a test holds these equal to), so the warning comes while a release can still run. */
export const SYSTEM_DISK_WARN_MIB = 2048;
export const RECORDS_DISK_WARN_MIB = 2048;
/** A daily full copy (the heartbeat gives each file one a day) not made for 26 hours is a copy that stopped. */
export const FULL_COPY_MAX_SECONDS = 26 * 3600;
/** A watch not done in this long is a fault of its own; the function's own limit is 10 seconds. */
export const WATCH_BUDGET_MS = 6000;

/** The event AWS's scheduler hands: the copy's bucket and the prefixes of the full copies in it. */
const watchEventSchema = z.object({
  watch: z.object({
    bucket: z.string().min(1),
    prefixes: z.array(z.string().min(1)).min(1).max(4),
  }),
});
export type WatchEvent = z.input<typeof watchEventSchema>;

/** What a watch gives back: whether it found nothing wrong, and each fault in words. */
export type WatchResult = { ok: boolean; faults: string[] };

/** The function's own role keys, as Lambda puts them in the environment. */
export type AwsKeys = {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string | undefined;
  region: string;
};

export type WatchDeps = {
  /** c-storage's status, through the client the back end holds. */
  status: () => Promise<StorageStatus>;
  /** The function's role keys, or none where the environment holds none. */
  keys: AwsKeys | null;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  now: () => number;
  /** One line of the back end's own log. */
  log: (line: Record<string, unknown>) => void;
  budgetMs?: number;
};

const EMPTY_HASH = hex('');

/** The headers of one signed GET of an S3 bucket's listing (Signature Version 4, signed in the headers,
 * the role's session token one of them), and the address to send them to. */
export function signListing(input: { bucket: string; prefix: string; keys: AwsKeys; now: Date }): {
  url: string;
  headers: Record<string, string>;
} {
  const { bucket, prefix, keys } = input;
  const host = `${bucket}.s3.${keys.region}.amazonaws.com`;
  const stamp = input.now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = stamp.slice(0, 8);
  const scope = `${day}/${keys.region}/s3/aws4_request`;
  const query = `list-type=2&prefix=${encode(prefix)}`;
  const signed: Record<string, string> = {
    host,
    'x-amz-content-sha256': EMPTY_HASH,
    'x-amz-date': stamp,
    ...(keys.sessionToken === undefined ? {} : { 'x-amz-security-token': keys.sessionToken }),
  };
  const names = Object.keys(signed).sort();
  const canonical = canonicalRequest({
    method: 'GET',
    path: '/',
    query,
    headers: signed,
    payload: EMPTY_HASH,
  });
  const toSign = ['AWS4-HMAC-SHA256', stamp, scope, hex(canonical)].join('\n');
  const key = [day, keys.region, 's3', 'aws4_request'].reduce(
    (k, part) => hmac(k, part),
    Buffer.from(`AWS4${keys.secretAccessKey}`),
  );
  const signature = createHmac('sha256', key).update(toSign).digest('hex');
  const { host: _host, ...sent } = signed;
  return {
    url: `https://${host}/?${query}`,
    headers: {
      ...sent,
      authorization: `AWS4-HMAC-SHA256 Credential=${keys.accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`,
    },
  };
}

/** The newest `LastModified` of a listing's objects, in epoch seconds, and how many it holds. */
export function readListing(xml: string): { newest: number | null; count: number } {
  const times = [...xml.matchAll(/<LastModified>([^<]+)<\/LastModified>/g)].map(
    (m) => Date.parse(m[1]) / 1000,
  );
  return { newest: times.length === 0 ? null : Math.max(...times), count: times.length };
}

/** The part of a prefix that names the copy: `records` for `Box/records/0009/`. */
const labelOf = (prefix: string) => prefix.split('/').filter(Boolean).slice(-2, -1)[0] ?? prefix;

const budgetOf = (deps: WatchDeps) => deps.budgetMs ?? WATCH_BUDGET_MS;

type Copy = { copy: string; ageSeconds: number | null; count: number };

async function gather(event: WatchEvent, deps: WatchDeps, faults: string[]) {
  const reading: {
    recordsFreeMiB: number | null;
    systemFreeMiB: number | null;
    copies: Copy[];
  } = { recordsFreeMiB: null, systemFreeMiB: null, copies: [] };
  const status = await deps.status().then(
    (s) => s,
    () => null,
  );
  if (status === null) faults.push("c-storage's /api/status did not answer");
  else {
    reading.recordsFreeMiB = Math.floor(status.freeBytes / MIB);
    if (reading.recordsFreeMiB < RECORDS_DISK_WARN_MIB)
      faults.push(
        `the records disk has ${reading.recordsFreeMiB} MiB free, below the watch's limit of ${RECORDS_DISK_WARN_MIB} MiB`,
      );
    if (status.systemFreeBytes === undefined)
      faults.push('c-storage does not say how much the system disk has free');
    else {
      reading.systemFreeMiB = Math.floor(status.systemFreeBytes / MIB);
      if (reading.systemFreeMiB < SYSTEM_DISK_WARN_MIB)
        faults.push(
          `the system disk has ${reading.systemFreeMiB} MiB free, below the watch's limit of ${SYSTEM_DISK_WARN_MIB} MiB`,
        );
    }
  }
  for (const prefix of event.watch.prefixes) {
    const copy = labelOf(prefix);
    if (deps.keys === null) {
      faults.push(`the bucket's ${copy} copy was not read: the function holds no role keys`);
      continue;
    }
    const signed = signListing({
      bucket: event.watch.bucket,
      prefix,
      keys: deps.keys,
      now: new Date(deps.now()),
    });
    const answer = await deps
      .fetch(signed.url, {
        headers: signed.headers,
        signal: AbortSignal.timeout(budgetOf(deps)),
      })
      .then(
        async (response) => ({ status: response.status, text: await response.text() }),
        () => ({ status: null, text: '' }),
      );
    if (answer.status !== 200) {
      faults.push(
        `the bucket's listing of the ${copy} full copies was refused or did not answer${answer.status === null ? '' : ` (${answer.status})`}`,
      );
      continue;
    }
    const { newest, count } = readListing(answer.text);
    const ageSeconds = newest === null ? null : Math.floor(deps.now() / 1000 - newest);
    reading.copies.push({ copy, ageSeconds, count });
    if (ageSeconds === null) faults.push(`the bucket holds no full copy of the ${copy}`);
    else if (ageSeconds > FULL_COPY_MAX_SECONDS)
      faults.push(
        `the newest full copy of the ${copy} is ${Math.floor(ageSeconds / 3600)} hours old, over ${FULL_COPY_MAX_SECONDS / 3600} hours`,
      );
  }
  return reading;
}

/** One watch: the status, the two listings, the limits. Always writes its `watch` line, a fault or
 * a watch past its budget included, so a silent watch is the function not running at all. */
export async function runWatch(event: unknown, deps: WatchDeps): Promise<WatchResult> {
  const found: string[] = [];
  const parsed = watchEventSchema.safeParse(event);
  let reading: Awaited<ReturnType<typeof gather>> | null = null;
  if (!parsed.success) found.push("the watch's event names no bucket or no prefix");
  else {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), budgetOf(deps));
    });
    try {
      const done = await Promise.race([gather(parsed.data, deps, found), late]);
      if (done === 'late')
        found.push(`the watch took longer than ${budgetOf(deps) / 1000} seconds`);
      else reading = done;
    } finally {
      clearTimeout(timer);
    }
  }
  // A watch that ran late is read as it stood at the limit: its reading goes on in the background alone.
  const faults = [...found];
  deps.log({ level: 30, time: deps.now(), msg: 'watch', ...reading, faults: faults.length });
  for (const fault of faults) deps.log({ level: 40, time: deps.now(), msg: 'watch fault', fault });
  return { ok: faults.length === 0, faults };
}
