import type { ReactNode } from 'react';
import classes from './SearchRow.module.css';

/** A phone list’s search row, under its title row: the list’s search box (`children`) taking the row’s width and, given `end`, what stands at its end (the filter button), both 44 px. The row sticks under the app bar while the list scrolls, on the page’s own ground, and keeps the room round it that every phone list shares: 8 px from the title row and 10 px to the first row. It draws no box of its own: the screen gives it the one `SearchBox` it draws. */
export function SearchRow({ children, end }: { children?: ReactNode; end?: ReactNode }) {
  return (
    <div className={classes.row}>
      {children && <div className={classes.lead}>{children}</div>}
      {end}
    </div>
  );
}
