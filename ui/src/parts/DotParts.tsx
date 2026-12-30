import { VisuallyHidden } from '@mantine/core';
import { Fragment } from 'react';
import classes from './DotParts.module.css';

/** A title's parts, a dot between two that stand on one line and none at a line's end or start: a part that does not
 * fit beside the one before it takes a line of its own. A screen reader hears a comma between them. */
export function DotParts({ parts }: { parts: readonly string[] }) {
  return (
    <span className={classes.clip}>
      <span className={classes.row}>
        {parts.map((part, at) => (
          <Fragment key={part}>
            {at > 0 && ' '}
            <span className={classes.part}>
              <span aria-hidden className={classes.dot}>
                ·
              </span>
              {part}
              {at < parts.length - 1 && <VisuallyHidden>,</VisuallyHidden>}
            </span>
          </Fragment>
        ))}
      </span>
    </span>
  );
}
