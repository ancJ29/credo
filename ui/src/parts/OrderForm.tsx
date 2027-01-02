import {
  ADDRESS_MAX,
  can,
  isUnnamed,
  phoneShown,
  type Customer,
  type CustomField,
  type Language,
  phoneIsValid,
  NAME_MAX,
  NOTE_MAX,
  type Product,
  type SaveOrderRequest,
  addDays,
  orderableOn,
  plannableOn,
  totalOf,
} from '@credo/shared';
import {
  buyerOf,
  type Buyer,
  type CopyStart,
  type Existing,
  type FormBoxes,
  type Lines,
  heldBy,
  unnamedName,
  keptLines,
  figured,
  hasNoProducts,
  pricedLines,
  unitSums,
  saveOf,
} from './orderFormState';
import { messageHold, OrderMessageBoxes } from './OrderMessageBoxes';
import { useOrderMessage } from './useOrderMessage';
import { OrderStages, type Stage, StepsHead, useStages } from './OrderStages';
import { Box, Group, Input, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { IconListDetails, IconPackage, IconPlus } from '@tabler/icons-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { flushSync } from 'react-dom';
import { FormMessage } from '../components/molecules/FormMessage';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { OrderFormDays } from './OrderFormDays';
import { SectionCard } from '../components/organisms/SectionCard';
import { useCopy } from '../copies';
import { shownDay } from '../day';
import { Loaded } from '../frame/Loaded';
import { seesPrices } from '../sees';
import { useMoney } from '../number';
import type { PageProps } from '../page';
import { useMatches } from '../useMatches';
import { linesLine, movedOf } from './OrderParts';
import { OrderFormLines } from './OrderFormLines';
import { useLinePicks } from './useLinePicks';
import { useAddRow } from './useAddRow';
import { useConfirmsAlone } from './OrderSteps';
import { OrderMoved, useOrderFollow } from './OrderMoved';
import { useListFields } from '../listFields';
import { RecordOwn, useOwnBoxes } from './RecordOwn';
import { ICON_SIZES, PHONE_EITHER_WAY_QUERY, TYPE, WIDE_QUERY } from '../design-system/tokens';
import { textIn } from '../listSheet';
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
import { useCopiedNote } from './useCopiedNote';
import { type TypedHandle, useFormStart, useKeepEdit, useKeepTyped } from './useTypedOrder';
import { StartSays } from './UnsavedOrders';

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
  notices,
}: {
  page: PageProps;
  /** A new order started as a copy of another. */
  copy?: CopyStart;
  /** A new order's place on the device. */
  typed?: TypedHandle | undefined;
  notices?: Notices | undefined;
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
  const phone = useMatches(null, PHONE_EITHER_WAY_QUERY);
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
  /** A walk-in may be saved with a phone and no name: the company's rule, and a draft that is so already. */
  const mayUnnamed = page.walkInNoName === true || (doc !== null && isUnnamed(doc.record.customer));
  /** The walk-in's boxes were left: what they lack is said from then on. */
  const [buyerLeft, setBuyerLeft] = useState(false);
  const {
    note,
    setNote,
    copy: keptCopy,
  } = useCopiedNote(start, { walkInOn, customerId, buyer }, mayUnnamed);
  const byMessage = useOrderMessage(page, doc, start);
  /** A new order's note box on a phone, a line until it is asked for; it stays once open, emptied or not. */
  const [noteOpen, setNoteOpen] = useState(note !== '');
  const noteInput = useRef<HTMLTextAreaElement>(null);
  const add = useAddRow(phone, language, start);
  const { productId, productText, quantityText, inHand, badProduct, badQuantity } = add;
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

  const noLines =
    byMessage.switches &&
    hasNoProducts(doc, figured(lines), productId, byMessage.message, byMessage.photos);
  // every product the form has held, in its last words: a line whose product is deleted meanwhile is still drawn
  const [seen, setSeen] = useState({ of: products, all: products });
  if (seen.of !== products) {
    const left = seen.all.filter((was) => !products.some((one) => one.id === was.id));
    setSeen({ of: products, all: [...products, ...left] });
  }
  const moved = movedOf(doc, products);
  // A field unticked under the open form takes its cells off the lines, whose save would be refused for ever.
  const stillTaken = judged ? keptLines(lines, productFields, doc) : lines;
  const taken = stillTaken.some((line, at) => line !== lines[at]);
  if (taken) setLines(stillTaken);
  const priced = pricedLines(lines, products, doc, productFields);
  const repriced = priced.some((line) => moved.has(line.productId));
  // The total is drawn only where every line holds a price.
  const total = totalOf(priced);
  const cards = useLinePicks({
    products,
    fields: productFields,
    drawn: doc,
    lines,
    setLines,
    initial: start.grid,
  });
  // a product with something to choose stands in the order as a card at once: none is ever in hand in the add row
  if (!taken && productId !== '' && cards.has(productId)) {
    cards.take(productId, add.typed.kind === 'quantity' ? add.typed.value : 0);
    add.clear();
  }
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
    copy: keptCopy,
    grid: cards.kept,
  };
  const differs = useKeepTyped(kept, boxes, addRowTyped, notInBoxes);
  const held = heldBy(boxes, madeDay);
  const dirty = !held.all(doc) || start.from !== undefined || own.invalid;
  // What the page is told also counts the add row (a product chosen, a quantity typed, not added yet):
  // a person typed it, and a narrowing window must not let it go. The newer-order line below keeps
  // reading `dirty` alone; the steps beside the form also count a product in hand (`inHand`), which a
  // step would drop without a word, and a person who chose one by mistake can empty the box.
  const typedInAddRow = productId !== '' || productText !== '' || quantityText !== '';
  const holding = dirty || typedInAddRow || cards.blocked;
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
    // never put back: worked out anew from the lines and the message
    noLines: () => {},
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
    // a card with nothing chosen is nothing typed: a line of theirs for its product takes its place
    boxes: { ...boxes, lines: figured(lines) },
    own,
    initial: start.changes,
    draw: (next, newer) => {
      setDoc(newer);
      const put = <Key extends keyof FormBoxes>(key: Key) => setBox[key](next[key]);
      (Object.keys(setBox) as (keyof FormBoxes)[]).forEach(put);
      const theirs = new Set(next.lines.map((line) => line.productId));
      setLines([
        ...next.lines,
        ...lines.filter((line) => line.quantity === 0 && !theirs.has(line.productId)),
      ]);
    },
  });
  const edited = {
    drawn: doc,
    boxes,
    own: own.typedChanges,
    addRow: addRowTyped,
    grid: cards.kept,
    fields,
  };
  useKeepEdit({ keep: existing?.edit?.keep, differs: holding, ...edited });
  /** A draft confirmed or set aside meanwhile: what was typed stays, and nothing is saved. */
  const locked = latest !== null && latest.record.state !== 'draft';
  const urlAlone = linkAlone(buyer.address, buyer.mapUrl, buyerOf(doc?.record.customer).mapUrl);
  const buyerReady =
    (buyer.name.trim() !== '' || (mayUnnamed && buyer.phone !== '')) &&
    (buyer.phone === '' || phoneIsValid(buyer.phone)) &&
    mapUrlTyped(buyer.mapUrl) &&
    !urlAlone &&
    !(pinOn(page) && pinAlone(buyer.address, buyer.pin));
  const orderedReady = orderableOn(madeDay, orderedOn);
  const deliverReady = deliverOn === '' || plannableOn(madeDay, orderedOn || madeDay, deliverOn);
  // a moved price is a change a save makes, though nothing was typed
  const worthSaving = dirty || repriced || inHand;
  const addLine = () => {
    setLines(add.into(lines));
    add.clear();
  };

  /** The save takes the row in hand first, by the rule of "Thêm vào đơn", so that a save that fails keeps it as a line. */
  const save = (confirmNow?: true) => {
    // a refused box, or values too long together, holds the save and is said at the boxes
    if (own.take() === null) return;
    if (inHand) addLine();
    const { request, changed } = asked();
    onSave(request, changed, confirmNow);
  };
  /** What a save sends, the row in hand with it, and the rows it changes. */
  const asked = () =>
    saveOf(boxes, inHand ? add.into(lines) : lines, {
      doc,
      madeDay,
      copyFrom: start.from?.id,
      urgent: !existing && urgent,
      repriced,
      pins: pinOn(page) !== undefined,
      // written into the order: the company's language, whatever the writer reads
      ...(mayUnnamed ? { walkInWord: t('orders.walkIn', { lng: page.companyLanguage }) } : {}),
    });

  const chosen = customers.find((one) => one.id === customerId);
  const chosenPhone = textIn(chosen?.extra['phone']);
  const chosenAddress = textIn(chosen?.extra['address']);
  /** Whom the order is for, as the head and a folded section name them. */
  const buyerNamed =
    buyer.name.trim() ||
    (mayUnnamed && buyer.phone ? unnamedName(t('orders.walkIn'), buyer.phone) : '');
  const customerPart = (
    <Stack gap={0}>
      <Group justify="space-between" wrap="nowrap" gap="sm">
        {/* the box's and the boxes' own labels name them to a reader */}
        <Input.Label labelElement="div" required={!walkInOn} aria-hidden>
          {t('orders.customer')}
        </Input.Label>
        <SettingSwitch
          label={t('orders.walkIn')}
          start
          checked={walkInOn}
          onChange={(on) => {
            setWalkInOn(on);
            // a phone opens no keyboard by itself: the focus stays on the switch
            if (on && !phone) window.setTimeout(() => nameBox.current?.focus(), 60);
          }}
        />
      </Group>
      {!walkInOn && (
        <RecordPicker
          label={t('orders.customer')}
          labelHidden
          strong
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
      {!walkInOn && chosen && (
        <Stack gap={0} mt="xs">
          {chosenPhone === '' && chosenAddress === '' ? (
            <Text {...TYPE.caption}>{t('contact.none')}</Text>
          ) : (
            <>
              <Text {...TYPE.caption}>
                {chosenPhone === '' ? t('contact.noPhone') : phoneShown(chosenPhone)}
              </Text>
              <Text {...TYPE.caption}>
                {chosenAddress === '' ? t('contact.noAddress') : chosenAddress}
              </Text>
            </>
          )}
        </Stack>
      )}
      {walkInOn && (
        <Stack gap="md">
          <Box
            display="contents"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setBuyerLeft(true);
            }}
          >
            <TextInput
              ref={nameBox}
              label={t('orders.walkInName')}
              required={!mayUnnamed}
              maxLength={NAME_MAX}
              value={buyer.name}
              onChange={(event) => setBuyer({ ...buyer, name: event.currentTarget.value })}
            />
            <PhoneInput
              label={t('lists.columns.phone')}
              required={mayUnnamed && buyer.name.trim() === ''}
              value={buyer.phone}
              onChange={(phoneText) => setBuyer({ ...buyer, phone: phoneText })}
              {...(mayUnnamed && buyerLeft && buyer.name.trim() === '' && buyer.phone === ''
                ? { error: t('orders.walkInNeeds') }
                : {})}
            />
          </Box>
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
        </Stack>
      )}
    </Stack>
  );
  const linesPart = (
    <OrderFormLines
      page={page}
      doc={doc}
      products={products}
      seen={seen.all}
      pickableProducts={pickableProducts}
      lines={lines}
      setLines={setLines}
      priced={priced}
      total={total}
      moved={moved}
      prices={prices}
      wide={wide}
      locked={locked}
      cards={cards}
      fields={productFields}
      productBox={productBox}
      productId={productId}
      productText={productText}
      onProduct={(id) => {
        add.setProductId(id);
        // a product with something to choose becomes a card, or opens the one it has; any other goes on to the
        // quantity, on a phone at a press alone: there the focus stays on the product's press, and no keyboard opens
        if (id !== '' && !cards.has(id) && !phone) focusSoon(quantityBox);
      }}
      onProductText={add.setProductText}
      onNewProduct={(typed) => open('product', typed)}
      quantityHidden={add.hidden}
      quantityBox={quantityBox}
      quantityText={quantityText}
      onQuantityText={add.setQuantityText}
      onQuantityEnter={add.enter}
      onQuantityLeave={add.leave}
      quantityBad={add.saysBad}
      addDisabled={productId === '' || badQuantity}
      onAdd={addLine}
      inHand={inHand}
      empty={
        page.byMessage === true
          ? noLines || productId !== '' || lines.length > 0
            ? null
            : t('orders.needsGoods')
          : undefined
      }
    />
  );
  /** The products' part: where the company takes it what the customer sent, and the boxes. */
  const goodsPart = <OrderMessageBoxes state={byMessage}>{linesPart}</OrderMessageBoxes>;
  const dayBoxes = (
    <OrderFormDays
      madeDay={madeDay}
      orderedOn={orderedOn}
      onOrderedOn={setOrderedOn}
      orderedReady={orderedReady}
      deliverOn={deliverOn}
      onDeliverOn={setDeliverOn}
      deliverReady={deliverReady}
      urgent={urgent}
      onUrgent={existing ? undefined : setUrgent}
      mayHaveNoDay={page.deliverTomorrow}
    />
  );
  // A new order on a phone is filled in two steps (`?step=N`); a draft's form and any width from 768 are one page.
  const staged = phone && !existing;
  const noteBox = (
    <Textarea
      ref={noteInput}
      {...(staged
        ? { label: t('orders.note'), autosize: true, minRows: 2 }
        : { 'aria-label': t('orders.note'), rows: 3 })}
      maxLength={NOTE_MAX}
      value={note}
      onChange={(event) => {
        setNoteOpen(true);
        setNote(event.currentTarget.value);
      }}
    />
  );
  // Drawn and focused inside the press, so that a phone opens its keyboard.
  const addNote = () => {
    flushSync(() => setNoteOpen(true));
    noteInput.current!.focus();
  };

  // A draft's two sections are the register's rows on a phone; a new order's, which has no register, are plain open rows.
  const sections = (
    <>
      <SectionCard
        fold={existing ? 'details' : undefined}
        record={!existing}
        icon={<IconListDetails size={ICON_SIZES.inline} />}
        title={t('orders.details')}
        // a phone's folded draft names whom the order is for, beside its day
        line={[orderedReady ? shownDay(day, language) : '', walkInOn ? buyerNamed : chosen?.name]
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
        failed={badQuantity || badProduct || cards.blocked}
      >
        {goodsPart}
      </SectionCard>
      <OrderFormMore phone={phone} own={own} note={note} noteBox={noteBox} />
    </>
  );
  /** A new order's two steps on a phone. Each `ready` says its boxes are valid by the form's rules: "Tiếp" waits for
   * its step's, and a save, at any width, for all of them. */
  const stages: Stage[] = [
    {
      key: 'customer',
      ready: (walkInOn ? buyerReady : customerId !== '') && orderedReady && deliverReady,
      body: (
        <>
          {customerPart}
          {dayBoxes}
        </>
      ),
    },
    {
      key: 'goods',
      ready:
        (noLines || figured(lines).length > 0 || inHand) &&
        !cards.blocked &&
        !badQuantity &&
        !badProduct &&
        byMessage.making === 0,
      body: (
        <>
          {goodsPart}
          {noteOpen || note !== '' ? (
            noteBox
          ) : (
            <ActionButton
              meaning="quiet"
              wide
              icon={<IconPlus size={ICON_SIZES.button} />}
              onClick={addNote}
            >
              {t('orders.addNote')}
            </ActionButton>
          )}
          <RecordOwn own={own} />
        </>
      ),
    },
  ];
  const steps = useStages({ stages, typed: kept });
  // A new order may be saved and confirmed at once where the order page's own press on a draft is the plain confirm (a company that confirms first), by whoever may make it.
  const confirmsAlone = useConfirmsAlone(page);
  const confirmNow = !existing && confirmsAlone;
  const cannotSave = locked || stages.some(({ ready }) => !ready) || (doc !== null && !worthSaving);
  // A new order's way out, what was typed dropped; a draft's form has the page's own.
  const cancel = existing ? null : (
    <ActionButton
      meaning={phone ? 'quietDanger' : 'other'}
      // With something typed the press also keeps it for "Nhập lại".
      {...(kept && differs ? { onClick: kept.cancel } : { to: '/orders' })}
    >
      {t('parts.cancel')}
    </ActionButton>
  );
  // A new order's "Lưu" on a phone says what the order holds, a unit at a time, the row in hand counted.
  const sum = staged ? unitSums(asked().request.lines, products, language) : '';
  // In the steps' foot the presses share one row, which gives each its width.
  const full = phone && !staged;
  const confirmPress = confirmNow && (
    <ActionButton
      meaning="main"
      busy={saving}
      wide={full}
      disabled={cannotSave}
      onClick={() => save(true)}
    >
      {sum === '' ? t('orders.saveOrder') : t('orders.saveSum', { sum })}
    </ActionButton>
  );
  const keepPress = (
    <ActionButton
      meaning={confirmNow ? 'other' : 'main'}
      busy={saving}
      wide={full}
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
  const addedBefore = savedBefore !== null && (
    <FormMessage kind="warning">{t('orders.savedBefore', { name: savedBefore })}</FormMessage>
  );
  // A product chosen and given no figure is no line of the save: said by its name over the save.
  const leftOut = priced.filter(
    (line) => line.quantity === 0 && cards.card(line.productId)?.wrong !== true,
  );
  const leftOutSaid = leftOut.length > 0 && (
    <Stack gap={0}>
      {leftOut.map(({ productId, name }) => (
        <Text key={productId} size="sm" c="var(--credo-warning-text)">
          {t('orders.leftOut', { name })}
        </Text>
      ))}
    </Stack>
  );
  const main = (
    <Stack gap="lg" data-open-form>
      {!staged && <StartSays {...start} />}
      {!staged && addedBefore}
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
        <OrderStages
          steps={steps}
          stages={stages}
          who={{
            name: walkInOn ? buyerNamed : (chosen?.name ?? ''),
            deliverOn,
            // an order typed for another day than today says so where it is saved
            orderedOn: orderedOn === madeDay ? '' : orderedOn,
            urgent,
          }}
          cancel={cancel}
          says={
            <>
              {notices?.says}
              {addedBefore}
            </>
          }
          first={notices?.first}
          start={start}
          save={{
            message: leftOutSaid,
            ...(confirmPress ? { main: confirmPress, quiet: keepPress } : { main: keepPress }),
          }}
        />
      ) : (
        <>
          {phone ? <Stack gap={0}>{sections}</Stack> : sections}
          {leftOutSaid}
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
            add.setProductId(added.record.id);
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

/** What a new order's page says inside the form on a phone, under its head. */
export type Notices = { says: ReactNode; first: ReactNode };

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
  notices?: Notices | undefined;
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
  const form = (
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
  // a phone's new order has its title before the lists are in
  return (
    <>
      {props.notices && status !== 'ready' && <StepsHead />}
      {form}
    </>
  );
}
