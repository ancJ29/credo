import {
  orderDayOf,
  addDays,
  dayCopy,
  DAY_CLOSED,
  type DeliveryDoc,
  type Language,
  madeOn,
  NOTE_MAX,
  type OrderDoc,
  type Product,
  QUANTITY_MAX,
  type SavedOrder,
  SEND_AHEAD_DAYS,
  SEND_BEHIND_DAYS,
} from '@credo/shared';
import { Group, Stack, Text, Textarea } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { FormMessage } from '../components/molecules/FormMessage';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { SectionCard } from '../components/organisms/SectionCard';
import { putDelivery, putDoc, useCopy } from '../copies';
import { shownDay } from '../day';
import { seesPrices } from '../sees';
import { plainNumberOf, quantityOf, useMoney } from '../number';
import type { PageProps } from '../page';
import { useSave } from '../useSave';
import { rowInHand } from './orderFormState';
import { MovePanel } from './OrderParts';
import { QuantityBox } from './QuantityBox';
import classes from './OrderCorrect.module.css';
import { type Pickable, RecordPicker } from './RecordPicker';

/** A line the correction holds: the product and the quantity as typed. */
type Row = { productId: string; text: string };

const rowsOf = (doc: OrderDoc, language: string): Row[] =>
  doc.record.lines.map(({ productId, quantity }) => ({
    productId,
    text: plainNumberOf(quantity, language),
  }));

/**
 * "Sửa đơn" on a confirmed order whose goods are not yet set aside (`correctable`): one press opens the order's lines, each with
 * its quantity to change or its line to remove, a row to add a product (one the order holds takes the new quantity), and the
 * note. The save puts the order and its waiting delivery right together, and the one who acts next is told. Given a newer
 * order the page keeps its own (`onTheirs`).
 */
