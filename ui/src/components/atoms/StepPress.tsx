import type { ReactNode } from 'react';
import classes from './StepPress.module.css';

/** A square press with an icon alone (the day control's back and forward), named for a screen reader by its `label`; its size is the `--day-h` its parent sets. */
export function StepPress({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className={classes.press} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}
