import {
  type Customer,
  type Language,
  NOTE_MAX,
  type OrderDoc,
  QUANTITY_MAX,
  sameValue,
  type SavedOrder,
} from '@credo/shared';
import { Stack, Textarea, Title } from '@mantine/core';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { AddLineBox } from './AddLineBox';
import { Fold } from '../components/atoms/Fold';
import { SectionCard } from '../components/organisms/SectionCard';
import { useCopy } from '../copies';
import { TYPE } from '../design-system/tokens';
import { againOver, boxesOf, type Moved } from '../orderFollow';
import { useListFields, useRereadOnRefused } from '../listFields';
import { rewritten } from '../pickGrid';
import { seesPrices } from '../sees';
import { plainNumberOf, quantityOf } from '../number';
import type { PageProps } from '../page';
import { useSave } from '../useSave';
import { useShownInHand } from '../useShownInHand';
import { type FormBoxes, keptLines, type Lines, linesOf, rowInHand } from './orderFormState';
import { NothingPicked } from './NothingPicked';
import { PickingWindow } from './PickingWindow';
import { usePicking } from './usePicking';
import { OrderCorrectLines, type Row, rowsOf } from './OrderCorrectLines';
import { RepackSays } from './RepackSays';
import { OrderMoved, useOrderFollow } from './OrderMoved';
import { MessageContent } from './OrderMessage';
import { heldMessage, MessageBox } from './OrderMessageBoxes';
import { restoredAddRow, restoredEdit } from './keptEdit';
import { useKeepEdit, type useTypedEdit } from './useTypedOrder';
import { RecordPicker } from './RecordPicker';
import { usePickables } from './orderPickables';
import { StepSays } from './StepSays';

const NO_CUSTOMERS: Customer[] = [];

/** The parts of an order the correction's form holds. */
const inForm = ({ part }: Moved) => part === 'line' || part === 'note' || part === 'message';

