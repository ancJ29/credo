import type { ReactNode } from 'react';
import classes from './StepPress.module.css';

/** See its gallery entry. */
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
