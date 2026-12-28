import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { scaledPx, STOP_NUMBER } from '../../design-system/tokens';
import classes from './StopNumber.module.css';

/** See its gallery entry. */
export function StopNumber({ n }: { n?: number | undefined }) {
  const { t } = useTranslation();
  const style = {
    '--stop-size': scaledPx(STOP_NUMBER.size),
    '--stop-bg': STOP_NUMBER.ground,
    '--stop-ink': STOP_NUMBER.ink,
    '--stop-fz': scaledPx(STOP_NUMBER.text),
  } as CSSProperties;
  return n === undefined ? (
    <span className={classes.none} style={style} aria-hidden>
      ·
    </span>
  ) : (
    <span className={classes.stop} style={style} role="img" aria-label={t('stops.number', { n })}>
      {n}
    </span>
  );
}
