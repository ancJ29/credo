import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPlainKey } from '@credo/bff/env';
import { buildAudit, buildCStorage } from '@credo/bff/tests/build';
import {
  type BodyEncoding,
  type CStorageClient,
  createActivityClient,
  FRONT_DOOR_HEADER,
  joinLinkPath,
  KEPT_CODES,
  ROUTES,
} from '@credo/shared';
import { DEMO_CODE, DEMO_MORE_EMPLOYEES, OPERATOR_NAME } from '@credo/shared/demo';
import { build, type Rollup } from 'vite';
import { createFront } from './running/front';
import { createPhotoStore, newPhotoKey, type PhotoSink } from './running/photo-store';
import { ROOT_NAME, seedClient, seedDemo, seedOperators } from './generator';
import { newKey, startStore } from './local-store';
import {
  freePort,
  freePorts,
  startOnDrawnPorts,
  startProcess,
  waitUntilUp,
} from './running/processes';
import { createSeeding, logToStderr } from './seeding';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const UI_DIR = join(ROOT, 'ui');

export type Artifacts = { cStorage: string; audit: string; uiDir: string; dir: string };

/**
 * What the stack runs, built from the checkout: c-storage and the audit service as binaries for this machine, and the
 * UI's files. Built once and started as often as needed. Both go into `dir`, never into the
 * checkout: Vite empties its output folder first, and a running stack's front serves from it.
 */
export async function buildArtifacts(dir: string): Promise<Artifacts> {
  const cStorage = join(dir, 'c-storage');
  const audit = join(dir, 'audit');
  const uiDir = join(dir, 'ui');
  await buildCStorage(cStorage);
  await buildAudit(audit);
  await build({ root: UI_DIR, logLevel: 'warn', build: { outDir: uiDir, emptyOutDir: true } });
  return { cStorage, audit, uiDir, dir };
}

/** What a watched rebuild of the UI came to. */
export type UiRebuild = { ok: true; ms: number } | { ok: false; message: string };

/**
 * Vite's build in watch mode on the UI's sources, writing into `uiDir`, the folder a standing stack's
 * front serves. `emptyOutDir` is off: the front reads each file as asked, so a folder emptied
 * for a rebuild would answer 404 to a reload; a rebuild overwrites the files it makes, and the
 * hashed assets of an earlier build stay until `down`. `report` is told of each build, the first
 * included, and of an error without the watcher ending. `close` stops the watcher.
 */
export async function watchUi(uiDir: string, report: (rebuild: UiRebuild) => void) {
  const watcher = (await build({
    root: UI_DIR,
    logLevel: 'silent',
    build: { outDir: uiDir, emptyOutDir: false, watch: {} },
  })) as Rollup.RollupWatcher;
  let startedAt = Date.now();
  watcher.on('event', (event) => {
    if (event.code === 'BUNDLE_START') startedAt = Date.now();
    else if (event.code === 'BUNDLE_END') {
      report({ ok: true, ms: Date.now() - startedAt });
      void event.result.close();
    } else if (event.code === 'ERROR') {
      report({ ok: false, message: event.error.message });
      void event.result?.close();
    }
  });
  return { close: () => watcher.close() };
}

/** Whether `file` is a file there. */
export const isFile = (file: string) =>
  stat(file).then(
    (found) => found.isFile(),
    () => false,
  );

/**
 * What `buildArtifacts` made, found again in `dir` (a run that builds once and starts the stack many
 * times, `CREDO_BUILT`): refuses by name the part that is not there, and never writes.
 */
export async function builtArtifacts(dir: string): Promise<Artifacts> {
  const artifacts = {
    cStorage: join(dir, 'c-storage'),
    audit: join(dir, 'audit'),
    uiDir: join(dir, 'ui'),
    dir,
  };
  for (const [name, file] of [
    ['c-storage', artifacts.cStorage],
    ['audit', artifacts.audit],
    ['the UI (ui/index.html)', join(artifacts.uiDir, 'index.html')],
  ]) {
    if (!(await isFile(file))) throw new Error(`the built copy ${dir} has no ${name}`);
  }
  return artifacts;
}

