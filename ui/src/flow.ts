import {
  DEFAULT_LINE,
  flowOfLine,
  FLOW_KINDS,
  type FlowColour,
  type FlowIcon,
  type FlowConfig,
  type FlowRecord,
  type Language,
  ORDER_STATES,
  type OrderState,
  REQUEST_STATES,
  type RequestState,
  statusOf,
  statusAct,
  givenAt,
  statusActColour,
  statusColourOf,
  statusIcon,
  statusIconOf,
  statusWord,
  statusWordOf,
} from '@credo/shared';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useCopy } from './copies';
import { flowPath } from './flowView';
import type { PageProps } from './page';

/**
 * The config the company's line of steps makes, as the copy `list-fields` holds the line: the default's for a
 * company that has set none, and while the copy has not answered (a page then says today's words, never none).
 */
export function useFlow(page: PageProps): FlowConfig {
  const line = useCopy('list-fields', page).data?.line ?? DEFAULT_LINE;
  return useMemo(() => flowOfLine(line), [line]);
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
    /** The company's icon for where a record stands, or none. */
    iconOf: (kind: 'order' | 'request', record: FlowRecord) => statusIconOf(flow, kind, record),
    /** The word of a status by its key, as a history line names it. */
    named: (kind: 'order' | 'request', key: string) => statusWord(flow, kind, key, language),
  };
}

/** The act the company named for a press of credo's, where its whole meaning is to bring a record to a stage's own step (the order's confirm and cancel, the delivery's deliver and cancel): the act of the step the engine's button lands on, or none, and the page then says credo's words. The sends and the take-away of what is left land nothing of this kind and never ask. */
export function usePressActs(page: PageProps) {
  const flow = useFlow(page);
  const language = useTranslation().i18n.language as Language;
  return (kind: 'order' | 'request', button: string): string | undefined =>
    statusAct(flow, kind, FLOW_KINDS[kind].buttons[button].to, language);
}

/** The act the company named for the give, the one of the step a give lands the order on (`given`), or none: the page then says credo's words for the give. */
export function useGiveAct(page: PageProps): string | undefined {
  const flow = useFlow(page);
  const language = useTranslation().i18n.language as Language;
  const given = givenAt(flow);
  return given === undefined ? undefined : statusAct(flow, 'order', given, language);
}

/** The colour the company gave the button of a press of credo's, read as the act is: from the stage's own step the engine's button lands on (the same presses, `usePressActs`), or none, and the press keeps the page's look. The sends, "Hủy phần còn lại" and "Không giao được" never ask. */
export function usePressColours(page: PageProps) {
  const flow = useFlow(page);
  return (kind: 'order' | 'request', button: string): FlowColour | undefined =>
    statusActColour(flow, kind, FLOW_KINDS[kind].buttons[button].to);
}

/** The icon of the status the button of a press of credo's brings a record to (the same press as `usePressColours`): the status's own, as its badge draws it. */
export function usePressIcons(page: PageProps) {
  const flow = useFlow(page);
  return (kind: 'order' | 'request', button: string): FlowIcon | undefined =>
    statusIcon(flow, kind, FLOW_KINDS[kind].buttons[button].to);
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
