import { pricesOn, stockOn, type TenantConfig } from '@credo/shared';
import { Stack, Switch } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { SettingsSection } from '../components/molecules/SettingsSection';
import type { GroupPageProps } from '../groupPage';
import { ChangedField } from './ChangedField';
import classes from './settings.module.css';

type SwitchProps = Pick<GroupPageProps, 'draft' | 'changed' | 'change'>;

/** The one page of one switch: the setting it saves, its word (the row's label, the switch at its end), and how the draft reads it. Prices and stock draw it alike. */
function SwitchPage({
  field,
  word,
  on,
  draft,
  changed,
  change,
}: SwitchProps & {
  field: 'prices' | 'stock';
  word: 'settings.prices.switch' | 'settings.stock.switch';
  on: (config: TenantConfig) => boolean;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg" className={classes.sections}>
      <SettingsSection split>
        <ChangedField changed={changed.includes(field)} row>
          <Switch
            label={t(word)}
            labelPosition="left"
            classNames={{ body: classes.switchBody }}
            checked={on(draft)}
            onChange={(event) => change({ [field]: event.currentTarget.checked })}
          />
        </ChangedField>
      </SettingsSection>
    </Stack>
  );
}

/** Settings › Giá bán: the one switch of whether a price is required. Off erases nothing: a price already typed stays and shows. */
export function PricesPage(props: SwitchProps) {
  return <SwitchPage {...props} field="prices" word="settings.prices.switch" on={pricesOn} />;
}

/** Settings › Tồn kho: the one switch of whether the company manages inventory. Off erases nothing: the figures stay as they were left. */
export function StockPage(props: SwitchProps) {
  return <SwitchPage {...props} field="stock" word="settings.stock.switch" on={stockOn} />;
}
