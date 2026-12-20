import {
  ADDRESS_MAX,
  can,
  type Customer,
  customerIdOf,
  isWalkIn,
  type Language,
  normalisePhone,
  type OrderCustomer,
  type OrderDoc,
  type OrderLine,
  phoneIsValid,
  phoneShown,
  addQuantities,
  amountOf,
  NAME_MAX,
  NOTE_MAX,
  QUANTITY_MAX,
  type Product,
  type SaveOrderRequest,
  addDays,
  ORDER_AHEAD_DAYS,
  ORDER_BEHIND_DAYS,
  orderableOn,
  orderDayOf,
  SEND_AHEAD_DAYS,
  plannableOn,
  totalOf,
} from '@credo/shared';
import { Group, SimpleGrid, Stack, Switch, Text, Textarea, TextInput, Title } from '@mantine/core';
import { useNavigate, useSearchParams } from 'react-router';
import { IconListDetails, IconPackage } from '@tabler/icons-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { Fold } from '../components/atoms/Fold';
import { DetailField } from '../components/molecules/DetailField';
import { DayBox } from './DayBox';
import { RecordLines } from '../components/organisms/RecordLines';
import { SectionCard } from '../components/organisms/SectionCard';
import { useCopy } from '../copies';
import { shownDay } from '../day';
import { Loaded } from '../frame/Loaded';
import { textIn } from '../listSheet';
import { seesPrices } from '../sees';
import { plainNumberOf, quantityOf, useMoney } from '../number';
import type { PageProps } from '../page';
import { usePhone } from '../usePhone';
import { linesLine, movedOf, useLineHeadings, useLineRow } from './OrderParts';
import { useConfirmsAlone } from './OrderSteps';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { AddRecordDialog } from './AddRecordDialog';
import { QuantityBox } from './QuantityBox';
import { MapBox, mapUrlTyped } from './MapBox';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { type Pickable, RecordPicker } from './RecordPicker';

/** An order already saved, with what its page does when a step goes through and when someone's
 * newer record is asked for. */
type Existing = {
  doc: OrderDoc;
  /** The form holds typed changes not saved yet, or no longer does: the page keeps the form, whatever its width, while it does. */
  onDirty: (dirty: boolean) => void;
};

/** The stages a new order's form has on a phone: customer, day, products, note. */
const STAGES = 4;

type Lines = { productId: string; quantity: number }[];

/** A walk-in buyer as the four boxes hold them: the phone as its digits. */
export type Buyer = { name: string; phone: string; address: string; mapUrl: string };
const NO_BUYER: Buyer = { name: '', phone: '', address: '', mapUrl: '' };

/** The buyer an order's customer copy holds, as the boxes hold them; none for a customer's copy. */
export const buyerOf = (customer: OrderCustomer | undefined): Buyer =>
  customer && isWalkIn(customer)
    ? {
        name: customer.name,
        phone: normalisePhone(textIn(customer.extra['phone'])),
        address: textIn(customer.extra['address']),
        mapUrl: textIn(customer.extra['mapUrl']),
      }
    : NO_BUYER;

/** What the customer box holds for an order: the customer's id, none for a walk-in buyer (the switch holds that). */
const choiceOf = (customer: OrderCustomer | undefined) =>
  customer ? (customerIdOf(customer) ?? '') : '';

/** Whether an order's buyer is a walk-in ("Khách lẻ"): the switch's start. */
const walkInOf = (customer: OrderCustomer | undefined) =>
  customer !== undefined && isWalkIn(customer);

/** What a new order starts from when it is a copy: the original's customer and lines alone, and where it came from. */
export type CopyStart = {
  customerId: string;
  /** The original's buyer where it was for a walk-in (`customerId` is then empty). */
  walkIn?: Buyer;
  lines: Lines;
  from: { id: string; number: string };
};

