import type { FlowColour } from '@credo/shared';
import { IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import type { CSSProperties, ReactNode } from 'react';
import { flowTone, ICON_SIZES } from '../../design-system/tokens';
import classes from './OpenPress.module.css';

/** See its gallery entry. */
export function OpenPress({
  stepColour,
  icon,
  open,
  onToggle,
  children,
}: {
  stepColour: FlowColour;
  icon: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      className={classes.row}
      style={{ '--open-tone': flowTone(stepColour)?.solid } as CSSProperties}
      aria-expanded={open}
      onClick={onToggle}
    >
      {icon}
      <span>{children}</span>
      {open ? (
        <IconChevronUp size={ICON_SIZES.button} aria-hidden />
      ) : (
        <IconChevronDown size={ICON_SIZES.button} aria-hidden />
      )}
    </button>
  );
}
