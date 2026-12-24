import type { ReactNode } from 'react';
import classes from './CardFrame.module.css';

/** See its gallery entry. */
export function CardFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className={classes.frame} aria-label={label}>
      {children}
    </section>
  );
}
