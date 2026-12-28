import type { ConfigDoc, TenantConfig } from '@credo/shared';
import { describe, expect, it, vi } from 'vitest';
import { saveSetting, saveSettings } from './saveSetting';

const place = { address: '1 Lê Lợi', lat: 10.1, lng: 106.1 };
const docOf = (more: Partial<TenantConfig>): ConfigDoc =>
  ({
    config: { name: 'Shop', colour: 'blue', languages: ['vi'], ...more } as TenantConfig,
    version: 'v2',
  }) as ConfigDoc;

const calls = (doc: ConfigDoc) => ({
  read: () => Promise.resolve(doc),
  save: vi.fn((config: TenantConfig) =>
    Promise.resolve({ kind: 'saved' as const, doc: { config, version: 'v3' } as ConfigDoc }),
  ),
});

describe('saveSetting', () => {
  it('lays the key on the settings as they stand, so another key saved meanwhile stays', async () => {
    const api = calls(docOf({ failReasons: ['another section’s'] }));
    const result = await saveSetting(api, 'shopPlace', undefined, place);
    expect(api.save).toHaveBeenCalledWith(
      expect.objectContaining({ failReasons: ['another section’s'], shopPlace: place }),
      'v2',
    );
    expect(result.kind).toBe('saved');
  });

  it('is a conflict where its own key moved, and saves nothing', async () => {
    const api = calls(docOf({ shopPlace: { ...place, address: '2 Lê Lợi' } }));
    await expect(saveSetting(api, 'shopPlace', place, undefined)).resolves.toEqual({
      kind: 'conflict',
    });
    expect(api.save).not.toHaveBeenCalled();
  });

  it('takes the wanted value already there as no conflict, so a press again after a lost answer goes through', async () => {
    const api = calls(docOf({ shopPlace: place }));
    expect(await saveSetting(api, 'shopPlace', undefined, place)).toMatchObject({ kind: 'saved' });
    const off = calls(docOf({}));
    expect(await saveSetting(off, 'shopPlace', place, undefined)).toMatchObject({ kind: 'saved' });
  });

  it('takes the key off where there is no value', async () => {
    const api = calls(docOf({ shopPlace: place }));
    await saveSetting(api, 'shopPlace', place, undefined);
    expect(api.save.mock.calls[0]?.[0]).not.toHaveProperty('shopPlace');
  });
});

describe('saveSettings', () => {
  const changes = [
    { key: 'owedLate', from: undefined, value: true },
    { key: 'usualPlaces', from: undefined, value: true },
  ] as const;

  it('saves the section’s keys in one write', async () => {
    const api = calls(docOf({ failReasons: ['another section’s'] }));
    await saveSettings(api, changes);
    expect(api.save).toHaveBeenCalledOnce();
    expect(api.save.mock.calls[0][0]).toMatchObject({
      failReasons: ['another section’s'],
      owedLate: true,
      usualPlaces: true,
    });
  });

  it('takes a key that holds the wanted value already as no conflict, and one moved elsewhere as one', async () => {
    const again = calls(docOf({ owedLate: true, usualPlaces: true }));
    expect(await saveSettings(again, changes)).toMatchObject({ kind: 'saved' });
    const moved = calls(docOf({ usualPlaces: false }));
    expect(await saveSettings(moved, changes)).toEqual({ kind: 'conflict' });
    expect(moved.save).not.toHaveBeenCalled();
  });
});
