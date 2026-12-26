import { randomUUID } from 'node:crypto';
import { ROOT_NAME } from '@credo/bff/clients';
import {
  AUTH_HEADER,
  CALL_WAIT_MS,
  CLIENT_HEADER,
  clientCodeSchema,
  configDocSchema,
  DEVICE_HEADER,
  normaliseClientCode,
  ROUTES,
  sessionReplySchema,
  SHOWN_GROUPS,
  type ShownGroup,
  settingsShownOf,
  stockOn,
} from '@credo/shared';
import { DEMO_KINDS, type DemoKind, demoKindOf } from '@credo/shared/demo-kinds';
import { sealedFetch } from './ridge-seal';
import { seedCustomers } from './seed-customers';
import { seedFlow } from './seed-flow';
import { type PickItem, type SeedCtx, Stop } from './seed-prompt';
import { seedProducts } from './seed-products';
import { seedSettings } from './seed-settings';
import { seedStaff } from './seed-staff';
import { seedStock } from './seed-stock';

export type SeedIo = {
  out: (line: string) => void;
  err: (line: string) => void;
  /** A question answered in the open: the terminal's own prompt. */
  ask: (question: string) => Promise<string>;
  /** A question answered unseen: nothing typed is shown or kept anywhere. */
  askSecret: (question: string) => Promise<string>;
  /** The checkbox question of the areas: the values ticked, in the items' order. */
  pick: (items: readonly PickItem[], options?: { command?: string }) => Promise<string[]>;
  fetch?: typeof fetch;
  /** Called once the sign-in has answered with `stop`: the caller then listens for Ctrl-C and calls `stop` on it (before the
   * sign-in, Ctrl-C ends the run at once). After `stop` the next call is not made, the session is signed out and the run ends `stopped`. */
  listen?: (stop: () => void) => void;
  /** Called when the run ends, whatever ended it: the prompt gives the terminal back. */
  close?: () => void;
};

/** The areas, in the order a run adds them, whatever order `--areas` names them. */
const AREAS = {
  settings: {
    words: "settings: the kind's prices, colour and reasons, where the company chose none",
    counted: 'settings',
  },
  staff: {
    words: "staff: the kind's common rights, departments, positions and people",
    counted: 'people',
  },
  customers: { words: "customers: the kind's own fields and customers", counted: 'customers' },
  products: { words: "products: the kind's own fields and products", counted: 'products' },
  stock: {
    words: 'stock: the first goods received of each product the kind stocks',
    counted: 'stocks',
  },
  flow: { words: "flow: the kind's own steps for orders and notes", counted: 'steps' },
} as const;
type Area = keyof typeof AREAS;
const AREA_NAMES = Object.keys(AREAS) as Area[];

/** The section of the company's Settings its root must be allowed to set for each area: the settings area saves the prices'
 * choice (the colour is Branding's, which it skips where Branding is closed), the staff, customers and products areas their own
 * sections, the flow its steps'. The stock area is the root's daily work and needs none. */
const SECTION_OF: Record<Area, ShownGroup | null> = {
  settings: 'prices',
  staff: 'staff',
  customers: 'customers',
  products: 'products',
  stock: null,
  flow: 'flow',
};

/** What a refused sign-in is most often: a wrong code or password, or the company's code-and-password sign-in turned off (the root signs in by it). */
const SIGN_IN_HINT =
  "(check the company's code and the root's password, the one the approval showed once or the operator gave; the root's sign-in needs the company's code-and-password method on)";

const KIND_NAMES = DEMO_KINDS.map((kind) => kind.key);

const USAGE = `usage: pnpm seed [--kind ${KIND_NAMES.join('|')}] [--areas ${AREA_NAMES.join(',')}] [--same-password] [--refresh] [--check] (without --kind or --areas it asks; --check adds nothing; --same-password, on http://localhost alone, gives each person added the root's password; --refresh, there too, brings what the company holds under the kind's names to the kind)`;

type Args = {
  kind: DemoKind | null;
  areas: Area[] | null;
  check: boolean;
  samePassword: boolean;
  refresh: boolean;
};

