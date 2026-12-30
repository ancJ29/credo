// @vitest-environment node
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, type Rollup } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { builtAtPlugin } from '../builtAt';

let root: string;

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'credo-built-at-')));
  await writeFile(
    join(root, 'index.html'),
    '<html><head></head><body><script type="module" src="/main.js"></script></body></html>',
  );
  await writeFile(join(root, 'main.js'), 'console.log(1);');
});

afterEach(() => rm(root, { recursive: true, force: true }));

const page = () => readFile(join(root, 'dist', 'index.html'), 'utf8');
const builtAt = (html: string) => /<meta name="credo-built-at" content="([^"]+)">/.exec(html)?.[1];

async function built(env: Record<string, string>) {
  await build({ root, configFile: false, logLevel: 'silent', plugins: [builtAtPlugin(env)] });
  return builtAt(await page());
}

describe('builtAtPlugin', () => {
  it('writes the time into a build stamped with a commit, and into one told to, and into no other', async () => {
    expect(Date.parse((await built({ CREDO_BUILD: 'abc' }))!)).toBeGreaterThan(0);
    expect(await built({ CREDO_BUILD_TIME: 'on' })).toBeDefined();
    expect(await built({})).toBeUndefined();
    expect(await built({ CREDO_BUILD: 'abc', CREDO_BUILD_TIME: 'off' })).toBeUndefined();
  });

  it('writes a new time at a watched rebuild', async () => {
    const watcher = (await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [builtAtPlugin({ CREDO_BUILD_TIME: 'on' })],
      // Polling: the file system's own events do not reach a sandboxed process. Vite reads
      // `chokidar` there, which its type does not name.
      build: { watch: { chokidar: { usePolling: true, interval: 100 } } as Rollup.WatcherOptions },
    })) as Rollup.RollupWatcher;
    let ends = 0;
    watcher.on('event', (event) => {
      if (event.code === 'BUNDLE_END') ends += 1;
    });
    try {
      await expect.poll(() => ends, { timeout: 10_000 }).toBeGreaterThan(0);
      const first = builtAt(await page())!;
      const before = ends;
      await writeFile(join(root, 'main.js'), 'console.log(2);');
      await expect.poll(() => ends, { timeout: 10_000 }).toBeGreaterThan(before);
      expect(Date.parse(builtAt(await page())!)).toBeGreaterThan(Date.parse(first));
    } finally {
      await watcher.close();
    }
  }, 30_000);
});
