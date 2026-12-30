import { type ActionId, ENTRIES_MAX, ROOT_ACTOR } from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { declare, personOf } from './audit';

const requestFor = () =>
  ({
    routeOptions: { config: { audit: 'reconciliation.close' as ActionId } },
    audit: null,
    log: { warn: vi.fn() },
  }) as unknown as FastifyRequest;

describe('The actor of an entry', () => {
  it('is the one the order history reads as the owner, where the person has no id', () => {
    expect(personOf({ employeeId: null, name: 'Owner' })).toEqual({
      actorId: ROOT_ACTOR,
      by: 'Owner',
    });
  });
});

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
    expect(request.log.warn).toHaveBeenCalledTimes(1);
    expect(request.log.warn).toHaveBeenCalledWith(
      { action: 'reconciliation.close', left: 6 },
      expect.any(String),
    );
  });

  it('say nothing in the log while they stay inside the one call', () => {
    const request = requestFor();
    const entry = declare(request, { actorId: 'root', by: 'root' });

    entry.beside([{ id: 'd1', before: null, after: null, action: 'delivery.cancel' }]);

    expect(request.log.warn).not.toHaveBeenCalled();
  });

  describe('and the entries of a change to many records', () => {
    const cancel = (id: string) => ({
      id,
      before: null,
      after: null,
      action: 'delivery.cancel' as const,
    });

    it('keep the entries `many` gave, in place of the call’s own, when `beside` comes after', () => {
      const request = requestFor();
      const entry = declare(request, { actorId: 'root', by: 'root' });

      entry.many([{ id: 'o1', before: null, after: null }]);
      entry.beside([cancel('d1')]);

      expect(request.audit?.map((one) => one.targetId)).toEqual(['o1', 'd1']);
    });

    it('keep the entries `beside` gave, after the call’s own, when `many` comes after', () => {
      const request = requestFor();
      const entry = declare(request, { actorId: 'root', by: 'root' });

      entry.beside([cancel('d1')]);
      entry.many([{ id: 'o1', before: null, after: null }]);

      expect(request.audit?.map((one) => one.targetId)).toEqual(['o1', 'd1']);
    });

    it('leave room in the one call for what `many` gave', () => {
      const request = requestFor();
      const entry = declare(request, { actorId: 'root', by: 'root' });

      entry.many([
        { id: 'o1', before: null, after: null },
        { id: 'o2', before: null, after: null },
      ]);
      entry.beside(Array.from({ length: ENTRIES_MAX }, (_, at) => cancel(`d${at}`)));

      expect(request.audit).toHaveLength(ENTRIES_MAX);
      expect(request.audit?.[0]?.targetId).toBe('o1');
      expect(request.log.warn).toHaveBeenCalledWith(
        { action: 'reconciliation.close', left: 2 },
        expect.any(String),
      );
    });
  });
});

describe('A customer’s words are in no log', () => {
  it('leaves the text of a message off what every entry holds, the ids of its pictures staying', () => {
    const request = requestFor();
    const entry = declare(request, { actorId: 'root', by: 'root' });
    const order = { id: 'o1', message: { text: 'địa chỉ nhà tôi', photos: ['p1'] } };

    entry.saved(order, order);
    entry.beside([{ id: 'd1', before: order, after: order, action: 'order.save' }]);
    entry.many([{ id: 'o2', before: null, after: order, action: 'order.save' }]);

    const logged = JSON.stringify(request.audit);
    expect(logged).not.toContain('địa chỉ nhà tôi');
    expect(logged).toContain('p1');
  });
});
