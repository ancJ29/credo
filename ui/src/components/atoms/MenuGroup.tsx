import type { ReactNode } from 'react';
import classes from './MenuGroup.module.css';

/** One group of a list page's rows (More's, the settings landing's): below 768 plain rows running to the screen's edges, as every list of a phone, and from 768 the same rows in a bordered panel, or with no panel where `framed` is false (the rows then draw their own frames, and the group a hairline above and below at every width, no side margin from 768). The rows are the page's own parts; the group holds no state. */
export function MenuGroup({ children, framed = true }: { children: ReactNode; framed?: boolean }) {
  const own = [classes.group, framed && classes.framed].filter(Boolean).join(' ');
  return <div className={own}>{children}</div>;
}
