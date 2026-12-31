import {
  type DeliveryDoc,
  type DeliveryRequest,
  statusOf,
  FLOW_KINDS,
  type FlowConfig,
} from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from './api';
import { putDelivery, showDelivery } from './copies';
import { type PageProps, refusal } from './page';

/**
 * The notes a driver ticks and takes with one press: one write a note, in the order given, each over the version held.
 * An answer that the note is on its way already is a success; a note cancelled or changed is said by its number and the
 * next goes on; no answer at all stops there, the rest still ticked. Where one note alone waits as the list is first
 * read whole, it is ticked already; never again.
 */
export function useTakeNotes(
  page: PageProps,
  {
    flow,
    docs,
    waiting,
    ready,
  }: {
    flow: FlowConfig;
    docs: readonly DeliveryDoc[];
    /** The notes of the tab whose goods are still at the shop. */
    waiting: readonly DeliveryRequest[];
    /** Every day is read and the company's line is known. */
    ready: boolean;
  },
) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [going, setGoing] = useState(false);
  const [problems, setProblems] = useState<readonly string[]>([]);
  // set as the list is first read whole, during that draw, so no later draw asks again
  const [seeded, setSeeded] = useState(false);
  if (ready && !seeded) {
    setSeeded(true);
    if (waiting.length === 1) setTicked(new Set([waiting[0].id]));
  }

  const tick = (id: string, on: boolean) =>
    setTicked((held) => {
      const next = new Set(held);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  /** The ticked of `drawn`, taken; answered with whether every one went. */
  async function take(drawn: readonly DeliveryRequest[]) {
    const chosen = drawn.filter(({ id }) => ticked.has(id));
    const said: string[] = [];
    let went = 0;
    setGoing(true);
    setProblems([]);
    for (const [at, { id, number }] of chosen.entries()) {
      try {
        const version = docs.find(({ record }) => record.id === id)!.v;
        const result = await page.api.moveDeliveryStatus(id, { version, status: 'left' });
        if (result.kind === 'done') {
          putDelivery(client, result.doc);
        } else {
          const theirs = result.current.record;
          showDelivery(client, result.current);
          const stands =
            theirs.state === 'waiting' && statusOf(FLOW_KINDS, flow, 'request', theirs) === 'left';
          if (!stands) {
            const gone = theirs.state === 'cancelled';
            said.push(t(gone ? 'myDeliveries.noteGone' : 'myDeliveries.noteMoved', { number }));
            if (gone) tick(id, false);
            continue;
          }
        }
        tick(id, false);
        went += 1;
      } catch (error) {
        const how = refusal(error, page);
        if (how === 'signedOut') break;
        const status = error instanceof ApiError ? error.status : null;
        said.push(
          how === 'forbidden'
            ? t('myDeliveries.failForbidden')
            : status === null
              ? t('myDeliveries.notesUnsent', { count: chosen.length - at })
              : t('myDeliveries.failFailed'),
        );
        break;
      }
    }
    setProblems(said);
    setGoing(false);
    return went === chosen.length;
  }

  return { ticked, tick, going, problems, take };
}
