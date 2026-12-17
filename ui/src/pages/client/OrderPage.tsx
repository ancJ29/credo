import {
  can,
  type Language,
  dayCopy,
  type EmployeeDoc,
  filedKindOf,
  madeOn,
  newFiledId,
  type OrderDoc,
  type Product,
  type SavedOrder,
  type SaveOrderRequest,
} from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import { IconListDetails, IconPackage, IconTruck } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router';

import { shownDay } from '../../day';
import { failedWords } from '../../failedWords';
import { useMoney } from '../../number';
import { Loaded } from '../../frame/Loaded';
import {
  LinesTable,
  linesLine,
  movedOf,
  useLineHeadings,
  useLineRow,
  type SendChoice,
  useSendChoice,
} from '../../parts/OrderParts';
import { AddPersonDialog } from '../../parts/AddPersonDialog';
import { Editor } from '../../parts/OrderForm';
import { OrderHistory } from '../../parts/OrderHistory';
import { DeliveredBody, OrderCustomer } from '../../parts/DeliveredOrder';
import { type Done, OrderActions, OrderQuick, useSteps } from '../../parts/OrderSteps';
import { putDoc, putOrder, useCopy } from '../../copies';
import { useStatusWords } from '../../flow';
import { OpenToDeliver } from '../../parts/OpenToDeliver';
import { OrderMoves } from '../../parts/StatusMoves';
import { ApiError, type OrderResult } from '../../api';
import { useOrder } from '../../orders';
import { NotThere } from '../../parts/NotThere';
import { newId } from '../../ids';
import { beforeState, useBefore } from '../../useBefore';
import { useRecordEdit } from '../../useRecordEdit';
import { SaveMessage, type RecordOutcome } from '../../components/organisms/SaveMessage';
import { RecordLines } from '../../components/organisms/RecordLines';
import type { EditAct } from '../../components/molecules/RecordActs';
import type { PageProps } from '../../page';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageHeader } from '../../components/organisms/PageHeader';
import { RecordSections, SectionCard } from '../../components/organisms/SectionCard';
import { DetailField } from '../../components/molecules/DetailField';
import { MenuRow } from '../../components/atoms/MenuRow';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { ICON_SIZES } from '../../design-system/tokens';
import { type CodesNow, useCodesNow } from '../../codeNow';

