import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO = join(import.meta.dirname, '..', '..');

/** The workspace's packages (the list under `packages:` in pnpm-workspace.yaml) that have a `test` script: the ones the whole gate runs. */
const PACKAGES = (
  readFileSync(join(REPO, 'pnpm-workspace.yaml'), 'utf8')
    .split(/\n(?=\S)/)
    .find((block) => block.startsWith('packages:')) ?? ''
)
  .split('\n')
  .flatMap((line) => /^\s+-\s+(\S+)\s*$/.exec(line)?.[1] ?? [])
  .filter(
    (pkg) =>
      typeof (
        JSON.parse(readFileSync(join(REPO, pkg, 'package.json'), 'utf8')) as {
          scripts?: Record<string, string>;
        }
      ).scripts?.test === 'string',
  );

/** Every test file of the packages the whole gate runs, and the helpers beside them (bff/tests, ui/tests). */
function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' || entry.name.startsWith('.') ? [] : testFiles(path);
    }
    return /\.(test\.)?tsx?$/.test(entry.name) &&
      (/\.test\./.test(entry.name) || /\/tests\//.test(path))
      ? [path]
      : [];
  });
}

const files = PACKAGES.flatMap((pkg) => testFiles(join(REPO, pkg))).filter(
  (path) => !path.endsWith('gate-beside-demo.test.ts'),
);
const at = (path: string) => relative(REPO, path);
/** The demo's folder and entry, spelled apart so this file never names them in one piece. */
const DEMO_FOLDER = ['.local', 'env'].join('-');
const DEMO_ENTRY = ['local', 'main'].join('-');

/**
 * The whole gate (ops/gate.sh) runs beside `pnpm local up --watch`, whose ports are fixed (3180 to 3185,
 * `LOCAL_PORTS` and `LOCAL_AUDIT_PORTS`) and whose folder is `<credo root>/.local-env`. A test that binds one
 * of those ports, or reads that folder, would meet the demo; the gate's own servers take port 0 or a
 * `freePort()` and a folder of their own under the temp folder.
 */
describe('the whole gate beside a running demo', () => {
  it('reads the test files of every workspace package that has a test script, and none without one', () => {
    expect(PACKAGES).toEqual(expect.arrayContaining(['ui', 'bff']));
    expect(files.length).toBeGreaterThan(100);
  });

  it('binds no fixed port in any test: a server listens on port 0 or on a free port it was handed', () => {
    const fixed = files.flatMap((path) =>
      [
        ...readFileSync(path, 'utf8').matchAll(
          /\.listen\(\s*([1-9]\d*|LOCAL_\w+|\{[^}]*port:\s*[1-9]\d*)/g,
        ),
      ].map((found) => `${at(path)}: ${found[0]}`),
    );
    expect(fixed).toEqual([]);
  });

  it('names the demo’s folder and its entry in no test, so none of them reads or starts the demo', () => {
    const meeting = files.filter((path) => {
      const text = readFileSync(path, 'utf8');
      return (
        text.includes(DEMO_FOLDER) ||
        new RegExp(`from '[^']*/${DEMO_ENTRY}'|import\\('[^']*${DEMO_ENTRY}`).test(text)
      );
    });
    expect(meeting.map(at)).toEqual([]);
  });

  it('gives every local-environment test a root of its own under the temp folder', () => {
    const roots = files.flatMap((path) =>
      [...readFileSync(path, 'utf8').matchAll(/localPaths\(([^)]*)\)/g)]
        .filter((found) => found[1] !== 'root')
        .map((found) => `${at(path)}: ${found[0]}`),
    );
    expect(roots).toEqual([]);
    for (const path of files.filter((file) =>
      readFileSync(file, 'utf8').includes('localPaths(root)'),
    )) {
      expect(readFileSync(path, 'utf8'), at(path)).toMatch(
        /root = await mkdtemp\(join\(tmpdir\(\)/,
      );
    }
  });
});
