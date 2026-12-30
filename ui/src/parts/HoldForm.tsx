import type { ReactNode } from 'react';
import type { PageProps } from '../page';
import classes from './HoldForm.module.css';

/** A form whose photos are on their way takes nothing more, so that nothing typed is dropped: while `closed`, every
 * box, picker and press inside it is off, and so is a paste into it. Where the company takes no orders by message no
 * save carries a photo, and the form is drawn as it is. */
export function HoldForm({
  page,
  closed,
  children,
}: {
  page: Pick<PageProps, 'byMessage'>;
  closed: boolean;
  children: ReactNode;
}) {
  if (page.byMessage !== true) return children;
  return (
    <fieldset className={classes.hold} disabled={closed}>
      {children}
    </fieldset>
  );
}

/** Whether `node` stands in a form that is closed now. */
export const isClosed = (node: Element) => node.closest('fieldset[disabled]') !== null;
