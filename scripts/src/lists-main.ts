import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LISTED, runLists } from './lists.ts';

/** `pnpm lists`: binds `lists.ts`'s `runLists` to vitest and the terminal. */
const ROOT = join(import.meta.dirname, '..', '..');

/** The lanes and each lane's vitest workers: 4 in all, which keeps the Mac usable. */
const LANES = [
  { folders: ['ui'], workers: 2 },
  { folders: ['bff'], workers: 1 },
  { folders: ['visual', 'scripts', 'shared', 'site'], workers: 1 },
];

const started = Date.now();
process.exitCode = await runLists(
  LANES.map((lane) => lane.folders),
  LISTED,
  {
    exists: (path) => existsSync(join(ROOT, path)),
    run: (folder, files) =>
      new Promise((resolve) => {
        const { workers } = LANES.find((lane) => lane.folders.includes(folder))!;
        const child = spawn(
          'pnpm',
          ['exec', 'vitest', 'run', ...files, `--maxWorkers=${workers}`],
          { cwd: join(ROOT, folder) },
        );
        let output = '';
        child.stdout.on('data', (part: Buffer) => (output += part.toString()));
        child.stderr.on('data', (part: Buffer) => (output += part.toString()));
        child.on('close', (code) => resolve({ code: code ?? 1, output }));
      }),
    out: (text) => console.log(text),
  },
);
console.log(`lists: ${((Date.now() - started) / 1000).toFixed(1)} s`);
