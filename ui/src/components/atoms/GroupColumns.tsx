import type { ReactNode } from 'react';
import classes from './GroupColumns.module.css';

/** The groups of a settings list (the company page's, the root's ticks, the settings landing's), each whole in its own column: one column at most `WIDTHS.column` wide, two side by side where the page's own width holds two fields and a gap, in the order given. A shorter group leaves space under it, never a row out of its group. The groups are the page's own parts; this one holds no state. */
export function GroupColumns({ children }: { children: ReactNode }) {
  return (
    <div className={classes.box}>
      <div className={classes.grid}>{children}</div>
    </div>
  );
}
