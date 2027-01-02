import { describe, expect, it } from 'vitest';
import { memoryKeyValue } from './heldPhotos';
import { SEEN_MS, seenChanges, sweepSeen } from './seenChanges';

const NOW = 1_800_000_000_000;
const lan = { company: 'demo', person: 'lan' };

describe('the changes a driver has opened, on the device', () => {
  it('answers what was opened before as a note is opened, and keeps the newer change', async () => {
    const store = seenChanges(memoryKeyValue(), lan, () => NOW);
    expect(await store.open('d1', 10)).toBe(0);
    expect(await store.open('d1', 20)).toBe(10);
    // a note never changed is kept nowhere
    expect(await store.open('d2', undefined)).toBe(0);
    expect(await store.read()).toEqual({ d1: 20 });
  });

  it('is one company’s and one person’s, and leaves with their sign-out', async () => {
    const kv = memoryKeyValue();
    const mine = seenChanges(kv, lan);
    const theirs = seenChanges(kv, { ...lan, person: 'tung' });
    await mine.open('d1', 10);
    expect(await theirs.read()).toEqual({});
    expect(await seenChanges(kv, { ...lan, company: 'other' }).read()).toEqual({});
    await theirs.open('d1', 30);
    await mine.forget();
    expect(await mine.read()).toEqual({});
    expect(await theirs.read()).toEqual({ d1: 30 });
  });

  it('is gone after seven days, and the boot’s sweep removes it with what no longer reads', async () => {
    const kv = memoryKeyValue();
    let now = NOW;
    const store = seenChanges(kv, lan, () => now);
    await store.open('old', 10);
    now = NOW + 1;
    await store.open('new', 10);
    await kv.set('seen|demo|lan|torn', '{');
    await kv.set('seen|demo|lan|other', '{"change":"x"}');
    await kv.set('held|demo|lan|d1', '[]');
    now = NOW + SEEN_MS;
    expect(await store.read()).toEqual({ new: 10 });
    await sweepSeen(kv, now);
    expect((await kv.keys()).sort()).toEqual(['held|demo|lan|d1', 'seen|demo|lan|new']);
  });
});

describe('a note opened once the session held is another', () => {
  it('is written nowhere, what was opened before still answered', async () => {
    const kv = memoryKeyValue();
    await seenChanges(kv, lan, () => NOW).open('d1', 10);
    const gone = seenChanges(
      kv,
      lan,
      () => NOW,
      () => false,
    );
    expect(await gone.open('d1', 20)).toBe(10);
    expect(await gone.read()).toEqual({ d1: 10 });
  });
});

describe('the cancelled notes a driver has opened, on the device', () => {
  const day = '2026-12-24';
  const at = (date: string) => Date.parse(`${date}T12:00:00+07:00`);

  it('are one company’s and one person’s, leave with their sign-out, and are written nowhere once another is signed in', async () => {
    const kv = memoryKeyValue();
    let alive = true;
    const mine = seenChanges(
      kv,
      lan,
      () => at(day),
      () => alive,
    );
    const theirs = seenChanges(kv, { ...lan, person: 'tung' }, () => at(day));
    await mine.openGone('d1', day);
    await theirs.openGone('d2', day);
    expect(await mine.gone()).toEqual(['d1']);
    // a cancelled note opened is no change seen
    expect(await mine.read()).toEqual({});
    alive = false;
    await mine.openGone('d3', day);
    expect(await mine.gone()).toEqual(['d1']);
    await mine.forget();
    expect(await mine.gone()).toEqual([]);
    expect(await theirs.gone()).toEqual(['d2']);
  });

  it('are let go seven days after the note’s day, and the boot’s sweep removes them with what no longer reads', async () => {
    const kv = memoryKeyValue();
    let now = at(day);
    const store = seenChanges(kv, lan, () => now);
    await store.openGone('old', day);
    await store.openGone('new', '2026-12-25');
    await kv.set('gone|demo|lan|torn', '{');
    await kv.set('gone|demo|lan|other', '{"day":1}');
    now = at('2026-12-31');
    expect([...(await store.gone())].sort()).toEqual(['new', 'old']);
    now = at('2027-01-01');
    expect(await store.gone()).toEqual(['new']);
    await sweepSeen(kv, now);
    expect(await kv.keys()).toEqual(['gone|demo|lan|new']);
  });
});
