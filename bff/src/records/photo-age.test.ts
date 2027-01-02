import { photoObjectKey, recordKeys } from '@credo/shared';
import { describe, expect, it, vi } from 'vitest';
import { newId } from '../ids';
import { photoSources } from './photo-age';
import { type RecordStore, tenantStorage } from './records';

const TENANT = newId();
const STORE = { url: 'https://store.example/bucket', keyId: 'k', keySecret: 's' };
const AT = { today: '2027-01-02', now: Date.UTC(2027, 0, 2, 5) };
const LONG_AGO = Date.UTC(2020, 0, 1);

/** A company that keeps its photos `photoYears`, over a store that holds its settings alone. */
function company(photoYears: number | undefined) {
  const getRecord = vi.fn((key: string) =>
    Promise.resolve(
      key === recordKeys.tenant(TENANT).settings
        ? {
            tag: 't',
            data: {
              config: {
                v: 'v',
                record: {
                  name: 'Shop',
                  colour: '#2f7d6d',
                  languages: ['vi'],
                  defaultLanguage: 'vi',
                  ...(photoYears === undefined ? {} : { photoYears }),
                },
              },
            },
          }
        : null,
    ),
  );
  return { getRecord, storage: tenantStorage({ getRecord } as unknown as RecordStore, TENANT) };
}

const filed = (day: string) =>
  photoObjectKey({
    env: 'local',
    code: 'shop',
    kind: 'delivery',
    day,
    id: newId(),
    type: 'image/jpeg',
  });
const SHARED = 'local/_demo/delivery/door.jpg';

describe('where a company’s stored photos are read from', () => {
  it('goes by the day of the key, and of a picture with no such day by its record; with neither it is never old', async () => {
    const answers = await photoSources(
      company(1).storage,
      STORE,
      [
        { name: filed('2026-01-02'), receivedAt: LONG_AGO },
        { name: filed('2026-01-01'), receivedAt: AT.now },
        { name: SHARED, receivedAt: LONG_AGO },
        { name: SHARED, receivedAt: AT.now },
        { name: SHARED },
      ],
      AT,
    );
    expect(answers.map((one) => ('old' in one ? 'old' : 'shown'))).toEqual([
      'shown',
      'old',
      'old',
      'shown',
      'shown',
    ]);
  });

  it('signs an address for every photo of a company that chose no time, and reads nothing where there is none', async () => {
    const ever = company(undefined);
    await expect(
      photoSources(ever.storage, STORE, [{ name: filed('2000-01-01'), said: 'kept' }], AT),
    ).resolves.toEqual([
      {
        said: 'kept',
        url: expect.stringContaining('https://store.example/bucket/local/shop/') as string,
      },
    ]);
    const none = company(1);
    await expect(photoSources(none.storage, null, [], AT)).resolves.toEqual([]);
    expect(none.getRecord).not.toHaveBeenCalled();
  });
});
