import {
  DEFAULT_FLOW,
  FLOW_KINDS,
  type FlowConfig,
  type FlowRecord,
  type Language,
  ORDER_STATES,
  type OrderState,
  REQUEST_STATES,
  type RequestState,
  statusOf,
  statusColour,
  statusColourOf,
  statusWord,
  statusWordOf,
} from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { useCopy } from './copies';
import { flowPath } from './flowView';
import type { PageProps } from './page';

/**
 * The company's own statuses and rules, as the copy `list-fields` holds them: the default for a company that
 * has set none, and while the copy has not answered (a page then says today's words, never none).
 */
export function useFlow(page: PageProps): FlowConfig {
  return useCopy('list-fields', page).data?.flow ?? DEFAULT_FLOW;
}

/** What a page says of where a record stands: the company's word in the person's language, or none, and the
 * page then says the state's own word, as it always has. */
export function useStatusWords(page: PageProps) {
  const flow = useFlow(page);
  const language = useTranslation().i18n.language as Language;
  return {
    flow,
    of: (kind: 'order' | 'request', record: FlowRecord) =>
      statusWordOf(flow, kind, record, language),
    /** The company's colour for where a record stands, or none (its stage's colour stands). */
    colourOf: (kind: 'order' | 'request', record: FlowRecord) => statusColourOf(flow, kind, record),
    /** Where a record stands as the chip draws it: the company's word and colour together, each none where the company names none (spread into a `StatusBadge`). */
    chip: (kind: 'order' | 'request', record: FlowRecord) => ({
      word: statusWordOf(flow, kind, record, language),
      colour: statusColourOf(flow, kind, record),
    }),
    /** The colour of a status by its key. */
    colourNamed: (kind: 'order' | 'request', key: string) => statusColour(flow, kind, key),
    /** The word of a status by its key, as a history line names it. */
    named: (kind: 'order' | 'request', key: string) => statusWord(flow, kind, key, language),
  };
}

const STATES: readonly string[] = [...ORDER_STATES, ...REQUEST_STATES];

/** Whether a status key is one of the states (an order's or a delivery's own), not a step a company made or one since removed. */
export const isState = (key: string) => STATES.includes(key);

/** The dictionary's word for a status that is one of the states (an order's or a delivery's own), else the
 * status as it is written: what a company's removed status, or one a newer release made, reads as. */
export function useStateWord() {
  const { t } = useTranslation();
  return (key: string): string =>
    isState(key) ? t(`orders.state.${key as OrderState | RequestState}`) : key;
}

/** Of the moves this person may make from where the record stands, the one the path goes on to: the first to a
 * step listed after the current one in the kind's path (`flowPath`'s order, the one `movesFrom` sorts by). A way
 * back is never the next, nor a way to an exit (a cancel); none where the record is at the path's end or off it. */
export function nextMoveFor<Move extends { key: string }>(
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
  moves: readonly Move[],
): Move | undefined {
  const path = flowPath(FLOW_KINDS, flow, kind).steps.map(({ key }) => key);
  const here = path.indexOf(statusOf(FLOW_KINDS, flow, kind, record));
  if (here < 0) return undefined;
  const ahead = (move: Move) => path.indexOf(move.key);
  return moves
    .filter((move) => ahead(move) > here)
    .sort((one, other) => ahead(one) - ahead(other))[0];
}
