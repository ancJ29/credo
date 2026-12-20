import { randomUUID } from 'node:crypto';
import { ROOT_NAME } from '@credo/bff/clients';
import {
  AUTH_HEADER,
  CALL_WAIT_MS,
  CLIENT_HEADER,
  clientCodeSchema,
  DEVICE_HEADER,
  normaliseClientCode,
  ROUTES,
  sessionReplySchema,
} from '@credo/shared';
import { sealedFetch } from './ridge-seal';
import { seedCustomers } from './seed-customers';
import { type PickItem, type SeedCtx, Stop } from './seed-prompt';
import { seedProducts } from './seed-products';
import { seedStaff } from './seed-staff';

export type SeedIo = {
  out: (line: string) => void;
  err: (line: string) => void;
  /** A question answered in the open: the terminal's own prompt. */
  ask: (question: string) => Promise<string>;
  /** A question answered unseen: nothing typed is shown or kept anywhere. */
  askSecret: (question: string) => Promise<string>;
  /** The checkbox question of the areas: the values ticked, in the items' order. */
  pick: (items: readonly PickItem[]) => Promise<string[]>;
  fetch?: typeof fetch;
  /** Called once the sign-in has answered with `stop`: the caller then listens for Ctrl-C and calls `stop` on it (before the
   * sign-in, Ctrl-C ends the run at once). After `stop` the next call is not made, the session is signed out and the run ends `stopped`. */
  listen?: (stop: () => void) => void;
  /** Called when the run ends, whatever ended it: the prompt gives the terminal back. */
  close?: () => void;
};

/** The areas, in the order a run adds them, whatever order `--areas` names them. */
const AREAS = {
  staff: { words: "staff: the demo's departments, positions and people", counted: 'people' },
  customers: { words: "customers: the demo's six customers", counted: 'customers' },
  products: { words: "products: the demo's seven products", counted: 'products' },
} as const;
type Area = keyof typeof AREAS;
const AREA_NAMES = Object.keys(AREAS) as Area[];

/** What a refused sign-in is most often: a wrong code or password, or the company's code-and-password sign-in turned off (the root signs in by it). */
const SIGN_IN_HINT =
  "(check the company's code and the root's password, the one the approval showed once or the operator gave; the root's sign-in needs the company's code-and-password method on)";

const USAGE = `usage: pnpm seed [--areas ${AREA_NAMES.join(',')}] [--check] (without --areas it asks what to add; --check adds nothing)`;

/** `--areas a,b` and `--check`, each at most once, in any order; anything else is null. */
function parseArgs(argv: string[]): { areas: Area[] | null; check: boolean } | null {
  let areas: Area[] | null = null;
  let check = false;
  for (let at = 0; at < argv.length; at += 1) {
    if (argv[at] === '--check' && !check) {
      check = true;
    } else if (argv[at] === '--areas' && areas === null) {
      const value = argv[at + 1] ?? '';
      at += 1;
      const named = value.split(',');
      if (!named.every((name): name is Area => (AREA_NAMES as string[]).includes(name)))
        return null;
      areas = AREA_NAMES.filter((name) => named.includes(name));
    } else {
      return null;
    }
  }
  return { areas, check };
}

/** The app's address: `https://`, or `http://` on this machine for a test against the local demo. */
function addressOf(typed: string): string {
  const url = URL.parse(typed.trim());
  const local = url?.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (!url || !(url.protocol === 'https:' || local) || url.pathname !== '/' || url.search) {
    throw new Stop(
      'the address must be https://<host> with no path (http://localhost only for a local test)',
      2,
    );
  }
  return url.origin;
}

/**
 * `pnpm seed` adds the demo's staff, customers and products to one company of a running app. `--areas
 * staff,customers,products` names what to add; without it the first thing asked is a screen of checkboxes
 * (all ticked at first), and the line that gives the same run without the question is printed.
 * Then it asks for the app's address, the company's code and its root's password (typed unseen),
 * signs in as that root through the app's own API (every call sealed, as a page sends it), and adds
 * only what the company does not hold, the areas always in the order staff, customers, products; each area's
 * file says what it adds. Nothing is changed or removed, a second run adds nothing, and the session
 * is signed out at the end. `--check` signs in, reads and says what it would add, and makes no call
 * that writes but the sign-in and the sign-out; what only the app knows (a code held by a person
 * who left) it cannot say.
 *
 * Exit 0 done (also when there was nothing to add), 1 the app refused a call or could not be
 * reached, 2 an answer to a prompt that is no good, an argument, no answer to the question in
 * five minutes or no terminal to draw it in, 130 stopped at a prompt or by Ctrl-C after the
 * sign-in (`interrupt`: the session is signed out first; a sign-out that fails is said in one line,
 * whatever ended the run). The first refusal stops the run and says how many of each area were added.
 */
