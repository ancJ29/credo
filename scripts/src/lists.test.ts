import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LEFT_OUT, LISTED, runLists } from './lists';

const ROOT = join(import.meta.dirname, '..', '..');
const listed = Object.entries(LISTED).flatMap(([folder, files]) =>
  files.map((file) => `${folder}/${file}`),
);

/** A test that reads the tree: it reads files, and finds them from its own place or its package's. */
const READS =
  /readFileSync|readdirSync|readFile\(|readdir\(|globSync|import\.meta\.glob|\?raw|execFileSync|spawnSync/;
const FROM_THE_TREE = /import\.meta|__dirname|process\.cwd\(\)/;

describe('the lists command', () => {
  it('holds every test file that reads the tree’s files, or leaves it out with its reason', () => {
    const tests = execFileSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '*.test.ts', '*.test.tsx'],
      { cwd: ROOT, encoding: 'utf8' },
    )
      .split('\0')
      .filter(Boolean);
    const reading = tests.filter((path) => {
      const text = readFileSync(join(ROOT, path), 'utf8');
      return READS.test(text) && FROM_THE_TREE.test(text);
    });
    expect(reading).toContain('scripts/src/words.test.ts');
    expect(reading.filter((path) => !listed.includes(path) && !(path in LEFT_OUT))).toEqual([]);
    expect([...listed, ...Object.keys(LEFT_OUT)].filter((path) => !tests.includes(path))).toEqual(
      [],
    );
    expect(listed.filter((path) => path in LEFT_OUT)).toEqual([]);
  });

  it('runs every package after a red, names a file that is gone, and exits 1', async () => {
    const ran: string[] = [];
    const out: string[] = [];
    const code = await runLists(
      [['a', 'b'], ['c']],
      { a: ['one.test.ts'], b: ['two.test.ts', 'gone.test.ts'], c: ['three.test.ts'] },
      {
        exists: (path) => path !== 'b/gone.test.ts',
        run: (folder, files) => {
          ran.push(`${folder} ${files.join(' ')}`);
          return Promise.resolve({ code: folder === 'a' ? 1 : 0, output: `${folder} said` });
        },
        out: (text) => out.push(text),
      },
    );
    expect(code).toBe(1);
    expect(ran.sort()).toEqual(['a one.test.ts', 'b two.test.ts', 'c three.test.ts']);
    expect(out).toEqual([
      'a said',
      'a: RED: vitest exit 1',
      'b: RED: no such file b/gone.test.ts',
      'c: green',
    ]);
  });

  it('is red for a listed package that no lane runs', async () => {
    const out: string[] = [];
    const code = await runLists(
      [['a']],
      { a: ['one.test.ts'], b: ['two.test.ts'] },
      {
        exists: () => true,
        run: () => Promise.resolve({ code: 0, output: '' }),
        out: (text) => out.push(text),
      },
    );
    expect(code).toBe(1);
    expect(out).toEqual(['a: green', 'b: RED: no lane runs it']);
  });

  it('starts no run for a package whose every listed file is gone', async () => {
    const run = vi.fn(() => Promise.resolve({ code: 0, output: '' }));
    const out: string[] = [];
    const code = await runLists(
      [['a']],
      { a: ['gone.test.ts'] },
      { exists: () => false, run, out: (text) => out.push(text) },
    );
    expect(code).toBe(1);
    expect(run).not.toHaveBeenCalled();
    expect(out).toEqual(['a: RED: no such file a/gone.test.ts']);
  });

  it('exits 0 when every package is green', async () => {
    const code = await runLists(
      [['a']],
      { a: ['one.test.ts'] },
      {
        exists: () => true,
        run: () => Promise.resolve({ code: 0, output: '' }),
        out: () => {},
      },
    );
    expect(code).toBe(0);
  });
});
