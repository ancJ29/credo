import { Group } from '@mantine/core';
import type { ReactNode } from 'react';
import { PHONE_QUERY, SPACING } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { InRowOnPhone } from '../../inRowOnPhone';
import classes from './ActionRow.module.css';

/** See its gallery entry. */
export function ActionRow({ children }: { children: ReactNode }) {
  const phone = useMatches(null, PHONE_QUERY);
  // It takes the block's width itself, so inside a stack that keeps its children at the start it still sits at the end.
  return (
    <Group
      className={classes.row}
      gap={SPACING.sm}
      justify="flex-end"
      style={{ alignSelf: 'stretch' }}
    >
      <InRowOnPhone.Provider value={phone}>{children}</InRowOnPhone.Provider>
    </Group>
  );
}