/** The phone's goods row of an order read, open where a price moved so a confirm is never made blind. */
function GoodsRow({
  doc,
  products,
  codes,
  keptOpen,
}: {
  doc: OrderDoc;
  products: readonly Product[] | null;
  /** Each product's code as it is today. */
  codes: CodesNow;
  keptOpen: readonly string[];
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const headings = useLineHeadings();
  const lineRow = useLineRow();
  const { record: order } = doc;
  const moved = movedOf(doc, products);
  return (
    <RecordSections
      // drawn again, open, once the products' copy shows a price moved
      key={moved.size > 0 ? 'moved' : 'plain'}
      editing={false}
      keptOpen={moved.size > 0 ? [...keptOpen, 'lines'] : keptOpen}
      nothing={t('person.nothingYet')}
    >
      <SectionCard
        fold="lines"
        icon={<IconPackage size={ICON_SIZES.inline} />}
        title={t('orders.lines')}
        line={linesLine(t, order.lines.length, money(order.total))}
      >
        <RecordLines
          headings={headings}
          lines={order.lines.map((line) =>
            lineRow(line, {
              moved: moved.get(line.productId),
              code: codes('products', { id: line.productId, code: line.code }),
            }),
          )}
          total={{ label: t('orders.total'), amount: money(order.total) }}
        />
      </SectionCard>
    </RecordSections>
  );
}

/** A draft's goods row, read with the products' copy (checked at every open) beside it. */
function DraftGoodsRow({
  page,
  doc,
  codes,
  keptOpen,
}: {
  page: PageProps;
  doc: OrderDoc;
  codes: CodesNow;
  keptOpen: readonly string[];
}) {
  const products = useCopy('products', page, { every: true });
  return (
    <GoodsRow
      doc={doc}
      codes={codes}
      keptOpen={keptOpen}
      products={products.data ? products.data.records.map(({ record }) => record) : null}
    />
  );
}

/** An order read: from 768 one column at every width, its customer, lines and total, then its request, then the steps
 * its state allows (`steps`, none when there are none). On a phone it is the register: the quick acts, then
 * three folded rows (the day and the customer, the goods, the request), then the steps. */
function OrderView({
  doc,
  page,
  viewer,
  quick,
  steps,
  keptOpen,
  mayOpenRequest,
}: {
  doc: OrderDoc;
  /** The request is a link only for whoever may open delivery requests; others read its number as words. */
  mayOpenRequest: boolean;
  /** Given for a draft read by whoever may edit it: its goods row then says a price that moved. */
  page?: PageProps;
  /** The page's own props: what the customer's block and a delivered order's row read. */
  viewer: PageProps;
  quick: ReactNode;
  steps: ReactNode;
  /** The rows (by their ids) a save changed, drawn open on a phone. */
  keptOpen: readonly string[];
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  const { record: order } = doc;
  const { request } = order;
  const codes = useCodesNow(viewer, ['products']);
  const none = t(order.state === 'confirmed' ? 'orders.notSent' : 'orders.noRequest');
  const history = <OrderHistory page={viewer} id={order.id} version={doc.v} />;
  const customer = <OrderCustomer page={viewer} order={order} seesDeliveries={mayOpenRequest} />;
  // A delivered order says so in its request row, open on a phone, for whoever may see deliveries.
  const delivered = order.state === 'fulfilled' && request !== null && mayOpenRequest;
  const sentOnPhone = request ? (
    mayOpenRequest ? (
      <MenuRow
        inset
        to={`/deliveries/${request.id}`}
        line={t('orders.forDay', { day: shownDay(request.day, language) })}
      >
        {`${request.number} · ${request.driver.name}`}
      </MenuRow>
    ) : (
      <Text>
        {request.number}
        {' · '}
        {t('orders.byDriver', { name: request.driver.name })}
        {' · '}
        {t('orders.forDay', { day: shownDay(request.day, language) })}
      </Text>
    )
  ) : (
    <Text c="dimmed">{none}</Text>
  );
  const sentWide = request ? (
    <Text>
      {mayOpenRequest ? (
        <Anchor component={Link} to={`/deliveries/${request.id}`}>
          {request.number}
        </Anchor>
      ) : (
        request.number
      )}
      {' · '}
      {t('orders.byDriver', { name: request.driver.name })}
      {' · '}
      {t('orders.forDay', { day: shownDay(request.day, language) })}
    </Text>
  ) : (
    <Text c="dimmed">{none}</Text>
  );
  if (phone) {
    return (
      <>
        {quick}
        <RecordSections
          editing={false}
          keptOpen={delivered ? [...keptOpen, 'request'] : keptOpen}
          nothing={t('person.nothingYet')}
        >
          <Stack gap={0}>
            <SectionCard
              fold="details"
              icon={<IconListDetails size={ICON_SIZES.inline} />}
              title={t('orders.details')}
              line={shownDay(order.day, language)}
            >
              <DetailField label={t('orders.day')} value={shownDay(order.day, language)} />
              {customer}
            </SectionCard>
            {page ? (
              <DraftGoodsRow page={page} doc={doc} codes={codes} keptOpen={keptOpen} />
            ) : (
              <GoodsRow doc={doc} products={null} codes={codes} keptOpen={keptOpen} />
            )}
            <SectionCard
              fold="request"
              icon={<IconTruck size={ICON_SIZES.inline} />}
              title={t('orders.sentTitle')}
              line={request ? t('orders.byDriver', { name: request.driver.name }) : none}
            >
              {delivered ? (
                <DeliveredBody page={viewer} order={order} fallback={sentOnPhone} />
              ) : (
                sentOnPhone
              )}
            </SectionCard>
            {history}
          </Stack>
        </RecordSections>
        {steps}
      </>
    );
  }
  // One column at every width from 768: the details, the goods, the request, then the steps.
  return (
    <Stack gap="lg">
      <SectionCard icon={<IconListDetails size={ICON_SIZES.inline} />} title={t('orders.details')}>
        <Text>{t('orders.onDay', { day: shownDay(order.day, language) })}</Text>
        {customer}
      </SectionCard>
      <SectionCard icon={<IconPackage size={ICON_SIZES.inline} />} title={t('orders.lines')}>
        <LinesTable lines={order.lines} total={order.total} codes={codes} />
      </SectionCard>
      <SectionCard icon={<IconTruck size={ICON_SIZES.inline} />} title={t('orders.sentTitle')}>
        {delivered ? <DeliveredBody page={viewer} order={order} fallback={sentWide} /> : sentWide}
      </SectionCard>
      {history}
      {steps}
    </Stack>
  );
}
/** What a draft's save left, said once: saved, failed (a deleted record named), not allowed, or over someone else's newer order, which its act shows. */
function SaveSays({
  outcome,
  detail,
  onReload,
}: {
  outcome: RecordOutcome;
  detail: string | null;
  onReload: () => void;
}) {
  const { t } = useTranslation();
  return (
    <SaveMessage
      outcome={outcome}
      words={{
        saved: t('orders.done.saved'),
        failed: failedWords(t, t('orders.saveFailed'), detail),
        forbidden: t('orders.saveForbidden'),
        conflict: t('orders.conflict'),
        reload: t('orders.showTheirs'),
      }}
      onReload={onReload}
    />
  );
}

/** A new order: the form, and the order's own page once it is saved. */
export function NewOrderPage(page: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const record = useRecordEdit<SavedOrder>(page, null);
  /** The add's own id, made at the first press from this device's date and sent at every press after it: a press again after a lost
   * answer, midnight between, is the same order, found on its first day. Dropped when the BFF refuses it, so the next press
   * makes it anew from the date as it stands then (a device whose date was wrong and is set right). */
  const made = useRef<string | null>(null);
  const create = (request: SaveOrderRequest) =>
    void record.save(
      async () => {
        const id = (made.current ??= newFiledId('orders', page.today(), newId()));
        const result = await page.api.createOrder({ ...request, id }).catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 400) made.current = null;
          throw error;
        });
        // Saved by an earlier press with other content: the order as it was saved, and the page says so.
        return result.kind === 'done'
          ? { kind: 'done' as const, doc: result.doc, again: false }
          : {
              kind: 'done' as const,
              doc: { ...result.current, copy: { before: '', after: '' }, request: null },
              again: true,
            };
      },
      {
        put: (saved, { again }) => {
          // The refusal moved no list: its order goes into the day's copy as it was saved.
          if (again)
            putDoc(client, dayCopy('orders', saved.record.day), {
              v: saved.v,
              record: saved.record,
            });
          else putOrder(client, saved);
          void navigate(`/orders/${saved.record.id}`, again ? beforeState('saved') : undefined);
        },
      },
    );
  return (
    <Stack gap="lg">
      <PageHeader title={t('orders.newTitle')} />
      <SaveSays outcome={record.outcome} detail={record.detail} onReload={record.clear} />
      <Editor page={page} existing={null} saving={record.saving} onSave={create} />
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
  return day === null || filedKindOf(id) !== 'orders' ? (
    <NotThere back={{ href: '/orders', children: t('orders.back') }}>
      {t('orders.orderNotThere')}
    </NotThere>
  ) : (
    <OrderOf page={page} id={id} day={day} />
  );
}

