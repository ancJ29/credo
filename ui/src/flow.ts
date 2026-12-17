import {
  DEFAULT_FLOW,
  type FlowConfig,
  type FlowRecord,
  type Language,
  ORDER_STATES,
  type OrderState,
  REQUEST_STATES,
  type RequestState,
  statusWord,
  statusWordOf,
} from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { useCopy } from './copies';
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
