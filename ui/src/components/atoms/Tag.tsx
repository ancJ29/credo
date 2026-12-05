import { Badge } from '@mantine/core';
import classes from './Tag.module.css';
import { PHONE_QUERY, SIZES, TONES } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';

/** A word beside a name or in a row, drawn light at the chip’s size (plain case on a phone, small capitals from 768): in the brand’s tone, or in the tone of its meaning (danger, success, warning or info). It is never cut: its word stays whole and a row that is too tight wraps it. */
export function Tag({
  meaning = 'brand',
  children,
}: {
  meaning?: 'brand' | 'danger' | 'success' | 'warning' | 'info';
  children: string;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  return (
    <Badge
      variant="light"
      fz={SIZES.chip}
      tt={phone ? 'none' : undefined}
      color={meaning === 'brand' ? undefined : TONES[meaning]}
      // Mantine's badge clips its words with an ellipsis when its row is tight, which cut a short name to its first
      // letter. It keeps its whole word and its size; the row it stands in wraps instead.
      classNames={{ root: classes.root, label: classes.label }}
    >
      {children}
    </Badge>
  );
}
