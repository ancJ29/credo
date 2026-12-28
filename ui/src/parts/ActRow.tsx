import type { ReactNode } from 'react';
import classes from './ActRow.module.css';

/** The one row of acts under a record's head from 768, from the left, wrapping where it must. Each child says its place
 * by `data-act`: `press` (or a `through` wrapper) in the order given, `turn` over the row, `menu` (the "⋯") after the
 * presses, `take` (the take-away) at the row's right end, `under` below the row, `window` out of the row's flow. A row
 * with nothing in it takes no room. */
export function ActRow({ children }: { children: ReactNode }) {
  return <div className={classes.acts}>{children}</div>;
}
