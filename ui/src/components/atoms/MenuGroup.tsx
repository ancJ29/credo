import type { ReactNode } from 'react';
import classes from './MenuGroup.module.css';

/** One group of a list page's rows (More's, the settings landing's): below 768 plain rows running to the screen's edges, as every list of a phone, and from 768 the same rows in a bordered panel, or with no panel where `framed` is false (the rows then draw their own frames). The rows are the page's own parts; the group holds no state. */
export function MenuGroup({ children, framed = true }: { children: ReactNode; framed?: boolean }) {
  return (
    <div className={framed ? `${classes.group} ${classes.framed}` : classes.group}>{children}</div>
  );
}
