import {
  ADDRESS_MAX,
  can,
  type Customer,
  type CustomField,
  type Language,
  type OrderDoc,
  phoneIsValid,
  NAME_MAX,
  NOTE_MAX,
  type Product,
  type SaveOrderRequest,
  addDays,
  ORDER_AHEAD_DAYS,
  ORDER_BEHIND_DAYS,
  orderableOn,
  SEND_AHEAD_DAYS,
  plannableOn,
  totalOf,
} from '@credo/shared';
import {
  buyerOf,
  type Buyer,
  type CopyStart,
  type FormBoxes,
  type Lines,
  heldBy,
  joined,
  rowInHand,
  dayRange,
  pricedLines,
  saveOf,
  STAGES,
  stepOf,
} from './orderFormState';
import { Box, Group, SimpleGrid, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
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
import { seesPrices } from '../sees';
import { plainNumberOf, quantityOf, useMoney } from '../number';
import type { PageProps } from '../page';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import { linesLine, movedOf, useLineHeadings, useLineRow } from './OrderParts';
import { useConfirmsAlone } from './OrderSteps';
import { OrderMoved, useOrderFollow } from './OrderMoved';
import { useListFields } from '../listFields';
import { RecordOwn, useOwnBoxes } from './RecordOwn';
import { ICON_SIZES, TYPE, WIDE_QUERY, WIDTHS } from '../design-system/tokens';
import { AddRecordDialog } from './AddRecordDialog';
import { QuantityBox } from './QuantityBox';
import { linkAlone, MapBox, mapUrlTyped } from './MapBox';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { RecordPicker } from './RecordPicker';
import { usePickables } from './orderPickables';
import {
  type TypedHandle,
  useFormStart,
  useKeepEdit,
  useKeepTyped,
  type useTypedEdit,
} from './useTypedOrder';
import { StartSays } from './UnsavedOrders';

/** An order already saved, with what its page does when a step goes through and when someone's
 * newer record is asked for. */
type Existing = {
  doc: OrderDoc;
  /** The form holds typed changes not saved yet, or no longer does: the page keeps the form, whatever its width, while it does. */
  onDirty: (dirty: boolean) => void;
  /** The edit kept on the device (`useTypedEdit`): what the form starts from, and what keeps and lets go of it. */
  edit?: ReturnType<typeof useTypedEdit>;
};

export { buyerOf, type CopyStart };

/** The window the order's add row opened over it: a customer's or a product's, with what was typed. */
type Adding = { kind: 'customer' | 'product'; typed: string; window: number };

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
  fields,
  saving,
  onSave,
  copy,
  typed: kept,
}: {
  page: PageProps;
  /** A new order started as a copy of another. */
  copy?: CopyStart;
  /** A new order's place on the device. */
  typed?: TypedHandle | undefined;
  /** The draft being changed and what its page does with a step; none for a new order. */
  existing: Existing | null;
  customers: Customer[];
  products: Product[];
  /** The company's own fields of orders. */
  fields: readonly CustomField[];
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
  const wide = useMatches(null, WIDE_QUERY);
  const headings = useLineHeadings();
  // Without the right to see prices the form draws none; the lines keep the prices they hold.
  const prices = seesPrices(page.user);
  /** Whether the company requires a price: a line whose product has none says so. */
  const required = page.pricesRequired !== false;
  const lineRow = useLineRow(prices);
  /** The day the order is typed in: it files, numbers and lists the order. */
  const madeDay = doc?.record.day ?? page.today();
  const found = kept?.found ?? existing?.edit?.kept;
  const start = useFormStart({ doc, found, copy, customers, products, fields });
  /** The order's own date as chosen, none while untouched (it is then the day typed in); '' while the box is cleared. */
  const [orderedPick, setOrderedOn] = useState(start.orderedPick);
  const orderedOn = orderedPick ?? madeDay;
  /** The planned delivery day as the box holds it: '' for none. */
  const [deliverOn, setDeliverOn] = useState(start.deliverOn);
  /** A new order's "Đơn gấp" switch: known as the order is taken; a draft's flag is the order page's press, never this form's. */
  const [urgent, setUrgent] = useState(start.urgent);
  const day = orderedOn;
  const [customerId, setCustomerId] = useState(start.customerId);
  /** The "Khách lẻ" switch: on, the buyer's boxes stand in place of the customer box. */
  const [walkInOn, setWalkInOn] = useState(start.walkInOn);
  /** The walk-in buyer's boxes: kept while the switch is off, never sent then. */
  const [buyer, setBuyer] = useState<Buyer>(start.buyer);
  const nameBox = useRef<HTMLInputElement>(null);
  const [lines, setLines] = useState<Lines>(start.lines);
  const [note, setNote] = useState(start.note);
  const [productId, setProductId] = useState(start.productId);
  /** What the quantity box holds, as typed: nothing until a quantity is typed, which counts as one. */
  const [quantityText, setQuantityText] = useState(start.quantityText);
  const typedQuantity = quantityOf(quantityText, language);
  const [boxLeft, setBoxLeft] = useState(false);
  /** What the product's box holds as text while no product is chosen: a name typed and never chosen is refused, not dropped at the save; its error shows once the box is left. */
  const [productText, setProductText] = useState(start.productText);
  const { inHand, badProduct, badQuantity, quantity } = rowInHand(
    productId,
    productText,
    typedQuantity,
  );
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
  const priced = pricedLines(lines, products, doc);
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
        ...(prices && required && line.price === undefined
          ? { note: t('lists.products.noPrice') }
          : {}),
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
  const { pickableCustomers, pickableProducts } = usePickables(customers, products, prices);
  /** The unit a new product starts with: the last line's, else the last product's by code, else the first word. */
  const lastLine = lines.at(-1);
  const startUnit =
    products.find((one) => one.id === lastLine?.productId)?.unit ??
    products.at(-1)?.unit ??
    t('lists.products.firstUnit');
  const own = useOwnBoxes(fields, doc?.record.extra ?? {}, start.own);
  const boxes: FormBoxes = {
    customerId,
    walkInOn,
    buyer,
    lines,
    note,
    orderedOn,
    deliverOn,
    extra: own.stored,
  };
  const addRowTyped = { productId, productText, quantityText };
  const notInBoxes = { orderedPick, own: own.typedChanges, urgent, copy: start.from };
  const differs = useKeepTyped(kept, boxes, addRowTyped, notInBoxes);
  const held = heldBy(boxes, madeDay);
  const dirty = !held.all(doc) || start.from !== undefined || own.invalid;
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
  // A newer order is followed part by part: what was typed stays, what changed is said.
  const { changes } = useOrderFollow({
    drawn: doc,
    latest,
    boxes,
    own,
    initial: start.changes,
    draw: (next, newer) => {
      setDoc(newer);
      setCustomerId(next.customerId);
      setWalkInOn(next.walkInOn);
      setBuyer(next.buyer);
      setLines(next.lines);
      setNote(next.note);
      setOrderedOn(next.orderedOn);
      setDeliverOn(next.deliverOn);
    },
  });
  const edited = { drawn: doc, boxes, own: own.typedChanges, addRow: addRowTyped, fields };
  useKeepEdit({ keep: existing?.edit?.keep, differs: holding, ...edited });
  /** A draft confirmed or set aside meanwhile: what was typed stays, and nothing is saved. */
  const locked = latest !== null && latest.record.state !== 'draft';
  const urlAlone = linkAlone(buyer.address, buyer.mapUrl, buyerOf(doc?.record.customer).mapUrl);
  const buyerReady =
    buyer.name.trim() !== '' &&
    (buyer.phone === '' || phoneIsValid(buyer.phone)) &&
    mapUrlTyped(buyer.mapUrl) &&
    !urlAlone;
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
    // a refused box, or values too long together, holds the save and is said at the boxes
    if (own.take() === null) return;
    const sent = inHand ? joined(lines, productId, quantity) : lines;
    if (inHand) addLine();
    const { request, changed } = saveOf(boxes, sent, {
      doc,
      madeDay,
      copyFrom: start.from?.id,
      urgent: !existing && urgent,
      repriced,
    });
    onSave(request, changed, confirmNow);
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
  // The quantity and the press stay together, so nothing stands under the box but its words. On a phone the product's box
  // has the whole width over them; from 768 the three share a line where they fit.
  const quantityRow = (
    <Group align="flex-end" wrap="nowrap">
      {quantityBoxField}
      {addButton}
    </Group>
  );
  const addArea = (
    <Box pb={badQuantity && boxLeft ? 'lg' : 0}>
      {phone ? (
        <Stack gap="sm">
          {productPicker}
          {quantityRow}
        </Stack>
      ) : (
        <Group align="flex-end" wrap="wrap">
          {productPicker}
          {quantityRow}
        </Group>
      )}
    </Box>
  );

  const customerPart = (
    <>
      <SettingSwitch
        label={t('orders.walkIn')}
        checked={walkInOn}
        onChange={(on) => {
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
            alone={urlAlone}
          />
        </>
      )}
    </>
  );
  const linesPart = (
    <>
      {addArea}
      {rows.length === 0 ? (
        inHand ? null : (
          <Text {...TYPE.caption}>{t('orders.noLines')}</Text>
        )
      ) : (
        <RecordLines
          headings={headings}
          lines={rows}
          // below 1200 the card is narrower than the table with its unit's column
          unitUnder={!wide}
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
  /** A day box's refusal, with the first and the last day it takes. */
  const range = (key: 'orders.orderDateRange' | 'orders.deliverDateRange') =>
    t(key, dayRange(key, madeDay, orderedOn, language));
  const orderedBox = (
    <DayBox
      label={t('orders.day')}
      w="100%"
      maw={WIDTHS.field}
      minDate={addDays(madeDay, -ORDER_BEHIND_DAYS)}
      maxDate={addDays(madeDay, ORDER_AHEAD_DAYS)}
      value={orderedOn || null}
      onChange={(next) => setOrderedOn(next ?? '')}
      error={orderedOn !== '' && !orderedReady ? range('orders.orderDateRange') : undefined}
    />
  );
  const deliverBox = (
    <DayBox
      label={t('orders.deliverOn')}
      w="100%"
      maw={WIDTHS.field}
      clearable
      minDate={orderedOn || madeDay}
      maxDate={addDays(madeDay, SEND_AHEAD_DAYS)}
      value={deliverOn || null}
      onChange={(next) => setDeliverOn(next ?? '')}
      error={deliverReady ? undefined : range('orders.deliverDateRange')}
    />
  );
  const urgentSwitch = !existing && (
    <SettingSwitch label={t('orders.urgentSwitch')} checked={urgent} onChange={setUrgent} />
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
        failed={badQuantity || badProduct}
      >
        {linesPart}
      </SectionCard>
      {phone && existing ? (
        // A draft's edit on a phone keeps its sections folded, a refused one opening.
        <>
          {fields.length > 0 && (
            <SectionCard
              fold="own"
              title={t('own.title')}
              line={fields.map((field) => field.label[language]).join(', ')}
              failed={own.refused.length > 0 || own.tooLong}
            >
              <RecordOwn own={own} bare />
            </SectionCard>
          )}
          <SectionCard fold="note" title={t('orders.note')} line={note}>
            {noteBox}
          </SectionCard>
        </>
      ) : phone ? (
        <>
          {fields.length > 0 && <RecordOwn own={own} />}
          <Fold title={t('orders.note')} titleProps={TYPE.rowTitle} startOpen={note !== ''} ruled>
            {noteBox}
          </Fold>
        </>
      ) : (
        // From 768 a section is its card, drawn open.
        <>
          {fields.length > 0 && (
            <SectionCard record title={t('own.title')}>
              <RecordOwn own={own} bare />
            </SectionCard>
          )}
          <SectionCard record title={t('orders.note')}>
            {noteBox}
          </SectionCard>
        </>
      )}
    </>
  );
  // A new order may be saved and confirmed at once where the order page's own press on a draft is the plain confirm (a company that confirms first), by whoever may make it.
  const confirmsAlone = useConfirmsAlone(page);
  const confirmNow = !existing && confirmsAlone;
  const cannotSave =
    locked || !complete || badQuantity || badProduct || (doc !== null && !worthSaving);
  // A new order's way out, what was typed dropped; a draft's form has the page's own.
  const cancel = existing ? null : (
    <ActionButton
      meaning="other"
      wide={phone}
      // With something typed the press also keeps it for "Nhập lại".
      {...(kept && differs ? { onClick: kept.cancel } : { to: '/orders' })}
    >
      {t('parts.cancel')}
    </ActionButton>
  );
  const confirmPress = confirmNow && (
    <ActionButton
      meaning="main"
      busy={saving}
      wide={phone}
      disabled={cannotSave}
      onClick={() => save(true)}
    >
      {t('orders.saveOrder')}
    </ActionButton>
  );
  const keepPress = (
    <ActionButton
      meaning={confirmNow ? 'other' : 'main'}
      busy={saving}
      wide={phone}
      disabled={cannotSave}
      onClick={() => save()}
    >
      {t('orders.saveDraft')}
    </ActionButton>
  );
  // On a phone the main act first and "Hủy" last; from 768 "Hủy" first, the main act at the end.
  const submit = phone ? (
    <>
      {confirmPress}
      {keepPress}
    </>
  ) : (
    <>
      {cancel}
      {keepPress}
      {confirmPress}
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
  const step = stepOf(Number(params.get('step')), stageReady);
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
      <RecordOwn own={own} />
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
        <Text {...TYPE.caption}>{t('orders.stepHead', { n: step, count: STAGES })}</Text>
        <Title order={2} {...TYPE.rowTitle}>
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
      {cancel}
    </Stack>
  );
  const main = (
    <Stack gap="lg" data-open-form>
      <StartSays from={start.from} left={start.left} customerGone={start.customerGone} />
      {savedBefore !== null && (
        <FormMessage kind="warning">{t('orders.savedBefore', { name: savedBefore })}</FormMessage>
      )}
      {existing && (
        <OrderMoved
          changes={changes}
          docs={[latest]}
          products={products}
          customers={customers}
          fields={fields}
          locked={locked}
          onClose={() => {
            existing.edit?.drop();
            existing.onDirty(false);
          }}
        />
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
  typed?: TypedHandle | undefined;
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
  // drawn once the fields have answered, read or failed: a box drawn late would lose what stands above it
  const own = useListFields('orders', props.page);
  const status =
    customers.status === 'failed' || products.status === 'failed'
      ? 'failed'
      : customerRecords && productRecords && own.answered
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
        <FormFields
          {...props}
          customers={customerRecords}
          products={productRecords}
          fields={own.fields}
        />
      )}
    </Loaded>
  );
}
