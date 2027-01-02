import { type ChildProcess, spawn } from 'node:child_process';
import { open, readFile } from 'node:fs/promises';
import { type AddressInfo, createServer, type Server } from 'node:net';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A port nothing listens on now. Another process may take it before the child binds, which the
 * child reports by exiting, and `waitUntilUp` then says so with the child's own log
 * (`startOnDrawnPorts` draws again then). */
export function freePort() {
  return new Promise<number>((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

/** `count` ports nothing listens on now, all different: the probes are held open together and
 * closed after, so no port is handed twice (`freePort()` called in a row can, on Linux). */
export async function freePorts(count: number) {
  const probes = await Promise.all(
    Array.from(
      { length: count },
      () =>
        new Promise<Server>((resolve, reject) => {
          const probe = createServer();
          probe.once('error', reject);
          probe.listen(0, '127.0.0.1', () => resolve(probe));
        }),
    ),
  );
  const ports = probes.map((probe) => (probe.address() as AddressInfo).port);
  await Promise.all(probes.map((probe) => new Promise<void>((done) => probe.close(() => done()))));
  return ports;
}

/** What a server says of a port it could not bind: Node's code, and Go's words. */
const PORT_TAKEN = /EADDRINUSE|address already in use/i;

/**
 * Runs `start`, which starts a server and waits for it, on the ports `given` by the caller, or else
 * on ports `draw` finds free now. A drawn port can be taken before the server binds it: a start
 * refused for that is made once more, on ports drawn again. Any other failure, a second refusal, and
 * a port the caller gave that is taken are passed on.
 */
export async function startOnDrawnPorts<P, T>(
  given: P | undefined,
  draw: () => Promise<P>,
  start: (ports: P) => Promise<T>,
): Promise<T> {
  if (given !== undefined) return start(given);
  try {
    return await start(await draw());
  } catch (error) {
    if (!PORT_TAKEN.test((error as Error).message)) throw error;
    return start(await draw());
  }
}

export type Started = { child: ChildProcess; logFile: string; stop: () => Promise<void> };

/** The one part of this process's environment a child is given: where the machine keeps its temp
 * files, which the loader that runs the BFF writes its cache into. */
const TEMP_FOLDER = ['TMPDIR', 'TMP', 'TEMP'];

/** A child whose output goes to `logFile`, stopped by `stop()` or, if this process dies first, at
 * its exit. It runs in the `env` given and the temp folder's variables, and nothing else of this
 * process's environment, so a key this process holds (the super-admin key, a cloud login) is
 * never inherited by accident. */
export async function startProcess(
  command: string,
  args: string[],
  options: {
    env: Record<string, string>;
    logFile: string;
    /** The child is its own session leader and this process no longer waits for it or kills it at
     * its exit: it outlives the command that started it, and only `stop()` or a signal ends it. */
    keepOnExit?: boolean;
  },
): Promise<Started> {
  const log = await open(options.logFile, 'a');
  const child = spawn(command, args, {
    env: {
      ...Object.fromEntries(
        TEMP_FOLDER.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])),
      ),
      ...options.env,
    },
    stdio: ['ignore', log.fd, log.fd],
    detached: options.keepOnExit === true,
  });
  await log.close();
  if (options.keepOnExit) child.unref();
  /* v8 ignore next -- untested: the hook runs only on a normal exit of this process, a crash with the child still up; no test outlives its own process */
  const killAtExit = () => child.kill('SIGKILL');
  if (!options.keepOnExit) process.once('exit', killAtExit);
  return {
    child,
    logFile: options.logFile,
    stop: async () => {
      process.off('exit', killAtExit);
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    },
  };
}

/** A promise that settles once this process gets any one of `signals`, which it then holds: the
 * default (ending the process) is replaced for them until it is called again. */
export function signalled(signals: readonly NodeJS.Signals[]) {
  return new Promise<void>((resolve) => {
    for (const signal of signals) process.once(signal, () => resolve());
  });
}

/** Runs `cleanup` when a signal that ends this process arrives, then lets that signal end it as it
 * would have. Returns what takes the handlers off again. */
export function beforeSignalEnds(
  cleanup: () => void,
  signals: readonly NodeJS.Signals[] = ['SIGINT', 'SIGTERM', 'SIGHUP'],
) {
  const off = () => void signals.forEach((signal) => process.off(signal, end));
  const end = (signal: NodeJS.Signals) => {
    off();
    cleanup();
    process.kill(process.pid, signal);
  };
  signals.forEach((signal) => process.on(signal, end));
  return off;
}

/** What each server the stack starts logs once it has bound its port. */
const LISTENING = /listening/i;

/** Waits until `url` answers with a success (or with `status`, where one is given) and the child has logged that it is listening, or says
 * why it never did: the child's exit and the end of its log, or the time spent. The log line is
 * what proves the answer is the child's own: a stranger already on the port answers too, and the
 * child, unable to bind, never logs it. */
export async function waitUntilUp(
  url: string,
  started: Started,
  what: string,
  timeoutMs = 20_000,
  headers: Record<string, string> = {},
  status?: number,
) {
  for (let waited = 0; waited < timeoutMs; waited += 25) {
    if (started.child.exitCode !== null) {
      const log = await readFile(started.logFile, 'utf8');
      throw new Error(`${what} exited ${started.child.exitCode}: ${log.trim().slice(-600)}`);
    }
    if (LISTENING.test(await readFile(started.logFile, 'utf8'))) {
      const reply = await fetch(url, { headers }).catch(() => null);
      if (reply && (status === undefined ? reply.ok : reply.status === status)) return;
    }
    await sleep(25);
  }
  throw new Error(`${what} did not answer ${url} in ${timeoutMs / 1000} s`);
}
