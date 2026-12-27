import { QueryObserver } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Api } from './api';
import { makeQueryClient, withStaleMarks } from './queries';

describe('the query client', () => {
  it('Keeps what the app did before it had one: no retry, no read on focus or reconnect, every mount reads', () => {
    expect(makeQueryClient().getDefaultOptions().queries).toEqual({
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: 0,
    });
  });

  it('Each client is its own: what one holds the next does not', () => {
    const one = makeQueryClient();
    one.setQueryData(['employees'], [1]);
    expect(makeQueryClient().getQueryData(['employees'])).toBeUndefined();
  });
});

describe('a write marks the reads it changes stale', () => {
  const held = () => {
    const client = makeQueryClient();
    client.setQueryData(['employees'], [1]);
    client.setQueryData(['orders', 1], [2]);
    client.setQueryData(['deliveries', 1], [2]);
    client.setQueryData(['customers'], [3]);
    client.setQueryData(['products'], [4]);
    client.setQueryData(['list-fields'], [5]);
    const saveEmployee = vi.fn(() => Promise.resolve('saved'));
    const api = {
      saveEmployee,
      setPassword: vi.fn(() => Promise.resolve('given')),
      saveStaffSetup: vi.fn(() => Promise.reject(new Error('conflict'))),
      sendOrder: vi.fn(() => Promise.reject(new Error('down'))),
      closeDay: vi.fn(() => Promise.resolve({ kind: 'closed' })),
      importCustomers: vi.fn(() => Promise.resolve('imported')),
      importProducts: vi.fn(() => Promise.resolve('imported')),
      saveCustomerSetup: vi.fn(() => Promise.resolve({ kind: 'saved' })),
      saveProductSetup: vi.fn(() => Promise.resolve({ kind: 'saved' })),
      saveFlowSetup: vi.fn(() => Promise.resolve({ kind: 'saved' })),
      savePresses: vi.fn(() => Promise.resolve({ kind: 'saved' })),
      saveCustomer: vi.fn(() => Promise.resolve('saved')),
      me: vi.fn(() => Promise.resolve('me')),
    } as unknown as Api;
    return { client, api: withStaleMarks(api, client), saveEmployee };
  };

  it('A name the map does not hold gives back the property as it is, as a symbol or `then` would be read', () => {
    const { api } = held();
    expect((api as unknown as Record<string, unknown>).then).toBeUndefined();
    expect((api as unknown as Record<symbol, unknown>)[Symbol.toPrimitive]).toBeUndefined();
    expect(JSON.stringify(api)).toBeTypeOf('string');
  });

  it('A password given marks the staff copy stale and gives back the answer', async () => {
    const { client, api } = held();
    expect(await api.setPassword('p', null)).toBe('given');
    expect(client.getQueryState(['employees'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['orders', 1])?.isInvalidated).toBe(false);
  });

  it('A setup saved empties the staff copy, so the list reads whole whatever its age, even when the save fails', async () => {
    const { client, api } = held();
    await expect(api.saveStaffSetup({} as never, 'v')).rejects.toThrow('conflict');
    await waitFor(() => expect(client.getQueryData(['employees'])).toBeUndefined());
    expect(client.getQueryData(['orders', 1])).toEqual([2]);
  });

  it('The customers’ own fields saved empty the copy of the lists’ fields and no list’s', async () => {
    const { client, api } = held();
    expect(await api.saveCustomerSetup({} as never, 'v')).toEqual({ kind: 'saved' });
    await waitFor(() => expect(client.getQueryData(['list-fields'])).toBeUndefined());
    expect(client.getQueryData(['customers'])).toEqual([3]);
    expect(client.getQueryData(['employees'])).toEqual([1]);
  });

  it('The products’ own fields saved empty the same copy and no list’s', async () => {
    const { client, api } = held();
    expect(await api.saveProductSetup({} as never, 'v')).toEqual({ kind: 'saved' });
    await waitFor(() => expect(client.getQueryData(['list-fields'])).toBeUndefined());
    expect(client.getQueryData(['products'])).toEqual([4]);
  });

  it('flow-editor#9: the statuses and rules saved empty the same copy, which carries them, and no list’s', async () => {
    const { client, api } = held();
    expect(await api.saveFlowSetup({} as never)).toEqual({ kind: 'saved' });
    await waitFor(() => expect(client.getQueryData(['list-fields'])).toBeUndefined());
    expect(client.getQueryData(['orders', 1])).toEqual([2]);
  });

  it('Who presses each step saved empties the copy of the lists’ fields, which carries the lists', async () => {
    const { client, api } = held();
    expect(await api.savePresses({} as never)).toEqual({ kind: 'saved' });
    await waitFor(() => expect(client.getQueryData(['list-fields'])).toBeUndefined());
    expect(client.getQueryData(['orders', 1])).toEqual([2]);
  });

  it('An import empties its list’s copy and no other, so the list reads whole whatever its age', async () => {
    const { client, api } = held();
    expect(await api.importCustomers([])).toBe('imported');
    await waitFor(() => expect(client.getQueryData(['customers'])).toBeUndefined());
    expect(client.getQueryData(['products'])).toEqual([4]);
    expect(client.getQueryData(['employees'])).toEqual([1]);

    expect(await api.importProducts([])).toBe('imported');
    await waitFor(() => expect(client.getQueryData(['products'])).toBeUndefined());
  });

  it('A customer saved leaves the list’s copy alone, the page putting the answer into it', async () => {
    const { client, api } = held();
    expect(await api.saveCustomer('c', {} as never)).toBe('saved');
    expect(client.getQueryState(['customers'])?.isInvalidated).toBe(false);
    expect(client.getQueryData(['customers'])).toEqual([3]);
  });

  it('A person saved leaves the staff copy alone, the page putting the answer into it', async () => {
    const { client, api, saveEmployee } = held();
    expect(await api.saveEmployee('p', {} as never)).toBe('saved');
    expect(saveEmployee).toHaveBeenCalledWith('p', {});
    expect(client.getQueryState(['employees'])?.isInvalidated).toBe(false);
  });

  it('A write that fails marks the same and the failure goes on to the page', async () => {
    const { client, api } = held();
    await expect(api.sendOrder('i', {} as never)).rejects.toThrow('down');
    expect(client.getQueryState(['orders', 1])?.isInvalidated).toBe(true);
  });

  it('An act on an order or a request that is done marks no day, its answer holding both records; one refused over a newer record, and a day’s close, mark every day', async () => {
    const acts = [
      'confirmOrder',
      'sendOrder',
      'cancelOrder',
      'cancelDelivery',
      'failDelivery',
      'receiveOrderBack',
      'returnOrder',
      'moveDelivery',
      'setDriverNote',
      'correctOrder',
      'seenOrder',
      'seenDelivery',
      'deliver',
    ] as const;
    const marked = async (act: (typeof acts)[number], kind: string) => {
      const { client } = held();
      client.setQueryData(['product-stock', 'p'], [6]);
      const api = withStaleMarks(
        { [act]: () => Promise.resolve({ kind }) } as unknown as Api,
        client,
      );
      const asked: (...args: unknown[]) => Promise<unknown> = (...args) =>
        (api[act] as (...inner: unknown[]) => Promise<unknown>)(...args);
      expect(await asked('d', 'i', {})).toEqual({ kind });
      return [
        ['orders', 1],
        ['deliveries', 1],
        ['product-stock', 'p'],
      ].map((key) => client.getQueryState(key)?.isInvalidated);
    };
    // the days are answered by a done act; a product's figures never are, so they are marked either way
    // (a driver reassigned moves no goods)
    for (const act of acts) {
      // a day moved, a driver's memo and a correction touch no goods
      const goods = ![
        'moveDelivery',
        'setDriverNote',
        'correctOrder',
        'seenOrder',
        'seenDelivery',
      ].includes(act);
      expect(await marked(act, 'done'), act).toEqual([false, false, goods]);
      expect(await marked(act, 'conflict'), act).toEqual([true, true, goods]);
    }

    const { client, api } = held();
    await api.closeDay('d', 'i', {} as never);
    expect(client.getQueryState(['orders', 1])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['deliveries', 1])?.isInvalidated).toBe(true);
  });

  it('A day’s order written, or refused, ends once the copy of the stored orders on screen has been read again', async () => {
    for (const act of ['arrangeRound', 'orderRound'] as const) {
      for (const answer of [
        () => Promise.resolve({ kind: 'done' }),
        () => Promise.reject(new Error('refused')),
      ]) {
        const { client } = held();
        const read = vi.fn(() => Promise.resolve(2));
        const observer = new QueryObserver(client, {
          queryKey: ['rounds'],
          queryFn: read,
          initialData: 1,
          staleTime: Infinity,
        });
        const stop = observer.subscribe(() => {});
        const api = withStaleMarks({ [act]: answer } as unknown as Api, client);

        await (api[act] as () => Promise<unknown>)().catch(() => {});

        expect(read, act).toHaveBeenCalledOnce();
        expect(client.getQueryData(['rounds'])).toBe(2);
        stop();
      }
    }
  });

  it('An act that may move goods, and a count, mark the copy of the figures stale, and a save of a customer does not', async () => {
    const stale = async (act: string) => {
      const { client } = held();
      client.setQueryData(['stock'], [7]);
      const api = withStaleMarks(
        { [act]: () => Promise.resolve({ kind: 'done' }) } as unknown as Api,
        client,
      );
      await (api as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)[act](
        'd',
        'i',
        {},
      );
      return client.getQueryState(['stock'])?.isInvalidated;
    };
    for (const act of ['confirmOrder', 'cancelOrder', 'deliver', 'countStock', 'receiveStock']) {
      expect(await stale(act), act).toBe(true);
    }
    expect(await stale('saveCustomer')).toBe(false);
  });

  it('A call that changes nothing goes through as it is', async () => {
    const { client, api } = held();
    expect(await api.me()).toBe('me');
    expect(client.getQueryState(['employees'])?.isInvalidated).toBe(false);
  });
});
