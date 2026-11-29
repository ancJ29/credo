import { ActionIcon, Tooltip } from '@mantine/core';
import type { ReactNode } from 'react';

/** An act drawn as its icon alone, named by its words for a reader of the screen and as a tip under the pointer: pressed, or followed to an address outside the app (a phone call’s `tel:`). Framed in the default look where it stands among buttons, bare in a table’s row. */
export function IconAction({
  label,
  icon,
  onClick,
  href,
  framed,
}: {
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
  framed?: boolean;
}) {
  const look = framed ? 'default' : 'subtle';
  return (
    <Tooltip label={label} withinPortal={false}>
      {href === undefined ? (
        <ActionIcon variant={look} size="input-sm" aria-label={label} onClick={onClick}>
          {icon}
        </ActionIcon>
      ) : (
        <ActionIcon component="a" href={href} variant={look} size="input-sm" aria-label={label}>
          {icon}
        </ActionIcon>
      )}
    </Tooltip>
  );
}