export type RunningStack = {
  /** The front, where a browser goes. */
  url: string;
  /** The demo client's code, whose link is `/login?client-code=<code>`; empty on the local copy,
   * which holds no demo company (as its `rootPassword`, `people` and `seedUrl` are). */
  clientCode: string;
  rootName: string;
  /** Known to this process and to whoever it hands it to; stored nowhere readable. */
  rootPassword: string;
  /** The data set's active operator, whose two passkeys are the fake's. */
  operatorName: string;
  /** That operator's session, kept on a device in place of a sign-in: a passkey ceremony would
   * stamp today on a passkey the list shows. Known to this process and to whoever it hands it to. */
  operatorHandle: string;
  /** One of that operator's two passkeys as a walk can touch it, minted per stack: the credential's id
   * and user handle (base64url) and its private key (PKCS8, base64), as JSON. Handed to a command
   * once, never printed or committed. Under `pnpm local` alone it is also kept in the 0600 handle,
   * and the front uses it to answer the page's passkey ceremony; no other stack keeps it. */
  operatorPasskey: string;
  /** The invited operator's one-time link to make their first passkey,
   * `<address>/operator/join#<token>`, made by the active one. Known to this process and to whoever
   * it hands it to; stored only as its hash. */
  operatorLink: string;
  /** The data set's people with a sign-in, each with the first password the generator made, by
   * code. Known to this process and to whoever it hands it to; stored nowhere readable. */
  people: Record<string, string>;
  /** The plain key of an `on` stack (its BFF's gate takes it in place of the sealed body); none where the body encoding is off. */
  plainKey?: string;
  /** `POST` here makes another client from the data set and answers its code and passwords:
   * the full run opens each screen on one. Loopback only, up while the stack is. */
  seedUrl: string;
  /** The folder the stack keeps its database and logs in, removed when the stack goes down. */
  dataDir: string;
  /** Where `pnpm local activity` reads an entry from and how it finds the client's id: the audit
   * service's addresses and key, and c-storage's. Handed to a command once, never printed. */
  activityTarget: ActivityTarget;
  /** The BFF's own c-storage service, for `pnpm local`'s shops and `pnpm measure`, which write in this
   * process. Never handed to a command. */
  storage: CStorageClient;
  /** Where the seed's pictures go: the photo stand-in's settings and its way in. Never handed to a
   * command. */
  photos: PhotoSink;
  /** Each box beyond the home box, by name: the BFF's service on a store of its own, so a test or a
   * command reads what the stack wrote there. Never handed to a command. */
  boxes: Record<string, CStorageClient>;
};

/** The boxes `pnpm stack` runs besides the home box: one, `b2`, so the operator's form has a real second box. */
export const STACK_BOXES = ['b2'];

/** Listens on loopback alone, on a free port or the one given, and answers where it is bound. */
export const listening = (server: Server, port = 0) =>
  new Promise<AddressInfo>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve(server.address() as AddressInfo);
    });
  });

/** What a command needs to print one client's entries: the audit service's keyed and open
 * addresses and its key, and the c-storage that maps a client's code to its minted id. */
export type ActivityTarget = {
  audit: { url: string; readUrl: string; key: string };
  storage: { baseUrl: string; internalAccessKey: string; serviceCode: string; accessKey: string };
};

export const activityTargetOf = (facts: StackFacts): ActivityTarget => ({
  audit: facts.audit,
  storage: {
    baseUrl: facts.cStorage.url,
    internalAccessKey: facts.cStorage.internalAccessKey,
    serviceCode: facts.service.code,
    accessKey: facts.service.accessKey,
  },
});

/**
 * Exactly the variables the BFF reads, each given here and none taken from this process: the
 * stack holds c-storage's super-admin key and every other secret of the machine it runs on, and
 * the BFF gets none of them. `HOST` is set, so an exported `HOST` cannot move it off loopback.
 */
