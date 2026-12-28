import { type DeliveryRequest, newFiledId, type StoredRounds } from '@credo/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { PageProps } from './page';
import { useStops } from './stops';

const TODAY = '2026-12-27';
const DRIVER = '01JGZ8Y5T0000000000000000A';
const at = (n: number) => newFiledId('deliveries', TODAY, `01JGZ8Y5T000000000000000${n}B`);

const note = (n: number, more: Partial<DeliveryRequest> & { point?: false } = {}) => {
  const { point, ...rest } = more;
  return {
    id: at(n),
    number: `GH-261227-00${n}`,
    day: TODAY,
    state: 'waiting',
    driver: { id: DRIVER },
    order: {},
    customer: { extra: point === false ? {} : { lat: 10, lng: 106 } },
    ...rest,
  } as DeliveryRequest;
};

function drawn(
  notes: DeliveryRequest[],
  shop: PageProps['shop'],
  answer: () => Promise<unknown> = () => new Promise(() => {}),
) {
  const roundsCopy = vi.fn(answer);
  const page = { shop, today: () => TODAY, api: { roundsCopy } } as unknown as PageProps;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(() => useStops(page, notes), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  return { result, roundsCopy };
}

const stored = (stops: string[]) => () =>
  Promise.resolve({
    changed: true,
    version: 'v',
    data: {
      records: [
        { v: 'v', record: { id: '01JGZ8Y5T0000000000000000C', days: [] } },
        {
          v: 'v',
          record: {
            id: DRIVER,
            days: [{ day: TODAY, stops, by: { id: null, name: 'An' }, at: 5 }],
          },
        },
      ],
    } satisfies StoredRounds,
  });

const SHOP = { lat: 10, lng: 106 };

describe('useStops', () => {
  it('is null for a company that set no shop’s place, and asks for no stored order', () => {
    const { result, roundsCopy } = drawn([note(1)], undefined);

    expect(result.current).toBeNull();
    expect(roundsCopy).not.toHaveBeenCalled();
  });

  it('draws a day as not arranged while the orders are read, and where the read fails', async () => {
    const notes = [note(2), note(1, { point: false })];
    const { result } = drawn(notes, SHOP, () => Promise.reject(new Error('down')));
    expect(result.current!.status).toBe('loading');

    await waitFor(() => expect(result.current!.status).toBe('failed'));

    const stops = result.current!;
    expect(stops.sort(notes)).toEqual(notes);
    expect(notes.map((one) => stops.slot(one))).toEqual([undefined, undefined]);
    expect(notes.map((one) => stops.noPlace(one))).toEqual([false, true]);
    expect(notes.map((one) => stops.notYet(one))).toEqual([false, false]);
    expect(stops.orderOf(DRIVER, TODAY)).toBeUndefined();
  });

  it('reads an arranged day: the late first, then by place, the unnamed after, the closed last', async () => {
    const late = note(1, { day: '2026-12-26' });
    const later = note(7, { day: '2026-12-25' });
    const second = note(2);
    const first = note(3, { point: false });
    const given = note(4);
    const lost = note(5, { point: false });
    const done = note(6, { state: 'delivered' });
    const off = note(8, { state: 'cancelled' });
    const notes = [off, done, lost, given, second, first, late, later];
    const { result } = drawn(notes, SHOP, stored([first.id, second.id]));
    await waitFor(() => expect(result.current!.status).toBe('ready'));

    const stops = result.current!;

    expect(stops.sort(notes)).toEqual([late, later, first, second, given, lost, done, off]);
    expect(notes.map((one) => stops.slot(one))).toEqual([
      undefined,
      undefined,
      {},
      {},
      { n: 2 },
      { n: 1 },
      undefined,
      undefined,
    ]);
    expect(notes.filter((one) => stops.noPlace(one))).toEqual([lost, first]);
    expect(notes.filter((one) => stops.notYet(one))).toEqual([given]);
    expect(stops.orderOf(DRIVER, TODAY)?.at).toBe(5);
    expect(stops.orderOf(DRIVER, '2026-12-28')).toBeUndefined();
  });
});
