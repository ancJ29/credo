import {
  can,
  type Customer,
  goneOf,
  type Language,
  type OrderDoc,
  QUANTITY_MAX,
  type Product,
  type SaveOrderRequest,
} from '@credo/shared';
import { Anchor, Group, NumberInput, Select, Stack, Text, TextInput } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import {
  IconListDetails,
  IconPackage,
  IconPhone,
  IconRepeat,
  IconTruck,
} from '@tabler/icons-react';
import { type ReactNode, useEffect, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import type { OrderResult } from '../../api';

import { shownDay } from '../../day';
import { numberOf, priceOf, useMoney } from '../../number';
import { Loaded } from '../../frame/Loaded';
import {
  CancelPanel,
  CustomerBlock,
  LinesTable,
  optionId,
  OutcomeAlert,
  type SendChoice,
  SendForm,
  SendPanel,
  useLineHeadings,
  useSendBoxes,
  useSendChoice,
} from '../../parts/OrderParts';
import { useCopy } from '../../copies';
import { useRecordEdit } from '../../useRecordEdit';
import { SaveMessage, type RecordOutcome } from '../../components/organisms/SaveMessage';
import { RecordLines } from '../../components/organisms/RecordLines';
import type { EditAct } from '../../components/molecules/RecordActs';
import { type PageProps, useLoad } from '../../page';
import { type Outcome, useSave } from '../../useSave';
import { ActionButton } from '../../components/atoms/ActionButton';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageHeader } from '../../components/organisms/PageHeader';
import { RecordSections, SectionCard } from '../../components/organisms/SectionCard';
import { QuickActs, type QuickAct } from '../../components/atoms/QuickActs';
import { DetailField } from '../../components/molecules/DetailField';
import { GroupedList } from '../../components/molecules/GroupedList';
import { Dialog } from '../../components/organisms/Dialog';
import { callHref } from '../../staffNames';
import { ICON_SIZES } from '../../design-system/tokens';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';

/** What the page tells after a step that went through. */
type Done = 'confirmed' | 'sent' | 'cancelled';

/** An order already saved, with what its page does when a step goes through and when someone's
 * newer record is asked for. */
type Existing = {
  doc: OrderDoc;
  steps: Steps;
  choice: SendChoice;
  onTheirs: (current: OrderDoc | null) => void;
  /** Whoever changes this draft may also cancel it (`orders.canDelete`). */
  mayCancel: boolean;
  /** The form holds typed changes not saved yet, or no longer does: the page keeps the form, whatever its width, while it does. */
  onDirty: (dirty: boolean) => void;
};

type Lines = { productId: string; quantity: number }[];

const linesOf = (doc: OrderDoc | null): Lines =>
  doc?.order.lines.map(({ productId, quantity }) => ({ productId, quantity })) ?? [];

/** The draft's customer and lines as the form edits them. A line already saved is drawn at the price
 * it was saved at, as Confirm will copy it, and marked when its product's price has moved since,
 * since a save takes the new one; a line added now is drawn at the list's price. On a phone the two
 * sections are the register's rows, open (`RecordSections` holds them), and the save is full width
 * at the foot; from 768 they are cards beside the steps. The save is the page's: it is given the
 * request and the rows it changed. */
