import { pricesOn } from '@credo/shared';
import { Stack, Switch } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { SettingsSection } from '../components/atoms/SettingsSection';
import type { GroupPageProps } from '../groupPage';
import { ChangedField } from './ChangedField';
import classes from './settings.module.css';

/** Settings › Giá bán: the one switch of whether a price is required. Off erases nothing: a price already typed stays and shows. */
export function PricesPage({
  draft,
  changed,
  change,
}: Pick<GroupPageProps, 'draft' | 'changed' | 'change'>) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg" className={classes.sections}>
      <SettingsSection split title={t('settings.prices.switch')} line={t('settings.prices.line')}>
        <ChangedField changed={changed.includes('prices')} row>
          <Switch
            aria-label={t('settings.prices.switch')}
            labelPosition="left"
            classNames={{ body: classes.switchBody }}
            checked={pricesOn(draft)}
            onChange={(event) => change({ prices: event.currentTarget.checked })}
          />
        </ChangedField>
      </SettingsSection>
    </Stack>
  );
}
