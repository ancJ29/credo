import { Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { WEIGHTS } from '../design-system/tokens';

/** One section of a group's page: its title (16 px, at the title weight), an optional line under it, and what it holds. The page puts a hairline between sections, never a card around one. */
export function SettingsSection({
  title,
  line,
  children,
}: {
  title: string;
  line?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <Stack gap="md">
        <Stack gap={2}>
          <Title order={3} fz="md" fw={WEIGHTS.title}>
            {title}
          </Title>
          {line && (
            <Text size="sm" c="dimmed">
              {line}
            </Text>
          )}
        </Stack>
        {children}
      </Stack>
    </section>
  );
}
