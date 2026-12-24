import type { ReactNode } from 'react';
import classes from './MenuGroup.module.css';

/** See its gallery entry. */
export function MenuGroup({
  children,
  framed = true,
  last,
}: {
  children: ReactNode;
  framed?: boolean;
  last?: boolean;
}) {
  const own = [classes.group, framed && classes.framed, last && classes.last]
    .filter(Boolean)
    .join(' ');
  return <div className={own}>{children}</div>;
}
