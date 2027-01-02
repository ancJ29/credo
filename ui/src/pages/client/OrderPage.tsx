import {
  dayCopy,
  filedKindOf,
  madeOn,
  newFiledId,
  PHOTOS_UNSENT,
  type SavedOrder,
  type SaveOrderRequest,
  WRONG_DATE,
} from '@credo/shared';
import { useRereadOnRefused } from '../../listFields';
import { Stack } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { FormMessage } from '../../components/molecules/FormMessage';
import { Editor } from '../../parts/OrderForm';
import { type CopyStart, copyStart } from '../../parts/orderFormState';
import { StepsHead } from '../../parts/OrderStages';
import { putDoc, putOrder } from '../../copies';
import { ApiError } from '../../api';
import { sendOrderPhotos } from '../../orderPhotos';
import { PricesAsk } from '../../parts/PricesAsk';
import { NotThere } from '../../parts/NotThere';
import { beforeState, type NotMoved, useMade, useNotMoved } from '../../useBefore';
import { usePresses } from '../../presses';
import { useOnScreen } from '../../useOnScreen';
import { useRecordEdit } from '../../useRecordEdit';
import { type PageProps, refusal } from '../../page';
import { PageHeader } from '../../components/organisms/PageHeader';
import { OrderOf, SaveSays } from '../../parts/OrderOf';
import { Loaded } from '../../frame/Loaded';
import { useOrder } from '../../orders';
import { PageState } from '../../components/organisms/PageState';
import { UnsavedOrders } from '../../parts/UnsavedOrders';
import { useSpentForm, useTypedNew, useVisit } from '../../parts/useTypedOrder';
import { usePhone } from '../../usePhone';

/** A new order: the question about prices first while none is answered, then the form, and the order's own page once it is saved. With `?copy=<order id>` the form starts as a copy of that order; with `?typed=<form id>`, as it was left on this device. */
export function NewOrderPage(page: PageProps) {
  const visit = useVisit();
  const navigate = useNavigate();
  // A company that has not said whether it manages prices is asked first, by whoever may answer: the form's price boxes depend on it.
  if (page.choosePrices) {
    return <PricesAsk onChoose={page.choosePrices} onClose={() => void navigate('/orders')} />;
  }
  return <NewVisit key={visit.n} page={page} asked={visit.at} fresh={visit.fresh} />;
}

/** One visit's form: what the address names is read from the device first; else the copy's original, else empty. */
function NewVisit({
  page,
  asked,
  fresh,
}: {
  page: PageProps;
  asked: string | null;
  fresh: string;
}) {
  const [params] = useSearchParams();
  const [from] = useState(() => params.get('copy'));
  const typed = useTypedNew(page, asked, fresh);
  const phone = usePhone();
  const { spent, opened } = useSpentForm(page, asked);
  if (spent || !typed.ready)
    return (
      <>
        {phone && <StepsHead />}
        <PageState state="loading" />
      </>
    );
  const copied =
    !typed.found && from !== null && filedKindOf(from) === 'orders' && madeOn(from) !== null;
  return copied ? (
    <CopyOrderPage page={page} id={from} typed={typed} opened={opened} />
  ) : (
    <NewOrder page={page} start={undefined} typed={typed} opened={opened} />
  );
}

type Typed = ReturnType<typeof useTypedNew>;

/** The original is read first, then the form starts from it; an order that is not there is said so. */
function CopyOrderPage({
  page,
  id,
  typed,
  opened,
}: {
  page: PageProps;
  id: string;
  typed: Typed;
  opened: () => void;
}) {
  const { t } = useTranslation();
  const copy = useOrder(page, id);
  const phone = usePhone();
  return (
    <>
      {phone && copy.status !== 'ready' && <StepsHead />}
      <Loaded status={copy.status} onRetry={copy.reload}>
        {copy.doc === null ? (
          <NotThere back={{ href: '/orders', children: t('orders.back') }}>
            {t('orders.orderNotThere')}
          </NotThere>
        ) : (
          <NewOrder page={page} start={copyStart(copy.doc)} typed={typed} opened={opened} />
        )}
      </Loaded>
    </>
  );
}

