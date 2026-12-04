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
    client.setQueryData(['customers'], [3]);
    client.setQueryData(['products'], [4]);
    const saveEmployee = vi.fn(() => Promise.resolve('saved'));
    const api = {
      saveEmployee,
      setPassword: vi.fn(() => Promise.resolve('given')),
      saveStaffSetup: vi.fn(() => Promise.reject(new Error('conflict'))),
      sendOrder: vi.fn(() => Promise.reject(new Error('down'))),
      importCustomers: vi.fn(() => Promise.resolve('imported')),
      importProducts: vi.fn(() => Promise.resolve('imported')),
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
    await expect(api.sendOrder('d', 'i', {} as never)).rejects.toThrow('down');
    expect(client.getQueryState(['orders', 1])?.isInvalidated).toBe(true);
  });

  it('A call that changes nothing goes through as it is', async () => {
    const { client, api } = held();
    expect(await api.me()).toBe('me');
    expect(client.getQueryState(['employees'])?.isInvalidated).toBe(false);
  });
});
