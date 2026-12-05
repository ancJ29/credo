import { UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import classes from './MenuRow.module.css';
import { useIconSizes } from '../../useMatches';

/** A row of a menu page: an optional icon, its words and, where it opens an address or a sheet, an arrow at the end; a line between rows and a lit row under the pointer. `end` is what sits before the arrow (the language row's flag and name); a row with it draws the arrow too. `opens` marks a row that opens a dialog, and `hiddenFrom` hides it from a width up. */
export function MenuRow({
  icon: Icon,
  to,
  onClick,
  end,
  opens,
  hiddenFrom,
  children,
}: {
  icon?: typeof IconChevronRight;
  to?: string;
  onClick?: () => void;
  end?: ReactNode;
  opens?: 'dialog';
  hiddenFrom?: 'sm';
  children: string;
}) {
  const icons = useIconSizes();
  const words = (
    <>
      {Icon && <Icon size={icons.button} stroke={1.6} aria-hidden />}
      <span>{children}</span>
      {end ? (
        <span className={classes.end}>
          {end}
          <IconChevronRight size={icons.field} aria-hidden />
        </span>
      ) : (
        to && <IconChevronRight size={icons.field} className={classes.go} />
      )}
    </>
  );
  const rowClass = hiddenFrom ? `${classes.row} ${classes.below}` : classes.row;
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