function NewOrder({
  page,
  start,
  typed,
  opened,
}: {
  page: PageProps;
  start: CopyStart | undefined;
  typed: Typed;
  /** Said as the saved order's page is asked for (`useSpentForm`). */
  opened: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const record = useRecordEdit<SavedOrder>(page, null);
  useRereadOnRefused(record.detail);
  const presses = usePresses(page);
  const phone = usePhone();
  const here = useOnScreen();
  /** The add's own id, made at the first press from the form's id and this device's date, kept on the device before the
   * call, and sent at every press after it: a press again after a lost answer or a reload, midnight between, is the same
   * order, found on its first day. Dropped when the BFF refuses it, so the next press makes it anew from the date as it
   * stands then (a device whose date was wrong and is set right). */
  const made = useRef<string | null>(typed.found?.orderId ?? null);
  const create = (
    request: SaveOrderRequest & { copiedFrom?: string; urgent?: true },
    _changed: string[],
    confirmNow?: true,
  ) =>
    void record.save(
      async () => {
        const send = async () => {
          const id = (made.current ??= newFiledId('orders', page.today(), typed.id));
          await typed.handle?.pressed(id);
          return page.api.createOrder({ ...request, id }).catch(async (error: unknown) => {
            if (error instanceof ApiError && error.status === 400) {
              made.current = null;
              await typed.handle?.pressed(undefined);
            }
            throw error;
          });
        };
        // An id kept from an earlier day and refused for its date saved nothing then: it is made again for today.
        const earlier = made.current !== null && madeOn(made.current) !== page.today();
        const result = await send().catch((error: unknown) => {
          if (earlier && error instanceof ApiError && error.detail === WRONG_DATE) return send();
          throw error;
        });
        typed.handle?.done();
        // The order's photos go before it is confirmed: the staff never get an order whose picture is missing.
        const unsent =
          result.kind === 'done'
            ? await sendOrderPhotos(page, result.doc.record.id, request.message?.photos ?? [])
            : 0;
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
        if (unsent > 0)
          return {
            kind: 'done' as const,
            doc: result.doc,
            again: false,
            notMoved: 'photos' as const,
          };
        try {
          const moved = await page.api.confirmOrder(result.doc.record.id, {
            version: result.doc.v,
          });
          return moved.kind === 'done'
            ? { kind: 'done' as const, doc: moved.doc, again: false, notMoved: null }
            : {
                kind: 'done' as const,
                doc: result.doc,
                again: false,
                notMoved: 'refused' as const,
              };
        } catch (error) {
          const how = refusal(error, presses.page);
          return {
            kind: 'done' as const,
            doc: result.doc,
            again: false,
            notMoved:
              how === 'forbidden'
                ? ('forbidden' as const)
                : error instanceof ApiError && error.detail === PHOTOS_UNSENT
                  ? ('photos' as const)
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
          if (!here.current) return;
          // in the form's place in the history: back never leads to the form just saved
          opened();
          void navigate(`/orders/${saved.record.id}`, {
            replace: true,
            ...(again
              ? beforeState('saved')
              : {
                  state: notMoved
                    ? { notMoved }
                    : { made: { what: confirmNow ? 'made' : 'saved', v: saved.v } },
                }),
          });
        },
      },
    );
  const says = <SaveSays outcome={record.outcome} detail={record.detail} onReload={record.clear} />;
  // A kept order is offered on a new order alone: a copy is its own work, and what is kept stays on the device.
  const unsaved = start || typed.found?.copy ? null : <UnsavedOrders page={page} open={typed.id} />;
  // On a phone the title and what is said stand in the form, under its head.
  return (
    <Stack gap="lg">
      {!phone && <PageHeader title={t('orders.newTitle')} />}
      {!phone && says}
      {!phone && unsaved}
      <Editor
        page={page}
        existing={null}
        saving={record.saving}
        onSave={create}
        copy={start}
        typed={typed.handle}
        notices={phone ? { says, first: unsaved } : undefined}
      />
    </Stack>
  );
}

/** An order by its id, which says its day: a draft is changed, confirmed or cancelled by whoever may edit; any
 * other is read, with its request, and offers what its state allows. On a phone a draft is read
 * first, as the register; the edit in "⋯" opens every box and a save leaves the rows it changed
 * open. From 768 the form is open. */
export function OrderPage(page: PageProps) {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  // An address that is no order's id (an old one with a day in it never reaches here) names no order, and asks nothing.
  const day = madeOn(id);
  return day === null || filedKindOf(id) !== 'orders' ? (
    <NotThere back={{ href: '/orders', children: t('orders.back') }}>
      {t('orders.orderNotThere')}
    </NotThere>
  ) : (
    // One page to one order: what was carried to it is not said over another.
    <CarriedOrder key={id} page={page} id={id} day={day} />
  );
}

const NOT_MOVED_WORDS = {
  refused: 'orders.statusMoveRefused',
  forbidden: 'orders.statusMoveForbidden',
  failed: 'orders.statusMoveFailed',
  photos: 'orders.photosNotArrived',
} as const;

/** The order, with what a new order's "Lưu" left to say about it. The tree is chosen as the page opens and stays, so that
 * the message's end never draws the order anew and loses what is typed. */
function CarriedOrder({ page, id, day }: { page: PageProps; id: string; day: string }) {
  const notMoved = useNotMoved();
  const made = useMade();
  const order = <OrderOf page={page} id={id} day={day} made={made} />;
  return notMoved === null ? (
    order
  ) : (
    <Stack gap="lg">
      <NotMovedSays page={page} id={id} why={notMoved} />
      {order}
    </Stack>
  );
}

/** "Saved as a draft, but not moved", with the move's own words, while the order is still a draft; once it has left, the
 * message is gone for good. */
function NotMovedSays({ page, id, why }: { page: PageProps; id: string; why: NotMoved }) {
  const { t } = useTranslation();
  const presses = usePresses(page);
  const { doc } = useOrder(page, id);
  const [gone, setGone] = useState(false);
  if (!gone && doc !== null && doc.record.state !== 'draft') setGone(true);
  return gone ? null : (
    <FormMessage kind="warning">
      {t('orders.savedNotMoved')}{' '}
      {t(why === 'forbidden' && presses.on ? 'orders.pressForbidden' : NOT_MOVED_WORDS[why])}
    </FormMessage>
  );
}
