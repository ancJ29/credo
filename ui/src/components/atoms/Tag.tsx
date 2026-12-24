import { Badge } from '@mantine/core';
import classes from './Tag.module.css';
import { SIZES, TONES } from '../../design-system/tokens';

/** See its gallery entry. */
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
