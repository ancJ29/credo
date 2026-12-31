import type { FlowColour } from '@credo/shared';
import { IconChevronDown, IconChevronUp } from '@tabler/icons-react';
import type { CSSProperties, ReactNode } from 'react';
import { flowTone } from '../../design-system/tokens';
import { useIconSizes, useSizedIcon } from '../../iconSizes';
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
  const icons = useIconSizes();
  const sized = useSizedIcon();
  return (
    <button
      type="button"
      className={classes.row}
      style={{ '--open-tone': flowTone(stepColour)?.solid } as CSSProperties}
      aria-expanded={open}
      onClick={onToggle}
    >
      {sized(icon)}
      <span>{children}</span>
      {open ? (
        <IconChevronUp size={icons.button} aria-hidden />
      ) : (
        <IconChevronDown size={icons.button} aria-hidden />
      )}
    </button>
  );
}
