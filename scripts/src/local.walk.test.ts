import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AUTH_HEADER,
  CLIENT_HEADER,
  createCStorageClient,
  DEVICE_HEADER,
  LOCAL_PASSKEY_META,
  LOCAL_PASSKEY_PATH,
  optionsReplySchema,
  passkeyRoutes,
  rootPasswordRoute,
  ROUTES,
  copyRoute,
  type StaffCopyData,
} from '@credo/shared';
import { DEMO_CODE, DEMO_PASSKEYS } from '@credo/shared/demo';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type Handle,
  LOCAL_ROOT_PASSWORD,
  type LocalIo,
  type LocalPaths,
  localPaths,
  runLocal,
} from './local';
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

/**
 * The commands together on one real stack: c-storage, the BFF and the front start from the built
 * files, the handle is published, `status` reads it, `seed` fills a second tenant through the
 * handle, a second seed is refused, `down` ends the processes and reads the world back, and `status`
 * then says nothing is up. In place of `up`, which leaves a detached process no test may leave, the
 * keeper runs in this process and `down` asks it to end through a stand-in for the signal.
 */
describe('the local environment, whole', () => {
  it('comes up with the demo environment’s 38 people, is read, takes a seed, refuses a second, and is cleared', async () => {
    const [front, cStorage, bff, seedDoor, keyed, open] = await freePorts(6);
    const ports = { front: front, cStorage: cStorage, bff: bff, seedDoor: seedDoor };
    const printed: string[] = [];
    const errors: string[] = [];
    let ask!: () => void;
    const stopped = new Promise<void>((resolve) => (ask = resolve));
    let keeperEnded = false;
    const io: LocalIo = {
      out: (line) => printed.push(line),
      err: (line) => errors.push(line),
      paths,
      ports,
      auditPorts: { keyed: keyed, open: open },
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
    };
    const keeping = runLocal(['keep'], io).finally(() => (keeperEnded = true));
    try {
      await until(async () => (await exists(paths.handle)) || keeperEnded);
      expect(errors).toEqual([]);

      const say = async (...argv: string[]) => {
        printed.length = 0;
        const status = await runLocal(argv, io);
        return { status, lines: [...printed] };
      };
      // Case 13: the root signs in with the fixed password, and with no other.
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
      const rootSignIn = (password: string) =>
        post(ROUTES.signIn, { name: 'root', password }, { [CLIENT_HEADER]: DEMO_CODE });
      const rootIn = await rootSignIn(LOCAL_ROOT_PASSWORD);
      expect(rootIn.status).toBe(200);
      expect((await rootSignIn('Demo1234?')).status).toBe(401);
      // The demo environment holds the data set's 8 people and the 30 more, so the staff list shows its pages.
      const { authId: rootAuth } = (await rootIn.json()) as { authId: string };
      const listed = await fetch(`${front}${copyRoute('staff')}`, {
        headers: {
          [CLIENT_HEADER]: DEMO_CODE,
          [AUTH_HEADER]: rootAuth,
          [DEVICE_HEADER]: 'device-walk-0001',
        },
      });
      expect(((await listed.json()) as { data: StaffCopyData }).data.people).toHaveLength(38);

      // Case 14: the page names the passkey, and the front's answer signs the operator in and lets a
      // touch-guarded act through.
      const handle = JSON.parse(await readFile(paths.handle, 'utf8')) as Handle;
      expect((await stat(paths.handle)).mode & 0o777).toBe(0o600);
      expect(handle.demo.rootPassword).toBe(LOCAL_ROOT_PASSWORD);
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
      const asked = optionsReplySchema.parse(
        await (
          await post(
            passkeyRoutes.confirmOptions,
            { act: 'root-password', on: DEMO_CODE },
            { [AUTH_HEADER]: authId },
          )
        ).json(),
      );
      expect(JSON.stringify(asked.options)).toContain(DEMO_PASSKEYS[0].id);
      const set = await fetch(`${front}${rootPasswordRoute(DEMO_CODE)}`, {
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
      expect((await rootSignIn(LOCAL_ROOT_PASSWORD)).status).toBe(200);

      const up = await say('status');
      expect(up.status).toBe(0);
      expect(up.lines.filter((line) => line.includes(': up on port'))).toHaveLength(6);
      expect(up.lines.at(-1)).toBe('tenants: 3');

      const seeded = await say('seed', 'acme', 'Acme Foods');
      expect(seeded.status).toBe(0);
      expect(seeded.lines[0]).toBe(
        `acme (Acme Foods): http://localhost:${ports.front}/login?client-code=acme`,
      );
      expect((await say('status')).lines.at(-1)).toBe('tenants: 4');

      errors.length = 0;
      expect((await say('seed', 'acme')).status).toBe(2);
      expect(errors).toEqual([
        'acme is a tenant here already: nothing was seeded and nothing was changed',
      ]);
      expect((await say('status')).lines.at(-1)).toBe('tenants: 4');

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
});
