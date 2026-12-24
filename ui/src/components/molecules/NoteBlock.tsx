import { Box, CloseButton, Group, Paper, Stack, Text, ThemeIcon } from '@mantine/core';
import type { ReactNode } from 'react';
import { PRESS, ROLES, SPACING } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';

// The one way on a note offers: its label and where it goes.
type NoteAct = { label: string; to: string };
// The quiet act, a close cross: its label names it, and what pressing it does (it goes nowhere).
type NoteQuiet = { label: string; onClick: () => void };

/** A note that stands where a page has nothing else to show: its words in a muted panel beside an icon, and, where there is a way on, one button under the words. Given a quiet act as well, it is one line at every width: the words, the way on's button and a close cross named by the quiet act's label. */
export function NoteBlock({
  icon,
  children,
  act,
  quiet,
}: {
  icon: ReactNode;
  children: string;
  act?: NoteAct;
  quiet?: NoteQuiet;
}) {
  if (quiet) {
    return (
      <Paper
        px={SPACING.md}
        py={SPACING.xs}
        radius="md"
        bg={ROLES['surface-sunken']}
        data-testid="note-block"
      >
        <Group align="center" wrap="nowrap" gap={SPACING.sm}>
          <ThemeIcon variant="transparent" c={ROLES['text-muted']} aria-hidden>
            {icon}
          </ThemeIcon>
          <Text miw={0} style={{ flex: 1 }}>
            {children}
          </Text>
          {act && (
            <Box style={{ flexShrink: 0 }}>
              <ActionButton meaning="other" to={act.to}>
                {act.label}
              </ActionButton>
            </Box>
          )}
          <CloseButton
            aria-label={quiet.label}
            data-meaning="quiet"
            size={PRESS}
            c={ROLES['text-muted']}
            onClick={quiet.onClick}
          />
        </Group>
      </Paper>
    );
  }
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
