import { readFile } from 'node:fs/promises';
import { buildApp } from '@credo/bff';
import { createClient, deleteClient, ROOT_NAME, STARTING_COMPANY } from '@credo/bff/clients';
import { newId } from '@credo/bff/ids';
import {
  type ActivityClient,
  AUTH_HEADER,
  CLIENT_HEADER,
  clientAddress,
  clientCodeSchema,
  copyRoute,
  type CStorageClient,
  DEVICE_HEADER,
  type EmployeeDoc,
  employeeCodeIsValid,
  employeeRoutes,
  emailSchema,
  KEPT_CODES,
  markLettersAreDrawn,
  nameSchema,
  normaliseSignInName,
  recordKeys,
  ROUTES,
  type SessionReply,
  signInRoutes,
  type StaffCopyData,
  storedClientSchema,
} from '@credo/shared';
import { DEMO_KINDS, demoKindOf } from '@credo/shared/demo-kinds';
import { z } from 'zod';
import { makeDays } from './days-make';
import type { daysPace } from './days-pace';
import type { PhotoSink } from './running/photo-store';
import { runSeed } from './seed';

/** The first password of each shop's root on `pnpm local`, the same on every run: a person can
 * remember and type it, and it meets the app's rule (`passwordIsValid`). For a shop alone, on a stack
 * of this machine: the demo company of `pnpm stack` and the walks has a new one each run. */
export const LOCAL_ROOT_PASSWORD = 'Demo1234!';

/** One shop of the file: a company's settings, and the kind of data it is filled with as it is made, if any; nothing reads which
 * shop it is, or which kind. */
const shopSchema = z.strictObject({
  code: clientCodeSchema.refine((code) => !KEPT_CODES.includes(code), 'a code kept from companies'),
  name: nameSchema,
  markLetters: z
    .string()
    .refine(markLettersAreDrawn, 'one or two letters the app draws')
    .optional(),
  kind: z
    .string()
    .refine(
      (kind) => demoKindOf(kind) !== undefined,
      `a kind of \`pnpm seed\`: ${DEMO_KINDS.map((kind) => kind.key).join(', ')}`,
    )
    .optional(),
  owner: z
    .strictObject({
      name: nameSchema,
      code: z.string().refine(employeeCodeIsValid, 'a code').optional(),
      email: emailSchema.optional(),
    })
    .refine(({ code, email }) => code !== undefined || email !== undefined, 'a code or an email'),
});
export type Shop = z.infer<typeof shopSchema>;

const shopsSchema = z.array(shopSchema).superRefine((shops, context) => {
  const codes = shops.map(({ code }) => code);
  for (const [at, code] of codes.entries()) {
    if (codes.indexOf(code) !== at) {
      context.addIssue({ code: 'custom', message: `the code ${code} stands twice`, path: [at] });
    }
  }
});

