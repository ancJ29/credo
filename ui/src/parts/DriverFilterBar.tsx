import { IconBolt, IconFilter2 } from '@tabler/icons-react';
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { ButtonPopover } from '../components/atoms/ButtonPopover';
import { PickerChoices, PickerSheet } from '../components/organisms/PickerSheet';
import { flowTone } from '../design-system/tokens';
import { WAITING_GROUPS, type DriverFilter } from '../driverTabs';
import { useIconSizes } from '../iconSizes';
import { usePhone } from '../usePhone';
import classes from './DriverFilterBar.module.css';

/** The two filters of a waiting tab on the driver's list: "Lọc · <day>" opening the delivery day as radios (every day, late, today, tomorrow, later), in the app's sheet on a phone and in a popover under the button from a tablet up, and "Chỉ gấp", a toggle of the urgent alone (an amber bolt; on, an amber ground and edge). */
export function DriverFilterBar({
  filter,
  urgent,
  onChange,
}: {
  filter: DriverFilter;
  /** Whether the tab holds an urgent one, or shows the urgent alone: else the toggle has nothing to do and is not drawn. */
  urgent: boolean;
  onChange: (next: DriverFilter) => void;
}) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  const [opened, setOpened] = useState(false);
  const phone = usePhone();
  const warning = flowTone('warning');
  const dayWords = {
    '': t('myDeliveries.allDays'),
    late: t('orders.late'),
    today: t('orders.dayToday'),
    tomorrow: t('orders.dayTomorrow'),
    later: t('myDeliveries.later'),
  };
  const choices = (['', ...WAITING_GROUPS] as const).map((value) => ({
    value,
    label: dayWords[value],
  }));
  const pick = (value: string) => onChange({ ...filter, day: value as DriverFilter['day'] });
  const dayButton = (expanded?: boolean) => (
    <button
      type="button"
      className={`${classes.filter} ${classes.day}`}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onClick={phone ? () => setOpened(true) : undefined}
    >
      <IconFilter2 size={icons.field} aria-hidden />
      {t('myDeliveries.filterDay', { day: dayWords[filter.day] })}
    </button>
  );
  return (
    <>
      <div className={classes.filters}>
        {phone ? (
          dayButton()
        ) : (
          <div className={classes.under}>
            <ButtonPopover button={dayButton}>
              {(close) => (
                <PickerChoices
                  label={t('myDeliveries.filterTitle')}
                  choices={choices}
                  chosen={filter.day}
                  onPick={(value) => {
                    pick(value);
                    close();
                  }}
                />
              )}
            </ButtonPopover>
          </div>
        )}
        {urgent && (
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
        )}
      </div>
      {phone && (
        <PickerSheet
          opened={opened}
          onClose={() => setOpened(false)}
          title={t('myDeliveries.filterTitle')}
          choices={choices}
          chosen={filter.day}
          onPick={(value) => {
            pick(value);
            setOpened(false);
          }}
        />
      )}
    </>
  );
}
