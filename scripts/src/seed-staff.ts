import { randomUUID } from 'node:crypto';
import {
  AUTH_HEADER,
  CLIENT_HEADER,
  clientCodeSchema,
  DEVICE_HEADER,
  type Employee,
  employeeRoutes,
  employeeListReplySchema,
  normaliseClientCode,
  normaliseEmployeeCode,
  ROUTES,
  sessionReplySchema,
  staffConfig,
  staffSetupDocSchema,
  type StaffUnit,
  addEmployeeReplySchema,
} from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_MORE_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';

/** The local demo's people, in its order: the eight, then the thirty more. */
const DEMO_PEOPLE = [...DEMO_EMPLOYEES, ...DEMO_MORE_EMPLOYEES];

export type SeedIo = {
  out: (line: string) => void;
  err: (line: string) => void;
  /** A question answered in the open: the terminal's own prompt. */
  ask: (question: string) => Promise<string>;
  /** A question answered unseen: nothing typed is shown or kept anywhere. */
  askSecret: (question: string) => Promise<string>;
  fetch?: typeof fetch;
};

/** A call the app refused, or a prompt answered with something no good. */
class Stop extends Error {
  constructor(
    message: string,
    readonly status: 1 | 2,
  ) {
    super(message);
  }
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

const unitLink = (units: readonly StaffUnit[], name: string | undefined) =>
  units.find((unit) => unit.name.trim() === name?.trim())?.id;

/**
 * `seed-staff` adds the demo's departments, positions and staff to one company of a running app.
 * It asks for the app's address, the company's code and its root's password (typed unseen), signs
 * in as that root through the app's own API, and adds only what the company does not hold: a
 * department or position missing by name, a person missing by code (by name too, where the company
 * numbers its codes in its own way). Nothing is changed or removed, and a second run adds nothing.
 *
 * Exit 0 done (also when there was nothing to add), 1 the app refused a call or could not be
 * reached, 2 an answer to a prompt that is no good, or an argument.
 */
export async function runSeedStaff(argv: string[], io: SeedIo): Promise<number> {
  if (argv.length > 0) {
    io.err('usage: pnpm seed-staff (it asks for the address, the code and the root password)');
    return 2;
  }
  let added = 0;
  try {
    const origin = addressOf(await io.ask('The app address (https://...):'));
    const code = normaliseClientCode(await io.ask("The company's code:"));
    if (!clientCodeSchema.safeParse(code).success) throw new Stop('that is not a company code', 2);
    const password = await io.askSecret("The company root's password (not shown):");
    if (password === '') throw new Stop('no password was typed', 2);

    const device = `seed-staff-${randomUUID()}`;
    const call = async (method: string, path: string, auth: string | null, body?: unknown) => {
      const headers: Record<string, string> = { [CLIENT_HEADER]: code, [DEVICE_HEADER]: device };
      if (auth !== null) headers[AUTH_HEADER] = auth;
      if (body !== undefined) headers['content-type'] = 'application/json';
      let reply: Response;
      try {
        reply = await (io.fetch ?? fetch)(origin + path, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(20_000),
        });
      } catch {
        throw new Stop(`${method} ${path}: the app could not be reached`, 1);
      }
      const json: unknown = await reply.json().catch(() => null);
      if (!reply.ok) {
        const said = (json as { error?: unknown } | null)?.error;
        throw new Stop(
          `${method} ${path} was refused with ${reply.status}${typeof said === 'string' ? `: ${said}` : ''}`,
          1,
        );
      }
      return json;
    };
    const read = <T>(
      schema: {
        safeParse: (v: unknown) => { success: true; data: T } | { success: false };
      },
      json: unknown,
      what: string,
    ): T => {
      const parsed = schema.safeParse(json);
      if (!parsed.success) throw new Stop(`the app's answer for ${what} could not be read`, 1);
      return parsed.data;
    };

    const session = read(
      sessionReplySchema,
      await call('POST', ROUTES.signIn, null, { name: 'root', password }),
      'the sign-in',
    );
    io.out(`signed in as the root of ${code}`);
    const auth = session.authId;

    // The setup: units missing by name are added; every stored one is sent back as read.
    const stored = read(
      staffSetupDocSchema,
      await call('GET', ROUTES.staffSetup, auth),
      'the staff setup',
    );
    let setup = stored.setup;
    const keep = (unit: StaffUnit) => ({
      id: unit.id,
      name: unit.name,
      permissions: unit.permissions,
      extra: unit.extra,
    });
    const fresh = (kind: 'departments' | 'positions') =>
      DEMO_STAFF_SETUP[kind].filter((unit) => unitLink(setup[kind], unit.name) === undefined);
    const [newDepartments, newPositions] = [fresh('departments'), fresh('positions')];
    const setupAdds = newDepartments.length + newPositions.length;
    if (setupAdds === 0) {
      io.out('setup: nothing to add');
    } else {
      const unit = ({ name, permissions, extra }: StaffUnit) => ({ name, permissions, extra });
      const saved = read(
        staffSetupDocSchema,
        await call('PUT', ROUTES.staffSetup, auth, {
          setup: {
            ...setup,
            departments: [...setup.departments.map(keep), ...newDepartments.map(unit)],
            positions: [...setup.positions.map(keep), ...newPositions.map(unit)],
          },
          version: stored.version,
        }),
        'the saved staff setup',
      );
      setup = saved.setup;
      for (const unit of newDepartments) io.out(`setup: added the department ${unit.name}`);
      for (const unit of newPositions) io.out(`setup: added the position ${unit.name}`);
    }

    // The people: a person is held when the code is, or the name where the company has its own numbering.
    const { employees: listed } = read(
      employeeListReplySchema,
      await call('GET', ROUTES.employees, auth),
      'the staff list',
    );
    const ownNumbering = staffConfig(setup).numbering.prefix !== staffConfig({}).numbering.prefix;
    const codes = new Set(listed.map((person) => normaliseEmployeeCode(person.code)));
    const names = new Set(listed.map((person) => person.name.trim().toLowerCase()));
    let held = 0;
    for (const person of DEMO_PEOPLE) {
      if (
        codes.has(normaliseEmployeeCode(person.code)) ||
        (ownNumbering && names.has(person.name.trim().toLowerCase()))
      ) {
        held += 1;
        continue;
      }
      const reply = read(
        addEmployeeReplySchema,
        await call('POST', ROUTES.employees, auth, addRequest(person, setup)),
        `the add of ${person.code}`,
      );
      added += 1;
      io.out(`added ${person.code} ${person.name}`);
      if (person.archived) {
        await call('POST', employeeRoutes.archive(reply.employee.employee.id), auth, {
          version: reply.employee.version,
        });
        io.out(`locked ${person.code}`);
      }
    }
    io.out(
      added === 0 && setupAdds === 0
        ? `nothing to add: all ${held} people are there`
        : `people: ${added} added, ${held} already there`,
    );
    return 0;
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    io.err(error.message);
    if (added > 0) io.err(`stopped after adding ${added} people`);
    return error.status;
  }
}

/** One demo person as the add asks for it: the department and position by the company's own ids. */
function addRequest(person: Employee, setup: { departments: StaffUnit[]; positions: StaffUnit[] }) {
  return {
    name: person.name,
    code: person.code,
    extra: person.extra,
    ...(person.shortName === undefined ? {} : { shortName: person.shortName }),
    ...(person.personal === undefined ? {} : { personal: person.personal }),
    departmentId: unitLink(setup.departments, person.department?.name) ?? null,
    positionId: unitLink(setup.positions, person.position?.name) ?? null,
  };
}
