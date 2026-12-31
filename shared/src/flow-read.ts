import type { Language } from './config';
import { type Order, type OrderMessage, sameGoods, sameMessage } from './orders';
import { STAGE_LOOKS } from './status-colours';
import type { FlowColour, FlowIcon, FlowConfig, FlowKinds, FlowRecord } from './flow-config';
import { statusOf } from './flow';
import { givenAt } from './orders-flow';
import { FLOW_KINDS } from './kinds';
import { listAsked, mayPass, mayStep, type Presses, type PressWho } from './presses';

/** Who moves a record: what the person holds, their own id where they are a person, and their department's. */
export type FlowWho = PressWho;

/** The rule a history line names for an order taken back because its goods changed (`repackTo`). */
export const REPACK_RULE = 'repack-on-correct';

/** Where a correction of a confirmed order takes it, for a company that repacks (`repacksOnCorrect`): back to its
 * stage's own status from any step past it, to be packed again; none where what is to be packed is the same or it
 * stands there. What is packed is the goods, and on an order that has none the customer's `message`: products typed on
 * it write down what was packed, they change nothing. */
export function repackTo(
  flow: FlowConfig,
  order: Order,
  lines: Parameters<typeof sameGoods>[1],
  message?: OrderMessage | null,
) {
  const same =
    order.lines.length === 0 ? sameMessage(order.message, message) : sameGoods(order.lines, lines);
  return same || statusOf(FLOW_KINDS, flow, 'order', order) === order.state
    ? undefined
    : { status: order.state, rule: REPACK_RULE };
}

/** The company's word for a status of a kind, in a language; none where the company has not named it
 * (its stage's own status unlisted, or a key it no longer holds): the page then says today's word. */
export function statusWord(
  flow: FlowConfig,
  kind: string,
  status: string,
  language: Language,
): string | undefined {
  return lookOf(flow, kind, status)?.word[language];
}

/** How a company says one status of a kind reads: a status of its own, or `parted` where it named how a part delivered
 * reads. */
const lookOf = (flow: FlowConfig, kind: string, status: string) =>
  status === 'parted' && flow.kinds[kind]?.parted
    ? flow.kinds[kind].parted
    : flow.kinds[kind]?.statuses.find(({ key }) => key === status);

/** Where an order stands, its part delivered aside: the step the give lands on where its note waits on an order given
 * before the company named that step, else where the engine reads it. */
export function unpartedStatusOf(flow: FlowConfig, order: FlowRecord): string {
  const status = statusOf(FLOW_KINDS, flow, 'order', order);
  const given = givenAt(flow);
  const link = (order as unknown as Order).request;
  return order.state === 'confirmed' &&
    given !== undefined &&
    link &&
    !link.landed &&
    status === (link.from ?? 'confirmed')
    ? given
    : status;
}

/** Where an order stands as every screen says it: `parted` where parts are delivered and the rest is not, for a company
 * that named how that reads; else `unpartedStatusOf`. The engine and the presses go on by `statusOf`. */
export function shownStatusOf(flow: FlowConfig, order: FlowRecord): string {
  return flow.kinds['order']?.parted &&
    order.state === 'confirmed' &&
    ((order as unknown as Order).delivered?.length ?? 0) > 0
    ? 'parted'
    : unpartedStatusOf(flow, order);
}

/** A record's status as a screen says it: an order's by `shownStatusOf`. */
const readOf = (flow: FlowConfig, kind: string, record: FlowRecord) =>
  kind === 'order' ? shownStatusOf(flow, record) : statusOf(FLOW_KINDS, flow, kind, record);

/** The buttons of a kind that a person presses to bring a record to a stage from another stage: the presses of credo's that land on that stage's own step. None for a stage no press lands on (a first stage, or one only a rule reaches). */
export const pressesLanding = (kinds: FlowKinds, kind: string, stage: string): string[] =>
  Object.entries(kinds[kind].buttons)
    .filter(([, one]) => !one.rule && one.to === stage && one.from.some((from) => from !== stage))
    .map(([button]) => button);

/** The buttons of a kind that a rule presses and a person presses too, which land on a stage: their word is the stage's act, so the editor asks for it there. */
export const actedLanding = (kinds: FlowKinds, kind: string, stage: string): string[] =>
  Object.entries(kinds[kind].buttons)
    .filter(([, one]) => one.acts === true && one.to === stage)
    .map(([button]) => button);

/** The act the company named for the button that brings a record to a status of a kind, in a language; none where it named none. */
export function statusAct(
  flow: FlowConfig,
  kind: string,
  status: string,
  language: Language,
): string | undefined {
  return flow.kinds[kind]?.statuses.find(({ key }) => key === status)?.act?.[language];
}

