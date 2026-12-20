import { IconBolt, IconClockExclamation } from '@tabler/icons-react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { flowTone, NOTE_MARKS } from '../../design-system/tokens';
import classes from './NoteMark.module.css';

const MARKS = {
  late: { icon: IconClockExclamation, word: 'orders.late' },
  urgent: { icon: IconBolt, word: 'orders.urgent' },
} as const;

/** The mark a delivery note wears when it is late (`late`, "Trễ") or urgent (`urgent`, "Gấp"): a solid pill with white words and an icon, never a status's pale badge. `size` is `office` (20 high, words 11) or `driver` (28 high, words 14). Its words are the dictionary's `orders.late` and `orders.urgent`; it is never cut. */
export function NoteMark({
  kind,
  size = 'office',
}: {
  kind: 'late' | 'urgent';
  size?: 'office' | 'driver';
}) {
  const { t } = useTranslation();
  const { icon: Icon, word } = MARKS[kind];
  const look = NOTE_MARKS.sizes[size];
  return (
    <span
      className={classes.mark}
      data-mark={kind}
      data-size={size}
      style={
        {
          '--mark-bg': flowTone(NOTE_MARKS[kind].colour)?.solid,
          '--mark-ink': NOTE_MARKS[kind].ink,
          '--mark-height': `${look.height}px`,
          '--mark-radius': `${look.radius}px`,
          '--mark-pad': look.padX,
          '--mark-fz': `${look.text}px`,
          '--mark-gap': `${look.gap}px`,
        } as CSSProperties
      }
    >
      <Icon size={look.icon} stroke={2.4} aria-hidden />
      {t(word)}
    </span>
  );
}
