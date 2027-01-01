import {
  type DeliveryDoc,
  type DeliveryRequest,
  statusOf,
  FLOW_KINDS,
  type FlowConfig,
} from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from './api';
import { putDelivery, showDelivery } from './copies';
import { type PageProps, refusal } from './page';
import { carries } from './sees';

/** The notes ticked, and those the driver unticked by hand: a note waiting alone is not ticked again over that. */
type Marks = { on: ReadonlySet<string>; off: ReadonlySet<string> };

const idsOf = (kept: unknown) =>
  new Set(Array.isArray(kept) ? kept.filter((id) => typeof id === 'string') : []);

const flipped = (held: ReadonlySet<string>, id: string, on: boolean) => {
  const next = new Set(held);
  if (on) next.add(id);
  else next.delete(id);
  return next;
};

/**
 * The notes a driver ticks and takes with one press: one write a note, in the order given, each over the version held.
 * An answer that the note is on its way already is a success. A note that is refused, cancelled, changed or another's by
 * now is said by its number and the next goes on; no answer at all stops there, the rest still ticked. Where one note
 * alone waits as the list is first read whole, it is ticked already, unless the driver unticked it. The ticks are kept
 * with what the list keeps on the device.
 */
export function useTakeNotes(
  page: PageProps,
  {
    flow,
    docs,
    waiting,
    ready,
    reread,
  }: {
    flow: FlowConfig;
    docs: readonly DeliveryDoc[];
    /** The notes of the tab whose goods are still at the shop. */
    waiting: readonly DeliveryRequest[];
    /** Every day is read and the company's line is known. */
    ready: boolean;
    /** Reads the list again, after a refusal. */
    reread: () => unknown;
  },
) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [marks, setMarks] = useState<Marks>(() => {
    const kept = page.lists?.read('driverTicks');
    return { on: idsOf(kept?.['on']), off: idsOf(kept?.['off']) };
  });
  useEffect(() => {
    const none = marks.on.size + marks.off.size === 0;
    page.lists?.write('driverTicks', none ? {} : { on: [...marks.on], off: [...marks.off] });
  }, [page.lists, marks]);
  const [going, setGoing] = useState(false);
  const [problems, setProblems] = useState<readonly string[]>([]);
  /** What the last press came to: how many went, and whether nothing of it is still ticked. */
  const [last, setLast] = useState<{ went: number; done: boolean }>();
  // set as the list is first read whole, during that draw, so no later draw asks again
  const [seeded, setSeeded] = useState(false);
  if (ready && !seeded) {
    setSeeded(true);
    const [alone, ...more] = waiting;
    if (alone && more.length === 0 && !marks.off.has(alone.id)) {
      setMarks((held) => ({ ...held, on: flipped(held.on, alone.id, true) }));
    }
  }

  const tick = (id: string, on: boolean) =>
    setMarks((held) => ({ on: flipped(held.on, id, on), off: flipped(held.off, id, !on) }));

  /** The ticked of `drawn`, taken; answered with whether every one went. */
  async function take(drawn: readonly DeliveryRequest[]) {
    const chosen = drawn.filter(({ id }) => marks.on.has(id));
    const said: string[] = [];
    let went = 0;
    let unticked = 0;
    const untick = (id: string) => {
      unticked += 1;
      setMarks((held) => ({ ...held, on: flipped(held.on, id, false) }));
    };
    setGoing(true);
    setProblems([]);
    setLast(undefined);
    for (const [at, { id, number }] of chosen.entries()) {
      try {
        const version = docs.find(({ record }) => record.id === id)!.v;
        const result = await page.api.moveDeliveryStatus(id, { version, status: 'left' });
        if (result.kind === 'done') putDelivery(client, result.doc);
        else showDelivery(client, result.current);
        const theirs = (result.kind === 'done' ? result.doc : result.current).record;
        if (result.kind !== 'done' && theirs.state === 'cancelled') {
          said.push(t('myDeliveries.noteGone', { number }));
          untick(id);
          continue;
        }
        // an owner who delivers is answered "done" for a note another has taken meanwhile
        if (!carries(page.user, theirs)) {
          said.push(t('myDeliveries.noteOther', { number }));
          untick(id);
          continue;
        }
        const stands =
          theirs.state === 'waiting' && statusOf(FLOW_KINDS, flow, 'request', theirs) === 'left';
        if (result.kind !== 'done' && !stands) {
          said.push(t('myDeliveries.noteMoved', { number }));
          continue;
        }
        untick(id);
        went += 1;
      } catch (error) {
        const how = refusal(error, page);
        if (how === 'signedOut') break;
        if (!(error instanceof ApiError) || error.status === null) {
          const count = chosen.length - at;
          const words = count === 1 ? 'myDeliveries.notesUnsentOne' : 'myDeliveries.notesUnsent';
          said.push(t(words, { count }));
          break;
        }
        const forbidden = how === 'forbidden';
        said.push(
          t(forbidden ? 'myDeliveries.noteForbidden' : 'myDeliveries.noteFailed', { number }),
        );
        if (forbidden) untick(id);
        void reread();
      }
    }
    setProblems(said);
    setLast({ went, done: unticked === chosen.length });
    setGoing(false);
    return went === chosen.length;
  }

  return { ticked: marks.on, tick, going, problems, last, take };
}
