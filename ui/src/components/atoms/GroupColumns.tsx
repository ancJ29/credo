import type { ReactNode } from 'react';
import classes from './GroupColumns.module.css';

/** See its gallery entry. */
export function GroupColumns({ children }: { children: ReactNode }) {
  return (
    <div className={classes.box}>
      <div className={classes.grid}>{children}</div>
    </div>
  );
}
