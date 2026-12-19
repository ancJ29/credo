import type { FlowColour } from '@credo/shared';
import { Button } from '@mantine/core';
import { useContext, type ReactNode } from 'react';
import { Link } from 'react-router';
import { flowTone, TONES, WEIGHTS } from '../../design-system/tokens';
import { useSizedIcon } from '../../iconSizes';
import { InRowOnPhone } from '../../inRowOnPhone';

// The looks of the four meanings: the main action filled, another the default look, a quiet one subtle, a danger red filled.
const LOOKS = {
  main: { variant: 'filled' },
  other: { variant: 'default' },
  quiet: { variant: 'subtle' },
  danger: { variant: 'filled', color: TONES.danger },
} as const;

/** The button a page offers an act with: its meaning (the main action, another, a quiet one or a danger) decides its look, at one size and the width of its words, or the width of its block when it is wide (and always on a phone in an `ActionRow`, which makes it as high as any full-width button); an address makes it a link (one outside the app, as a phone call’s `tel:`, is `href`), busy shows the loader and takes no second press. Given an `actColour` (a company’s pick for the act, one of the thirteen), a main is filled in it with white words and another is outlined in it, a white ground, its words and edge in the colour; a quiet one and a danger never take it, and with none the button is drawn as it always was. */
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
}: {
  meaning: 'main' | 'other' | 'quiet' | 'danger';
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
}) {
  const sized = useSizedIcon();
  const inRowOnPhone = useContext(InRowOnPhone);
  const full = wide || inRowOnPhone;
  // `visibleFrom`: the width from which it is drawn, decided by the stylesheet (Mantine's break), so a narrower screen never shows it.
  // A colour is worn by the main (filled) and another (outlined) only; the pick's name is kept on the button for a reader of the page.
  const tone = actColour === undefined ? undefined : flowTone(actColour);
  const worn =
    tone !== undefined && (meaning === 'main' || meaning === 'other')
      ? ({
          variant: meaning === 'main' ? 'filled' : 'outline',
          color: tone,
          'data-colour': actColour,
        } as const)
      : {};
  const shared = {
    ...LOOKS[meaning],
    ...worn,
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