function FormFields({
  page,
  existing,
  customers,
  products,
  saving,
  onSave,
}: {
  page: PageProps;
  /** The draft being changed and what its page does with a step; none for a new order. */
  existing: Existing | null;
  customers: Customer[];
  products: Product[];
  saving: boolean;
  /** What the boxes hold (over the version they were drawn from, for a draft) and the rows the save changes. */
  onSave: (request: SaveOrderRequest, changed: string[]) => void;
}) {
  const latest = existing?.doc ?? null;
  // The order the form was drawn from: a save goes out over its version, never over a newer one that
  // landed under the form while someone typed, so that meets the conflict instead of overwriting.
  const [doc, setDoc] = useState(latest);
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const phone = usePhone();
  const headings = useLineHeadings();
  const day = doc?.order.day ?? page.today();
  const [customerId, setCustomerId] = useState(doc?.order.customer.id ?? '');
  const [lines, setLines] = useState<Lines>(() => linesOf(doc));
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState<number>(1);

  const priced = lines.flatMap((line) => {
    const product = products.find((one) => one.id === line.productId);
    if (!product) return [];
    const saved = doc?.order.lines.find((one) => one.productId === line.productId)?.price;
    const price = saved ?? product.price;
    const moved = price === product.price ? null : product.price;
    return [{ ...line, product, price, moved, amount: price * line.quantity }];
  });
  const total = priced.reduce((sum, line) => sum + line.amount, 0);
  const removeLine = (id: string) => setLines(lines.filter((line) => line.productId !== id));
  // A line whose product the list no longer holds is drawn from the line the draft was saved with,
  // after the others and marked, so that it can be removed; it counts in no total.
  const gone = (doc?.order.lines ?? []).filter(
    (saved) =>
      lines.some((line) => line.productId === saved.productId) &&
      !products.some((one) => one.id === saved.productId),
  );
  const rows = [
    ...priced.map(({ product, price, moved, quantity: count, amount }) => ({
      key: product.id,
      name: `${product.code} · ${product.name}`,
      unit: product.unit,
      price: priceOf(price, language),
      quantity: numberOf(count, language),
      amount: priceOf(amount, language),
      each: t('orders.lineEach', {
        quantity: numberOf(count, language),
        unit: product.unit,
        price: money(price),
      }),
      sum: money(amount),
      note:
        moved === null ? undefined : t('orders.priceMoved', { price: priceOf(moved, language) }),
      act: {
        words: t('orders.remove'),
        label: t('orders.removeLine', { name: product.name }),
        onPress: () => removeLine(product.id),
      },
    })),
    ...gone.map((saved) => ({
      key: saved.productId,
      name: `${saved.code} · ${saved.name}`,
      unit: saved.unit,
      price: priceOf(saved.price, language),
      quantity: numberOf(saved.quantity, language),
      amount: priceOf(saved.amount, language),
      each: t('orders.lineEach', {
        quantity: numberOf(saved.quantity, language),
        unit: saved.unit,
        price: money(saved.price),
      }),
      sum: money(saved.amount),
      note: t('orders.productGone', { code: saved.code }),
      act: {
        words: t('orders.remove'),
        label: t('orders.removeLine', { name: saved.name }),
        onPress: () => removeLine(saved.productId),
      },
    })),
  ];
  const customerHeld = (order: OrderDoc | null) => customerId === (order?.order.customer.id ?? '');
  const linesHeld = (order: OrderDoc | null) =>
    JSON.stringify(lines) === JSON.stringify(linesOf(order));
  const holds = (order: OrderDoc | null) => customerHeld(order) && linesHeld(order);
  const dirty = !holds(doc);
  const onDirty = existing?.onDirty;
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);
  // A newer order is drawn when nothing was typed, or when what was typed is that order itself (a
  // save just made): then the form follows it.
  if (latest && doc && latest.version !== doc.version && (!dirty || holds(latest))) {
    setDoc(latest);
    setCustomerId(latest.order.customer.id);
    setLines(linesOf(latest));
  }
  const complete = customerId !== '' && lines.length > 0;
  // a moved price is a change a save makes, though nothing was typed
  const worthSaving = dirty || priced.some((line) => line.moved !== null);

  /** A product added twice is one line: its quantity grows. */
  const addLine = () => {
    const kept = lines.find((line) => line.productId === productId);
    const grown = Math.min((kept?.quantity ?? 0) + quantity, QUANTITY_MAX);
    setLines(
      kept
        ? lines.map((line) => (line === kept ? { ...line, quantity: grown } : line))
        : [...lines, { productId, quantity: grown }],
    );
    setProductId('');
    setQuantity(1);
  };

  const save = () =>
    onSave(
      {
        day,
        customerId,
        lines,
        extra: doc?.order.extra ?? {},
        ...(doc ? { version: doc.version } : {}),
      },
      [
        ...(customerHeld(doc) ? [] : ['details']),
        ...(linesHeld(doc) && !priced.some((line) => line.moved !== null) ? [] : ['lines']),
      ],
    );

  // A draft's two sections are the register's rows on a phone; a new order's, which has no register, are plain open rows.
  const sections = (
    <>
      <SectionCard
        fold={existing ? 'details' : undefined}
        record={!existing}
        icon={<IconListDetails size={14} />}
        title={t('orders.details')}
        line={shownDay(day, language)}
      >
        <TextInput label={t('orders.day')} readOnly value={shownDay(day, language)} maw={240} />
        <Select
          label={t('orders.customer')}
          placeholder={t('orders.chooseCustomer')}
          required
          searchable
          value={customerId || null}
          onChange={(value) => setCustomerId(optionId(value))}
          data={customers.map((one) => ({ value: one.id, label: `${one.code} · ${one.name}` }))}
        />
      </SectionCard>
      <SectionCard
        fold={existing ? 'lines' : undefined}
        record={!existing}
        icon={<IconPackage size={14} />}
        title={t('orders.lines')}
        line={linesLine(t, priced.length, money(total))}
      >
        <Group align="flex-end" wrap="wrap">
          <Select
            label={t('orders.product')}
            placeholder={t('orders.chooseProduct')}
            searchable
            value={productId || null}
            onChange={(value) => setProductId(optionId(value))}
            data={products.map((one) => ({
              value: one.id,
              label: `${one.code} · ${one.name} · ${one.unit}`,
            }))}
          />
          <NumberInput
            label={t('orders.quantity')}
            description={t('orders.wholeUnits')}
            allowDecimal={false}
            allowNegative={false}
            min={1}
            max={QUANTITY_MAX}
            w={140}
            value={quantity}
            onChange={(value) => setQuantity(typeof value === 'number' ? value : 1)}
          />
          <ActionButton meaning="other" disabled={productId === ''} onClick={addLine}>
            {t('orders.addLine')}
          </ActionButton>
        </Group>
        {rows.length === 0 ? (
          <Text c="dimmed">{t('orders.noLines')}</Text>
        ) : (
          <RecordLines
            headings={headings}
            lines={rows}
            total={{ label: t('orders.total'), amount: money(total) }}
          />
        )}
      </SectionCard>
    </>
  );
  const submit = (
    <ActionButton
      meaning="main"
      busy={saving}
      wide={phone}
      disabled={!complete || (doc !== null && !worthSaving)}
      onClick={save}
    >
      {t('orders.saveDraft')}
    </ActionButton>
  );
  const main = (
    <Stack gap="lg">
      {phone ? <Stack gap={0}>{sections}</Stack> : sections}
      {phone ? submit : <ActionRow>{submit}</ActionRow>}
    </Stack>
  );
  // On a phone the draft's steps are the quick acts and the danger row of its read (`OrderView`); the form holds none.
  // From 768 the page is one column at every width: the goods table needs the whole width beside the open side menu.
  return phone ? (
    main
  ) : (
    <Stack gap="lg">
      {main}
      {existing && (
        <OrderActions
          page={page}
          doc={existing.doc}
          steps={existing.steps}
          choice={existing.choice}
          unsaved={dirty}
          mayEdit
          mayCancel={existing.mayCancel}
          onTheirs={existing.onTheirs}
        />
      )}
    </Stack>
  );
}

