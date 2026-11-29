import { Switch } from '@mantine/core';
import { useTranslation } from 'react-i18next';

/** A person’s working switch with its word beside it, “working” when on and “left” when off, named for the person it acts on. It never flips by itself: it shows the state it is given, and a press only asks the screen, which decides. The word never wraps. */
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
