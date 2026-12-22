import type { ReactNode } from 'react';
import { FieldLabel } from '../atoms/FieldLabel';
import classes from './DaysFilter.module.css';

/** One preset pill: its key, its words, whether the range is it, and what a press does. */
type Preset = { key: string; label: string; lit: boolean; onPress: () => void };

/** See its gallery entry. */
export function DaysFilter({
  label,
  box,
  presets,
}: {
  label: string;
  box: ReactNode;
  presets: Preset[];
}) {
  return (
    <div className={classes.filter}>
      <div aria-hidden>
        <FieldLabel>{label}</FieldLabel>
      </div>
      {box}
      <div className={classes.presets}>
        {presets.map(({ key, label: words, lit, onPress }) => (
          <button
            key={key}
            type="button"
            className={lit ? `${classes.preset} ${classes.lit}` : classes.preset}
            aria-pressed={lit}
            onClick={onPress}
          >
            {words}
          </button>
        ))}
      </div>
    </div>
  );
}