/**
 * "Sửa đơn" on a confirmed order whose goods are not yet set aside (`correctable`): one press opens the order's lines, each with
 * its quantity to change or its line to remove, a row to add a product (one the order holds takes the new quantity), the
 * note and, where the company takes such orders, what the customer sent. The save puts the order and its waiting delivery right together, and the one who acts next is told. A newer order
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
  const ofProducts = useListFields('products', page);
  const save = useSave<OrderDoc>(page);
  useRereadOnRefused(save.detail);
  const [open, setOpen] = useState(false);
  // Each press of the menu's item opens the form, once.
  const [seen, setSeen] = useState(pressed);
  useEffect(() => {
    onOpen(open);
    return () => onOpen(false);
  }, [open, onOpen]);
  const [rows, setRows] = useState<Row[]>(() => rowsOf(linesOf(doc), language));
  const [note, setNote] = useState(doc.record.note ?? '');
  const [message, setMessage] = useState(doc.record.message?.text ?? '');
  const [productId, setProductId] = useState('');
  const [productText, setProductText] = useState('');
  const [quantityText, setQuantityText] = useState('');
  /** The lines whose ready numbers show: the one last used (`useShownInHand`). */
  const inHandRows = useShownInHand();
  // The order the form was filled from: a save goes out over its version.
  const [drawn, setDrawn] = useState(doc);
  const quantityIn = (row: Row) => {
    const one = quantityOf(row.text, language);
    return one.kind === 'quantity' ? one.value : Number.NaN;
  };
  /** The boxes of the form as it was drawn, with the message as typed. */
  const typedOver = () => {
    const { message: _held, ...was } = boxesOf(drawn);
    return { ...was, ...(message ? { message } : {}) };
  };
  const boxes: FormBoxes = {
    ...typedOver(),
    lines: rows.map((row) => ({
      productId: row.productId,
      quantity: quantityIn(row),
      ...(row.cells ? { cells: row.cells } : {}),
    })),
    note,
  };
  // As the new order's form: cells by a field unticked under the open form go, the figure stays.
  if (open && ofProducts.version !== '') {
    const stillTaken = keptLines(boxes.lines, ofProducts.fields, drawn);
    if (stillTaken.some((line, at) => line !== boxes.lines[at]))
      setRows(
        rows.map((row, at) =>
          stillTaken[at] === boxes.lines[at] ? row : { productId: row.productId, text: row.text },
        ),
      );
  }
  const followed = useOrderFollow({
    drawn: open ? drawn : null,
    latest: doc,
    boxes,
    draw: (next, newer) => {
      setDrawn(newer);
      setNote(next.note);
      setMessage(next.message ?? '');
      setRows(
        next.lines.map(
          (line) =>
            rows.find(
              (row) =>
                row.productId === line.productId &&
                Object.is(quantityIn(row), line.quantity) &&
                sameValue(row.cells, line.cells),
            ) ?? rowsOf([line], language)[0],
        ),
      );
    },
  });
  const list = useMemo(
    () => products.data?.records.map(({ record }) => record) ?? [],
    [products.data],
  );
  const picking = usePicking({
    products: list,
    fields: ofProducts.fields,
    drawn,
    lines: boxes.lines,
    setLines: (next) => setRows(rowsOf(next, language)),
    addRow: {
      productId,
      clear: () => {
        setProductId('');
        setProductText('');
        setQuantityText('');
      },
    },
  });
  // a kept edit with cells waits, while they are read, for what says which of them the save would still take
  const waits =
    (edit.kept?.grid !== undefined || edit.kept?.boxes.lines.some((line) => line.cells) === true) &&
    !(ofProducts.answered && (products.status !== 'loading' || products.paused));
  // The menu and the kept edit's press are drawn while the form is closed alone, so a press finds it closed.
  // A closed form is filled from the order as it opens: what was typed before a cancel, and the last failure, are gone.
  if (seen !== pressed && !waits) {
    setSeen(pressed);
    const back = edit.kept?.from ? restoredEdit(edit.kept, doc, [], language) : null;
    // fields that could not be read say nothing against a cell
    const lines = !back
      ? linesOf(doc)
      : ofProducts.version === ''
        ? back.boxes.lines
        : keptLines(back.boxes.lines, ofProducts.fields, doc);
    setRows(rowsOf(lines, language));
    setNote(back ? back.boxes.note : (doc.record.note ?? ''));
    setMessage((back ? back.boxes.message : doc.record.message?.text) ?? '');
    const grid = back ? edit.kept?.grid : undefined;
    picking.set(grid && { ...grid, texts: rewritten(grid.texts, edit.kept!.language, language) });
    const added = back ? restoredAddRow(edit.kept!.addRow, lines, grid) : undefined;
    setProductId(added?.productId ?? '');
    setProductText(added?.productText ?? '');
    setQuantityText(added?.quantityText ?? '');
    save.clear();
    inHandRows.clear();
    // a correction holds the lines, the note and the message alone
    followed.start(back?.changes.filter(inForm));
    setDrawn(doc);
    setOpen(true);
  }
  const { pickableProducts } = usePickables(NO_CUSTOMERS, list, prices);
  const productOf = (id: string) =>
    drawn.record.lines.find((line) => line.productId === id) ?? list.find((one) => one.id === id);
  const named = (id: string) => {
    const one = productOf(id);
    // a line they removed, kept because it was typed in, of a product since deleted
    return one ? `${one.code} · ${one.name}` : t('orders.movedNone');
  };
  const typed = rows.map((row) => quantityOf(row.text, language));
  const bad = typed.some((one) => one.kind !== 'quantity');
  const asked: Lines = rows.flatMap((row, at) => {
    const one = typed[at];
    return one.kind === 'quantity'
      ? [
          {
            productId: row.productId,
            quantity: one.value,
            ...(row.cells ? { cells: row.cells } : {}),
          },
        ]
      : [];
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
      ? asked.map((line) =>
          line.productId === productId && !line.cells ? { ...line, quantity: held } : line,
        )
      : [...asked, { productId, quantity: held }];
  const noteText = note.trim();
  /** A company that takes no orders by message reads what an order holds, and sends no words. */
  const takesWords = page.byMessage === true;
  const heldWords = drawn.record.message?.text ?? '';
  const words = takesWords ? message.trim() : heldWords;
  const asks = words === heldWords ? undefined : words ? { text: words } : null;
  const changed =
    noteText !== (drawn.record.note ?? '') ||
    asks !== undefined ||
    !sameValue(sent, linesOf(drawn));
  /** A product picked meanwhile (a colleague's save) takes no quantity from the box: its grid opens instead. */
  const picked = () =>
    rows.some((row) => row.productId === productId && row.cells) && picking.start(productId);
  const addRow = () => {
    const text = plainNumberOf(held, language);
    setRows(
      rows.some((row) => row.productId === productId)
        ? rows.map((row) => (row.productId === productId && !row.cells ? { ...row, text } : row))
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
    grid: picking.kept,
    fields: [],
    differs:
      changed ||
      bad ||
      productId !== '' ||
      productText !== '' ||
      quantityText !== '' ||
      picking.open !== null,
  });
  /** "Hủy sửa" and a save both let the kept edit go. */
  const close = () => {
    setOpen(false);
    picking.set(undefined);
    save.clear();
    edit.drop();
  };
  /** The save takes the row in hand first, so that a save that fails keeps it as a line. Refused because the order
   * moved, it goes again by itself where nothing of the form changed; else what changed is said. */
  const press = () => {
    if (inHand && picked()) return;
    if (inHand) addRow();
    const request = {
      version: drawn.v,
      lines: sent,
      // only an order with no products can be saved with none
      ...(sent.length === 0 ? { noLines: true as const } : {}),
      ...(noteText === (drawn.record.note ?? '') ? {} : { note: noteText }),
      ...(asks === undefined ? {} : { message: asks }),
    };
    const mine: FormBoxes = { ...typedOver(), lines: sent, note: noteText };
    const again = (theirs: OrderDoc | null) =>
      theirs?.record.state === 'confirmed' ? againOver(drawn, theirs, mine, inForm) : null;
    void save
      .run(
        async () => {
          const first = await page.api.correctOrder(doc.record.id, request);
          const over = first.kind === 'conflict' ? again(first.current) : null;
          const last = over
            ? await page.api.correctOrder(doc.record.id, { ...request, version: over.version })
            : first;
          if (last.kind === 'conflict') onTheirs(last.current);
          return last;
        },
        // said by the form, line by line, in place of the refusal
        (theirs) => {
          if (!again(theirs)) save.clear();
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
  /** The add row's product where it has something to choose and its line holds nothing picked. */
  const chosenGrid =
    productId !== '' && !rows.find((row) => row.productId === productId)?.cells
      ? picking.gridOf(productId)
      : null;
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
          productFields={ofProducts.fields}
          locked={locked}
        />
        {/* what the products are typed from, while the page under the form is not drawn: with no product the words
            are what is prepared, so their box stands first */}
        {!takesWords && drawn.record.message && <MessageContent message={drawn.record.message} />}
        {takesWords && drawn.record.lines.length === 0 && (
          <MessageBox message={message} onMessage={setMessage} labelled />
        )}
        <Stack gap="xs">
          {rows.length > 0 && (
            <Title order={4} {...TYPE.groupLabel}>
              {t('orders.inOrder', { n: rows.length })}
            </Title>
          )}
          <OrderCorrectLines
            page={page}
            drawn={drawn}
            rows={rows}
            setRows={setRows}
            productOf={productOf}
            named={named}
            picking={picking}
            productFields={ofProducts.fields}
            locked={locked}
            inHandRows={inHandRows}
          />
        </Stack>
        <AddLineBox
          product={
            <RecordPicker
              label={t('orders.product')}
              placeholder={t('orders.chooseProduct')}
              clearable
              records={pickableProducts}
              value={productId}
              onChange={(id) => {
                setProductId(id);
                if (id !== '') picking.start(id);
              }}
              onText={setProductText}
              text={productText}
              noMatch={t('lists.products.noMatch')}
            />
          }
          unpicked={
            chosenGrid && (
              <NothingPicked
                names={chosenGrid.names}
                product={named(productId)}
                disabled={locked}
                onPick={() => picking.start(productId)}
              />
            )
          }
          text={quantityText}
          onText={setQuantityText}
          onEnter={() => undefined}
          onLeave={() => undefined}
          bad={badQuantity}
          picks={page.quantityPicks}
          disabled={!inHand || badQuantity}
          onAdd={() => {
            if (!picked()) addRow();
          }}
        />
        {takesWords && drawn.record.lines.length > 0 && (
          <Fold
            title={t('orders.message')}
            titleProps={TYPE.rowTitle}
            line={heldMessage(t, message)}
          >
            <MessageBox message={message} onMessage={setMessage} labelled={false} />
          </Fold>
        )}
        <Textarea
          label={t('orders.note')}
          rows={3}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
        {/* nothing while a grid is open, whose figures are not the lines' yet */}
        {!locked && !bad && !badProduct && !badQuantity && !picking.open && (
          <RepackSays page={page} doc={doc} sent={sent} message={asks} />
        )}
        <ActionRow>
          <ActionButton
            meaning="main"
            busy={save.busy}
            disabled={
              locked ||
              bad ||
              badProduct ||
              badQuantity ||
              !changed ||
              (rows.length === 0 && drawn.record.lines.length > 0)
            }
            onClick={press}
          >
            {t('orders.correctSave')}
          </ActionButton>
          <ActionButton meaning="other" onClick={close}>
            {t('person.stopEdit')}
          </ActionButton>
        </ActionRow>
      </Stack>
      <PickingWindow picking={picking} picks={page.quantityPicks} locked={locked} />
    </SectionCard>
  );
}
