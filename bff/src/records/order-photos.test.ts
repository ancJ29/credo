import { newFiledId, PHOTO_RECORD_KIND, stamped } from '@credo/shared';
import { describe, expect, it, vi } from 'vitest';
import { newId } from '../ids';
import { filePhoto, markArrived } from './order-photos';
import type { TenantStorage } from './records';

const ORDER = newId();
const PHOTO = newId();

/** A store whose record moves under every write. */
const moving = (held: unknown) =>
  ({
    tenantId: 'demo',
    getRecord: vi.fn(() => Promise.resolve(held)),
    putRecords: vi.fn(() => Promise.resolve('moved')),
  }) as unknown as TenantStorage;

describe('an order photo’s record that moved on each of its tries', () => {
  it('is given up on, at its ask and at its arrival', async () => {
    const order = newFiledId('orders', '2026-10-28', ORDER);
    const filing = {
      orderId: order,
      id: PHOTO,
      env: 'local',
      code: 'shop',
      day: '2026-10-28',
      type: 'image/jpeg' as const,
      bytes: 10,
      by: { id: null, code: null, name: 'root' },
      receivedAt: 1,
    };
    await expect(filePhoto(moving(undefined), filing, () => undefined)).rejects.toMatchObject({
      status: 412,
    });
    const held = {
      tag: 't',
      data: stamped(PHOTO_RECORD_KIND, {
        id: PHOTO,
        kind: 'order',
        of: { kind: 'orders', id: order },
        key: 'local/shop/order/2026-10-28/a.jpg',
        type: 'image/jpeg',
        bytes: 10,
        by: filing.by,
        takenAt: 1,
        receivedAt: 1,
        pending: true,
      }),
    };
    await expect(markArrived(moving(held), order, PHOTO)).rejects.toMatchObject({ status: 412 });
  });
});
