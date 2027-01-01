import { Badge } from '@mantine/core';
import type { FlowColour, OrderState, RequestState } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { flowTone, scaledPx } from '../../design-system/tokens';
import classes from './StatusBadge.module.css';

// Every status the records carry: an order's, a delivery request's, and a person's active or not (archived).
export type Status = OrderState | RequestState | 'active' | 'inactive';

// The colour name each status is drawn in where the company named none, one each; a status the records gain is a type error here.
export const STATUS_COLOUR: Record<Status, FlowColour> = {
  draft: 'hue-1',
  confirmed: 'info',
  fulfilled: 'success',
  cancelled: 'danger',
  waiting: 'hue-9',
  delivered: 'success',
  active: 'success',
  inactive: 'hue-1',
};

/** The badge's three sizes: the usual (26 px high, 13 px words), the small of a list row (24, 12) and the smallest, a chip inside a line (22, 12). */
const SIZES = {
  md: { height: 26, text: 13 },
  sm: { height: 24, text: 12 },
  xs: { height: 22, text: 12 },
} as const;

// The statuses, in the order the table lists them.
export const STATUSES = Object.keys(STATUS_COLOUR) as Status[];

/** See its gallery entry. */
export function StatusBadge({
  status,
  word: own,
  stepColour,
  size = 'md',
}: {
  status: Status;
  word?: string | undefined;
  stepColour?: FlowColour | undefined;
  size?: keyof typeof SIZES;
}) {
  const { t } = useTranslation();
  // A state a newer release made, which this page has no word for, is drawn as it is written, quietly.
  const known = status in STATUS_COLOUR;
  const word = own
    ? own
    : !known
      ? status
      : status === 'active'
        ? t('staff.chipActive')
        : status === 'inactive'
          ? t('staff.chipInactive')
          : t(`orders.state.${status}`);
  const colours =
    (stepColour === undefined ? undefined : flowTone(stepColour)) ??
    flowTone(known ? STATUS_COLOUR[status] : 'hue-1')!;
  return (
    // A span, so it may stand in a line of words (a record's head on a phone, a paragraph) as in a row.
    <Badge
      component="span"
      tt="none"
      data-status={status}
      data-size={size}
      classNames={{ root: classes.root, label: classes.label }}
      style={{
        '--badge-height': scaledPx(SIZES[size].height),
        '--badge-fz': scaledPx(SIZES[size].text),
        '--badge-padding-x': scaledPx(9),
        '--badge-radius': '7px',
        '--badge-bg': colours.tint,
        '--badge-color': colours.text,
        // no edge: the tint is the badge; the line stays clear, so a badge keeps its height
        '--badge-bd': '1px solid transparent',
      }}
    >
      {word}
    </Badge>
  );
}
