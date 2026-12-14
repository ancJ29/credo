import type { ListFieldsCopy } from '@credo/shared';
import { DEMO_CUSTOMER_FIELDS } from '@credo/shared/demo';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useListFields } from './listFields';
import type { PageProps } from './page';
import { makeQueryClient } from './queries';

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('the own fields of a list, read for a page', () => {
  it('with no network the read is held back and counts as answered, so a record the device holds opens; with the line back the fields come', async () => {
    onlineManager.setOnline(false);
    const copy: ListFieldsCopy = {
      changed: true,
      version: 'v1',
      data: { customers: DEMO_CUSTOMER_FIELDS, products: [] },
    };
    const listFieldsCopy = vi.fn(() => Promise.resolve(copy));
    const page = {
      api: { listFieldsCopy },
      onSignedOut: vi.fn(),
      onForbidden: vi.fn(),
      today: () => '2026-12-14',
    } as unknown as PageProps;
    const client = makeQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useListFields('customers', page), { wrapper });

    await waitFor(() => expect(result.current.answered).toBe(true));
    expect(result.current.fields).toEqual([]);
    expect(listFieldsCopy).not.toHaveBeenCalled();

    onlineManager.setOnline(true);

    await waitFor(() => expect(result.current.fields).toEqual(DEMO_CUSTOMER_FIELDS));
    expect(result.current.answered).toBe(true);
  });
});
