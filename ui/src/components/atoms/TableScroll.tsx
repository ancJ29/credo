import { Table } from '@mantine/core';
import type { ReactNode } from 'react';
import { WIDTHS } from '../../design-system/tokens';

/** See its gallery entry. */
export function TableScroll({
  children,
  least = WIDTHS.table,
}: {
  children: ReactNode;
  least?: number;
}) {
  return <Table.ScrollContainer minWidth={least}>{children}</Table.ScrollContainer>;
}
