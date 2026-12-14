import { Text, UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import classes from './MenuRow.module.css';
import { TYPE } from '../../design-system/tokens';
import { useIconSizes } from '../../iconSizes';

/** A row of a menu page: an optional icon, its words and, where it opens an address or a sheet, an arrow at the end; `outside` is the address of another site, a real link opened in a new tab (`noopener noreferrer`); a line between rows and a lit row under the pointer. `end` is what sits before the arrow (the language row's flag and name); a row with it draws the arrow too. `opens` marks a row that opens a dialog, and `hiddenFrom` hides it from a width up. `line` is a second line under its words, grey; `inset` sits the row at a section's inset, with no side padding. */
export function MenuRow({
  icon: Icon,
  to,
  outside,
  onClick,
  end,
  opens,
  hiddenFrom,
  line,
  inset,
  children,
}: {
  icon?: typeof IconChevronRight;
  to?: string;
  outside?: string;
  onClick?: () => void;
  end?: ReactNode;
  opens?: 'dialog';
  hiddenFrom?: 'sm';
  line?: string;
  inset?: boolean;
  children: string;
}) {
  const icons = useIconSizes();
  const words = (
    <>
      {Icon && <Icon size={icons.button} stroke={1.6} aria-hidden />}
      {line === undefined ? (
        <span>{children}</span>
      ) : (
        <span className={classes.words}>
          <span>{children}</span>
          <Text {...TYPE.caption} component="span">
            {line}
          </Text>
        </span>
      )}
      {end ? (
        <span className={classes.end}>
          {end}
          <IconChevronRight size={icons.field} aria-hidden />
        </span>
      ) : (
        (to ?? outside) && <IconChevronRight size={icons.field} className={classes.go} />
      )}
    </>
  );
  const rowClass = [classes.row, hiddenFrom && classes.below, inset && classes.inset]
    .filter(Boolean)
    .join(' ');
  if (outside !== undefined)
    return (
      <UnstyledButton
        component="a"
        href={outside}
        target="_blank"
        rel="noopener noreferrer"
        className={rowClass}
        hiddenFrom={hiddenFrom}
      >
        {words}
      </UnstyledButton>
    );
  return to ? (
    <UnstyledButton component={Link} to={to} className={rowClass} hiddenFrom={hiddenFrom}>
      {words}
    </UnstyledButton>
  ) : (
    <UnstyledButton
      className={rowClass}
      hiddenFrom={hiddenFrom}
      aria-haspopup={opens}
      onClick={onClick}
    >
      {words}
    </UnstyledButton>
  );
}
