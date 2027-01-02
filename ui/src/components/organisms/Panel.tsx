import { Paper, Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import { ROLES, SPACING } from '../../design-system/tokens';

/** See its gallery entry. */
export function Panel({ children }: { children: ReactNode }) {
  return (
    <Paper withBorder p={SPACING.md} style={{ borderColor: ROLES.border }}>
      <Stack gap={SPACING.md}>{children}</Stack>
    </Paper>
  );
}
