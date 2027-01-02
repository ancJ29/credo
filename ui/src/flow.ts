import {
  DEFAULT_LINE,
  flowOfLine,
  FLOW_KINDS,
  type FlowColour,
  type FlowIcon,
  type FlowConfig,
  type FlowRecord,
  type Language,
  type Line,
  ORDER_STATES,
  type OrderState,
  REQUEST_STATES,
  type RequestState,
  statusOf,
  statusAct,
  givenAt,
  givesNow,
  mayGive,
  type Order,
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

/** The line while the company's steps are not read: no step of anybody's, so that a page says the stages' own words. */
const NOT_READ: Line = { steps: [] };

/** The company's line of steps as the copy `list-fields` holds it, credo's default once the copy says the company
 * saved none. Until the device holds the copy (not answered, or failed) the line has no steps and `read` is false:
 * nothing of credo's default is shown as the company's (`usePresses` holds the presses). */
export function useLine(page: PageProps): { line: Line; read: boolean } {
  const { data } = useCopy('list-fields', page);
  return data ? { line: data.line ?? DEFAULT_LINE, read: true } : { line: NOT_READ, read: false };
}

/** The config the company's line of steps makes (`useLine`). */
export function useFlow(page: PageProps): FlowConfig {
  const { line } = useLine(page);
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

/** The words the line gives the give's button where the order takes no step of its own for it: the note's waiting step's. */
export const giveActOf = (line: Line, language: Language): string | undefined => {
  const act = line.given?.order?.act ?? line.given?.note?.act;
  return [act?.[language], act?.vi, act?.en].find((one) => one?.trim())?.trim();
};

/** The act the company named for the give: the one of the step a give lands the order on (`given`), else the line's word for the note's first step, or none: the page then says credo's words for the give. */
export function useGiveAct(page: PageProps): string | undefined {
  const { line } = useLine(page);
  const flow = useFlow(page);
  const language = useTranslation().i18n.language as Language;
  const given = givenAt(flow);
  return given === undefined
    ? giveActOf(line, language)
    : statusAct(flow, 'order', given, language);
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
 * back is never the next, nor a way to an exit (a cancel) or to a step beside the path; none where the record is at
 * the path's end or off it. Nor where an order waits to be given at the one step its company gives from (`giveFrom`):
 * every way on leads past the give. */
export function nextMoveFor<Move extends { key: string }>(
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
  moves: readonly Move[],
): Move | undefined {
  const steps = flowPath(FLOW_KINDS, flow, kind).steps;
  const path = steps.map(({ key }) => key);
  const here = path.indexOf(statusOf(FLOW_KINDS, flow, kind, record));
  if (here < 0) return undefined;
  const order = record as unknown as Order;
  if (kind === 'order' && flow.kinds['order']?.giveFrom && mayGive(order) && givesNow(flow, order))
    return undefined;
  const ahead = (move: Move) => path.indexOf(move.key);
  return moves
    .filter((move) => ahead(move) > here && !steps[ahead(move)].aside)
    .sort((one, other) => ahead(one) - ahead(other))[0];
}

/** Of those moves, the ones that lead to a step the path lists before where the record stands: the way back. A step
 * beside the path is never one. */
export function backMovesFor<Move extends { key: string }>(
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
  moves: readonly Move[],
): Move[] {
  const steps = flowPath(FLOW_KINDS, flow, kind).steps;
  const path = steps.map(({ key }) => key);
  const here = path.indexOf(statusOf(FLOW_KINDS, flow, kind, record));
  return moves.filter((move) => {
    const at = path.indexOf(move.key);
    return at >= 0 && at < here && !steps[at].aside;
  });
}