export async function runSeed(argv: string[], io: SeedIo): Promise<number> {
  const tally: SeedCtx['tally'] = {};
  const interrupt = new AbortController();
  // The prompt is open before this runs (it listens on the terminal from the start): every way out gives it back, a usage error too.
  try {
    const args = parseArgs(argv);
    if (args === null) {
      io.err(USAGE);
      return 2;
    }
    let named = args.areas;
    if (named === null) {
      const picked = await io.pick(
        AREA_NAMES.map((value) => ({ value, words: AREAS[value].words })),
      );
      named = AREA_NAMES.filter((name) => picked.includes(name));
      io.out(
        `chosen: ${named.join(', ')}; the same run without the question: pnpm seed --areas ${named.join(',')}${args.check ? ' --check' : ''}`,
      );
    }
    const areas = named;
    const origin = addressOf(await io.ask('The app address (https://...):'));
    const code = normaliseClientCode(await io.ask("The company's code:"));
    if (!clientCodeSchema.safeParse(code).success) throw new Stop('that is not a company code', 2);
    const password = await io.askSecret("The company root's password (not shown):");
    if (password === '') throw new Stop('no password was typed', 2);

    const device = `seed-${randomUUID()}`;
    const call: SeedCtx['call'] = async (method, path, auth, body) => {
      if (interrupt.signal.aborted && path !== ROUTES.signOut) throw new Stop('stopped', 130);
      const headers: [string, string][] = [
        [CLIENT_HEADER, code],
        [DEVICE_HEADER, device],
      ];
      if (auth !== null) headers.push([AUTH_HEADER, auth]);
      let answer: Awaited<ReturnType<typeof sealedFetch>>;
      try {
        answer = await sealedFetch(
          io.fetch ?? fetch,
          origin,
          method,
          path,
          body === undefined ? '' : JSON.stringify(body),
          headers,
          AbortSignal.timeout(CALL_WAIT_MS),
        );
      } catch {
        throw new Stop(`${method} ${path}: the app could not be reached`, 1);
      }
      if (answer === null) throw new Stop(`${method} ${path}: the app's answer did not open`, 1);
      let json: unknown = null;
      try {
        json = JSON.parse(answer.text);
      } catch {
        // an answer that is no JSON (a gateway's page) carries no message
      }
      if (answer.status >= 300) {
        const said = (json as { error?: unknown } | null)?.error;
        throw new Stop(
          `${method} ${path} was refused with ${answer.status}${typeof said === 'string' ? `: ${said}` : ''}`,
          1,
          answer.status,
        );
      }
      return json;
    };
    const read: SeedCtx['read'] = (schema, json, what) => {
      const parsed = schema.safeParse(json);
      if (!parsed.success) throw new Stop(`the app's answer for ${what} could not be read`, 1);
      return parsed.data;
    };

    const session = read(
      sessionReplySchema,
      await call('POST', ROUTES.signIn, null, { name: ROOT_NAME, password }).catch((error) => {
        // The root signs in by the name `root` and a code with its password; say what a 401 here most often is.
        if (error instanceof Stop && error.http === 401)
          throw new Stop(`${error.message} ${SIGN_IN_HINT}`, 1, 401);
        throw error;
      }),
      'the sign-in',
    );
    io.out(`signed in as the root of ${code}`);
    io.listen?.(() => interrupt.abort());
    const auth = session.authId;
    try {
      const ctx: SeedCtx = { call, read, auth, out: io.out, check: args.check, tally };
      for (const area of areas) {
        await { staff: seedStaff, customers: seedCustomers, products: seedProducts }[area](ctx);
      }
      if (args.check) io.out('check: nothing was added');
      return 0;
    } finally {
      await call('POST', ROUTES.signOut, auth).catch(() =>
        io.err("the root's session was not closed; it ends by itself"),
      );
    }
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    io.err(error.message);
    const counted = AREA_NAMES.filter((name) => tally[name] !== undefined);
    if (counted.some((name) => tally[name]! > 0)) {
      io.err(
        `stopped after adding ${counted.map((name) => `${tally[name]} ${AREAS[name].counted}`).join(' and ')}`,
      );
    }
    return error.status;
  } finally {
    io.close?.();
  }
}
