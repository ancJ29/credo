import { IconBolt, IconClockExclamation } from '@tabler/icons-react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { flowTone, NOTE_MARKS } from '../../design-system/tokens';
import classes from './NoteMark.module.css';

const MARKS = {
  late: { icon: IconClockExclamation, word: 'orders.late' },
  urgent: { icon: IconBolt, word: 'orders.urgent' },
} as const;

/** The mark a delivery note wears when it is late (`late`, "Trễ") or urgent (`urgent`, "Gấp"): a solid pill with an icon, never a status's pale badge: late amber with dark words, urgent red with white. One size on every screen, the driver's too (20 high, words 11). Its words are the dictionary's `orders.late` and `orders.urgent`; it is never cut. */
export function NoteMark({ kind }: { kind: 'late' | 'urgent' }) {
  const { t } = useTranslation();
  const { icon: Icon, word } = MARKS[kind];
  const look = NOTE_MARKS.size;
  const mark = NOTE_MARKS[kind];
  return (
    <span
      className={classes.mark}
      data-mark={kind}
      style={
        {
          '--mark-bg': 'ground' in mark ? mark.ground : flowTone(mark.colour)?.solid,
          '--mark-ink': mark.ink,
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
