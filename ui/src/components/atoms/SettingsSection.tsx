import { Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { WEIGHTS } from '../../design-system/tokens';
import classes from './SettingsSection.module.css';

/** One section of a group's page: its title (16 px, at the title weight), an optional line under it, and what it holds. Where `split` says so, from 1280 the section is two columns: the title with its line under it in a fixed column of 9 rem at the left, what it holds beside it at the right, at most `WIDTHS.column` wide, the same on every page of a settings group; where `wide` says so too (a head that is a sentence), the head's column is 18 rem and what it holds is not held to a width; below 1280 it is stacked as always. An `id` makes it the target of an address's `#`, and it comes to rest below the fixed header. The page puts a hairline between sections, never a card around one. */
export function SettingsSection({
  title,
  line,
  split,
  wide,
  id,
  children,
}: {
  title?: string;
  line?: string;
  split?: boolean;
  wide?: boolean;
  id?: string;
  children: ReactNode;
}) {
  // A page whose own title says it gives none, and the section draws only its line and what it holds.
  return (
    <section
      id={id}
      className={classes.section}
      data-split={split ? 'true' : undefined}
      data-wide={split && wide ? 'true' : undefined}
    >
      <div className={classes.sectionHead}>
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
