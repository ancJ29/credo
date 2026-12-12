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
  type StaffFields,
  type StaffUnit,
  type StaffSetup,
  addEmployeeReplySchema,
} from '@credo/shared';
import { sealedFetch } from './ridge-seal';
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
  /** Called once the sign-in has answered: the caller then starts to listen for Ctrl-C (before it, Ctrl-C ends the run at once). */
  signedIn?: () => void;
  /** Aborted by Ctrl-C after the sign-in: the next call is not made, the session is signed out and the run ends `stopped`. */
  interrupt?: AbortSignal;
};

/** A call the app refused, or a prompt answered with something no good. */
class Stop extends Error {
  constructor(
    message: string,
    readonly status: 1 | 2 | 130,
    /** The app's status where the app refused a call. */
    readonly http?: number,
  ) {
    super(message);
  }
}

/** What a terminal gives a prompt: the keys in, the text out. */
export type Terminal = {
  input: Pick<NodeJS.ReadStream, 'on' | 'off' | 'resume' | 'pause'> & {
    setRawMode?: (mode: boolean) => unknown;
  };
  output: { write: (text: string) => unknown };
};

const ESCAPES = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z~]`, 'g');

/**
 * One prompt session for every question of a run, over a terminal's keys read raw while a question
 * is open: Enter ends the answer and the rest of what arrived with it (a pasted block's later lines) is
 * dropped unseen; Backspace takes back what was typed and never the question; a secret is not shown;
 * Ctrl-C, Ctrl-D and the end of the input end the run as `stopped` (exit 130). `close` gives the
 * terminal back.
 */
export function openPrompt({ input, output }: Terminal) {
  let open: { secret: boolean; text: string; done: (answer: string | null) => void } | null = null;
  let ended = false;
  const finish = (answer: string | null) => {
    const asked = open!;
    open = null;
    input.setRawMode?.(false);
    output.write('\n');
    asked.done(answer);
  };
  const onData = (chunk: Buffer | string) => {
    if (open === null) return;
    for (const key of chunk.toString().replace(ESCAPES, '')) {
      if (key === '\r' || key === '\n') return finish(open.text);
      if (key === '\x03' || key === '\x04') return finish(null);
      if (key === '\x7f' || key === '\b') {
        if (open.text !== '') {
          open.text = [...open.text].slice(0, -1).join('');
          if (!open.secret) output.write('\b \b');
        }
      } else if (key >= ' ') {
        open.text += key;
        if (!open.secret) output.write(key);
      }
    }
  };
  const onEnd = () => {
    ended = true;
    if (open !== null) finish(null);
  };
  input.on('data', onData);
  input.on('end', onEnd);
  const question = (text: string, secret: boolean) =>
    new Promise<string>((resolve, reject) => {
      const stopped = () => reject(new Stop('stopped', 130));
      if (ended) return stopped();
      output.write(`${text} `);
      input.setRawMode?.(true);
      input.resume();
      open = {
        secret,
        text: '',
        done: (answer) => (answer === null ? stopped() : resolve(answer)),
      };
    });
  return {
    ask: (text: string) => question(text, false),
    askSecret: (text: string) => question(text, true),
    close: () => {
      input.off('data', onData);
      input.off('end', onEnd);
      input.setRawMode?.(false);
      input.pause();
    },
  };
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

/** What the demo's people carry that a company may not hold, named once each when a person is sent without it. */
type Left = 'fields' | 'personal' | 'permissions';
const LEFT_OUT: Record<Left, string> = {
  fields: "left out: the demo's own fields (the company does not have them)",
  personal: "left out: personal items the company's switches turn off",
  permissions: "left out: the demo's per-person permissions",
};

/**
 * `seed-staff` adds the demo's departments, positions and staff to one company of a running app.
 * It asks for the app's address, the company's code and its root's password (typed unseen), signs
 * in as that root through the app's own API (every call sealed, as a page sends it), and adds only
 * what the company does not hold: a department or position missing by name, a person missing by
 * code (by name too, where the company numbers its codes in its own way; a code the app says is
 * taken, by a person who left, counts as held). A person is sent with the fields the company has;
 * what is left out is said in one line a kind. Nothing is changed or removed, a second run adds
 * nothing, and the session is signed out at the end.
 *
 * Exit 0 done (also when there was nothing to add), 1 the app refused a call or could not be
 * reached, 2 an answer to a prompt that is no good, or an argument, 130 stopped at a prompt or by
 * Ctrl-C after the sign-in (`interrupt`: the session is signed out first; a sign-out that fails is
 * said in one line, whatever ended the run).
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
      if (io.interrupt?.aborted && path !== ROUTES.signOut) throw new Stop('stopped', 130);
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
          AbortSignal.timeout(20_000),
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
    io.signedIn?.();
    const auth = session.authId;
    try {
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
      const left = new Set<Left>();
      let held = 0;
      for (const person of DEMO_PEOPLE) {
        if (
          codes.has(normaliseEmployeeCode(person.code)) ||
          (ownNumbering && names.has(person.name.trim().toLowerCase()))
        ) {
          held += 1;
          continue;
        }
        let reply;
        try {
          reply = read(
            addEmployeeReplySchema,
            await call('POST', ROUTES.employees, auth, addRequest(person, setup, left)),
            `the add of ${person.code}`,
          );
        } catch (error) {
          // A code a person who left still holds is taken for good: it is there, as far as this run goes.
          if (!(error instanceof Stop && error.http === 409)) throw error;
          io.out(`${person.code} is already there (its code is taken); left as it is`);
          held += 1;
          continue;
        }
        added += 1;
        io.out(`added ${person.code} ${person.name}`);
        if (person.archived) {
          try {
            await call('POST', employeeRoutes.archive(reply.employee.employee.id), auth, {
              version: reply.employee.version,
            });
          } catch (error) {
            throw new Stop(
              `${person.code} ${person.name} was added but not locked (${(error as Stop).message}); lock it from its page`,
              1,
            );
          }
          io.out(`locked ${person.code}`);
        }
      }
      for (const kind of left) io.out(LEFT_OUT[kind]);
      io.out(
        added === 0 && setupAdds === 0
          ? `nothing to add: all ${held} people are there`
          : `people: ${added} added, ${held} already there`,
      );
      return 0;
    } finally {
      await call('POST', ROUTES.signOut, auth).catch(() =>
        io.err("the root's session was not closed; it ends by itself in 7 days"),
      );
    }
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    io.err(error.message);
    if (added > 0) io.err(`stopped after adding ${added} people`);
    return error.status;
  }
}

/** The personal items and the person's own words a company holds, by what its setup switches on. */
function addRequest(person: Employee, setup: StaffSetup, left: Set<Left>) {
  const { fields, customFields } = staffConfig(setup);
  const kept = new Set<string>(['phone', 'note', ...customFields.map((field) => field.key)]);
  if (fields.personalPhone) kept.add('personalPhone');
  const extra = Object.fromEntries(Object.entries(person.extra).filter(([key]) => kept.has(key)));
  const personal = Object.fromEntries(
    Object.entries(person.personal ?? {}).filter(([key]) => fields[key as keyof StaffFields]),
  );
  const shortName = fields.shortName ? person.shortName : undefined;
  if (Object.keys(extra).length < Object.keys(person.extra).length) left.add('fields');
  if (
    Object.keys(personal).length < Object.keys(person.personal ?? {}).length ||
    (person.shortName !== undefined && shortName === undefined)
  ) {
    left.add('personal');
  }
  if (Object.keys(person.permissions).length > 0) left.add('permissions');
  return {
    name: person.name,
    code: person.code,
    extra,
    ...(shortName === undefined ? {} : { shortName }),
    ...(Object.keys(personal).length === 0 ? {} : { personal }),
    departmentId: unitLink(setup.departments, person.department?.name) ?? null,
    positionId: unitLink(setup.positions, person.position?.name) ?? null,
  };
}
