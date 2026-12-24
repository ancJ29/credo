import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deleteClient } from '@credo/bff/clients';
import { newId } from '@credo/bff/ids';
import {
  AUTH_HEADER,
  CLIENT_HEADER,
  createCStorageClient,
  DEVICE_HEADER,
  LOCAL_PASSKEY_META,
  LOCAL_PASSKEY_PATH,
  optionsReplySchema,
  passkeyRoutes,
  recordKeys,
  rootPasswordRoute,
  ROUTES,
  storedClientSchema,
  signUpRoutes,
} from '@credo/shared';
import { DEMO_CODE, DEMO_PASSKEYS } from '@credo/shared/demo';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type Handle,
  type LocalIo,
  type LocalPaths,
  localPaths,
  runLocal,
  writeHandle,
} from './local';
import { LOCAL_ROOT_PASSWORD } from './local-companies';
import { freePorts } from './running/processes';
import { buildArtifacts, startStack } from './stack';
import { until } from './until-support';

let root: string;
let paths: LocalPaths;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'credo-local-walk-'));
  paths = localPaths(root);
  await buildArtifacts(paths.build);
});
afterAll(() => rm(root, { recursive: true, force: true }));

const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

/** The command's io for a keeper that runs in this process: it is "running" until `keep` has ended,
 * and a signal to this process asks it to end. */
function standingIn(paths: LocalPaths, ports: LocalIo['ports'], auditPorts: LocalIo['auditPorts']) {
  const printed: string[] = [];
  const errors: string[] = [];
  let ask!: () => void;
  const stopped = new Promise<void>((resolve) => (ask = resolve));
  let keeperEnded = false;
  const ended = { set: () => void (keeperEnded = true), done: () => keeperEnded };
  const io: LocalIo = {
    out: (line) => printed.push(line),
    err: (line) => errors.push(line),
    paths,
    ports,
    auditPorts,
    build: () => Promise.reject(new Error('built already')),
    code: () => ({ worktree: '', commit: '', clean: false }),
    keeper: () => Promise.reject(new Error('the keeper runs in this process')),
    clock: () => '00:00',
    waitMs: 1000,
    heartbeatMs: 1000,
    env: {},
    connect: (target) => createCStorageClient(target),
    // This process stands in for the keeper: it is "running" until `keep` has ended.
    alive: (pid) => {
      if (pid === process.pid) return !keeperEnded;
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    },
    signal: (pid) => {
      if (pid === process.pid) ask();
      else process.kill(pid, 'SIGTERM');
    },
    commandOf: (pid) =>
      pid === process.pid
        ? 'node --import tsx scripts/src/local-main.ts keep'
        : `${join(paths.build, 'c-storage')} bff/src/main.ts`,
    listProcesses: () => [],
    settleMs: 10_000,
    start: startStack,
    stopped,
    watchUi: () => Promise.reject(new Error('not watched here')),
    interrupted: () => Promise.resolve(),
    beforeSignalEnds: () => () => undefined,
  };
  return { io, printed, errors, ask, ended };
}

/**
 * The commands together on one real stack: c-storage, the BFF and the front start from the built
 * files, the handle is published, `status` reads it, `down` ends the processes and reads the world
 * back, and `status` then says nothing is up. In place of `up`, which leaves a detached process no
 * test may leave, the keeper runs in this process and `down` asks it to end through a stand-in for
 * the signal.
 */