/** The shops of the file, none where there is no file, or why the file does not read. */
export async function readShops(path: string): Promise<{ shops: Shop[] | null } | string> {
  const unread = (why: string) => `${path} does not read: ${why}`;
  let found: unknown;
  try {
    found = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { shops: null };
    return unread((error as Error).message);
  }
  const parsed = shopsSchema.safeParse(found);
  if (parsed.success) return { shops: parsed.data };
  return unread(
    parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'the file'}: ${issue.message}`)
      .join('; '),
  );
}

/** What the owner types to sign in, as the app takes it. */
const signInNames = ({ owner }: Shop) =>
  [owner.code === undefined ? undefined : normaliseSignInName(owner.code), owner.email]
    .filter((name) => name !== undefined)
    .join(' or ');

const DEVICE = 'device-local-shops';

/** How far the making of a shop got, by code: `filling` is noted before a shop is made and filled, `filled` once it stands whole.
 * A copy made before these notes has none, and its shops read as whole. */
export type Fills = Readonly<Record<string, 'filling' | 'filled'>>;

/** The one line of a shop whose making or filling did not end: it is never filled, changed or deleted by itself. */
const notWhole = (name: string) =>
  `${name}: its making or filling did not end, so it may not be whole; unless you finished it by hand, to make it new: pnpm local down (it deletes every shop on this copy), then pnpm local up`;

/** The owner's sign-in name and the root's password, set as the root through the app's own routes. */
async function setSignIns(storage: CStorageClient, shop: Shop, password: string) {
  // The back end's own code in this process: no operator signs in, so no passkey is ever checked
  // against this address or challenge signed under this key.
  const app = buildApp({
    storage,
    now: Date.now,
    origin: 'http://localhost',
    serviceKey: 'the local shops',
    logger: false,
  });
  let authId = '';
  const call = async <T>(method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => {
    const reply = await app.inject({
      method,
      url,
      headers: {
        [CLIENT_HEADER]: shop.code,
        [DEVICE_HEADER]: DEVICE,
        ...(authId ? { [AUTH_HEADER]: authId } : {}),
      },
      payload,
    });
    if (reply.statusCode >= 300) throw new Error(`${method} ${url} answered ${reply.statusCode}`);
    return reply.json<T>();
  };
  try {
    ({ authId } = await call<SessionReply>('POST', ROUTES.signIn, { name: ROOT_NAME, password }));
    // The owner is the one person the create made.
    const { data } = await call<{ data: StaffCopyData }>('GET', copyRoute('staff'));
    let doc: EmployeeDoc = data.people[0];
    const { code, email } = shop.owner;
    if (code !== undefined) {
      doc = await call<EmployeeDoc>('PUT', employeeRoutes.one(doc.employee.id), {
        version: doc.version,
        name: doc.employee.name,
        extra: doc.employee.extra,
        code,
      });
    }
    if (email !== undefined) {
      await call('PUT', signInRoutes.email(doc.employee.id), { version: doc.version, email });
    }
    // Last: from here the shop's password is the one the command prints.
    await call('PUT', signInRoutes.password, { current: password, password: LOCAL_ROOT_PASSWORD });
  } finally {
    await app.close();
  }
}

/** Removes the one company just made, by the product's own delete. */
async function removeShop(storage: CStorageClient, shop: Shop) {
  // The create wrote the code's index a moment ago.
  const held = (await storage.getRecord(recordKeys.client(shop.code)))!;
  const index = { ...storedClientSchema.parse(held.data), tag: held.tag };
  await deleteClient(storage, { code: shop.code, index, by: newId(), now: Date.now });
}

/**
 * One shop made as the operator's create makes a company, but with every section of its Settings open,
 * no first setup unless `firstSetup` leaves it open, the email sign-in on where the owner has an email, and the root's password the local
 * one. `held` where the code is taken: nothing is written. A failure after the create removes the
 * company and is passed on.
 */
export async function makeShop(
  storage: CStorageClient,
  shop: Shop,
  { firstSetup = false } = {},
): Promise<{ id: string } | 'held'> {
  const { code, name, markLetters, owner } = shop;
  const made = await createClient(storage, {
    ...STARTING_COMPANY,
    code,
    name,
    madeAt: Date.now(),
    methods: { ...STARTING_COMPANY.methods, email: owner.email !== undefined },
    settings: { ...STARTING_COMPANY.settings, ...(markLetters !== undefined && { markLetters }) },
    shown: undefined,
    firstSetup,
    owner: { name: owner.name },
  });
  if (made === 'taken') return 'held';
  try {
    await setSignIns(storage, shop, made.password);
  } catch (error) {
    await removeShop(storage, shop).catch((failed: unknown) => {
      throw new Error(
        `${(error as Error).message}; and it could not be removed: ${(failed as Error).message}`,
      );
    });
    throw error;
  }
  return { id: made.id };
}

/**
 * Fills a shop just made with its kind's data, by `pnpm seed` itself against the copy's own address: every area, or the `only`
 * named, each person added signing in with the local password. The keeper answers its questions; only what went wrong is kept of what it says. Returns
 * what to add to the shop's line, or the one line of a fill that failed, with the command that does it by hand.
 */
export async function fillShop(
  { code, name }: Shop,
  kind: string,
  origin: string,
  only?: readonly string[],
): Promise<{ filled: string } | { failed: string }> {
  const errors: string[] = [];
  let areas: string[] = [...(only ?? [])];
  let status: number;
  const named = only ? ['--areas', only.join(',')] : [];
  try {
    status = await runSeed(['--kind', kind, '--same-password', ...named], {
      out: () => undefined,
      err: (line) => errors.push(line),
      ask: (question) => Promise.resolve(question.includes('address') ? origin : code),
      askSecret: () => Promise.resolve(LOCAL_ROOT_PASSWORD),
      pick: (items) => {
        areas = items.map((item) => item.value);
        return Promise.resolve(areas);
      },
    });
  } catch (error) {
    errors.push((error as Error).message);
    status = 1;
  }
  if (status === 0) {
    return { filled: `, filled as ${kind}` };
  }
  return {
    failed: `${name}: not filled: ${errors.join('; ')}; by hand: pnpm seed --kind ${kind} --areas ${areas.join(',')} --same-password (address ${origin}, code ${code})`,
  };
}

/** What the days of a shop's kind are made with: the audit service the product writes its log to, and where the pictures go. */
export type DaysSink = {
  activity: ActivityClient;
  photos: PhotoSink;
  /** Told where the days stand after each act (`makeDays`); the local copy's own start gives none. */
  watch?: ReturnType<typeof daysPace>;
};

/**
 * Gives a shop just filled the days of its kind (`makeDays`), where the kind has any. Returns what its line says of them, or
 * the one line of days that stopped part way, the shop staying as far as it got.
 */
export async function daysOfShop(
  storage: CStorageClient,
  { code, name }: Shop,
  kind: string,
  sink: DaysSink,
): Promise<{ said: string; failed?: string }> {
  const { days } = demoKindOf(kind)!;
  if (!days) return { said: '' };
  try {
    const password = LOCAL_ROOT_PASSWORD;
    const made = await makeDays({ storage, code, password, days, now: Date.now(), ...sink });
    return { said: `, with ${made} orders of the last ${days.back} days` };
  } catch (error) {
    return {
      said: '',
      failed: `${name}: its orders of the last ${days.back} days stopped, the shop left as it is: ${(error as Error).message}`,
    };
  }
}

/**
 * At each start of the local copy: makes the shops of the file that this copy never made, and says of
 * each where it is, and whether it is whole (`Fills`). A shop made now that names a kind is then filled with it (`fillShop`) and, where `days` is given, the days of
 * that kind (`daysOfShop`), once: a shop made before is never filled, changed or called again, and a fill or days that failed are
 * not tried again. `made` holds the id each shop was made under, by code, so that a shop deleted in
 * the console does not come back; `note` is told of it as each is made, and of `fills` before and after. A company the copy holds under a
 * shop's code and did not make is left as it is. Returns the lines `up` prints.
 */
export async function setUpShops(options: {
  storage: CStorageClient;
  path: string;
  origin: string;
  made: Readonly<Record<string, string>>;
  fills?: Fills;
  note: (made: Record<string, string>, fills: Fills) => Promise<void>;
  days?: DaysSink;
}): Promise<string[]> {
  const { storage, path, origin, note } = options;
  const read = await readShops(path);
  if (typeof read === 'string') return [`no shop was made: ${read}`];
  if (!read.shops?.length) {
    const why = read.shops === null ? `there is no file ${path}` : `${path} names none`;
    return [`no shops: ${why}, so no company is made`];
  }
  const made = { ...options.made };
  const fills = { ...options.fills };
  const noted = () => note({ ...made }, { ...fills });
  const lines: string[] = [];
  let signIns = false;
  for (const shop of read.shops) {
    const { code, name } = shop;
    const held = `${name}: the code ${code} holds a company already, left as it is`;
    let fill: Awaited<ReturnType<typeof fillShop>> = { filled: '' };
    let days: Awaited<ReturnType<typeof daysOfShop>> = { said: '' };
    try {
      const making = !(code in made);
      if (making) {
        // Noted first: a start that ends before the shop's id is noted leaves a company nobody can sign in to, which the next says.
        const begun = fills[code] !== undefined;
        fills[code] = 'filling';
        await noted();
        const result = await makeShop(storage, shop);
        if (result === 'held') {
          if (begun) lines.push(notWhole(name));
          else {
            delete fills[code];
            await noted();
            lines.push(held);
          }
          continue;
        }
        made[code] = result.id;
        await noted();
        // Noted first: a start that ends part way through a fill leaves the shop made, and never fills it again.
        if (shop.kind !== undefined) {
          fill = await fillShop(shop, shop.kind, origin);
          if ('filled' in fill && options.days) {
            days = await daysOfShop(storage, shop, shop.kind, options.days);
          }
        }
        if (!('failed' in fill) && days.failed === undefined) {
          fills[code] = 'filled';
          await noted();
        }
      }
      const index = await storage.getRecord(recordKeys.client(code));
      if (!index) lines.push(`${name}: deleted on this copy, not made again`);
      else if (storedClientSchema.parse(index.data).id !== made[code]) lines.push(held);
      else {
        const filled =
          'filled' in fill && fill.filled !== ''
            ? `${fill.filled}${days.said}, each person signing in by their code`
            : '';
        lines.push(
          `${name}: ${clientAddress(origin, code)}, sign in as ${signInNames(shop)}${filled}`,
        );
        if ('failed' in fill) lines.push(fill.failed);
        if (days.failed !== undefined) lines.push(days.failed);
        // The start that made the shop has said what failed; each later one says it is not whole.
        if (!making && fills[code] === 'filling') lines.push(notWhole(name));
        signIns = true;
      }
    } catch (error) {
      lines.push(`${name}: not made: ${(error as Error).message}`);
    }
  }
  if (signIns) lines.push(`each shop was made with the password ${LOCAL_ROOT_PASSWORD}`);
  return lines;
}
