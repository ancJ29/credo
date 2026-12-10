import {
  can,
  type Language,
  type OrderDoc,
  type Product,
  type SaveOrderRequest,
} from '@credo/shared';
import { Anchor, Stack, Text } from '@mantine/core';
import { IconListDetails, IconPackage, IconTruck } from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';

import { shownDay } from '../../day';
import { numberOf, priceOf, useMoney } from '../../number';
import { Loaded } from '../../frame/Loaded';
import {
  CustomerBlock,
  failedWords,
  LinesTable,
  linesLine,
  useLineHeadings,
  useSendChoice,
} from '../../parts/OrderParts';
import { Editor } from '../../parts/OrderForm';
import { type Done, OrderActions, OrderQuick, useSteps } from '../../parts/OrderSteps';
import { useCopy } from '../../copies';
import { useRecordEdit } from '../../useRecordEdit';
import { SaveMessage, type RecordOutcome } from '../../components/organisms/SaveMessage';
import { RecordLines } from '../../components/organisms/RecordLines';
import type { EditAct } from '../../components/molecules/RecordActs';
import { type PageProps, useLoad } from '../../page';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageHeader } from '../../components/organisms/PageHeader';
import { RecordSections, SectionCard } from '../../components/organisms/SectionCard';
import { DetailField } from '../../components/molecules/DetailField';
import { GroupedList } from '../../components/molecules/GroupedList';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';

/** The order's lines at the prices they were saved at, each marked with the price its product holds now where that has moved, as the form marks them. `products` null marks none. */
const movedOf = (doc: OrderDoc, products: readonly Product[] | null) =>
  new Map(
    doc.order.lines.flatMap((line) => {
      const now = products?.find((one) => one.id === line.productId)?.price;
      return now === undefined || now === line.price ? [] : [[line.productId, now] as const];
    }),
  );

/** The phone's goods row of an order read, open where a price moved so a confirm is never made blind. */
function GoodsRow({
  doc,
  products,
  keptOpen,
}: {
  doc: OrderDoc;
  products: readonly Product[] | null;
  keptOpen: readonly string[];
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const headings = useLineHeadings();
  const { order } = doc;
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
        icon={<IconPackage size={14} />}
        title={t('orders.lines')}
        line={linesLine(t, order.lines.length, money(order.total))}
      >
        <RecordLines
          headings={headings}
          lines={order.lines.map((line) => {
            const now = moved.get(line.productId);
            return {
              key: line.productId,
              name: `${line.code} · ${line.name}`,
              unit: line.unit,
              price: priceOf(line.price, language),
              quantity: numberOf(line.quantity, language),
              amount: priceOf(line.amount, language),
              each: t('orders.lineEach', {
                quantity: numberOf(line.quantity, language),
                unit: line.unit,
                price: money(line.price),
              }),
              sum: money(line.amount),
              note:
                now === undefined
                  ? undefined
                  : t('orders.priceMoved', { price: priceOf(now, language) }),
            };
          })}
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
  keptOpen,
}: {
  page: PageProps;
  doc: OrderDoc;
  keptOpen: readonly string[];
}) {
  const products = useCopy('products', page, { every: true });
  return (
    <GoodsRow
      doc={doc}
      keptOpen={keptOpen}
      products={products.data ? products.data.products.map((one) => one.product) : null}
    />
  );
}

/** An order read: from 768 one column at every width, its customer, lines and total, then its request, then the steps
 * its state allows (`steps`, none when there are none). On a phone it is the register: the quick acts, then
 * three folded rows (the day and the customer, the goods, the request), then the steps. */