export function bffEnvironment(settings: {
  port: number;
  cStorageUrl: string;
  internalAccessKey: string;
  service: { code: string; accessKey: string };
  /** The audit service's keyed address and key, which the BFF writes its entries with. */
  audit: { url: string; key: string };
  /** The address the operator opens: the front's, which every passkey is checked against. */
  appOrigin: string;
  /** The key the front adds to each call; the BFF refuses a call without it. */
  frontDoorKey: string;
  /** The photo store's address and key, as the stand-in holds them; none leaves photos off. */
  photoStore?: { url: string; keyId: string; keySecret: string };
  /** The boxes beyond the home box, each with its address and keys; none by default. */
  boxes?: Record<string, { url: string; internalKey: string; serviceKey: string }>;
  /** `on`: the BFF refuses a plain call and the page goes through the tunnel; `off` by default. */
  bodyEncoding?: BodyEncoding;
  /** The instant (ISO) the BFF stamps a sign-up with instead of its clock, for a walk's pictures; none by default. */
  signUpFixedTime?: string | undefined;
}) {
  return {
    PORT: String(settings.port),
    HOST: '127.0.0.1',
    C_STORAGE_URL: settings.cStorageUrl,
    INTERNAL_ACCESS_KEY: settings.internalAccessKey,
    SERVICE_CODE: settings.service.code,
    SERVICE_ACCESS_KEY: settings.service.accessKey,
    AUDIT_URL: settings.audit.url,
    AUDIT_KEY: settings.audit.key,
    APP_ORIGIN: settings.appOrigin,
    FRONT_DOOR_KEYS: settings.frontDoorKey,
    BODY_ENCODING: settings.bodyEncoding ?? 'off',
    // The first part of every photo's key: a laptop's or a walk's stack is `local`.
    ENV_NAME: 'local',
    // The home box's four variables are above; the others are handed in here, none by default.
    STORAGE_BOXES: JSON.stringify(settings.boxes ?? {}),
    ...(settings.signUpFixedTime === undefined
      ? {}
      : // The one day a walk holds, by the sign-up's name and by the orders' own.
        {
          SIGN_UP_FIXED_TIME: settings.signUpFixedTime,
          TODAY_FIXED_TIME: settings.signUpFixedTime,
        }),
    ...(settings.photoStore
      ? {
          PHOTO_STORE_URL: settings.photoStore.url,
          PHOTO_STORE_KEY_ID: settings.photoStore.keyId,
          PHOTO_STORE_KEY_SECRET: settings.photoStore.keySecret,
        }
      : {}),
  };
}

/** What a command that outlives the stack needs to find it again: where each part listens, the
 * processes that hold them, and the keys that open c-storage. Secrets: written only to a 0600 file. */
export type StackFacts = {
  /** The local copy has no seed door. */
  ports: { cStorage: number; front: number; bff: number; seedDoor?: number };
  pids: { cStorage: number; audit: number; bff: number };
  cStorage: { url: string; internalAccessKey: string; superAdminKey: string };
  service: { code: string; accessKey: string };
  /** The audit service: its keyed address, its open one (where a read token reads) and its key. */
  audit: { url: string; readUrl: string; key: string };
};

/** What `startStack` may be told: a data folder and ports of its own in place of a fresh temp
 * folder and free ports, and `seed` standing in for the generator's client, for a test of the
 * door's failure. */
export type StartOptions = {
  seed?: typeof seedClient;
  /** The body encoding the BFF and the front are started with; `off` when none is given. */
  bodyEncoding?: BodyEncoding;
  /** The instant (ISO) the BFF stamps a sign-up with; none by default (the BFF's clock). */
  signUpFixedTime?: string | undefined;
  dataDir?: string;
  ports?: Partial<StackFacts['ports']>;
  /** The audit service's two ports: the keyed one and the open one. */
  auditPorts?: { keyed: number; open: number };
  /** The names of boxes to run besides the home box, each a c-storage of its own on a folder of its
   * own under `dataDir`, the BFF's service registered on it. A stack started again on kept data
   * (`resume`) runs none: its keys are not kept. */
  moreBoxes?: string[];
  /** `pnpm local` alone: the operators and nothing else (no company, no waiting sign-up, no seed door),
   * the front answers the data set's operator's passkey ceremony with the stack's own walk passkey,
   * and the start waits on the back end alone, not on a company's page. Not in `withStack`'s options,
   * so `pnpm stack` and the walks cannot carry it. */
  localCopy?: boolean;
  /** `pnpm stack` alone, under `DEMO_FILL=around-today`: the demo company also holds thirty more
   * people (so the staff list shows its pages), two weeks of history of their acts (about 144 entries,
   * over a long call) and orders and requests on the days around the day of the run. None keeps the
   * data set's own, as the walks and the fake read it. */
  demoFill?: boolean;
  /** Stands the stack up again on data a stopped stack left: the keys that open it, kept from the
   * first start, and what the first start printed. The demo set is not made again, so the people
   * and the operator's session are not known to the resumed stack. */
  resume?: {
    internalAccessKey: string;
    superAdminKey: string;
    service: { code: string; accessKey: string };
    auditKey: string;
    demo: { rootPassword?: string; operatorLink: string; operatorPasskey?: string };
  };
};

export type StartedStack = RunningStack & { facts: StackFacts; stop: () => Promise<void> };

/**
 * The local stack, left standing: c-storage on a fresh database in `dataDir`, the BFF's service
 * registered with the super-admin key (which the BFF never holds), the operator and the demo client
 * made (the local copy: the operators alone), the BFF started, and the front standing before them. It answers the stack and a `stop`
 * that takes every part down and removes nothing: the data folder is the caller's. A part that
 * fails to start takes down the parts already up before the failure is passed on.
 */
