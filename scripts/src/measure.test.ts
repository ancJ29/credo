import { beforeAll, describe, expect, it, vi } from 'vitest';
import { countingHop, runMeasure, type Size } from './measure';
import { freePort } from './running/processes';
import { listening } from './stack';

const TEN: Size = { products: 10, customers: 10, days: 7, ordersADay: 2, imported: 10 };

/** One run of the command, with what it printed. */
async function run({
  argv = [],
  size = TEN,
  interrupt = new AbortController().signal,
}: { argv?: string[]; size?: Size; interrupt?: AbortSignal } = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const status = await runMeasure(
    argv,
    { out: (line) => out.push(line), err: (line) => err.push(line), interrupt },
    { size, beatMs: 200 },
  );
  return { status, out, err };
}

/** The table's cells, its rule left out. */
const cellsOf = (out: string[]) =>
  out
    .filter((line) => line.startsWith('|') && !line.startsWith('| --'))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
const numberOf = (cell: string) => Number(cell.replaceAll(',', ''));

describe('pnpm measure', () => {
  let whole: Awaited<ReturnType<typeof run>>;
  beforeAll(async () => {
    whole = await run();
  });

  it('prints the table of a company of ten, each measure with the numbers that are its own', () => {
    const { status, out, err } = whole;
    expect(err).toEqual([]);
    expect(status).toBe(0);
    const [head, ...rows] = cellsOf(out);
    expect(head).toEqual([
      'Measure',
      'Calls to c-storage',
      'Writes',
      'Bytes to the browser',
      'ms',
      'Bytes to the file',
    ]);
    expect(rows.map(([name]) => name)).toEqual([
      'First read of 10 products',
      'A check that finds no change, the old way',
      'A check that finds no change, the new way',
      'One product saved',
      'An import of 10 products',
      'A week of 2 orders a day, read again unchanged, the old way',
      'A week of 2 orders a day, read again unchanged, the new way',
      "The schema check of the 10 products' copy, the first time",
      'The same check again',
    ]);
    const [first, old, unchanged, saved, imported, oldWeek, week, ...checks] = rows;
    const reads = [first, old, unchanged, oldWeek, week];
    for (const [, calls, writes, bytes, ms] of [...reads, saved, imported]) {
      expect(numberOf(calls)).toBeGreaterThan(0);
      expect(numberOf(bytes)).toBeGreaterThan(0);
      expect(numberOf(ms)).toBeGreaterThan(0);
      expect(numberOf(writes)).toBeLessThanOrEqual(numberOf(calls));
    }
    // a read writes nothing, a save and an import write
    for (const [, , writes] of reads) expect(writes).toBe('0');
    for (const [, , writes] of [saved, imported]) expect(numberOf(writes)).toBeGreaterThan(0);
    expect(numberOf(old[3])).toBeLessThan(numberOf(first[3]));
    // a call a day, each with the sign-in's own reads, beside the one call for the seven
    expect(numberOf(oldWeek[1])).toBe(7 * numberOf(old[1]));
    expect(numberOf(week[1])).toBe(numberOf(unchanged[1]));
    // only the save says what reached the file: a page or more of this save's own, not what the seeding left
    expect(numberOf(saved[5])).toBeGreaterThan(4096);
    expect(numberOf(saved[5])).toBeLessThan(100 * 4096);
    for (const row of [...reads, imported]) expect(row[5]).toBe('-');
    for (const [, calls, writes, bytes, ms, written] of checks) {
      expect([calls, writes, bytes, written]).toEqual(['-', '-', '-', '-']);
      expect(numberOf(ms)).toBeGreaterThanOrEqual(0);
    }
  });

  it('says under the table which call each way of a check is', () => {
    expect(whole.out.at(-1)).toBe(
      'The old way is one GET /api/copies/<list>?version=<held> for each copy held, each answered "no change"; the new way is one POST /api/copies for all of them.',
    );
  });

  it('says before it starts what it makes and when it ends, then what it is doing while it waits', () => {
    const { out } = whole;
    expect(out[0]).toMatch(
      /^measuring a company of 10 products, 10 customers and 7 days of 2 orders, on a stack of its own; it ends by \d\d:\d\d:\d\d at the latest$/,
    );
    expect(out[1]).toMatch(/^\d\d:\d\d:\d\d building c-storage$/);
  });

  it('ends 1 at the first call the app refuses, named with its status', async () => {
    // an order of no customer
    const { status, out, err } = await run({ size: { ...TEN, customers: 0 } });
    expect(status).toBe(1);
    expect(cellsOf(out)).toEqual([]);
    expect(err).toEqual([
      expect.stringMatching(
        /^measure stopped while adding the orders: 0 of 14: POST \/api\/orders answered 400/,
      ),
    ]);
  });

  it('ends 1 at an answer that does not open, naming the call', async () => {
    const real = fetch;
    vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) =>
      String(input).endsWith('/api/request')
        ? Promise.resolve(new Response('not sealed'))
        : real(input, init),
    );
    try {
      const { status, err } = await run();
      expect(status).toBe(1);
      expect(err).toEqual([expect.stringMatching(/: POST \/api\/\S+: the answer did not open$/)]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('ends 1 when it is interrupted, saying so', async () => {
    const { status, err } = await run({ interrupt: AbortSignal.abort(new Error('a signal')) });
    expect(status).toBe(1);
    expect(err).toEqual(['measure stopped while making the company: a signal']);
  });

  it('refuses an argument with its usage, 2, and starts nothing', async () => {
    const { status, out, err } = await run({ argv: ['now'] });
    expect(status).toBe(2);
    expect(out).toEqual([]);
    expect(err).toEqual(['usage: pnpm measure (it takes no argument)']);
  });
});

describe('the counting hop', () => {
  it('cuts a call it cannot pass on', async () => {
    const hop = countingHop(`http://127.0.0.1:${await freePort()}`);
    const { port } = await listening(hop.server);
    try {
      await expect(fetch(`http://127.0.0.1:${port}/api/records/demo/a`)).rejects.toThrow();
      expect(hop.count).toEqual({ calls: 1, writes: 0 });
    } finally {
      await new Promise((resolve) => hop.server.close(resolve));
    }
  });
});
