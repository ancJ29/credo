import type { ReactNode } from 'react';
import classes from './SearchRow.module.css';

/** See its gallery entry. */
export function SearchRow({ children, end }: { children?: ReactNode; end?: ReactNode }) {
  return (
    <div className={classes.row}>
      {children && <div className={classes.lead}>{children}</div>}
      {end}
    </div>
  );
}
