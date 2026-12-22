import { Checkbox, Text, UnstyledButton } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import classes from './MenuRow.module.css';
import { TYPE } from '../../design-system/tokens';
import { useIconSizes } from '../../iconSizes';

/** A tick row's checkbox: whether it is ticked, and what a press of the row says the new state is. */
type Tick = { on: boolean; onChange: (on: boolean) => void };

/** A row of a menu page: an optional icon, its words and, where it opens an address or a sheet, an arrow at the end; `outside` is the address of another site, a real link opened in a new tab (`noopener noreferrer`); a line between rows and a lit row under the pointer. `end` is what sits before the arrow (the language row's flag and name); a row with it draws the arrow too. `opens` marks a row that opens a dialog, and `hiddenFrom` hides it from a width up. `line` is a second line under its words, grey, wrapping at its size and stopping at two lines with “…” (the icon and the arrow never shrink beside it); `inset` sits the row at a section's inset, with no side padding. A settings list's rows take more, each opt-in: `tag` is a `Tag` beside the name (it wraps under a long name before the name is cut), `danger` draws the icon and the name in the danger tone, `swatch` a colour before the grey line, `tick` a checkbox at the row's end in the arrow's place (the whole row its label, no grey line, never under 44 px), and `even` one height for every row of a list, that of a row with a grey line, a name with no line centred in it. */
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
