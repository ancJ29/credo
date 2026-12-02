import { Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { WEIGHTS } from '../../design-system/tokens';
import classes from './SettingsSection.module.css';

/** One section of a group's page: its title (16 px, at the title weight), an optional line under it (beside it from 1280, in a column of its own at least 10 rem wide with a gap, where `beside` says so; under it below), and what it holds. The page puts a hairline between sections, never a card around one. */
export function SettingsSection({
  title,
  line,
  beside,
  children,
}: {
  title: string;
  line?: string;
  beside?: boolean;
  children: ReactNode;
}) {
  return (
    <section>
      <Stack gap="md">
        <div className={classes.sectionHead} data-beside={beside ? 'true' : undefined}>
          <Title order={3} fz="md" fw={WEIGHTS.title}>
            {title}
          </Title>
          {line && (
            <Text size="sm" c="dimmed">
              {line}
            </Text>
          )}
        </div>
        {children}
      </Stack>
    </section>
  );
}
