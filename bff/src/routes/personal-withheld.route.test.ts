import {
  addEmployeeReplySchema,
  type ActivityClient,
  COPIES_ROUTE,
  type CopiesReply,
  type EmployeeDoc,
  employeeRoutes,
  IMPORT_ROUTE,
  importEmployeesReplySchema,
  PERSONAL_ITEMS,
  ROUTES,
  signInRoutes,
  type StaffCopyData,
  staffCopySchema,
  STAFF_NAMES_ROUTE,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientOf, type RunningAudit, startAudit } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';
import { newId } from '../ids';
import { tenantStorage } from '../records/records';
import { STAFF_LIST } from '../records/staff-list';
import { readWhole } from '../records/whole';

let cs: RunningCStorage;
let audit: RunningAudit;
let activity: ActivityClient;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
  audit = await startAudit(inject('auditBinary'));
  activity = clientOf(audit);
});
afterAll(async () => {
  await cs.stop();
  await audit.stop();
});

type Tenant = Awaited<ReturnType<typeof staffTenant>>;
type Call = Tenant['rootCall'];

const ITEMS = {
  idCard: '000100000091',
  licence: { number: 'L9912', class: 'B2' as const },
  startDate: '2024-03-04',
  birthDate: '1991-11-23',
  address: 'so 9 duong Kin',
};
/** What no answer to who may not see may hold. */
const SECRETS = [
  ITEMS.idCard,
  ITEMS.licence.number,
  ITEMS.startDate,
  ITEMS.birthDate,
  ITEMS.address,
];
const STAFF_RIGHTS = {
  'staff.canView': true,
  'staff.canCreate': true,
  'staff.canEdit': true,
  'staff.canDelete': true,
};
const image = `data:image/png;base64,${Buffer.alloc(100, 1).toString('base64')}`;

/** A company that keeps every item, a person who holds them, a clerk who may not see them (their own
 * among them) and one who may, both with every other staff right. */
async function company() {
  const t = await staffTenant(cs, { activity });
  await t.switches({
    avatar: true,
    ...Object.fromEntries(PERSONAL_ITEMS.map((item) => [item, true])),
  });
  const target = await t.staff('TARGET', {}, { personal: ITEMS }, { signedIn: false });
  const blind = await t.staff(
    'BLIND',
    { own: STAFF_RIGHTS },
    { personal: { idCard: '000100000092' } },
  );
  const seeing = await t.staff('SEEING', {
    own: { ...STAFF_RIGHTS, 'staff.canSeePersonal': true },
  });
  return { t, target, blind, seeing };
}

const copyOf = async (call: Call) => {
  const answer = staffCopySchema.parse((await call.get('/api/copies/staff')).json());
  if (!answer.changed) throw new Error('whole');
  return answer;
};
const askOf = async (call: Call, held: string) =>
  (await call.send('POST', COPIES_ROUTE, { held: { staff: held } })).json<CopiesReply>();
const movedStaff = (reply: CopiesReply) =>
  reply.moved.staff as { version: string; data: StaffCopyData } | undefined;
const personIn = (people: EmployeeDoc[], id: string) =>
  people.find(({ employee }) => employee.id === id)!;
/** The person as stored, whoever asks. */
async function stored(t: Tenant, id: string) {
  const list = await readWhole(tenantStorage(t.client, t.id), STAFF_LIST);
  return list.records.find(({ record }) => record.id === id)!.record;
}
/** A save of the person that names no personal item, over the version the caller was sent. */
const save = (call: Call, doc: EmployeeDoc, over: object = {}) =>
  call.send('PUT', employeeRoutes.one(doc.employee.id), {
    version: doc.version,
    name: doc.employee.name,
    extra: {},
    ...over,
  });
const hasSecret = (text: string) => SECRETS.filter((secret) => text.includes(secret));

