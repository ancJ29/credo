import { can, type OrderDoc, type Product } from '@credo/shared';
import { Group, Stack, Text, Title, VisuallyHidden } from '@mantine/core';
import type { RefObject } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { RecordLines } from '../components/organisms/RecordLines';
import { TYPE } from '../design-system/tokens';
import { priceOf, useMoney } from '../number';
import type { PageProps } from '../page';
import type { CustomField, Language } from '@credo/shared';
import { picksShown } from '@credo/shared';
import { AddLineBox } from './AddLineBox';
import { PickCard } from './PickCard';
import { type movedOf, useLineHeadings, useLineRow } from './OrderParts';
import { type Lines, pricedLines } from './orderFormState';
import type { usePickables } from './orderPickables';
import { RecordPicker } from './RecordPicker';
import type { Card, LinePicks } from './useLinePicks';

/** The order form's goods: the box that adds a product, and the lines in the order under it. */
export function OrderFormLines({
  page,
  doc,
  products,
  seen,
  pickableProducts,
  lines,
  setLines,
  priced,
  total,
  moved,
  prices,
  wide,
  locked,
  cards,
  fields,
  productBox,
  productId,
  productText,
  onProduct,
  onProductText,
  onNewProduct,
  quantityHidden,
  quantityBox,
  quantityText,
  onQuantityText,
  onQuantityEnter,
  onQuantityLeave,
  quantityBad,
  addDisabled,
  onAdd,
  inHand,
  empty,
}: {
  page: PageProps;
  doc: OrderDoc | null;
  products: readonly Product[];
  /** Every product the form has held, those the list lacks now among them. */
  seen: readonly Product[];
  pickableProducts: ReturnType<typeof usePickables>['pickableProducts'];
  lines: Lines;
  setLines: (lines: Lines) => void;
  priced: ReturnType<typeof pricedLines>;
  total: number | undefined;
  moved: ReturnType<typeof movedOf>;
  prices: boolean;
  wide: boolean | undefined;
  /** The order can no longer be changed. */
  locked: boolean;
  /** The tables of the products with something to choose. */
  cards: LinePicks;
  /** The products' own fields. */
  fields: readonly CustomField[];
  productBox: RefObject<HTMLInputElement | null>;
  productId: string;
  productText: string;
  onProduct: (id: string) => void;
  onProductText: (text: string) => void;
  /** The last row of the product's list, with what was typed. */
  onNewProduct: (typed: string) => void;
  /** The quantity, its ready numbers and "Thêm" are not drawn. */
  quantityHidden: boolean;
  quantityBox: RefObject<HTMLInputElement | null>;
  quantityText: string;
  onQuantityText: (text: string) => void;
  onQuantityEnter: () => void;
  onQuantityLeave: () => void;
  quantityBad: boolean;
  addDisabled: boolean;
  onAdd: () => void;
  inHand: boolean;
  /** What is said with no line and none chosen, where not "no products yet"; `null` says nothing. */
  empty?: string | null;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const money = useMoney();
  const headings = useLineHeadings();
  const lineRow = useLineRow(prices);
  /** Whether the company requires a price: a line whose product has none says so. */
  const required = page.pricesRequired !== false;
  const removeLine = (id: string) => setLines(lines.filter((line) => line.productId !== id));
  // A line whose product the list no longer holds is drawn after the others and marked, in the words the form last
  // held, else those the draft was saved with, so that it can be removed; it counts in no total.
  const saved = doc?.record.lines ?? [];
  const gone = lines
    .filter((line) => !products.some((one) => one.id === line.productId))
    .flatMap((line) => {
      const was = seen.find((one) => one.id === line.productId);
      return was
        ? pricedLines([line], [was], doc, fields)
        : saved.filter((one) => one.productId === line.productId);
    });
  // the lines with something to choose stand as cards, in the order's order; the others as rows under them
  const tabled = priced.flatMap((line) => {
    const card = cards.card(line.productId);
    return card ? [{ line, card }] : [];
  });
  const plain = priced.filter((line) => !tabled.some((one) => one.line === line));
  const rows = [
    ...plain.map((line) =>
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
  // "Bỏ mẫu này" and "Hoàn tác" go away with the press: the hand goes to what stands in their place
  const dropCard = (id: string) => {
    flushSync(() => cards.drop(id));
    document.querySelector<HTMLElement>(`[data-dropped="${id}"] button`)?.focus();
  };
  const undoDrop = (id: string, code: string) => {
    flushSync(() => cards.undo(id));
    [...document.querySelectorAll<HTMLElement>('[data-card]')]
      .find((card) => card.dataset['card'] === code)
      ?.focus();
  };
  const lastDropped = products.find((one) => one.id === cards.dropped.at(-1)?.line.productId);
  const noteOf = (line: (typeof priced)[number]) => {
    const now = moved.get(line.productId);
    if (!prices) return undefined;
    if (required && line.price === undefined) return t('lists.products.noPrice');
    return now === undefined
      ? undefined
      : t('orders.priceMoved', { price: priceOf(now, language) });
  };
  const cardOf = ({ line, card }: { line: (typeof priced)[number]; card: Card }) => (
    <PickCard
      key={line.productId}
      name={line.name}
      code={line.code}
      unit={line.unit}
      quantity={line.quantity}
      picked={line.picks && picksShown(line.picks, language)}
      unpicked={
        line.picks ? undefined : t('orders.pickNone', { names: card.grid.names.join(', ') })
      }
      note={noteOf(line)}
      amount={
        prices && line.amount !== undefined && line.quantity > 0 ? money(line.amount) : undefined
      }
      open={cards.isOpen(line.productId, tabled.length)}
      grid={card.grid}
      texts={card.texts}
      fields={fields}
      focus={cards.focusOf(line.productId, card.grid)}
      picks={page.quantityPicks}
      locked={locked}
      onTexts={(texts) => cards.type(line.productId, texts)}
      onOpen={() => cards.show(line.productId)}
      onAdd={(key, value) => cards.add(line.productId, key, value)}
      onDrop={() => dropCard(line.productId)}
    />
  );
  const count = tabled.length + rows.length;
  const priceShown =
    prices &&
    // While prices are required the column is drawn, so that a line with no price can say so.
    (required || [...plain, ...gone].some((line) => line.price !== undefined));
  return (
    <>
      <AddLineBox
        product={
          <RecordPicker
            label={t('orders.product')}
            placeholder={t('orders.chooseProduct')}
            clearable
            inputRef={productBox}
            records={pickableProducts}
            value={productId}
            onChange={onProduct}
            onText={onProductText}
            text={productText}
            noMatch={t('lists.products.noMatch')}
            add={
              can(page.user, 'products.canCreate') && prices
                ? { bare: t('lists.products.newButton'), onAdd: onNewProduct }
                : undefined
            }
          />
        }
        quantityHidden={quantityHidden}
        inputRef={quantityBox}
        text={quantityText}
        onText={onQuantityText}
        onEnter={onQuantityEnter}
        onLeave={onQuantityLeave}
        bad={quantityBad}
        picks={page.quantityPicks}
        disabled={addDisabled}
        onAdd={onAdd}
      />
      {count === 0 ? (
        inHand || empty === null ? null : (
          <Text {...TYPE.caption}>{empty ?? t('orders.noLines')}</Text>
        )
      ) : (
        <Stack gap="xs">
          <Title order={4} {...TYPE.groupLabel}>
            {t('orders.inOrder', { n: count })}
          </Title>
          {tabled.map(cardOf)}
          {rows.length > 0 && (
            <RecordLines
              strong
              headings={headings}
              lines={rows}
              // below 1200 the card is narrower than the table with its unit's column
              unitUnder={!wide}
              prices={priceShown}
              totalShown={total !== undefined}
              total={{
                label: t('orders.total'),
                amount: total === undefined ? '' : money(total),
              }}
            />
          )}
          {rows.length === 0 && prices && total !== undefined && total > 0 && (
            <Group justify="space-between">
              <Text {...TYPE.bodyStrong}>{t('orders.total')}</Text>
              <Text {...TYPE.bodyStrong}>{money(total)}</Text>
            </Group>
          )}
          {/* a company that takes words for products: with no figure yet, what the foot waits for is said */}
          {typeof empty === 'string' &&
            !inHand &&
            rows.length === 0 &&
            tabled.every(({ line }) => line.quantity === 0) && (
              <Text {...TYPE.caption}>{empty}</Text>
            )}
        </Stack>
      )}
      {/* there before anything is said in it, so that a product taken off is read out */}
      <VisuallyHidden aria-live="polite">
        {lastDropped ? t('orders.dropped', { name: lastDropped.name }) : ''}
      </VisuallyHidden>
      {cards.dropped.map(({ line }) => {
        const product = products.find((one) => one.id === line.productId);
        return (
          product && (
            <Group key={line.productId} gap="sm" wrap="wrap" data-dropped={line.productId}>
              <Text>{t('orders.dropped', { name: product.name })}</Text>
              <ActionButton
                meaning="quiet"
                disabled={locked}
                onClick={() => undoDrop(line.productId, product.code)}
              >
                {t('orders.undoDrop')}
              </ActionButton>
            </Group>
          )
        );
      })}
    </>
  );
}