/** The colour of the button that brings a record to a status of a kind: the status's own colour, as its badge is drawn (one name drives the badge and both buttons); the stored `actColour` no longer changes the look. */
export function statusActColour(
  flow: FlowConfig,
  kind: string,
  status: string,
): FlowColour | undefined {
  return statusColour(flow, kind, status);
}

/** The colour the company gave a status of a kind, else credo's own for a stage's own status (`STAGE_LOOKS`), else none. */
export function statusColour(
  flow: FlowConfig,
  kind: string,
  status: string,
): FlowColour | undefined {
  return (
    lookOf(flow, kind, status)?.colour ??
    (Object.hasOwn(STAGE_LOOKS, status) ? STAGE_LOOKS[status].colour : undefined)
  );
}

/** The company's colour for where a record stands, or none. A status the company removed reads as its stage's own. */
export function statusColourOf(
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
): FlowColour | undefined {
  return statusColour(flow, kind, readOf(flow, kind, record));
}

/** The icon the company gave a status of a kind, else credo's own for a stage's own status (`STAGE_LOOKS`), else none. */
export function statusIcon(flow: FlowConfig, kind: string, status: string): FlowIcon | undefined {
  return (
    lookOf(flow, kind, status)?.icon ??
    (Object.hasOwn(STAGE_LOOKS, status) ? STAGE_LOOKS[status].icon : undefined)
  );
}

/** The company's icon for where a record stands, or none. A status the company removed reads as its stage's own,  */
export function statusIconOf(
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
): FlowIcon | undefined {
  return statusIcon(flow, kind, readOf(flow, kind, record));
}

/** The company's word for where a record stands, or none (today's word stays). A status the company
 * removed reads as its stage's own, as the engine reads it. */
export function statusWordOf(
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
  language: Language,
): string | undefined {
  return statusWord(flow, kind, readOf(flow, kind, record), language);
}

/** Whether this person may move this record inside its stage, to the status `to`: a delivery is moved by
 * its own driver; else the step's list says who (`presses`), and a step with none asks whoever may edit
 * orders, or deliveries. With no status named, the right alone is asked. */
export function mayMove(
  kind: string,
  record: FlowRecord,
  who: FlowWho,
  presses?: Presses,
  to?: string,
): boolean {
  if (kind === 'request') {
    const driver = (record.driver as { id?: string } | undefined)?.id;
    if (who.employeeId != null && who.employeeId === driver) return true;
  }
  const press = { press: 'move', kind: kind as 'order' | 'request', to: to ?? '' } as const;
  return mayStep(listAsked(presses, press, `${kind}/${to}`), who, press);
}

/** The statuses this person may move the record to from where it stands, by the company's map: none
 * where the company set no move, or the person may not move it. `word` is the company's, if any; `act` is the
 * act the company named for the button that brings a record there, if any: none for a stage's own status that one
 * of credo's presses lands on (the order's "confirmed": a way back to it is no confirm), whatever the company named; `actColour` and `icon` are the status's own, as its badge draws them, pressed or not.
 * `presses` are the company's lists, where it limits who presses a step. */
export function movesFrom(
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
  who: FlowWho,
  language: Language,
  presses?: Presses,
): {
  key: string;
  word: string | undefined;
  act: string | undefined;
  actColour: FlowColour | undefined;
  icon: FlowIcon | undefined;
}[] {
  const from = statusOf(FLOW_KINDS, flow, kind, record);
  // the path's order: the stage's own first, then the config's list (a way written in another order does not reorder the buttons)
  const listed = (flow.kinds[kind]?.statuses ?? []).map(({ key }) => key);
  const own = (key: string) => Object.hasOwn((FLOW_KINDS as FlowKinds)[kind].stands, key);
  const rank = (key: string) => (own(key) ? 0 : listed.indexOf(key) + 1);
  const pressed = (key: string) => own(key) && pressesLanding(FLOW_KINDS, kind, key).length > 0;
  // the give and the note's presses move an order into and out of the given status, never a person's move
  const given = kind === 'order' ? flow.kinds['order']?.given : undefined;
  return (
    (flow.kinds[kind]?.moves ?? [])
      .filter(([one, other]) => one === from && one !== given && other !== given)
      .map(([, to]) => to)
      .filter((to) => mayMove(kind, record, who, presses, to))
      // an order's move passes no step that is kept from them; a note's passes none
      .filter(
        (to) =>
          kind !== 'order' ||
          mayPass(presses, flow, who, { press: 'move', kind: 'order', to }, record),
      )
      .sort((one, other) => rank(one) - rank(other))
      .map((to) => ({
        key: to,
        word: statusWord(flow, kind, to, language),
        act: pressed(to) ? undefined : statusAct(flow, kind, to, language),
        actColour: statusActColour(flow, kind, to),
        icon: statusIcon(flow, kind, to),
      }))
  );
}
