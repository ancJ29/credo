import { Text } from '@mantine/core';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { ORDER_ROWS, TYPE, WEIGHTS } from '../design-system/tokens';
import { lineParts } from '../lineParts';
import classes from './OrderPhoneList.module.css';

/** One status chip: its key, its word and the orders it would keep. */
export type OrderChip = { value: string; label: string; count: number };

/** The phone's row of statuses under the search: "Tất cả" first, then a status each, its word and count in plain words. Pressing one toggles it in the filter's statuses (`onChoose`, with its key; "Tất cả" gives '' and clears them), several may be chosen and each is in the brand's colour with a line under it; "Tất cả" is so while none is. The scrollbar is hidden. */
export function OrderChips({
  all,
  chips,
  chosen,
  onChoose,
  label,
}: {
  all: { label: string; count: number };
  chips: OrderChip[];
  chosen: string[];
  onChoose: (value: string) => void;
  label: string;
}) {
  const one = (value: string, word: string, count: number) => {
    const on = value === '' ? chosen.length === 0 : chosen.includes(value);
    return (
      <button
        key={value}
        type="button"
        className={classes.chip}
        aria-pressed={on}
        onClick={() => onChoose(value)}
      >
        <Text component="span" size="sm" fw={WEIGHTS.emphasis} inherit>
          {word}
        </Text>
        <span className={classes.count}>{count}</span>
      </button>
    );
  };
  return (
    <div className={classes.chips} role="group" aria-label={label}>
      {one('', all.label, all.count)}
      {chips.map(({ value, label: word, count }) => one(value, word, count))}
    </div>
  );
}

/** One order's row: where it opens, the customer (whole, wrapping) with the status badge on the name's first line, the marks under them where there are any, the grey line as its parts (it breaks between them, never inside one) with the total (none where the person sees no prices) and the payment words at its end, and, where the company's rows say the goods, the products, the delivery day and why the last note was cancelled. */
export type OrderRow = {
  key: string;
  to: string;
  name: string;
  line: string[];
  total?: string | undefined;
  payment?: string | undefined;
  badge: ReactNode;
  marks?: ReactNode;
  goods?: { products: string; day?: string | undefined; dropped?: string | undefined } | undefined;
  /** What the order was counted short of, in the warning tone. */
  short?: string | undefined;
  /** An order marked urgent and not finished: its row on the red ground. */
  urgent?: boolean;
};

/** A day's group: its head ("Hôm nay · 19/12/2026 · 11 đơn"), its rows and, where more wait, the press that shows them. */
export type OrderGroup = {
  key: string;
  title: string;
  rows: OrderRow[];
  more?: { label: string; onPress: () => void };
};

/** The phone's and the tablet's orders: a head a day, then a row each, the whole row the link to the order, running to the screen's edges. */
export function OrderPhoneList({ groups }: { groups: OrderGroup[] }) {
  const style = {
    '--muted': ORDER_ROWS.muted,
    '--head-bg': ORDER_ROWS.head,
    '--urgent-bg': ORDER_ROWS.urgent.bg,
  } as CSSProperties;
  return (
    <div className={classes.list} style={style}>
      {groups.map(({ key, title, rows, more }) => (
        <section key={key} aria-label={title}>
          <Text component="h3" className={classes.head} size="xs" fw={WEIGHTS.emphasis}>
            {title}
          </Text>
          {rows.map(({ key: row, ...order }) => (
            <Row key={row} {...order} />
          ))}
          {more && (
            <button type="button" className={classes.more} onClick={more.onPress}>
              {more.label}
            </button>
          )}
        </section>
      ))}
    </div>
  );
}

function Row({
  to,
  name,
  line,
  total,
  payment,
  badge,
  marks,
  goods,
  short,
  urgent,
}: Omit<OrderRow, 'key'>) {
  return (
    <Link to={to} className={urgent === true ? `${classes.row} ${classes.urgent}` : classes.row}>
      <span className={classes.top}>
        <Text component="span" className={classes.name} {...TYPE.rowTitle}>
          {name}
        </Text>
        <span className={classes.badge}>{badge}</span>
      </span>
      {marks && <span className={classes.marks}>{marks}</span>}
      <span className={classes.codeLine}>
        <Text component="span" className={classes.line} size="sm">
          {lineParts(line, classes.part)}
        </Text>
        {(total !== undefined || payment !== undefined) && (
          <span className={classes.money}>
            {total !== undefined && (
              <Text component="span" className={classes.total} size="sm" {...TYPE.bodyStrong}>
                {total}
              </Text>
            )}
            {payment !== undefined && (
              <Text component="span" className={classes.payment} size="sm">
                {payment}
              </Text>
            )}
          </span>
        )}
      </span>
      {short !== undefined && (
        <Text component="span" className={classes.dropped} size="sm">
          {short}
        </Text>
      )}
      {goods && (
        <>
          <Text component="span" className={classes.goods} size="sm">
            {goods.products}
          </Text>
          {goods.day !== undefined && (
            <Text component="span" className={classes.goods} size="sm">
              {goods.day}
            </Text>
          )}
          {goods.dropped !== undefined && (
            <Text component="span" className={classes.dropped} size="sm">
              {goods.dropped}
            </Text>
          )}
        </>
      )}
    </Link>
  );
}