/** The steps an order's page takes, one at a time: what a step that sends or cancels asks of the api, and what the page says when it goes through. Held by the page, since the page draws the steps' card or dialog by its width and a failed step's message and its busy must outlive that. */
function useSteps(page: PageProps, onDoc: (doc: OrderDoc, done: Done) => void) {
  // A send's busy and message are kept apart from a cancel's: on a phone the send's are the dialog's and the
  // cancel's are the page's danger row's, and neither shows the other's.
  const sending = useSave<OrderDoc>(page);
  const cancelling = useSave<OrderDoc>(page);

  async function run(save: typeof sending.run, call: () => Promise<OrderResult>, done: Done) {
    const result = await save(call);
    if (result) onDoc(result.doc, done);
  }
  const send = (doc: OrderDoc, confirming: boolean) => (driverId: string, day: string) =>
    void run(
      sending.run,
      () =>
        confirming
          ? page.api.confirmOrder(doc.order.day, doc.order.id, {
              version: doc.version,
              driverId,
              day,
            })
          : page.api.sendOrder(doc.order.day, doc.order.id, {
              version: doc.version,
              driverId,
              day,
            }),
      confirming ? 'confirmed' : 'sent',
    );
  const cancel = (doc: OrderDoc) => () =>
    void run(
      cancelling.run,
      () => page.api.cancelOrder(doc.order.day, doc.order.id, { version: doc.version }),
      'cancelled',
    );
  // A refusal is said by the page itself (`refusal`): a 403 makes the app read the person again, so the right
  // that was refused may be gone and with it the card or dialog that held the step. The step's own block
  // and dialog say every other outcome.
  const calm = <T extends { outcome: Outcome<OrderDoc> }>(step: T): T => ({
    ...step,
    outcome: step.outcome?.kind === 'forbidden' ? null : step.outcome,
  });
  const quietSending = calm(sending);
  const quietCancelling = calm(cancelling);
  return {
    sending: quietSending,
    cancelling: quietCancelling,
    refusal:
      sending.outcome?.kind === 'forbidden'
        ? ('orders.sendForbidden' as const)
        : cancelling.outcome?.kind === 'forbidden'
          ? ('orders.cancelOrderForbidden' as const)
          : null,
    // from 768 one card reads both: it is busy while either runs and says the one that failed
    busy: sending.busy || cancelling.busy,
    outcome: quietSending.outcome ?? quietCancelling.outcome,
    send,
    cancel,
    clearSend: sending.clear,
    clear: () => {
      sending.clear();
      cancelling.clear();
    },
  };
}
type Steps = ReturnType<typeof useSteps>;

