import type { ReactNode } from 'react';
import { SIZES } from '../../design-system/tokens';
import classes from './Swatch.module.css';

const SIZE_OF: Record<'palette' | 'trigger' | 'choice' | 'step' | 'tile', string> = {
  palette: `${SIZES.swatchPalette}px`,
  trigger: `${SIZES.swatchTrigger}px`,
  choice: `${SIZES.swatchChoice}px`,
  step: `calc(${SIZES.swatchStep}px * var(--credo-scale, 1))`,
  tile: `${SIZES.swatchTile}px`,
};

/** See its gallery entry. */
export function Swatch({
  hue,
  place,
  ink,
  label,
  className,
  children,
}: {
  hue: string | undefined;
  place: 'palette' | 'trigger' | 'choice' | 'step' | 'tile';
  ink?: string;
  label?: string;
  className?: string;
  children?: ReactNode;
}) {
  const extra = className === undefined ? '' : ` ${className}`;
  return (
    <span
      className={`${classes.swatch}${extra}`}
      data-size={place}
      style={{ width: SIZE_OF[place], height: SIZE_OF[place], background: hue, color: ink }}
      {...(label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
    >
      {children}
    </span>
  );
}
