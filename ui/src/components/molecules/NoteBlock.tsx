import { Group, Paper, Stack, Text, ThemeIcon } from '@mantine/core';
import type { ReactNode } from 'react';
import { PHONE_QUERY, ROLES, SPACING } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import { ActionRow } from '../atoms/ActionRow';

// The one way on a note offers: its label and where it goes.
type NoteAct = { label: string; to: string };
// The quiet act beside it: its label and what pressing it does (it goes nowhere).
type NoteQuiet = { label: string; onClick: () => void };

/** A note that stands where a page has nothing else to show: its words in a muted panel beside an icon, and, where there is a way on, one button under the words. Given a quiet act as well, the two acts stand under the words on a phone, one under another, and from a tablet's width on one line with the words at the left and the acts at the right. */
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
  const phone = useMatches(null, PHONE_QUERY);
  if (quiet) {
    const acts = (
      <ActionRow>
        {act && (
          <ActionButton meaning="other" to={act.to}>
            {act.label}
          </ActionButton>
        )}
        <ActionButton meaning="quiet" onClick={quiet.onClick}>
          {quiet.label}
        </ActionButton>
      </ActionRow>
    );
    return (
      <Paper p={SPACING.md} radius="md" bg={ROLES['surface-sunken']} data-testid="note-block">
        <Group align={phone ? 'flex-start' : 'center'} wrap="nowrap" gap={SPACING.sm}>
          <ThemeIcon variant="transparent" c={ROLES['text-muted']} aria-hidden>
            {icon}
          </ThemeIcon>
          {phone ? (
            <Stack gap={SPACING.sm} style={{ flex: 1 }}>
              <Text>{children}</Text>
              {acts}
            </Stack>
          ) : (
            <>
              <Text style={{ flex: 1 }}>{children}</Text>
              {acts}
            </>
          )}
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
