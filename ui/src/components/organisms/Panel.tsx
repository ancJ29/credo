import { Paper, Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import { ROLES, SPACING } from '../../design-system/tokens';

/** See its gallery entry. */
export function Panel({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <Paper withBorder p={SPACING.md} aria-label={label} style={{ borderColor: ROLES.border }}>
      <Stack gap={SPACING.md}>{children}</Stack>
    </Paper>
  );
}
