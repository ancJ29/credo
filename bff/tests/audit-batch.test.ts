import { ActivityError, type ActivityEntry, ENTRIES_MAX } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientOf, type RunningAudit, startAudit } from './audit';

let audit: RunningAudit;
beforeAll(async () => {
  audit = await startAudit(inject('auditBinary'));
});
afterAll(async () => {
  await audit.stop();
});

const entries = (count: number): ActivityEntry[] =>
  Array.from({ length: count }, (_, at) => ({
    clientId: 'client-1',
    actorId: 'root',
    action: 'customer.save',
    targetId: `c${at}`,
    memo: { by: 'root', outcome: 'saved' },
    timestamp: '2026-12-17T03:00:00.000Z',
  }));

describe('The audit service’s one call', () => {
  it('takes as many entries as `ENTRIES_MAX` says', async () => {
    await expect(clientOf(audit).log(entries(ENTRIES_MAX))).resolves.toBeUndefined();
  });

  it('refuses one entry more, whole, as a 400', async () => {
    const refused = await clientOf(audit)
      .log(entries(ENTRIES_MAX + 1))
      .catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ActivityError);
    expect((refused as ActivityError).status).toBe(400);
  });
});
