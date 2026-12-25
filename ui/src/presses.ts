import {
  DEFAULT_FLOW,
  type FlowConfig,
  type FlowRecord,
  type Language,
  limitsPresses,
  mayPress,
  movesFrom,
  namedBy,
  type Order,
  type Press,
  type PressList,
  stepsAsked,
  stepsPassed,
} from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { type CopyData, useCopy } from './copies';
import { nextMoveFor } from './flow';
import type { PageProps } from './page';
import { mineOf, movesFor, pressWho, useStaff } from './sees';

type Staff = NonNullable<CopyData['staff']>;

/** Anybody who may press everything, for the order's next press whoever reads it. */
const ANYBODY = { root: true, permissions: {} };

/** The press an order waits on, as its page's main button has it: a draft's confirm, a confirmed order's next
 * step where the company confirms first or it went with a carrier, else its give or the carrier's delivery.
 * None for a finished order, or while its delivery is out, which is the driver's. */
export function nextPress(
  flow: FlowConfig,
  order: FlowRecord & Pick<Order, 'request' | 'outside'>,
): Press | null {
  const confirmFirst = flow.kinds['order']?.confirmFirst === true;
  if (order.state === 'draft') return { press: 'confirm', given: !confirmFirst };
  if (order.state !== 'confirmed' || order.request !== null) return null;
  const outside = order.outside !== undefined;
  if (confirmFirst || outside) {
    const moves = movesFrom(flow, 'order', order, ANYBODY, 'vi');
    const next = nextMoveFor(flow, 'order', order, moves);
    if (next) return { press: 'move', kind: 'order', to: next.key };
  }
  return outside ? { press: 'outsideDone' } : { press: 'send' };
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
  const flow = fields.data?.flow ?? DEFAULT_FLOW;
  const held = fields.data?.presses;
  const on = limitsPresses(held);
  const presses = on ? held : undefined;
  const staff = useStaff(page, { enabled: on });
  const { data } = staff;
  const { user } = page;
  const who = pressWho(user, mineOf(data?.people ?? [], user)?.employee.department?.id);
  const may = (press: Press, order?: FlowRecord) => mayPress(presses, flow, who, press, order);

  /** The lists of the steps the order's next press asks and passes, where they have one. */
  const listed = (order: Order) => {
    const press = presses && nextPress(flow, order);
    if (!press) return [];
    return [...stepsAsked(flow, press), ...stepsPassed(flow, press, order)].flatMap((step) => {
      const list = presses[step];
      return list ? [{ press, list }] : [];
    });
  };
  /** Whether a list names the reader: the owner stands for one that names nobody left. */
  const names = (list: PressList) =>
    namedBy(list, who) || (who.root && data !== null && named(list, data).length === 0);

  return {
    on,
    may,
    moves: (kind: 'order' | 'request', record: FlowRecord, language: Language) =>
      movesFor(user, flow, kind, record, language, { presses, department: who.department }),
    /** Whether the order's next press names the reader; null where no step it asks has a list. */
    nextNames: (order: Order) => {
      const steps = listed(order);
      if (steps.length === 0) return null;
      return may(steps[0].press, order) && steps.every(({ list }) => names(list));
    },
    /** Whether any list names the reader: there may be orders that wait on them. */
    namedSomewhere: Object.values(presses ?? {}).some(names),
    /** "Đến lượt: …", where the order's next press has a list the reader is not let by; null else. */
    turnOf: (order: Order) => {
      const barred = listed(order).find(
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
