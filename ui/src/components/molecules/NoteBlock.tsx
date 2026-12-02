import { Group, Paper, Stack, Text, ThemeIcon } from '@mantine/core';
import type { ReactNode } from 'react';
import { ROLES, SPACING } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';

// The one way on a note offers: its label and where it goes.
type NoteAct = { label: string; to: string };

/** A note that stands where a page has nothing else to show: its words in a muted panel beside an icon, and, where there is a way on, one button under the words. */
export function NoteBlock({
  icon,
  children,
  act,
}: {
  icon: ReactNode;
  children: string;
  act?: NoteAct;
}) {
  return (
    <Paper p={SPACING.md} radius="md" bg={ROLES['surface-sunken']} data-testid="note-block">
      <Group align="flex-start" wrap="nowrap" gap={SPACING.sm}>
        <ThemeIcon variant="transparent" c={ROLES['text-muted']} aria-hidden>
          {icon}
        </ThemeIcon>
        <Stack gap={SPACING.sm} align="flex-start">
          <Text>{children}</Text>
          {act && (
            <ActionButton meaning="other" to={act.to}>
              {act.label}
            </ActionButton>
          )}
        </Stack>
      </Group>
    </Paper>
  );
}
