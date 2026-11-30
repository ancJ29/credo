import { ActionIcon, Tooltip } from '@mantine/core';
import type { ReactNode } from 'react';

/** An act drawn as its icon alone, named by its words for a reader of the screen and as a tip under the pointer: pressed, or followed to an address outside the app (a phone call’s `tel:`). Framed in the default look where it stands among buttons, bare in a table’s row, and filled where it is a record’s main act. */
export function IconAction({
  label,
  icon,
  onClick,
  href,
  framed,
  main,
  describedBy,
}: {
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
  framed?: boolean;
  main?: boolean;
  describedBy?: string;
}) {
  const look = main ? 'filled' : framed ? 'default' : 'subtle';
  return (
    <Tooltip label={label} withinPortal={false}>
      {href === undefined ? (
        <ActionIcon
          variant={look}
          size="input-sm"
          aria-label={label}
          aria-describedby={describedBy}
          onClick={onClick}
        >
          {icon}
        </ActionIcon>
      ) : (
        <ActionIcon
          component="a"
          href={href}
          variant={look}
          size="input-sm"
          aria-label={label}
          aria-describedby={describedBy}
        >
          {icon}
        </ActionIcon>
      )}
    </Tooltip>
  );
}