function OrderView({
  doc,
  page,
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
  quick: ReactNode;
  steps: ReactNode;
  /** The rows (by their ids) a save changed, drawn open on a phone. */
  keptOpen: readonly string[];
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  const navigate = useNavigate();
  const { order } = doc;
  const { request } = order;
  const none = t(order.state === 'confirmed' ? 'orders.notSent' : 'orders.noRequest');
  if (phone) {
    return (
      <>
        {quick}
        <RecordSections editing={false} keptOpen={keptOpen} nothing={t('person.nothingYet')}>
          <Stack gap={0}>
            <SectionCard
              fold="details"
              icon={<IconListDetails size={14} />}
              title={t('orders.details')}
              line={shownDay(order.day, language)}
            >
              <DetailField label={t('orders.day')} value={shownDay(order.day, language)} />
              <CustomerBlock customer={order.customer} />
            </SectionCard>
            {page ? (
              <DraftGoodsRow page={page} doc={doc} keptOpen={keptOpen} />
            ) : (
              <GoodsRow doc={doc} products={null} keptOpen={keptOpen} />
            )}
            <SectionCard
              fold
              icon={<IconTruck size={14} />}
              title={t('orders.sentTitle')}
              line={request ? t('orders.byDriver', { name: request.driver.name }) : none}
            >
              {request ? (
                mayOpenRequest ? (
                  <GroupedList
                    groups={[
                      {
                        key: 'request',
                        rows: [
                          {
                            key: request.id,
                            name: `${request.number} · ${request.driver.name}`,
                            line: t('orders.forDay', { day: shownDay(request.day, language) }),
                            onOpen: () => void navigate(`/deliveries/${request.day}/${request.id}`),
                          },
                        ],
                      },
                    ]}
                  />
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
              )}
            </SectionCard>
          </Stack>
        </RecordSections>
        {steps}
      </>
    );
  }
  // One column at every width from 768: the details, the goods, the request, then the steps.
  return (
    <Stack gap="lg">
      <SectionCard icon={<IconListDetails size={14} />} title={t('orders.details')}>
        <Text>{t('orders.onDay', { day: shownDay(order.day, language) })}</Text>
        <CustomerBlock customer={order.customer} />
      </SectionCard>
      <SectionCard icon={<IconPackage size={14} />} title={t('orders.lines')}>
        <LinesTable lines={order.lines} total={order.total} />
      </SectionCard>
      <SectionCard icon={<IconTruck size={14} />} title={t('orders.sentTitle')}>
        {request ? (
          <Text>
            {mayOpenRequest ? (
              <Anchor component={Link} to={`/deliveries/${request.day}/${request.id}`}>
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
        )}
      </SectionCard>
      {steps}
    </Stack>
  );
}
/** What a draft's save left, said once: saved, failed (a deleted record named), not allowed, or over someone else's newer order (its act reads the order again). */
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
  const record = useRecordEdit<OrderDoc>(page, null);
  const create = (request: SaveOrderRequest) =>
    void record.save(
      async () => ({ kind: 'done' as const, doc: await page.api.createOrder(request) }),
      {
        put: (made) => void navigate(`/orders/${made.order.day}/${made.order.id}`),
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

/** An order by its day and id: a draft is changed, confirmed or cancelled by whoever may edit; any
 * other is read, with its request, and offers what its state allows. On a phone a draft is read
 * first, as the register, with the pencil in the card; the pencil opens every box and a save
 * leaves the rows it changed open. From 768 the form is open. */
export function OrderPage(page: PageProps) {
  const { day = '', id = '' } = useParams();
  const { t } = useTranslation();
  const loaded = useLoad(['order', day, id], () => page.api.getOrder(day, id), page);
  const [written, setWritten] = useState<OrderDoc | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const doc = written ?? loaded.data;
  const editor = can(page.user, 'orders.canEdit');
  const canceller = can(page.user, 'orders.canDelete');
  const phone = usePhone();
  const record = useRecordEdit(page, doc);
  const drafting = doc?.order.state === 'draft' && editor;
  // The form holds typed changes not saved yet: it stays drawn, as a phone's edit, if the window narrows.
  const [typed, setTyped] = useState(false);
  const editing = record.editing || (phone && typed);
  // A pull from the page's top reads the order again while it is read, never over a draft's boxes;
  // what the page wrote is let go so the newer order is drawn.
  const pulling = usePullMark(
    () => loaded.check().then(() => setWritten(null)),
    phone && !editing,
    t('common.copyRefresh'),
  );

  // kept where the next visit reads it, so that visit draws this order and not the one before it
  const keep = (next: OrderDoc) => {
    loaded.put(next);
    setWritten(next);
  };
  const onDoc = (next: OrderDoc, what: Done) => {
    record.clear();
    keep(next);
    setDone(what);
  };
  // What the steps hold (the driver and the day chosen, a step's busy and its message) is the page's,
  // since the card or dialog that shows it is drawn by the window's width, which can change under a
  // person's hand; it starts fresh when the order does (a new version, a write's answer or a newer one).
  const steps = useSteps(page, onDoc);
  const choice = useSendChoice(page, doc?.order.day ?? '');
  const stepsOf = doc ? `${doc.order.id}:${doc.version}` : '';
  const [stepsFor, setStepsFor] = useState(stepsOf);
  if (stepsFor !== stepsOf) {
    setStepsFor(stepsOf);
    steps.clear();
    choice.reset();
  }
  /** Their newer record is shown and the form drawn again from it, or the page reads again when
   * the answer held none. */
  const onTheirs = (current: OrderDoc | null) => {
    setWritten(current);
    setDone(null);
    steps.clear();
    choice.reset();
    record.restart();
    if (current === null) loaded.reload();
  };
  const save = (request: SaveOrderRequest, changed: string[]) =>
    void record.save(
      async () => {
        const result = await page.api.saveOrder(day, id, request);
        return result.kind === 'conflict' ? { kind: 'conflict' as const } : result;
      },
      { put: keep, sections: changed },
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
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {doc && (
        <PageShell
          title={t('orders.orderTitle', { number: doc.order.number })}
          recordStatus={doc.order.state}
          back={{ href: '/orders', children: t('orders.back') }}
          card={{ words: doc.order.customer.name, parent: t('nav.orders'), edit }}
          status="ready"
          onRetry={loaded.reload}
        >
          {pulling}
          <CopyFailed failed={loaded.checkFailed} />
          {done && (
            <FormMessage kind="success">
              {t(`orders.done.${done}`, { number: doc.order.request?.number })}
            </FormMessage>
          )}
          <SaveSays
            outcome={record.outcome}
            detail={record.detail}
            // The order is read again and the form drawn afresh from it.
            onReload={() => void record.reload(() => loaded.check().then(() => setWritten(null)))}
          />
          {steps.refusal && <FormMessage kind="error">{t(steps.refusal)}</FormMessage>}
          {drafting && (!phone || editing) ? (
            <RecordSections editing nothing={t('person.nothingYet')}>
              <Editor
                key={`${doc.order.id}:${record.formKey}`}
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
              keptOpen={phone ? record.keptOpen : []}
              quick={
                phone && (
                  <OrderQuick
                    key={`quick:${doc.version}`}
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
                (doc.order.state === 'confirmed' || doc.order.state === 'draft') && (
                  <OrderActions
                    key={`steps:${doc.version}`}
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
        </PageShell>
      )}
    </Loaded>
  );
}
