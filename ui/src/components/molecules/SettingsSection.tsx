import { Title } from '@mantine/core';
import { type ReactNode, useState } from 'react';
import { PHONE_QUERY, TYPE, WEIGHTS } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { Caption } from '../atoms/Caption';
import { Fold } from '../atoms/Fold';
import classes from './SettingsSection.module.css';

/** How a section folds on a phone: the grey line of what it holds, and whether it is opened. */
type Folded = { line: string; opens?: boolean };

/** One section of a group's page: its title (16 px, at the title weight), an optional line under it, and what it holds. Where `split` says so, from 1280 the section is two columns: the title with its line under it in a fixed column of 9 rem at the left, what it holds beside it at the right, at most `WIDTHS.column` wide, the same on every page of a settings group; where `wide` says so too (a head that is a sentence), the head's column is 18 rem and what it holds is not held to a width; below 1280 it is stacked as always. Given `fold`, on a phone the section is a ruled `Fold` closed at first, its title in the row title and `fold.line` the grey line of what it holds (a page of one section gives none and stays open); `fold.opens` opens it, and it stays open once opened, so a box the server or the form refused is never behind a closed fold; from 768 `fold` changes nothing. An `id` makes it the target of an address's `#`, and it comes to rest below the fixed header. The page puts a hairline between sections, never a card around one. */
export function SettingsSection({
  title,
  line,
  split,
  wide,
  id,
  fold,
  children,
}: {
  title?: string;
  line?: string;
  split?: boolean;
  wide?: boolean;
  id?: string;
  fold?: Folded;
  children: ReactNode;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const [opened, setOpened] = useState(false);
  if (fold?.opens && !opened) setOpened(true);
  if (phone && fold && title !== undefined) {
    return (
      <section id={id} className={classes.section} data-fold="true">
        <Fold
          key={String(opened)}
          title={title}
          line={fold.line}
          titleProps={TYPE.rowTitle}
          ruled
          startOpen={opened}
        >
          {children}
        </Fold>
      </section>
    );
  }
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
        {line && <Caption>{line}</Caption>}
      </div>
      <div className={classes.body}>{children}</div>
    </section>
  );
}
