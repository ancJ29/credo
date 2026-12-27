import { newId } from '@credo/bff/ids';
import {
  type Customer,
  type CustomField,
  type Employee,
  DEFAULT_LINE,
  type Line,
  type Presses,
  type SettingsShown,
  type Product,
  pricesOn,
  scrambleJson,
  startingConfig,
  type StaffSetup,
  type StaffUnit,
  type Stock,
  type TenantConfig,
  tunnelRequestSchema,
  unscrambleJson,
} from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_MORE_EMPLOYEES } from '@credo/shared/demo';
import type { DemoUnit } from '@credo/shared/demo-kinds';
import { expect } from 'vitest';
import { runSeed } from './seed';

// What the four seed test files share: the fake app of a company, and the way a case runs the command.

/** Every demo person, as the command adds them. */
export const ALL = [...DEMO_EMPLOYEES, ...DEMO_MORE_EMPLOYEES];
/** The one secret every test types; no line the command prints may hold it. */
export const SECRET = 'Pa55word!notreal-for-test';
export const CODE = 'acme-test';

export type App = {
  setup: StaffSetup;
  customers: Customer[];
  /** The own fields the company has set for its customers. */
  customerFields: CustomField[];
  products: Product[];
  /** The own fields the company has set for its products. */
  productFields: CustomField[];
  /** The products' figures: one record a product that holds any. */
  stock: Stock[];
  version: string;
  /** The company's settings and the version they stand at. */
  config: TenantConfig;
  configVersion: string;
  /** The sections of Settings the operator opened to the root, as the settings name them; none, a company with no ticks saved, which has every section open. */
  shown?: SettingsShown;
  /** The own fields the company has set for its orders and its delivery notes. */
  orderFields: CustomField[];
  deliveryFields: CustomField[];
  /** The own fields' versions, by list: `''` where the company never saved them. */
  fieldVersions: { customers: string; products: string; orders?: string; deliveries?: string };
  /** The company's own steps; none, a company that saved none. */
  flow: Line | null;
  presses: Presses | null;
  employees: Employee[];
  /** The call count that answers with a refusal, by `METHOD path`, and with what. */
  refuse: Record<string, { status: number; body: unknown; at?: number }>;
  /** The sealed calls as the app read them, and the plain ones it turned away. */
  calls: string[];
  headers: Record<string, string | undefined>[];
  bodies: string[];
  plain: string[];
  count: Record<string, number>;
  outer?: 'door' | 'garbled';
  staleAfterRead?: boolean;
  archiveFails?: boolean;
};

export const emptySetup = (): StaffSetup => ({ departments: [], positions: [], extra: {} });
export const app = (over: Partial<App> = {}): App => ({
  setup: emptySetup(),
  customers: [],
  customerFields: [],
  products: [],
  productFields: [],
  stock: [],
  orderFields: [],
  deliveryFields: [],
  version: '',
  config: startingConfig('Acme'),
  configVersion: 'c1',
  fieldVersions: { customers: '', products: '' },
  flow: null,
  presses: null,
  employees: [],
  refuse: {},
  calls: [],
  headers: [],
  bodies: [],
  plain: [],
  count: {},
  ...over,
});

export const unit = ({
  name,
  permissions,
  extra,
  colourSlot = 1,
}: DemoUnit & { colourSlot?: number }) => ({
  id: newId(),
  name,
  colourSlot,
  permissions,
  extra,
});

type Body = {
  password?: string;
  code: string;
  name: string;
  extra: Record<string, unknown>;
  departmentId: string | null;
  positionId: string | null;
  setup: StaffSetup;
  version?: string | null;
  config: TenantConfig;
  line: Line;
  presses: Presses;
};
type Reply = { status: number; text: string };

