import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { constants, tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { bodyEncodingSchema, PLAIN_KEY_NAME, STACK_ENV, vietnamDay } from '@credo/shared';
import { DEMO_TODAY } from '@credo/shared/demo';
import { builtFake, type FakeArtifacts, type RunningFake, withFake } from './fake';
import { startDemo, type DemoCopy } from './demo/apply';
import { type Artifacts, builtArtifacts, type RunningStack, withStack } from './stack';

/** `pnpm stack -- <command>` or `pnpm stack <command>`; pnpm may or may not pass the `--` on. */
export const commandOf = (argv: string[]) => (argv[0] === '--' ? argv.slice(1) : argv);

/**
 * `pnpm walk-build -- stack|fake <absolute folder>`: builds what `pnpm stack` or `pnpm fake` would
 * build into the folder and leaves it there, for a run that starts many of them from one copy
 * (`CREDO_BUILT`, see `runUp`). Ends 0 when built, 2 on a usage it refuses; a build that fails throws.
 */
export async function runBuild(
  argv: string[],
  builders: { stack: (dir: string) => Promise<unknown>; fake: (dir: string) => Promise<unknown> },
  out: (line: string) => void,
) {
  const [kind, dir, ...rest] = commandOf(argv);
  const build = kind === 'stack' || kind === 'fake' ? builders[kind] : undefined;
  if (!build || dir === undefined || !isAbsolute(dir) || rest.length > 0) {
    out('usage: pnpm walk-build -- stack|fake <absolute folder>');
    return 2;
  }
  out(`building the ${kind} into ${dir}`);
  await mkdir(dir, { recursive: true });
  await build(dir);
  return 0;
}

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;
type Signal = (typeof SIGNALS)[number];

/** The status of a process a signal ended, as a shell reads it. */
const statusOfSignal = (signal: NodeJS.Signals) => 128 + constants.signals[signal];

/**
 * Catches Ctrl-C, a termination and a hang-up for as long as the stack is being built, brought up
 * or used, so none of them ends this process before the stack is down. The first of each is
 * caught; a second falls to the default and ends the process, the way out of a stuck shutdown.
 */
function watchSignals() {
  let received: Signal | null = null;
  let forwardTo: ((signal: Signal) => void) | null = null;
  const { promise: arrived, resolve: wake } = Promise.withResolvers<void>();
  const onSignal = (signal: Signal) => {
    received ??= signal;
    forwardTo?.(signal);
    wake();
  };
  const handlers = SIGNALS.map((signal) => [signal, () => onSignal(signal)] as const);
  for (const [signal, handler] of handlers) process.once(signal, handler);
  return {
    /** The first signal caught, if any. */
    received: () => received,
    /** Resolves at the first signal. */
    arrived,
    /** Hands every signal on to the command's process from now on. */
    forward: (to: (signal: Signal) => void) => void (forwardTo = to),
    stop: () => {
      for (const [signal, handler] of handlers) process.off(signal, handler);
    },
  };
}

/** Runs `command` with the stack's address, the demo client's code, its root's sign-in, its
 * people's and the operator's link in its environment, and the door to more clients; a signal this
 * process catches is passed on to it. Resolves with its exit status, or 128 + the signal's number
 * when a signal ended it. */
function runCommand(
  command: string[],
  env: Record<string, string>,
  signals: ReturnType<typeof watchSignals>,
) {
  return new Promise<number>((resolve, reject) => {
    const child = spawn(command[0], command.slice(1), {
      stdio: 'inherit',
      env: { ...process.env, ...env },
    });
    signals.forward((signal) => child.kill(signal));
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve(code ?? statusOfSignal(signal as NodeJS.Signals)));
  });
}

/** What differs between the programs that bring something up for a command: what is built, what
 * stands, and what the command and the reader are told of it. */
type Kit<Built, Running> = {
  /** What stands, as the first line says it: "the stack". */
  name: string;
  building: string;
  build: (dir: string) => Promise<Built>;
  /** What `build` made, found again in a folder the caller built (`CREDO_BUILT`); refuses by name a part that is missing. */
  existing: (dir: string) => Promise<Built>;
  up: (built: Built, use: (running: Running) => Promise<number>) => Promise<number>;
  url: (running: Running) => string;
  env: (running: Running) => Record<string, string>;
  /** What is printed when no command was given, before the wait for Ctrl-C. */
  waiting: (running: Running) => string[];
};

