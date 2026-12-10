import {
  type Customer,
  type Language,
  type OrderDoc,
  QUANTITY_MAX,
  type Product,
  type SaveOrderRequest,
} from '@credo/shared';
import { Group, NumberInput, Select, Stack, Text, TextInput } from '@mantine/core';
import { IconListDetails, IconPackage } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { RecordLines } from '../components/organisms/RecordLines';
import { SectionCard } from '../components/organisms/SectionCard';
import { useCopy } from '../copies';
import { shownDay } from '../day';
import { Loaded } from '../frame/Loaded';
import { numberOf, priceOf, useMoney } from '../number';
import type { PageProps } from '../page';
import { usePhone } from '../usePhone';
import { OrderActions, type Steps } from './OrderSteps';
import { linesLine, optionId, type SendChoice, useLineHeadings } from './OrderParts';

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

/** The company's lists an order picks from, as the browser's copies of them, each checked at every
 * open (this page has no age line); the form is drawn when both are in. */
export function Editor(props: {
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
