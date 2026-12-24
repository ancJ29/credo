import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readCode } from './source';

let repo: string;
const git = (...args: string[]) =>
  execFileSync(
    'git',
    ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args],
    { cwd: repo, encoding: 'utf8' },
  ).trim();

beforeEach(async () => {
  repo = await realpath(await mkdtemp(join(tmpdir(), 'credo-source-test-')));
  git('init', '--quiet');
  await writeFile(join(repo, '.gitignore'), 'ignored\n');
  await writeFile(join(repo, 'code'), 'one');
  git('add', '.');
  git('commit', '--quiet', '-m', 'one');
});
afterEach(() => rm(repo, { recursive: true, force: true }));

describe('the code a folder holds', () => {
  it('names the worktree and the commit, clean, from any folder inside it', async () => {
    await mkdir(join(repo, 'inner'));
    await writeFile(join(repo, 'ignored'), 'no part of the code');

    expect(readCode(join(repo, 'inner'))).toEqual({
      worktree: repo,
      commit: git('rev-parse', 'HEAD'),
      clean: true,
    });
  });

  it('is not clean with a changed file or a new one', async () => {
    await writeFile(join(repo, 'code'), 'two');
    expect(readCode(repo).clean).toBe(false);

    git('checkout', '--quiet', 'code');
    await writeFile(join(repo, 'new'), 'untracked');
    git('config', 'status.showUntrackedFiles', 'no');
    expect(readCode(repo).clean).toBe(false);
  });
});
