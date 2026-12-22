import { IconBolt, IconFilter2 } from '@tabler/icons-react';
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { PickerSheet } from '../components/organisms/PickerSheet';
import { flowTone } from '../design-system/tokens';
import { WAITING_GROUPS, type DriverFilter } from '../driverTabs';
import { useIconSizes } from '../iconSizes';
import classes from './DriverFilterBar.module.css';

/** The two filters of a waiting tab on the driver's list: "Lọc · <day>" opening the app's sheet of the delivery day as radios (every day, late, today, tomorrow, later), and "Chỉ gấp", a toggle of the urgent alone (an amber bolt; on, an amber ground and edge). */
export function DriverFilterBar({
  filter,
  onChange,
}: {
  filter: DriverFilter;
  onChange: (next: DriverFilter) => void;
}) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  const [opened, setOpened] = useState(false);
  const warning = flowTone('warning');
  const dayWords = {
    '': t('myDeliveries.allDays'),
    late: t('orders.late'),
    today: t('orders.dayToday'),
    tomorrow: t('orders.dayTomorrow'),
    later: t('myDeliveries.later'),
  };
  return (
    <>
      <div className={classes.filters}>
        <button
          type="button"
          className={`${classes.filter} ${classes.day}`}
          aria-haspopup="dialog"
          onClick={() => setOpened(true)}
        >
          <IconFilter2 size={icons.field} aria-hidden />
          {t('myDeliveries.filterDay', { day: dayWords[filter.day] })}
        </button>
        <button
          type="button"
          className={filter.urgent ? `${classes.filter} ${classes.on}` : classes.filter}
          style={{ '--warn-bg': warning?.tint, '--warn-edge': warning?.solid } as CSSProperties}
          aria-pressed={filter.urgent}
          onClick={() => onChange({ ...filter, urgent: !filter.urgent })}
        >
          <IconBolt size={icons.field} className={classes.bolt} aria-hidden />
          {t('myDeliveries.onlyUrgent')}
        </button>
      </div>
      <PickerSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t('myDeliveries.filterTitle')}
        choices={(['', ...WAITING_GROUPS] as const).map((value) => ({
          value,
          label: dayWords[value],
        }))}
        chosen={filter.day}
        onPick={(value) => {
          onChange({ ...filter, day: value as DriverFilter['day'] });
          setOpened(false);
        }}
      />
    </>
  );
}
