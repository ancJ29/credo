import {
  type Customer,
  type Language,
  NOTE_MAX,
  type OrderDoc,
  QUANTITY_MAX,
  repackTo,
  type SavedOrder,
} from '@credo/shared';
import { Stack, Text, Textarea, Title } from '@mantine/core';
import { useEffect, useId, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { FormMessage } from '../components/molecules/FormMessage';
import { AddLineBox } from './AddLineBox';
import { SectionCard } from '../components/organisms/SectionCard';
import { useCopy } from '../copies';
import { useStateWord, useStatusWords } from '../flow';
import { TYPE } from '../design-system/tokens';
import { againOver, boxesOf } from '../orderFollow';
import { seesPrices } from '../sees';
import { plainNumberOf, quantityOf } from '../number';
import type { PageProps } from '../page';
import { useSave } from '../useSave';
import { type FormBoxes, rowInHand } from './orderFormState';
import { OrderMoved, useOrderFollow } from './OrderMoved';
import { restoredEdit, useKeepEdit, type useTypedEdit } from './useTypedOrder';
import { QuantityBox } from './QuantityBox';
import classes from './OrderCorrect.module.css';
import { RecordPicker } from './RecordPicker';
import { usePickables } from './orderPickables';
import { StepSays } from './StepSays';

const NO_CUSTOMERS: Customer[] = [];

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
 * note. The save puts the order and its waiting delivery right together, and the one who acts next is told. A newer order
 * that lands under the open form is followed part by part (`useOrderFollow`): what was typed stays and what changed is
 * said. Once it can no longer be changed (`locked`) the form stays, its save closed.
 */
export function OrderCorrect({
  page,
  doc,
  onDone,
  onTheirs,
  onOpen,
  pressed,
  locked,
  edit,
}: {
  page: PageProps;
  doc: OrderDoc;
  onDone: (saved: SavedOrder) => void;
  onTheirs: (current: OrderDoc) => void;
  /** Told while the form is open (and false once it closes or the part goes): the page's one filled button is its save then. */
  onOpen: (open: boolean) => void;
  /** The head's menu item "Sửa đơn" pressed: each press opens the form (no button is drawn here). */
  pressed: number;
  /** The order can no longer be changed. */
  locked: boolean;
  /** The edit kept on the device: the form opens from it, keeps it and lets it go. */
  edit: ReturnType<typeof useTypedEdit>;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const prices = seesPrices(page.user);
  const products = useCopy('products', page, { every: true });
  const save = useSave<OrderDoc>(page);
  const words = useStatusWords(page);
  const stateWord = useStateWord();
  const linesId = useId();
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
  /** The lines whose ready numbers show: the one last used. */
  const [used, setUsed] = useState<string[]>([]);
  /** A line's box, plus or minus was used. The numbers of the line used before go, and the page scrolls by what they
   * held so that what was pressed stays where it is; where it cannot scroll that far (the page's top), they stay. */
  const use = (id: string, from: Element) => {
    if (used.length === 1 && used[0] === id) return;
    const top = from.getBoundingClientRect().top;
    flushSync(() => setUsed([id]));
    const moved = from.getBoundingClientRect().top - top;
    if (moved === 0) return;
    const view = from.ownerDocument.defaultView!;
    if (view.scrollY + moved >= 0) view.scrollBy(0, moved);
    else setUsed([...used, id]);
  };
  // The order the form was filled from: a save goes out over its version.
  const [drawn, setDrawn] = useState(doc);
  const quantityIn = (row: Row) => {
    const one = quantityOf(row.text, language);
    return one.kind === 'quantity' ? one.value : Number.NaN;
  };
  const boxes: FormBoxes = {
    ...boxesOf(drawn),
    lines: rows.map((row) => ({ productId: row.productId, quantity: quantityIn(row) })),
    note,
  };
  const followed = useOrderFollow({
    drawn: open ? drawn : null,
    latest: doc,
    boxes,
    draw: (next, newer) => {
      setDrawn(newer);
      setNote(next.note);
      setRows(
        next.lines.map(
          ({ productId: id, quantity: number }) =>
            rows.find((row) => row.productId === id && Object.is(quantityIn(row), number)) ?? {
              productId: id,
              text: plainNumberOf(number, language),
            },
        ),
      );
    },
  });
  // A closed form is filled from the order as it opens: what was typed before a cancel, and the last failure, are gone.
  if (seen !== pressed) {
    setSeen(pressed);
    if (!open) {
      const back = edit.kept?.from ? restoredEdit(edit.kept, doc, [], language) : null;
      setRows(
        back
          ? back.boxes.lines.map(({ productId: id, quantity: number }) => ({
              productId: id,
              text: number > 0 ? plainNumberOf(number, language) : '',
            }))
          : rowsOf(doc, language),
      );
      setNote(back ? back.boxes.note : (doc.record.note ?? ''));
      setProductId((back && edit.kept?.addRow.productId) || '');
      setProductText((back && edit.kept?.addRow.productText) || '');
      setQuantityText((back && edit.kept?.addRow.quantityText) || '');
      save.clear();
      setUsed([]);
      // a correction holds the lines and the note alone
      followed.start(back?.changes.filter(({ part }) => part === 'line' || part === 'note'));
      setDrawn(doc);
      setOpen(true);
    }
  }
  const list = useMemo(
    () => products.data?.records.map(({ record }) => record) ?? [],
    [products.data],
  );
  const { pickableProducts } = usePickables(NO_CUSTOMERS, list, prices);
  const named = (id: string) => {
    const one =
      drawn.record.lines.find((line) => line.productId === id) ?? list.find((one) => one.id === id);
    // a line they removed, kept because it was typed in, of a product since deleted
    return one ? `${one.code} · ${one.name}` : t('orders.movedNone');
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
    noteText !== (drawn.record.note ?? '') ||
    JSON.stringify(sent) !==
      JSON.stringify(
        drawn.record.lines.map(({ productId: id, quantity }) => ({ productId: id, quantity })),
      );
  // where the save would take the order: read off the order as it stands now, not as the form opened on it
  const repack =
    page.repackOnCorrect && !locked && !bad && !badProduct && !badQuantity
      ? repackTo(words.flow, doc.record, sent)
      : undefined;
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
  useKeepEdit({
    keep: edit.keep,
    drawn: open ? drawn : null,
    boxes,
    own: {},
    addRow: { productId, productText, quantityText },
    fields: [],
    differs: changed || bad || productId !== '' || productText !== '' || quantityText !== '',
  });
  /** "Hủy sửa" and a save both let the kept edit go. */
  const close = () => {
    setOpen(false);
    save.clear();
    edit.drop();
  };
  /** The save takes the row in hand first, so that a save that fails keeps it as a line. Refused because the order
   * moved, it goes again by itself where nothing of the form changed; else what changed is said. */
  const press = () => {
    if (inHand) addRow();
    const request = {
      version: drawn.v,
      lines: sent,
      ...(noteText === (drawn.record.note ?? '') ? {} : { note: noteText }),
    };
    const mine: FormBoxes = { ...boxesOf(drawn), lines: sent, note: noteText };
    const again = (theirs: OrderDoc) =>
      theirs.record.state === 'confirmed'
        ? againOver(drawn, theirs, mine, (one) => one.part === 'line' || one.part === 'note')
        : null;
    void save
      .run(
        async () => {
          const first = await page.api.correctOrder(doc.record.id, request);
          const over = first.kind === 'conflict' && first.current ? again(first.current) : null;
          return over
            ? await page.api.correctOrder(doc.record.id, { ...request, version: over.version })
            : first;
        },
        (theirs) => {
          if (!theirs) return;
          // said by the form, line by line, in place of the refusal
          if (!again(theirs)) save.clear();
          onTheirs(theirs);
        },
      )
      .then((done) => {
        if (!done) return;
        close();
        onDone(done.doc);
      });
  };
  const says = (
    <StepSays
      save={save}
      failed={t('orders.correctFailed')}
      forbidden={t('orders.correctForbidden')}
      onTheirs={onTheirs}
    />
  );
  if (!open) {
    return <>{says}</>;
  }
  return (
    // The page ends with it: a phone's row draws no line under, with nothing below.
    <SectionCard record unlined title={t('orders.correct')}>
      <Stack gap="md" data-open-form>
        {says}
        <OrderMoved
          changes={followed.changes}
          docs={[doc, drawn]}
          products={list}
          locked={locked}
        />
        <Stack gap="xs">
          <Title order={4} {...TYPE.groupLabel}>
            {t('orders.inOrder', { n: rows.length })}
          </Title>
          <div className={classes.lines}>
            {rows.map((row, at) => (
              <div
                key={row.productId}
                className={classes.line}
                role="group"
                aria-labelledby={`${linesId}-${row.productId}`}
              >
                <QuantityBox
                  namedBy={`${linesId}-${row.productId}`}
                  before={
                    <Text
                      id={`${linesId}-${row.productId}`}
                      className={classes.name}
                      {...TYPE.bodyStrong}
                    >
                      {named(row.productId)}
                    </Text>
                  }
                  text={row.text}
                  onText={(text) =>
                    setRows(rows.map((one, was) => (was === at ? { ...one, text } : one)))
                  }
                  onEnter={() => undefined}
                  onLeave={() => undefined}
                  onUse={(from) => use(row.productId, from)}
                  bad={typed[at].kind !== 'quantity'}
                  picks={page.quantityPicks}
                  picksShown={used.includes(row.productId)}
                  end
                  act={
                    <ActionButton
                      meaning="quiet"
                      label={t('orders.removeLine', { name: named(row.productId) })}
                      disabled={rows.length === 1}
                      onClick={() => setRows(rows.filter((_, was) => was !== at))}
                    >
                      {t('orders.remove')}
                    </ActionButton>
                  }
                />
              </div>
            ))}
          </div>
        </Stack>
        <AddLineBox
          product={
            <RecordPicker
              label={t('orders.product')}
              placeholder={t('orders.chooseProduct')}
              clearable
              records={pickableProducts}
              value={productId}
              onChange={setProductId}
              onText={setProductText}
              text={productText}
              noMatch={t('lists.products.noMatch')}
            />
          }
          text={quantityText}
          onText={setQuantityText}
          onEnter={() => undefined}
          onLeave={() => undefined}
          bad={badQuantity}
          picks={page.quantityPicks}
          disabled={!inHand || badQuantity}
          onAdd={addRow}
        />
        <Textarea
          label={t('orders.note')}
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
        {repack && (
          <FormMessage kind="warning">
            {t('orders.correctReturns', {
              status:
                words.of('order', { ...doc.record, status: repack.status }) ??
                stateWord(repack.status),
            })}
          </FormMessage>
        )}
        <ActionRow>
          <ActionButton
            meaning="main"
            busy={save.busy}
            disabled={locked || bad || badProduct || badQuantity || !changed || rows.length === 0}
            onClick={press}
          >
            {t('orders.correctSave')}
          </ActionButton>
          <ActionButton meaning="other" onClick={close}>
            {t('person.stopEdit')}
          </ActionButton>
        </ActionRow>
      </Stack>
    </SectionCard>
  );
}
