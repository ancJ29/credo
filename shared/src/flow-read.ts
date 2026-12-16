import type { Language } from './config';
import type { FlowConfig, FlowKinds, FlowRecord } from './flow-config';
import { statusOf } from './flow';
import { FLOW_KINDS } from './kinds';
import { can, type PermissionLayer } from './permissions';

/** Who moves a record: what the person holds, and their own id where they are a person. */
export type FlowWho = { root: boolean; permissions: PermissionLayer; employeeId?: string | null };

/** The company's word for a status of a kind, in a language; none where the company has not named it
 * (its stage's own status unlisted, or a key it no longer holds): the page then says today's word. */
export function statusWord(
  flow: FlowConfig,
  kind: string,
  status: string,
  language: Language,
): string | undefined {
  return flow.kinds[kind]?.statuses.find(({ key }) => key === status)?.word[language];
}

/** The company's word for where a record stands, or none (today's word stays). A status the company
 * removed reads as its stage's own, as the engine reads it. */
export function statusWordOf(
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
  language: Language,
): string | undefined {
  return statusWord(flow, kind, statusOf(FLOW_KINDS, flow, kind, record), language);
}

/** Whether this person may move this record inside its stage: whoever may edit an order moves it; a
 * delivery is moved by its own driver or whoever may edit deliveries. */
export function mayMove(kind: string, record: FlowRecord, who: FlowWho): boolean {
  if (kind === 'order') return can(who, 'orders.canEdit');
  const driver = (record.driver as { id?: string } | undefined)?.id;
  return (who.employeeId != null && who.employeeId === driver) || can(who, 'deliveries.canEdit');
}

/** The statuses this person may move the record to from where it stands, by the company's map: none
 * where the company set no move, or the person may not move it. `word` is the company's, if any. */
export function movesFrom(
  flow: FlowConfig,
  kind: string,
  record: FlowRecord,
  who: FlowWho,
  language: Language,
): { key: string; word: string | undefined }[] {
  if (!mayMove(kind, record, who)) return [];
  const from = statusOf(FLOW_KINDS, flow, kind, record);
  // the path's order: the stage's own first, then the config's list (a way written in another order does not reorder the buttons)
  const listed = (flow.kinds[kind]?.statuses ?? []).map(({ key }) => key);
  const own = (key: string) => Object.hasOwn((FLOW_KINDS as FlowKinds)[kind]?.stands ?? {}, key);
  const rank = (key: string) => (own(key) || !listed.includes(key) ? 0 : listed.indexOf(key) + 1);
  return (flow.kinds[kind]?.moves ?? [])
    .filter(([one]) => one === from)
    .map(([, to]) => to)
    .sort((one, other) => rank(one) - rank(other))
    .map((to) => ({ key: to, word: statusWord(flow, kind, to, language) }));
}
