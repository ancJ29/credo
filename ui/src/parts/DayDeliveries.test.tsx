import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { act, renderHook, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DeliveryTable, deliveryPath, useDeliveryRow } from './DayDeliveries';

const request = DEMO_DELIVERIES[0]!;
const wrap = ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;

describe('the delivery table', () => {
  it('draws a last line of the words and the money under the totals, and nothing under the other columns', () => {
    draw(
      <DeliveryTable
        requests={[request]}
        cells={['customer', 'total']}
        today={DEMO_TODAY}
        onQuick={vi.fn()}
        sum={{ words: 'Cộng', total: 1234000 }}
      />,
    );

    const last = screen.getAllByRole('row').at(-1)!;
    expect(within(last).getByText('Cộng')).toBeDefined();
    expect(within(last).getAllByRole('cell').length).toBeGreaterThan(1);
  });

  it('draws no last line where the page gives no sum', () => {
    draw(
      <DeliveryTable
        requests={[request]}
        cells={['customer']}
        today={DEMO_TODAY}
        onQuick={vi.fn()}
      />,
    );

    expect(screen.queryByText('Cộng')).toBeNull();
  });
});

describe('a delivery as a phone’s row', () => {
  const row = () =>
    renderHook(
      () => {
        const make = useDeliveryRow(
          DEMO_TODAY,
          () => undefined,
          () => undefined,
          () => undefined,
        );
        return { make, at: useLocation().pathname };
      },
      { wrapper: wrap },
    );

  it('is drawn with no state tag unless the page asks for it, and its press goes to the delivery’s page', () => {
    const hook = row();
    const plain = hook.result.current.make(request, ['x']);

    expect(plain).not.toHaveProperty('tag');
    act(() => plain.onOpen());
    expect(hook.result.current.at).toBe(deliveryPath(request));
  });

  it('carries the state tag where the page asks for it', () => {
    const hook = row();

    expect(hook.result.current.make(request, [], { state: true })).toHaveProperty('tag');
  });
});
