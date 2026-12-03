import { BREAK_QUERIES } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { breakNames } from '../../breakNames.mjs';

type Transform = (code: string, id: string) => Promise<string | null>;
const transformOf = (queries: Parameters<typeof breakNames>[0]) =>
  breakNames(queries).transform as unknown as Transform;

describe('the plugin that names the breaks of a stylesheet', () => {
  it('swaps each named query of an @media line for the query of shared, and leaves var() alone', async () => {
    const css =
      '@media (--phone) {\n  .a { color: var(--credo-text); }\n}\n@media (--tablet) and (--x) {}';
    const out = await transformOf({ ...BREAK_QUERIES, x: '(y)' })(css, '/a.module.css');
    expect(out).toBe(
      `@media ${BREAK_QUERIES.phone} {\n  .a { color: var(--credo-text); }\n}\n@media ${BREAK_QUERIES.tablet} and (y) {}`,
    );
  });

  it('reads the record from a function as well, and a sheet with a query string', async () => {
    const out = await transformOf(() => Promise.resolve(BREAK_QUERIES))(
      '@media (--wide) {}',
      '/a.css?used',
    );
    expect(out).toBe(`@media ${BREAK_QUERIES.wide} {}`);
  });

  it('touches no other file and no sheet without a media query', async () => {
    const transform = transformOf(BREAK_QUERIES);
    expect(await transform('@media (--phone) {}', '/a.ts')).toBeNull();
    expect(await transform('.a {}', '/a.css')).toBeNull();
  });

  it('refuses a name that is no break', async () => {
    await expect(transformOf(BREAK_QUERIES)('@media (--nope) {}', '/a.css')).rejects.toThrow(
      'no break named "nope"',
    );
  });
});
