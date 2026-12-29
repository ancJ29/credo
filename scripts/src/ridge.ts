import { readFile, writeFile } from 'node:fs/promises';
import { createClient, deleteClient, listClients } from '@credo/bff/clients';
import { compareCompany, copyCompany, hashCompany, tenantStorage } from '@credo/bff/company-copy';
import { readAppOrigin, readPlainKey, readStorageEnv } from '@credo/bff/env';
import { createOperator, makeLink, readRoster } from '@credo/bff/operators';
import {
  type CStorageClient,
  clientCodeSchema,
  createCStorageClient,
  bodyEncodingSchema,
  HOME_BOX,
  joinLinkPath,
  normaliseClientCode,
  normaliseSignInName,
  PLAIN_KEY_NAME,
  recordKeys,
  sameOperatorName,
  isMoving,
  storedClientSchema,
  type StoredMove,
} from '@credo/shared';
import { OPERATOR_NAME } from '@credo/shared/demo';
import { SEAL_CLAUSE, sealedCall } from './ridge-seal';
import { pageWithEncoding, pageWithLinks } from './running/page';
import { ensureService, rekeyService } from './register';
import { checkRootPassword, passwordFrom, Refused, setRootPasswords } from './root-password';

export type RidgeIo = {
  /** A line for the caller's output: a log, or a command substitution. */
  out: (line: string) => void;
  /** A line for the human's terminal alone: the operator's link goes only here. */
  show: (line: string) => void;
  err: (line: string) => void;
  fetch?: typeof fetch;
  /** The clock `root-password`, `untenant` and `clear-checks` read the time from; the real one when none. */
  now?: () => number;
  /** Everything on the standard input, which `root-password` reads the new password from. */
  stdin?: () => Promise<string>;
};

/** The box a restore's hold names in the line's `copying` mark: no box is made by that name. */
const HOLD_BOX = 'restore';

/** Whether a line's move is a restore's own hold, which a run cut off leaves behind: the `copying` mark to
 * {@link HOLD_BOX}, or the sweep of it that the console's "stop the move" makes of that mark. No back end
 * holds a box of that name, so nothing is lost by lifting it. */
const isRestoreHold = (move: StoredMove | undefined) =>
  (move?.form === 'copying' && move.to === HOLD_BOX) ||
  (move?.form === 'sweeping' && move.box === HOLD_BOX);

/** The codes ops/check.sh gives its client: check-20261107t085500z. */
const CHECK_CODE = /^check-(\d{4})(\d{2})(\d{2})t(\d{2})(\d{2})(\d{2})z$/;

/** How old a check client must be before `clear-checks` deletes it. The check step is capped at 8
 * minutes (.github/workflows/deploy.yml), so a live check client is at most that old; two hours is
 * fifteen times it, and a shorter age would take a concurrent deploy's client mid-check. */
const CHECK_AGE_HOURS = 2;

/** When a check client was made, read from its own code (UTC); null for a code that is not a check
 * code, or whose stamp is not a real moment, such as a thirteenth month. */
function checkMadeAt(code: string): number | null {
  const found = CHECK_CODE.exec(code);
  if (!found) return null;
  const parts = found.slice(1).map(Number) as [number, number, number, number, number, number];
  const at = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3], parts[4], parts[5]));
  const [year, month, day, hour, minute, second] = [
    at.getUTCFullYear(),
    at.getUTCMonth() + 1,
    at.getUTCDate(),
    at.getUTCHours(),
    at.getUTCMinutes(),
    at.getUTCSeconds(),
  ];
  return [year, month, day, hour, minute, second].every((part, i) => part === parts[i])
    ? at.getTime()
    : null;
}

/** The schema wants an operator's id for a deletion's `by`; the terminal has none, so the nil one. */
const NIL_ID = '0'.repeat(26);

/** Deletes the check client `code` whole, as the console's delete does but with the nil id for
 * `by` (the terminal has no operator); the line to print, or an Error saying what was left. */
