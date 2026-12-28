import { Title } from '@mantine/core';
import { IconDeviceMobile } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, SIDEWAYS_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './TurnUpright.module.css';

/** See its gallery entry. */
export function TurnUpright() {
  const { t } = useTranslation();
  const sideways = useMatches(null, SIDEWAYS_QUERY);
  if (!sideways) return null;
  return (
    <div className={classes.over} role="alert">
      <span className={classes.phone} aria-hidden>
        <IconDeviceMobile size={ICON_SIZES.mark} stroke={1.5} />
      </span>
      <Title {...TYPE.stateTitle}>{t('common.turnUpright')}</Title>
    </div>
  );
}
