import { Badge } from '@mantine/core';
import classes from './Tag.module.css';
import { SIZES, TONES } from '../../design-system/tokens';

/** A word beside a name or in a row, drawn light at the chip’s size (plain case at every width): in the brand’s tone, or in the tone of its meaning (danger, success, warning or info); a value given with its words (a colour’s code) is data and keeps its own case. It is never cut: its word stays whole and a row that is too tight wraps it. */
export function Tag({
  meaning = 'brand',
  children,
  value,
}: {
  meaning?: 'brand' | 'danger' | 'success' | 'warning' | 'info';
  children: string;
  value?: string;
}) {
  return (
    <Badge
      variant="light"
      fz={SIZES.chip}
      tt="none"
      color={meaning === 'brand' ? undefined : TONES[meaning]}
      // Mantine's badge clips its words with an ellipsis when its row is tight, which cut a short name to its first
      // letter. It keeps its whole word and its size; the row it stands in wraps instead.
      classNames={{ root: classes.root, label: classes.label }}
    >
      {children}
      {value !== undefined && (
        <>
          {' '}
          <span>{value}</span>
        </>
      )}
    </Badge>
  );
}
