import {
  type ActedOrder,
  awaitsOutside,
  countReplaces,
  flowOfLine,
  givesNow,
  type FlowConfig,
  type FlowRecord,
  type Language,
  limitsPresses,
  mayGive,
  mayPress,
  movesFrom,
  namedBy,
  type OfferedAct,
  type Order,
  orderActs,
  type Press,
  type PressList,
  type Presses,
  type PressWho,
  stepsAsked,
  stepsPassed,
} from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { type CopyData, useCopy } from './copies';
import { nextMoveFor, useLine } from './flow';
import type { PageProps } from './page';
import { mineOf, movesFor, pressWho, useStaff } from './sees';

type Staff = NonNullable<CopyData['staff']>;

/** Anybody who may press everything, for the order's next press whoever reads it. */
const ANYBODY = { root: true, permissions: {} };

/** The presses an order waits on, the first of them that has a list being its turn: a draft's confirm; else the
 * next step by hand, then the give or the carrier's delivery, while no delivery of its own is out, which is the
 * driver's. */
export function pressesAwaited(
  flow: FlowConfig,
  order: FlowRecord & Pick<Order, 'request' | 'outside'>,
): Press[] {
  if (order.state === 'draft') return [{ press: 'confirm' }];
  if (order.state !== 'confirmed') return [];
  const awaited: Press[] = [];
  const moves = movesFrom(flow, 'order', order, ANYBODY, 'vi');
  const next = nextMoveFor(flow, 'order', order, moves);
  if (next) awaited.push({ press: 'move', kind: 'order', to: next.key });
  const one = order as typeof order & Pick<Order, 'state'>;
  if (mayGive(one) && givesNow(flow, one)) awaited.push({ press: 'send' });
  if (awaitsOutside(one)) awaited.push({ press: 'outsideDone' });
  return awaited;
}

/** The lists of the steps the order's next press asks and passes, where it has one. */
function listsAwaited(
  presses: Presses | undefined,
  flow: FlowConfig,
  order: Order,
): { press: Press; list: PressList }[] {
  if (!presses) return [];
  for (const press of pressesAwaited(flow, order)) {
    const lists = [...stepsAsked(flow, press), ...stepsPassed(flow, press, order)].flatMap(
      (step) => {
        const list = presses[step];
        return list ? [{ press, list }] : [];
      },
    );
    if (lists.length > 0) return lists;
  }
  return [];
}

/** Whether a list names the reader: the owner stands for one that names nobody left. */
const namesReader = (list: PressList, who: PressWho, staff: Staff | null) =>
  namedBy(list, who) || (who.root && staff !== null && named(list, staff).length === 0);

/** Whether the order's next press names the reader; null where no step it asks has a list. */
export function awaitsReader(
  presses: Presses | undefined,
  flow: FlowConfig,
  who: PressWho,
  staff: Staff | null,
  order: Order,
): boolean | null {
  const lists = listsAwaited(presses, flow, order);
  if (lists.length === 0) return null;
  return (
    mayPress(presses, flow, who, lists[0].press, order) &&
    lists.every(({ list }) => namesReader(list, who, staff))
  );
}

/** The departments and the working people a list names that the staff still holds, the people of a
 * department named said by it. A department counts only while a working person of it is not left out, and
 * a person left out is not named: left out wins. */
export function named(
  { departments, people: ids, without }: PressList,
  { setup, people }: Staff,
): string[] {
  const working = people
    .map(({ employee }) => employee)
    .filter(({ id, archived }) => !archived && !without.includes(id));
  const units = setup.departments.filter(
    ({ id }) => departments.includes(id) && working.some((one) => one.department?.id === id),
  );
  const own = working.filter(
    ({ id, department }) => ids.includes(id) && !units.some((unit) => unit.id === department?.id),
  );
  return [...units.map(({ name }) => name), ...own.map(shortOf)];
}

/** A person as a line of names says them. */
export const shortOf = ({ shortName, name }: { shortName?: string; name: string }) =>
  shortName ?? name;

/**
 * Who presses each step, as the page reads it: whether the company limits any (`on`; the staff's copy is read
 * only then, for the reader's department and the names), whether the reader may make a press (`may`, the
 * server's own question, today's right on a step with no list; with the order, the steps it passes too), the moves they are offered, and whose turn an
 * order is. `page` is the page as a step's save takes it: a refusal reads the lists and the staff again, so
 * that the button goes and the turn is said.
 */
export function usePresses(page: PageProps) {
  const { t } = useTranslation();
  const fields = useCopy('list-fields', page);
  const { line, read } = useLine(page);
  const flow = flowOfLine(line);
  const held = fields.data?.presses;
  const on = limitsPresses(held);
  const presses = on ? held : undefined;
  const staff = useStaff(page, { enabled: on });
  const { data } = staff;
  const { user } = page;
  const who = pressWho(user, mineOf(data?.people ?? [], user)?.employee.department?.id);
  // a note's cancel is the one press of a step that no act of an order and no move offers
  const may = (press: Press, order?: FlowRecord) =>
    (read || press.press !== 'cancelNote') && mayPress(presses, flow, who, press, order);

  const names = (list: PressList) => namesReader(list, who, data);

  return {
    on,
    may,
    /** The acts an order offers this person (`ORDER_ACTS`). */
    acts: (order: ActedOrder & FlowRecord) =>
      read ? orderActs(order, (press) => may(press, order), flow) : new Set<OfferedAct>(),
    /** The moves by hand offered; an order's that its count makes instead are left out. */
    moves: (kind: 'order' | 'request', record: FlowRecord, language: Language) =>
      movesFor(user, flow, kind, record, language, {
        presses,
        department: who.department,
      }).filter(
        ({ key }) => kind !== 'order' || !countReplaces(flow, record as unknown as Order, key),
      ),
    /** Whether the order's next press names the reader; null where no step it asks has a list. */
    nextNames: (order: Order) => awaitsReader(presses, flow, who, data, order),
    /** Whether any list names the reader: there may be orders that wait on them. */
    namedSomewhere: Object.values(presses ?? {}).some(names),
    /** "Đến lượt: …", where the order's next press has a list the reader is not let by; null else. */
    turnOf: (order: Order) => {
      const barred = listsAwaited(presses, flow, order).find(
        ({ press, list }) => !may(press, order) && !(who.root || namedBy(list, who)),
      );
      if (!barred || !data) return null;
      const said = named(barred.list, data);
      const two = said.slice(0, 2).join(', ');
      return t('orders.turnOf', {
        who:
          said.length === 0
            ? t('orders.turnOwner')
            : said.length > 2
              ? t('orders.turnMore', { names: two, count: said.length - 2 })
              : two,
      });
    },
    page: {
      ...page,
      onForbidden: () => {
        page.onForbidden?.();
        void fields.check();
        void staff.check();
      },
    } satisfies PageProps,
  };
}
