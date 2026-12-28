import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ROUTES = new URL('../src/routes/', import.meta.url);

/** How often each route file makes this reason to run a press without asking a step's list. */
const calls = (maker: string) =>
  Object.fromEntries(
    readdirSync(ROUTES)
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .map((file): [string, number] => [
        file,
        readFileSync(new URL(file, ROUTES), 'utf8').split(`${maker}()`).length - 1,
      ])
      .filter(([, count]) => count !== 0),
  );

describe('The presses that ask no list', () => {
  it('asks no list only where the press is the driver’s own or moves no step', () => {
    // a new press with no list is named here, or asks `mustPress`
    expect(calls('byItself')).toEqual({
      'order-return.ts': 1,
      'order-status.ts': 1,
      'reconciliations.ts': 1,
    });
    expect(calls('ownDriver')).toEqual({ 'deliveries.ts': 3 });
  });
});
