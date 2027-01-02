import {
  answerLands,
  answersOf,
  can,
  FLOW_KINDS,
  type Language,
  mayCount,
  type Order,
  type ShortAnswer,
  shortOf,
  statusOf,
} from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { useFlow } from '../flow';
import { piecesOf } from '../orderGoods';
import type { PageProps } from '../page';
import { usePresses } from '../presses';

/** What an order's counting offers this person, by the company's line, their rights and the lists of the steps:
 * the count as the page's press, or, at the shortage's step, a count again in "⋯"; the answers to a shortage; and the
 * words of what is missing. Nothing for a company that counts nothing. */
export function useCountActs(page: PageProps, order: Order | undefined) {
  const { i18n } = useTranslation();
  const flow = useFlow(page);
  const presses = usePresses(page);
  const count = flow.kinds['order']?.count;
  const none = {
    count: false,
    recount: false,
    answers: [] as ShortAnswer[],
    missing: undefined as string | undefined,
  };
  if (!order || !count) return none;
  const may = (to: string) => presses.may({ press: 'move', kind: 'order', to }, order);
  const counts = mayCount(flow, order) && may(count.next) && may(count.short);
  const short = shortOf(flow, order);
  // at the shortage's step, once something is missing, the count is a thing done: counting again is in "⋯"
  const recount =
    counts && short.length > 0 && statusOf(FLOW_KINDS, flow, 'order', order) === count.short;
  const lines = short.map(({ productId, quantity }) => ({
    unit: order.lines.find((line) => line.productId === productId)!.unit,
    quantity,
  }));
  return {
    count: counts && !recount,
    recount,
    // an answer settles what the customer gets: the right to edit orders, besides the step it leads to
    answers: answersOf(flow, order).filter(
      (answer) => can(page.user, 'orders.canEdit') && may(answerLands(flow, answer)),
    ),
    missing:
      order.state === 'confirmed' && short.length > 0
        ? piecesOf(lines, i18n.language as Language)
        : undefined,
  };
}
