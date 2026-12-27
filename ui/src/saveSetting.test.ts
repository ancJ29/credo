import type { ConfigDoc, TenantConfig } from '@credo/shared';
import { describe, expect, it, vi } from 'vitest';
import { saveSetting } from './saveSetting';

const place = { address: '1 Lê Lợi', lat: 10.1, lng: 106.1 };
const docOf = (more: Partial<TenantConfig>): ConfigDoc => ({
  config: { name: 'Shop', colour: 'blue', languages: ['vi'], ...more } as TenantConfig,
  version: 'v2',
});

const calls = (doc: ConfigDoc) => ({
  read: () => Promise.resolve(doc),
  save: vi.fn((config: TenantConfig) =>
    Promise.resolve({ kind: 'saved' as const, doc: { config, version: 'v3' } }),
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

  it('takes the key off where there is no value', async () => {
    const api = calls(docOf({ shopPlace: place }));
    await saveSetting(api, 'shopPlace', place, undefined);
    expect(api.save.mock.calls[0]?.[0]).not.toHaveProperty('shopPlace');
  });
});
