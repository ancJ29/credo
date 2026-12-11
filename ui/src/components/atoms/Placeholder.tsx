import { Text } from '@mantine/core';
import { TOKENS } from '../../design-system/tokens';
import type { ReactNode } from 'react';

/** The words that stand where a value is missing: italic and muted, so a screen never reads as broken. Drawn as a line of its own (small text) where a section has nothing to show, or `inline` inside a line of a row, taking the line’s own size. */
export function Placeholder({ children, inline }: { children: ReactNode; inline?: boolean }) {
  return (
    <Text
      component={inline ? 'span' : 'p'}
      inherit={inline}
      size={inline ? undefined : 'sm'}
      fs="italic"
      c="var(--credo-text-muted)"
      m={inline ? undefined : 0}
      pe={inline ? TOKENS.italicLean : undefined}
    >
      {children}
    </Text>
  );
}