async function removeCheckClient(
  storage: CStorageClient,
  code: string,
  now: () => number,
): Promise<string> {
  const held = await storage.getRecord(recordKeys.client(code));
  const index = held ? { ...storedClientSchema.parse(held.data), tag: held.tag } : null;
  // One press: a bound of 200 records is far over the check's three.
  const done = await deleteClient(storage, {
    code,
    index,
    by: NIL_ID,
    now,
  });
  if (done === 'unknown') return `no client ${code} to delete`;
  if (done === 'busy') {
    throw new Error(
      `nothing was deleted: an earlier deletion under the code ${code} is still unfinished`,
    );
  }
  if (done === 'moved') {
    throw new Error(`nothing was deleted: the client ${code} changed while it was being read`);
  }
  if (done.left !== 0) {
    throw new Error(`the client ${code} is out of the list but ${done.left} records are left`);
  }
  return `client ${code} deleted`;
}

/** The company `id`, under `code`, carried from `source` to `target` by `copyCompany`'s loop, the
 * two compared before and after, a line each; a target that still differs after is an error. */
async function carryCompany(
  source: CStorageClient,
  target: CStorageClient,
  id: string,
  code: string,
  out: (line: string) => void,
) {
  const [one, other] = [tenantStorage(source, id), tenantStorage(target, id)];
  const line = async (when: string) => {
    const { records, differ } = await compareCompany(one, other);
    out(`${code} ${when}: the source holds ${records} records, ${differ} differ on the target`);
    return differ;
  };
  await line('before');
  for (
    let step = await copyCompany(one, other);
    ;
    step = await copyCompany(one, other, { after: step.after })
  ) {
    out(`${code}: ${step.copied} written, ${step.removed} removed`);
    if (step.done) break;
  }
  if ((await line('after')) !== 0) throw new Error(`${code}: the target differs after the copy`);
}

/** The four connection variables of the target, each under its name in the source's environment
 * (`FROM_` before it). */
const storageNames = {
  C_STORAGE_URL: 'C_STORAGE_URL',
  INTERNAL_ACCESS_KEY: 'INTERNAL_ACCESS_KEY',
  SERVICE_CODE: 'SERVICE_CODE',
  SERVICE_ACCESS_KEY: 'SERVICE_ACCESS_KEY',
};

/** The id of the company `code` names on this store, which a hash reads; a company that is not here,
 * is moving to another box or lives on one is refused by name, before anything is read. A restore's own
 * hold is no move: the run that finishes a restore reads over it. */
async function homeCompany(store: CStorageClient, code: string) {
  const held = await store.getRecord(recordKeys.client(code));
  if (!held) throw new Refused(`${code} is not on this service`);
  const line = storedClientSchema.parse(held.data);
  if (isMoving(line) && !isRestoreHold(line.move))
    throw new Refused(`${code}'s line is moving to another box: nothing was read`);
  if ((line.box ?? HOME_BOX) !== HOME_BOX)
    throw new Refused(`${code}'s line names box ${line.box}: nothing was read`);
  return line.id;
}

const USAGE =
  'usage: register | rekey (the new key on stdin) | operator [--replace] [<name>] | tenant <code> <name> | tenant-id <code> | untenant <code> | clear-checks | root-password [--check] <code>… | company-hash [--neighbour] <code> | hold-company <code> <on|off> | copy-company [--check] <code> (the source in FROM_C_STORAGE_URL, FROM_INTERNAL_ACCESS_KEY, FROM_SERVICE_CODE and FROM_SERVICE_ACCESS_KEY) | plain-key (INTERNAL_ACCESS_KEY in the environment) | page <on|off> <index.html in> <index.html out> [<walks address> <docs address>]' +
  ` | ${SEAL_CLAUSE}`;

