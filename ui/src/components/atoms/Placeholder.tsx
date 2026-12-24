import { Text } from '@mantine/core';
import { TOKENS } from '../../design-system/tokens';
import type { ReactNode } from 'react';

/** See its gallery entry. */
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