/** The steps an order offers, by its state: a draft is confirmed or cancelled, a confirmed order
 * whose request is gone is sent again, and one that is confirmed is cancelled with its request. On a
 * phone the cancel alone is drawn here (the danger row at the page's end); the other steps are the
 * quick acts' (`OrderQuick`). */
function OrderActions({
  page,
  doc,
  steps,
  choice,
  unsaved,
  mayEdit,
  mayCancel,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  steps: Steps;
  choice: SendChoice;
  /** The form holds changes not saved yet: a confirm would send the version read. */
  unsaved: boolean;
  /** Whoever changes orders: the confirm and the send again are drawn only then. */
  mayEdit: boolean;
  /** Whoever cancels orders: the cancel is drawn only then. */
  mayCancel: boolean;
  onTheirs: (current: OrderDoc | null) => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { order } = doc;
  const { send, cancel } = steps;
  // a phone's block under the quick acts is the cancel's alone; the send's is its dialog's
  const { busy, outcome } = phone ? steps.cancelling : steps;

  return (
    <Stack gap="lg">
      <OutcomeAlert
        outcome={outcome}
        failed={failedWords(
          t,
          t('orders.stepFailed'),
          outcome?.kind === 'failed' ? outcome.detail : null,
        )}
        forbidden={t('orders.cancelOrderForbidden')}
        conflict={t('orders.conflict')}
        onTheirs={onTheirs}
      />
      {mayEdit && !phone && order.state === 'draft' && (
        <SendPanel
          page={page}
          title={t('orders.confirm')}
          submit={t('orders.confirmSubmit')}
          minDay={order.day}
          disabled={unsaved}
          hint={unsaved ? t('orders.saveFirst') : undefined}
          busy={busy}
          choice={choice}
          onSend={send(doc, true)}
        />
      )}
      {mayEdit && !phone && order.state === 'confirmed' && order.request === null && (
        <SendPanel
          page={page}
          title={t('orders.sendAgain')}
          submit={t('orders.sendAgainSubmit')}
          minDay={order.day}
          disabled={false}
          busy={busy}
          choice={choice}
          onSend={send(doc, false)}
        />
      )}
      {mayCancel && (
        <CancelPanel
          title={t('orders.cancelOrder')}
          text={t(order.request ? 'orders.cancelOrderSentText' : 'orders.cancelOrderText')}
          confirm={t('orders.cancelOrderConfirm', { number: order.number })}
          busy={busy}
          onCancel={cancel(doc)}
        />
      )}
    </Stack>
  );
}

/** A step's boxes in a full-screen dialog: the driver and the day, the step's outcome inside it, its main at the foot. */
function SendDialog({
  page,
  title,
  submit,
  minDay,
  busy,
  outcome,
  choice,
  onSend,
  onTheirs,
  onClose,
}: {
  page: PageProps;
  title: string;
  submit: string;
  minDay: string;
  choice: SendChoice;
  busy: boolean;
  outcome: Outcome<OrderDoc>;
  onSend: (driverId: string, day: string) => void;
  onTheirs: (current: OrderDoc | null) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const boxes = useSendBoxes(page, minDay, false, choice);
  const { loaded, drivers, driverId, day, ready } = boxes;
  return (
    <Dialog
      opened
      onClose={onClose}
      title={title}
      acts={
        drivers.length > 0
          ? {
              main: {
                label: submit,
                onClick: () => ready && onSend(driverId, day),
                disabled: !ready,
                busy,
              },
            }
          : undefined
      }
    >
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        <SendForm {...boxes} />
      </Loaded>
      <OutcomeAlert
        outcome={outcome}
        failed={failedWords(
          t,
          t('orders.stepFailed'),
          outcome?.kind === 'failed' ? outcome.detail : null,
        )}
        forbidden={t('orders.sendForbidden')}
        conflict={t('orders.conflict')}
        onTheirs={onTheirs}
      />
    </Dialog>
  );
}

/** A phone's quick acts under the order's card: the call where the customer's number is held, and for whoever may edit (`may`) the step the state allows, which opens its dialog: Confirm on a draft that is read (not while it is edited), Send again on a confirmed order whose request is gone. */
function OrderQuick({
  page,
  doc,
  may,
  steps,
  choice,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  may: boolean;
  steps: Steps;
  choice: SendChoice;
  onTheirs: (current: OrderDoc | null) => void;
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const { send, clearSend } = steps;
  const { busy, outcome } = steps.sending;
  const { order } = doc;
  const number = order.customer.extra['phone'];
  const call = typeof number === 'string' ? callHref(number) : undefined;
  const confirming = order.state === 'draft';
  const step =
    may && (confirming || (order.state === 'confirmed' && order.request === null))
      ? {
          key: confirming ? 'confirm' : 'send',
          label: t(confirming ? 'orders.confirm' : 'orders.sendAgain'),
          submit: t(confirming ? 'orders.confirmSubmit' : 'orders.sendAgainSubmit'),
        }
      : null;
  const acts: QuickAct[] = [
    ...(call
      ? [
          {
            key: 'call',
            label: t('staff.call'),
            icon: <IconPhone size={ICON_SIZES.button} />,
            href: call,
          },
        ]
      : []),
    ...(step
      ? [
          {
            key: step.key,
            label: step.label,
            icon: confirming ? (
              <IconTruck size={ICON_SIZES.button} />
            ) : (
              <IconRepeat size={ICON_SIZES.button} />
            ),
            onClick: () => setAsking(true),
          },
        ]
      : []),
  ];
  if (acts.length === 0) return null;
  return (
    <>
      <QuickActs label={t('orders.acts')} acts={acts} />
      {step && asking && (
        <SendDialog
          page={page}
          title={step.label}
          submit={step.submit}
          minDay={order.day}
          busy={busy}
          outcome={outcome}
          choice={choice}
          onSend={send(doc, confirming)}
          onTheirs={(current) => {
            setAsking(false);
            clearSend();
            onTheirs(current);
          }}
          onClose={() => {
            setAsking(false);
            clearSend();
          }}
        />
      )}
    </>
  );
}

/** The grey line of the goods' row: how many items and what they come to. */
const linesLine = (t: TFunction, count: number, total: string) =>
  t(count === 1 ? 'orders.linesHeldOne' : 'orders.linesHeld', { count, total });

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

/** The company's lists an order picks from, as the browser's copies of them, each checked at every
 * open (this page has no age line); the form is drawn when both are in. */
function Editor(props: {
  page: PageProps;
  existing: Existing | null;
  saving: boolean;
  onSave: (request: SaveOrderRequest, changed: string[]) => void;
}) {
  const customers = useCopy('customers', props.page, { every: true });
  const products = useCopy('products', props.page, { every: true });
  const status =
    customers.status === 'failed' || products.status === 'failed'
      ? 'failed'
      : customers.data && products.data
        ? 'ready'
        : 'loading';
  return (
    <Loaded
      status={status}
      onRetry={() => {
        customers.reload();
        products.reload();
      }}
    >
      {customers.data && products.data && (
        <FormFields
          {...props}
          customers={customers.data.customers.map((doc) => doc.customer)}
          products={products.data.products.map((doc) => doc.product)}
        />
      )}
    </Loaded>
  );
}

/** The words of a failed save or step: where the BFF named a customer or a product the lists no longer hold (deleted), that record and what to do; else the general failure. */
function failedWords(t: TFunction, general: string, detail: string | null | undefined) {
  const gone = goneOf(detail);
  if (gone === null) return general;
  if (gone.kind === 'customer') return t('orders.customerGone');
  return gone.code === null ? t('orders.lineGone') : t('orders.productGone', { code: gone.code });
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