/**
 * What `ops/*.sh` asks of a ridge reached through a tunnel, as the product's own functions do it:
 * the BFF's service registered with the super-admin key (and `rekey`, which replaces its key by the
 * new one on the standard input, the same key), the operator's account, and a client made
 * by the operator's create, and `untenant` deletes one whole by the operator's own delete function
 * (the check's client, with the keys the create used; it prints how many records went), `tenant-id` prints the id a
 * client's code names (the activity log keeps its entries by that id), and
 * `clear-checks` deletes every check client older than {@link CHECK_AGE_HOURS}, by the age in its
 * code, one line each, the rest still going after a failure and the exit 1. The connection comes from the environment (C_STORAGE_URL and the BFF's
 * three keys; X_SUPER_ADMIN_KEY for `register` alone). Nothing it prints holds a key; a password is
 * printed once: the operator's to `show`, a client's root's to `out`.
 * `root-password` sets the named demo copies' roots to the password on the standard input and
 * prints no password; `--check` needs no connection. `page <on|off> <in> <out>` writes the UI's `index.html`
 * with the body encoding's meta (or none, off) and needs no connection either; `plain-key` shows the environment's plain key
 * (worked out from INTERNAL_ACCESS_KEY alone) to the terminal and prints no key; `seal <method> <path> <base> <headers out> <body out>` makes one sealed call to an app's address, as a page does (`ridge-seal.ts`).
 * Returns the exit status: 2 for what was refused before anything was written, 1 for a failure.
 */