export async function startStack(
  artifacts: Artifacts,
  options: StartOptions & { dataDir: string },
): Promise<StartedStack> {
  const { dataDir } = options;
  const stops: (() => Promise<unknown>)[] = [];
  const stop = async () => {
    for (const stopOne of stops.splice(0)) await stopOne();
  };
  try {
    const { resume } = options;
    const store = await startStore(artifacts.cStorage, dataDir, stops, {
      port: options.ports?.cStorage,
      keys: resume,
    });
    const { internalAccessKey, superAdminKey, service, storage } = store;
    const cStorageUrl = store.url;
    const auditKey = resume?.auditKey ?? newKey();
    // the two ports must differ, so a pair still to be drawn is drawn together
    const { auditUrl, auditOpenPort, auditProcess } = await startOnDrawnPorts(
      options.auditPorts && [options.auditPorts.keyed, options.auditPorts.open],
      () => freePorts(2),
      async ([keyed, open]) => {
        const auditUrl = `http://127.0.0.1:${keyed}`;
        const auditProcess = await startProcess(artifacts.audit, [], {
          env: {
            PORT: String(keyed),
            OPEN_PORT: String(open),
            DB_PATH: join(dataDir, 'activities.db'),
            ACTIVITY_WRITE_KEY: auditKey,
          },
          logFile: join(dataDir, 'audit.log'),
        });
        stops.unshift(auditProcess.stop);
        await waitUntilUp(`${auditUrl}/health`, auditProcess, 'the audit service');
        return { auditUrl, auditOpenPort: open, auditProcess };
      },
    );

    const boxes: Record<string, CStorageClient> = {};
    const boxSettings: NonNullable<Parameters<typeof bffEnvironment>[0]['boxes']> = {};
    for (const name of options.moreBoxes ?? []) {
      const boxDir = join(dataDir, `box-${name}`);
      await mkdir(boxDir, { recursive: true, mode: 0o700 });
      const box = await startStore(artifacts.cStorage, boxDir, stops);
      boxes[name] = box.storage;
      boxSettings[name] = {
        url: box.url,
        internalKey: box.internalAccessKey,
        serviceKey: box.service.accessKey,
      };
    }

    // The stand-in for the photo bucket, with a key made for this stack and held by it and the BFF
    // alone. It allows the app's address, which is known once the front binds, below.
    let appOrigin = '';
    const photoKey = newPhotoKey();
    const photoStore = createPhotoStore({
      keyId: photoKey.keyId,
      secret: photoKey.secret,
      allowedOrigin: () => appOrigin,
      // the local copy is stopped and started over its data, so its pictures are kept there too
      ...(options.localCopy ? { folder: join(dataDir, 'photos') } : {}),
    });
    stops.unshift(() => new Promise((resolve) => photoStore.server.close(resolve)));
    const { port: photoPort } = await listening(photoStore.server);
    const photos: PhotoSink = { store: photoStore.settingsAt(photoPort), keep: photoStore.keep };

    const seededDemo = resume
      ? null
      : options.localCopy
        ? { ...(await seedOperators(storage, Date.now())), rootPassword: '', people: {} }
        : await seedDemo(
            storage,
            undefined,
            photos,
            options.demoFill ? DEMO_MORE_EMPLOYEES : [],
            // the history is written over a long call, so the wait is longer than a change's
            options.demoFill
              ? createActivityClient({ baseUrl: auditUrl, key: auditKey, timeoutMs: 30_000 })
              : undefined,
            options.demoFill ? Date.now() : undefined,
          );
    const operatorPasskey = seededDemo
      ? JSON.stringify(seededDemo.operatorPasskey)
      : (resume?.demo.operatorPasskey ?? '');
    let seedPort: number | undefined;
    if (!options.localCopy) {
      let seeded = 0;
      const seeding = createSeeding(
        () =>
          (options.seed ?? seedClient)(storage, `walk-${++seeded}`, undefined, undefined, photos),
        logToStderr,
      );
      stops.unshift(() => new Promise((resolve) => seeding.close(resolve)));
      seedPort = (await listening(seeding, options.ports?.seedDoor)).port;
    }

    // A passkey is bound to a name and no IP address has one: the operator opens `localhost`, on the
    // front's port, which the BFF checks every ceremony against. The front binds first, so a port
    // the stack picks (none given) is held from the pick; a port given was picked by the caller, and
    // the bind fails at once if it is taken. The front's API answers 502 until the BFF is up; its
    // pages are served from the start.
    // The BFF's port is drawn as it starts, and drawn again where another took it, so the front asks
    // for its address at each call.
    let bffPort = 0;
    const bffUrl = () => `http://127.0.0.1:${bffPort}`;
    // The door's key is made a run and held by the front and the BFF alone: it is not in the facts file.
    const frontDoorKey = randomBytes(32).toString('hex');
    const front = createFront({
      staticDir: artifacts.uiDir,
      bffUrl,
      frontDoorKey,
      bodyEncoding: options.bodyEncoding,
      ...(options.localCopy && operatorPasskey
        ? {
            localPasskey: {
              held: JSON.parse(operatorPasskey) as {
                id: string;
                privateKey: string;
                userHandle: string;
              },
              origin: () => appOrigin,
            },
          }
        : {}),
    });
    stops.unshift(() => new Promise((resolve) => front.close(resolve)));
    const { port: frontPort } = await listening(front, options.ports?.front);
    appOrigin = `http://localhost:${frontPort}`;
    // The probe is the phone-app manifest of the demo company: a plain route the encoded BFF answers
    // plain too (PLAIN_ROUTES), so the same probe serves `on` and `off`; a plain `/api/config` is a 406 when on.
    // The local copy has no company to ask for: it asks for a code kept from every company, and waits
    // for the back end's own 404.
    const bff = await startOnDrawnPorts(options.ports?.bff, freePort, async (port) => {
      bffPort = port;
      const started = await startProcess(
        process.execPath,
        ['--import', import.meta.resolve('tsx'), join(ROOT, 'bff/src/main.ts')],
        {
          env: bffEnvironment({
            port,
            cStorageUrl,
            internalAccessKey,
            service,
            audit: { url: auditUrl, key: auditKey },
            appOrigin,
            frontDoorKey,
            bodyEncoding: options.bodyEncoding,
            signUpFixedTime: options.signUpFixedTime,
            photoStore: photos.store,
            boxes: boxSettings,
          }),
          logFile: join(dataDir, 'bff.log'),
        },
      );
      stops.unshift(started.stop);
      await waitUntilUp(
        `${bffUrl()}${ROUTES.manifest}/${options.localCopy ? KEPT_CODES[0] : DEMO_CODE}`,
        started,
        'the BFF',
        undefined,
        { [FRONT_DOOR_HEADER]: frontDoorKey },
        options.localCopy ? 404 : undefined,
      );
      return started;
    });

    const facts: StackFacts = {
      ports: {
        cStorage: store.port,
        front: frontPort,
        bff: bffPort,
        ...(seedPort !== undefined && { seedDoor: seedPort }),
      },
      // A child that has started has a pid: spawn answers none only for one that never ran.
      pids: { cStorage: store.pid, audit: auditProcess.child.pid!, bff: bff.child.pid! },
      cStorage: { url: cStorageUrl, internalAccessKey, superAdminKey },
      service,
      audit: { url: auditUrl, readUrl: `http://127.0.0.1:${auditOpenPort}`, key: auditKey },
    };
    return {
      url: appOrigin,
      clientCode: options.localCopy ? '' : DEMO_CODE,
      rootName: ROOT_NAME,
      rootPassword: seededDemo ? seededDemo.rootPassword : (resume!.demo.rootPassword ?? ''),
      operatorName: OPERATOR_NAME,
      operatorHandle: seededDemo ? seededDemo.operatorHandle : '',
      operatorPasskey,
      operatorLink: seededDemo
        ? `${appOrigin}${joinLinkPath(seededDemo.invitedToken)}`
        : resume!.demo.operatorLink,
      people: seededDemo ? seededDemo.people : {},
      ...(options.bodyEncoding === 'on'
        ? { plainKey: readPlainKey({ INTERNAL_ACCESS_KEY: internalAccessKey }) }
        : {}),
      seedUrl: seedPort === undefined ? '' : `http://127.0.0.1:${seedPort}/seed`,
      dataDir,
      activityTarget: activityTargetOf(facts),
      storage,
      photos,
      boxes,
      facts,
      stop,
    };
  } catch (error) {
    await stop();
    throw error;
  }
}

/**
 * The local stack for the length of `use`, on a fresh data folder and with a second box, `b2`:
 * `startStack`, and everything
 * goes down when `use` ends, however it ends, and the database with it.
 */
export async function withStack<T>(
  artifacts: Artifacts,
  use: (stack: RunningStack) => Promise<T>,
  options: Pick<StartOptions, 'seed' | 'bodyEncoding' | 'signUpFixedTime' | 'demoFill'> = {},
): Promise<T> {
  const dataDir = await mkdtemp(join(tmpdir(), 'credo-stack-'));
  try {
    const stack = await startStack(artifacts, { ...options, moreBoxes: STACK_BOXES, dataDir });
    try {
      return await use(stack);
    } finally {
      await stack.stop();
    }
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
}
