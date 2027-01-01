import { Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { PHONE_QUERY, TYPE, WEIGHTS } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { Caption } from '../atoms/Caption';
import { Fold } from '../atoms/Fold';
import classes from './SettingsSection.module.css';

/** How a section folds on a phone: the grey line of what it holds, whether that line may take two lines, and
 * whether it is opened. */
type Folded = { line?: string | undefined; lineTwo?: boolean; opens?: boolean | number };

/** See its gallery entry. */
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
  if (phone && fold && title !== undefined) {
    return (
      <section id={id} className={classes.section} data-fold="true">
        <Fold
          title={title}
          line={fold.line}
          lineTwo={fold.lineTwo}
          titleProps={TYPE.rowTitle}
          ruled
          reveal={fold.opens}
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
      // With no head there is no column to leave for one: the body starts under the page's title.
      data-headless={title === undefined && !line ? 'true' : undefined}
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
