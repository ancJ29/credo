import { Drawer } from '@mantine/core';
import { type ReactNode, useId } from 'react';
import { BottomSheet } from '../atoms/BottomSheet';
import classes from './PickerSheet.module.css';

// One choice of the sheet: its key, its words, a second grey line under them, how many records it would keep and a mark drawn before its words (a language's flag).
export type PickerChoice = {
  value: string;
  label: string;
  line?: string | undefined;
  count?: number;
  lead?: ReactNode;
};

/** See its gallery entry. */
export function PickerSheet({
  opened,
  onClose,
  title,
  choices,
  chosen,
  onPick,
}: {
  opened: boolean;
  onClose: () => void;
  title: string;
  choices: PickerChoice[];
  chosen: string;
  onPick: (value: string) => void;
}) {
  return (
    <BottomSheet opened={opened} onClose={onClose} title={title}>
      <Drawer.Body className={classes.body}>
        <PickerChoices label={title} choices={choices} chosen={chosen} onPick={onPick} />
      </Drawer.Body>
    </BottomSheet>
  );
}

/** The sheet’s rows alone, for a pick drawn elsewhere (a popover from a tablet’s width): a radio group named `label`, one row a choice; with `multi`, a group of ticks, `chosen` then the keys ticked. With `autoFocus`, the window that traps the focus starts on the first chosen row, or the first. */
export function PickerChoices({
  label,
  choices,
  chosen,
  multi,
  autoFocus,
  onPick,
}: {
  label: string;
  choices: PickerChoice[];
  chosen: string | readonly string[];
  multi?: boolean;
  autoFocus?: boolean;
  onPick: (value: string) => void;
}) {
  const id = useId();
  const held = typeof chosen === 'string' ? [chosen] : chosen;
  const start = Math.max(
    0,
    choices.findIndex(({ value }) => held.includes(value)),
  );
  return (
    <div role={multi ? 'group' : 'radiogroup'} aria-label={label}>
      {choices.map(({ value, label: words, line, count, lead }, at) => {
        const on = held.includes(value);
        const says = [
          ...(line ? [`${id}-${at}-line`] : []),
          ...(count === undefined ? [] : [`${id}-${at}-count`]),
        ];
        return (
          <button
            key={value}
            type="button"
            role={multi ? 'checkbox' : 'radio'}
            aria-checked={on}
            aria-labelledby={`${id}-${at}-words`}
            aria-describedby={says.join(' ') || undefined}
            data-autofocus={(autoFocus && at === start) || undefined}
            className={on ? `${classes.choice} ${classes.chosen}` : classes.choice}
            onClick={() => onPick(value)}
          >
            <span className={multi ? classes.tick : classes.radio} aria-hidden />
            {lead && (
              <span aria-hidden style={{ display: 'flex' }}>
                {lead}
              </span>
            )}
            {line ? (
              <span className={classes.stack}>
                <span id={`${id}-${at}-words`}>{words}</span>{' '}
                <span id={`${id}-${at}-line`} className={classes.line}>
                  {line}
                </span>
              </span>
            ) : (
              <span id={`${id}-${at}-words`} className={classes.words}>
                {words}
              </span>
            )}
            {count !== undefined && (
              <span id={`${id}-${at}-count`} className={classes.count}>
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
