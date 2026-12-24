import { Drawer } from '@mantine/core';
import { type ReactNode, useId } from 'react';
import { BottomSheet } from '../atoms/BottomSheet';
import classes from './PickerSheet.module.css';

// One choice of the sheet: its key, its words, how many records it would keep and a mark drawn before its words (a language's flag).
export type PickerChoice = { value: string; label: string; count?: number; lead?: ReactNode };

/** The pick of one value for one filter, as a bottom sheet as tall as its rows (never over nine tenths of the screen, the rows scrolling past that) drawn where it stands, never in a portal: a grab handle, the filter’s name as its title with a close, and one row of 52 px a choice, each a radio with its words and, at its end in muted text, how many records it keeps. A choice may carry a mark before its words, which a reader of the screen skips. The chosen row is on the brand’s tint. A press on a row applies the choice and closes the sheet; the scrim, the close, Escape and a pull down on the handle close it unchanged. It holds no state: the screen says which is chosen and what a pick does. */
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

/** The sheet’s rows alone, for a pick drawn elsewhere (a popover from a tablet’s width): a radio group named `label`, one row a choice. */
export function PickerChoices({
  label,
  choices,
  chosen,
  onPick,
}: {
  label: string;
  choices: PickerChoice[];
  chosen: string;
  onPick: (value: string) => void;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label}>
      {choices.map(({ value, label: words, count, lead }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={value === chosen}
          aria-labelledby={`${id}-${value}-words`}
          aria-describedby={count === undefined ? undefined : `${id}-${value}-count`}
          className={value === chosen ? `${classes.choice} ${classes.chosen}` : classes.choice}
          onClick={() => onPick(value)}
        >
          <span className={classes.radio} aria-hidden />
          {lead && (
            <span aria-hidden style={{ display: 'flex' }}>
              {lead}
            </span>
          )}
          <span id={`${id}-${value}-words`} className={classes.words}>
            {words}
          </span>
          {count !== undefined && (
            <span id={`${id}-${value}-count`} className={classes.count}>
              {count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