/** `--kind k`, `--areas a,b`, `--same-password`, `--refresh` and `--check`, each at most once, in any order; anything else is null. */
function parseArgs(argv: string[]): Args | null {
  let kind: DemoKind | null = null;
  let areas: Area[] | null = null;
  let check = false;
  let samePassword = false;
  let refresh = false;
  for (let at = 0; at < argv.length; at += 1) {
    if (argv[at] === '--check' && !check) {
      check = true;
    } else if (argv[at] === '--same-password' && !samePassword) {
      samePassword = true;
    } else if (argv[at] === '--refresh' && !refresh) {
      refresh = true;
    } else if (argv[at] === '--kind' && kind === null) {
      kind = demoKindOf(argv[at + 1] ?? '') ?? null;
      at += 1;
      if (kind === null) return null;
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
  return { kind, areas, check, samePassword, refresh };
}

/** The run's switches, as the line that repeats it says them. */
const switchesOf = ({ samePassword, refresh, check }: Args) =>
  `${samePassword ? ' --same-password' : ''}${refresh ? ' --refresh' : ''}${check ? ' --check' : ''}`;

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
 * `pnpm seed` fills one company of a running app with a kind of company (`--kind demo|cloth|flowers|hardware|sportswear`, in `@credo/shared/demo-kinds`;
 * without it the first thing asked is which, `demo` at an empty answer). `--areas settings,staff,customers,products,stock,flow`
 * names what to add; without it a screen of checkboxes follows (all ticked at first), and the line that gives the same run
 * without the questions is printed. `--same-password` gives each person the staff area adds the root's password as typed, so
 * that one person can sign in as each; it is refused (2) before any call where the address is not `http://localhost` or
 * `http://127.0.0.1`. `--refresh`, refused the same way, brings what the company already holds under the kind's own names to the
 * entry (a department's rights, a customer's and a product's name, unit and own values, by code), one line each thing changed;
 * people, settings and steps are not refreshed, and nothing is removed. Then it asks for the app's address, the company's code and its root's password (typed unseen),
 * signs in as that root through the app's own API (every call sealed, as a page sends it), and sets and adds
 * only what the company has not chosen or does not hold, the areas always in the order settings, staff, customers,
 * products, stock, flow; each area's file says what it adds. Before any write it reads which sections of its Settings the
 * operator opened to the root; where an area needs a closed one it names them in one line and ends 1, writing nothing. What a person changed stays, said in one line; a second run adds
 * nothing, and the session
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
    let kind = args.kind;
    if (kind === null) {
      const typed = (
        await io.ask(
          `Which kind of company to fill (${KIND_NAMES.join(', ')}; Enter for ${KIND_NAMES[0]})?`,
        )
      ).trim();
      kind = typed === '' ? DEMO_KINDS[0] : (demoKindOf(typed) ?? null);
      if (kind === null) throw new Stop(`that is not a kind: ${KIND_NAMES.join(', ')}`, 2);
      io.out(
        `kind: ${kind.key}; the same run without the question: pnpm seed --kind ${kind.key}${args.areas === null ? '' : ` --areas ${args.areas.join(',')}`}${switchesOf(args)}`,
      );
    }
    let named = args.areas;
    if (named === null) {
      const picked = await io.pick(
        AREA_NAMES.map((value) => ({ value, words: AREAS[value].words })),
        { command: `pnpm seed --kind ${kind.key}${switchesOf(args)}` },
      );
      named = AREA_NAMES.filter((name) => picked.includes(name));
      io.out(
        `chosen: ${named.join(', ')}; the same run without the question: pnpm seed --kind ${kind.key} --areas ${named.join(',')}${switchesOf(args)}`,
      );
    }
    const areas = named;
    const origin = addressOf(await io.ask('The app address (https://...):'));
    // `addressOf` takes `http` for this machine alone, so a password one person typed never becomes a deployed company's, and
    // nothing a deployed company holds is ever written over
    const local = args.samePassword ? '--same-password' : args.refresh ? '--refresh' : null;
    if (local !== null && !origin.startsWith('http:')) {
      throw new Stop(`${local} is for a copy on this machine alone (http://localhost)`, 2);
    }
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
      // Before any write: the sections credo's operator has not opened to the root cannot be filled, and a half-filled company
      // is worse than none. The ticks are read from the settings, which stay open to every read; the operator ticks them in the console.
      const settings = read(
        configDocSchema,
        await call('GET', ROUTES.config, auth),
        'the settings',
      );
      const open = settingsShownOf(settings.shown);
      const closed = SHOWN_GROUPS.filter(
        (group) => !open[group] && areas.some((area) => SECTION_OF[area] === group),
      );
      if (closed.length > 0) {
        throw new Stop(
          `the root may not set: ${closed.join(', ')}. Tick them in the console, on the company's page "Tài khoản root được phép cài đặt", then run again`,
          1,
        );
      }
      const ctx: SeedCtx = {
        call,
        read,
        auth,
        out: io.out,
        check: args.check,
        kind,
        tally,
        areas,
        ...(args.samePassword ? { samePassword: password } : {}),
        ...(args.refresh ? { refresh: true } : {}),
        stockOn: stockOn(settings.config),
      };
      for (const area of areas) {
        await {
          settings: seedSettings,
          staff: seedStaff,
          customers: seedCustomers,
          products: seedProducts,
          stock: seedStock,
          flow: seedFlow,
        }[area](ctx);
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
