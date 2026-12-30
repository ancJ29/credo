import { addDays, CHANGE_DRIVER_OFF, DAY_CLOSED, driversOf, madeOn } from '@credo/shared';
import { DEMO_TODAY, demoId } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { closedOn, deliveryAt, requestsOn } from '../tests/deliveries';
import { employeesOf } from '../tests/staff';
import { createFakeApi, parseCue } from './fake';

/** The fake as the demo company's root uses it, with the change of driver ticked unless `on` is false. */
async function fake({ on = true, cue = '' } = {}) {
  const api = createFakeApi({
    device: { authId: () => 'fake.session', operatorAuthId: () => null },
    cue: parseCue(cue || null),
    drift: false,
  });
  if (on) {
    const { config, version } = await api.getConfig();
    await api.saveConfig({ ...config, changeDriver: true }, version);
  }
  const waiting = (await requestsOn(api, DEMO_TODAY)).filter((one) => one.state === 'waiting');
  const note = waiting[0];
  const { setup } = await api.getStaffSetup();
  const to = driversOf(setup, await employeesOf(api)).find((one) => one.id !== note.driver.id)!;
  const notes = waiting.filter((one) => one.driver.id === note.driver.id);
  const { v } = await deliveryAt(api, DEMO_TODAY, note.id);
  return { api, note, notes, to, v };
}

describe('the fake’s change of a note’s driver', () => {
  it('refuses both while the company has it off, as the BFF does', async () => {
    const { api, note, to, v } = await fake({ on: false });
    const off = { status: 400, detail: CHANGE_DRIVER_OFF };
    await expect(api.changeDriver(note.id, { version: v, driverId: to.id })).rejects.toMatchObject(
      off,
    );
    await expect(
      api.changeDayDriver(note.day, { driver: note.driver.id, to: to.id, notes: [note.id] }),
    ).rejects.toMatchObject(off);
  });

  it('changes the driver alone, answers the same driver as it stands and another over an old version with a conflict', async () => {
    const { api, note, to, v } = await fake();

    const done = await api.changeDriver(note.id, { version: v, driverId: to.id });

    expect(done).toMatchObject({ kind: 'done', doc: { record: { ...note, driver: to } } });
    expect(await api.changeDriver(note.id, { version: v, driverId: to.id })).toMatchObject({
      kind: 'done',
    });
    expect(await api.changeDriver(note.id, { version: v, driverId: note.driver.id })).toMatchObject(
      { kind: 'conflict', current: { record: { driver: to } } },
    );
    await expect(
      api.changeDriver(note.id, { version: v, driverId: demoId(9999) }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(api.changeDriver(note.id, { version: '', driverId: to.id })).rejects.toMatchObject(
      { status: 400 },
    );
    const gone = await api.cancelDelivery(note.id, {
      version: (await deliveryAt(api, DEMO_TODAY, note.id)).v,
    });
    expect(gone.kind).toBe('done');
    expect(await api.changeDriver(note.id, { version: v, driverId: note.driver.id })).toMatchObject(
      {
        kind: 'conflict',
      },
    );
  });

  it('meets a conflict cued on the change as the note stands now', async () => {
    const { api, note, to, v } = await fake({ cue: 'changeDriver:409' });

    expect(await api.changeDriver(note.id, { version: v, driverId: to.id })).toMatchObject({
      kind: 'conflict',
      current: { record: { driver: note.driver } },
    });
  });

  it('gives a day’s named notes to another, answers what moved, and refuses a day closed for the new driver', async () => {
    const { api, note, notes, to } = await fake();
    const asked = { driver: note.driver.id, to: to.id, notes: notes.map((one) => one.id) };
    const unknown = `${asked.notes[0].slice(0, -1)}Z`;
    expect(madeOn(unknown)).not.toBeNull();

    expect(
      await api.changeDayDriver(note.day, { ...asked, notes: [...asked.notes, unknown] }),
    ).toEqual({ moved: asked.notes });
    // the same press again: they are the new driver's already
    expect(await api.changeDayDriver(note.day, asked)).toEqual({ moved: asked.notes });
    // one of a third driver, or of another day, stays
    expect(
      await api.changeDayDriver(note.day, { ...asked, driver: demoId(1), to: note.driver.id }),
    ).toEqual({ moved: [] });
    await expect(
      api.changeDayDriver(note.day, { ...asked, to: asked.driver }),
    ).rejects.toMatchObject({ status: 400 });
    const [closed] = await closedOn(api, addDays(DEMO_TODAY, -1));
    await expect(
      api.changeDayDriver(closed.day, { ...asked, driver: demoId(1), to: closed.id }),
    ).rejects.toMatchObject({ detail: DAY_CLOSED });
  });
});

describe('the fake’s mark of a changed note', () => {
  it('says the day moved and the goods corrected, and drops it with the driver, as the BFF does', async () => {
    const { api, note, to, v } = await fake();

    const moved = await api.moveDelivery(note.id, { version: v, day: addDays(note.day, 1) });
    expect(moved).toMatchObject({ doc: { record: { corrected: { what: {} } } } });
    const marked = (await deliveryAt(api, DEMO_TODAY, note.id)).record;
    expect(Object.keys(marked.corrected!.what!)).toEqual(['day']);

    const current = (await deliveryAt(api, DEMO_TODAY, note.id)).v;
    await api.changeDriver(note.id, { version: current, driverId: to.id });
    expect((await deliveryAt(api, DEMO_TODAY, note.id)).record).not.toHaveProperty('corrected');
  });
});
