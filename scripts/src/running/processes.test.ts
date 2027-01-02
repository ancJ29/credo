import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { type AddressInfo, createServer } from 'node:net';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  beforeSignalEnds,
  freePort,
  freePorts,
  signalled,
  startOnDrawnPorts,
  startProcess,
  waitUntilUp,
} from './processes';
import { until } from '../until-support';

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-processes-test-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

const node = (script: string, name: string) =>
  startProcess(process.execPath, ['-e', script], { env: {}, logFile: join(dir, `${name}.log`) });

describe('child processes', () => {
  it('finds a port that can be bound', async () => {
    const port = await freePort();
    const server = createServer();

    await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));

    server.close();
    expect(port).toBeGreaterThan(0);
  });

  it('finds several ports at once that are all different', async () => {
    const ports = await freePorts(32);

    expect(ports).toHaveLength(32);
    expect(new Set(ports).size).toBe(32);
    expect(ports.every((port) => port > 0)).toBe(true);
  });

  it('stops a running child, and stopping a child that has gone is harmless', async () => {
    const started = await node('setInterval(() => {}, 1000)', 'running');

    await started.stop();
    expect(started.child.signalCode).toBe('SIGTERM');
    await started.stop();
  });

  it('gives a child the environment it is given, the temp folder, and nothing else of this process’s own', async () => {
    const realTemp = process.env['TMPDIR'];
    process.env['CREDO_TEST_SECRET'] = 'must-not-reach-the-child';
    process.env['TMPDIR'] = '/the/temp/folder';
    try {
      const started = await startProcess(
        process.execPath,
        [
          '-e',
          "console.log(['seen', process.env.CREDO_TEST_SECRET ?? '', process.env.GIVEN, process.env.TMPDIR].join(':'))",
        ],
        { env: { GIVEN: 'yes' }, logFile: join(dir, 'env.log') },
      );
      await new Promise((resolve) => started.child.once('exit', resolve));

      expect(await readFile(started.logFile, 'utf8')).toBe('seen::yes:/the/temp/folder\n');
    } finally {
      delete process.env['CREDO_TEST_SECRET'];
      if (realTemp === undefined) delete process.env['TMPDIR'];
      else process.env['TMPDIR'] = realTemp;
    }
  });

  it('does not take a stranger on the port for the child: it must log that it is listening', async () => {
    const stranger = createHttpServer((_, response) => response.end('ok'));
    await new Promise<void>((resolve) => stranger.listen(0, '127.0.0.1', resolve));
    const { port } = stranger.address() as AddressInfo;
    const started = await node('setInterval(() => {}, 1000)', 'not-listening');
    try {
      await expect(
        waitUntilUp(`http://127.0.0.1:${port}/`, started, 'the test server', 200),
      ).rejects.toThrow('the test server did not answer');
    } finally {
      await started.stop();
      await new Promise((resolve) => stranger.close(resolve));
    }
  });

  it('waits until the url answers', async () => {
    const port = await freePort();
    const started = await node(
      `require('http').createServer((_, r) => r.end('ok')).listen(${port}, '127.0.0.1', () => console.log('listening'))`,
      'serving',
    );
    try {
      await waitUntilUp(`http://127.0.0.1:${port}/`, started, 'the test server');
    } finally {
      await started.stop();
    }
  });

  it('says why a child never came up: it exited, with the end of its log', async () => {
    const started = await node("console.log('could not bind'); process.exit(3)", 'exits');

    await expect(waitUntilUp('http://127.0.0.1:1/', started, 'the test server')).rejects.toThrow(
      /the test server exited 3: could not bind/,
    );
  });

  it('says why a child never came up: it logged that it is listening, and the url still does not answer', async () => {
    const started = await node("console.log('listening'); setInterval(() => {}, 1000)", 'deaf');
    try {
      await expect(
        waitUntilUp('http://127.0.0.1:1/', started, 'the test server', 200),
      ).rejects.toThrow('the test server did not answer http://127.0.0.1:1/ in 0.2 s');
    } finally {
      await started.stop();
    }
  });

  it('says why a child never came up: it never answered', async () => {
    const started = await node('setInterval(() => {}, 1000)', 'silent');
    try {
      await expect(
        waitUntilUp('http://127.0.0.1:1/', started, 'the test server', 100),
      ).rejects.toThrow('the test server did not answer http://127.0.0.1:1/ in 0.1 s');
    } finally {
      await started.stop();
    }
  });

  it('cleans up at a signal, once, then sends it on to itself; taken off, it does neither', () => {
    const kill = vi.spyOn(process, 'kill').mockImplementation(() => true);
    const cleanup = vi.fn();
    try {
      beforeSignalEnds(cleanup, ['SIGUSR2', 'SIGWINCH']);
      process.emit('SIGWINCH', 'SIGWINCH');
      process.emit('SIGUSR2', 'SIGUSR2');

      expect(cleanup).toHaveBeenCalledOnce();
      expect(kill).toHaveBeenCalledExactlyOnceWith(process.pid, 'SIGWINCH');

      beforeSignalEnds(cleanup, ['SIGUSR2'])();
      expect(process.listenerCount('SIGUSR2')).toBe(0);
    } finally {
      kill.mockRestore();
    }
  });

  it.each(['SIGINT', 'SIGTERM', 'SIGHUP'] as const)(
    'cleans up before %s ends the process, which it still does',
    async (signal) => {
      const marker = join(dir, `${signal}.cleaned`);
      const script = join(dir, `${signal}.mjs`);
      await writeFile(
        script,
        `import { writeFileSync } from 'node:fs';
         import { beforeSignalEnds } from ${JSON.stringify(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), 'processes.ts')).href)};
         beforeSignalEnds(() => writeFileSync(${JSON.stringify(marker)}, 'cleaned'));
         console.log('ready');
         setTimeout(() => {}, 20000);`,
      );
      const started = await startProcess(
        process.execPath,
        ['--import', import.meta.resolve('tsx'), script],
        { env: {}, logFile: join(dir, `${signal}.log`) },
      );
      try {
        // a child that dies first says why in its log, which the failure then shows
        await until(async () => {
          const log = await readFile(started.logFile, 'utf8');
          if (started.child.exitCode !== null) throw new Error(log);
          return log.includes('ready');
        });
        const exited = new Promise((resolve) => started.child.once('exit', resolve));
        started.child.kill(signal);
        await exited;

        expect(started.child.signalCode).toBe(signal);
        expect(await readFile(marker, 'utf8')).toBe('cleaned');
      } finally {
        await started.stop();
      }
    },
  );

  it('settles at the first of the signals it is given, whichever it is', async () => {
    const first = signalled(['SIGUSR2', 'SIGWINCH']);
    const second = signalled(['SIGUSR2', 'SIGWINCH']);
    process.emit('SIGWINCH', 'SIGWINCH');
    await expect(first).resolves.toBeUndefined();
    await expect(second).resolves.toBeUndefined();
    const third = signalled(['SIGUSR2']);
    process.emit('SIGUSR2', 'SIGUSR2');
    await expect(third).resolves.toBeUndefined();
  });
});

