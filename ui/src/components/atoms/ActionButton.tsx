import type { FlowColour, FlowIcon } from '@credo/shared';
import { Button } from '@mantine/core';
import { useContext, type ReactNode } from 'react';
import { Link } from 'react-router';
import { TONES, WEIGHTS } from '../../design-system/tokens';
import { useSizedIcon } from '../../iconSizes';
import { InRowOnPhone } from '../../inRowOnPhone';
import { StatusButton } from './StatusButton';

// The looks of the four meanings: the main action filled, another the default look, a quiet one subtle, a danger red filled.
const LOOKS = {
  main: { variant: 'filled' },
  other: { variant: 'default' },
  quiet: { variant: 'subtle' },
  danger: { variant: 'filled', color: TONES.danger },
} as const;

/** The button a page offers an act with: its meaning (the main action, another, a quiet one, a danger, or a plain one that moves no status) decides its look, at one size and the width of its words, or the width of its block when it is wide (and always on a phone in an `ActionRow`, which makes it as high as any full-width button); an address makes it a link (one outside the app, as a phone call’s `tel:`, is `href`), busy shows the loader and takes no second press. Given an `actColour` (the colour name of the status the act moves a record to, one of the thirteen), a main is a `StatusButton` filled in it and another is outlined in it, with the status's own `actIcon` before its words; a `plain` one ("Giao đơn này", an act that moves no status) is a `StatusButton` plain; a quiet one and a danger never take a colour, and with none the button is drawn as it always was. */
export function ActionButton({
  meaning,
  children,
  onClick,
  to,
  href,
  submit,
  busy,
  disabled,
  icon,
  label,
  wide,
  visibleFrom,
  actColour,
  actIcon,
}: {
  meaning: 'main' | 'other' | 'quiet' | 'danger' | 'plain';
  children: string;
  onClick?: () => void;
  to?: string;
  href?: string;
  submit?: boolean;
  busy?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  label?: string;
  wide?: boolean;
  visibleFrom?: 'sm' | 'lg';
  actColour?: FlowColour;
  actIcon?: FlowIcon;
}) {
  const sized = useSizedIcon();
  const inRowOnPhone = useContext(InRowOnPhone);
  const full = wide || inRowOnPhone;
  // `visibleFrom`: the width from which it is drawn, decided by the stylesheet (Mantine's break), so a narrower screen never shows it.
  // A status's colour is worn by the main (filled) and another (outlined) only, and the plain look is its own.
  const status =
    meaning === 'plain' ||
    (actColour !== undefined && (meaning === 'main' || meaning === 'other'));
  if (status)
    return (
      <StatusButton
        variant={meaning === 'plain' ? 'plain' : meaning === 'main' ? 'filled' : 'outline'}
        colour={meaning === 'plain' ? undefined : actColour}
        icon={actIcon}
        uiIcon={icon}
        {...(to === undefined ? {} : { to })}
        {...(href === undefined ? {} : { href })}
        {...(onClick === undefined ? {} : { onClick })}
        {...(label === undefined ? {} : { label })}
        {...(visibleFrom === undefined ? {} : { visibleFrom })}
        submit={submit}
        busy={busy}
        disabled={disabled}
        wide={full}
        main={meaning === 'main'}
        meaning={meaning}
      >
        {children}
      </StatusButton>
    );
  const shared = {
    ...LOOKS[meaning as keyof typeof LOOKS],
    size: 'sm',
    fw: WEIGHTS.emphasis,
    fullWidth: full,
    style: { width: full ? '100%' : 'fit-content' },
    loading: busy,
    disabled,
    leftSection: sized(icon),
    'aria-label': label,
    'data-meaning': meaning,
    visibleFrom,
  } as const;
  if (to !== undefined)
    return (
      <Button component={Link} to={to} {...shared}>
        {children}
      </Button>
    );
  if (href !== undefined)
    return (
      <Button component="a" href={href} {...shared}>
        {children}
      </Button>
    );
  return (
    <Button type={submit ? 'submit' : undefined} onClick={onClick} {...shared}>
      {children}
    </Button>
  );
}