/** The window that adds a person, drawn once by the order's page whatever the card or the dialog under it: the window's number is held by the draw its press was made in, so an answer that lands after the window closed chooses nobody. */
function AddingPerson({ page, choice }: { page: PageProps; choice: SendChoice }) {
  const { t } = useTranslation();
  const { adding } = choice;
  if (!adding) return null;
  return (
    <AddPersonDialog
      page={page}
      start={adding.typed}
      onClose={() => choice.closeAdding(adding.window)}
      over={{
        back: t('orders.toOrder'),
        onAdded: (added: EmployeeDoc, already) =>
          choice.add(adding.window, added.employee.id, added.employee.name, already),
      }}
    />
  );
}

/** The page of an order whose id is one, its day read from it. */
function OrderOf({ page, id, day }: { page: PageProps; id: string; day: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const copy = useOrder(page, id);
  const { doc } = copy;
  const [done, setDone] = useState<Done | null>(null);
  const editor = can(page.user, 'orders.canEdit');
  const canceller = can(page.user, 'orders.canDelete');
  const words = useStatusWords(page);
  const phone = usePhone();
  // A draft opens editing where the address's state says so (the quick view's "Sửa"); from 768 its form is open anyway.
  const routed = useLocation().state as { edit?: unknown } | null;
  const record = useRecordEdit(page, doc, { editing: routed?.edit === true });
  // An add pressed again that met its earlier press opened this page: said until the order is saved here.
  const { before, drop } = useBefore();
  const drafting = doc?.record.state === 'draft' && editor;
  // The form holds typed changes not saved yet: it stays drawn, as a phone's edit, if the window narrows.
  const [typed, setTyped] = useState(false);
  const editing = record.editing || (phone && typed);
  // A pull from the page's top reads the order again while it is read, never over a draft's boxes.
  const pulling = usePullMark(copy.check, phone && !editing, t('common.copyRefresh'));

  const onDoc = (saved: SavedOrder, what: Done) => {
    record.clear();
    putOrder(client, saved);
    setDone(what);
  };
  // What the steps hold (the driver and the day chosen, a step's busy and its message) is the page's,
  // since the card or dialog that shows it is drawn by the window's width, which can change under a
  // person's hand; it starts fresh when the order does (a new version, a write's answer or a newer one).
  const steps = useSteps(page, onDoc);
  const choice = useSendChoice(page, doc?.record.day ?? '');
  const stepsOf = doc ? `${doc.record.id}:${doc.v}` : '';
  const [stepsFor, setStepsFor] = useState(stepsOf);
  // The version this page's own save made: the driver and the day chosen go on through it (a person added, then "save first", comes back to the same choice); a version from elsewhere forgets them.
  const [ownSave, setOwnSave] = useState<string | null>(null);
  if (stepsFor !== stepsOf) {
    setStepsFor(stepsOf);
    steps.clear();
    if (ownSave !== stepsOf) choice.reset();
  }
  /** Their newer order, as the refusal carried it, is shown and the form drawn again from it. Its request may
   * have moved with it, so both are checked. */
  const onTheirs = (current: OrderDoc) => {
    putDoc(client, dayCopy('orders', day), current);
    void copy.check();
    setDone(null);
    steps.clear();
    choice.reset();
    record.clear();
    record.restart();
  };
  const save = (request: SaveOrderRequest, changed: string[]) =>
    void record.save<Extract<OrderResult, { kind: 'done' }>>(
      () => page.api.saveOrder(id, request),
      // `typed` goes false with the record the save took, so a phone draws the read at once, not one more form
      {
        put: (_order, { doc: saved }) => {
          setTyped(false);
          setOwnSave(`${saved.record.id}:${saved.v}`);
          putOrder(client, saved);
          drop();
        },
        sections: changed,
      },
    );

  const edit: EditAct | undefined = drafting
    ? {
        editing,
        edit: t('person.edit'),
        stop: t('person.stopEdit'),
        onEdit: () => record.edit(true),
        onStop: () => record.edit(false),
      }
    : undefined;

  return (
    <Loaded status={copy.status} onRetry={copy.reload}>
      {doc === null ? (
        <NotThere back={{ href: '/orders', children: t('orders.back') }}>
          {t('orders.orderNotThere')}
        </NotThere>
      ) : (
        <PageShell
          title={t('orders.orderTitle', { number: doc.record.number })}
          recordStatus={doc.record.state}
          recordWord={words.of('order', doc.record)}
          back={{ href: '/orders', children: t('orders.back') }}
          card={{ words: doc.record.customer.name, parent: t('nav.orders'), edit }}
          status="ready"
          onRetry={copy.reload}
        >
          {pulling}
          <CopyFailed failed={copy.checkFailed} />
          {done && (
            <FormMessage kind="success">
              {t(`orders.done.${done}`, { number: doc.record.request?.number })}
            </FormMessage>
          )}
          {before && <FormMessage kind="warning">{t('parts.savedBefore')}</FormMessage>}
          <SaveSays
            outcome={record.outcome}
            detail={record.detail}
            onReload={() => record.theirs && onTheirs(record.theirs)}
          />
          {steps.refusal && <FormMessage kind="error">{t(steps.refusal)}</FormMessage>}
          {doc.record.state === 'confirmed' && doc.record.request && (
            <OpenToDeliver page={page} request={{ ...doc.record.request, state: 'waiting' }} />
          )}
          <OrderMoves
            key={`moves:${doc.v}`}
            page={page}
            doc={doc}
            unsaved={typed}
            onDone={(saved) => putOrder(client, saved)}
            onTheirs={onTheirs}
          />
          {drafting && (!phone || editing) ? (
            <RecordSections editing nothing={t('person.nothingYet')}>
              <Editor
                key={`${doc.record.id}:${record.formKey}`}
                page={page}
                existing={{ doc, steps, choice, onTheirs, mayCancel: canceller, onDirty: setTyped }}
                saving={record.saving}
                onSave={save}
              />
            </RecordSections>
          ) : (
            <OrderView
              doc={doc}
              mayOpenRequest={can(page.user, 'deliveries.canView')}
              page={phone && drafting ? page : undefined}
              viewer={page}
              keptOpen={phone ? record.keptOpen : []}
              quick={
                phone && (
                  <OrderQuick
                    key={`quick:${doc.v}`}
                    page={page}
                    doc={doc}
                    may={editor}
                    steps={steps}
                    choice={choice}
                    onTheirs={onTheirs}
                  />
                )
              }
              steps={
                (editor || canceller) &&
                (doc.record.state === 'confirmed' || doc.record.state === 'draft') && (
                  <OrderActions
                    key={`steps:${doc.v}`}
                    page={page}
                    doc={doc}
                    steps={steps}
                    choice={choice}
                    unsaved={false}
                    mayEdit={editor}
                    mayCancel={canceller}
                    onTheirs={onTheirs}
                  />
                )
              }
            />
          )}
          <AddingPerson page={page} choice={choice} />
        </PageShell>
      )}
    </Loaded>
  );
}
