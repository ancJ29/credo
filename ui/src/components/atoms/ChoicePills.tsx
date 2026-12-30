import type { CSSProperties } from 'react';
import { deptColour } from '../../design-system/tokens';
import classes from './ChoicePills.module.css';

// One pill: its key and its words, and, for a department, `slot` its colour slot (the pill then draws a dot in the colour of its name's words and avatars, `--credo-dept-<slot>`).
export type Pill = { value: string; label: string; slot?: number };

// What a pill is to a reader of the screen: one of a group's radios, one of several ticks, or a press that says whether it is pressed.
const MODES = {
  one: { group: 'radiogroup', role: 'radio', state: 'aria-checked' },
  several: { group: 'group', role: 'checkbox', state: 'aria-checked' },
  press: { group: 'group', role: undefined, state: 'aria-pressed' },
} as const;

/** See its gallery entry. */
export function ChoicePills({
  mode,
  labelledBy,
  describedBy,
  pills,
  isOn,
  onPress,
}: {
  mode: keyof typeof MODES;
  /** The id of what names the group. */
  labelledBy: string;
  describedBy?: string | undefined;
  pills: Pill[];
  isOn: (value: string) => boolean;
  onPress: (value: string, pill: HTMLButtonElement) => void;
}) {
  const { group, role, state } = MODES[mode];
  return (
    <div
      role={group}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={classes.choices}
    >
      {pills.map(({ value, label, slot }) => (
        <button
          key={value}
          type="button"
          role={role}
          {...{ [state]: isOn(value) }}
          className={isOn(value) ? `${classes.choice} ${classes.chosen}` : classes.choice}
          onClick={(event) => onPress(value, event.currentTarget)}
        >
          {slot !== undefined && (
            <span
              className={classes.dot}
              style={{ '--dot': deptColour(slot) } as CSSProperties}
              aria-hidden
            />
          )}
          {label}
        </button>
      ))}
    </div>
  );
}
