import type { ReactNode } from 'react';
import classes from './CardFrame.module.css';

/** The frame of a card of rows: a white section with a thin line and rounded corners, named for a reader of the page by its `label`. */
export function CardFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className={classes.frame} aria-label={label}>
      {children}
    </section>
  );
}