/**
 * The whole of `pnpm stack` and `pnpm fake`: build, bring it up, and either run the command given
 * against it or wait for Ctrl-C, then always take it down. With `CREDO_BUILT` set to a folder a run
 * built once (`pnpm walk-build`), it starts from that folder instead of building, and never removes it. The exit status is the command's. What
 * the waiting prints, passwords included, is printed only when no command was given: a command gets
 * them in its environment and needs no printed copy. A signal at any point, the build and the
 * start-up included, is held until it is down: it goes on to the command, or ends the wait, and a
 * signal that arrives before the command starts keeps the command from starting.
 */
async function runUp<Built, Running>(
  argv: string[],
  kit: Kit<Built, Running>,
  out: (line: string) => void,
) {
  const command = commandOf(argv);
  const signals = watchSignals();
  const given = process.env['CREDO_BUILT'];
  const dir = given ?? (await mkdtemp(join(tmpdir(), 'credo-stack-build-')));
  try {
    out(given ? `${kit.name} starts from the built copy in ${given}` : kit.building);
    const built = await (given ? kit.existing(given) : kit.build(dir));
    return await kit.up(built, async (running) => {
      const early = signals.received();
      if (early) return statusOfSignal(early);
      out(`${kit.name} is up at ${kit.url(running)}`);
      if (command.length > 0) return await runCommand(command, kit.env(running), signals);
      for (const line of kit.waiting(running)) out(line);
      out('Ctrl-C takes it all down');
      await signals.arrived;
      return 0;
    });
  } finally {
    signals.stop();
    if (!given) await rm(dir, { recursive: true, force: true });
  }
}

/** The data set's today at ten in the morning, in this machine's time zone: the instant a walk's
 * browser clock stands at. */
const demoTodayAtTen = () => {
  const [year, month, day] = DEMO_TODAY.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day, 10, 0, 0);
};

/**
 * `pnpm stack`: c-storage, the BFF and the UI, with the demo client. `bodyEncoding` is the
 * `BODY_ENCODING` of the human's environment: `off` when none is named, and any word but `on` and
 * `off` is refused by name (2) before anything is built. `on` starts the BFF and the front encoded.
 * `signUpDay` is the `SIGN_UP_DAY` of the environment: `demo-today` holds the BFF's sign-up stamps at the
 * data set's today at ten in the morning, this machine's time (a walk's), as the fake's page holds it; any
 * other word is refused by name (2).
 * `fill` is the `DEMO_FILL` of the environment: `around-today` fills the demo company as `StartOptions.demoFill`
 * says; any other word is refused by name (2).
 */
export async function runStack(
  argv: string[],
  build: (dir: string) => Promise<Artifacts>,
  out: (line: string) => void,
  settings: {
    bodyEncoding?: string | undefined;
    signUpDay?: string | undefined;
    fill?: string | undefined;
  } = {},
) {
  const encoding = bodyEncodingSchema.safeParse(settings.bodyEncoding ?? 'off');
  if (!encoding.success) {
    out(`error: BODY_ENCODING must be on or off, not "${settings.bodyEncoding}"`);
    return 2;
  }
  const bodyEncoding = encoding.data;
  if (settings.signUpDay !== undefined && settings.signUpDay !== 'demo-today') {
    out(`error: SIGN_UP_DAY must be demo-today, not "${settings.signUpDay}"`);
    return 2;
  }
  if (settings.fill !== undefined && settings.fill !== 'around-today') {
    out(`error: DEMO_FILL must be around-today, not "${settings.fill}"`);
    return 2;
  }
  const demoFill = settings.fill !== undefined;
  const signUpFixedTime =
    settings.signUpDay === undefined ? undefined : demoTodayAtTen().toISOString();
  return runUp<Artifacts, RunningStack>(
    argv,
    {
      name: 'the stack',
      building: 'building c-storage and the UI',
      build,
      existing: builtArtifacts,
      up: (artifacts, use) =>
        withStack(artifacts, use, { bodyEncoding, signUpFixedTime, demoFill }),
      url: (stack) => stack.url,
      env: (stack) => ({
        [STACK_ENV.CREDO_URL]: stack.url,
        [STACK_ENV.CREDO_CLIENT_CODE]: stack.clientCode,
        [STACK_ENV.CREDO_ROOT_NAME]: stack.rootName,
        [STACK_ENV.CREDO_ROOT_PASSWORD]: stack.rootPassword,
        [STACK_ENV.CREDO_OPERATOR_NAME]: stack.operatorName,
        [STACK_ENV.CREDO_OPERATOR_HANDLE]: stack.operatorHandle,
        [STACK_ENV.CREDO_OPERATOR_PASSKEY]: stack.operatorPasskey,
        [STACK_ENV.CREDO_OPERATOR_LINK]: stack.operatorLink,
        [STACK_ENV.CREDO_PEOPLE]: JSON.stringify(stack.people),
        [STACK_ENV.CREDO_SEED_URL]: stack.seedUrl,
        [STACK_ENV.CREDO_AUDIT]: JSON.stringify(stack.activityTarget),
      }),
      waiting: (stack) => [
        `the demo client's link is ${stack.url}/login?client-code=${stack.clientCode}`,
        `sign in as ${stack.rootName} with the password ${stack.rootPassword}`,
        `the invited operator joins by ${stack.operatorLink}, then signs in at ${stack.url}/operator`,
        // An `on` stack refuses a plain call; its plain key lets one through, and is the stack's own secret's.
        ...(stack.plainKey === undefined
          ? []
          : [
              `the plain key is ${stack.plainKey}, put it in the page's local storage as ${PLAIN_KEY_NAME}`,
            ]),
      ],
    },
    out,
  );
}

