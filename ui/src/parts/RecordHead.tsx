import type { ReactNode } from 'react';
import { BackLink } from '../components/atoms/BackLink';
import { ActRow } from './ActRow';
import classes from './OrderHead.module.css';

/** The head of a customer's, a product's or a person's page read from 768, as an order's is: the way back, what names
 * the record, then the one row of acts (`ActRow`), none where the reader has no act. */
export function RecordHead({
  back,
  title,
  children,
}: {
  back: { href: string; children: string };
  title: ReactNode;
  /** The acts, each saying its place by `data-act`. */
  children: ReactNode;
}) {
  return (
    <div className={classes.head}>
      <BackLink {...back} />
      {title}
      <ActRow>{children}</ActRow>
    </div>
  );
}
