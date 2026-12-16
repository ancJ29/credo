import { Group, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { TYPE } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';

/** One status a record may be moved to: its key and the word the button says. */
export type Move = { key: string; word: string };

/** The moves a record allows from where it stands: its label (“Chuyển sang”) and one button for each status the company’s map allows, a press moving at once and asking nothing. Busy while a move is made, it takes no second press; `disabled` takes every press while the page cannot move yet, and `hint` says why under the buttons; what the move left (a refusal, a newer record) is `says`, drawn under the buttons. With no move to offer it draws nothing, so a company that sets none has no row. */
export function MoveRow({
  label,
  moves,
  busy,
  disabled = false,
  hint,
  onMove,
  says,
}: {
  label: string;
  moves: readonly Move[];
  busy: boolean;
  /** Every button waits: the record cannot be moved yet. */
  disabled?: boolean;
  /** A line under the buttons, when they cannot be pressed yet. */
  hint?: string;
  onMove: (key: string) => void;
  says?: ReactNode;
}) {
  if (moves.length === 0) return null;
  return (
    <Stack gap="xs" role="group" aria-label={label}>
      <Text {...TYPE.caption}>{label}</Text>
      <Group gap="xs">
        {moves.map(({ key, word }) => (
          <ActionButton
            key={key}
            meaning="other"
            busy={busy}
            disabled={disabled}
            onClick={() => onMove(key)}
          >
            {word}
          </ActionButton>
        ))}
      </Group>
      {hint !== undefined && <Text {...TYPE.caption}>{hint}</Text>}
      {says}
    </Stack>
  );
}