describe('a server started on a port drawn before it binds', () => {
  /** A server on `port`, as the stack starts its own: waited for, and stopped at once when up. */
  const server = async (port: number) => {
    const started = await node(
      `require('http').createServer((_, r) => r.end('ok')).listen(${port}, '127.0.0.1', () => console.log('listening'))`,
      `drawn-${port}`,
    );
    try {
      await waitUntilUp(`http://127.0.0.1:${port}/`, started, 'the drawn server');
    } finally {
      await started.stop();
    }
    return port;
  };

  /** Runs `use` with a port another server holds. */
  async function withTaken(use: (port: number) => Promise<void>) {
    const other = createHttpServer();
    await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
    try {
      await use((other.address() as AddressInfo).port);
    } finally {
      await new Promise((resolve) => other.close(resolve));
    }
  }

  it('draws again and starts once more where another took the port', () =>
    withTaken(async (taken) => {
      const free = await freePort();
      const draw = vi.fn().mockResolvedValueOnce(taken).mockResolvedValueOnce(free);

      expect(await startOnDrawnPorts<number, number>(undefined, draw, server)).toBe(free);
      expect(draw).toHaveBeenCalledTimes(2);
    }));

  it('stops at the second taken port', () =>
    withTaken(async (taken) => {
      const draw = vi.fn().mockResolvedValue(taken);

      await expect(startOnDrawnPorts<number, number>(undefined, draw, server)).rejects.toThrow(
        'EADDRINUSE',
      );
      expect(draw).toHaveBeenCalledTimes(2);
    }));

  it('reads a Go server’s words for a taken port as Node’s', async () => {
    const start = vi
      .fn()
      .mockRejectedValueOnce(new Error('listen tcp 127.0.0.1:1: bind: address already in use'))
      .mockResolvedValueOnce('up');

    expect(await startOnDrawnPorts(undefined, freePort, start)).toBe('up');
  });

  it('starts once on any other failure', async () => {
    const start = vi.fn().mockRejectedValue(new Error('the BFF exited 1: invalid environment'));

    await expect(startOnDrawnPorts(undefined, freePort, start)).rejects.toThrow(
      'invalid environment',
    );
    expect(start).toHaveBeenCalledOnce();
  });

  it('never moves a port the caller gave', () =>
    withTaken(async (taken) => {
      const draw = vi.fn();

      await expect(startOnDrawnPorts<number, number>(taken, draw, server)).rejects.toThrow(
        'EADDRINUSE',
      );
      expect(draw).not.toHaveBeenCalled();
    }));
});
