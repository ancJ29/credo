import { Text } from '@mantine/core';
import { type ReactNode, useEffect, useState } from 'react';
import { TYPE } from '../../design-system/tokens';
import { ListRow, type RowAct } from '../atoms/ListRow';
import { Placeholder } from '../atoms/Placeholder';
import classes from './GroupedList.module.css';

// One record of a group: its key, and what its row says and does.
type GroupRow = {
  key: string;
  lead?: ReactNode;
  name: string;
  line?: string;
  placeholder?: string;
  tag?: ReactNode;
  acts?: RowAct[];
  onOpen: () => void;
};

// One group: its key, the header’s words ("KHO · 2"; none draws no header) and its rows.
export type RowGroup = { key: string; title?: string; rows: GroupRow[] };

/** A phone’s list as plain rows under small grey capitals, one header a group (a group with no title has none), no divider above a group’s first row, running to the screen’s edges (the page’s 16 px given back). One row is swiped open at a time: a press anywhere else closes it. */
export function GroupedList({ groups }: { groups: RowGroup[] }) {
  // The key of the row swiped open.
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (open === null) return;
    const away = (event: PointerEvent) => {
      if (!(event.target as Element).closest('[data-row-open]')) setOpen(null);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <div className={classes.bleed}>
      {groups.map(({ key, title, rows }) => (
        <section key={key} aria-label={title}>
          {title !== undefined && (
            <Text component="h3" className={classes.header} {...TYPE.groupLabel}>
              {title}
            </Text>
          )}
          {rows.map(({ key: row, ...each }, index) => (
            <ListRow
              key={row}
              {...each}
              placeholder={
                each.placeholder ? <Placeholder inline>{each.placeholder}</Placeholder> : undefined
              }
              first={index === 0}
              swiped={open === row}
              onSwiped={(next) => setOpen(next ? row : null)}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
