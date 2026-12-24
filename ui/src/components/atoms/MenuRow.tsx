import { Checkbox, Text, UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import classes from './MenuRow.module.css';
import { TYPE } from '../../design-system/tokens';
import { useIconSizes } from '../../iconSizes';

/** A tick row's checkbox: whether it is ticked, and what a press of the row says the new state is. */
type Tick = { on: boolean; onChange: (on: boolean) => void };

/** See its gallery entry. */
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
  tag,
  danger,
  swatch,
  tick,
  even,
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
  tag?: ReactNode;
  danger?: boolean;
  swatch?: string;
  tick?: Tick;
  even?: boolean;
  children: string;
}) {
  const icons = useIconSizes();
  const name =
    tag === undefined ? (
      <span>{children}</span>
    ) : (
      <span className={classes.named}>
        <span>{children}</span>
        {tag}
      </span>
    );
  const grey = tick ? undefined : line;
  const words = (
    <>
      {Icon && <Icon size={icons.button} stroke={1.6} className={classes.icon} aria-hidden />}
      {grey === undefined ? (
        name
      ) : (
        <span className={classes.words}>
          {name}
          {swatch === undefined ? (
            <Text {...TYPE.caption} component="span" className={classes.line}>
              {grey}
            </Text>
          ) : (
            <span className={classes.value}>
              <span className={classes.dot} style={{ background: swatch }} aria-hidden />
              <Text {...TYPE.caption} component="span" className={classes.line}>
                {grey}
              </Text>
            </span>
          )}
        </span>
      )}
      {tick ? (
        <span className={classes.go}>
          <Checkbox
            checked={tick.on}
            onChange={(event) => tick.onChange(event.currentTarget.checked)}
          />
        </span>
      ) : end ? (
        <span className={classes.end}>
          {end}
          <IconChevronRight size={icons.field} aria-hidden />
        </span>
      ) : (
        (to ?? outside) && <IconChevronRight size={icons.field} className={classes.go} />
      )}
    </>
  );
  const rowClass = [
    classes.row,
    hiddenFrom && classes.below,
    inset && classes.inset,
    danger && classes.danger,
    even && classes.even,
    tick && classes.tick,
  ]
    .filter(Boolean)
    .join(' ');
  if (tick)
    return (
      <UnstyledButton component="label" className={rowClass}>
        {words}
      </UnstyledButton>
    );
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
