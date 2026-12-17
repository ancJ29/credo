import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startProcess } from './processes';
import { until } from '../until-support';

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-keep-test-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

/** Far under the 15 s the child lives on its own, so a child no hook killed is found by the wait. */
const KILLED_WITHIN_MS = 5000;

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Runs `code` as a process of its own and answers what it printed once it has exited. */
const runToExit = (code: string) =>
  new Promise<string>((resolve, reject) => {
    const runner = spawn(
      process.execPath,
      ['--import', import.meta.resolve('tsx'), '--input-type=module', '-e', code],
      { stdio: ['ignore', 'pipe', 'inherit'] },
    );
    let printed = '';
    runner.stdout.on('data', (chunk: Buffer) => (printed += String(chunk)));
    runner.once('error', reject);
    runner.once('exit', () => resolve(printed));
  });

const startAndLeave = (keepOnExit: boolean) =>
  runToExit(`
    import { startProcess } from ${JSON.stringify(fileURLToPath(new URL('./processes.ts', import.meta.url)))};
    // The child ends on its own after 15 s: a check that fails midway leaves nothing for long.
    const started = await startProcess(process.execPath, ['-e', 'setTimeout(() => {}, 15000)'], {
      env: {}, logFile: ${JSON.stringify(join(dir, `left-${keepOnExit}.log`))}, keepOnExit: ${keepOnExit},
    });
    console.log(started.child.pid);
    // A starter that ends while its child runs: the exit hook is what a default child dies by.
    process.exit(0);
  `).then((printed) => Number(printed.trim()));

/** Like `runToExit`, but settles when the runner's output is closed, which is what `| tee` waits
 * for: a child that inherited the runner's output would hold it open until the child ended. */
const runToClose = (code: string) =>
  new Promise<{ ms: number; err: string }>((resolve, reject) => {
    let err = '';
    const began = Date.now();
    const runner = spawn(
      process.execPath,
      ['--import', import.meta.resolve('tsx'), '--input-type=module', '-e', code],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    runner.stdout.resume();
    runner.stderr.on('data', (chunk: Buffer) => (err += String(chunk)));
    runner.once('error', reject);
    runner.once('close', () => resolve({ ms: Date.now() - began, err }));
  });

describe('a child that outlives the process that started it', () => {
  it('is still alive after its starter has exited, and ends when it is signalled', async () => {
    const pid = await startAndLeave(true);
    try {
      expect(pid).toBeGreaterThan(0);
      expect(alive(pid)).toBe(true);
    } finally {
      process.kill(pid, 'SIGKILL');
    }
    await until(() => !alive(pid));
    expect(alive(pid)).toBe(false);
  });

  it('is killed with its starter by default, which keepOnExit alone changes', async () => {
    const pid = await startAndLeave(false);
    // the child ends on its own after 15 s: a kill that does not come must fail here, not pass late
    try {
      await until(() => !alive(pid), 25, KILLED_WITHIN_MS);
      expect(alive(pid)).toBe(false);
    } finally {
      if (alive(pid)) process.kill(pid, 'SIGKILL');
    }
  });

  it('is stopped by stop() like any other child', async () => {
    const started = await startProcess(process.execPath, ['-e', 'setTimeout(() => {}, 15000)'], {
      env: {},
      logFile: join(dir, 'kept.log'),
      keepOnExit: true,
    });

    await started.stop();

    expect(started.child.signalCode).toBe('SIGTERM');
    expect(alive(started.child.pid!)).toBe(false);
  });

  it('does not hold its starter’s output open, so `| tee` returns while the child lives', async () => {
    const log = JSON.stringify(join(dir, 'tee.log'));
    // The child ends on its own after 15 s; the starter is read to have closed long before.
    const { ms, err } = await runToClose(`
      import { startProcess } from ${JSON.stringify(fileURLToPath(new URL('./processes.ts', import.meta.url)))};
      const started = await startProcess(process.execPath, ['-e', 'console.log("noise"); setTimeout(() => {}, 15000)'], {
        env: {}, logFile: ${log}, keepOnExit: true,
      });
      console.error(started.child.pid);
      process.exit(0);
    `);
    const pid = Number(err.trim());
    try {
      expect(pid).toBeGreaterThan(0);
      expect(alive(pid)).toBe(true);
      expect(ms).toBeLessThan(8000);
    } finally {
      process.kill(pid, 'SIGKILL');
    }
  });
});
