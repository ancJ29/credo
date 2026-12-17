import type { ActionId } from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { declare, ENTRIES_MAX } from './audit';

const requestFor = () =>
  ({
    routeOptions: { config: { audit: 'reconciliation.close' as ActionId } },
    audit: null,
  }) as unknown as FastifyRequest;

describe('The entries a call writes beside its own', () => {
  it('words-details#11: are one entry for each record, in the call’s person, and said again they replace those said before', () => {
    const request = requestFor();
    const entry = declare(request, { actorId: 'employee.p1', by: 'Lan' }, 'driver-1', 'client-1');
    const one = { id: 'd1', before: { state: 'waiting' }, after: { state: 'cancelled' } };
    const own = { action: 'delivery.cancel' as const, extra: { byClose: true } };

    entry.beside([{ ...one, ...own }]);
    entry.beside([
      { ...one, ...own },
      { ...one, id: 'd2', ...own, extra: undefined },
    ]);

    expect(request.audit).toHaveLength(3);
    expect(request.audit?.[0]).toMatchObject({
      action: 'reconciliation.close',
      targetId: 'driver-1',
    });
    expect(request.audit?.[1]).toMatchObject({
      actorId: 'employee.p1',
      action: 'delivery.cancel',
      targetId: 'd1',
      clientId: 'client-1',
      memo: { by: 'Lan', outcome: 'saved', byClose: true, before: { state: 'waiting' } },
    });
    expect(request.audit?.[2]?.memo).not.toHaveProperty('byClose');
    // the call's own entry is the very one the route goes on to fill in
    entry.saved({ a: 1 }, { a: 2 });
    expect(request.audit?.[0]?.memo).toMatchObject({ outcome: 'saved', after: { a: 2 } });
  });

  it('words-details#11: stay inside the audit service’s one call: the call’s own and at most the rest of its 1000', () => {
    const request = requestFor();
    const entry = declare(request, { actorId: 'root', by: 'root' });
    const many = Array.from({ length: ENTRIES_MAX + 5 }, (_, at) => ({
      id: `d${at}`,
      before: null,
      after: null,
      action: 'delivery.cancel' as const,
    }));

    entry.beside(many);

    expect(request.audit).toHaveLength(ENTRIES_MAX);
    expect(request.audit?.at(-1)?.targetId).toBe(`d${ENTRIES_MAX - 2}`);
  });
});
