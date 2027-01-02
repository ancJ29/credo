import type { FlowColour } from '@credo/shared';
import { Button } from '@mantine/core';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { DANGER_INK, flowTone, STATUS_BUTTON } from '../../design-system/tokens';
import { useSizedIcon } from '../../iconSizes';
import classes from './BarPress.module.css';

/** See its gallery entry. */
export function BarPress({
  tone,
  stepColour,
  icon,
  children,
  to,
  onClick,
  disabled,
  auto,
}: {
  tone: 'main' | 'plain' | 'success' | 'danger' | 'outline';
  stepColour?: FlowColour | undefined;
  icon?: ReactNode;
  children: string;
  to?: string;
  onClick?: () => void;
  disabled?: boolean | undefined;
  auto?: boolean;
}) {
  const { plain, white } = STATUS_BUTTON;
  const sized = useSizedIcon();
  const solid = tone === 'success' || tone === 'danger' ? flowTone(stepColour ?? tone) : undefined;
  const danger = tone === 'outline' ? flowTone('danger') : undefined;
  const style = (
    tone === 'plain'
      ? { '--button-bg': plain.bg, '--button-hover': plain.hover, '--button-color': plain.text }
      : danger !== undefined
        ? {
            '--button-bg': 'transparent',
            '--button-hover': 'var(--mantine-color-danger-light-hover)',
            '--button-color': DANGER_INK,
            '--button-bd': `1px solid ${danger.solid}`,
          }
        : solid === undefined
          ? {}
          : { '--button-bg': solid.solid, '--button-hover': solid.hover, '--button-color': white }
  ) as CSSProperties;
  // Inline, since the bottom bar's first-child rule sets a width the class alone would lose to.
  const styled = auto ? { ...style, width: 'auto' } : style;
  const shared = {
    className: auto ? `${classes.press} ${classes.auto}` : classes.press,
    style: styled,
    leftSection: icon === undefined ? undefined : sized(icon),
    'data-tone': tone,
    disabled,
  } as const;
  return to === undefined ? (
    <Button onClick={onClick} {...shared}>
      {children}
    </Button>
  ) : (
    <Button component={Link} to={to} {...shared}>
      {children}
    </Button>
  );
}
