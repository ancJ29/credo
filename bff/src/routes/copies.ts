import {
  COPIES_ROUTE,
  type CopiesReply,
  copiesRequestSchema,
  type CopyName,
  copyPartsOf,
  orderFieldsSentTo,
  partSent,
  copyQuerySchema,
  copyRoute,
  copySentTo,
  PAGE_FORMS_HEADER,
  personalSentTo,
  priceSightOf,
  sentInPart,
  WITHHELD_DATA,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { parse } from '../errors';
import { anyPerson, guarded, whoOf } from '../guard';
import { movedOf, toldVersion } from '../records/copies';
import { readWhole, versionOfList, type Whole, type WholeList } from '../records/whole';
import { userViewOf } from './request';

/** Why a copy asks no right of its caller. */
const COPY_FOR_ALL =
  'a list holds the same records for everybody of its company, what a right keeps from a person taken off each (prices, personal items) on the way out, and the app draws the rest; a copy a right keeps from a person (`COPY_RIGHTS`) is read to them as empty, or their own part of it, never refused';

/**
 * One copy route, as every kind has it: the call is signed in, a version that is no version is a
 * 400, and a version the browser holds that is the one the records stand at now is answered "no
 * change" without the data being read. No right is asked: a list holds the same records for everybody of its
 * company, what a right keeps from a person is taken off on the way out, and the app draws the rest; a copy that a right keeps from the person is answered as an empty list, or their own part of it. `answer` works out the version first, from the
 * store's tags, and hands back what reads the data once it is wanted.
 */
export function registerCopy<Data>(
  app: FastifyInstance,
  name: CopyName,
  answer: (request: FastifyRequest) => Promise<{ version: string; data: () => Promise<Data> }>,
) {
  app.get(copyRoute(name), guarded(anyPerson(COPY_FOR_ALL)), async (request) => {
    const { version: held } = parse(copyQuerySchema, request.query);
    const now = await answer(request);
    if (held === now.version) return { changed: false, version: now.version };
    return { changed: true, version: now.version, data: await now.data() };
  });
}

/** The copy of a list kept whole: the list as it is stored, at its record's tag; to a person it is not sent to
 * (`COPY_RIGHTS`: the stock's goes with the right to see products, the customers' with the right to see them or to
 * see or change orders, a day's orders with the right to see orders) the list read as empty, or, of a day's deliveries
 * (the right to see notes or orders) or closed days (the right to see notes), the person's own (`partSent`), under a version that says so, so a right given or taken away brings the list at the next ask. A list that holds money
 * (`priced`) is told, to a person who is not sent every price, by a version that names their sight, so
 * a right given or taken away brings the whole list at the next ask; its prices are taken off on the way out. */
export function registerListCopy<R extends { id: string }>(
  app: FastifyInstance,
  name: CopyName,
  listOf: (request: FastifyRequest) => WholeList<R>,
  { priced = false }: { priced?: boolean } = {},
) {
  registerCopy<Whole<R>>(app, name, async (request) => {
    const list = listOf(request);
    const tag = await versionOfList(request.storage, list);
    const who = whoOf(request);
    const { version, withheld } = toldVersion(tag, {
      priced,
      sight: priceSightOf(who),
      sent: copySentTo(name, who),
      // the day's name as it is registered, `orders/:day`, names its kind as any day's does
      ordered: copyPartsOf(name).kind === 'orders',
      fieldsSent: orderFieldsSentTo(who),
    });
    const read = async () => await readWhole(request.storage, list, tag);
    if (!withheld) return { version, data: read };
    // a list of which no part is sent is not read
    const part = async () =>
      partSent(name, sentInPart(name) ? await read() : WITHHELD_DATA, {
        person: who.employeeId,
      });
    return { version, data: part };
  });
}

/**
 * The copies a device wants, in one call: each named with the version it holds, and answered with those
 * that moved, whole, and with who is asking, which the sign-in's own reads have worked out. A page that
 * opens asks for what it draws, and the app each minute for all it holds: no person makes that one, so it
 * says that the session is not to be made longer, and a page left open ends at the session's time.
 * It costs the sign-in's reads, one call for every tag, and a read of each list that moved and is not held
 * here. A list that cannot be read is named in the answer and in the log, and the others are sent. No right
 * is asked, as on {@link registerCopy}.
 */
export function registerCopies(app: FastifyInstance, { build }: { build: string }) {
  app.post(
    COPIES_ROUTE,
    guarded(
      // The person is asked after the body is read: of a body nobody has signed in for yet, only whether
      // it names `renew` is looked at, which says how the session is read, and only a body without it is
      // a person's read. What it holds is checked after.
      anyPerson(COPY_FOR_ALL, {
        renews: (body) => ((body ?? {}) as { renew?: unknown }).renew === undefined,
      }),
      { exempt: 'a read of the copies a device keeps changes no client’s data' },
    ),
    async (request): Promise<CopiesReply> => {
      const who = whoOf(request);
      const { held } = parse(copiesRequestSchema, request.body);
      const { faults, ...found } = await movedOf(
        request.storage,
        held,
        build,
        who.setup,
        priceSightOf(who),
        (name) => copySentTo(name, who),
        personalSentTo(who),
        who,
        orderFieldsSentTo(who),
      );
      for (const [copy, error] of faults) {
        request.log.error({ err: error, copy }, 'a copy could not be read');
      }
      return {
        ...found,
        failed: [...faults.keys()],
        user: userViewOf(who),
        // Only to a page that sent its forms: the pages from before them refuse a field more.
        ...(request.headers[PAGE_FORMS_HEADER] === undefined ? {} : { build }),
      };
    },
  );
}
