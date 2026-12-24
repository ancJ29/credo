import { Switch } from '@mantine/core';
import { useTranslation } from 'react-i18next';

/** See its gallery entry. */
export function StatusSwitch({
  name,
  on,
  onPress,
}: {
  name: string;
  on: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Switch
      checked={on}
      onChange={onPress}
      aria-label={t('staff.switchFor', { name })}
      label={t(on ? 'staff.chipActive' : 'staff.chipInactive')}
      styles={{ label: { whiteSpace: 'nowrap' } }}
    />
  );
}
