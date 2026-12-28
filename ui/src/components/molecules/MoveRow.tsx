import type { FlowColour, FlowIcon } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconUserPlus } from '@tabler/icons-react';
import { Fragment, type ReactNode } from 'react';
import { ICON_SIZES, PRESS_QUERY, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { useMatches } from '../../useMatches';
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

/** The row's last button, the take-away (a cancel): outlined in red, with its circle-X (the cancelled status's own colour and icon). */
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
  take,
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
  take?: RowTake;
  /** The order page's row: the main step, the plain press ("Giao đơn này"), then the outlined ones and the take-away, in two rows below 1200 and in one line from it. */
  arranged?: boolean;
  /** The row has no box of its own: its presses join the acts row it stands in, as wide as their words, and what it says goes under that row (`data-act`). */
  inline?: boolean;
  onMove: (key: string) => void;
  says?: ReactNode;
}) {
  const stacked = useMatches(null, PRESS_QUERY);
  if (moves.length === 0 && main === undefined && acts.length === 0 && take === undefined)
    return null;
  const moved = (move: Move, meaning: Press['meaning']): Press => ({
    ...move,
    meaning,
    onPress: () => onMove(move.key),
  });
  const own = (act: RowAct, meaning: Press['meaning']): Press => ({
    ...act,
    meaning,
    symbol:
      act.symbol ?? (act.uiIcon === true ? <IconUserPlus size={ICON_SIZES.button} /> : undefined),
  });
  const offered = moves.map((move) => moved(move, 'other'));
  // The take-away stays open while the other presses are held.
  const taken: Press[] =
    take === undefined
      ? []
      : [
          {
            ...take,
            key: 'take',
            colour: take.colour ?? 'danger',
            icon: take.icon ?? 'circle-x',
            meaning: 'other',
            open: true,
          },
        ];
  const button = ({ word, meaning, colour, icon, symbol, open, onPress }: Press, wide: boolean) => (
    <ActionButton
      meaning={meaning}
      wide={wide}
      actColour={colour}
      actIcon={icon}
      icon={symbol}
      busy={busy}
      tall={arranged || inline}
      disabled={open === true ? undefined : disabled}
      onClick={onPress}
    >
      {word}
    </ActionButton>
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
          {button(press, false)}
        </div>
      ))}
      <div data-act="under">{under}</div>
    </div>
  );
  if (!arranged && inline) return joined([...offered, ...taken]);
  if (!arranged)
    // The moves and the take-away, in one wrapped line.
    return (
      <Stack className={classes.row} data-breaks gap="xs" role="group" aria-label={label}>
        <Group gap="xs">
          {[...offered, ...taken].map((press) => (
            <Fragment key={press.key}>{button(press, false)}</Fragment>
          ))}
        </Group>
        {under}
      </Stack>
    );
  // The order page's row, in the fixed order: the next step (filled), the plain press, the other moves and presses (outlined), what moves nothing, the take-away. Every press is one size.
  const filled = acts.find((act) => act.main === true);
  const next =
    main !== undefined
      ? { ...moved(main, 'main'), key: 'main' }
      : filled !== undefined
        ? { ...own(filled, 'main'), key: 'main', symbol: undefined }
        : undefined;
  const rowed = acts.filter((act) => act !== filled || main !== undefined);
  const shown = rowed.filter((act) => act.aside !== true);
  const all = [
    ...(next === undefined ? [] : [next]),
    ...shown.filter((act) => act.colour === undefined).map((act) => own(act, 'plain')),
    ...offered,
    ...shown.filter((act) => act.colour !== undefined).map((act) => own(act, 'other')),
    ...rowed.filter((act) => act.aside === true).map((act) => own(act, 'plain')),
    ...taken,
  ];
  if (inline) return joined(all);
  let buttons: ReactNode;
  if (stacked) {
    // Row 1: the main beside the plain press, each as wide as its words (never cut), the two sharing the line when they fit and one a line when they do not; the rest in rows of two (halves where the words allow), a lone one the whole width.
    // What moves nothing is not drawn up beside the main one, past a move still below it.
    const outlined = all.some((press) => press.meaning === 'other' && press.key !== 'take');
    const first = all
      .filter((press) => press.meaning !== 'other' && !(outlined && press.aside === true))
      .slice(0, 2);
    const rest = all.filter((press) => !first.includes(press));
    const rows = [
      ...(first.length > 0 ? [first] : []),
      ...Array.from({ length: Math.ceil(rest.length / 2) }, (_, at) =>
        rest.slice(at * 2, at * 2 + 2),
      ),
    ];
    // Two on a line are never cut: where their words do not fit it together, each takes a line. `fit-content` is the words'
    // width, at most the line's: one wider than the line takes it whole and breaks its words (`MoveRow.module.css`).
    buttons = rows.map((row, at) => (
      <div
        key={row.map(({ key }) => key).join()}
        style={{ display: 'flex', gap: 8, ...(row.length === 2 ? { flexWrap: 'wrap' } : {}) }}
      >
        {row.map((press) => (
          <div
            key={press.key}
            // a grid, so that the press is as high as the one beside it (a phone's main one is 48)
            style={{
              display: 'grid',
              ...(at === 0 && first.length === 2
                ? { flex: '1 1 auto', whiteSpace: 'nowrap' }
                : { flex: '1 1 0', minWidth: row.length === 2 ? 'fit-content' : 0 }),
            }}
          >
            {button(press, true)}
          </div>
        ))}
      </div>
    ));
  } else {
    buttons = (
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {all.map((press) => (
          <div key={press.key}>{button(press, false)}</div>
        ))}
      </div>
    );
  }
  return (
    <Stack
      className={classes.row}
      data-breaks
      gap={8}
      role="group"
      aria-label={label}
      align={stacked ? 'stretch' : 'flex-end'}
    >
      {buttons}
      {under}
    </Stack>
  );
}

/** One button of the row, whichever of a move, an act or the take-away it is made from; `open` is not held by `disabled`. */
type Press = {
  key: string;
  word: string;
  meaning: 'main' | 'other' | 'plain';
  colour?: FlowColour | undefined;
  icon?: FlowIcon | undefined;
  symbol?: ReactNode;
  open?: boolean;
  aside?: boolean;
  onPress: () => void;
};