/** A fake of the company's app, as a deployed one is: it takes only sealed calls and answers 406 to a plain one. */
export function fake(state: App): typeof fetch {
  const json = (status: number, body: unknown): Reply => ({ status, text: JSON.stringify(body) });
  return (async (input: string, init: { method: string; body: Uint8Array }) => {
    if (new URL(input).pathname !== '/api/request') {
      state.plain.push(input);
      return new Response('{"error":"Not acceptable"}', { status: 406 });
    }
    if (state.outer === 'door') return new Response('{"error":"Forbidden"}', { status: 403 });
    if (state.outer === 'garbled') return new Response('not sealed', { status: 200 });
    const call = tunnelRequestSchema.parse(await unscrambleJson(init.body));
    const key = `${call.method} ${call.path}`;
    state.calls.push(key);
    state.headers.push(call.headers);
    state.bodies.push(call.body === undefined ? '' : JSON.stringify(call.body));
    state.count[key] = (state.count[key] ?? 0) + 1;
    const reply = answer(state, key, call.path, (call.body ?? {}) as Body);
    const sealed = { status: reply.status, type: 'application/json', text: reply.text };
    return new Response(Buffer.from(await scrambleJson(sealed, new Uint8Array(16))), {
      status: 200,
    });
  }) as unknown as typeof fetch;

  function answer(state: App, key: string, path: string, body: Body): Reply {
    const refused = state.refuse[key];
    if (refused && (refused.at === undefined || refused.at === state.count[key])) {
      return refused.body === 'text'
        ? { status: refused.status, text: '<html>' }
        : json(refused.status, refused.body);
    }
    if (key === 'POST /api/auth/sign-in') {
      return body.password === SECRET
        ? json(200, {
            authId: 'auth-1',
            expiresAt: 1,
            user: { name: 'root', root: true, permissions: {} },
          })
        : json(401, { error: 'Unauthorized' });
    }
    if (key === 'POST /api/auth/sign-out') return json(200, {});
    if (key === 'GET /api/staff-setup') {
      const served = json(200, { setup: state.setup, version: state.version });
      // somebody else saves the setup between this read and the save
      if (state.staleAfterRead) state.version = 'newer';
      return served;
    }
    if (key === 'PUT /api/staff-setup') {
      if (body.version !== state.version) return json(409, { error: 'Conflict' });
      const sent = body.setup;
      const withIds = (units: StaffUnit[]) =>
        units.map((u) => ({ ...u, id: u.id ?? newId(), colourSlot: 1 }));
      state.setup = {
        ...sent,
        departments: withIds(sent.departments),
        positions: withIds(sent.positions),
      };
      state.version = 'v2';
      return json(200, { setup: state.setup, version: state.version });
    }
    if (key === 'GET /api/copies/staff') {
      const people = state.employees.map((employee) => ({
        employee,
        version: newId(),
        signIn: { name: employee.code, ready: false },
      }));
      const data = { setup: state.setup, people };
      return json(200, { changed: true, version: '.....dev', data });
    }
    if (key === 'POST /api/employees') {
      const link = (units: StaffUnit[], id: string | null) => {
        const found = units.find((u) => u.id === id);
        return found ? { id: found.id, name: found.name } : null;
      };
      const person: Employee = {
        id: newId(),
        code: body.code,
        name: body.name,
        department: link(state.setup.departments, body.departmentId),
        position: link(state.setup.positions, body.positionId),
        permissions: {},
        archived: false,
        extra: body.extra,
      };
      state.employees.push(person);
      return json(201, {
        employee: { employee: person, version: 'e1', signIn: { name: body.code, ready: true } },
        password: 'FirstPass1!',
        copy: { before: newId(), after: newId() },
      });
    }
    if (key === 'GET /api/config') {
      return json(200, {
        config: state.config,
        version: state.configVersion,
        ...(state.shown ? { shown: state.shown } : {}),
      });
    }
    if (key === 'PUT /api/config') {
      if (body.version !== state.configVersion) return json(409, { error: 'Conflict' });
      state.config = body.config;
      state.configVersion = 'c2';
      return json(200, { config: state.config, version: state.configVersion });
    }
    for (const [list, route, held] of [
      ['customers', '/api/customer-setup', 'customerFields'],
      ['products', '/api/product-setup', 'productFields'],
      ['orders', '/api/order-fields', 'orderFields'],
      ['deliveries', '/api/delivery-fields', 'deliveryFields'],
    ] as const) {
      const fields = () => state[held];
      const version = () => state.fieldVersions[list] ?? '';
      if (key === `GET ${route}`) {
        return json(200, { setup: { customFields: fields() }, version: version() });
      }
      if (key === `PUT ${route}`) {
        if (body.version !== version()) return json(409, { error: 'Conflict' });
        const sent = (body as unknown as { setup: { customFields: CustomField[] } }).setup;
        state[held] = sent.customFields;
        state.fieldVersions[list] = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
        return json(200, { setup: sent, version: state.fieldVersions[list] });
      }
    }
    if (key === 'GET /api/flow-setup') {
      return json(200, {
        line: state.flow ?? DEFAULT_LINE,
        version: state.flow === null ? null : 'f1',
      });
    }
    if (key === 'GET /api/flow-setup/presses') {
      return json(200, {
        presses: state.presses ?? {},
        version: state.presses === null ? null : '01ARZ3NDEKTSV4RRFFQ69G5FAV',
      });
    }
    if (key === 'PUT /api/flow-setup/presses') {
      state.presses = body.presses;
      return json(200, { presses: state.presses, version: '01ARZ3NDEKTSV4RRFFQ69G5FAV' });
    }
    if (key === 'PUT /api/flow-setup') {
      if (body.version !== null) return json(409, { error: 'Conflict' });
      state.flow = body.line;
      return json(200, { line: state.flow, version: 'f1' });
    }
    if (key === 'GET /api/copies/customers') {
      const records = state.customers.map((record) => ({ v: newId(), record }));
      return json(200, { changed: true, version: newId(), data: { records } });
    }
    if (key === 'POST /api/customers') {
      const code = body.code.trim().toUpperCase();
      if (state.customers.some((one) => one.code === code)) return json(409, { error: 'Conflict' });
      const customer: Customer = { id: newId(), code, name: body.name, extra: body.extra };
      state.customers.push(customer);
      const copy = { before: newId(), after: newId() };
      return json(200, { v: newId(), record: customer, copy });
    }
    if (key === 'GET /api/copies/products') {
      const records = state.products.map((record) => ({ v: newId(), record }));
      return json(200, { changed: true, version: newId(), data: { records } });
    }
    if (key === 'POST /api/products') {
      const code = body.code.trim().toUpperCase();
      if (state.products.some((one) => one.code === code)) return json(409, { error: 'Conflict' });
      const { unit, price, stocked } = body as unknown as Pick<
        Product,
        'unit' | 'price' | 'stocked'
      >;
      if (price === undefined && pricesOn(state.config)) return json(400, { error: 'Bad request' });
      const product: Product = {
        id: newId(),
        code,
        name: body.name,
        unit,
        ...(price === undefined ? {} : { price }),
        stocked,
        extra: body.extra,
      };
      state.products.push(product);
      return json(200, { v: newId(), record: product, copy: { before: newId(), after: newId() } });
    }
    if (key === 'GET /api/copies/stock') {
      const records = state.stock.map((record) => ({ v: newId(), record }));
      return json(200, { changed: true, version: newId(), data: { records } });
    }
    const received = /^\/api\/products\/([^/]+)\/stock\/received$/.exec(path);
    if (received) {
      const product = state.products.find((one) => one.id === received[1])!;
      const { received: units } = body as unknown as { received: number };
      state.stock.push({ id: product.id, hand: units, held: 0 });
      return json(200, {
        id: product.id,
        kept: true,
        version: newId(),
        hand: units,
        held: 0,
        moves: [],
        holds: [],
      });
    }
    const given = /^\/api\/employees\/([^/]+)\/password$/.exec(path);
    if (given) return json(200, { password: body.password });
    const saved = /^PUT \/api\/employees\/([^/]+)$/.exec(key);
    if (saved) {
      const found = state.employees.find((p) => p.id === saved[1])!;
      const unit = state.setup.departments.find((one) => one.id === body.departmentId)!;
      found.department = { id: unit.id, name: unit.name };
      return json(200, {});
    }
    const changed = /^PUT \/api\/(customers|products)\/([^/]+)$/.exec(key);
    if (changed) {
      const held: { id: string }[] = changed[1] === 'customers' ? state.customers : state.products;
      const { version: _version, ...values } = body as unknown as Record<string, unknown>;
      const at = held.findIndex((one) => one.id === changed[2]);
      held[at] = { ...held[at], ...values };
      return json(200, {});
    }
    if (path.endsWith('/archive')) {
      if (state.archiveFails) return json(500, { error: 'Server error' });
      const found = state.employees.find((p) => path.includes(p.id))!;
      found.archived = true;
      return json(200, {});
    }
    return json(404, { error: 'no such route' });
  }
}

