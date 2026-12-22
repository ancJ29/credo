import type { ReactNode } from 'react';
import { flowTone } from '../design-system/tokens';
import classes from './DriverGroup.module.css';

/** A group of the driver's list: a white card with a line, its name over the left and how many notes it holds at the right, then its rows. The late group's name is in the danger's ink; the others in the page's. */
export function DriverGroup({
  title,
  count,
  late,
  children,
}: {
  title: string;
  count: string;
  late: boolean;
  children: ReactNode;
}) {
  return (
    <section className={classes.card} aria-label={title}>
      <div className={classes.head}>
        <h3 className={classes.name} style={late ? { color: flowTone('danger')?.text } : undefined}>
          {title}
        </h3>
        <span className={classes.count}>{count}</span>
      </div>
      {children}
    </section>
  );
}
