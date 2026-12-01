import { Text } from '@mantine/core';
import type { ReactNode } from 'react';

/** The words that stand where a value is missing: italic and muted, so a screen never reads as broken. Drawn as a line of its own (small text) where a section has nothing to show, or `inline` inside a line of a row, taking the row’s own size and `id`/`className`. */
export function Placeholder({
  children,
  inline,
  id,
  className,
}: {
  children: ReactNode;
  inline?: boolean;
  id?: string;
  className?: string;
}) {
  return (
    <Text
      id={id}
      className={className}
      component={inline ? 'span' : 'p'}
      inherit={inline}
      size={inline ? undefined : 'sm'}
      fs="italic"
      c="var(--credo-text-muted)"
      m={inline ? undefined : 0}
    >
      {children}
    </Text>
  );
}
