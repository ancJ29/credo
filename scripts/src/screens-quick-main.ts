import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { buildBff } from '../../bff/src/server';
import { FRONT_DOOR_HEADER, ROUTES, STACK_ENV } from '@credo/shared';
import type { readLambdaEnv } from '@credo/bff/env';
import { screensCommand } from './screens';
import type { ActivityTarget } from './stack';
import {
  APP_ORIGIN,
  frontHandler,
  passedOn,
  planCommand,
  questionOf,
  refusalOf,
  SERVER_HOST,
  serverEnvironment,
  SITE_HOST,
} from './screens-quick';
import { freePort, startProcess, waitUntilUp } from './running/processes';

const run = promisify(execFile);
const [command, ...args] = process.argv.slice(2);
const given = (name: string) => {
  const value = process.env[name];
  if (!value)
    throw new Error(`${name} is not set: this runs under the older checkout's pnpm stack`);
  return value;
};

/** Exit 2 is git's word for no such branch; any other failure is one, never "not there". */
const onGitHub = (env: string) =>
  run('git', ['ls-remote', '--exit-code', '--heads', 'origin', `refs/heads/deploy/${env}`]).then(
    () => true,
    (error: { code?: number }) => {
      if (error.code === 2) return false;
      throw error;
    },
  );

/** `server <older checkout> <port>`: the older commit's own BFF, built as its Lambda builds it, so
 * it judges callers; the listener's variables would leave the allowed addresses out. */
async function server(older: string, port: number) {
  const source = <T>(name: string) =>
    import(pathToFileURL(join(older, 'bff/src', name)).href) as Promise<T>;
  const env = await source<{ readLambdaEnv: typeof readLambdaEnv }>('env.ts');
  const built = await source<{ buildBff: typeof buildBff }>('server.ts');
  await built.buildBff(env.readLambdaEnv(process.env)).listen({ port, host: '127.0.0.1' });
}

/** `run <built UI> <older checkout> <folder for a red>`, inside the older checkout's stack. */
async function check(built: string, older: string, out: string) {
  await mkdir(out, { recursive: true });
  const work = join(out, 'work');
  await mkdir(work, { recursive: true });
  // The publishing's own preparation, told of the check's server in place of the channel's.
  const list = join(work, 'channels');
  await writeFile(list, `quick - ${APP_ORIGIN} - quick\n`);
  const site = join(work, 'site');
  // Its words are the publishing's ("not set up"): said only where it fails.
  const said: string[] = [];
  const prepared = await screensCommand(['quick', list, built, site], {
    out: (line) => void said.push(line),
    outputs: async () => {},
  });
  if (prepared !== 0) {
    for (const line of said) console.log(line);
    return prepared;
  }

  const [keyFile, certFile] = [join(work, 'key.pem'), join(work, 'cert.pem')];
  await run('openssl', [
    ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1'],
    ...['-subj', `/CN=${SITE_HOST}`, '-keyout', keyFile, '-out', certFile],
  ]);

  const activity = JSON.parse(given(STACK_ENV.CREDO_AUDIT)) as ActivityTarget;
  const code = given(STACK_ENV.CREDO_CLIENT_CODE);
  const people = JSON.parse(given(STACK_ENV.CREDO_PEOPLE)) as Record<string, string>;
  const doorKey = randomBytes(32).toString('hex');
  const port = await freePort();
  const bffUrl = `http://127.0.0.1:${port}`;
  const tsx = import.meta.resolve('tsx');
  const bff = await startProcess(
    process.execPath,
    ['--import', tsx, fileURLToPath(import.meta.url), 'server', older, String(port)],
    { env: serverEnvironment(activity, doorKey), logFile: join(work, 'bff.log') },
  );
  const front = createServer(
    { key: await readFile(keyFile), cert: await readFile(certFile) },
    frontHandler({
      folder: site,
      passed: passedOn(await readFile(join(site, '_redirects'), 'utf8')),
      bffUrl,
      doorKey,
    }),
  );
  try {
    await waitUntilUp(`${bffUrl}${ROUTES.manifest}/${code}`, bff, 'the older server', undefined, {
      [FRONT_DOOR_HEADER]: doorKey,
    });
    await new Promise<void>((resolve) => front.listen(0, '127.0.0.1', resolve));
    const question = questionOf(bffUrl, doorKey);
    const refusal = refusalOf(await fetch(question.url, question.init));
    const status = await new Promise<number>((resolve, reject) => {
      const browser = spawn(
        process.execPath,
        ['--import', tsx, fileURLToPath(new URL('../../walk/screens-quick.ts', import.meta.url))],
        {
          stdio: 'inherit',
          env: {
            ...process.env,
            QUICK_PORT: String((front.address() as AddressInfo).port),
            QUICK_SITE: SITE_HOST,
            QUICK_SERVER: SERVER_HOST,
            QUICK_CODE: code,
            QUICK_NAME: 'EMP-0001',
            QUICK_PASSWORD: people['EMP-0001'],
            QUICK_OUT: out,
          },
        },
      );
      browser.once('error', reject);
      browser.once('exit', (exit) => resolve(exit ?? 1));
    });
    if (status !== 0 && refusal) {
      console.log(`error: ${refusal}`);
      await appendFile(join(out, 'console.txt'), `${refusal}\n`);
    }
    return status;
  } finally {
    front.closeAllConnections();
    front.close();
    await bff.stop();
  }
}

if (command === 'server') await server(args[0], Number(args[1]));
else if (command === 'plan') {
  const outputs = process.env.GITHUB_OUTPUT;
  process.exitCode = await planCommand(args, {
    out: console.log,
    outputs: async (lines) => {
      if (outputs) await appendFile(outputs, lines);
    },
    onGitHub,
  });
} else if (command === 'run' && args.length === 3) {
  process.exitCode = await check(args[0], args[1], args[2]);
} else {
  console.log(
    'usage: screens-quick plan <channel> <channels> | run <built UI> <older> <red folder>',
  );
  process.exitCode = 2;
}
