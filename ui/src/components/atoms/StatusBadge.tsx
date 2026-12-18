import { Badge } from '@mantine/core';
import type { OrderState, RequestState } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { deptColour, TONES } from '../../design-system/tokens';
import classes from './StatusBadge.module.css';

// Every status the records carry: an order's, a delivery request's, and a person's active or not (archived).
export type Status = OrderState | RequestState | 'active' | 'inactive';

// The tone each status is drawn at, one each; a status the records gain is a type error here.
export const STATUS_TONE: Record<Status, keyof typeof TONES> = {
  draft: 'info',
  confirmed: 'warning',
  fulfilled: 'success',
  cancelled: 'danger',
  waiting: 'warning',
  delivered: 'success',
  active: 'success',
  inactive: 'info',
};

// The statuses, in the order the table lists them.
export const STATUSES = Object.keys(STATUS_TONE) as Status[];

/** A status as a chip: the part decides its tone and its word, in the language of the person reading; a company’s own `word` for the status stands in the stage’s colour, where it has one. `slot` (1 to 9, the colour slot of the department whose turn the status is) draws the chip in that department’s colour in place of the stage’s. Plain case at every width. It is never cut: its word stays whole at every width, as a tag’s. */
export function StatusBadge({
  status,
  word: own,
  slot,
}: {
  status: Status;
  word?: string | undefined;
  slot?: number | undefined;
}) {
  const { t } = useTranslation();
  // A state a newer release made, which this page has no word for, is drawn as it is written, quietly.
  const known = status in STATUS_TONE;
  const word = own
    ? own
    : !known
      ? status
      : status === 'active'
        ? t('staff.chipActive')
        : status === 'inactive'
          ? t('staff.chipInactive')
          : t(`orders.state.${status}`);
  return (
    <Badge
      variant="light"
      tt="none"
      color={slot === undefined ? TONES[known ? STATUS_TONE[status] : 'info'] : deptColour(slot)}
      data-status={status}
      classNames={{ root: classes.root, label: classes.label }}
    >
      {word}
    </Badge>
  );
}
