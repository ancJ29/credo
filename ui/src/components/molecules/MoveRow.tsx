import type { FlowColour, FlowIcon } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconUserPlus } from '@tabler/icons-react';
import { Fragment, type ReactNode } from 'react';
import { ICON_SIZES, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import classes from './MoveRow.module.css';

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
  /** The press's own icon, drawn in place of the give's (a plain press that moves no status). */
  symbol?: ReactNode;
  main?: boolean;
  /** Stays open while the other presses are held (it saves nothing of the record). */
  open?: boolean;
  /** Moves the record nowhere (the urgent mark): in the arranged row it stands after every press that does. */
  aside?: boolean;
  onPress: () => void;
};

/** A take-away (a cancel) that a page draws apart from the row: its words, the colour and icon the company gave it if any, and what it does. */
export type RowTake = { word: string; colour?: FlowColour; icon?: FlowIcon; onPress: () => void };

/** See its gallery entry. */
export function MoveRow({
  label,
  moves,
  busy,
  disabled = false,
  hint,
  main,
  acts = [],
  arranged = false,
  inline = false,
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
  /** The order page's row from a tablet's width: the main step, the plain press ("Giao đơn này"), then the outlined ones (`orderedPresses`). */
  arranged?: boolean;
  /** The row has no box of its own: its presses join the acts row it stands in, as wide as their words, and what it says goes under that row (`data-act`). */
  inline?: boolean;
  onMove: (key: string) => void;
  says?: ReactNode;
}) {
  if (moves.length === 0 && main === undefined && acts.length === 0) return null;
  const offered = moves.map((move) => movePress(move, 'other', onMove));
  const button = (press: Press) => (
    <PressButton
      press={press}
      busy={busy}
      tall={arranged || inline}
      disabled={press.open === true ? undefined : disabled}
    />
  );
  const under = (
    <>
      {hint !== undefined && <Text {...TYPE.caption}>{hint}</Text>}
      {says}
    </>
  );
  const joined = (presses: Press[]) => (
    <div data-act="through" role="group" aria-label={label}>
      {presses.map((press) => (
        <div key={press.key} data-act="press">
          {button(press)}
        </div>
      ))}
      <div data-act="under">{under}</div>
    </div>
  );
  if (!arranged && inline) return joined(offered);
  if (!arranged)
    // The moves, in one wrapped line.
    return (
      <Stack className={classes.row} data-breaks gap="xs" role="group" aria-label={label}>
        <Group gap="xs">
          {offered.map((press) => (
            <Fragment key={press.key}>{button(press)}</Fragment>
          ))}
        </Group>
        {under}
      </Stack>
    );
  const all = orderedPresses(moves, main, acts, onMove);
  if (inline) return joined(all);
  return (
    <Stack
      className={classes.row}
      data-breaks
      gap={8}
      role="group"
      aria-label={label}
      align="flex-end"
    >
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {all.map((press) => (
          <div key={press.key}>{button(press)}</div>
        ))}
      </div>
      {under}
    </Stack>
  );
}

/** One button of the row, whether it is made from a move or an act; `open` is not held by `disabled`. `to` makes it a link. */
export type Press = {
  key: string;
  word: string;
  meaning: 'main' | 'other' | 'plain';
  colour?: FlowColour | undefined;
  icon?: FlowIcon | undefined;
  symbol?: ReactNode;
  open?: boolean;
  aside?: boolean;
  to?: string;
  onPress?: () => void;
};

const movePress = (
  move: Move,
  meaning: Press['meaning'],
  onMove: (key: string) => void,
): Press => ({ ...move, meaning, onPress: () => onMove(move.key) });

const actPress = (act: RowAct, meaning: Press['meaning']): Press => ({
  ...act,
  meaning,
  symbol:
    act.symbol ?? (act.uiIcon === true ? <IconUserPlus size={ICON_SIZES.button} /> : undefined),
});

/** An order's presses in their fixed order: the next step (filled; else the act marked main), the plain presses, the
 * other moves and the presses with a colour (outlined), and last what moves nothing. A phone's foot takes the first two. */
export function orderedPresses(
  moves: readonly Move[],
  main: Move | undefined,
  acts: readonly RowAct[],
  onMove: (key: string) => void,
): Press[] {
  const filled = acts.find((act) => act.main === true);
  const next =
    main !== undefined
      ? { ...movePress(main, 'main', onMove), key: 'main' }
      : filled !== undefined
        ? { ...actPress(filled, 'main'), key: 'main' }
        : undefined;
  const rowed = acts.filter((act) => act !== filled || main !== undefined);
  const shown = rowed.filter((act) => act.aside !== true);
  return [
    ...(next === undefined ? [] : [next]),
    ...shown.filter((act) => act.colour === undefined).map((act) => actPress(act, 'plain')),
    ...moves.map((move) => movePress(move, 'other', onMove)),
    ...shown.filter((act) => act.colour !== undefined).map((act) => actPress(act, 'other')),
    ...rowed.filter((act) => act.aside === true).map((act) => actPress(act, 'plain')),
  ];
}

/** A press as its button: the row's, and a phone's foot's. */
export function PressButton({
  press: { word, meaning, colour, icon, symbol, to, onPress },
  busy,
  tall,
  disabled,
  wide = false,
}: {
  press: Press;
  busy: boolean;
  tall: boolean;
  disabled: boolean | undefined;
  wide?: boolean;
}) {
  return (
    <ActionButton
      meaning={meaning}
      wide={wide}
      actColour={colour}
      actIcon={icon}
      icon={symbol}
      busy={busy}
      tall={tall}
      disabled={disabled}
      {...(to === undefined ? {} : { to })}
      {...(onPress === undefined ? {} : { onClick: onPress })}
    >
      {word}
    </ActionButton>
  );
}
