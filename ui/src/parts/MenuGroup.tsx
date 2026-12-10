import type { ReactNode } from 'react';
import classes from './MenuGroup.module.css';

/** One group of a menu page's rows (More's): below 768 plain rows running to the screen's edges, as every list of a phone, and from 768 the same rows in a bordered panel. The rows are `MenuRow`s and the page's other row parts; the group holds no state. */
export function MenuGroup({ children }: { children: ReactNode }) {
  return <div className={classes.group}>{children}</div>;
}
