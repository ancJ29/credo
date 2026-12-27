import {
  IconArrowBarToUp,
  IconBolt,
  IconClockExclamation,
  IconCloudOff,
} from '@tabler/icons-react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { flowTone, NOTE_MARKS, scaledPx } from '../../design-system/tokens';
import { useTextScale } from '../../textScale';
import classes from './NoteMark.module.css';

const MARKS = {
  late: { icon: IconClockExclamation, word: 'orders.late' },
  urgent: { icon: IconBolt, word: 'orders.urgent' },
  unsent: { icon: IconCloudOff, word: 'myDeliveries.notSentMark' },
  first: { icon: IconArrowBarToUp, word: 'stops.mark' },
} as const;

/** See its gallery entry. */
export function NoteMark({ kind, words }: { kind: keyof typeof MARKS; words?: string }) {
  const { t } = useTranslation();
  const scale = useTextScale();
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
          '--mark-height': scaledPx(look.height),
          '--mark-radius': `${look.radius}px`,
          '--mark-pad': `0 ${scaledPx(look.after)} 0 ${scaledPx(look.before)}`,
          '--mark-fz': scaledPx(look.text),
          '--mark-gap': scaledPx(look.gap),
        } as CSSProperties
      }
    >
      <Icon size={Math.round(look.icon * scale)} stroke={2.4} aria-hidden />
      {words ?? t(word)}
    </span>
  );
}
