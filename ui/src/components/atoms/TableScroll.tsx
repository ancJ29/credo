import { Table } from '@mantine/core';
import type { ReactNode } from 'react';
import { WIDTHS } from '../../design-system/tokens';

/** A frame for a table (its `least` width the table’s own, else `WIDTHS.table`): below its least width the table scrolls sideways inside it and its columns keep their room, never the page. Mantine table scroll container, at the width it decides. */
export function TableScroll({
  children,
  least = WIDTHS.table,
}: {
  children: ReactNode;
  least?: number;
}) {
  return <Table.ScrollContainer minWidth={least}>{children}</Table.ScrollContainer>;
}

/** The style of a table cell that stays on one line (a code, an amount, a state): the cell holds its whole word and the free column beside it takes what is left. */
export const ONE_LINE = { whiteSpace: 'nowrap' } as const;