export function OrderCorrect({
  page,
  doc,
  onDone,
  onTheirs,
  onOpen,
  pressed,
}: {
  page: PageProps;
  doc: OrderDoc;
  onDone: (saved: SavedOrder) => void;
  onTheirs: (current: OrderDoc) => void;
  /** Told while the form is open (and false once it closes or the part goes): the page's one filled button is its save then. */
  onOpen: (open: boolean) => void;
  /** The head's menu item "Sửa đơn" pressed: each press opens the form (no button is drawn here). */
  pressed: number;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const prices = seesPrices(page.user);
  const products = useCopy('products', page, { every: true });
  const save = useSave<OrderDoc>(page);
  const [open, setOpen] = useState(false);
  // Each press of the menu's item opens the form, once.
  const [seen, setSeen] = useState(pressed);
  useEffect(() => {
    onOpen(open);
    return () => onOpen(false);
  }, [open, onOpen]);
  const [rows, setRows] = useState<Row[]>(() => rowsOf(doc, language));
  const [note, setNote] = useState(doc.record.note ?? '');
  const [productId, setProductId] = useState('');
  const [productText, setProductText] = useState('');
  const [quantityText, setQuantityText] = useState('');
  // A closed form is filled from the order as it opens: what was typed before a cancel, and the last failure, are gone.
  if (seen !== pressed) {
    setSeen(pressed);
    if (!open) {
      setRows(rowsOf(doc, language));
      setNote(doc.record.note ?? '');
      setProductId('');
      setProductText('');
      setQuantityText('');
      save.clear();
      setOpen(true);
    }
  }
  const list = useMemo(
    () => products.data?.records.map(({ record }) => record) ?? [],
    [products.data],
  );
  const pickable = useMemo(
    () =>
      list.map((one: Product): Pickable => ({
        id: one.id,
        name: one.name,
        line: `${prices && one.price !== undefined ? t('lists.products.priceLine', { price: money(one.price), unit: one.unit }) : one.unit} · ${one.code}`,
        words: [one.name, one.code, one.unit],
        phone: '',
      })),
    [list, t, money, prices],
  );
  const named = (id: string) => {
    const one =
      doc.record.lines.find((line) => line.productId === id) ?? list.find((one) => one.id === id)!;
    return `${one.code} · ${one.name}`;
  };
  const typed = rows.map((row) => quantityOf(row.text, language));
  const bad = typed.some((one) => one.kind !== 'quantity');
  const asked = rows.flatMap((row, at) => {
    const one = typed[at];
    return one.kind === 'quantity' ? [{ productId: row.productId, quantity: one.value }] : [];
  });
  const { inHand, badProduct, badQuantity, quantity } = rowInHand(
    productId,
    productText,
    quantityOf(quantityText, language),
  );
  const held = Math.min(quantity, QUANTITY_MAX);
  // The lines with the row in hand taken in: a product the order holds takes its quantity, any other is a new line.
  const sent = !inHand
    ? asked
    : asked.some((line) => line.productId === productId)
      ? asked.map((line) => (line.productId === productId ? { ...line, quantity: held } : line))
      : [...asked, { productId, quantity: held }];
  const noteText = note.trim();
  const changed =
    noteText !== (doc.record.note ?? '') ||
    JSON.stringify(sent) !==
      JSON.stringify(
        doc.record.lines.map(({ productId: id, quantity }) => ({ productId: id, quantity })),
      );
  const addRow = () => {
    const text = plainNumberOf(held, language);
    setRows(
      rows.some((row) => row.productId === productId)
        ? rows.map((row) => (row.productId === productId ? { ...row, text } : row))
        : [...rows, { productId, text }],
    );
    setProductId('');
    setProductText('');
    setQuantityText('');
  };
  /** The save takes the row in hand first, so that a save that fails keeps it as a line. */
  const press = () => {
    if (inHand) addRow();
    void save
      .run(() =>
        page.api.correctOrder(doc.record.id, {
          version: doc.v,
          lines: sent,
          ...(noteText === (doc.record.note ?? '') ? {} : { note: noteText }),
        }),
      )
      .then((done) => done && onDone(done.doc));
  };
  const { outcome } = save;
  const says = (
    <SaveMessage
      outcome={outcome?.kind ?? null}
      words={{
        failed: t('orders.correctFailed'),
        forbidden: t('orders.correctForbidden'),
        conflict: t('orders.conflict'),
        reload: t('orders.showTheirs'),
      }}
      onReload={() => outcome?.kind === 'conflict' && outcome.current && onTheirs(outcome.current)}
    />
  );
  if (!open) {
    return <>{says}</>;
  }
  return (
    <SectionCard record title={t('orders.correct')}>
      <Stack gap="md" data-open-form>
        {says}
        {rows.map((row, at) => (
          <Group key={row.productId} align="flex-end" wrap="wrap">
            <Text className={classes.name}>{named(row.productId)}</Text>
            <QuantityBox
              text={row.text}
              onText={(text) =>
                setRows(rows.map((one, was) => (was === at ? { ...one, text } : one)))
              }
              onEnter={() => undefined}
              onLeave={() => undefined}
              bad={typed[at].kind !== 'quantity'}
            />
            <ActionButton
              meaning="quiet"
              label={t('orders.removeLine', { name: named(row.productId) })}
              disabled={rows.length === 1}
              onClick={() => setRows(rows.filter((_, was) => was !== at))}
            >
              {t('orders.remove')}
            </ActionButton>
          </Group>
        ))}
        <Group align="flex-end" wrap="wrap">
          <RecordPicker
            label={t('orders.product')}
            placeholder={t('orders.chooseProduct')}
            clearable
            records={pickable}
            value={productId}
            onChange={setProductId}
            onText={setProductText}
            text={productText}
            noMatch={t('lists.products.noMatch')}
          />
          <QuantityBox
            text={quantityText}
            onText={setQuantityText}
            onEnter={() => undefined}
            onLeave={() => undefined}
            bad={badQuantity}
          />
          <ActionButton meaning="other" disabled={!inHand || badQuantity} onClick={addRow}>
            {t('orders.addLine')}
          </ActionButton>
        </Group>
        <Textarea
          aria-label={t('orders.note')}
          placeholder={t('orders.noteHint')}
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
        <ActionRow>
          <ActionButton
            meaning="main"
            busy={save.busy}
            disabled={bad || badProduct || badQuantity || !changed || rows.length === 0}
            onClick={press}
          >
            {t('orders.correctSave')}
          </ActionButton>
          <ActionButton
            meaning="other"
            onClick={() => {
              setOpen(false);
              save.clear();
            }}
          >
            {t('person.stopEdit')}
          </ActionButton>
        </ActionRow>
      </Stack>
    </SectionCard>
  );
}

/**
 * "Đổi ngày giao" on the page of an order whose delivery waits: the day's box of the delivery's own page (`MovePanel`),
 * over the delivery's version. The delivery's driver is told by the mark the move leaves.
 */
export function OrderMoveDay({ page, doc }: { page: PageProps; doc: DeliveryDoc }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const client = useQueryClient();
  const moving = useSave<DeliveryDoc>(page);
  const [picked, setPicked] = useState<string | null>(null);
  const [movedTo, setMovedTo] = useState<string | null>(null);
  const made = madeOn(doc.record.id) as string;
  const move = async (day: string) => {
    setMovedTo(null);
    const result = await moving.run(() =>
      page.api.moveDelivery(doc.record.id, { version: doc.v, day }),
    );
    if (result) {
      putDelivery(client, result.doc);
      setPicked(null);
      setMovedTo(result.doc.record.day);
    }
  };
  const { outcome } = moving;
  return (
    <>
      {movedTo !== null && (
        <FormMessage kind="success">
          {t('orders.dayMoved', { day: shownDay(movedTo, language) })}
        </FormMessage>
      )}
      <SaveMessage
        outcome={outcome?.kind ?? null}
        words={{
          failed: t(moving.detail === DAY_CLOSED ? 'orders.moveClosed' : 'orders.moveFailed'),
          forbidden: t('orders.moveForbidden'),
          conflict: t('orders.conflict'),
          reload: t('orders.showTheirs'),
        }}
        onReload={() =>
          outcome?.kind === 'conflict' &&
          outcome.current &&
          putDoc(client, dayCopy('deliveries', made), outcome.current)
        }
      />
      <MovePanel
        title={t('orders.moveDay')}
        label={t('orders.moveDayLabel')}
        minDay={[orderDayOf(doc.record.order), addDays(made, -SEND_BEHIND_DAYS)].sort()[1]}
        maxDay={addDays(made, SEND_AHEAD_DAYS)}
        current={doc.record.day}
        day={picked ?? doc.record.day}
        busy={moving.busy}
        filled={false}
        onDay={setPicked}
        onMove={(day) => void move(day)}
      />
    </>
  );
}
