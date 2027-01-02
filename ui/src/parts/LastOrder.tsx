import {
  type CustomField,
  type Language,
  type OrderDoc,
  orderDayOf,
  type Product,
  sameValue,
} from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconCopy } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { MenuGroup } from '../components/atoms/MenuGroup';
import { MenuRow } from '../components/atoms/MenuRow';
import { FormMessage } from '../components/molecules/FormMessage';
import { namedDay } from '../day';
import { TYPE } from '../design-system/tokens';
import type { PageProps } from '../page';
import classes from './LastOrder.module.css';
import { copyStart, keptLines, type Lines, unitSums } from './orderFormState';
import type { useCopiedNote } from './useCopiedNote';
import { useLastOrder } from './useLastOrder';

type Props = {
  page: PageProps;
  /** A new order, its customer chosen from the list, with no product, word or photo in it. */
  offered: boolean;
  customerId: string;
  products: Product[];
  /** The products' own fields, and whether they were read (`keptLines`). */
  productFields: readonly CustomField[];
  judged: boolean;
  lines: Lines;
  setLines: (lines: Lines) => void;
  copied: ReturnType<typeof useCopiedNote>;
  /** The order the form started as a copy of is said above the products too: a phone's step, whose head says it at
   * the first step alone. From 768 the form's start is said at its top. */
  staged: boolean;
  startedAsCopy: boolean;
};

/**
 * The customer's last order on a new order's form, where the company offers it: the line that fills the goods in, then
 * what the copy says of itself; and the old order's note, waiting for a press. The press changes the products and the
 * order copied from, and nothing else typed.
 */
export function useOrderAgain({
  page,
  offered,
  customerId,
  products,
  productFields,
  judged,
  lines,
  setLines,
  copied,
  staged,
  startedAsCopy,
}: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const on = page.orderAgain === true;
  const found = useLastOrder(page, on && offered ? customerId : null, products);
  /** The line's own press: what it filled, and what it left out. */
  const [pressed, setPressed] = useState<{
    id: string;
    lines: Lines;
    left: number;
    photosLeft: boolean;
  }>();
  /** The lines a copy of `order` takes. */
  const taken = (order: OrderDoc) => {
    const start = copyStart(order);
    const sold = start.lines.filter((line) => products.some((one) => one.id === line.productId));
    return {
      ...start,
      lines: judged ? keptLines(sold, productFields, null) : sold,
      left: start.lines.length - sold.length,
    };
  };
  const fill = (order: OrderDoc) => {
    const { lines: next, note, from, left, photosLeft } = taken(order);
    setLines(next);
    copied.take(from, note);
    setPressed({ id: from.id, lines: next, left, photosLeft: photosLeft === true });
  };
  const undo = () => {
    setLines([]);
    copied.drop();
    setPressed(undefined);
  };
  const { from } = copied;
  const said = from && pressed?.id === from.id ? pressed : undefined;
  const line = on && (
    <>
      {from && (staged || !startedAsCopy) && (
        <Stack gap={4}>
          <Group justify="space-between" wrap="nowrap" gap="sm">
            <Text>{t('orders.copiedFrom', { number: from.number })}</Text>
            {said && sameValue(lines, said.lines) && (
              <div className={classes.end}>
                <ActionButton meaning="quiet" onClick={undo}>
                  {t('orders.undoDrop')}
                </ActionButton>
              </div>
            )}
          </Group>
          {said !== undefined && said.left > 0 && (
            <FormMessage kind="info">{t('orders.copyLeftOut', { count: said.left })}</FormMessage>
          )}
          {said?.photosLeft && <FormMessage kind="info">{t('orders.copyPhotosLeft')}</FormMessage>}
        </Stack>
      )}
      {found && (
        <MenuGroup>
          <MenuRow
            icon={IconCopy}
            line={`${namedDay(t, orderDayOf(found.record), page.today(), language)} · ${unitSums(taken(found).lines, products, language)}`}
            onClick={() => fill(found)}
          >
            {t('orders.lastOrder')}
          </MenuRow>
        </MenuGroup>
      )}
    </>
  );
  const note = copied.old !== undefined && (
    <Stack gap={4} align="flex-start">
      <Text {...TYPE.caption} lineClamp={3}>
        {t('orders.oldNote', { note: copied.old })}
      </Text>
      <div className={classes.start}>
        <ActionButton meaning="quiet" onClick={copied.useOld}>
          {t('orders.oldNoteUse')}
        </ActionButton>
      </div>
    </Stack>
  );
  return { line, note };
}
