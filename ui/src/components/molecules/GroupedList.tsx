import { Text } from '@mantine/core';
import { type ReactNode, useEffect, useState } from 'react';
import { TYPE } from '../../design-system/tokens';
import { ActionMenu, type MenuAct } from '../atoms/ActionMenu';
import { ListRow, type RowAct } from '../atoms/ListRow';
import { Placeholder } from '../atoms/Placeholder';
import classes from './GroupedList.module.css';

// One record of a group: its key, and what its row says and does.
type GroupRow = {
  key: string;
  lead?: ReactNode;
  name: string;
  line?: ReactNode;
  placeholder?: string;
  tag?: ReactNode;
  dim?: boolean;
  acts?: RowAct[];
  menu?: MenuAct[];
  onOpen: () => void;
};

// One group: its key, the header’s words ("KHO · 2"; none draws no header) and its rows.
export type RowGroup = { key: string; title?: string; rows: GroupRow[] };

/** A phone’s list as plain rows under small grey capitals, one header a group (a group with no title has none), no divider above a group’s first row, running to the screen’s edges (the page’s 16 px given back). One row is swiped open at a time: a press anywhere else closes it. Given `look="calm"` each row is drawn calm (`ListRow`'s) and one hairline stands under the last row of each group. Each row whose sheet holds two acts or more (its own `menu`, else its swipe’s acts) has the action icon at its end (one act alone is the swipe’s to give), opening them as a bottom sheet titled by the row’s name: its own `menu`, else its swipe’s acts. */
export function GroupedList({ groups, look }: { groups: RowGroup[]; look?: 'calm' }) {
  // The key of the row swiped open.
  const [open, setOpen] = useState<string | null>(null);
  // The row whose acts the action icon's sheet shows; kept while the sheet closes, so its acts stay drawn.
  const [sheet, setSheet] = useState<string | null>(null);
  const [lastSheet, setLastSheet] = useState<string | null>(null);
  if (sheet !== null && sheet !== lastSheet) setLastSheet(sheet);
  useEffect(() => {
    if (open === null) return;
    const away = (event: PointerEvent) => {
      if (!(event.target as Element).closest('[data-row-open]')) setOpen(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  // The sheet's acts of a row: its own `menu`, else its swipe's acts (a call follows its address); an empty `menu` is none.
  const sheetOf = ({ menu, acts = [] }: GroupRow): MenuAct[] =>
    menu ??
    acts.map(({ label, icon, onClick, href }) => ({
      label,
      icon,
      onClick:
        href === undefined ? (onClick ?? (() => undefined)) : () => window.location.assign(href),
    }));
  const sheeted = groups.flatMap(({ rows }) => rows).find(({ key }) => key === lastSheet);
  return (
    <div className={classes.bleed}>
      {groups.map(({ key, title, rows }) => (
        <section key={key} aria-label={title}>
          {title !== undefined && (
            <Text component="h3" className={classes.header} {...TYPE.groupLabel}>
              {title}
            </Text>
          )}
          {rows.map((each, index) => {
            const { key: row, menu: _menu, ...rest } = each;
            return (
              <ListRow
                key={row}
                {...rest}
                onMenu={sheetOf(each).length > 1 ? () => setSheet(row) : undefined}
                placeholder={
                  each.placeholder ? (
                    <Placeholder inline>{each.placeholder}</Placeholder>
                  ) : undefined
                }
                first={index === 0}
                look={look}
                swiped={open === row}
                onSwiped={(next) => setOpen(next ? row : null)}
              />
            );
          })}
          {look === 'calm' && rows.length > 0 && (
            <div className={classes.end} data-group-end aria-hidden />
          )}
        </section>
      ))}
      <ActionMenu
        bare
        label={sheeted?.name ?? ''}
        acts={sheeted ? sheetOf(sheeted) : []}
        opened={sheeted !== undefined && sheet === sheeted.key}
        onChange={() => setSheet(null)}
      />
    </div>
  );
}
