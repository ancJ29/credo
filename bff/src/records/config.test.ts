import { ordersByMessage, pricesOn } from '@credo/shared';
import { DEMO_CONFIG } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { putPart } from '../../tests/settings';
import { newId } from '../ids';
import { readSettingOn, readTicked } from './config';
import { tenantStorage } from './records';

describe('a yes-or-no setting read for its default', () => {
  it('is off for a company with no settings where it is off until ticked, and on where it is on until unticked', async () => {
    const { storage: store } = memoryStorage();
    const id = newId();
    const storage = tenantStorage(store, id);

    expect(await readTicked(storage, ordersByMessage)).toBe(false);
    expect(await readSettingOn(storage, pricesOn)).toBe(true);

    await putPart(store, id, 'config', { ...DEMO_CONFIG, orderByMessage: true });
    expect(await readTicked(storage, ordersByMessage)).toBe(true);
    await putPart(store, id, 'config', DEMO_CONFIG);
    expect(await readTicked(storage, ordersByMessage)).toBe(false);
  });
});
