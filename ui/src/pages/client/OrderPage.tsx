import {
  can,
  type Customer,
  type Language,
  type OrderDoc,
  QUANTITY_MAX,
  type Product,
  type SaveOrderRequest,
} from '@credo/shared';
import { Anchor, Group, NumberInput, Select, Stack, Table, Text, TextInput } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { TableScroll } from '../../components/atoms/TableScroll';
import {
  IconListDetails,
  IconPackage,
  IconPhone,
  IconRepeat,
  IconTruck,
} from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import type { OrderResult } from '../../api';
import { DetailColumns } from '../../parts/DetailCards';

import { shownDay } from '../../day';
import { numberOf, priceOf, useMoney } from '../../number';
import { Loaded } from '../../frame/Loaded';
import {
  CancelPanel,
  CustomerBlock,
  LinesTable,
  OutcomeAlert,
  SendForm,
  SendPanel,
  useSendBoxes,
} from '../../parts/OrderParts';
import { useCopy } from '../../copies';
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
type Done = 'saved' | 'confirmed' | 'sent' | 'cancelled';

/** An order already saved, with what its page does when a step goes through and when someone's
 * newer record is asked for. */
type Existing = {
  doc: OrderDoc;
  onDoc: (doc: OrderDoc, done: Done) => void;
  onTheirs: (current: OrderDoc | null) => void;
};

type Lines = { productId: string; quantity: number }[];

const linesOf = (doc: OrderDoc | null): Lines =>
  doc?.order.lines.map(({ productId, quantity }) => ({ productId, quantity })) ?? [];

/** The draft's customer and lines as the form edits them. A line already saved is drawn at the price
 * it was saved at, as Confirm will copy it, and marked when its product's price has moved since,
 * since a save takes the new one; a line added now is drawn at the list's price. */
