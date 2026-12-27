import {
  addDays,
  arrangeRoundRequestSchema,
  type DeliveryRequest,
  handedRound,
  mayArrange,
  orderRoundRequestSchema,
  pressedRound,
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

/** One driver's day as a press leaves it, and as it stood. */
type Written = { driver: string; before: RoundDay | undefined; after: RoundDay };

const badRequest = (details: string) => new HttpError(400, 'Bad request', { details });
const moved = () => new HttpError(409, 'Conflict');

/** The drivers' stored orders: their copy, the same for everybody of the company, a day arranged by the press and one
 * driver's day put in an order by hand. Each writes the one list once, whatever the drivers. */
export function registerRoundRoutes(
  app: FastifyInstance,
  { now, dateNow }: Pick<Deps, 'now'> & { dateNow: () => number },
) {
  registerListCopy(app, 'rounds', () => ROUND_LIST);

  /** The first day a write takes, and the first it keeps: the server's date is a day off a device's either way. */
  const yesterday = () => addDays(serverDay(dateNow()), -1);

  /** What both writes look at before they write: the person may, the day is not past, the company has its shop's
   * place, who presses, and the day's notes. */
  async function look(request: FastifyRequest, driver?: string) {
    const who = whoOf(request);
    if (!mayArrange(who, who.employeeId, driver)) throw forbidden();
    const day = dayOf(request);
    if (day < yesterday()) throw badRequest('a day before yesterday');
    const { storage } = request;
    const shop = (await readSettings(storage))?.part('config')?.record.shopPlace;
    if (!shop) throw badRequest('the shop’s place is not set');
    const { id, name } = await actorOf(request);
    const notes = await deliveriesFor(storage, day, latestMadeDay(dateNow()));
    return { day, shop, by: { id, name }, notes };
  }

  /** The stored list changed for the drivers `of` gives an order, in one write; their days before yesterday go. Each is
   * handed every note of its driver's day and the order held. The entry says each order written, and there is none where
   * every order stood already. */
  async function write(
    request: FastifyRequest,
    { day, by, notes }: { day: string; by: RoundDay['by']; notes: DeliveryRequest[] },
    drivers: readonly string[],
    of: (mine: DeliveryRequest[], held: RoundDay | undefined) => RoundWrite,
  ) {
    const entry = entryOf(request);
    const at = now();
    const { answer } = await change(request, ROUND_LIST, (list) => {
      const written: Written[] = [];
      const put = drivers.flatMap((driver) => {
        const days = list.records.find(({ record }) => record.id === driver)?.record.days ?? [];
        const before = days.find((one) => one.day === day);
        const wrote = of(
          notes.filter((one) => one.driver.id === driver),
          before,
        );
        if (wrote === 'moved') throw moved();
        if (!wrote) return [];
        const after = { day, ...wrote, by, at };
        written.push({ driver, before, after });
        return [{ id: driver, days: withRoundDay(days, after, yesterday()) }];
      });
      return { put, answer: written };
    });
    if (answer.length === 0) request.audit = [];
    else {
      const rounds = (which: 'before' | 'after') => ({
        day,
        rounds: answer.map((one) => ({ driver: one.driver, order: one[which] })),
      });
      entry.saved(rounds('before'), rounds('after'));
    }
    return {};
  }

  app.post(
    roundRoutes.arrange(':day'),
    guarded(right('deliveries.canArrange'), { audit: 'delivery.arrange', target: ':day' }),
    async (request) => {
      const body = parse(arrangeRoundRequestSchema, request.body);
      const found = await look(request, body.driver);
      const drivers = body.driver
        ? [body.driver]
        : [...new Set(found.notes.map((one) => one.driver.id))];
      return await write(request, found, drivers, (mine, held) =>
        pressedRound(mine, found.shop, held, body.over),
      );
    },
  );

  app.post(
    roundRoutes.order(':day'),
    guarded(right('deliveries.canArrange'), { audit: 'delivery.order', target: ':day' }),
    async (request) => {
      const body = parse(orderRoundRequestSchema, request.body);
      const found = await look(request, body.driver);
      return await write(request, found, [body.driver], (mine, held) =>
        handedRound(mine, found.shop, held, body.stops, body.seen),
      );
    },
  );
}