describe('A colleague’s personal items are sent only to who may see them', () => {
  it('sends the staff copy without them to who may not, under a version that says so, and whole to the root and to who may, by the copy and the minute’s ask', async () => {
    const { t, target, blind, seeing } = await company();
    const root = await copyOf(t.rootCall);
    const sees = await copyOf(seeing.call);
    const bare = await copyOf(blind.call);
    expect(sees.version).toBe(root.version);
    expect(root.version).not.toMatch(/\.p$/);
    expect(bare.version).toBe(`${root.version}.p`);
    for (const full of [root, sees]) {
      expect(personIn(full.data.people, target.employee.id).employee.personal).toEqual(ITEMS);
    }
    expect(bare.data.people.map(({ employee }) => employee.id)).toEqual(
      root.data.people.map(({ employee }) => employee.id),
    );
    expect(bare.data.people.every(({ employee }) => employee.personal === undefined)).toBe(true);
    // not their own either
    expect(personIn(bare.data.people, blind.employee.id).employee.personal).toBeUndefined();
    expect(hasSecret(JSON.stringify(bare))).toEqual([]);
    expect(bare.data.setup).toEqual(root.data.setup);

    // asked again at the version each holds: no change; a full sight's copy is no copy for the other
    expect((await blind.call.get(`/api/copies/staff?version=${bare.version}`)).json()).toEqual({
      changed: false,
      version: bare.version,
    });
    expect(
      (await blind.call.get(`/api/copies/staff?version=${root.version}`)).json(),
    ).toMatchObject({
      changed: true,
      version: bare.version,
    });

    const first = movedStaff(await askOf(blind.call, ''))!;
    expect(first.version).toBe(bare.version);
    expect(hasSecret(JSON.stringify(first))).toEqual([]);
    expect((await askOf(blind.call, bare.version)).moved).toEqual({});
    expect((await askOf(seeing.call, root.version)).moved).toEqual({});
    expect(movedStaff(await askOf(seeing.call, bare.version))?.version).toBe(root.version);
    expect(movedStaff(await askOf(t.rootCall, ''))?.data).toEqual(root.data);
  });

  it('brings the copy at the next minute’s ask when the right is given, and again when it is taken away', async () => {
    const { t, target, blind } = await company();
    const bare = movedStaff(await askOf(blind.call, ''))!;
    const set = async (held: boolean) => {
      const doc = await personCalls.doc(t.rootCall, blind.employee.id);
      const reply = await save(t.rootCall, doc, {
        permissions: { ...STAFF_RIGHTS, 'staff.canSeePersonal': held },
      });
      expect(reply.statusCode).toBe(200);
    };
    await set(true);
    const given = movedStaff(await askOf(blind.call, bare.version))!;
    expect(given.version).not.toMatch(/\.p$/);
    expect(personIn(given.data.people, target.employee.id).employee.personal).toEqual(ITEMS);
    await set(false);
    const taken = movedStaff(await askOf(blind.call, given.version))!;
    expect(taken.version).toMatch(/\.p$/);
    expect(hasSecret(JSON.stringify(taken))).toEqual([]);
  });

  it('keeps every stored item through each write of who may not see them, refuses a body that names one, and carries none in any answer, a conflict’s record and a history among them', async () => {
    const { t, target, blind, seeing } = await company();
    const answers: string[] = [];
    const heard = async <Reply extends { body: string }>(asked: Promise<Reply>) => {
      const reply = await asked;
      answers.push(reply.body);
      return reply;
    };
    const doc = async (call: Call) =>
      personIn((await copyOf(call)).data.people, target.employee.id);
    const kept = async () => expect((await stored(t, target.employee.id)).personal).toEqual(ITEMS);

    // the copies, both roads
    await heard(blind.call.get('/api/copies/staff'));
    await heard(blind.call.send('POST', COPIES_ROUTE, { held: { staff: '' } }));
    await heard(blind.call.get(ROUTES.staffSetup));

    // a save, and one over a version that moved: the 409 carries the person, without the items
    const before = await doc(blind.call);
    const saved = await heard(save(blind.call, before, { name: 'Ten Moi' }));
    expect(saved.statusCode).toBe(200);
    await kept();
    const late = await heard(save(blind.call, before, { name: 'Ten Khac' }));
    expect(late.statusCode).toBe(409);
    expect(late.json<{ current: EmployeeDoc }>().current.employee.name).toBe('Ten Moi');
    const lateSeeing = await save(seeing.call, before, { name: 'Ten Khac' });
    expect(lateSeeing.json<{ current: EmployeeDoc }>().current.employee.personal).toEqual(ITEMS);
    // the same save pressed again: nothing written, the person answered
    expect((await heard(save(blind.call, before, { name: 'Ten Moi' }))).statusCode).toBe(200);
    const named = await heard(save(blind.call, await doc(blind.call), { personal: {} }));
    expect(named.statusCode).toBe(403);
    await kept();

    // the quick naming, the photo, archive and restore
    expect(
      (
        await heard(
          blind.call.send('PUT', STAFF_NAMES_ROUTE, {
            names: [{ id: target.employee.id, name: 'Ten Nhanh' }],
          }),
        )
      ).statusCode,
    ).toBe(200);
    await kept();
    expect(
      (
        await heard(
          blind.call.send('PUT', employeeRoutes.photo(target.employee.id), {
            photo: image,
            version: '',
          }),
        )
      ).statusCode,
    ).toBe(200);
    await heard(blind.call.get(employeeRoutes.photo(target.employee.id)));
    await heard(blind.call.get(ROUTES.ownPhoto));
    const now = await doc(blind.call);
    const off = await heard(
      blind.call.send('POST', employeeRoutes.archive(target.employee.id), { version: now.version }),
    );
    expect(off.statusCode).toBe(200);
    await kept();
    const on = await heard(
      blind.call.send('POST', employeeRoutes.restore(target.employee.id), {
        version: off.json<{ version: string }>().version,
      }),
    );
    expect(on.statusCode).toBe(200);
    await kept();
    const stale = await heard(
      blind.call.send('POST', employeeRoutes.archive(target.employee.id), { version: now.version }),
    );
    expect(stale.statusCode).toBe(409);
    expect(stale.body).toContain(target.employee.id);

    // the adds: one's own, pressed again, and one that meets a person held under its id
    const id = newId();
    const added = await heard(personCalls.add(blind.call, { id, code: 'NEW-1' }));
    expect(added.statusCode).toBe(201);
    expect((await heard(personCalls.add(blind.call, { id, code: 'NEW-1' }))).statusCode).toBe(201);
    const met = await heard(personCalls.add(blind.call, { id: target.employee.id, code: 'NEW-2' }));
    expect(met.statusCode).toBe(409);
    expect(met.body).toContain('TARGET');
    const same = await heard(
      personCalls.add(blind.call, { id: target.employee.id, code: 'TARGET', name: 'Ten Nhanh' }),
    );
    expect(same.body).toContain('TARGET');
    expect((await heard(personCalls.add(blind.call, { personal: ITEMS }))).statusCode).toBe(403);
    await kept();

    // what only the root may do is refused, with no person in the refusal
    for (const [method, url, body] of [
      ['POST', IMPORT_ROUTE, { rows: [personCalls.body()] }],
      ['POST', employeeRoutes.delete(target.employee.id), { version: now.version }],
      ['PUT', employeeRoutes.password(target.employee.id), { password: null }],
      [
        'PUT',
        signInRoutes.email(target.employee.id),
        { email: 'a@b.example', version: now.version },
      ],
      ['POST', signInRoutes.issueQr(target.employee.id), undefined],
      ['POST', signInRoutes.issueInvite(target.employee.id), undefined],
    ] as const) {
      expect((await heard(blind.call.send(method, url, body))).statusCode).toBe(403);
    }

    // the histories: what was done to the person, what they did, and one's own acts
    const history = await heard(blind.call.get(employeeRoutes.history(target.employee.id)));
    expect(history.statusCode).toBe(200);
    expect(history.body).toContain('employee.save');
    await heard(blind.call.get(employeeRoutes.historyBy(seeing.employee.id)));
    await heard(blind.call.get(ROUTES.ownActs));
    await heard(blind.call.get(ROUTES.me));

    expect(answers.length).toBeGreaterThan(25);
    expect(hasSecret(answers.join('\n'))).toEqual([]);
    expect(answers.join('\n')).not.toContain('000100000092');
    expect(answers.join('\n')).not.toContain('"personal"');
  });

  it('sends the root and who may see the items in a write’s answer, an add’s and an import’s', async () => {
    const { t, target, seeing } = await company();
    const saved = await save(
      seeing.call,
      personIn((await copyOf(seeing.call)).data.people, target.employee.id),
    );
    expect(saved.json<EmployeeDoc>().employee.personal).toEqual(ITEMS);
    const added = await personCalls.added(seeing.call, { code: 'NEW-1', personal: ITEMS });
    expect(addEmployeeReplySchema.parse(added).employee.employee.personal).toEqual(ITEMS);
    const imported = await t.rootCall.send('POST', IMPORT_ROUTE, {
      rows: [{ name: 'Nhap', extra: {}, personal: { idCard: '000100000093' } }],
    });
    expect(importEmployeesReplySchema.parse(imported.json()).results[0]).toMatchObject({
      kind: 'added',
      employee: { personal: { idCard: '000100000093' } },
    });
  });
});
