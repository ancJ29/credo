import type { FlowColour, FlowIcon } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconUserPlus } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ICON_SIZES, PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { useMatches } from '../../useMatches';

/** One status a record may be moved to: its key, the act its button says (never the status's name alone) and the colour the company gave that button, if any. */
export type Move = { key: string; word: string; colour?: FlowColour; icon?: FlowIcon };

/** A press of the page's own in the row, beside the moves: its key, its words, the colour the company gave it, what it does, and whether it is the page's main act (drawn filled). */
export type RowAct = {
  key: string;
  word: string;
  colour?: FlowColour;
  icon?: FlowIcon;
  /** The press moves no status and says so with its own icon (the give's user-plus). */
  uiIcon?: boolean;
  main?: boolean;
  onPress: () => void;
};

/** The row's last button, the take-away (a cancel): outlined in red, with its circle-X (the cancelled status's own colour and icon). */
export type RowTake = { word: string; colour?: FlowColour; icon?: FlowIcon; onPress: () => void };

/** The moves a record allows from where it stands: one button for each status the company’s map allows, each named for its act (the status’s own act, or “Chuyển sang” and its name), a press moving at once and asking nothing, drawn in the colour the company gave it where it gave one (the main filled, another outlined). The label names the group for a screen reader and is not drawn. Busy while a move is made, it takes no second press; `disabled` takes every press while the page cannot move yet, and `hint` says why under the buttons; what the move left (a refusal, a newer record) is `says`, drawn under the buttons. Given `acts` (the page's own presses: the confirm, the give) they are drawn after the moves, and the one marked `main` is the filled button; given `take` it is the row's last button, outlined in red with its circle-X so colour is never its only sign. A move given as `main` is the page’s one filled button, above the others (the whole width on a phone), pressed as any other; the row then keeps the rest. With no move to offer it draws nothing, so a company that sets none has no row. */
export function MoveRow({
  label,
  moves,
  busy,
  disabled = false,
  hint,
  main,
  acts = [],
  take,
  onMove,
  says,
}: {
  label: string;
  moves: readonly Move[];
  busy: boolean;
  disabled?: boolean;
  hint?: string;
  main?: Move;
  acts?: readonly RowAct[];
  take?: RowTake;
  onMove: (key: string) => void;
  says?: ReactNode;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const filled = acts.find((act) => act.main === true);
  if (moves.length === 0 && main === undefined && acts.length === 0 && take === undefined)
    return null;
  const mainButton =
    main !== undefined ? (
      <ActionButton
        meaning="main"
        wide={phone}
        actColour={main.colour}
        actIcon={main.icon}
        busy={busy}
        disabled={disabled}
        onClick={() => onMove(main.key)}
      >
        {main.word}
      </ActionButton>
    ) : filled !== undefined ? (
      <ActionButton
        meaning="main"
        wide={phone}
        actColour={filled.colour}
        actIcon={filled.icon}
        busy={busy}
        disabled={disabled}
        onClick={filled.onPress}
      >
        {filled.word}
      </ActionButton>
    ) : null;
  // On a phone the main is the whole width above the rest; from 768 everything is one wrapped line.
  return (
    <Stack gap="xs" role="group" aria-label={label}>
      {phone && mainButton}
      <Group gap="xs">
        {!phone && mainButton}
        {moves.map(({ key, word, colour, icon }) => (
          <ActionButton
            key={key}
            meaning="other"
            actColour={colour}
            actIcon={icon}
            busy={busy}
            disabled={disabled}
            onClick={() => onMove(key)}
          >
            {word}
          </ActionButton>
        ))}
        {acts
          .filter((act) => act !== filled || main !== undefined)
          .map((act) => (
            <ActionButton
              key={act.key}
              meaning={act.colour === undefined ? 'plain' : 'other'}
              actColour={act.colour}
              actIcon={act.icon}
              icon={act.uiIcon === true ? <IconUserPlus size={ICON_SIZES.button} /> : undefined}
              busy={busy}
              disabled={disabled}
              onClick={act.onPress}
            >
              {act.word}
            </ActionButton>
          ))}
        {take !== undefined && (
          <ActionButton
            meaning="other"
            actColour={take.colour ?? 'danger'}
            actIcon={take.icon ?? 'circle-x'}
            busy={busy}
            onClick={take.onPress}
          >
            {take.word}
          </ActionButton>
        )}
      </Group>
      {hint !== undefined && <Text {...TYPE.caption}>{hint}</Text>}
      {says}
    </Stack>
  );
}
