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
