import { UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ICON_SIZES } from '../../design-system/tokens';
import classes from './MenuRow.module.css';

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
  const words = (
    <>
      {Icon && <Icon size={ICON_SIZES.button} stroke={1.6} aria-hidden />}
      <span>{children}</span>
      {end ? (
        <span className={classes.end}>
          {end}
          <IconChevronRight size={ICON_SIZES.field} aria-hidden />
        </span>
      ) : (
        to && <IconChevronRight size={ICON_SIZES.field} className={classes.go} />
      )}
    </>
  );
  return to ? (
    <UnstyledButton component={Link} to={to} className={classes.row} hiddenFrom={hiddenFrom}>
      {words}
    </UnstyledButton>
  ) : (
    <UnstyledButton
      className={classes.row}
      hiddenFrom={hiddenFrom}
      aria-haspopup={opens}
      onClick={onClick}
    >
      {words}
    </UnstyledButton>
  );
}
