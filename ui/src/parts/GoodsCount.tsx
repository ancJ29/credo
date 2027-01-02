import { addQuantities, type AskedLine, type Language, type OrderDoc, restOf } from '@credo/shared';
import { Checkbox, Divider, Group, Stack, Text } from '@mantine/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, type DialogAct } from '../components/organisms/Dialog';
import { PRESS, TYPE } from '../design-system/tokens';
import {
  allCounted,
  countLines,
  countOf,
  type Counting,
  keepCount,
  keptCount,
  shortIn,
  textsIn,
  typed,
} from '../goodsCount';
import { numberOf } from '../number';
import { piecesOf } from '../orderGoods';
import type { Outcome } from '../useSave';
import { PickTable } from './PickTable';
import { StepSays } from './StepSays';

/** An order's goods counted at the shelf, in a window over the order: a product each, its boxes open at what is
 * ordered, ticked or lowered, and one press that says what is there. While two products or more are not counted, a press
 * counts them all, and "Hoàn tác" takes that back until the next tick or figure. What is typed is kept for the order
 * until the app is reloaded or its goods change. */
export function GoodsCount({
  doc,
  title,
  busy,
  outcome,
  onCount,
  onTheirs,
  onClose,
}: {
  doc: OrderDoc;
  /** The window's title, the count's button's words; none: credo's. */
  title?: string;
  busy: boolean;
  outcome: Outcome<OrderDoc>;
  /** The shortage as it is to be sent, none where all is there. */
  onCount: (short: AskedLine[]) => void;
  onTheirs: (current: OrderDoc) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { record: order } = doc;
  const rest = restOf(order);
  const lines = countLines(rest, order.count?.short ?? [], language, t('orders.countHere'));
  const goods = JSON.stringify(rest.map((line) => [line.productId, line.quantity, line.picks]));
  // an order counted before opens as it was counted, every product ticked
  const fresh = (): Counting => ({
    texts: {},
    ticks: order.count ? Object.fromEntries(rest.map((line) => [line.productId, true])) : {},
  });
  // `before`: the ticks as they stood before the press that counted them all, while that press can be taken back
  const [held, setHeld] = useState<{
    goods: string;
    counting: Counting;
    before?: Counting['ticks'] | undefined;
  }>(() => ({ goods, counting: keptCount(order.id, goods, fresh()) }));
  if (held.goods !== goods) setHeld({ goods, counting: fresh() });
  const counting = held.goods === goods ? held.counting : fresh();
  const before = held.goods === goods ? held.before : undefined;
  const change = (next: Counting, before?: Counting['ticks']) => {
    setHeld({ goods, counting: next, before });
    keepCount(order.id, goods, next);
  };
  const read = countOf(lines, counting, language);
  const window = useRef<HTMLDivElement>(null);
  /** The first product not counted yet takes the hand: its tick, which raises no keyboard. */
  const toNext = () => {
    const tick = window.current!.querySelector<HTMLElement>(
      `[data-tick="${read.left[0].line.productId}"]`,
    )!;
    tick.focus();
    tick.scrollIntoView?.({ block: 'center' });
  };
  const others: DialogAct[] = [];
  if (before !== undefined)
    others.push({
      label: t('orders.undoDrop'),
      quiet: true,
      disabled: busy,
      onClick: () => change({ ...counting, ticks: before }),
    });
  else if (read.left.length > 1)
    others.push({
      label: t(read.left.length === lines.length ? 'orders.countEvery' : 'orders.countRest'),
      onClick: () => change(allCounted(lines, counting), counting.ticks),
    });
  return (
    <Dialog
      opened
      quiet
      wide
      onClose={onClose}
      title={title ?? t('orders.count')}
      subject={t('orders.sendSubject', { number: order.number, name: order.customer.name })}
      acts={{
        held: true,
        others,
        main:
          read.left.length > 0
            ? {
                label: t('orders.countLeft', { n: read.left.length }),
                outlined: true,
                onClick: toNext,
              }
            : {
                label:
                  read.short.length > 0
                    ? t('orders.countDoneShort', { sum: piecesOf(read.missing, language) })
                    : t('orders.countDone', { sum: piecesOf(read.all, language) }),
                busy,
                disabled: read.bad,
                onClick: () => onCount(read.short),
              },
      }}
    >
      <Stack gap="lg" ref={window}>
        {lines.map((of, at) => {
          const { line, grid, most } = of;
          const id = line.productId;
          const texts = textsIn(counting, of);
          const { short, boxes } = shortIn(of, texts, language);
          const here = addQuantities(line.quantity, -(short?.quantity ?? 0));
          const head = `count-${id}`;
          return (
            <Stack key={id} gap="xs" component="section" aria-labelledby={head}>
              <Text id={head} {...TYPE.bodyStrong}>
                {`${line.code} · ${line.name}`}
              </Text>
              <Group justify="space-between" wrap="nowrap" mih={PRESS}>
                <Text>
                  {short
                    ? `${numberOf(here, language)}/${numberOf(line.quantity, language)} ${line.unit}`
                    : `${numberOf(line.quantity, language)} ${line.unit}`}
                </Text>
                <Checkbox
                  data-tick={id}
                  checked={counting.ticks[id] === true}
                  label={
                    short
                      ? t('orders.countShort', { n: numberOf(short.quantity, language) })
                      : t('orders.countAll')
                  }
                  c={short ? 'var(--credo-warning-text)' : undefined}
                  mih={PRESS}
                  styles={{ body: { alignItems: 'center', minHeight: PRESS } }}
                  onChange={(event) =>
                    change({
                      ...counting,
                      ticks: { ...counting.ticks, [id]: event.currentTarget.checked },
                    })
                  }
                />
              </Group>
              <PickTable
                grid={grid}
                texts={texts}
                onTexts={(next) => change(typed(counting, of, next, language))}
                most={most}
                atMost
                marked={boxes}
              />
              {at < lines.length - 1 && <Divider />}
            </Stack>
          );
        })}
      </Stack>
      <StepSays
        save={{ outcome }}
        failed={t('orders.stepFailed')}
        forbidden={t('orders.pressForbidden')}
        onTheirs={onTheirs}
      />
    </Dialog>
  );
}
