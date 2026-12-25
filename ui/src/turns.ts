import type { Order } from '@credo/shared';
import type { PageProps } from './page';
import { usePresses } from './presses';

/** Whose turn it is, as the page reads it: an order whose next step has a list is its named people's. */
export function useTurns(page: PageProps) {
  const presses = usePresses(page);
  return {
    /** Whether the viewer has anything to see of turns: a list naming them. */
    mine: presses.namedSomewhere,
    /** Whether it is the viewer's turn on an order. */
    isMine: (order: Order) => presses.nextNames(order) === true,
    /** Whether the viewer reads an order's mark away: who the next step names, anybody where it has no list. */
    reads: (order: Order) => presses.nextNames(order) ?? true,
  };
}
