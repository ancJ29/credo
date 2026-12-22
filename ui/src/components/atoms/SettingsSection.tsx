import { Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { WEIGHTS } from '../../design-system/tokens';
import classes from './SettingsSection.module.css';

/** One section of a group's page: its title (16 px, at the title weight), an optional line under it (beside it from 1280, in a column of its own at least 10 rem wide with a gap, where `beside` says so; under it below), and what it holds. Where `split` says so, from 1280 the section is two columns: the title with its line under it in a fixed column of 18 rem at the left, what it holds beside it at the right, filling the page's width; where `narrow` says so too (a form with its preview beside it), the head's column is 9 rem; below 1280 it is stacked as always. An `id` makes it the target of an address's `#`, and it comes to rest below the fixed header. The page puts a hairline between sections, never a card around one. */
export function SettingsSection({
  title,
  line,
  beside,
  split,
  narrow,
  id,
  children,
}: {
  title?: string;
  line?: string;
  beside?: boolean;
  split?: boolean;
  narrow?: boolean;
  id?: string;
  children: ReactNode;
}) {
  // A page whose own title says it gives none, and the section draws only its line and what it holds.
  return (
    <section
      id={id}
      className={classes.section}
      data-split={split ? 'true' : undefined}
      data-narrow={split && narrow ? 'true' : undefined}
    >
      <div className={classes.sectionHead} data-beside={beside ? 'true' : undefined}>
        {title !== undefined && (
          <Title order={3} fz="md" fw={WEIGHTS.title}>
            {title}
          </Title>
        )}
        {line && (
          <Text size="sm" c="dimmed">
            {line}
          </Text>
        )}
      </div>
      <div className={classes.body}>{children}</div>
    </section>
  );
}
