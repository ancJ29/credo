import { pricesOn, reconcileOn, stockOn, type TenantConfig } from '@credo/shared';
import { Stack } from '@mantine/core';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { useTranslation } from 'react-i18next';
import { SettingsSection } from '../components/molecules/SettingsSection';
import type { GroupPageProps } from '../groupPage';
import { ChangedField } from './ChangedField';
import classes from './settings.module.css';

type SwitchProps = Pick<GroupPageProps, 'draft' | 'changed' | 'change'>;

/** The one page of one switch: the setting it saves, its word (the row's label, the switch at its end), and how the draft reads it. Prices, stock and reconciling draw it alike. */
function SwitchPage({
  field,
  word,
  on,
  draft,
  changed,
  change,
}: SwitchProps & {
  field: 'prices' | 'stock' | 'reconcile';
  word: 'settings.prices.switch' | 'settings.stock.switch' | 'settings.reconcile.switch';
  on: (config: TenantConfig) => boolean;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg" className={classes.sections}>
      <SettingsSection split>
        <ChangedField changed={changed.includes(field)} row>
          <SettingSwitch
            label={t(word)}
            start
            checked={on(draft)}
            onChange={(checked) => change({ [field]: checked })}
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

/** Settings › Đối soát: the one switch of whether the office reconciles and closes its drivers' days. Off erases nothing: the days closed stay closed. */
export function ReconcilePage(props: SwitchProps) {
  return (
    <SwitchPage {...props} field="reconcile" word="settings.reconcile.switch" on={reconcileOn} />
  );
}