/** The window the order's add row opened over it: a customer's or a product's, with what was typed. */
type Adding = { kind: 'customer' | 'product'; typed: string; window: number };

/** A product added twice is one line: its quantity grows, up to the most a line holds. */
function joined(lines: Lines, productId: string, quantity: number): Lines {
  const kept = lines.find((line) => line.productId === productId);
  const grown = Math.min(addQuantities(kept?.quantity ?? 0, quantity), QUANTITY_MAX);
  return kept
    ? lines.map((line) => (line === kept ? { ...line, quantity: grown } : line))
    : [...lines, { productId, quantity: grown }];
}

const noteOf = (doc: OrderDoc | null) => doc?.record.note ?? '';

const linesOf = (doc: OrderDoc | null): Lines =>
  doc?.record.lines.map(({ productId, quantity }) => ({ productId, quantity })) ?? [];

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
  copy,
}: {
  page: PageProps;
  /** A new order started as a copy of another. */
  copy?: CopyStart;
  /** The draft being changed and what its page does with a step; none for a new order. */
  existing: Existing | null;
  customers: Customer[];
  products: Product[];
  saving: boolean;
  /** What the boxes hold (over the version they were drawn from, for a draft) and the rows the save changes. */
  onSave: (
    request: SaveOrderRequest & { copiedFrom?: string; urgent?: true },
    changed: string[],
    /** A new order's "Lưu": the saved draft is confirmed at once, as the order page's own press does; false for the draft's own save. */
    confirmNow?: true,
  ) => void;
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
  // Without the right to see prices the form draws none; the lines keep the prices they hold.
  const prices = seesPrices(page.user);
  /** Whether the company requires a price: a line whose product has none says so. */
  const required = page.prices !== false;
  const lineRow = useLineRow(prices);
  /** The day the order is typed in: it files, numbers and lists the order. */
  const madeDay = doc?.record.day ?? page.today();
  /** The order's own date as the box holds it: a day, or none while the box is cleared. */
  const [orderedOn, setOrderedOn] = useState(doc ? orderDayOf(doc.record) : madeDay);
  /** The planned delivery day as the box holds it: '' for none. */
  const [deliverOn, setDeliverOn] = useState(doc?.record.deliverOn ?? '');
  /** A new order's "Đơn gấp" switch: known as the order is taken; a draft's flag is the order page's press, never this form's. */
  const [urgent, setUrgent] = useState(false);
  const day = orderedOn;
  // A copy keeps the lines whose product still exists and the customer if it still does; the page says how many lines were left out.
  const copied = useMemo(
    () =>
      copy
        ? {
            customerId: customers.some((one) => one.id === copy.customerId) ? copy.customerId : '',
            lines: copy.lines.filter((line) => products.some((one) => one.id === line.productId)),
          }
        : null,
    // The start is read once: the form is the person's from then on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [customerId, setCustomerId] = useState(
    copied?.customerId ?? choiceOf(doc?.record.customer),
  );
  /** The "Khách lẻ" switch: on, the buyer's boxes stand in place of the customer box. */
  const [walkInOn, setWalkInOn] = useState(
    copy?.walkIn !== undefined || walkInOf(doc?.record.customer),
  );
  /** The walk-in buyer's boxes: kept while the switch is off, never sent then. */
  const [buyer, setBuyer] = useState<Buyer>(copy?.walkIn ?? buyerOf(doc?.record.customer));
  const nameBox = useRef<HTMLInputElement>(null);
  const [lines, setLines] = useState<Lines>(() => copied?.lines ?? linesOf(doc));
  const [note, setNote] = useState(noteOf(doc));
  const [productId, setProductId] = useState('');
  /** What the quantity box holds, as typed: nothing until a quantity is typed, which counts as one. */
  const [quantityText, setQuantityText] = useState('');
  const typedQuantity = quantityOf(quantityText, language);
  const quantity = typedQuantity.kind === 'quantity' ? typedQuantity.value : 1;
  /** Text that is no quantity closes the acts that need one; the box says so itself. */
  const badQuantity = typedQuantity.kind === 'bad';
  const [boxLeft, setBoxLeft] = useState(false);
  /** What the product's box holds as text while no product is chosen: a name typed and never chosen is refused, not dropped at the save; its error shows once the box is left. */
  const [productText, setProductText] = useState('');
  const [adding, setAdding] = useState<Adding | null>(null);
  /** The customer or product just chosen was saved by an earlier press of its window, with other content than the last press sent: said above the form. */
  const [savedBefore, setSavedBefore] = useState<string | null>(null);
  /** The window open now (its number), none once it is closed: an add's answer that comes after its window closed, or after another opened, only fills the list. */
  const openWindow = useRef<number | null>(null);
  const windows = useRef(0);
  const open = (kind: Adding['kind'], typed: string) => {
    windows.current += 1;
    openWindow.current = windows.current;
    setAdding({ kind, typed, window: windows.current });
  };
  const close = () => {
    openWindow.current = null;
    setAdding(null);
  };
  const productBox = useRef<HTMLInputElement>(null);
  const quantityBox = useRef<HTMLInputElement>(null);
  /** The focus goes on to the next box once the window over the order has closed. */
  const focusSoon = (box: { current: HTMLInputElement | null }) =>
    window.setTimeout(() => box.current?.focus(), 60);

  const moved = movedOf(doc, products);
  const priced = lines.flatMap((line) => {
    const product = products.find((one) => one.id === line.productId);
    if (!product) return [];
    const price = doc?.record.lines.find((one) => one.productId === line.productId)?.price;
    // A line holds a price and its amount, or neither: a product with no price makes a line with none.
    const saved = price ?? product.price;
    return [
      {
        productId: product.id,
        code: product.code,
        name: product.name,
        unit: product.unit,
        quantity: line.quantity,
        ...(saved === undefined ? {} : { price: saved, amount: amountOf(saved, line.quantity) }),
      } satisfies OrderLine,
    ];
  });
  // a line the form dropped no longer asks to be saved at its new price
  const repriced = priced.some((line) => moved.has(line.productId));
  // The total is drawn only where every line holds a price.
  const total = totalOf(priced);
  const removeLine = (id: string) => setLines(lines.filter((line) => line.productId !== id));
  // A line whose product the list no longer holds is drawn from the line the draft was saved with,
  // after the others and marked, so that it can be removed; it counts in no total.
  const gone = (doc?.record.lines ?? []).filter(
    (saved) =>
      lines.some((line) => line.productId === saved.productId) &&
      !products.some((one) => one.id === saved.productId),
  );
  const rows = [
    ...priced.map((line) =>
      lineRow(line, {
        moved: moved.get(line.productId),
        // While prices are required, a line whose product has no price says so: the save names it.
        ...(required && line.price === undefined ? { note: t('lists.products.noPrice') } : {}),
        act: () => removeLine(line.productId),
      }),
    ),
    ...gone.map((saved) =>
      lineRow(saved, {
        note: t('orders.productGone', { code: saved.code }),
        act: () => removeLine(saved.productId),
      }),
    ),
  ];
  // Each list's lines are made once for the list, never at a key typed: a company may hold ten thousand of each.
  const pickableCustomers = useMemo(
    () => [
      ...customers.map((one): Pickable => {
        const phoneText = phoneShown(textIn(one.extra['phone']));
        return {
          id: one.id,
          name: one.name,
          line: [phoneText, one.code].filter(Boolean).join(' · '),
          words: [one.name, one.code, phoneText, textIn(one.extra['address'])],
          phone: phoneText,
        };
      }),
    ],
    [customers],
  );
  const pickableProducts = useMemo(
    () =>
      products.map((one): Pickable => ({
        id: one.id,
        name: one.name,
        line: `${prices && one.price !== undefined ? t('lists.products.priceLine', { price: money(one.price), unit: one.unit }) : one.unit} · ${one.code}`,
        words: [one.name, one.code, one.unit],
        phone: '',
      })),
    [products, t, money, prices],
  );
  /** The unit a new product starts with: the last line's, else the last product's by code, else the first word. */
  const lastLine = lines.at(-1);
  const startUnit =
    products.find((one) => one.id === lastLine?.productId)?.unit ??
    products.at(-1)?.unit ??
    t('lists.products.firstUnit');
  const buyerHeld = (order: OrderDoc | null) => {
    const kept = buyerOf(order?.record.customer);
    return (
      buyer.name.trim() === kept.name &&
      buyer.phone === kept.phone &&
      buyer.address.trim() === kept.address &&
      buyer.mapUrl.trim() === kept.mapUrl
    );
  };
  const customerHeld = (order: OrderDoc | null) =>
    walkInOn === walkInOf(order?.record.customer) &&
    (walkInOn ? buyerHeld(order) : customerId === choiceOf(order?.record.customer));
  const linesHeld = (order: OrderDoc | null) =>
    JSON.stringify(lines) === JSON.stringify(linesOf(order));
  const noteHeld = (order: OrderDoc | null) => note.trim() === noteOf(order);
  const orderedHeld = (order: OrderDoc | null) =>
    orderedOn === (order ? orderDayOf(order.record) : madeDay);
  const deliverHeld = (order: OrderDoc | null) => deliverOn === (order?.record.deliverOn ?? '');
  const holds = (order: OrderDoc | null) =>
    customerHeld(order) &&
    linesHeld(order) &&
    noteHeld(order) &&
    orderedHeld(order) &&
    deliverHeld(order);
  const dirty = !holds(doc) || copy !== undefined;
  // What the page is told also counts the add row (a product chosen, a quantity typed, not added yet):
  // a person typed it, and a narrowing window must not let it go. The newer-order line below keeps
  // reading `dirty` alone; the steps beside the form also count a product in hand (`inHand`), which a
  // step would drop without a word, and a person who chose one by mistake can empty the box.
  const typedInAddRow = productId !== '' || productText !== '' || quantityText !== '';
  const holding = dirty || typedInAddRow;
  const onDirty = existing?.onDirty;
  useEffect(() => {
    onDirty?.(holding);
    return () => onDirty?.(false);
  }, [holding, onDirty]);
  // A newer order is drawn when nothing was typed, or when what was typed is that order itself (a
  // save just made): then the form follows it.
  if (latest && doc && latest.v !== doc.v && (!dirty || holds(latest))) {
    setDoc(latest);
    setCustomerId(choiceOf(latest.record.customer));
    setWalkInOn(walkInOf(latest.record.customer));
    setBuyer(buyerOf(latest.record.customer));
    setLines(linesOf(latest));
    setNote(noteOf(latest));
    setOrderedOn(orderDayOf(latest.record));
    setDeliverOn(latest.record.deliverOn ?? '');
  }
  // A product chosen and not yet pressed into the list is a line when the order is saved.
  const inHand = productId !== '';
  const badProduct = !inHand && productText.trim() !== '';
  const buyerReady =
    buyer.name.trim() !== '' &&
    (buyer.phone === '' || phoneIsValid(buyer.phone)) &&
    mapUrlTyped(buyer.mapUrl);
  const orderedReady = orderableOn(madeDay, orderedOn);
  const deliverReady = deliverOn === '' || plannableOn(madeDay, orderedOn || madeDay, deliverOn);
  const complete =
    (walkInOn ? buyerReady : customerId !== '') &&
    orderedReady &&
    deliverReady &&
    (lines.length > 0 || inHand);
  // a moved price is a change a save makes, though nothing was typed
  const worthSaving = dirty || repriced || inHand;
  /** The box is left: its text is written anew the way it was understood ("2.5" is "2,5"), without a thousands mark. */
  const leaveQuantity = () => {
    setBoxLeft(true);
    if (typedQuantity.kind === 'quantity')
      setQuantityText(plainNumberOf(typedQuantity.value, language));
  };

  const addLine = () => {
    setLines(joined(lines, productId, quantity));
    setProductId('');
    setQuantityText('');
    setBoxLeft(false);
  };

  /** The save takes the row in hand first, by the rule of "Thêm vào đơn", so that a save that fails keeps it as a line. */
  const save = (confirmNow?: true) => {
    const sent = inHand ? joined(lines, productId, quantity) : lines;
    if (inHand) addLine();
    onSave(
      {
        ...(walkInOn
          ? {
              walkIn: {
                name: buyer.name.trim(),
                ...(buyer.phone ? { phone: buyer.phone } : {}),
                ...(buyer.address.trim() ? { address: buyer.address.trim() } : {}),
                ...(buyer.address.trim() && buyer.mapUrl.trim()
                  ? { mapUrl: buyer.mapUrl.trim() }
                  : {}),
              },
            }
          : { customerId }),
        lines: sent,
        extra: doc?.record.extra ?? {},
        ...(copy ? { copiedFrom: copy.from.id } : {}),
        ...(!existing && urgent ? { urgent: true as const } : {}),
        ...(noteHeld(null) && noteHeld(doc) ? {} : { note: note.trim() }),
        // Sent only where it is set (not the day typed in) or the draft held one, so a body without it is as before.
        ...(orderedOn !== madeDay || doc?.record.orderedOn !== undefined ? { orderedOn } : {}),
        // The plan: '' clears the one a draft held; none and none sends nothing.
        ...(deliverOn !== '' || doc?.record.deliverOn !== undefined ? { deliverOn } : {}),
        ...(doc ? { version: doc.v } : {}),
      },
      [
        ...(customerHeld(doc) && orderedHeld(doc) && deliverHeld(doc) ? [] : ['details']),
        ...(JSON.stringify(sent) === JSON.stringify(linesOf(doc)) && !repriced ? [] : ['lines']),
      ],
      confirmNow,
    );
  };

  const productPicker = (
    <RecordPicker
      label={t('orders.product')}
      placeholder={t('orders.chooseProduct')}
      clearable
      inputRef={productBox}
      records={pickableProducts}
      value={productId}
      onChange={(id) => {
        setProductId(id);
        if (id !== '') focusSoon(quantityBox);
      }}
      onText={setProductText}
      text={productText}
      noMatch={t('lists.products.noMatch')}
      add={
        can(page.user, 'products.canCreate') && prices
          ? {
              bare: t('lists.products.newButton'),
              onAdd: (typed) => open('product', typed),
            }
          : undefined
      }
    />
  );
  const quantityBoxField = (
    <QuantityBox
      inputRef={quantityBox}
      text={quantityText}
      onText={setQuantityText}
      onEnter={() => setBoxLeft(false)}
      onLeave={leaveQuantity}
      bad={badQuantity && boxLeft}
    />
  );
  const addButton = (
    <ActionButton meaning="other" disabled={productId === '' || badQuantity} onClick={addLine}>
      {t('orders.addLine')}
    </ActionButton>
  );
  // On a phone the product's box has the whole width, the quantity and the press share the next line; from 768 the three share one.
  const addRow = phone ? (
    <Stack gap="sm">
      {productPicker}
      <Group align="flex-end" wrap="nowrap">
        {quantityBoxField}
        {addButton}
      </Group>
    </Stack>
  ) : (
    <Group align="flex-end" wrap="wrap">
      {productPicker}
      {quantityBoxField}
      {addButton}
    </Group>
  );

  const customerPart = (
    <>
      <Switch
        label={t('orders.walkIn')}
        checked={walkInOn}
        onChange={(event) => {
          const on = event.currentTarget.checked;
          setWalkInOn(on);
          if (on) window.setTimeout(() => nameBox.current?.focus(), 60);
        }}
      />
      {!walkInOn && (
        <RecordPicker
          label={t('orders.customer')}
          placeholder={t('orders.chooseCustomer')}
          required
          records={pickableCustomers}
          value={customerId}
          onChange={setCustomerId}
          noMatch={t('lists.customers.noMatch')}
          add={
            can(page.user, 'customers.canCreate')
              ? {
                  bare: t('lists.customers.newButton'),
                  onAdd: (typed) => open('customer', typed),
                }
              : undefined
          }
        />
      )}
      {walkInOn && (
        <>
          <TextInput
            ref={nameBox}
            label={t('orders.walkInName')}
            required
            maxLength={NAME_MAX}
            value={buyer.name}
            onChange={(event) => setBuyer({ ...buyer, name: event.currentTarget.value })}
          />
          <PhoneInput
            label={t('lists.columns.phone')}
            value={buyer.phone}
            onChange={(phoneText) => setBuyer({ ...buyer, phone: phoneText })}
          />
          <TextInput
            label={t('lists.columns.address')}
            maxLength={ADDRESS_MAX}
            value={buyer.address}
            onChange={(event) => setBuyer({ ...buyer, address: event.currentTarget.value })}
          />
          <MapBox
            value={buyer.mapUrl}
            onChange={(mapUrl) => setBuyer({ ...buyer, mapUrl })}
            tried
          />
        </>
      )}
    </>
  );
  const linesPart = (
    <>
      {addRow}
      {rows.length === 0 ? (
        inHand ? null : (
          <Text c="dimmed">{t('orders.noLines')}</Text>
        )
      ) : (
        <RecordLines
          headings={headings}
          lines={rows}
          prices={
            prices &&
            // While prices are required the column is drawn, so that a line with no price can say so.
            (required || [...priced, ...gone].some((line) => line.price !== undefined))
          }
          totalShown={total !== undefined}
          total={{ label: t('orders.total'), amount: total === undefined ? '' : money(total) }}
        />
      )}
    </>
  );
  const orderedBox = (
    <DayBox
      label={t('orders.day')}
      w="100%"
      maw={420}
      minDate={addDays(madeDay, -ORDER_BEHIND_DAYS)}
      maxDate={addDays(madeDay, ORDER_AHEAD_DAYS)}
      value={orderedOn || null}
      onChange={(next) => setOrderedOn(next ?? '')}
      error={orderedOn !== '' && !orderedReady ? t('orders.orderDateRefused') : undefined}
    />
  );
  const deliverBox = (
    <DayBox
      label={t('orders.deliverOn')}
      description={t('orders.deliverOnHint')}
      w="100%"
      maw={420}
      clearable
      minDate={orderedOn || madeDay}
      maxDate={addDays(madeDay, SEND_AHEAD_DAYS)}
      value={deliverOn || null}
      onChange={(next) => setDeliverOn(next ?? '')}
      error={!deliverReady ? t('orders.deliverDateRefused') : undefined}
    />
  );
  const urgentSwitch = !existing && (
    <Switch
      label={t('orders.urgentSwitch')}
      checked={urgent}
      onChange={(event) => setUrgent(event.currentTarget.checked)}
    />
  );
  /** The two day boxes: stacked on a phone, side by side from 768; a new order's "Đơn gấp" switch beside them. */
  const dayBoxes = phone ? (
    <Stack gap="md">
      {orderedBox}
      {deliverBox}
      {urgentSwitch}
    </Stack>
  ) : (
    <Stack gap="md">
      <SimpleGrid cols={2}>
        {orderedBox}
        {deliverBox}
      </SimpleGrid>
      {urgentSwitch}
    </Stack>
  );
  const noteBox = (
    <Textarea
      aria-label={t('orders.note')}
      placeholder={t('orders.noteHint')}
      rows={3}
      maxLength={NOTE_MAX}
      value={note}
      onChange={(event) => setNote(event.currentTarget.value)}
    />
  );

  // A draft's two sections are the register's rows on a phone; a new order's, which has no register, are plain open rows.
  const sections = (
    <>
      <SectionCard
        fold={existing ? 'details' : undefined}
        record={!existing}
        icon={<IconListDetails size={ICON_SIZES.inline} />}
        title={t('orders.details')}
        line={orderedReady ? shownDay(day, language) : ''}
      >
        {dayBoxes}
        {customerPart}
      </SectionCard>
      <SectionCard
        fold={existing ? 'lines' : undefined}
        record={!existing}
        icon={<IconPackage size={ICON_SIZES.inline} />}
        title={t('orders.lines')}
        line={linesLine(t, priced.length, prices && total !== undefined ? money(total) : null)}
      >
        {linesPart}
      </SectionCard>
      <Fold
        title={t('orders.note')}
        titleProps={phone ? TYPE.rowTitle : undefined}
        startOpen={note !== ''}
        ruled={phone}
      >
        {noteBox}
      </Fold>
    </>
  );
  // A new order may be saved and confirmed at once where the order page's own press on a draft is the plain confirm (a company that confirms first), by whoever may make it.
  const confirmsAlone = useConfirmsAlone(page);
  const confirmNow = !existing && confirmsAlone;
  const cannotSave = !complete || badQuantity || badProduct || (doc !== null && !worthSaving);
  const submit = (
    <>
      {confirmNow && (
        <ActionButton
          meaning="main"
          busy={saving}
          wide={phone}
          disabled={cannotSave}
          onClick={() => save(true)}
        >
          {t('orders.saveOrder')}
        </ActionButton>
      )}
      <ActionButton
        meaning={confirmNow ? 'other' : 'main'}
        busy={saving}
        wide={phone}
        disabled={cannotSave}
        onClick={() => save()}
      >
        {t('orders.saveDraft')}
      </ActionButton>
    </>
  );
  // A new order on a phone is filled one stage at a time (`?step=N`, one history entry each); a draft's form and any width from 768 are one page.
  const staged = phone && !existing;
  const [params, setParams] = useSearchParams();
  /** The stage's own boxes are valid by the form's rules: what "Tiếp" waits for. */
  const stageReady = [
    walkInOn ? buyerReady : customerId !== '',
    orderedReady && deliverReady,
    (lines.length > 0 || inHand) && !badQuantity && !badProduct,
  ];
  const asked = Number(params.get('step'));
  const wanted = Number.isInteger(asked) && asked >= 1 && asked <= STAGES ? asked : 1;
  // A stage whose earlier ones are not valid (a reload, an address typed) is not shown: the first unfinished one is.
  const step = Math.min(wanted, stageReady.findIndex((ready) => !ready) + 1 || STAGES);
  /** The stages this visit went forward through, so that "Quay lại" can take the history back one. */
  const forward = useRef(0);
  const navigate = useNavigate();
  const goTo = (next: number) => {
    const to = new URLSearchParams(params);
    to.set('step', String(next));
    setParams(to);
  };
  const stageName = [
    t('orders.stage1'),
    t('orders.stage2'),
    t('orders.stage3'),
    t('orders.stage4'),
  ];
  const stageBody = [
    customerPart,
    <Fragment key="day">{dayBoxes}</Fragment>,
    linesPart,
    <>
      {noteBox}
      <Stack gap="xs">
        <DetailField
          label={t('orders.customer')}
          value={
            walkInOn
              ? buyer.name.trim()
              : (customers.find((one) => one.id === customerId)?.name ?? '')
          }
        />
        <DetailField label={t('orders.day')} value={orderedReady ? shownDay(day, language) : ''} />
        <DetailField
          label={t('orders.lines')}
          value={linesLine(t, priced.length, prices && total !== undefined ? money(total) : null)}
        />
      </Stack>
    </>,
  ];
  const stages = (
    <Stack gap="md">
      <Stack gap={2}>
        <Text c="dimmed">{t('orders.stepHead', { n: step, count: STAGES })}</Text>
        <Title order={2} size="h3">
          {stageName[step - 1]}
        </Title>
      </Stack>
      <Stack gap="md">{stageBody[step - 1]}</Stack>
      {step === STAGES ? (
        submit
      ) : (
        <ActionButton
          meaning="main"
          wide
          disabled={!stageReady[step - 1]}
          onClick={() => {
            forward.current += 1;
            goTo(step + 1);
          }}
        >
          {t('orders.stepNext')}
        </ActionButton>
      )}
      {step > 1 && (
        <ActionButton
          meaning="other"
          wide
          onClick={() => {
            if (forward.current > 0) {
              forward.current -= 1;
              void navigate(-1);
            } else goTo(step - 1);
          }}
        >
          {t('orders.stepBack')}
        </ActionButton>
      )}
    </Stack>
  );
  const main = (
    <Stack gap="lg" data-open-form>
      {copy && (
        <Stack gap={4}>
          <Text>{t('orders.copiedFrom', { number: copy.from.number })}</Text>
          {copied && copied.lines.length < copy.lines.length && (
            <FormMessage kind="info">
              {t('orders.copyLeftOut', { count: copy.lines.length - copied.lines.length })}
            </FormMessage>
          )}
        </Stack>
      )}
      {savedBefore !== null && (
        <FormMessage kind="warning">{t('orders.savedBefore', { name: savedBefore })}</FormMessage>
      )}
      {staged ? (
        stages
      ) : (
        <>
          {phone ? <Stack gap={0}>{sections}</Stack> : sections}
          {phone ? submit : <ActionRow>{submit}</ActionRow>}
        </>
      )}
      {adding?.kind === 'customer' && (
        <AddRecordDialog
          kind="customers"
          page={page}
          start={adding.typed}
          onClose={close}
          onAdded={(added, already) => {
            if (openWindow.current !== adding.window) return;
            setSavedBefore(already ? added.record.name : null);
            setCustomerId(added.record.id);
            close();
            focusSoon(productBox);
          }}
        />
      )}
      {adding?.kind === 'product' && (
        <AddRecordDialog
          kind="products"
          page={page}
          start={adding.typed}
          unit={startUnit}
          onClose={close}
          onAdded={(added, already) => {
            if (openWindow.current !== adding.window) return;
            setSavedBefore(already ? added.record.name : null);
            setProductId(added.record.id);
            close();
            focusSoon(quantityBox);
          }}
        />
      )}
    </Stack>
  );
  // The draft's status buttons are the page's row (`OrderStatusRow`), not the form's; `onDirty` tells the page when its confirm waits for a save.
  return main;
}

/** The company's lists an order picks from, as the browser's copies of them, each checked at every
 * open (this page has no age line); the form is drawn when both are in. */
export function Editor(props: {
  page: PageProps;
  existing: Existing | null;
  saving: boolean;
  onSave: (
    request: SaveOrderRequest & { copiedFrom?: string; urgent?: true },
    changed: string[],
    confirmNow?: true,
  ) => void;
  copy?: CopyStart;
}) {
  const customers = useCopy('customers', props.page, { every: true });
  const products = useCopy('products', props.page, { every: true });
  // The same two arrays while the copies stand, whatever draws the page again.
  const customerRecords = useMemo(
    () => customers.data?.records.map(({ record }) => record),
    [customers.data],
  );
  const productRecords = useMemo(
    () => products.data?.records.map(({ record }) => record),
    [products.data],
  );
  const status =
    customers.status === 'failed' || products.status === 'failed'
      ? 'failed'
      : customerRecords && productRecords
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
      {customerRecords && productRecords && (
        <FormFields {...props} customers={customerRecords} products={productRecords} />
      )}
    </Loaded>
  );
}
