import {
  type CustomField,
  type Language,
  type OrderDoc,
  type PickCell,
  picksOf,
  picksShown,
  type Product,
} from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { TYPE } from '../design-system/tokens';
import { numberOf, plainNumberOf, quantityOf } from '../number';
import type { PageProps } from '../page';
import type { useShownInHand } from '../useShownInHand';
import { NothingPicked } from './NothingPicked';
import pickClasses from '../components/atoms/pickLines.module.css';
import classes from './OrderCorrect.module.css';
import type { Lines } from './orderFormState';
import { QuantityBox } from './QuantityBox';
import type { Picking } from './usePicking';

/** A line the correction holds: the product, the quantity as typed, and where it is picked its cells, which the text
 * is the sum of. */
export type Row = { productId: string; text: string; cells?: PickCell[] };

/** Lines as the correction's rows; a quantity kept as no number is an empty box. */
export const rowsOf = (lines: Lines, language: string): Row[] =>
  lines.map(({ productId, quantity, cells }) => ({
    productId,
    text: quantity > 0 ? plainNumberOf(quantity, language) : '',
    ...(cells ? { cells } : {}),
  }));

/** The lines a save asks: the rows whose figure reads (`typed`, one a row), with the row in hand taken in (`hand`):
 * a product the order holds takes its quantity, any other is a new line. */
export function askedOf(
  rows: readonly Row[],
  typed: readonly ReturnType<typeof quantityOf>[],
  hand: { productId: string; quantity: number } | null,
): Lines {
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
  if (!hand) return asked;
  return asked.some((line) => line.productId === hand.productId)
    ? asked.map((line) =>
        line.productId === hand.productId && !line.cells
          ? { ...line, quantity: hand.quantity }
          : line,
      )
    : [...asked, hand];
}

/** The lines of a correction: each with its quantity to change, or where it is picked its figures and the press that
 * opens its grid; and the press that removes it. */
export function OrderCorrectLines({
  page,
  drawn,
  rows,
  setRows,
  productOf,
  named,
  picking,
  productFields,
  locked,
  inHandRows,
}: {
  page: PageProps;
  /** The order the form was filled from, whose lines keep their words. */
  drawn: OrderDoc;
  rows: Row[];
  setRows: (rows: Row[]) => void;
  productOf: (productId: string) => Pick<Product, 'unit'> | undefined;
  /** A line's "code · name". */
  named: (productId: string) => string;
  picking: Picking;
  productFields: readonly CustomField[];
  locked: boolean;
  inHandRows: ReturnType<typeof useShownInHand>;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const linesId = useId();
  return (
    <div className={classes.lines}>
      {rows.map((row, at) => {
        const nameId = `${linesId}-${row.productId}`;
        const grid = picking.gridOf(row.productId);
        const typed = quantityOf(row.text, language);
        const name = (
          <Text id={nameId} className={classes.name} {...TYPE.bodyStrong}>
            {named(row.productId)}
          </Text>
        );
        // the last line stays, but on an order that had none: there it goes back to none
        const stays = rows.length === 1 && drawn.record.lines.length > 0;
        const remove = (
          <ActionButton
            meaning="quiet"
            label={t('orders.removeLine', { name: named(row.productId) })}
            disabled={stays}
            onClick={() => setRows(rows.filter((_, was) => was !== at))}
          >
            {t('orders.remove')}
          </ActionButton>
        );
        const held = drawn.record.lines.find((line) => line.productId === row.productId)?.picks;
        const picks = row.cells && picksOf(row.cells, productFields, held);
        return (
          <div key={row.productId} className={classes.line} role="group" aria-labelledby={nameId}>
            {row.cells ? (
              <Group align="flex-start" wrap="nowrap" gap="sm">
                <Stack gap={0} className={classes.picked}>
                  {name}
                  <Text {...TYPE.caption}>
                    {typed.kind === 'quantity' && numberOf(typed.value, language)}{' '}
                    {productOf(row.productId)?.unit}
                  </Text>
                  {picks &&
                    picksShown(picks, language).map((text) => (
                      <Text key={text} className={pickClasses.line}>
                        {text}
                      </Text>
                    ))}
                </Stack>
                <Stack gap={0} align="flex-end">
                  {grid && (
                    <ActionButton
                      meaning="quiet"
                      label={t('orders.pickEditLabel', {
                        names: grid.names.join(', '),
                        product: named(row.productId),
                      })}
                      disabled={locked}
                      onClick={() => picking.start(row.productId)}
                    >
                      {t('orders.pickEdit')}
                    </ActionButton>
                  )}
                  {remove}
                </Stack>
              </Group>
            ) : (
              <QuantityBox
                namedBy={nameId}
                before={
                  grid ? (
                    <Stack gap={0} className={classes.name}>
                      {name}
                      <NothingPicked
                        names={grid.names}
                        product={named(row.productId)}
                        disabled={locked}
                        onPick={() => picking.start(row.productId)}
                      />
                    </Stack>
                  ) : (
                    name
                  )
                }
                text={row.text}
                onText={(text) =>
                  setRows(rows.map((one, was) => (was === at ? { ...one, text } : one)))
                }
                onEnter={() => undefined}
                onLeave={() => undefined}
                onUse={(from) => inHandRows.use(row.productId, from)}
                bad={typed.kind !== 'quantity'}
                picks={page.quantityPicks}
                picksShown={inHandRows.shown.includes(row.productId)}
                end
                act={remove}
              />
            )}
            {stays && (
              <Text {...TYPE.caption} ta="right">
                {t('orders.lineStays')}
              </Text>
            )}
          </div>
        );
      })}
    </div>
  );
}