describe('the local environment, whole', () => {
  it('comes up with the operators and the shops of the file alone, is read, and is cleared', async () => {
    const [front, cStorage, bff, keyed, open] = await freePorts(5);
    const ports = { front: front, cStorage: cStorage, bff: bff };
    const { io, printed, errors, ask, ended } = standingIn(paths, ports, {
      keyed: keyed,
      open: open,
    });
    await writeFile(
      paths.companies,
      JSON.stringify([
        { code: 'mot-thu', name: 'Tiệm Thử Một', owner: { name: 'Chủ Một', code: 'CHU' } },
        {
          code: 'hai-thu',
          name: 'Tiệm Thử Hai',
          markLetters: 'TH',
          owner: { name: 'Chủ Hai', email: 'chu@hai-thu.example' },
        },
      ]),
    );
    const keeping = runLocal(['keep'], io).finally(ended.set);
    try {
      await until(() => printed.some((line) => line.startsWith('listening')) || ended.done());
      expect(errors).toEqual([]);

      const say = async (...argv: string[]) => {
        printed.length = 0;
        const status = await runLocal(argv, io);
        return { status, lines: [...printed] };
      };
      const front = `http://localhost:${ports.front}`;
      const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
        fetch(`${front}${path}`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            [DEVICE_HEADER]: 'device-walk-0001',
            ...headers,
          },
          body: JSON.stringify(body),
        });

      // Case 14: the page names the passkey, and the front's answer signs the operator in and lets a
      // touch-guarded act through.
      const handle = JSON.parse(await readFile(paths.handle, 'utf8')) as Handle;
      expect((await stat(paths.handle)).mode & 0o777).toBe(0o600);
      const page = await (await fetch(`${front}/operator`)).text();
      expect(page).toContain(
        `<meta name="${LOCAL_PASSKEY_META}" content="${DEMO_PASSKEYS[0].id}">`,
      );
      const answerFor = async (options: unknown) =>
        await (await post(LOCAL_PASSKEY_PATH, options)).json();
      const options = optionsReplySchema.parse(
        await (await post(ROUTES.operatorPasskeyOptions, {})).json(),
      );
      const signedIn = await post(ROUTES.operatorPasskeySignIn, {
        token: options.token,
        response: await answerFor(options.options),
      });
      expect(signedIn.status).toBe(200);
      const { authId } = (await signedIn.json()) as { authId: string };
      // No company is made: the operator's list holds none, and no waiting sign-up.
      const read = async (path: string) =>
        (
          await fetch(`${front}${path}`, {
            headers: { [AUTH_HEADER]: authId, [DEVICE_HEADER]: 'device-walk-0001' },
          })
        ).json();
      // The shops of the file and no other company, with no waiting sign-up.
      const { clients } = (await read(ROUTES.operatorClients)) as { clients: { code: string }[] };
      expect(clients.map(({ code }) => code).sort()).toEqual(['hai-thu', 'mot-thu']);
      expect(await read(signUpRoutes.list)).toMatchObject({ signUps: [] });
      expect(handle.shops).toEqual([
        `Tiệm Thử Một: ${front}/login?client-code=mot-thu, sign in as chu`,
        `Tiệm Thử Hai: ${front}/login?client-code=hai-thu, sign in as chu@hai-thu.example`,
        `each shop was made with the password ${LOCAL_ROOT_PASSWORD}`,
      ]);
      const shopSignIn = (code: string, name: string, password = LOCAL_ROOT_PASSWORD) =>
        post(ROUTES.signIn, { name, password }, { [CLIENT_HEADER]: code });
      for (const [code, name] of [
        ['mot-thu', 'CHU'],
        ['hai-thu', 'chu@hai-thu.example'],
      ]) {
        expect((await shopSignIn(code, name)).status).toBe(200);
        expect((await shopSignIn(code, 'root')).status).toBe(200);
        expect((await shopSignIn(code, name, 'Demo1234?')).status).toBe(401);
      }
      // A touch-guarded act goes through on the same answered passkey.
      const asked = optionsReplySchema.parse(
        await (
          await post(
            passkeyRoutes.confirmOptions,
            { act: 'root-password', on: 'mot-thu' },
            { [AUTH_HEADER]: authId },
          )
        ).json(),
      );
      const set = await fetch(`${front}${rootPasswordRoute('mot-thu')}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          [DEVICE_HEADER]: 'device-walk-0001',
          [AUTH_HEADER]: authId,
        },
        body: JSON.stringify({
          password: LOCAL_ROOT_PASSWORD,
          confirm: { token: asked.token, response: await answerFor(asked.options) },
        }),
      });
      expect(set.status).toBe(200);
      expect(handle.ports).not.toHaveProperty('seedDoor');

      const up = await say('status');
      expect(up.status).toBe(0);
      expect(up.lines.filter((line) => line.includes(': up on port'))).toHaveLength(5);
      expect(up.lines.at(-1)).toBe('tenants: 2');

      const down = await say('down');
      expect(down.status).toBe(0);
      expect(down.lines.at(-1)).toBe('down: everything is cleared');
      expect(await exists(paths.dir)).toBe(false);
      await expect(fetch(`http://127.0.0.1:${ports.cStorage}/health`)).rejects.toThrow();
      await expect(fetch(`http://localhost:${ports.front}/`)).rejects.toThrow();
      expect((await say('status')).lines).toEqual(['nothing is up: there is no handle']);
    } finally {
      ask();
      await keeping;
    }
  });

  it('takes up a copy made with a demo company, since deleted, and adds the shops to it', async () => {
    const root = await mkdtemp(join(tmpdir(), 'credo-local-old-'));
    const old = localPaths(root);
    const [front, cStorage, bff, seedDoor, keyed, open] = await freePorts(6);
    const ports = { front, cStorage, bff };
    const auditPorts = { keyed, open };
    try {
      await buildArtifacts(old.build);
      await mkdir(old.data, { recursive: true });
      const first = await startStack(
        {
          cStorage: join(old.build, 'c-storage'),
          audit: join(old.build, 'audit'),
          uiDir: join(old.build, 'ui'),
          dir: old.build,
        },
        { dataDir: old.data, ports: { ...ports, seedDoor }, auditPorts },
      );
      const index = await first.storage.getRecord(recordKeys.client(DEMO_CODE));
      await deleteClient(first.storage, {
        code: DEMO_CODE,
        index: { ...storedClientSchema.parse(index!.data), tag: index!.tag },
        by: newId(),
        now: Date.now,
      });
      await first.stop();
      // The handle as the copy wrote it then, stopped.
      await writeHandle(old, {
        ...first.facts,
        keeper: process.pid,
        dataDir: old.data,
        url: first.url,
        demo: {
          operatorLink: first.operatorLink,
          operatorPasskey: first.operatorPasskey,
          ...{ clientCode: DEMO_CODE, rootName: 'root', rootPassword: 'as-it-was' },
        },
        stopped: { at: '09:00' },
      });
      await writeFile(
        old.companies,
        JSON.stringify([
          { code: 'ba-thu', name: 'Tiệm Thử Ba', owner: { name: 'Chủ Ba', code: 'quay' } },
        ]),
      );
      const { io, printed, errors, ask, ended } = standingIn(old, ports, auditPorts);
      const keeping = runLocal(['keep'], io).finally(ended.set);
      try {
        await until(() => printed.some((line) => line.startsWith('listening')) || ended.done());
        expect(errors).toEqual([]);

        const handle = JSON.parse(await readFile(old.handle, 'utf8')) as Handle;
        expect(handle.demo.operatorLink).toBe(first.operatorLink);
        expect(handle.shops![0]).toBe(
          `Tiệm Thử Ba: http://localhost:${front}/login?client-code=ba-thu, sign in as quay`,
        );
        printed.length = 0;
        await runLocal(['status'], io);
        // the two other data-set companies stay, the deleted one does not come back
        expect(printed.at(-1)).toBe('tenants: 3');
      } finally {
        ask();
        await keeping;
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
