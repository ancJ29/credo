import { Paper, Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import { ROLES, SPACING } from '../../design-system/tokens';

/** A framed block: what it holds, at the edge, padding and gap the design system decides; given a label, the block carries it as its name. */
export function Panel({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <Paper withBorder p={SPACING.md} aria-label={label} style={{ borderColor: ROLES.border }}>
      <Stack gap={SPACING.md}>{children}</Stack>
    </Paper>
  );
}
