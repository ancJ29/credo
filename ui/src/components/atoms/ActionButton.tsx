import type { FlowColour, FlowIcon } from '@credo/shared';
import { Button } from '@mantine/core';
import { useContext, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  flowIconNode,
  flowTone,
  PHONE_QUERY,
  PRESS,
  scaledPx,
  SIZES,
  STATUS_BUTTON,
  TONES,
  WEIGHTS,
} from '../../design-system/tokens';
import { useIconSizes, useSizedIcon } from '../../iconSizes';
import { InRowOnPhone } from '../../inRowOnPhone';
import { useMatches } from '../../useMatches';
import classes from './ActionButton.module.css';

// The looks of the meanings: the main action filled, another the default look, a quiet one subtle, a danger red filled, a quiet danger red words with no fill.
const LOOKS = {
  main: { variant: 'filled' },
  other: { variant: 'default' },
  quiet: { variant: 'subtle' },
  danger: { variant: 'filled', color: TONES.danger },
  quietDanger: { variant: 'subtle', color: TONES.danger },
} as const;

/**
 * The button of an act that moves a record to a status, drawn from that status's one colour name (the badge's too):
 * `filled` (the status's `solid` as ground, white words, pressed `hover`), `outline` (a white ground, `solid` words and
 * edge, pressed `tint`) or `plain` (an act that moves no status: a grey ground, dark words, no colour). 44 px high
 * (48 for the page's `main` one on a phone), corners 10, words 15 px at weight 600 on one line, the status's `icon` (or
 * a UI icon, `uiIcon`) before them at a button's icon size; a phone's text size grows the height, the words and the icon; disabled keeps its shape and colours at 0.45. An address makes it a link
 * (`to` inside the app, `href` outside), busy shows the loader and takes no second press.
 */
export function StatusButton({
  variant,
  colour,
  icon,
  uiIcon,
  children,
  onClick,
  to,
  href,
  submit,
  busy,
  disabled,
  label,
  wide,
  main,
  visibleFrom,
  meaning,
}: {
  variant: 'filled' | 'outline' | 'plain';
  /** The status's colour name; none for the plain look. */
  colour?: FlowColour | undefined;
  /** The status's icon, by its name in `FLOW_ICONS`. */
  icon?: FlowIcon | undefined;
  /** An icon that is not a status's (the give's user-plus), drawn at a button's icon size. */
  uiIcon?: ReactNode;
  children: string;
  onClick?: () => void;
  to?: string;
  href?: string;
  submit?: boolean;
  busy?: boolean;
  disabled?: boolean;
  label?: string;
  /** The width of its block. */
  wide?: boolean;
  /** The page's main button: on a phone 48 px high, 12 px of padding. */
  main?: boolean;
  visibleFrom?: 'sm' | 'lg';
  /** Kept on the button for a reader of the page (`data-meaning`). */
  meaning?: string;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const icons = useIconSizes();
  const sized = useSizedIcon();
  const drawn = icon === undefined ? undefined : flowIconNode(icon, icons.button);
  const values = colour === undefined ? undefined : flowTone(colour);
  const { white, plain } = STATUS_BUTTON;
  const look =
    variant === 'plain' || values === undefined
      ? {
          bg: plain.bg,
          hover: plain.hover,
          text: plain.text,
          edge: 'transparent',
          hoverText: plain.text,
        }
      : variant === 'filled'
        ? {
            bg: values.solid,
            hover: values.hover,
            text: white,
            edge: values.solid,
            hoverText: white,
          }
        : {
            bg: white,
            hover: values.tint,
            text: values.solid,
            edge: values.solid,
            hoverText: values.solid,
          };
  const shared = {
    classNames: { root: classes.root },
    style: {
      '--button-height': phone && main === true ? scaledPx(SIZES.field) : PRESS,
      '--button-padding-x': scaledPx(phone ? 12 : 16),
      '--button-fz': scaledPx(15),
      '--button-radius': '10px',
      '--button-bg': look.bg,
      '--button-hover': look.hover,
      '--button-color': look.text,
      '--button-hover-color': look.hoverText,
      '--button-bd': `1.5px solid ${look.edge}`,
      width: wide === true ? '100%' : 'fit-content',
    } as CSSProperties,
    fw: 600,
    fullWidth: wide,
    loading: busy,
    disabled,
    leftSection: drawn ?? sized(uiIcon),
    'aria-label': label,
    'data-meaning': meaning,
    'data-colour': colour,
    'data-look': variant,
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

/** The button a page offers an act with: its meaning (the main action, another, a quiet one, a danger, a quiet danger, or a plain one that moves no status) decides its look, at one size and the width of its words, or the width of its block when it is wide (and always on a phone in an `ActionRow`, which makes it as high as any full-width button); an address makes it a link (one outside the app, as a phone call’s `tel:`, is `href`), busy shows the loader and takes no second press. Given an `actColour` (the colour name of the status the act moves a record to, one of the thirteen), a main is a `StatusButton` filled in it and another is outlined in it, with the status's own `actIcon` before its words; a `plain` one ("Giao đơn này", an act that moves no status) is a `StatusButton` plain; a quiet one, a danger and a quiet danger (red words with no fill, an act that removes what is saved and sits in a row of quiet acts) never take a colour, and with none the button is drawn as it always was. */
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
  opens,
  expanded,
}: {
  meaning: 'main' | 'other' | 'quiet' | 'danger' | 'quietDanger' | 'plain';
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
  /** That its press opens a dialog (the page's own sheet), which a screen reader is told; for the looks that are not a status's. */
  opens?: 'dialog';
  /** That what its press opens is open now, which a screen reader is told; for the looks that are not a status's. */
  expanded?: boolean;
}) {
  const sized = useSizedIcon();
  const inRowOnPhone = useContext(InRowOnPhone);
  const full = wide || inRowOnPhone;
  // `visibleFrom`: the width from which it is drawn, decided by the stylesheet (Mantine's break), so a narrower screen never shows it.
  // A status's colour is worn by the main (filled) and another (outlined) only, and the plain look is its own.
  const status =
    meaning === 'plain' || (actColour !== undefined && (meaning === 'main' || meaning === 'other'));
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
    ...LOOKS[meaning],
    size: 'sm',
    fw: WEIGHTS.emphasis,
    fullWidth: full,
    style: { width: full ? '100%' : 'fit-content' },
    loading: busy,
    disabled,
    leftSection: sized(icon),
    'aria-label': label,
    'aria-haspopup': opens,
    'aria-expanded': expanded,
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
