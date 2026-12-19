import type { FlowColour, FlowIcon } from '@credo/shared';
import { Button } from '@mantine/core';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { flowIconNode, flowTone, PHONE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './StatusButton.module.css';

/** The plain look's ground and words ("Giao đơn này": an act that moves no status). */
const PLAIN = { bg: '#eef1f5', text: '#1b2330' } as const;

/**
 * The button of an act that moves a record to a status, drawn from that status's one colour name (the badge's too):
 * `filled` (the status's `solid` as ground, white words, pressed `hover`), `outline` (a white ground, `solid` words and
 * edge, pressed `tint`) or `plain` (an act that moves no status: a grey ground, dark words, no colour). 44 px high
 * (48 for the page's `main` one on a phone), corners 10, words 15 px at weight 600 on one line, the status's `icon` (or
 * a UI icon, `uiIcon`) 18 px before them; disabled keeps its shape and colours at 0.45. An address makes it a link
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
  /** An icon that is not a status's (the give's user-plus), drawn at 18 px. */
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
  const values = colour === undefined ? undefined : flowTone(colour);
  const look =
    variant === 'plain' || values === undefined
      ? { bg: PLAIN.bg, hover: '#e3e7ec', text: PLAIN.text, edge: 'transparent', hoverText: PLAIN.text }
      : variant === 'filled'
        ? { bg: values.solid, hover: values.hover, text: '#ffffff', edge: values.solid, hoverText: '#ffffff' }
        : { bg: '#ffffff', hover: values.tint, text: values.solid, edge: values.solid, hoverText: values.solid };
  const shared = {
    classNames: { root: classes.root },
    style: {
      '--button-height': phone && main === true ? '48px' : '44px',
      '--button-padding-x': phone ? '12px' : '16px',
      '--button-fz': '15px',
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
    leftSection:
      icon !== undefined && flowIconNode(icon, 18) !== undefined ? flowIconNode(icon, 18) : uiIcon,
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
