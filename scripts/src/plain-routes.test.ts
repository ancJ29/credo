import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PLAIN_ROUTES } from '@credo/shared';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string) => readFileSync(`${ROOT}${path}`, 'utf8');

/** The route's fixed part, up to its first parameter: `/api/pictures/:code/:kind` is `/api/pictures/`. */
const prefixes = PLAIN_ROUTES.map((route) => route.url.slice(0, route.url.indexOf(':'))).sort();

describe('the shell holds the plain routes shared names', () => {
  it('shared names only GETs, which is all edge_plain_route answers', () => {
    expect(PLAIN_ROUTES.map((route) => route.method)).toEqual(PLAIN_ROUTES.map(() => 'GET'));
  });

  it('ops/lib.sh’s edge_plain_route lists the same routes', () => {
    const body = /^edge_plain_route\(\) \{\n([\s\S]*?)\n\}/m.exec(read('ops/lib.sh'))?.[1] ?? '';
    const listed = [...body.matchAll(/(\/api\/[a-z-]+\/)\*/g)].map((match) => match[1]).sort();
    expect(listed).toEqual(prefixes);
  });

  it('the stand-in edge in ops/test.sh refuses a plain call to every other /api/ route and none of these', () => {
    const line =
      /^ {4}return on\(\) and .*startswith\(\((.*)\)\)$/m.exec(read('ops/test.sh'))?.[1] ?? '';
    const listed = [...line.matchAll(/'(\/api\/[a-z-]+\/)'/g)].map((match) => match[1]).sort();
    expect(listed).toEqual(prefixes);
  });
});