function FormFields({
  page,
  existing,
  customers,
  products,
}: {
  page: PageProps;
  /** The draft being changed and what its page does with a save; none for a new order. */
  existing: Existing | null;
  customers: Customer[];
  products: Product[];
}) {
  const latest = existing?.doc ?? null;
  // The order the form was drawn from: a save goes out over its version, never over a newer one that
  // landed under the form while someone typed, so that meets the conflict instead of overwriting.
  const [doc, setDoc] = useState(latest);
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const navigate = useNavigate();
  const phone = usePhone();
  const day = doc?.order.day ?? page.today();
  const [customerId, setCustomerId] = useState(doc?.order.customer.id ?? '');
  const [lines, setLines] = useState<Lines>(() => linesOf(doc));
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState<number>(1);
  const { busy: saving, outcome, run } = useSave<OrderDoc>(page);

  const priced = lines.flatMap((line) => {
    const product = products.find((one) => one.id === line.productId);
    if (!product) return [];
    const saved = doc?.order.lines.find((one) => one.productId === line.productId)?.price;
    const price = saved ?? product.price;
    const moved = price === product.price ? null : product.price;
    return [{ ...line, product, price, moved, amount: price * line.quantity }];
  });
  const total = priced.reduce((sum, line) => sum + line.amount, 0);
  const holds = (order: OrderDoc | null) =>
    customerId === (order?.order.customer.id ?? '') &&
    JSON.stringify(lines) === JSON.stringify(linesOf(order));
  const dirty = !holds(doc);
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

  async function save() {
    const request: SaveOrderRequest = { day, customerId, lines, extra: doc?.order.extra ?? {} };
    if (!existing) {
      const made = await run(async () => ({
        kind: 'done' as const,
        doc: await page.api.createOrder(request),
      }));
      if (made) void navigate(`/orders/${made.doc.order.day}/${made.doc.order.id}`);
      return;
    }
    const result = await run(() =>
      page.api.saveOrder(day, existing.doc.order.id, { ...request, version: doc!.version }),
    );
    if (result) existing.onDoc(result.doc, 'saved');
  }

  const main = (
    <Stack gap="lg">
      <OutcomeAlert
        outcome={outcome}
        failed={t('orders.saveFailed')}
        conflict={t('orders.conflict')}
        // Only a save of an order already made can meet a newer one.
        onTheirs={(current) => existing!.onTheirs(current)}
      />
      <SectionCard icon={<IconListDetails size={14} />} title={t('orders.details')}>
        <TextInput label={t('orders.day')} readOnly value={shownDay(day, language)} maw={240} />
        <Select
          label={t('orders.customer')}
          placeholder={t('orders.chooseCustomer')}
          required
          searchable
          value={customerId || null}
          onChange={(value) => setCustomerId(value as string)}
          data={customers.map((one) => ({ value: one.id, label: `${one.code} · ${one.name}` }))}
        />
      </SectionCard>
      <SectionCard icon={<IconPackage size={14} />} title={t('orders.lines')}>
        <Group align="flex-end" wrap="wrap">
          <Select
            label={t('orders.product')}
            placeholder={t('orders.chooseProduct')}
            searchable
            value={productId || null}
            onChange={(value) => setProductId(value as string)}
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
        {priced.length === 0 ? (
          <Text c="dimmed">{t('orders.noLines')}</Text>
        ) : (
          <TableScroll>
            <Table>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('orders.product')}</Table.Th>
                  <Table.Th>{t('orders.unit')}</Table.Th>
                  <Table.Th ta="right">{t('orders.price')}</Table.Th>
                  <Table.Th ta="right">{t('orders.quantity')}</Table.Th>
                  <Table.Th ta="right">{t('orders.amount')}</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {priced.map(({ product, price, moved, quantity: count, amount }) => (
                  <Table.Tr key={product.id}>
                    <Table.Td>
                      {product.code} · {product.name}
                    </Table.Td>
                    <Table.Td>{product.unit}</Table.Td>
                    <Table.Td ta="right">
                      {priceOf(price, language)}
                      {moved !== null && (
                        <Text size="xs" c="var(--credo-warning-text)">
                          {t('orders.priceMoved', { price: priceOf(moved, language) })}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td ta="right">{numberOf(count, language)}</Table.Td>
                    <Table.Td ta="right">{priceOf(amount, language)}</Table.Td>
                    <Table.Td ta="right">
                      <ActionButton
                        meaning="quiet"
                        label={t('orders.removeLine', { name: product.name })}
                        onClick={() =>
                          setLines(lines.filter((line) => line.productId !== product.id))
                        }
                      >
                        {t('orders.remove')}
                      </ActionButton>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
              <Table.Tfoot>
                <Table.Tr>
                  <Table.Th colSpan={4} ta="right">
                    {t('orders.total')}
                  </Table.Th>
                  <Table.Th ta="right">{money(total)}</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Tfoot>
            </Table>
          </TableScroll>
        )}
      </SectionCard>
      <ActionRow>
        <ActionButton
          meaning="main"
          busy={saving}
          disabled={!complete || (doc !== null && !worthSaving)}
          onClick={() => void save()}
        >
          {t('orders.saveDraft')}
        </ActionButton>
      </ActionRow>
    </Stack>
  );
  // On a phone a draft's steps are the quick acts above the form and the danger row under it, until the draft is read first.
  if (phone && existing) {
    return (
      <Stack gap="lg">
        <OrderQuick page={page} {...existing} may unsaved={dirty} />
        {main}
        <OrderActions page={page} {...existing} unsaved={dirty} />
      </Stack>
    );
  }
  return (
    <DetailColumns
      main={main}
      side={existing && <OrderActions page={page} {...existing} unsaved={dirty} />}
    />
  );
}

/** The steps an order's page takes, one at a time: what a step that sends or cancels asks of the api, and what the page says when it goes through. */
function useSteps(page: PageProps, doc: OrderDoc, onDoc: (doc: OrderDoc, done: Done) => void) {
  const { order } = doc;
  const { busy, outcome, run: save, clear } = useSave<OrderDoc>(page);

  async function run(call: () => Promise<OrderResult>, done: Done) {
    const result = await save(call);
    if (result) onDoc(result.doc, done);
  }
  const send = (confirming: boolean) => (driverId: string, day: string) =>
    void run(
      () =>
        confirming
          ? page.api.confirmOrder(order.day, order.id, { version: doc.version, driverId, day })
          : page.api.sendOrder(order.day, order.id, { version: doc.version, driverId, day }),
      confirming ? 'confirmed' : 'sent',
    );
  const cancel = () =>
    void run(
      () => page.api.cancelOrder(order.day, order.id, { version: doc.version }),
      'cancelled',
    );
  return { busy, outcome, send, cancel, clear };
}

/** The steps an order offers, by its state: a draft is confirmed or cancelled, a confirmed order
 * whose request is gone is sent again, and one that is confirmed is cancelled with its request. On a
 * phone the cancel alone is drawn here (the danger row at the page's end); the other steps are the
 * quick acts' (`OrderQuick`). */
function OrderActions({
  page,
  doc,
  unsaved,
  onDoc,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  /** The form holds changes not saved yet: a confirm would send the version read. */
  unsaved: boolean;
  onDoc: (doc: OrderDoc, done: Done) => void;
  onTheirs: (current: OrderDoc | null) => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { order } = doc;
  const { busy, outcome, send, cancel } = useSteps(page, doc, onDoc);

  return (
    <Stack gap="lg">
      <OutcomeAlert
        outcome={outcome}
        failed={t('orders.stepFailed')}
        conflict={t('orders.conflict')}
        onTheirs={onTheirs}
      />
      {!phone && order.state === 'draft' && (
        <SendPanel
          page={page}
          title={t('orders.confirm')}
          submit={t('orders.confirmSubmit')}
          minDay={order.day}
          disabled={unsaved}
          hint={unsaved ? t('orders.saveFirst') : undefined}
          busy={busy}
          onSend={send(true)}
        />
      )}
      {!phone && order.state === 'confirmed' && order.request === null && (
        <SendPanel
          page={page}
          title={t('orders.sendAgain')}
          submit={t('orders.sendAgainSubmit')}
          minDay={order.day}
          disabled={false}
          busy={busy}
          onSend={send(false)}
        />
      )}
      <CancelPanel
        title={t('orders.cancelOrder')}
        text={t(order.request ? 'orders.cancelOrderSentText' : 'orders.cancelOrderText')}
        confirm={t('orders.cancelOrderConfirm', { number: order.number })}
        busy={busy}
        onCancel={cancel}
      />
    </Stack>
  );
}

/** A step's boxes in a full-screen dialog: the driver and the day, the step's outcome inside it, its main at the foot. */
function SendDialog({
  page,
  title,
  submit,
  minDay,
  disabled,
  hint,
  busy,
  outcome,
  onSend,
  onTheirs,
  onClose,
}: {
  page: PageProps;
  title: string;
  submit: string;
  minDay: string;
  disabled: boolean;
  hint?: string;
  busy: boolean;
  outcome: Outcome<OrderDoc>;
  onSend: (driverId: string, day: string) => void;
  onTheirs: (current: OrderDoc | null) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const boxes = useSendBoxes(page, minDay, disabled);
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
        <SendForm {...boxes} hint={hint} />
      </Loaded>
      <OutcomeAlert
        outcome={outcome}
        failed={t('orders.stepFailed')}
        conflict={t('orders.conflict')}
        onTheirs={onTheirs}
      />
    </Dialog>
  );
}

/** A phone's quick acts under the order's card: the call where the customer's number is held, and for whoever may edit ( `may`) the step the state allows, which opens its dialog: Confirm on a draft, Send again on a confirmed order whose request is gone. */
function OrderQuick({
  page,
  doc,
  may,
  unsaved,
  onDoc,
  onTheirs,
}: {
  page: PageProps;
  doc: OrderDoc;
  may: boolean;
  unsaved: boolean;
  onDoc: (doc: OrderDoc, done: Done) => void;
  onTheirs: (current: OrderDoc | null) => void;
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const { busy, outcome, send, clear } = useSteps(page, doc, onDoc);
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
          disabled={unsaved}
          hint={unsaved ? t('orders.saveFirst') : undefined}
          busy={busy}
          outcome={outcome}
          onSend={send(confirming)}
          onTheirs={(current) => {
            setAsking(false);
            clear();
            onTheirs(current);
          }}
          onClose={() => {
            setAsking(false);
            clear();
          }}
        />
      )}
    </>
  );
}

/** An order read: its customer, lines and total left, its request and the steps its state allows
 * (`steps`, none when there are none) right. On a phone it is the register: the quick acts, then
 * three folded rows (the day and the customer, the goods, the request), then the steps. */
function OrderView({ doc, quick, steps }: { doc: OrderDoc; quick: ReactNode; steps: ReactNode }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  const navigate = useNavigate();
  const money = useMoney();
  const { order } = doc;
  const { request } = order;
  const none = t(order.state === 'confirmed' ? 'orders.notSent' : 'orders.noRequest');
  if (phone) {
    const count = order.lines.length;
    return (
      <>
        {quick}
        <RecordSections editing={false} nothing={t('person.nothingYet')}>
          <SectionCard
            fold
            icon={<IconListDetails size={14} />}
            title={t('orders.details')}
            line={shownDay(order.day, language)}
          >
            <DetailField label={t('orders.day')} value={shownDay(order.day, language)} />
            <CustomerBlock customer={order.customer} />
          </SectionCard>
          <SectionCard
            fold
            icon={<IconPackage size={14} />}
            title={t('orders.lines')}
            line={t(count === 1 ? 'orders.linesHeldOne' : 'orders.linesHeld', {
              count,
              total: money(order.total),
            })}
          >
            <LinesTable lines={order.lines} total={order.total} />
          </SectionCard>
          <SectionCard
            fold
            icon={<IconTruck size={14} />}
            title={t('orders.sentTitle')}
            line={request ? t('orders.byDriver', { name: request.driver.name }) : none}
          >
            {request ? (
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
              <Text c="dimmed">{none}</Text>
            )}
          </SectionCard>
        </RecordSections>
        {steps}
      </>
    );
  }
  return (
    <DetailColumns
      main={
        <Stack gap="lg">
          <SectionCard icon={<IconListDetails size={14} />} title={t('orders.details')}>
            <Text>{t('orders.onDay', { day: shownDay(order.day, language) })}</Text>
            <CustomerBlock customer={order.customer} />
          </SectionCard>
          <SectionCard icon={<IconPackage size={14} />} title={t('orders.lines')}>
            <LinesTable lines={order.lines} total={order.total} />
          </SectionCard>
        </Stack>
      }
      side={
        <Stack gap="lg">
          <SectionCard icon={<IconTruck size={14} />} title={t('orders.sentTitle')}>
            {request ? (
              <Text>
                <Anchor component={Link} to={`/deliveries/${request.day}/${request.id}`}>
                  {request.number}
                </Anchor>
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
      }
    />
  );
}

/** The company's lists an order picks from, as the browser's copies of them, each checked at every
 * open (this page has no age line); the form is drawn when both are in. */
function Editor(props: { page: PageProps; existing: Existing | null }) {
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

/** A new order: the form, and the order's own page once it is saved. */
export function NewOrderPage(page: PageProps) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg">
      <PageHeader title={t('orders.newTitle')} />
      <Editor page={page} existing={null} />
    </Stack>
  );
}

/** An order by its day and id: a draft is changed, confirmed or cancelled by whoever may edit; any
 * other is read, with its request, and offers what its state allows. */
export function OrderPage(page: PageProps) {
  const { day = '', id = '' } = useParams();
  const { t } = useTranslation();
  const loaded = useLoad(['order', day, id], () => page.api.getOrder(day, id), page);
  const [written, setWritten] = useState<OrderDoc | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [resets, setResets] = useState(0);
  const doc = written ?? loaded.data;
  const editor = can(page.user, 'orders.canEdit');
  const phone = usePhone();
  const drafting = doc?.order.state === 'draft' && editor;
  // A pull from the page's top reads the order again while it is read, never over a draft's boxes.
  const pulling = usePullMark(loaded.check, phone && !drafting, t('common.copyRefresh'));

  const onDoc = (next: OrderDoc, what: Done) => {
    // kept where the next visit reads it, so that visit draws this order and not the one before it
    loaded.put(next);
    setWritten(next);
    setDone(what);
  };
  /** Their newer record is shown and the form drawn again from it, or the page reads again when
   * the answer held none. */
  const onTheirs = (current: OrderDoc | null) => {
    setWritten(current);
    setDone(null);
    setResets(resets + 1);
    if (current === null) loaded.reload();
  };

  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {doc && (
        <PageShell
          title={t('orders.orderTitle', { number: doc.order.number })}
          recordStatus={doc.order.state}
          back={{ href: '/orders', children: t('orders.back') }}
          card={{ words: doc.order.customer.name, parent: t('nav.orders') }}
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
          {drafting ? (
            <Editor
              key={`${doc.order.id}:${resets}`}
              page={page}
              existing={{ doc, onDoc, onTheirs }}
            />
          ) : (
            <OrderView
              doc={doc}
              quick={
                phone && (
                  <OrderQuick
                    key={`quick:${doc.version}`}
                    page={page}
                    doc={doc}
                    may={editor}
                    unsaved={false}
                    onDoc={onDoc}
                    onTheirs={onTheirs}
                  />
                )
              }
              steps={
                editor &&
                doc.order.state === 'confirmed' && (
                  <OrderActions
                    key={`steps:${doc.version}`}
                    page={page}
                    doc={doc}
                    unsaved={false}
                    onDoc={onDoc}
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
