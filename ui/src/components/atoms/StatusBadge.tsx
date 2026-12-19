import { Badge } from '@mantine/core';
import type { FlowColour, FlowIcon, OrderState, RequestState } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { flowIconNode, flowTone } from '../../design-system/tokens';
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

/** The badge's three sizes: the usual (26 px high, 13 px words, 15 px icon), the small of a list row (24, 12, 14) and the smallest, a chip inside a line (22, 12, 13), and the driver's (30, 14, icon 16, words at weight 700). */
const SIZES = {
  md: { height: 26, text: 13, icon: 15 },
  sm: { height: 24, text: 12, icon: 14 },
  xs: { height: 22, text: 12, icon: 13 },
  driver: { height: 30, text: 14, icon: 16 },
} as const;

// The statuses, in the order the table lists them.
export const STATUSES = Object.keys(STATUS_COLOUR) as Status[];

/** A status as a chip: the part decides its tone and its word, in the language of the person reading; a company’s own `word` for the status stands in the stage’s colour, where it has one. Drawn from one colour name's fixed values (the tint as ground, the border, the text): a status the company gave none is drawn in its stage's own name. `stepColour` (a name of the company’s thirteen, `FLOW_COLOURS`) draws the chip in that colour in place of the stage’s; `stepIcon` (a name of `FLOW_ICONS`) draws that icon before the word, in the text's colour; `size` (`md`, `sm` for a list row, `xs` for a chip in a line, `driver` for the driver's phone) is its height. Plain case at every width. It is never cut: its word stays whole at every width, as a tag’s. */
export function StatusBadge({
  status,
  word: own,
  stepColour,
  stepIcon,
  size = 'md',
}: {
  status: Status;
  word?: string | undefined;
  stepColour?: FlowColour | undefined;
  stepIcon?: FlowIcon | undefined;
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
    <Badge
      tt="none"
      leftSection={stepIcon === undefined ? undefined : flowIconNode(stepIcon, SIZES[size].icon)}
      data-status={status}
      data-size={size}
      {...(size === 'driver' ? { fw: 700 } : {})}
      classNames={{ root: classes.root, label: classes.label, section: classes.section }}
      style={{
        '--badge-height': `${SIZES[size].height}px`,
        '--badge-fz': `${SIZES[size].text}px`,
        '--badge-padding-x': '9px',
        '--badge-radius': '7px',
        '--badge-bg': colours.tint,
        '--badge-color': colours.text,
        '--badge-bd': `1px solid ${colours.border}`,
      }}
    >
      {word}
    </Badge>
  );
}