export type Typed = {
  /** The answer to the question of the kind, which a case asks by naming it (`''`: Enter, the first kind); where it is left out the run is given `--kind demo`. */
  kind?: string;
  address?: string;
  code?: string;
  password?: string;
  /** What the checkbox question gives back; every area where nothing is said. */
  picked?: string[];
  listen?: (stop: () => void) => void;
  close?: () => void;
};

/** One run of the command on a fake app, with what it printed, what it asked and the questions of the checkboxes it was shown. */
export async function run(state: App, typed: Typed = {}, argv: string[] = ['--areas', 'staff']) {
  const out: string[] = [];
  const err: string[] = [];
  const asked: string[] = [];
  const shown: string[][] = [];
  const given =
    argv.includes('--kind') || typed.kind !== undefined ? argv : ['--kind', 'demo', ...argv];
  const status = await runSeed(given, {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    ask: (question) => {
      asked.push(question);
      return Promise.resolve(
        question.includes('kind')
          ? (typed.kind ?? '')
          : question.includes('address')
            ? (typed.address ?? 'https://ridge.example.test')
            : (typed.code ?? ` ${CODE.toUpperCase()} `),
      );
    },
    askSecret: () => Promise.resolve(typed.password ?? SECRET),
    pick: (items) => {
      shown.push(items.map((item) => item.value));
      return Promise.resolve(typed.picked ?? items.map((item) => item.value));
    },
    fetch: fake(state),
    listen: typed.listen,
    close: typed.close,
  });
  // the password is in no line the command prints, and in no prompt
  for (const line of [...out, ...err, ...asked]) expect(line).not.toContain(SECRET);
  return { status, out, err, asked, shown };
}
