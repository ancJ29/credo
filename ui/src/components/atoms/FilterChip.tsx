import { IconCheck, IconChevronDown } from '@tabler/icons-react';
import { ICON_SIZES } from '../../design-system/tokens';
import classes from './FilterChip.module.css';

/** One filter of a list as a chip: its name and a chevron while nothing is chosen ("Department ▾"), a check, the choice’s words and the chevron once one is ("✓ Warehouse ▾", in the brand’s tint), so the filter’s state is read without opening it. Pressing it asks the screen to open the filter’s sheet. It is 36 px drawn and 44 px to press, and a reader of the screen hears its name with the choice. */
export function FilterChip({
  label,
  value,
  onClick,
}: {
  label: string;
  value?: string;
  onClick: () => void;
}) {
  const set = value !== undefined;
  return (
    <button
      type="button"
      className={set ? `${classes.chip} ${classes.set}` : classes.chip}
      aria-haspopup="dialog"
      aria-label={set ? `${label}: ${value}` : label}
      data-set={set}
      onClick={onClick}
    >
      {set && <IconCheck size={ICON_SIZES.inline} aria-hidden />}
      <span aria-hidden>{set ? value : label}</span>
      <IconChevronDown size={ICON_SIZES.inline} aria-hidden />
    </button>
  );
}
