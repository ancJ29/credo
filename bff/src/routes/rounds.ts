import {
  addDays,
  changeDayDriverRequestSchema,
  type DeliveryRequest,
  handedNote,
  handedRound,
  madeOn,
  mayArrange,
  orderRoundRequestSchema,
  roundRoutes,
  type RoundDay,
  type RoundWrite,
  serverDay,
  withRoundDay,
  WRITES_PER_CALL,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Change } from '../audit';
import { entryOf, guarded, right, step, whoOf } from '../guard';
import { forbidden, HttpError, parse } from '../errors';
import { actorOf } from '../records/actor';
import { deliveriesFor, deliveriesOf, latestMadeDay } from '../records/deliveries';
import { mustChangeDriver, newDriver } from '../records/drivers';
import { ROUND_LIST } from '../records/rounds';
import { readSettings } from '../records/settings';
import { change, changeAll, part } from '../records/whole';
import { registerListCopy } from './copies';
import { dayOf, type Deps } from './request';

const badRequest = (details: string) => new HttpError(400, 'Bad request', { details });
const moved = () => new HttpError(409, 'Conflict');

/** The drivers' stored orders: their copy, the same for everybody of the company, and one driver's day put in an order,
 * which writes the one list once. A driver's whole day given to another stands beside it: it writes the notes and no
 * stored order. */
export function registerRoundRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  registerListCopy(app, 'rounds', () => ROUND_LIST);

  /** The first day a write takes, and the first it keeps: the server's date is a day off a device's either way. */
  const yesterday = () => addDays(serverDay(dateNow()), -1);

  /** What the write looks at first: the person may, the day is not past, the company has its shop's place, who saves,
   * and the day's notes. */
  async function look(request: FastifyRequest) {
    if (!mayArrange(whoOf(request))) throw forbidden();
    const day = dayOf(request);
    if (day < yesterday()) throw badRequest('a day before yesterday');
    const { storage } = request;
    const shop = (await readSettings(storage))?.part('config')?.record.shopPlace;
    if (!shop) throw badRequest('the shop’s place is not set');
    const { id, name } = await actorOf(request);
    const notes = await deliveriesFor(storage, day, latestMadeDay(dateNow()));
    return { day, shop, by: { id, name }, notes };
  }

  /** The stored list changed for one driver where `of`, handed every note of their day and the order held, gives an
   * order, in one write; their days before yesterday go. The entry says the order written, and there is none where it
   * stood already. */
  async function write(
    request: FastifyRequest,
    { day, by, notes }: { day: string; by: RoundDay['by']; notes: DeliveryRequest[] },
    driver: string,
    of: (mine: DeliveryRequest[], held: RoundDay | undefined) => RoundWrite,
  ) {
    const entry = entryOf(request);
    const at = now();
    const { answer } = await change(request, ROUND_LIST, (list) => {
      const days = list.records.find(({ record }) => record.id === driver)?.record.days ?? [];
      const before = days.find((one) => one.day === day);
      const wrote = of(
        notes.filter((one) => one.driver.id === driver),
        before,
      );
      if (wrote === 'moved') throw moved();
      if (!wrote) return { put: [], answer: null };
      const after = { day, ...wrote, by, at };
      return {
        put: [{ id: driver, days: withRoundDay(days, after, yesterday()) }],
        answer: { before, after },
      };
    });
    if (!answer) request.audit = [];
    else {
      const rounds = (which: 'before' | 'after') => ({
        day,
        rounds: [{ driver, order: answer[which] }],
      });
      entry.saved(rounds('before'), rounds('after'));
    }
    return {};
  }

  app.post(
    roundRoutes.order(':day'),
    guarded(right('deliveries.canArrange'), { audit: 'delivery.order', target: ':day' }),
    async (request) => {
      const body = parse(orderRoundRequestSchema, request.body);
      const found = await look(request);
      return await write(request, found, body.driver, (mine, held) =>
        handedRound(mine, found.shop, held, body.stops, body.seen),
      );
    },
  );

  /** The notes the page named, each that still waits for that driver and day, given to another driver: the lists of
   * their made-days in writes of `WRITES_PER_CALL`, over whatever version they stand at, one entry a note. What
   * another act settled or moved meanwhile stays as that act left it and is left out of the answer. A named one
   * the new driver has already (this press again) is answered with them and not written. */
  app.post(
    roundRoutes.driver(':day'),
    guarded(step('orders.canEdit', 'orders.canView'), { audit: 'delivery.driver', target: ':day' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(changeDayDriverRequestSchema, request.body);
      const day = dayOf(request);
      await mustChangeDriver(request);
      const driver = await newDriver(request.storage, body.to, day);
      const named = new Set(body.notes);
      const madeDays = [...new Set(body.notes.map((id) => madeOn(id)!))];
      const moved: string[] = [];
      const changes: Change[] = [];
      for (let from = 0; from < madeDays.length; from += WRITES_PER_CALL) {
        const done = await changeAll(
          request,
          madeDays.slice(from, from + WRITES_PER_CALL).map((madeDay) =>
            part(deliveriesOf(madeDay), (list) => {
              const put: DeliveryRequest[] = [];
              const theirs: string[] = [];
              const made: Change[] = [];
              for (const { record } of list.records) {
                if (!named.has(record.id) || record.state !== 'waiting' || record.day !== day) {
                  continue;
                }
                if (record.driver.id === driver.id) theirs.push(record.id);
                else if (record.driver.id === body.driver) {
                  const after = handedNote(record, driver);
                  put.push(after);
                  made.push({ id: record.id, before: record, after });
                }
              }
              return { put, answer: { theirs, made } };
            }),
          ),
        );
        for (const { answer } of done) {
          changes.push(...answer.made);
          moved.push(...answer.theirs, ...answer.made.map(({ id }) => id));
        }
        // said after each write: one that fails leaves the ones before it entered
        if (changes.length > 0) entry.many(changes);
      }
      if (changes.length === 0) request.audit = [];
      return { moved };
    },
  );
}
