import type { FlowColour, FlowIcon } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconUserPlus } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { ICON_SIZES, PHONE_QUERY, PRESS_QUERY, TYPE } from '../../design-system/tokens';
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
  /** The press's own icon, drawn in place of the give's (a plain press that moves no status). */
  symbol?: ReactNode;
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
  arranged = false,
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
  onMove: (key: string) => void;
  says?: ReactNode;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const stacked = useMatches(null, PRESS_QUERY);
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
  if (arranged) {
    // The order page's row, in the fixed order: the next step (filled), the plain press, the other moves and presses (outlined), the take-away.
    const shown = acts.filter((act) => act !== filled || main !== undefined);
    const plain = shown.filter((act) => act.colour === undefined);
    const outlined = shown.filter((act) => act.colour !== undefined);
    const press = (wide: boolean) => [
      ...(mainButton === null
        ? []
        : [
            {
              key: 'main',
              lead: true,
              node:
                main !== undefined ? (
                  <ActionButton
                    meaning="main"
                    wide={wide}
                    actColour={main.colour}
                    actIcon={main.icon}
                    busy={busy}
                    disabled={disabled}
                    onClick={() => onMove(main.key)}
                  >
                    {main.word}
                  </ActionButton>
                ) : (
                  <ActionButton
                    meaning="main"
                    wide={wide}
                    actColour={filled!.colour}
                    actIcon={filled!.icon}
                    busy={busy}
                    disabled={disabled}
                    onClick={filled!.onPress}
                  >
                    {filled!.word}
                  </ActionButton>
                ),
            },
          ]),
      ...[
        ...plain.map((act) => ({ act, move: undefined })),
        ...moves.map((move) => ({ act: undefined, move })),
        ...outlined.map((act) => ({ act, move: undefined })),
      ].map(({ act, move }) => ({
        key: act?.key ?? move!.key,
        lead: act !== undefined && act.colour === undefined,
        node: (
          <ActionButton
            meaning={act !== undefined && act.colour === undefined ? 'plain' : 'other'}
            wide={wide}
            actColour={act?.colour ?? move?.colour}
            actIcon={act?.icon ?? move?.icon}
            icon={
              act?.symbol ??
              (act?.uiIcon === true ? <IconUserPlus size={ICON_SIZES.button} /> : undefined)
            }
            busy={busy}
            disabled={disabled}
            onClick={() => (act ? act.onPress() : onMove(move.key))}
          >
            {act?.word ?? move!.word}
          </ActionButton>
        ),
      })),
      ...(take === undefined
        ? []
        : [
            {
              key: 'take',
              lead: false,
              node: (
                <ActionButton
                  meaning="other"
                  wide={wide}
                  actColour={take.colour ?? 'danger'}
                  actIcon={take.icon ?? 'circle-x'}
                  busy={busy}
                  onClick={take.onPress}
                >
                  {take.word}
                </ActionButton>
              ),
            },
          ]),
    ];
    let buttons: ReactNode;
    if (stacked) {
      const all = press(true);
      // Row 1: the main beside the plain press, each as wide as its words (never cut), the two sharing the line when they fit and one a line when they do not; the rest in rows of two, a lone one the whole width.
      const first = all.filter((one) => one.lead).slice(0, 2);
      const rest = all.filter((one) => !first.includes(one));
      const rows = [
        ...(first.length > 0 ? [first] : []),
        ...Array.from({ length: Math.ceil(rest.length / 2) }, (_, at) =>
          rest.slice(at * 2, at * 2 + 2),
        ),
      ];
      buttons = rows.map((row, at) => (
        <div
          key={row.map(({ key }) => key).join()}
          style={{
            display: 'flex',
            gap: 8,
            ...(at === 0 && first.length === 2 ? { flexWrap: 'wrap' } : {}),
          }}
        >
          {row.map(({ key, node }) => (
            <div
              key={key}
              style={
                at === 0 && first.length === 2
                  ? { flex: '1 1 auto', whiteSpace: 'nowrap' }
                  : { flex: '1 1 0', minWidth: 0 }
              }
            >
              {node}
            </div>
          ))}
        </div>
      ));
    } else {
      buttons = (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {press(false).map(({ key, node }) => (
            <div key={key}>{node}</div>
          ))}
        </div>
      );
    }
    return (
      <Stack gap={8} role="group" aria-label={label} align={stacked ? 'stretch' : 'flex-end'}>
        {buttons}
        {hint !== undefined && <Text {...TYPE.caption}>{hint}</Text>}
        {says}
      </Stack>
    );
  }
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
