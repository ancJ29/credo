import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runBuild, runFake, runStack } from './cli';
import { builtFake } from './fake';
import { builtArtifacts } from './stack';

/**
 * The built copy a walk run makes once (`pnpm walk-build`) and starts every pass from
 * (`CREDO_BUILT`), on folders made by hand: nothing here builds or starts the product.
 */
let temp: string;
beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'credo-built-test-'));
});
afterAll(() => rm(temp, { recursive: true, force: true }));

const folder = async (name: string, files: string[]) => {
  const dir = join(temp, name);
  for (const file of files) {
    await mkdir(join(dir, file, '..'), { recursive: true });
    await writeFile(join(dir, file), file.endsWith('.html') ? '<div id="root"></div>' : '');
  }
  await mkdir(dir, { recursive: true });
  return dir;
};
const never = () => Promise.reject(new Error('this build must not run'));
/** Runs `use` with CREDO_BUILT set to `dir`, or unset, and puts the variable back. */
async function withBuilt<T>(dir: string | undefined, use: () => Promise<T>) {
  const was = process.env['CREDO_BUILT'];
  if (dir === undefined) delete process.env['CREDO_BUILT'];
  else process.env['CREDO_BUILT'] = dir;
  try {
    return await use();
  } finally {
    if (was === undefined) delete process.env['CREDO_BUILT'];
    else process.env['CREDO_BUILT'] = was;
  }
}
const FETCH_ROOT = `
  fetch(process.env.CREDO_URL + '/').then((page) => page.text()).then((text) => {
    process.exit(text.includes('<div id="root">') ? 5 : 1);
  });`;

describe('a built copy found again', () => {
  it('the stack’s parts are named when one is missing, each by its own name', async () => {
    const all = ['c-storage', 'audit', 'ui/index.html'];
    for (const [i, lacking] of ['c-storage', 'audit', 'the UI'].entries()) {
      const dir = await folder(
        `stack-lacks-${i}`,
        all.filter((_, at) => at !== i),
      );
      await expect(builtArtifacts(dir)).rejects.toThrow(`the built copy ${dir} has no ${lacking}`);
    }
  });

  it('the stack’s paths are read from a whole folder, and nothing is written', async () => {
    const dir = await folder('stack-whole', ['c-storage', 'audit', 'ui/index.html']);

    expect(await builtArtifacts(dir)).toEqual({
      cStorage: join(dir, 'c-storage'),
      audit: join(dir, 'audit'),
      uiDir: join(dir, 'ui'),
      dir,
    });
    expect((await readdir(dir)).sort()).toEqual(['audit', 'c-storage', 'ui']);
  });

  it('the fake’s page is named when it is missing, and found when it is there', async () => {
    const empty = await folder('fake-empty', []);
    const whole = await folder('fake-whole', ['ui-fake/index.html']);

    await expect(builtFake(empty)).rejects.toThrow(`the built copy ${empty} has no fake UI`);
    expect(await builtFake(whole)).toEqual({ uiDir: join(whole, 'ui-fake') });
  });
});

describe('pnpm fake and pnpm stack start from CREDO_BUILT when it is set', () => {
  const printed: string[] = [];
  const out = (line: string) => void printed.push(line);

  it('a built folder is used, never built into again, and kept', async () => {
    const dir = await folder('fake-used', ['ui-fake/index.html']);
    printed.length = 0;

    const status = await withBuilt(dir, () =>
      runFake(['--', process.execPath, '-e', FETCH_ROOT], never, out),
    );

    expect(status).toBe(5);
    expect(printed.join('\n')).toContain(`the fake starts from the built copy in ${dir}`);
    expect(existsSync(join(dir, 'ui-fake/index.html'))).toBe(true);
  });

  it('a folder that lacks a part is refused by name before anything starts, and left as it was', async () => {
    const dir = await folder('fake-lacking', []);
    const stackDir = await folder('stack-lacking', ['audit', 'ui/index.html']);
    printed.length = 0;

    await withBuilt(dir, async () => {
      await expect(runFake(['--', process.execPath, '-e', FETCH_ROOT], never, out)).rejects.toThrow(
        `the built copy ${dir} has no fake UI`,
      );
    });
    await withBuilt(stackDir, async () => {
      await expect(runStack(['--', process.execPath, '-e', '0'], never, out)).rejects.toThrow(
        `the built copy ${stackDir} has no c-storage`,
      );
    });

    expect(printed.join('\n')).not.toContain('is up at');
    expect(await readdir(dir)).toEqual([]);
    expect((await readdir(stackDir)).sort()).toEqual(['audit', 'ui']);
  });

  it('with no folder set, it builds into its own folder as before and removes it after', async () => {
    let built = '';
    const status = await withBuilt(undefined, () =>
      runFake(
        ['--', process.execPath, '-e', FETCH_ROOT],
        async (dir) => {
          built = dir;
          await mkdir(join(dir, 'ui-fake'));
          await writeFile(join(dir, 'ui-fake/index.html'), '<div id="root"></div>');
          return { uiDir: join(dir, 'ui-fake') };
        },
        out,
      ),
    );

    expect(status).toBe(5);
    expect(built).toContain('credo-stack-build-');
    expect(existsSync(built)).toBe(false);
  });
});

describe('pnpm walk-build', () => {
  const printed: string[] = [];
  const out = (line: string) => void printed.push(line);
  const builders = () => {
    const built: string[] = [];
    return {
      built,
      stack: (dir: string) => Promise.resolve(void built.push(`stack ${dir}`)),
      fake: (dir: string) => Promise.resolve(void built.push(`fake ${dir}`)),
    };
  };

  it('builds the stack or the fake into the folder it is given, which it makes, with or without the "--"', async () => {
    const a = builders();
    const dir = join(temp, 'walk-build', 'one');

    const first = await runBuild(['--', 'stack', dir], a, out);
    const second = await runBuild(['fake', dir], a, out);

    expect([first, second]).toEqual([0, 0]);
    expect(a.built).toEqual([`stack ${dir}`, `fake ${dir}`]);
    expect(existsSync(dir)).toBe(true);
  });

  it('refuses a kind it does not know, no folder, a folder that is not absolute and a word too many, building nothing', async () => {
    const a = builders();
    const dir = join(temp, 'walk-build', 'never');
    printed.length = 0;

    const codes = [
      await runBuild(['demo', dir], a, out),
      await runBuild([], a, out),
      await runBuild(['stack'], a, out),
      await runBuild(['stack', 'relative/dir'], a, out),
      await runBuild(['stack', dir, 'more'], a, out),
    ];

    expect(codes).toEqual([2, 2, 2, 2, 2]);
    expect(printed).toEqual(
      Array(5).fill('usage: pnpm walk-build -- stack|fake <absolute folder>'),
    );
    expect(a.built).toEqual([]);
    expect(existsSync(dir)).toBe(false);
  });
});
