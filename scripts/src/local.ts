import { rmdirSync, rmSync } from 'node:fs';
import {
  access,
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { listClients } from '@credo/bff/clients';
import {
  ActivityError,
  type CStorageClient,
  clientCodeSchema,
  createActivityClient,
  type createCStorageClient,
  entryLine,
  readEntriesByTarget,
  recordKeys,
  storedClientSchema,
} from '@credo/shared';
import { type Fills, readShops, setUpShops } from './local-companies';
import {
  type ActivityTarget,
  activityTargetOf,
  type Artifacts,
  type StackFacts,
  type StartedStack,
  type StartOptions,
  type UiRebuild,
} from './stack';
import { type Started, waitUntilUp } from './running/processes';
import type { Code } from './running/source';

/** The three ports of the local environment, fixed so one address is bookmarked and every command
 * finds the others. c-storage's is the one five `ops/` scripts already reserve as "the local
 * stack's port" and refuse to use; the others sit beside it. */
export const LOCAL_PORTS: StackFacts['ports'] = {
  front: 3180,
  cStorage: 3181,
  bff: 3182,
};

/** The audit service's two ports, the keyed one and the open one, fixed beside the three. */
export const LOCAL_AUDIT_PORTS = { keyed: 3184, open: 3185 };

export type LocalPaths = {
  /** Everything the environment keeps, removed as one folder; git-ignored. */
  dir: string;
  handle: string;
  /** The database and the logs of c-storage and the BFF. */
  data: string;
  /** The built c-storage and UI, kept so the standing stack's files outlive the command. */
  build: string;
  /** The keeper's own log. */
  keeperLog: string;
  /** The person's own shops (`local-companies.ts`), beside the environment's folder and never in it:
   * `down` leaves it, and nothing commits it. */
  companies: string;
  /** `up`'s lock, beside the environment's folder and never in it, which `up` and `down` remove: a
   * folder holding one empty file named by the owner's pid. */
  lock: string;
};

export const localPaths = (credoRoot: string): LocalPaths => {
  const dir = join(credoRoot, '.local-env');
  return {
    dir,
    handle: join(dir, 'handle.json'),
    data: join(dir, 'data'),
    build: join(dir, 'build'),
    keeperLog: join(dir, 'keeper.log'),
    companies: join(credoRoot, 'local-companies.json'),
    lock: `${dir}.lock`,
  };
};

/** What one run chose, for the next command to find: where each part listens, which processes hold
 * them, the folder of data, the keys, and the operator's sign-ins. It holds c-storage's keys, so it
 * is written for its owner alone. */
export type Handle = StackFacts & {
  /** The process that keeps the stack standing; ending it takes the whole stack down. */
  keeper: number;
  dataDir: string;
  url: string;
  /** What the operator signs in with, made at the first start. The key's name is kept: a handle
   * written while the copy held a demo company has more under it, and still resumes. */
  demo: {
    operatorLink: string;
    /** The data set's operator's walk passkey, as JSON with its private key: under `pnpm local`
     * alone, kept here (0600, with c-storage's keys) for the front to answer the page's passkey
     * ceremony, and never printed. Absent from a handle written before the front did. */
    operatorPasskey?: string;
  };
  /** The id each shop of the person's file was made under, by code: a shop is made once. */
  made?: Record<string, string>;
  /** How far each shop's making got (`Fills`); a handle written before these notes has none. */
  fills?: Fills;
  /** What the last start said of the shops, for `up` to print. */
  shops?: string[];
  /** Set by `stop`, and by `up` as it takes up a crashed run: the processes are ended and the data
   * is kept to be resumed. A handle without it whose processes are gone is a crashed run. */
  stopped?: { at: string };
};

/** Writes the handle for its owner alone, and never over one that exists: a second stack's
 * handle would hide the first, whose processes would then have no way to be found. */
export async function writeHandle(paths: LocalPaths, handle: Handle) {
  await mkdir(paths.dir, { recursive: true, mode: 0o700 });
  await writeFile(paths.handle, JSON.stringify(handle, null, 2), { flag: 'wx', mode: 0o600 });
  await chmod(paths.handle, 0o600);
}

/** Replaces the handle in one step, for its owner alone: a stopped handle becomes a running one (or
 * the other way) without a moment when neither exists, since its keys are all that opens the data. */
async function replaceHandle(paths: LocalPaths, handle: Handle) {
  const next = `${paths.handle}.next`;
  await writeFile(next, JSON.stringify(handle, null, 2), { mode: 0o600 });
  await chmod(next, 0o600);
  await rename(next, paths.handle);
}

type StorageConnection = Parameters<typeof createCStorageClient>[0];
export type LocalIo = {
  out: (line: string) => void;
  err: (line: string) => void;
  paths: LocalPaths;
  ports: StackFacts['ports'];
  auditPorts: typeof LOCAL_AUDIT_PORTS;
  /** `up`: builds c-storage and the UI into the folder given. */
  build: (dir: string) => Promise<Artifacts>;
  /** `up`: the code this command runs from, which the server is started from. */
  code: () => Code;
  /** `up --watch`: builds the UI again into the folder given at each change of its sources. */
  watchUi: (
    uiDir: string,
    report: (rebuild: UiRebuild) => void,
  ) => Promise<{ close: () => Promise<void> }>;
  /** `up --watch`: settles when a person ends the watcher (Ctrl-C). */
  interrupted: () => Promise<void>;
  /** `up`: runs `cleanup` should a signal end this process (Ctrl-C, SIGTERM), then lets it end;
   * returns what takes that off again. */
  beforeSignalEnds: (cleanup: () => void) => () => void;
  /** `up`: starts the process that keeps the stack standing, free of this one. */
  keeper: () => Promise<Started>;
  /** `up`: the time of day as a person reads it, for "wait until". */
  clock: (afterMs: number) => string;
  /** `up`: how long the build and the start-up may take, and how often a line says they go on. */
  waitMs: number;
  heartbeatMs: number;
  /** The variables of this process: `activity` takes its target from `CREDO_AUDIT` when set. */
  env: Record<string, string | undefined>;
  /** `status` and `activity`: the c-storage client for a target. */
  connect: (target: StorageConnection) => CStorageClient;
  /** `down`: asks a process to end (SIGTERM), never to be killed. */
  signal: (pid: number) => void;
  /** `down`: the command line of a running process, or nothing when it cannot be read. */
  commandOf: (pid: number) => string | undefined;
  /** `down`: every process running, by pid and command line (the whole line, not cut to a window). */
  listProcesses: () => { pid: number; command: string }[];
  /** `down`, and `up`'s failure: how long a process may take to go after it is asked. */
  settleMs: number;
  /** `status`, and `up`'s lock: whether a process of this machine is running. A pid alone is never an answer. */
  alive: (pid: number) => boolean;
  /** `keep`: brings the stack up on the folder and ports given. */
  start: (
    artifacts: Artifacts,
    options: StartOptions & { dataDir: string },
  ) => Promise<StartedStack>;
  /** `keep`: settles when the keeper is asked to end. */
  stopped: Promise<void>;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const USAGE = 'usage: pnpm local up [--watch] | status | activity <code> <record id> | stop | down';

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/** Every failure met here is an Error: a file's, a fetch's, or `waitUntilUp`'s own. */
const messageOf = (error: unknown) => (error as Error).message;

const PARTS = ['front', 'cStorage', 'bff'] as const;
const AUDIT_NAME = 'the audit service';
const AUDIT_READ_NAME = "the audit service's read side";
const PART_NAMES = {
  front: 'the front',
  cStorage: 'c-storage',
  bff: 'the BFF',
};

/** Every port the environment holds, by part: the three, then the audit service's keyed and open. */
const partsOf = ({
  ports,
  auditPorts,
}: Pick<LocalIo, 'ports' | 'auditPorts'>): [string, number][] => [
  ...PARTS.map((part): [string, number] => [PART_NAMES[part], ports[part]]),
  [AUDIT_NAME, auditPorts.keyed],
  [AUDIT_READ_NAME, auditPorts.open],
];

/** The ports among the environment's five that something already listens on, by part, found by
 * binding each. */
async function takenPorts(io: Pick<LocalIo, 'ports' | 'auditPorts'>) {
  const taken: [string, number][] = [];
  for (const [name, port] of partsOf(io)) {
    const free = await new Promise<boolean>((resolve) => {
      const probe = createServer();
      probe.once('error', () => resolve(false));
      probe.listen(port, () => probe.close(() => resolve(true)));
    });
    if (!free) taken.push([name, port]);
  }
  return taken;
}

/** The ports as a line lists them. */
const portList = (io: Pick<LocalIo, 'ports' | 'auditPorts'>) =>
  partsOf(io)
    .map(([, port]) => port)
    .join(', ');

/** Where c-storage keeps the records: an environment without it has no data to resume. */
const recordsOf = (paths: LocalPaths) => join(paths.data, 'records.db');

/** Written into the build folder once the builds are whole: the code they were made from. */
const builtFrom = (dir: string) => join(dir, 'built-from.json');

/** Builds into `dir` and notes what from. A tree that was not clean, or that moved while the build
 * read it, is noted as not clean, which no later code counts as the same. */
async function buildNoted(io: LocalIo, dir: string) {
  const before = io.code();
  await io.build(dir);
  const after = io.code();
  const note: Code = {
    ...after,
    clean: before.clean && after.clean && before.commit === after.commit,
  };
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(builtFrom(dir), JSON.stringify(note));
}

/** Whether the kept builds are whole and were made from the code this command runs from. Every
 * doubt is a no: no note, a note that cannot be read, another worktree or commit, a changed tree. */
async function builtHere(io: LocalIo) {
  const { build } = io.paths;
  for (const part of ['c-storage', 'audit', 'ui']) {
    if (!(await exists(join(build, part)))) return false;
  }
  const note = await noteOf(build);
  const now = io.code();
  return (
    note?.clean === true &&
    now.clean &&
    note.worktree === now.worktree &&
    note.commit === now.commit
  );
}

/** Makes the builds again beside the kept ones, which give way only once the new are whole. */
async function rebuild(io: LocalIo) {
  const { build } = io.paths;
  const next = `${build}.next`;
  try {
    await rm(next, { recursive: true, force: true });
    await buildNoted(io, next);
    await rm(build, { recursive: true, force: true });
    await rename(next, build);
  } catch (error) {
    await rm(next, { recursive: true, force: true });
    throw error;
  }
}

/** What only the environment's own c-storage, audit service and keeper carry in their command
 * lines: the binaries built under its folder, and the keeper started for its root. */
const ownCommands = (paths: LocalPaths) => ({
  cStorage: (command: string) => command.includes(join(paths.build, 'c-storage')),
  audit: (command: string) => command.includes(join(paths.build, 'audit')),
  keeper: (command: string) => command.includes(`local-main.ts keep ${dirname(paths.dir)}`),
});

/** The BFF's command line names no environment, so it is this one's only at the handle's pid. */
const isBff = (command: string) => command.includes('bff/src/main.ts');

/** For a handle no `stop` marked: which of the environment's own processes run now, and whether all
 * four do. Told by their command lines, since after a restart a pid may be another program's. */
function runningOwn(io: LocalIo, handle: Handle) {
  const own = ownCommands(io.paths);
  const list = io.listProcesses();
  const parts: [string, (process: (typeof list)[number]) => boolean][] = [
    ['keeper', ({ command }) => own.keeper(command)],
    ['c-storage', ({ command }) => own.cStorage(command)],
    [AUDIT_NAME, ({ command }) => own.audit(command)],
    ['the BFF', ({ pid, command }) => pid === handle.pids.bff && isBff(command)],
  ];
  return {
    all: parts.every(([, is]) => list.some(is)),
    running: parts.flatMap(([name, is]) => list.filter(is).map(({ pid }) => ({ name, pid }))),
  };
}

/** The pid a lock names, or nothing when nobody holds it. */
async function holderOf(lock: string) {
  const names = await readdir(lock).catch(() => []);
  const name = names.find((entry) => /^\d+$/.test(entry));
  return name === undefined ? undefined : Number(name);
}

/** Takes `up`'s lock, or says why not. The folder is made beside, with its owner's file already in
 * it, and renamed into place, which fails while another's file is there: no lock is ever seen
 * without its owner, and an empty one is nobody's. */
async function takeLock(io: LocalIo) {
  const { lock } = io.paths;
  const mine = await mkdtemp(`${lock}.`);
  await writeFile(join(mine, String(process.pid)), '');
  // Three tries: another may take or leave the lock between two looks.
  for (let tries = 0; tries < 3; tries++) {
    try {
      await rename(mine, lock);
      return true;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code !== 'ENOTEMPTY' && code !== 'EEXIST') {
        await rm(mine, { recursive: true, force: true });
        throw error;
      }
    }
    const pid = await holderOf(lock);
    if (pid === undefined) continue;
    if (io.alive(pid)) break;
    // Only one of two that found the owner gone removes its file, so only one says so.
    if (
      await unlink(join(lock, String(pid))).then(
        () => true,
        () => false,
      )
    ) {
      io.out(`the lock of a pnpm local up that is gone (pid ${pid}) is taken over`);
    }
  }
  await rm(mine, { recursive: true, force: true });
  if (!(await refusedBesideUp(io))) {
    io.err(`the lock ${lock} could not be taken: nothing was changed; remove it and try again`);
  }
  return false;
}

/** Removes this process's own lock, and never another's: its file first, then the folder, which
 * goes only when empty. In one go, since a signal's handler cannot wait. */
function releaseLock(lock: string) {
  rmSync(join(lock, String(process.pid)), { force: true });
  try {
    rmdirSync(lock);
  } catch {
    // not there, or another's
  }
}

/** Whether a running `up` holds the lock, said when it does: a second `up` would empty the first
 * one's build, a `stop` or `down` pull the environment from under it. */
async function refusedBesideUp(io: LocalIo) {
  const pid = await holderOf(io.paths.lock);
  if (pid === undefined || !io.alive(pid)) return false;
  io.err(`a pnpm local up is running (pid ${pid}): nothing was changed`);
  io.err(
    `wait for it, or end it with Ctrl-C in its terminal; if pid ${pid} is no pnpm local up, remove ${io.paths.lock}`,
  );
  return true;
}

/** The note of the kept builds, or nothing when there is none that reads. */
async function noteOf(dir: string): Promise<Partial<Code> | null> {
  try {
    return JSON.parse(await readFile(builtFrom(dir), 'utf8')) as Partial<Code> | null;
  } catch {
    return null;
  }
}

/** `pnpm local up --watch`: stays in the foreground rebuilding the UI into the folder the standing
 * stack's front serves, one line a rebuild, until Ctrl-C, which ends the watcher alone. */
async function watchFront(io: LocalIo, url: string) {
  const uiDir = join(io.paths.build, 'ui');
  // From here the screens follow the sources as they are saved, so no commit names them. The note
  // goes again at each rebuild, lest an `up` in another terminal has written one since.
  const forget = () => rm(builtFrom(io.paths.build), { force: true });
  await forget();
  io.out(`watching the UI's sources (ui/); each saved change is rebuilt into ${uiDir}`);
  io.out(`reload ${url} to see it; a rebuild takes a few seconds`);
  io.out(
    'Ctrl-C stops the watcher only: the stack keeps running, and pnpm local stop stops it, keeping its data',
  );
  let watcher: { close: () => Promise<void> };
  try {
    watcher = await io.watchUi(uiDir, (rebuild) => {
      void forget();
      if (rebuild.ok) {
        io.out(`${io.clock(0)} rebuilt the UI in ${(rebuild.ms / 1000).toFixed(1)} s`);
      } else {
        io.err(`${io.clock(0)} the UI did not build, still watching: ${rebuild.message}`);
      }
    });
  } catch (error) {
    io.err(`the watcher did not start: ${messageOf(error)}`);
    return 1;
  }
  await io.interrupted();
  await watcher.close();
  io.out('the watcher is stopped; the stack keeps running');
  return 0;
}

/** `pnpm local up`: builds, starts the keeper and returns once the front answers, leaving the stack
 * standing and a handle behind. With `--watch` it then stays, rebuilding the UI at each change; on a
 * stack already up it starts the watcher alone. One `up` at a time, by the lock, which is given back
 * before the watcher starts. */
async function up(io: LocalIo, flags: string[]) {
  const unknown = flags.filter((flag) => flag.startsWith('-') && flag !== '--watch');
  if (unknown.length > 0) {
    io.err(`unknown flag ${unknown.join(' ')}`);
    io.err(USAGE);
    return 2;
  }
  if (!(await takeLock(io))) return 2;
  // The local copy has no commit stamped into it: its screens say when they were built, and each
  // watched rebuild anew (`ui/builtAt.ts`).
  io.env['CREDO_BUILD_TIME'] = 'on';
  const release = () => releaseLock(io.paths.lock);
  const forget = io.beforeSignalEnds(release);
  let result: number | { watch: string };
  try {
    result = await bringUp(io, flags.includes('--watch'));
  } finally {
    release();
    forget();
  }
  return typeof result === 'number' ? result : await watchFront(io, result.watch);
}

/** `up` under its lock: an exit code, or the address whose screens are then watched. */
async function bringUp(io: LocalIo, watch: boolean) {
  const { paths, ports } = io;
  const taken = await takenPorts(io);
  const alreadyUp = () => {
    io.err(`the environment is already up: its handle is ${paths.handle}`);
    io.err('nothing was changed; run pnpm local status to see what is up');
    return 2;
  };
  // A handle that `stop` marked is not a running environment: it is data to resume. One it did not
  // mark is a running environment, or what a crash or a restart of the machine left of one.
  let stopped: Handle | null = null;
  let crashed: Handle | null = null;
  if (await exists(paths.handle)) {
    const read = readableHandle(await readFile(paths.handle, 'utf8'), paths);
    if (typeof read === 'string') return alreadyUp();
    if (read.stopped) stopped = read;
    else {
      let own: ReturnType<typeof runningOwn>;
      try {
        own = runningOwn(io, read);
      } catch (error) {
        io.err(
          `the processes could not be listed (${messageOf(error)}), so it cannot be told whether the environment still runs: nothing was changed`,
        );
        return 2;
      }
      if (watch && own.running.length > 0 && (await exists(join(paths.build, 'ui')))) {
        io.out(
          'the environment is already up: only the watcher starts, nothing is rebuilt or restarted',
        );
        return { watch: read.url };
      }
      if (own.all) return alreadyUp();
      if (own.running.length > 0 || taken.length > 0) {
        io.err('the environment was not stopped and not all of it is gone: nothing was changed');
        for (const { name, pid } of own.running) io.err(`${name} (pid ${pid}) is still running`);
        for (const [part, port] of taken) io.err(`port ${port} (${part}) is taken`);
        io.err(
          'run pnpm local stop, then pnpm local up; a port another program holds has to be freed first',
        );
        return 2;
      }
      if (!(await exists(recordsOf(paths)))) {
        io.err(
          `the environment was not stopped, and its data is not whole: ${recordsOf(paths)} is missing`,
        );
        io.err(
          'nothing was changed; pnpm local down deletes every company on this copy, your shops included, with what is left of the data, and pnpm local up then makes a new one',
        );
        return 2;
      }
      crashed = read;
    }
  }
  if (taken.length > 0) {
    for (const [part, port] of taken) io.err(`port ${port} (${part}) is taken`);
    io.err('nothing was changed; run pnpm local status to see what is up');
    return 2;
  }
  const shops = await readShops(paths.companies);
  if (typeof shops === 'string') {
    io.err(shops);
    io.err('nothing was changed');
    return 2;
  }
  const resuming = crashed !== null || (stopped !== null && (await exists(recordsOf(paths))));
  const current = resuming && (await builtHere(io));
  if (crashed) {
    io.out('the environment had not been stopped (a crash or a restart): it is resumed');
  }
  const bound = `this may take up to ${io.waitMs / 1000} s, until ${io.clock(io.waitMs)}`;
  io.out(
    !resuming
      ? `${stopped ? 'the stopped environment’s data is not intact, so it starts new: ' : ''}building c-storage and the UI, then starting the stack: ${bound}`
      : current
        ? `resuming the stopped environment: its data is kept, and nothing is rebuilt since the code is the same; ${bound}`
        : `resuming the stopped environment: its data is kept; its storage and screens may not be of this code, so they are built again first; ${bound}`,
  );
  // Read before a rebuild writes over it: which folder's code ran the data last.
  const ranFrom = resuming ? await noteOf(paths.build) : null;
  const beat = setInterval(() => io.out('still working'), io.heartbeatMs);
  if (resuming && !current) {
    try {
      await rebuild(io);
    } catch (error) {
      clearInterval(beat);
      io.err(`the new build failed: ${messageOf(error)}`);
      io.err('the environment and its data are left as they were; pnpm local up tries again');
      return 1;
    }
  }
  let keeper: Started | null = null;
  let handle: Handle;
  try {
    if (resuming) {
      // The keeper takes up a handle marked stopped, so a crashed run's is marked now.
      if (crashed) await replaceHandle(paths, { ...crashed, stopped: { at: io.clock(0) } });
      await rm(paths.keeperLog, { force: true });
    } else {
      // A folder left by a run whose removal failed holds a stale log and data: nothing stands on it.
      await rm(paths.dir, { recursive: true, force: true });
      await mkdir(paths.dir, { recursive: true, mode: 0o700 });
      await buildNoted(io, paths.build);
    }
    keeper = await io.keeper();
    await waitUntilUp(`http://localhost:${ports.front}/`, keeper, 'the stack', io.waitMs);
    handle = JSON.parse(await readFile(paths.handle, 'utf8')) as Handle;
  } catch (error) {
    // The wait for the keeper to end is bounded and keeps printing: a keeper that will not go
    // is named and left, with its folder, rather than waited on in silence.
    const ended = keeper
      ? await Promise.race([keeper.stop().then(() => true), sleep(io.settleMs).then(() => false)])
      : true;
    clearInterval(beat);
    // A resumed environment's data is not this run's to remove: it stays, stopped, for the next try.
    if (ended && !resuming) await rm(paths.dir, { recursive: true, force: true });
    io.err(`the environment did not come up: ${messageOf(error)}`);
    if (resuming) {
      // A build that did not come up never ran the data: its note keeps naming the folder that did,
      // as not clean, so the next `up` builds again.
      if (!current) {
        if (ranFrom) {
          await writeFile(builtFrom(paths.build), JSON.stringify({ ...ranFrom, clean: false }));
        } else await rm(builtFrom(paths.build), { force: true });
      }
      const other = ranFrom?.worktree === io.code().worktree ? undefined : ranFrom?.worktree;
      io.err(
        `its data is kept. To keep every company, run pnpm local up from the worktree that last ran it${other ? ` (${other})` : ''}: older code cannot read what newer code wrote`,
      );
      io.err(
        'only if that cannot be done: pnpm local down, which deletes every company on this copy, your shops included; pnpm local up then makes a new one',
      );
    }
    if (!ended) {
      io.err(
        `the keeper (pid ${keeper!.child.pid}) did not end in ${io.settleMs / 1000} s and is left running with ${paths.dir}: end it with kill ${keeper!.child.pid}, then run pnpm local ${resuming ? 'up again' : 'down, which deletes this new copy'}`,
      );
    }
    return 1;
  }
  clearInterval(beat);
  io.out(`the environment is up at ${handle.url}`);
  for (const line of handle.shops ?? []) io.out(line);
  if (handle.demo.operatorPasskey) {
    io.out(
      `the operator signs in at ${handle.url}/operator with the sign-in button alone: this local stack answers for its passkey, and no device is asked`,
    );
  }
  io.out(
    `the invited operator joins by ${handle.demo.operatorLink}, which makes a real passkey on this device`,
  );
  return watch ? { watch: handle.url } : 0;
}

/** `pnpm local keep`, started by `up` and never by a person: stands the stack up on the fixed
 * ports, publishes the handle, says it is listening, and takes the stack down when asked to end.
 * It removes nothing it did not write: the data folder is `down`'s. */
async function keep(io: LocalIo) {
  const { paths, ports, auditPorts } = io;
  let stack: StartedStack | null = null;
  let status = 0;
  try {
    await mkdir(paths.data, { recursive: true, mode: 0o700 });
    // A handle `stop` marked holds the keys that open the data: the stack starts again on it.
    const before = (await exists(paths.handle))
      ? readableHandle(await readFile(paths.handle, 'utf8'), paths)
      : null;
    const resume = typeof before === 'object' && before?.stopped ? before : null;
    stack = await io.start(
      {
        cStorage: join(paths.build, 'c-storage'),
        audit: join(paths.build, 'audit'),
        uiDir: join(paths.build, 'ui'),
        dir: paths.build,
      },
      {
        dataDir: paths.data,
        ports,
        auditPorts,
        localCopy: true,
        ...(resume && {
          resume: {
            internalAccessKey: resume.cStorage.internalAccessKey,
            superAdminKey: resume.cStorage.superAdminKey,
            service: resume.service,
            auditKey: resume.audit.key,
            demo: resume.demo,
          },
        }),
      },
    );
    const handle: Handle = {
      ...stack.facts,
      keeper: process.pid,
      dataDir: stack.dataDir,
      url: stack.url,
      demo: {
        operatorLink: stack.operatorLink,
        ...(stack.operatorPasskey && { operatorPasskey: stack.operatorPasskey }),
      },
      ...(resume?.made && { made: resume.made }),
      ...(resume?.fills && { fills: resume.fills }),
    };
    await (resume ? replaceHandle : writeHandle)(paths, handle);
    let { made = {}, fills = {} } = handle;
    const shops = await setUpShops({
      storage: stack.storage,
      path: paths.companies,
      origin: stack.url,
      made,
      fills,
      // the product's own log, written at each act's time; a long history takes longer than one change does
      days: {
        activity: createActivityClient({
          baseUrl: stack.facts.audit.url,
          key: stack.facts.audit.key,
          timeoutMs: 30_000,
        }),
        photos: stack.photos,
      },
      note: (now, filled) =>
        replaceHandle(paths, { ...handle, made: (made = now), fills: (fills = filled) }),
    });
    await replaceHandle(paths, { ...handle, made, fills, shops });
    io.out(`listening: the stack stands at ${stack.url}`);
    await io.stopped;
  } catch (error) {
    io.err(`the stack did not stay up: ${messageOf(error)}`);
    status = 1;
  }
  await stack?.stop();
  return status;
}

/** Whether `url` answers with `status`, the part's own answer to a request. */
const answers = (url: string, status: number, headers: Record<string, string> = {}) =>
  fetch(url, { headers }).then(
    (reply) => reply.status === status,
    () => false,
  );

const targetOfHandle = (handle: Handle): StorageConnection => ({
  baseUrl: handle.cStorage.url,
  internalAccessKey: handle.cStorage.internalAccessKey,
  serviceCode: handle.service.code,
  accessKey: handle.service.accessKey,
});

/** `pnpm local status`: one line a part. A part is up only when it answers on its own port with
 * its own answer and the process the handle names for it is running: a pid alone, or a stranger
 * answering on the port, is not an answer. */
async function status(io: LocalIo) {
  const { paths } = io;
  if (!(await exists(paths.handle))) {
    io.out('nothing is up: there is no handle');
    return 0;
  }
  const handle = JSON.parse(await readFile(paths.handle, 'utf8')) as Handle;
  if (handle.stopped) {
    io.out(
      `the environment is stopped (since ${handle.stopped.at}) and its data is kept: pnpm local up resumes it, pnpm local down deletes it`,
    );
    return 0;
  }
  const { ports, pids } = handle;
  const checks: [string, number, Promise<boolean>, number][] = [
    [
      PART_NAMES.cStorage,
      ports.cStorage,
      answers(`${handle.cStorage.url}/health`, 200),
      pids.cStorage,
    ],
    [
      PART_NAMES.bff,
      ports.bff,
      // Up means it answers and refuses a stranger: no key is sent, and a 200 would be a back end
      // that answers a call that did not come through the front door.
      answers(`http://127.0.0.1:${ports.bff}/api/config`, 403),
      pids.bff,
    ],
    [PART_NAMES.front, ports.front, answers(`${handle.url}/`, 200), handle.keeper],
    [
      AUDIT_NAME,
      Number(new URL(handle.audit.url).port),
      answers(`${handle.audit.url}/health`, 200),
      pids.audit,
    ],
    [
      AUDIT_READ_NAME,
      Number(new URL(handle.audit.readUrl).port),
      answers(`${handle.audit.readUrl}/health`, 200),
      pids.audit,
    ],
  ];
  let allUp = true;
  let storageUp = false;
  for (const [name, port, answered, pid] of checks) {
    const up = (await answered) && io.alive(pid);
    allUp &&= up;
    if (name === PART_NAMES.cStorage) storageUp = up;
    io.out(`${name}: ${up ? 'up' : 'DOWN'} on port ${port}`);
  }
  if (storageUp) {
    const tenants = await listClients(io.connect(targetOfHandle(handle)));
    io.out(`tenants: ${tenants.length}`);
  }
  return allUp ? 0 : 1;
}

/**
 * `pnpm local activity <client code> <record id>`: one record's entries, newest first, one line each:
 * the time, the person, what was done, and a customer's name before and after. The client's code
 * becomes its minted id through c-storage, a read token is minted for that client alone, and the
 * entries are read through the audit service's open listener. The target is `CREDO_AUDIT` (which
 * `pnpm stack` hands a command) when set, and the handle's otherwise. No key or token is printed.
 * The service has no read of a client's every entry, only by record and by person, so a record id
 * is asked for.
 */
async function activity(io: LocalIo, code: string | undefined, recordId: string | undefined) {
  if (!clientCodeSchema.safeParse(code).success || !recordId) {
    io.err(`${USAGE}: a client code and a record id are both needed`);
    return 2;
  }
  let target: ActivityTarget;
  try {
    if (io.env['CREDO_AUDIT']) {
      target = JSON.parse(io.env['CREDO_AUDIT']) as ActivityTarget;
    } else if (await exists(io.paths.handle)) {
      target = activityTargetOf(JSON.parse(await readFile(io.paths.handle, 'utf8')) as Handle);
    } else {
      io.err('there is nowhere to read: no CREDO_AUDIT in the environment and no handle');
      return 2;
    }
  } catch (error) {
    io.err(messageOf(error));
    return 2;
  }
  try {
    const found = await io.connect(target.storage).getRecord(recordKeys.client(code!));
    if (!found) {
      io.err(`${code} is not a client here: nothing was read`);
      return 2;
    }
    const connection = { timeoutMs: 5000 };
    const token = await createActivityClient({
      ...connection,
      baseUrl: target.audit.url,
      key: target.audit.key,
    }).mintToken(storedClientSchema.parse(found.data).id);
    const entries = await readEntriesByTarget(
      { ...connection, readUrl: target.audit.readUrl, token },
      recordId,
    );
    if (entries.length === 0) io.out('no entries');
    for (const entry of entries) io.out(entryLine(entry));
    return 0;
  } catch (error) {
    io.err(
      error instanceof ActivityError
        ? `the entries were not read: ${error.message}`
        : `the entries were not read: ${messageOf(error)}`,
    );
    return 1;
  }
}

/** The handle as `down` may trust it: a message when it is not one, since a handle is a file
 * anyone can write, and what it names is about to be signalled and deleted. */
function readableHandle(text: string, paths: LocalPaths): Handle | string {
  let found: Partial<Handle> | null;
  try {
    found = JSON.parse(text) as Partial<Handle> | null;
  } catch {
    return 'it is not JSON';
  }
  const pid = (value: unknown) => Number.isInteger(value) && (value as number) > 1;
  if (
    !found ||
    !pid(found.keeper) ||
    !pid(found.pids?.cStorage) ||
    !pid(found.pids?.audit) ||
    !pid(found.pids?.bff)
  ) {
    return 'it does not name the four processes';
  }
  if (found.dataDir !== paths.data) {
    return `its data folder is ${String(found.dataDir)}, not ${paths.data}, the only folder this command removes`;
  }
  return found as Handle;
}

type Ended = {
  ours: [string, number, (command: string) => boolean][];
  strangers: Set<number>;
  reasons: Map<number, string>;
};

/** Asks each process the handle names to end, one line each, and waits for it to go. A process is
 * signalled only while its command line still is the stack's; what could not be proved or would not
 * go is in `reasons`, what a stranger holds now in `strangers`. Never a kill. */
async function endProcesses(io: LocalIo, handle: Handle | null): Promise<Ended> {
  const { paths } = io;
  const own = ownCommands(paths);
  const ours: [string, number, (command: string) => boolean][] = handle
    ? [
        ['keeper', handle.keeper, (command) => command.includes('local-main.ts')],
        ['c-storage', handle.pids.cStorage, own.cStorage],
        [AUDIT_NAME, handle.pids.audit, own.audit],
        ['the BFF', handle.pids.bff, isBff],
      ]
    : [];
  const strangers = new Set<number>();
  const reasons = new Map<number, string>();
  for (const [name, pid, isOurs] of ours) {
    if (!io.alive(pid)) {
      io.out(`${name} (pid ${pid}): was not running`);
      continue;
    }
    const command = io.commandOf(pid);
    if (command !== undefined && !isOurs(command)) {
      // The stack's process is gone and the number is another program's now: not ours to touch.
      strangers.add(pid);
      io.out(`${name} (pid ${pid}): already gone; that number is now ${command}, left alone`);
      continue;
    }
    if (command === undefined) {
      io.out(
        `${name} (pid ${pid}): left alone, its command could not be read to prove it is the stack's`,
      );
      reasons.set(pid, "is running and could not be proved the stack's");
      continue;
    }
    io.signal(pid);
    for (let waited = 0; io.alive(pid) && waited < io.settleMs; waited += 25) await sleep(25);
    if (io.alive(pid)) {
      io.out(`${name} (pid ${pid}): asked to end, still running after ${io.settleMs / 1000} s`);
      reasons.set(pid, 'is still running');
    } else {
      io.out(`${name} (pid ${pid}): stopped`);
    }
  }
  return { ours, strangers, reasons };
}

/** The read-back of the processes: each one read again, gone or named. */
function readBackProcesses(io: LocalIo, { ours, strangers, reasons }: Ended, stillThere: string[]) {
  for (const [name, pid] of ours) {
    if (strangers.has(pid)) io.out(`  ${name}: gone (pid ${pid} is another program's now)`);
    // Alive here means the stop phase gave it a reason: the others are gone or are strangers.
    else if (io.alive(pid)) {
      io.out(`  ${name}: FOUND, pid ${pid} is running`);
      stillThere.push(`${name} (pid ${pid}) ${reasons.get(pid)!}`);
    } else io.out(`  ${name}: gone`);
  }
}

/**
 * `pnpm local down`: takes the environment down and proves it by reading back, never by its own
 * exit. It acts only on what it can prove is its own: the folders it removes are the ones under the
 * environment's folder, whatever the handle says, and a process is signalled only when its command
 * line is still the one the stack started. Each process is asked to end and then read to be gone;
 * one that will not go is named and everything is left as it was. Exit 0 every reading found
 * nothing left, 1 something is still there and named, 2 refused for a handle it cannot trust.
 */
async function down(io: LocalIo) {
  const { paths } = io;
  if (await refusedBesideUp(io)) return 2;
  const kept = await exists(paths.dir);
  if (!(await exists(paths.handle))) {
    if (!kept) {
      io.out('there is no handle and no environment folder: nothing is up, nothing was changed');
      return 0;
    }
    // Without a handle the processes are found by what only the environment's own can carry in
    // their command lines.
    const own = ownCommands(paths);
    let running: { pid: number; command: string }[];
    try {
      running = io
        .listProcesses()
        .filter(
          ({ command }) => own.cStorage(command) || own.audit(command) || own.keeper(command),
        );
    } catch (error) {
      io.err(
        `there is no handle, and the processes could not be listed (${messageOf(error)}): the folder ${paths.dir} is kept; free ports ${portList(io)}, then run pnpm local down`,
      );
      return 1;
    }
    if (running.length > 0) {
      for (const { pid, command } of running) io.out(`pid ${pid} is running: ${command}`);
      io.err(
        `down: NOT cleared: there is no handle, but these processes of the environment are still writing into ${paths.dir}, which is kept; end them with kill ${running.map(({ pid }) => pid).join(' ')} and run pnpm local down again (the BFF, if it is up, shows as a held port 3182 afterwards)`,
      );
      return 1;
    }
    io.out(
      'there is no handle and no process of the environment: only the environment folder is removed',
    );
  }
  let handle: Handle | null = null;
  if (await exists(paths.handle)) {
    const read = readableHandle(await readFile(paths.handle, 'utf8'), paths);
    if (typeof read === 'string') {
      io.err(`the handle at ${paths.handle} cannot be trusted: ${read}; nothing was changed`);
      return 2;
    }
    handle = read;
  }

  const stillThere: string[] = [];
  const { ours, strangers, reasons } = await endProcesses(io, handle);
  if (reasons.size === 0) {
    try {
      await rm(paths.dir, { recursive: true, force: true });
    } catch (error) {
      stillThere.push(`the environment folder could not be removed: ${messageOf(error)}`);
    }
  } else io.out('nothing was removed: a process may still use the data');

  io.out('read back after the teardown:');
  readBackProcesses(io, { ours, strangers, reasons }, stillThere);
  const holding = await takenPorts(io);
  for (const [part, port] of holding) {
    io.out(`  port ${port} (${part}): FOUND, something is listening`);
    stillThere.push(`port ${port} (${part}) is held by something`);
  }
  if (holding.length === 0) {
    io.out(`  ports ${portList(io)}: nothing is listening`);
  }
  for (const [what, path] of [
    ['data folder and its database', paths.data],
    ['build folder', paths.build],
    ['handle', paths.handle],
  ] as const) {
    if (await exists(path)) {
      io.out(`  ${what}: FOUND at ${path}`);
      stillThere.push(`${what} is still at ${path}`);
    } else {
      io.out(`  ${what}: gone`);
    }
  }
  if (stillThere.length === 0) {
    io.out('down: everything is cleared');
    return 0;
  }
  io.err(`down: NOT cleared: ${[...new Set(stillThere)].join('; ')}`);
  return 1;
}

/**
 * `pnpm local stop`: ends the processes and keeps everything else, then marks the handle stopped so
 * that nothing mistakes it for a crashed run and `up` resumes it. It signals under the same
 * ownership guard as `down` and reads back that each process is gone and the five ports are free,
 * and that the data and the build are still there. Exit 0 stopped, 1 not, 2 a handle it cannot trust.
 */
async function stop(io: LocalIo) {
  const { paths } = io;
  if (await refusedBesideUp(io)) return 2;
  if (!(await exists(paths.handle))) {
    io.out('nothing is up: there is no handle, so there is nothing to stop');
    return 0;
  }
  const read = readableHandle(await readFile(paths.handle, 'utf8'), paths);
  if (typeof read === 'string') {
    io.err(`the handle at ${paths.handle} cannot be trusted: ${read}; nothing was changed`);
    return 2;
  }
  if (read.stopped) {
    io.out(`the environment is stopped already (since ${read.stopped.at}) and its data is kept`);
    return 0;
  }
  const stillThere: string[] = [];
  const ended = await endProcesses(io, read);
  if (ended.reasons.size > 0)
    io.out('the handle is left as it was: a process may still use the data');
  io.out('read back after the stop:');
  readBackProcesses(io, ended, stillThere);
  const holding = await takenPorts(io);
  for (const [part, port] of holding) {
    io.out(`  port ${port} (${part}): FOUND, something is listening`);
    stillThere.push(`port ${port} (${part}) is held by something`);
  }
  if (holding.length === 0) {
    io.out(`  ports ${portList(io)}: nothing is listening`);
  }
  if (await exists(recordsOf(paths))) {
    io.out('  data folder and its database: kept');
  } else {
    io.out(`  data folder and its database: MISSING at ${recordsOf(paths)}`);
    stillThere.push('data folder and its database is missing, so there is nothing to resume');
  }
  // A missing build is no loss: `up` makes it again.
  io.out(
    (await exists(join(paths.build, 'c-storage')))
      ? '  build folder: kept'
      : '  build folder: not there; the next pnpm local up builds it again',
  );
  if (stillThere.length > 0) {
    io.err(`stop: NOT stopped: ${[...new Set(stillThere)].join('; ')}`);
    return 1;
  }
  await replaceHandle(paths, { ...read, stopped: { at: io.clock(0) } });
  io.out(
    'stop: the environment is stopped and its data is kept; pnpm local up resumes it, pnpm local down deletes it',
  );
  return 0;
}

/**
 * The local environment's commands. `up` leaves the stack standing after it returns; `keep` is the
 * process `up` leaves behind to hold it. Exit 0 done, 1 a failure, 2 refused before anything was
 * acted on or a verb that cannot be read.
 */
export async function runLocal(argv: string[], io: LocalIo): Promise<number> {
  if (argv[0] === 'up') return await up(io, argv.slice(1));
  if (argv[0] === 'status') return await status(io);
  if (argv[0] === 'stop') return await stop(io);
  if (argv[0] === 'down') return await down(io);
  if (argv[0] === 'activity') return await activity(io, argv[1], argv[2]);
  if (argv[0] === 'keep') return await keep(io);
  io.err(USAGE);
  return 2;
}
