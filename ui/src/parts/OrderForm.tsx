import {
  ADDRESS_MAX,
  can,
  type Customer,
  type CustomField,
  type Language,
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
  addQuantities,
} from '@credo/shared';
import {
  buyerOf,
  type Buyer,
  type CopyStart,
  type Existing,
  type FormBoxes,
  type Lines,
  heldBy,
  joined,
  keptLines,
  rowInHand,
  quantityRow,
  dayRange,
  pricedLines,
  saveOf,
} from './orderFormState';
import { heldMessage, messageHold, OrderMessageBoxes } from './OrderMessageBoxes';
import { useOrderMessage } from './useOrderMessage';
import { OrderReadBack, OrderStages, type Stage } from './OrderStages';
import { SimpleGrid, Stack, Textarea, TextInput } from '@mantine/core';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { IconListDetails, IconPackage } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { DayPick } from './DayPick';
import { SectionCard } from '../components/organisms/SectionCard';
import { useCopy } from '../copies';
import { shownDay } from '../day';
import { Loaded } from '../frame/Loaded';
import { seesPrices } from '../sees';
import { numberOf, plainNumberOf, quantityOf, useMoney } from '../number';
import type { PageProps } from '../page';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import { linesLine, movedOf } from './OrderParts';
import { OrderFormLines } from './OrderFormLines';
import { PickingWindow } from './PickingWindow';
import { usePicking } from './usePicking';
import { useConfirmsAlone } from './OrderSteps';
import { OrderMoved, useOrderFollow } from './OrderMoved';
import { useListFields } from '../listFields';
import { RecordOwn, useOwnBoxes } from './RecordOwn';
import { ICON_SIZES, WIDE_QUERY, WIDTHS } from '../design-system/tokens';
import { AddRecordDialog } from './AddRecordDialog';
import { OrderFormMore } from './OrderFormMore';
import { linkAlone, MapBox, mapUrlTyped } from './MapBox';
import { PinPlace } from './PinPlace';
import { pinAlone, pinOn } from '../pin';
import { oneLineBox } from '../oneLineBox';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { useRecentCustomers } from './recentCustomers';
import { RecordPicker } from './RecordPicker';
import { usePickables } from './orderPickables';
import { type TypedHandle, useFormStart, useKeepEdit, useKeepTyped } from './useTypedOrder';
import { StartSays } from './UnsavedOrders';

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
  productFields,
  judged,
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
  /** The products' own fields, of which those picked on an order make a line's grid. */
  productFields: readonly CustomField[];
  /** `productFields` were read, and so may take cells off a line. */
  judged: boolean;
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
  // Without the right to see prices the form draws none; the lines keep the prices they hold.
  const prices = seesPrices(page.user);
  /** The day the order is typed in: it files, numbers and lists the order. */
  const madeDay = doc?.record.day ?? page.today();
  const found = kept?.found ?? existing?.edit?.kept;
  const start = useFormStart({
    doc,
    found,
    copy,
    customers,
    products,
    fields,
    productFields,
    judged,
    tomorrow: page.deliverTomorrow ? addDays(madeDay, 1) : '',
  });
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
  const byMessage = useOrderMessage(page, doc, start);
  const { noLines } = byMessage;
  const [productId, setProductId] = useState(start.productId);
  /** What the quantity box holds, as typed: nothing until a quantity is typed, which counts as one. */
  const [quantityText, setQuantityText] = useState(start.quantityText);
  const typedQuantity = quantityOf(quantityText, language);
  // a quantity taken up again was left already: a wrong one says so as the form opens
  const [boxLeft, setBoxLeft] = useState(start.quantityText !== '');
  /** What the product's box holds as text while no product is chosen: a name typed and never chosen is refused, not dropped at the save; its error shows once the box is left. */
  const [productText, setProductText] = useState(start.productText);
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
  // A field unticked under the open form takes its cells off the lines, whose save would be refused for ever.
  const stillTaken = judged ? keptLines(lines, productFields, doc) : lines;
  if (stillTaken.some((line, at) => line !== lines[at])) setLines(stillTaken);
  const priced = pricedLines(lines, products, doc, productFields);
  // a line the form dropped no longer asks to be saved at its new price
  const repriced = !noLines && priced.some((line) => moved.has(line.productId));
  // The total is drawn only where every line holds a price.
  const total = totalOf(priced);
  const picking = usePicking({
    products,
    fields: productFields,
    drawn: doc,
    lines,
    setLines,
    addRow: {
      productId,
      clear: () => {
        setProductId('');
        setProductText('');
        setQuantityText('');
        setBoxLeft(false);
      },
    },
    initial: start.grid,
  });
  const row = quantityRow(phone, productId, typedQuantity, language);
  const { inHand, badProduct, badQuantity, quantity } = rowInHand(
    // with no products the add row is not drawn: what it holds counts for nothing
    noLines ? '' : productId,
    noLines ? '' : productText,
    noLines ? quantityOf('', language) : row.counted,
  );
  const { pickableCustomers, pickableProducts } = usePickables(customers, products, prices);
  const recent = useRecentCustomers(customers);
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
    ...(noLines ? { noLines } : {}),
    ...(byMessage.message ? { message: byMessage.message } : {}),
    ...(byMessage.photos.length > 0 ? { photos: [...byMessage.photos] } : {}),
    extra: own.stored,
  };
  const addRowTyped = { productId, productText, quantityText };
  const notInBoxes = {
    orderedPick,
    filledDay: start.filledDay,
    own: own.typedChanges,
    urgent,
    copy: start.from,
    grid: picking.kept,
  };
  const differs = useKeepTyped(kept, boxes, addRowTyped, notInBoxes);
  const held = heldBy(boxes, madeDay);
  const dirty = !held.all(doc) || start.from !== undefined || own.invalid;
  // What the page is told also counts the add row (a product chosen, a quantity typed, not added yet):
  // a person typed it, and a narrowing window must not let it go. The newer-order line below keeps
  // reading `dirty` alone; the steps beside the form also count a product in hand (`inHand`), which a
  // step would drop without a word, and a person who chose one by mistake can empty the box.
  const typedInAddRow = !noLines && (productId !== '' || productText !== '' || quantityText !== '');
  const holding = dirty || typedInAddRow || picking.open !== null;
  const onDirty = existing?.onDirty;
  useEffect(() => {
    onDirty?.(holding);
    return () => onDirty?.(false);
  }, [holding, onDirty]);
  /** What puts each box back: a box with no line here does not compile. */
  const setBox: { [Key in keyof Required<FormBoxes>]: (value: FormBoxes[Key]) => void } = {
    customerId: setCustomerId,
    walkInOn: setWalkInOn,
    buyer: setBuyer,
    lines: setLines,
    note: setNote,
    noLines: (on) => byMessage.setNoLines(on === true),
    message: (words) => byMessage.setMessage(words ?? ''),
    photos: (ids) => byMessage.follow(ids ?? []),
    orderedOn: setOrderedOn,
    deliverOn: setDeliverOn,
    // the own fields' boxes follow by themselves (`useOrderFollow`)
    extra: () => {},
  };
  // A newer order is followed part by part: what was typed stays, what changed is said.
  const { changes } = useOrderFollow({
    drawn: doc,
    latest,
    boxes,
    own,
    initial: start.changes,
    draw: (next, newer) => {
      setDoc(newer);
      const put = <Key extends keyof FormBoxes>(key: Key) => setBox[key](next[key]);
      (Object.keys(setBox) as (keyof FormBoxes)[]).forEach(put);
    },
  });
  const edited = {
    drawn: doc,
    boxes,
    own: own.typedChanges,
    addRow: addRowTyped,
    grid: picking.kept,
    fields,
  };
  useKeepEdit({ keep: existing?.edit?.keep, differs: holding, ...edited });
  /** A draft confirmed or set aside meanwhile: what was typed stays, and nothing is saved. */
  const locked = latest !== null && latest.record.state !== 'draft';
  const urlAlone = linkAlone(buyer.address, buyer.mapUrl, buyerOf(doc?.record.customer).mapUrl);
  const buyerReady =
    buyer.name.trim() !== '' &&
    (buyer.phone === '' || phoneIsValid(buyer.phone)) &&
    mapUrlTyped(buyer.mapUrl) &&
    !urlAlone &&
    !(pinOn(page) && pinAlone(buyer.address, buyer.pin));
  const orderedReady = orderableOn(madeDay, orderedOn);
  const deliverReady = deliverOn === '' || plannableOn(madeDay, orderedOn || madeDay, deliverOn);
  // a moved price is a change a save makes, though nothing was typed
  const worthSaving = dirty || repriced || inHand;
  /** The box is left: its text is written anew the way it was understood ("2.5" is "2,5"), without a thousands mark. */
  const leaveQuantity = () => {
    setBoxLeft(true);
    if (typedQuantity.kind === 'quantity')
      setQuantityText(plainNumberOf(typedQuantity.value, language));
  };

  /** A product picked meanwhile (a colleague's save) takes no quantity from the box: its grid opens instead. */
  const picked = () =>
    lines.some((line) => line.productId === productId && line.cells) && picking.start(productId);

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
    if (inHand && picked()) return;
    const sent = noLines ? [] : inHand ? joined(lines, productId, quantity) : lines;
    if (inHand) addLine();
    const { request, changed } = saveOf(boxes, sent, {
      doc,
      madeDay,
      copyFrom: start.from?.id,
      urgent: !existing && urgent,
      repriced,
      pins: pinOn(page) !== undefined,
    });
    onSave(request, changed, confirmNow);
  };

  const customerPart = (
    <>
      <SettingSwitch
        label={t('orders.walkIn')}
        start={phone}
        checked={walkInOn}
        onChange={(on) => {
          setWalkInOn(on);
          // a phone opens no keyboard by itself: the focus stays on the switch
          if (on && !phone) window.setTimeout(() => nameBox.current?.focus(), 60);
        }}
      />
      {!walkInOn && (
        <RecordPicker
          label={t('orders.customer')}
          placeholder={t('orders.chooseCustomer')}
          required
          records={pickableCustomers}
          recent={recent}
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
          <Textarea
            label={t('lists.columns.address')}
            maxLength={ADDRESS_MAX}
            error={
              pinOn(page) && pinAlone(buyer.address, buyer.pin) ? t('pin.needsAddress') : undefined
            }
            {...oneLineBox(buyer.address, (address) => setBuyer({ ...buyer, address }))}
          />
          <PinPlace
            on={pinOn(page)}
            address={buyer.address}
            pin={buyer.pin}
            onPin={(pin) => setBuyer({ ...buyer, pin })}
            onAddress={(address) => setBuyer((was) => ({ ...was, address }))}
            saved={buyerOf(doc?.record.customer).pin}
          />
          <MapBox
            value={buyer.mapUrl}
            onChange={(mapUrl) => setBuyer({ ...buyer, mapUrl })}
            tried
            alone={urlAlone}
            pins={{
              on: pinOn(page),
              address: buyer.address,
              pin: buyer.pin,
              onPin: (pin) => setBuyer((was) => ({ ...was, pin })),
            }}
          />
        </>
      )}
    </>
  );
  const linesPart = (
    <OrderFormLines
      page={page}
      doc={doc}
      products={products}
      pickableProducts={pickableProducts}
      lines={lines}
      setLines={setLines}
      priced={priced}
      total={total}
      moved={moved}
      prices={prices}
      wide={wide}
      locked={locked}
      picking={picking}
      productBox={productBox}
      productId={productId}
      productText={productText}
      onProduct={(id) => {
        setProductId(id);
        // a product with something to choose opens its grid; any other goes on to the quantity, on a phone at a press
        // alone: there the focus stays on the product's press, and no keyboard opens by itself
        if (id !== '' && !picking.start(id) && !phone) focusSoon(quantityBox);
      }}
      onProductText={setProductText}
      onNewProduct={(typed) => open('product', typed)}
      quantityHidden={row.hidden}
      quantityBox={quantityBox}
      quantityText={quantityText}
      onQuantityText={setQuantityText}
      onQuantityEnter={() => setBoxLeft(false)}
      onQuantityLeave={leaveQuantity}
      quantityBad={badQuantity && boxLeft}
      addDisabled={productId === '' || badQuantity}
      onAdd={() => {
        if (!picked()) addLine();
      }}
      inHand={inHand}
    />
  );
  /** The products' part: the boxes, or where the company takes it, the switch and what the customer sent. */
  const goodsPart = (
    <OrderMessageBoxes
      state={byMessage}
      ruledAbove={lines.length > 0 && (phone || total !== undefined)}
    >
      {linesPart}
    </OrderMessageBoxes>
  );
  /** A day box's refusal, with the first and the last day it takes. */
  const range = (key: 'orders.orderDateRange' | 'orders.deliverDateRange') =>
    t(key, dayRange(key, madeDay, orderedOn, language));
  const orderedBox = (
    <DayPick
      offer="ordered"
      label={t('orders.day')}
      w="100%"
      maw={WIDTHS.field}
      minDate={addDays(madeDay, -ORDER_BEHIND_DAYS)}
      maxDate={addDays(madeDay, ORDER_AHEAD_DAYS)}
      value={orderedOn || null}
      onChange={(next) => setOrderedOn(next ?? '')}
      needed={t('orders.orderDateNeeded')}
      error={orderedOn !== '' && !orderedReady ? range('orders.orderDateRange') : undefined}
    />
  );
  const deliverBox = (
    <DayPick
      offer="delivery"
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
    <SettingSwitch
      label={t('orders.urgentSwitch')}
      start={phone}
      checked={urgent}
      onChange={setUrgent}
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
        // a phone's folded draft names whom the order is for, beside its day
        line={[
          orderedReady ? shownDay(day, language) : '',
          walkInOn
            ? buyer.name.trim()
            : pickableCustomers.find(({ id }) => id === customerId)?.name,
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        {dayBoxes}
        {customerPart}
      </SectionCard>
      <SectionCard
        fold={existing ? 'lines' : undefined}
        record={!existing}
        icon={<IconPackage size={ICON_SIZES.inline} />}
        title={t('orders.lines')}
        line={
          noLines
            ? t('orders.noProducts')
            : linesLine(t, priced.length, prices && total !== undefined ? money(total) : null)
        }
        failed={badQuantity || badProduct}
      >
        {goodsPart}
      </SectionCard>
      <OrderFormMore phone={phone} own={own} note={note} noteBox={noteBox} />
    </>
  );
  /** The products as the save sends them, the row in hand with them: how many, their pieces where all are of one unit,
   * and the total. */
  const sentLine = () => {
    if (noLines) return t('orders.noProducts');
    const sent = inHand
      ? pricedLines(joined(lines, productId, quantity), products, doc, productFields)
      : priced;
    const amount = totalOf(sent);
    const [first] = sent;
    const pieces =
      first && sent.every(({ unit }) => unit === first.unit)
        ? `${numberOf(
            sent.reduce((sum, line) => addQuantities(sum, line.quantity), 0),
            language,
          )} ${first.unit}`
        : null;
    const said = [pieces, prices && amount !== undefined ? money(amount) : null].filter(Boolean);
    return linesLine(t, sent.length, said.join(', ') || null);
  };
  const sentWords = heldMessage(t, byMessage.message, byMessage.photos.length);
  /** A new order's stages on a phone. Each `ready` says its boxes are valid by the form's rules: "Tiếp" waits for its
   * stage's, and a save, at any width, for all of them. */
  const stages: Stage[] = [
    {
      key: 'customer',
      name: t('orders.stage1'),
      ready: walkInOn ? buyerReady : customerId !== '',
      body: customerPart,
    },
    { key: 'day', name: t('orders.stage2'), ready: orderedReady && deliverReady, body: dayBoxes },
    {
      key: 'lines',
      name: t('orders.stage3'),
      ready:
        (noLines || lines.length > 0 || inHand) &&
        !badQuantity &&
        !badProduct &&
        byMessage.making === 0,
      body: goodsPart,
    },
    {
      key: 'note',
      name: t('orders.stage4'),
      ready: true,
      body: (
        <>
          {noteBox}
          <RecordOwn own={own} />
          <OrderReadBack
            customer={
              walkInOn
                ? buyer.name.trim()
                : (customers.find((one) => one.id === customerId)?.name ?? '')
            }
            day={orderedReady ? shownDay(day, language) : ''}
            deliverOn={deliverOn === '' ? '' : shownDay(deliverOn, language)}
            urgent={urgent}
            lines={sentLine()}
            message={sentWords}
          />
        </>
      ),
    },
  ];
  // A new order may be saved and confirmed at once where the order page's own press on a draft is the plain confirm (a company that confirms first), by whoever may make it.
  const confirmsAlone = useConfirmsAlone(page);
  const confirmNow = !existing && confirmsAlone;
  const cannotSave = locked || stages.some(({ ready }) => !ready) || (doc !== null && !worthSaving);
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
  // A new order on a phone is filled one stage at a time (`?step=N`); a draft's form and any width from 768 are one page.
  const staged = phone && !existing;
  const main = (
    <Stack gap="lg" data-open-form>
      <StartSays from={start.from} left={start.left} customerGone={start.customerGone} />
      {savedBefore !== null && (
        <FormMessage kind="warning">{t('orders.savedBefore', { name: savedBefore })}</FormMessage>
      )}
      {existing && (
        <OrderMoved
          changes={changes}
          docs={[existing.doc]}
          products={products}
          customers={customers}
          fields={fields}
          productFields={productFields}
          locked={locked}
          correct={existing.mayCorrect}
          onClose={() => {
            existing.edit?.drop();
            existing.onDirty(false);
          }}
        />
      )}
      {staged ? (
        <OrderStages stages={stages} submit={submit} cancel={cancel} typed={kept} />
      ) : (
        <>
          {phone ? <Stack gap={0}>{sections}</Stack> : sections}
          {phone ? submit : <ActionRow>{submit}</ActionRow>}
        </>
      )}
      <PickingWindow picking={picking} picks={page.quantityPicks} locked={locked} />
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
            // on a phone, back to the product's press: no keyboard by itself
            focusSoon(phone ? productBox : quantityBox);
          }}
        />
      )}
    </Stack>
  );
  // The draft's status buttons are the page's row (`OrderStatusRow`), not the form's; `onDirty` tells the page when its confirm waits for a save.
  return messageHold(byMessage, saving, main);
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
  const ofProducts = useListFields('products', props.page);
  // An order that comes back from the device, or is copied, is drawn over fields that were read: with none its
  // sizes and own values would be left out of the boxes, and the next key would keep it so.
  const { copy, typed, existing } = props;
  const comesBack = !!copy || !!typed?.found || existing?.edit?.came === true;
  const unread = comesBack && own.answered && own.version === '';
  const status =
    customers.status === 'failed' || products.status === 'failed' || unread
      ? 'failed'
      : customerRecords && productRecords && own.answered && ofProducts.answered
        ? 'ready'
        : 'loading';
  return (
    <Loaded
      status={status}
      onRetry={() => {
        customers.reload();
        products.reload();
        if (unread) own.reload();
      }}
    >
      {customerRecords && productRecords && (
        <FormFields
          {...props}
          customers={customerRecords}
          products={productRecords}
          fields={own.fields}
          productFields={ofProducts.fields}
          judged={ofProducts.version !== ''}
        />
      )}
    </Loaded>
  );
}
