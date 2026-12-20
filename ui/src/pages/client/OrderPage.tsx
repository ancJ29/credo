import {
  customerIdOf,
  dayCopy,
  filedKindOf,
  isWalkIn,
  madeOn,
  newFiledId,
  type OrderDoc,
  type SavedOrder,
  type SaveOrderRequest,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { FormMessage } from '../../components/molecules/FormMessage';
import { buyerOf, type CopyStart, Editor } from '../../parts/OrderForm';
import { putDoc, putOrder } from '../../copies';
import { ApiError } from '../../api';
import { PricesAsk } from '../../parts/PricesAsk';
import { NotThere } from '../../parts/NotThere';
import { newId } from '../../ids';
import { beforeState } from '../../useBefore';
import { useRecordEdit } from '../../useRecordEdit';
import { type PageProps, refusal } from '../../page';
import { PageHeader } from '../../components/organisms/PageHeader';
import { OrderOf, SaveSays } from '../../parts/OrderOf';
import { Loaded } from '../../frame/Loaded';
import { useOrder } from '../../orders';

/** A new order: the question about prices first while none is answered, then the form, and the order's own page once it is saved. With `?copy=<order id>` the form starts as a copy of that order. */
export function NewOrderPage(page: PageProps) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  // A company that has not said whether it manages prices is asked first, by whoever may answer: the form's price boxes depend on it.
  if (page.choosePrices) {
    return <PricesAsk onChoose={page.choosePrices} onClose={() => void navigate('/orders')} />;
  }
  const from = params.get('copy');
  return from !== null && filedKindOf(from) === 'orders' && madeOn(from) !== null ? (
    <CopyOrderPage page={page} id={from} />
  ) : (
    <NewOrder page={page} start={undefined} />
  );
}

/** What a copy starts from: the original's customer (or walk-in buyer) and lines alone, never its note, extra fields, number, dates, state or what came after. */
const startOf = ({ record }: OrderDoc): CopyStart => ({
  customerId: customerIdOf(record.customer) ?? '',
  ...(isWalkIn(record.customer) ? { walkIn: buyerOf(record.customer) } : {}),
  lines: record.lines.map(({ productId, quantity }) => ({ productId, quantity })),
  from: { id: record.id, number: record.number },
});

/** The original is read first, then the form starts from it; an order that is not there is said so. */
function CopyOrderPage({ page, id }: { page: PageProps; id: string }) {
  const { t } = useTranslation();
  const copy = useOrder(page, id);
  return (
    <Loaded status={copy.status} onRetry={copy.reload}>
      {copy.doc === null ? (
        <NotThere back={{ href: '/orders', children: t('orders.back') }}>
          {t('orders.orderNotThere')}
        </NotThere>
      ) : (
        <NewOrder page={page} start={startOf(copy.doc)} />
      )}
    </Loaded>
  );
}

function NewOrder({ page, start }: { page: PageProps; start: CopyStart | undefined }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const record = useRecordEdit<SavedOrder>(page, null);
  /** The add's own id, made at the first press from this device's date and sent at every press after it: a press again after a lost
   * answer, midnight between, is the same order, found on its first day. Dropped when the BFF refuses it, so the next press
   * makes it anew from the date as it stands then (a device whose date was wrong and is set right). */
  const made = useRef<string | null>(null);
  const create = (
    request: SaveOrderRequest & { copiedFrom?: string; urgent?: true },
    _changed: string[],
    confirmNow?: true,
  ) =>
    void record.save(
      async () => {
        const id = (made.current ??= newFiledId('orders', page.today(), newId()));
        const result = await page.api.createOrder({ ...request, id }).catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 400) made.current = null;
          throw error;
        });
        // Saved by an earlier press with other content: the order as it was saved, and the page says so.
        if (result.kind !== 'done')
          return {
            kind: 'done' as const,
            doc: { ...result.current, copy: { before: '', after: '' }, request: null },
            again: true,
            notMoved: null,
          };
        // "Lưu": the saved draft goes on at once to confirmed, as the order page's own press does; a move that is refused or fails leaves the draft.
        if (confirmNow === undefined)
          return { kind: 'done' as const, doc: result.doc, again: false, notMoved: null };
        try {
          const moved = await page.api.confirmOrder(id, { version: result.doc.v });
          return moved.kind === 'done'
            ? { kind: 'done' as const, doc: moved.doc, again: false, notMoved: null }
            : {
                kind: 'done' as const,
                doc: result.doc,
                again: false,
                notMoved: 'refused' as const,
              };
        } catch (error) {
          const how = refusal(error, page);
          return {
            kind: 'done' as const,
            doc: result.doc,
            again: false,
            notMoved:
              how === 'forbidden'
                ? ('forbidden' as const)
                : error instanceof ApiError && error.detail?.startsWith('flow:')
                  ? ('refused' as const)
                  : ('failed' as const),
          };
        }
      },
      {
        put: (saved, { again, notMoved }) => {
          // The refusal moved no list: its order goes into the day's copy as it was saved.
          if (again)
            putDoc(client, dayCopy('orders', saved.record.day), {
              v: saved.v,
              record: saved.record,
            });
          else putOrder(client, saved);
          void navigate(
            `/orders/${saved.record.id}`,
            again ? beforeState('saved') : notMoved ? { state: { notMoved } } : undefined,
          );
        },
      },
    );
  return (
    <Stack gap="lg">
      <PageHeader title={t('orders.newTitle')} />
      <SaveSays outcome={record.outcome} detail={record.detail} onReload={record.clear} />
      <Editor page={page} existing={null} saving={record.saving} onSave={create} copy={start} />
    </Stack>
  );
}

/** An order by its id, which says its day: a draft is changed, confirmed or cancelled by whoever may edit; any
 * other is read, with its request, and offers what its state allows. On a phone a draft is read
 * first, as the register, with the pencil in the card; the pencil opens every box and a save
 * leaves the rows it changed open. From 768 the form is open. */
export function OrderPage(page: PageProps) {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  // An address that is no order's id (an old one with a day in it never reaches here) names no order, and asks nothing.
  const day = madeOn(id);
  // A new order's "Lưu" saved the draft but its move did not take: said above the page, in the move's own words.
  const notMoved = (useLocation().state as { notMoved?: unknown } | null)?.notMoved;
  const why = (
    {
      refused: 'orders.statusMoveRefused',
      forbidden: 'orders.statusMoveForbidden',
      failed: 'orders.statusMoveFailed',
    } as const
  )[notMoved as 'refused' | 'forbidden' | 'failed'];
  return day === null || filedKindOf(id) !== 'orders' ? (
    <NotThere back={{ href: '/orders', children: t('orders.back') }}>
      {t('orders.orderNotThere')}
    </NotThere>
  ) : why === undefined ? (
    <OrderOf page={page} id={id} day={day} />
  ) : (
    <Stack gap="lg">
      <FormMessage kind="warning">
        {t('orders.savedNotMoved')} {t(why)}
      </FormMessage>
      <OrderOf page={page} id={id} day={day} />
    </Stack>
  );
}