/** `pnpm fake`: the UI alone, over invented data, with no BFF and no c-storage. */
export const runFake = (
  argv: string[],
  build: (dir: string) => Promise<FakeArtifacts>,
  out: (line: string) => void,
) =>
  runUp<FakeArtifacts, RunningFake>(
    argv,
    {
      name: 'the fake',
      building: 'building the fake UI',
      build,
      existing: builtFake,
      up: withFake,
      url: (fake) => fake.url,
      env: (fake) => ({
        [STACK_ENV.CREDO_URL]: fake.url,
        [STACK_ENV.CREDO_CLIENT_CODE]: fake.clientCode,
      }),
      waiting: (fake) => [`open ${fake.url}/?fake, any password signs ${fake.rootName} in`],
    },
    out,
  );

/** The stack with the demo's copies on it: what `pnpm demo` brings up. */
export type RunningDemo = RunningStack & { copies: DemoCopy[] };

/**
 * `pnpm demo`: the same stack as `pnpm stack`, then every copy of the demo mapping (or one
 * partner's, by `partner`) made by the operator's own create and filled as of four days ago, then
 * three daily runs to yesterday. Each copy's link and root password are printed once, when no
 * command was given; a command gets them in `CREDO_COPIES` (JSON) instead.
 */
export const runDemo = (
  argv: string[],
  build: (dir: string) => Promise<Artifacts>,
  out: (line: string) => void,
  settings: { partner?: string; now?: () => number } = {},
) =>
  runUp<Artifacts, RunningDemo>(
    argv,
    {
      name: 'the demo stack',
      building: 'building c-storage and the UI',
      build,
      existing: builtArtifacts,
      up: (artifacts, use) =>
        withStack(artifacts, async (stack) => {
          const now = settings.now ?? Date.now;
          out('making the demo copies');
          const copies = await startDemo(
            stack.storage,
            vietnamDay(now()),
            now,
            settings.partner,
            stack.photos,
          );
          return await use({ ...stack, copies });
        }),
      url: (demo) => demo.url,
      env: (demo) => ({
        [STACK_ENV.CREDO_URL]: demo.url,
        [STACK_ENV.CREDO_OPERATOR_NAME]: demo.operatorName,
        [STACK_ENV.CREDO_OPERATOR_HANDLE]: demo.operatorHandle,
        [STACK_ENV.CREDO_OPERATOR_PASSKEY]: demo.operatorPasskey,
        [STACK_ENV.CREDO_OPERATOR_LINK]: demo.operatorLink,
        [STACK_ENV.CREDO_COPIES]: JSON.stringify(
          demo.copies.map(({ code, partner, client, scenario, company, rootPassword }) => ({
            code,
            partner,
            client,
            scenario,
            company,
            rootName: demo.rootName,
            rootPassword,
          })),
        ),
      }),
      waiting: (demo) => [
        ...demo.copies.flatMap((copy) => [
          `${copy.company} (${copy.scenario}, for ${copy.partner}): ${demo.url}/login?client-code=${copy.code}`,
          `  sign in as ${demo.rootName} with the password ${copy.rootPassword}`,
        ]),
        `the invited operator joins by ${demo.operatorLink}, then signs in at ${demo.url}/operator`,
      ],
    },
    out,
  );
