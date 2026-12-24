import { Text } from '@mantine/core';
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ORDER_ROWS, TYPE, WEIGHTS } from '../design-system/tokens';
import classes from './OrderPhoneList.module.css';

/** One status chip: its key, its word, the orders it would keep and the `solid` of its colour. */
export type OrderChip = { value: string; label: string; count: number; solid: string };

/** The phone's row of status chips under the search: "Tất cả" first, then a chip a status, each a dot in the status's colour beside its word and count. Pressing one toggles it in the filter's statuses (`onChoose`, with its key; "Tất cả" gives '' and clears them), several may be chosen and each is dark; "Tất cả" is dark while none is. The scrollbar is hidden. */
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
  const one = (value: string, word: string, count: number, solid: string) => {
    const on = value === '' ? chosen.length === 0 : chosen.includes(value);
    return (
      <button
        key={value}
        type="button"
        className={classes.chip}
        aria-pressed={on}
        onClick={() => onChoose(value)}
        style={
          {
            '--dot': on ? ORDER_ROWS.chosen.text : solid,
            '--chip-on-bg': ORDER_ROWS.chosen.bg,
            '--chip-on-text': ORDER_ROWS.chosen.text,
          } as CSSProperties
        }
      >
        <span className={classes.dot} aria-hidden />
        <Text component="span" size="sm" fw={WEIGHTS.emphasis} inherit>
          {word}
        </Text>
        <span className={classes.count}>{count}</span>
      </button>
    );
  };
  return (
    <div className={classes.chips} role="group" aria-label={label}>
      {one('', all.label, all.count, ORDER_ROWS.muted)}
      {chips.map(({ value, label: word, count, solid }) => one(value, word, count, solid))}
    </div>
  );
}

/** One order's row: where it opens, the customer (whole, wrapping), the grey line under it as its parts (it breaks between them, never inside one), the total (none where the person sees no prices), the payment words on a line of their own under it (none where there is nothing to ask) and the status badge with its marks. */
export type OrderRow = {
  key: string;
  to: string;
  name: string;
  line: string[];
  total?: string | undefined;
  payment?: string | undefined;
  badge: ReactNode;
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
          {rows.map(({ key: row, to, name, line, total, payment, badge, urgent }) => (
            <Link
              key={row}
              to={to}
              className={urgent === true ? `${classes.row} ${classes.urgent}` : classes.row}
            >
              <span className={classes.left}>
                <Text component="span" className={classes.name} {...TYPE.rowTitle}>
                  {name}
                </Text>
                <Text component="span" className={classes.line} size="sm">
                  {line.map((part, at) => (
                    <Fragment key={part}>
                      {at > 0 && ' '}
                      <span className={classes.part}>
                        {at < line.length - 1 ? `${part} ·` : part}
                      </span>
                    </Fragment>
                  ))}
                </Text>
              </span>
              <span className={classes.right}>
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
                {badge}
              </span>
            </Link>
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
