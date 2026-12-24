import { execFileSync } from 'node:child_process';

/** The code a folder holds now, as git reads it: the worktree's top folder, the commit checked out,
 * and whether nothing differs from that commit (an untracked file that is not ignored differs). */
export type Code = { worktree: string; commit: string; clean: boolean };

export function readCode(folder: string): Code {
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: folder, encoding: 'utf8' }).trim();
  return {
    worktree: git('rev-parse', '--show-toplevel'),
    commit: git('rev-parse', 'HEAD'),
    clean: git('status', '--porcelain', '--untracked-files=normal') === '',
  };
}