export async function runRidge(
  argv: string[],
  env: Record<string, string | undefined>,
  io: RidgeIo,
): Promise<number> {
  const [command, ...rest] = argv;
  try {
    if (command === 'root-password' && rest[0] === '--check') {
      const password = passwordFrom((await io.stdin?.()) ?? '');
      const codes = checkRootPassword(rest.slice(1), password);
      io.out(`checked: the password follows the rule, ${codes.length} demo copies named`);
      return 0;
    }
    if (command === 'copy-company' && rest[0] === '--check') {
      const [code, ...extra] = rest.slice(1);
      const typed = normaliseClientCode(code ?? '');
      if (!clientCodeSchema.safeParse(typed).success || extra.length > 0) throw new Refused(USAGE);
      io.out(`checked: ${typed} is a company code`);
      return 0;
    }
    if (command === 'seal') return await sealedCall(rest, io);
    if (command === 'plain-key') {
      if (rest.length > 0) throw new Refused(USAGE);
      // The key goes to the terminal's line alone; the line `out` writes names where it goes and holds no key.
      io.show(readPlainKey(env));
      io.out(`plain key: in the page's local storage as ${PLAIN_KEY_NAME}, in Bruno as plainKey`);
      return 0;
    }
    if (command === 'page') {
      const [mode, from, to, walks, docs, ...extra] = rest;
      const encoding = bodyEncodingSchema.safeParse(mode);
      if (!encoding.success || !from || !to || extra.length > 0) throw new Refused(USAGE);
      const page = pageWithEncoding(await readFile(from, 'utf8'), encoding.data);
      await writeFile(to, pageWithLinks(page, { walks, docs }));
      io.out(`page: body encoding ${encoding.data}`);
      return 0;
    }
    const storage = readStorageEnv(env);
    const connection = {
      baseUrl: storage.C_STORAGE_URL,
      internalAccessKey: storage.INTERNAL_ACCESS_KEY,
      fetch: io.fetch,
    };
    const service = { code: storage.SERVICE_CODE, accessKey: storage.SERVICE_ACCESS_KEY };
    const client = () =>
      createCStorageClient({ ...connection, ...service, serviceCode: service.code });

    if (command === 'register') {
      const superAdminKey = env['X_SUPER_ADMIN_KEY'];
      if (!superAdminKey) throw new Error('invalid environment: X_SUPER_ADMIN_KEY');
      io.out(`service ${await ensureService({ ...connection, superAdminKey }, service)}`);
      return 0;
    }

    if (command === 'rekey') {
      const superAdminKey = env['X_SUPER_ADMIN_KEY'];
      if (!superAdminKey) throw new Error('invalid environment: X_SUPER_ADMIN_KEY');
      const accessKey = ((await io.stdin?.()) ?? '').split('\n', 1).join('');
      if (!accessKey)
        throw new Refused('rekey: the new key is read from the standard input, one line');
      io.out(
        `service ${await rekeyService({ ...connection, superAdminKey }, { code: service.code, accessKey })}`,
      );
      return 0;
    }

    if (command === 'operator') {
      const replace = rest[0] === '--replace';
      const name = normaliseSignInName((replace ? rest[1] : rest[0]) ?? OPERATOR_NAME);
      if (!/^[a-z0-9][a-z0-9._-]{0,31}$/.test(name))
        throw new Error('that is not an operator name');
      const origin = readAppOrigin(env);
      const now = Date.now();
      let token: string | null;
      if (replace) {
        const line = (await readRoster(client())).roster.operators.find((op) =>
          sameOperatorName(op.name, name),
        );
        if (!line) throw new Error(`there is no operator ${name}: run it without --replace`);
        token = await makeLink(client(), {
          operatorId: line.id,
          kind: 'replace',
          madeBy: null,
          now,
        });
      } else {
        const made = await createOperator(client(), { name, addedBy: null, now });
        if (made === 'taken') {
          throw new Error(
            `the operator ${name} exists: run it with --replace for a new-passkey link`,
          );
        }
        token = made.token;
      }
      if (token === null) throw new Error(`the operator ${name} has no account to give a link`);
      io.out(`operator ${name} ${replace ? 'replaced' : 'made'}`);
      io.show(
        `the operator is ${name}, ${replace ? 'new-passkey' : 'join'} link ${origin}${joinLinkPath(token)}`,
      );
      return 0;
    }

    if (command === 'tenant') {
      const [code, name] = rest;
      if (!clientCodeSchema.safeParse(code).success || !name) throw new Error(USAGE);
      const made = await createClient(client(), { code, name, madeAt: Date.now() });
      if (made === 'taken') throw new Error(`the code ${code} names a client already`);
      io.out(made.password);
      return 0;
    }

    if (command === 'tenant-id') {
      const [code] = rest;
      if (!clientCodeSchema.safeParse(code).success) throw new Error(USAGE);
      const found = await client().getRecord(recordKeys.client(code));
      if (!found) throw new Error(`no client ${code} here`);
      io.out(storedClientSchema.parse(found.data).id);
      return 0;
    }

    if (command === 'untenant') {
      const [code] = rest;
      // Only the code ops/check.sh makes (check-<date>t<time>z): a real client's code is refused, as
      // this command has none of the console's gates (a live operator and a fresh passkey touch).
      if (!code || !CHECK_CODE.test(code)) {
        throw new Error(
          'untenant deletes only the deploy check’s own client, check-<date>t<time>z',
        );
      }
      io.out(await removeCheckClient(client(), code, io.now ?? Date.now));
      return 0;
    }

    if (command === 'clear-checks') {
      const now = io.now ?? Date.now;
      const oldest = now() - CHECK_AGE_HOURS * 60 * 60 * 1000;
      const stale = (await listClients(client())).filter((item) => {
        const madeAt = checkMadeAt(item.code);
        return madeAt !== null && madeAt < oldest;
      });
      let failed = 0;
      for (const { code } of stale) {
        try {
          io.out(await removeCheckClient(client(), code, now));
        } catch (error) {
          failed += 1;
          io.err(`error: ${(error as Error).message}`);
        }
      }
      io.out(`clear-checks: ${stale.length - failed} deleted, ${failed} failed`);
      return failed === 0 ? 0 : 1;
    }

    if (command === 'copy-company') {
      // The code as the product takes it, as --check and drill-record read it: Demo-A is demo-a.
      const code = normaliseClientCode(rest[0] ?? '');
      if (!clientCodeSchema.safeParse(code).success || rest.length !== 1) throw new Refused(USAGE);
      const from = readStorageEnv(
        Object.fromEntries(
          Object.entries(storageNames).map(([name, source]) => [name, env[`FROM_${source}`]]),
        ),
      );
      if (
        from.C_STORAGE_URL === storage.C_STORAGE_URL &&
        from.SERVICE_CODE === storage.SERVICE_CODE
      )
        throw new Refused('the source and the target are the same service');
      const source = createCStorageClient({
        baseUrl: from.C_STORAGE_URL,
        internalAccessKey: from.INTERNAL_ACCESS_KEY,
        serviceCode: from.SERVICE_CODE,
        accessKey: from.SERVICE_ACCESS_KEY,
        fetch: io.fetch,
      });
      const held = await source.getRecord(recordKeys.client(code));
      if (!held) throw new Refused(`the source holds no company with the code ${code}`);
      const line = storedClientSchema.parse(held.data);
      const { id, box = HOME_BOX } = line;
      if (isMoving(line) && !isRestoreHold(line.move))
        throw new Refused(
          `the source's line for ${code} is moving to another box: nothing was written`,
        );
      // The copy reads the source's home box alone: a line naming another is refused by name, before
      // anything is written.
      if (box !== HOME_BOX)
        throw new Refused(`the source's line for ${code} names box ${box}: nothing was written`);
      // A target remade since the moment restored names the code under another id: the records would go under an
      // id no index there names. An absent index is allowed (the company is moved onto a store that lacks it).
      const target = client();
      const there = await target.getRecord(recordKeys.client(code));
      if (there && storedClientSchema.parse(there.data).id !== id)
        throw new Refused(`the target names ${code} under another company id: nothing was written`);
      await carryCompany(source, target, id, code, io.out);
      return 0;
    }

    if (command === 'hold-company') {
      // Holds a company for a restore: its line carries a `copying` mark to the box `restore`, so every call of the company
      // is told to try again while the copy writes (the mark a move uses, which `storeOfLine` answers 503 to). `on` writes it
      // afresh over one a run cut off left; `off` removes a restore's mark, and no other move.
      const [code, mode, ...extra] = rest;
      if (
        !clientCodeSchema.safeParse(code).success ||
        (mode !== 'on' && mode !== 'off') ||
        extra.length > 0
      )
        throw new Refused(USAGE);
      const key = recordKeys.client(code);
      const held = await client().getRecord(key);
      if (!held) throw new Refused(`${code} is not on this service`);
      const { move, ...plain } = storedClientSchema.parse(held.data);
      const mine = isRestoreHold(move);
      if (mode === 'on' && move !== undefined && !mine)
        throw new Refused(`${code}'s line is moving to another box: nothing was written`);
      if (mode === 'off' && !mine) {
        io.out(`${code} holds no restore mark`);
        return 0;
      }
      const next =
        mode === 'on'
          ? { ...plain, move: { form: 'copying', to: HOLD_BOX, markedAt: (io.now ?? Date.now)() } }
          : plain;
      if ((await client().putRecord(key, next, held.tag)) === 'moved')
        throw new Error(`${code}'s line changed while it was being marked: nothing was written`);
      io.out(`${code} ${mode === 'on' ? 'held' : 'released'}`);
      return 0;
    }

    if (command === 'company-hash') {
      // What a company holds, read and never written: its count and a fingerprint of its records. With
      // --neighbour, the first other company on this store (home box, not moving) as well, which the
      // restore proves it left alone.
      const [first, ...others] = rest;
      const neighbour = first === '--neighbour';
      const [named, ...extra] = neighbour ? others : rest;
      const code = normaliseClientCode(named ?? '');
      if (!clientCodeSchema.safeParse(code).success || extra.length > 0) throw new Refused(USAGE);
      const store = client();
      const line = async (label: string, of: string) => {
        const { records, hash } = await hashCompany(
          tenantStorage(store, await homeCompany(store, of)),
        );
        io.out(`${label} ${of}: ${records} records, ${hash}`);
      };
      await line('company', code);
      if (neighbour) {
        const next = (await listClients(store))
          .filter((one) => one.code !== code && one.box === HOME_BOX && !one.move)
          .sort((a, b) => a.code.localeCompare(b.code))[0];
        if (next) await line('neighbour', next.code);
        else io.out('neighbour: none');
      }
      return 0;
    }

    if (command === 'root-password') {
      const password = passwordFrom((await io.stdin?.()) ?? '');
      await setRootPasswords(client(), rest, password, { out: io.out, now: io.now ?? Date.now });
      return 0;
    }

    throw new Error(USAGE);
  } catch (error) {
    io.err(`error: ${(error as Error).message}`);
    return error instanceof Refused ? 2 : 1;
  }
}
