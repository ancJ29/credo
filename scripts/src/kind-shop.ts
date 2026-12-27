import { ROOT_NAME } from '@credo/bff/clients';
import { buildApp } from '@credo/bff';
import {
  type ActivityClient,
  copyRoute,
  type CStorageClient,
  driversOf,
  type StaffCopyData,
} from '@credo/shared';
import type { DemoKind } from '@credo/shared/demo-kinds';
import { companyCalls } from './days-make';
import { daysPace } from './days-pace';
import { makeLimits, type ShopLimits } from './kind-shop-limits';
import { daysOfShop, fillShop, LOCAL_ROOT_PASSWORD, makeShop, type Shop } from './local-companies';
import type { PhotoSink } from './running/photo-store';

/** What `CREDO_SHOP` tells a command of the two companies made for a kind: the filled shop (its root, its people with a
 * sign-in, the owner left to the root, and the records at the app's limits) and the empty one. */
export type KindShop = {
  code: string;
  name: string;
  rootName: string;
  rootPassword: string;
  people: {
    code: string;
    name: string;
    password: string;
    drives: boolean;
    department: string | null;
  }[];
  limits: ShopLimits;
  empty: { code: string; rootName: string; rootPassword: string };
};

/** A standing stack, as the making writes into it. */
export type ShopStack = {
  storage: CStorageClient;
  /** The front's address, which `pnpm seed` signs in to. */
  url: string;
  activity: ActivityClient;
  photos: PhotoSink;
};

/** The areas of `pnpm seed` that write no record: the steps are not among them, since they name departments, and a
 * company that holds a department has no first setup left. */
const EMPTY_AREAS = ['settings'];

const companyOf = (code: string, name: string): Shop => ({
  code,
  name,
  owner: { name: 'Chủ cửa hàng', code: 'CHU' },
});

/** One company made as the shops of `pnpm local` are, then filled by `pnpm seed`: every area, or those `only` names. */
async function made(
  { storage, url }: ShopStack,
  company: Shop,
  kind: string,
  options: { firstSetup: boolean; only?: string[] },
) {
  if ((await makeShop(storage, company, options)) === 'held') {
    throw new Error(`the code ${company.code} holds a company already`);
  }
  const filled = await fillShop(company, kind, url, options.only);
  if ('failed' in filled) throw new Error(filled.failed);
}

/** The people of a company with a sign-in of their own, the owner apart, and whether each may be named as a driver. */
async function peopleOf({ storage }: ShopStack, code: string): Promise<KindShop['people']> {
  const app = buildApp({
    storage,
    now: Date.now,
    origin: 'http://localhost',
    serviceKey: 'the local shops',
    logger: false,
  });
  try {
    const { call, signIn } = companyCalls(app, code);
    const root = await signIn(ROOT_NAME, LOCAL_ROOT_PASSWORD);
    const { data } = await call<{ data: StaffCopyData }>('GET', copyRoute('staff'), root);
    const drivers = new Set(
      driversOf(
        data.setup,
        data.people.map(({ employee }) => employee),
      ).map(({ id }) => id),
    );
    return data.people
      .filter(({ employee, signIn: own }) => own.ready && !employee.owner && !employee.archived)
      .map(({ employee }) => ({
        code: employee.code,
        name: employee.name,
        password: LOCAL_ROOT_PASSWORD,
        drives: drivers.has(employee.id),
        department: employee.department?.name ?? null,
      }));
  } finally {
    await app.close();
  }
}

/**
 * The two companies of `DEMO_FILL=kind:<key>`: a shop filled with the kind, the days of its kind and the records at the
 * app's limits (`makeLimits`), and an empty one with the kind's settings and its first setup open. A step that fails
 * throws with its reason: nobody is handed half a shop. `say` is told how far the days have got as they are made, and
 * days too slow to end within their limit are stopped (`daysPace`). The kind's key is only the parameter; every pick is read from
 * what the companies hold.
 */
export async function makeKindShop(
  stack: ShopStack,
  kind: DemoKind,
  say: (line: string) => void,
): Promise<KindShop> {
  const { key } = kind;
  const shop = companyOf(`shop-${key}`, `Cửa hàng mẫu (${key})`);
  await made(stack, shop, key, { firstSetup: false });
  const days = await daysOfShop(stack.storage, shop, key, { ...stack, watch: daysPace(say) });
  if (days.failed !== undefined) throw new Error(days.failed);
  const people = await peopleOf(stack, shop.code);
  const limits = await makeLimits({ ...stack, code: shop.code, password: LOCAL_ROOT_PASSWORD });
  const empty = companyOf(`empty-${key}`, `Cửa hàng mới (${key})`);
  await made(stack, empty, key, { firstSetup: true, only: EMPTY_AREAS });
  const root = { rootName: ROOT_NAME, rootPassword: LOCAL_ROOT_PASSWORD };
  return {
    code: shop.code,
    name: shop.name,
    ...root,
    people,
    limits,
    empty: { code: empty.code, ...root },
  };
}
