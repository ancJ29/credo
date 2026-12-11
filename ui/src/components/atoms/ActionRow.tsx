import { Group } from '@mantine/core';
import type { ReactNode } from 'react';
import { PHONE_QUERY, SPACING } from '../../design-system/tokens';
import { InRowOnPhone, useMatches } from '../../useMatches';
import classes from './ActionRow.module.css';

/** The buttons of a block in one row, in the order they are read, at the end of the block, with one gap between them. On a phone they stand one under another at the block's full width, the main one first (a danger counts as the main one where the row has none) whatever the order they are given, the others as given; each is as high as a full-width button. Mantine Group, at the values it decides. */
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
