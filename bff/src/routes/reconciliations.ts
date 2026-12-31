import {
  byHandOf,
  CLOSED_DAY_KIND,
  closeDayRequestSchema,
  dayCopy,
  type DeliveryRequest,
  driverDay,
  type FlowMoved,
  gapOf,
  idSchema,
  madeOn,
  type Order,
  type Reconciliation,
  RECONCILE_OFF,
  reconciliationRoutes,
  sameIds,
  stamped,
  WRITES_PER_CALL,
  withClosePayments,
  reconcileOn,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { conflict, HttpError, parse } from '../errors';
import type { Entry } from '../audit';
import { entryOf, guarded, right, whoOf } from '../guard';
import { newId } from '../ids';
import { byItself } from '../records/asked';
import { closedDayOf, closedDaysOf } from '../records/closed-days';
import { readSettingOn } from '../records/config';
import { deliveriesFor, deliveriesOf, latestMadeDay, waitingToCancel } from '../records/deliveries';
import { readFlow } from '../records/flow';
import { type Actor, actorOf } from '../records/actor';
import { flowAct, madeDayBatches, stampOf } from '../records/flow-act';
import { orderDaysOf, ordersOf } from '../records/orders';
import { change, changeAll, part, readWhole } from '../records/whole';
import { registerListCopy } from './copies';
import { dayOf, type Deps, paramsOf } from './request';

const notFound = () => new HttpError(404, 'Not found');

/** One entry beside the close's own, as the entry takes it. */
type Beside = Parameters<Entry['beside']>[0][number];

const statesOf = (cancelled: DeliveryRequest[], state: string) =>
  cancelled.map(({ id }) => ({ id, state }));

/** The entries beside the close's own for the cancels made so far: one for each request cancelled, as a cancel by hand
 * writes it, marked as the close's, so that the order's history finds it where it already looks. */
function cancelBesides(
  first: DeliveryRequest[],
  cancelled: DeliveryRequest[],
  moved: FlowMoved[],
): Beside[] {
  return cancelled.map((next) => {
    const freed = moved.filter(({ kind, id }) => kind === 'order' && id === next.order.id);
    return {
      id: next.id,
      action: 'delivery.cancel' as const,
      before: first.find(({ id }) => id === next.id),
      after: next,
      extra: { byClose: true, ...(freed.length > 0 ? { moved: freed, passed: [] } : {}) },
    };
  });
}

/** The entries over the cancels made so far: the close's own, and beside it one for each request cancelled and, once the
 * cash is recorded, one for each payment it recorded (`order.payment` on its order, marked as the close's). Said after each
 * batch of cancels, they go with the cancels whatever comes after (a batch that fails, a close refused at the second look);
 * what is said again replaces what was said before, never twice. */
function enterCancels(
  entry: Entry,
  first: DeliveryRequest[],
  cancelled: DeliveryRequest[],
  moved: FlowMoved[],
  passed: string[],
  paid: Beside[] = [],
) {
  entry.saved(
    { cancelled: statesOf(cancelled, 'waiting') },
    { cancelled: statesOf(cancelled, 'cancelled') },
  );
  entry.flowed({ moved, passed });
  entry.beside([...cancelBesides(first, cancelled, moved), ...paid]);
}

/** What was taken by hand against each of these notes' orders, read now: a close compares it as it records the cash, so
 * that no payment taken since the count, which lowered a note the sum was made from, is recorded over. */
async function byHandBy(storage: Parameters<typeof readWhole>[0], notes: DeliveryRequest[]) {
  const sums = new Map<string, number>();
  for (const orderDay of new Set(notes.map(({ order }) => order.day))) {
    const { records } = await readWhole(storage, ordersOf(orderDay));
    for (const { record } of records) sums.set(record.id, byHandOf(record));
  }
  return sums;
}

/** The cash of the delivered notes recorded as payments on their orders, each note once: the order lists of the notes'
 * orders are written in batches of `WRITES_PER_CALL` lists, and an order already holding a payment from a note (cancelled or
 * not) is skipped, so a close cut half way and pressed again records each once. Where `unmoved` is given, an order whose
 * sum taken by hand is not the one it names refuses the write (`moved`). Answers the entries it makes, one for
 * each order that took a payment. */
async function recordCash(
  request: Parameters<typeof changeAll>[0],
  notes: DeliveryRequest[],
  day: string,
  closer: Actor,
  at: number,
  unmoved?: { sums: Map<string, number>; moved: () => HttpError },
): Promise<Beside[]> {
  const days = [...new Set(notes.map(({ order }) => order.day))];
  const entries: Beside[] = [];
  for (let from = 0; from < days.length; from += WRITES_PER_CALL) {
    const done = await changeAll(
      request,
      days.slice(from, from + WRITES_PER_CALL).map((orderDay) =>
        part(ordersOf(orderDay), (list) => {
          const put: Order[] = [];
          const made: { id: string; before: Order; after: Order }[] = [];
          const ids = new Set(
            notes.filter(({ order }) => order.day === orderDay).map(({ order }) => order.id),
          );
          for (const { record } of list.records) {
            if (!ids.has(record.id)) continue;
            if (unmoved && byHandOf(record) !== unmoved.sums.get(record.id)) {
              throw unmoved.moved();
            }
            const mine = notes.filter(({ order }) => order.id === record.id);
            const after = withClosePayments(record, mine, day, closer, at, newId);
            if (after === record) continue;
            put.push(after);
            made.push({ id: record.id, before: record, after });
          }
          return { put, answer: made };
        }),
      ),
    );
    entries.push(
      ...done.flatMap(({ answer }) =>
        answer.map(({ id, before, after }) => ({
          id,
          action: 'order.payment' as const,
          before,
          after,
          extra: { byClose: true },
        })),
      ),
    );
  }
  return entries;
}

/** The drivers' days closed. A day is closed once per driver, in three steps, because its count is read
 * after the cancels have landed (the cancels are one write of every list, the close another). The page names the requests it
 * showed, and the day is looked at first: one closed already over the same requests and cash is the close
 * pressed again after its answer was lost, and is answered as it stands; any other is a 409, as is a day
 * whose delivered requests are not those named or which holds a waiting one the page did not name.
 * 1. Cancel the driver's waiting requests and free their orders, one write of every list, each request
 *    only if it still waits for this day and driver. 2. Count: the day is read again, after the cancels, and the sum is made from that read alone:
 *    the delivered requests must still be those named and none may wait, else 409 with the new figures
 *    (a cancelled or delivered request never changes again, so the sum then moves only with a payment taken by hand:
 *    the sum the page drew (`shown`) and the orders' sums taken by hand, read before the count, refuse with a 409 a
 *    close a payment moved). Record: what each delivered note has to collect (`toCollectOf`) is recorded as a cash
 *    payment on its order (a note whose payment the order holds, or with nothing left, records none).
 *    3. Close: the closed day is written last and once, in its own record. A stop after step 1 or the record leaves the day
 *    open, the waiting requests cancelled and their orders able to be sent again, and pressing again closes it, recording
 *    what is missing. */
export function registerReconciliationRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  registerListCopy(app, dayCopy('closed-days', ':day'), (request) => closedDaysOf(dayOf(request)), {
    priced: true,
  });

  app.post(
    reconciliationRoutes.close(':day', ':driverId'),
    guarded(right('deliveries.canEdit'), { audit: 'reconciliation.close', target: ':driverId' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(closeDayRequestSchema, request.body);
      const day = dayOf(request);
      const { driverId } = paramsOf(request);
      if (!idSchema.safeParse(driverId).success) throw notFound();
      const { storage } = request;
      // A company that turned reconciling off closes no day: nothing is read or written.
      if (!(await readSettingOn(storage, reconcileOn)))
        throw new HttpError(400, 'Bad request', { details: RECONCILE_OFF });
      // The closer is read before the write: a person whose record has gone since the sign-in closes nothing.
      const closer = await actorOf(request);
      /** What the day holds for the driver, as a 409 shows it to the page. */
      const figuresOf = (requests: DeliveryRequest[]) => {
        const figures = driverDay(requests, driverId);
        return {
          figures,
          shown: {
            delivered: figures.delivered.map(({ id }) => id),
            waiting: figures.waiting.map(({ id }) => id),
          },
        };
      };
      /** A closed day that stands: the same cash over the same requests is answered as it stands. */
      const standing = (already: Reconciliation) =>
        already.handedIn === body.handedIn &&
        sameIds(
          body.delivered,
          already.requests.map(({ id }) => id),
        );

      // Look.
      const first = await deliveriesFor(storage, day, latestMadeDay(dateNow()));
      const driver = first.find((one) => one.driver.id === driverId)?.driver;
      if (!driver) throw notFound();
      const seen = figuresOf(first);
      const already = (await closedDayOf(storage, day, driverId)) ?? null;
      if (already && standing(already)) {
        // Pressed again: the cash of the notes it covers that no payment holds yet is recorded now, as the close did,
        // from the closed day's own figures, never today's notes.
        const paid = await recordCash(
          request,
          seen.figures.delivered
            .filter(({ id }) => already.requests.some((one) => one.id === id))
            .map((note) => {
              const { total, collect } = already.requests.find((one) => one.id === note.id)!;
              return { ...note, total, collect };
            }),
          day,
          already.closedBy,
          already.closedAt,
        );
        if (paid.length === 0) {
          request.audit = []; // nothing was written
        } else {
          entry.saved(null, already);
          entry.beside(paid);
        }
        return already;
      }
      // A day closed otherwise, another set of delivered requests than the page showed, or a waiting one it
      // did not name, or another sum than it drew, closes nothing.
      const named = new Set(body.waiting);
      /** Whether the sum the page drew is not the day's: a payment landed since. A page of before sends none. */
      const redrawn = (toCollect: number) => body.shown !== undefined && body.shown !== toCollect;
      if (
        already ||
        !sameIds(body.delivered, seen.shown.delivered) ||
        seen.shown.waiting.some((id) => !named.has(id)) ||
        redrawn(seen.figures.toCollect)
      ) {
        throw conflict({ ...seen.shown, reconciliation: already });
      }
      // The cash is asked of a day with money to collect and refused for one with none: the page drew a cash box or it did not.
      if ((body.handedIn === undefined) === seen.figures.collects) {
        throw new HttpError(400, 'Bad request', {
          details: seen.figures.collects
            ? 'the cash of a day with money to collect'
            : 'no cash for a day with none to collect',
        });
      }
      if (seen.figures.tooLarge) {
        throw new HttpError(400, 'Bad request', {
          details: 'a day that adds up to the most or less',
        });
      }

      // 1. Cancel, the waiting requests the look found, and free their orders, in writes that fit one call of
      // the store each, a batch of made-days at a time ({@link madeDayBatches}): the page named them all (or the
      // look refused), so no made-day is visited for a request that was not shown waiting. Where a batch fails
      // the days before it stay cancelled, the day stays open, and pressing again closes it.
      const cancelled: DeliveryRequest[] = [];
      const moved: FlowMoved[] = [];
      const passed: string[] = [];
      const shown = first.filter(({ id }) => seen.shown.waiting.includes(id));
      const days = [...new Set(shown.map(({ id }) => madeOn(id) as string))].map((madeDay) => ({
        madeDay,
        orderDays: orderDaysOf(shown.filter(({ id }) => madeOn(id) === madeDay)),
      }));
      for (const madeDays of madeDayBatches(days)) {
        const batch: DeliveryRequest[] = [];
        const batchShown = shown.filter(({ id }) => madeDays.includes(madeOn(id) as string));
        const act = flowAct(
          await readFlow(request.storage),
          [
            ...madeDays.map((madeDay) => ({ kind: 'request' as const, of: deliveriesOf(madeDay) })),
            ...orderDaysOf(batchShown).map((orderDay) => ({
              kind: 'order' as const,
              of: ordersOf(orderDay),
            })),
          ],
          (lookup) => {
            batch.length = 0;
            for (const madeDay of madeDays) {
              batch.push(
                ...waitingToCancel(
                  lookup(deliveriesOf(madeDay)),
                  day,
                  driverId,
                  seen.shown.waiting,
                ),
              );
            }
            return batch.map((next) => ({
              kind: 'request',
              id: next.id,
              button: 'cancel',
              next,
            }));
          },
          stampOf(whoOf(request), now(), dateNow()),
          byItself(),
        );
        await changeAll(request, act.parts, act.fresh);
        cancelled.push(...batch);
        moved.push(...act.flowed().moved);
        passed.push(...act.flowed().passed);
        // The entries over the cancels so far, after each batch: a batch that fails leaves the ones before it
        // entered (the audit hook sends the declared entry on an error reply too), and what is said again
        // replaces what was said before, never twice.
        if (cancelled.length > 0) enterCancels(entry, first, cancelled, moved, passed);
      }
      // 2. Count, from a read made after the cancels; what was taken by hand is read before it.
      const sums = await byHandBy(storage, seen.figures.delivered);
      const read = await deliveriesFor(storage, day, latestMadeDay(dateNow()));
      const counted = figuresOf(read);
      const movedSince = () => conflict({ ...counted.shown, reconciliation: null });
      if (
        !sameIds(body.delivered, counted.shown.delivered) ||
        counted.shown.waiting.length > 0 ||
        redrawn(counted.figures.toCollect)
      ) {
        throw movedSince();
      }

      // Record the cash: what each delivered note has to collect as a payment on its order, before the closed day is written, so a
      // stop here leaves the day open and pressing again records what is missing.
      const paid = await recordCash(request, counted.figures.delivered, day, closer, now(), {
        sums,
        moved: movedSince,
      });
      if (paid.length > 0) enterCancels(entry, first, cancelled, moved, passed, paid);

      // 3. Close: written last and once; a close that landed meanwhile stands.
      const cash =
        body.handedIn === undefined
          ? {}
          : {
              toCollect: counted.figures.toCollect,
              handedIn: body.handedIn,
              difference: gapOf(counted.figures.toCollect, body.handedIn),
            };
      const closed: Reconciliation = stamped(CLOSED_DAY_KIND, {
        id: driverId,
        day,
        driver,
        requests: counted.figures.delivered.map(({ id, number, total, collect }) => ({
          id,
          number,
          total,
          collect,
        })),
        // every note a close cancelled for this driver's day, a press that stopped before it closed included
        cancelled: read
          .filter((one) => one.driver.id === driverId && one.byClose)
          .map(({ id }) => id),
        ...cash,
        closedBy: closer,
        closedAt: now(),
      });
      const written = await change(request, closedDaysOf(day), ({ records }) => {
        const other = records.find(({ record }) => record.id === driverId)?.record;
        if (!other) return { put: [closed], answer: closed };
        if (standing(other)) return { answer: other };
        throw conflict({ ...counted.shown, reconciliation: other });
      });
      if (written.put.length > 0) {
        // The cancelled waiting requests ride in the memo, each with its state before and after: the
        // close cancels them and frees their orders, and no other entry names them.
        entry.saved(
          { cancelled: statesOf(cancelled, 'waiting') },
          { ...written.answer, cancelled: statesOf(cancelled, 'cancelled') },
        );
      } else if (cancelled.length === 0 && paid.length === 0) {
        request.audit = []; // nothing was written
      }
      return written.answer;
    },
  );
}
