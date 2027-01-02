import { IconPhoto } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES } from '../../design-system/tokens';
import classes from './PhotoGap.module.css';

/** A stored photo's square where a grid, or a place of its own, draws one without its picture: as high. */
export const PHOTO_SIDE = 140;

/** See its gallery entry. */
export function PhotoGap({ kind }: { kind?: 'old' | 'none' | undefined }) {
  const { t } = useTranslation();
  return (
    <div className={classes.gap}>
      <IconPhoto size={ICON_SIZES.mark} aria-hidden />
      {kind && <span>{t(kind === 'old' ? 'orders.photoOld' : 'orders.photoNone')}</span>}
    </div>
  );
}
