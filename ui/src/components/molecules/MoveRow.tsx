import type { FlowColour } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { useMatches } from '../../useMatches';

/** One status a record may be moved to: its key, the act its button says (never the status's name alone) and the colour the company gave that button, if any. */
export type Move = { key: string; word: string; colour?: FlowColour };

/** The moves a record allows from where it stands: one button for each status the company’s map allows, each named for its act (the status’s own act, or “Chuyển sang” and its name), a press moving at once and asking nothing, drawn in the colour the company gave it where it gave one (the main filled, another outlined). The label names the group for a screen reader and is not drawn. Busy while a move is made, it takes no second press; `disabled` takes every press while the page cannot move yet, and `hint` says why under the buttons; what the move left (a refusal, a newer record) is `says`, drawn under the buttons. A move given as `main` is the page’s one filled button, above the others (the whole width on a phone), pressed as any other; the row then keeps the rest. With no move to offer it draws nothing, so a company that sets none has no row. */
export function MoveRow({
  label,
  moves,
  busy,
  disabled = false,
  hint,
  main,
  onMove,
  says,
}: {
  label: string;
  moves: readonly Move[];
  busy: boolean;
  disabled?: boolean;
  hint?: string;
  main?: Move;
  onMove: (key: string) => void;
  says?: ReactNode;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  if (moves.length === 0 && main === undefined) return null;
  return (
    <Stack gap="xs" role="group" aria-label={label}>
      {main !== undefined && (
        <ActionButton
          meaning="main"
          wide={phone}
          actColour={main.colour}
          busy={busy}
          disabled={disabled}
          onClick={() => onMove(main.key)}
        >
          {main.word}
        </ActionButton>
      )}
      <Group gap="xs">
        {moves.map(({ key, word, colour }) => (
          <ActionButton
            key={key}
            meaning="other"
            actColour={colour}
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
