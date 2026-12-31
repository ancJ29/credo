import { can, type OrderDoc, type Product } from '@credo/shared';
import { Stack, Text, Title } from '@mantine/core';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { RecordLines } from '../components/organisms/RecordLines';
import { TYPE } from '../design-system/tokens';
import { useMoney } from '../number';
import type { PageProps } from '../page';
import { AddLineBox } from './AddLineBox';
import { NothingPicked } from './NothingPicked';
import { type movedOf, useLineHeadings, useLineRow } from './OrderParts';
import type { Lines, pricedLines } from './orderFormState';
import type { usePickables } from './orderPickables';
import { RecordPicker } from './RecordPicker';
import type { Picking } from './usePicking';

/** The order form's goods: the box that adds a product, and the lines in the order under it. */
export function OrderFormLines({
  page,
  doc,
  products,
  pickableProducts,
  lines,
  setLines,
  priced,
  total,
  moved,
  prices,
  wide,
  locked,
  picking,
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
  picking: Picking;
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
  const { t } = useTranslation();
  const money = useMoney();
  const headings = useLineHeadings();
  const lineRow = useLineRow(prices);
  /** Whether the company requires a price: a line whose product has none says so. */
  const required = page.pricesRequired !== false;
  const removeLine = (id: string) => setLines(lines.filter((line) => line.productId !== id));
  // A line whose product the list no longer holds is drawn from the line the draft was saved with,
  // after the others and marked, so that it can be removed; it counts in no total.
  const gone = (doc?.record.lines ?? []).filter(
    (saved) =>
      lines.some((line) => line.productId === saved.productId) &&
      !products.some((one) => one.id === saved.productId),
  );
  /** A line of a product with something to choose: what is not picked yet, and the press that opens its grid. */
  const picked = (line: (typeof priced)[number]) => {
    const grid = picking.gridOf(line.productId);
    if (!grid) return {};
    const names = grid.names.join(', ');
    return {
      ...(line.picks ? {} : { picks: [t('orders.pickNone', { names })] }),
      open: {
        words: t(line.picks ? 'orders.pickEdit' : 'orders.pick'),
        label: t(line.picks ? 'orders.pickEditLabel' : 'orders.pickLabel', {
          names,
          product: line.name,
        }),
        disabled: locked,
        // “Chọn” stands beside what it chooses; “Sửa” at the row's end, beside “Xóa”
        beside: !line.picks,
        onPress: () => picking.start(line.productId),
      },
    };
  };
  const rows = [
    ...priced.map((line) =>
      lineRow(line, {
        moved: moved.get(line.productId),
        // While prices are required, a line whose product has no price says so: the save names it.
        ...(prices && required && line.price === undefined
          ? { note: t('lists.products.noPrice') }
          : {}),
        act: () => removeLine(line.productId),
        ...picked(line),
      }),
    ),
    ...gone.map((saved) =>
      lineRow(saved, {
        note: t('orders.productGone', { code: saved.code }),
        act: () => removeLine(saved.productId),
      }),
    ),
  ];
  /** The add row's product where it has something to choose and its line holds nothing picked. */
  const chosen = products.find((one) => one.id === productId);
  const toPick =
    chosen && !lines.find((line) => line.productId === productId)?.cells
      ? picking.gridOf(productId)
      : null;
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
        unpicked={
          toPick && (
            <NothingPicked
              names={toPick.names}
              product={chosen!.name}
              disabled={locked}
              onPick={() => picking.start(productId)}
            />
          )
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
      {rows.length === 0 ? (
        inHand || empty === null ? null : (
          <Text {...TYPE.caption}>{empty ?? t('orders.noLines')}</Text>
        )
      ) : (
        <Stack gap="xs">
          <Title order={4} {...TYPE.groupLabel}>
            {t('orders.inOrder', { n: rows.length })}
          </Title>
          <RecordLines
            strong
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
        </Stack>
      )}
    </>
  );
}
