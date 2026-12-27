import {
  addDays,
  type DeliveryRequest,
  handedRound,
  mayArrange,
  orderRoundRequestSchema,
  roundRoutes,
  type RoundDay,
  type RoundWrite,
  serverDay,
  withRoundDay,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { entryOf, guarded, right, whoOf } from '../guard';
import { forbidden, HttpError, parse } from '../errors';
import { actorOf } from '../records/actor';
import { deliveriesFor, latestMadeDay } from '../records/deliveries';
import { ROUND_LIST } from '../records/rounds';
import { readSettings } from '../records/settings';
import { change } from '../records/whole';
import { registerListCopy } from './copies';
import { dayOf, type Deps } from './request';

const badRequest = (details: string) => new HttpError(400, 'Bad request', { details });
const moved = () => new HttpError(409, 'Conflict');

/** The drivers' stored orders: their copy, the same for everybody of the company, and one driver's day put in an order,
 * which writes the one list once. */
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
}
