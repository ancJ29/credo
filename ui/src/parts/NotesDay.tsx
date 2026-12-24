import { IconCalendar, IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { StepPress } from '../components/atoms/StepPress';
import { useIconSizes } from '../iconSizes';
import { MOST_DAYS } from '../copies';
import { DAY_PRESETS, PRESET_WORDS, presetRange } from '../dayPresets';
import { DaysBox } from './DaysBox';
import classes from './NotesDay.module.css';

/** The date box's own id: the empty day's "pick another day" press opens it. */
const BOX_ID = 'notes-day-box';

/** Opens the day control's calendar, as a press on its middle does. */
export const openDayBox = () => document.getElementById(BOX_ID)?.click();

const ISO = 'YYYY-MM-DD';

/**
 * The delivery notes list's day control: a press back and a press forward (each moves the days shown by as many days as
 * they hold, one for one day) and between them the date box (its calendar gains the six presets of `dayPresets`), which draws "Hôm nay", "Hôm qua" or "Ngày mai" before the
 * date where it applies and opens the range calendar. It is as tall as a press on a phone and a tablet, lower on a computer.
 */
export function NotesDay({
  day,
  to,
  today,
  error,
  onChange,
}: {
  day: string;
  to: string;
  today: string;
  error?: string | undefined;
  onChange: (range: { day: string; to: string }) => void;
}) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  const span = dayjs(to).diff(dayjs(day), 'day') + 1;
  const move = (by: number) =>
    onChange({
      day: dayjs(day)
        .add(by * span, 'day')
        .format(ISO),
      to: dayjs(to)
        .add(by * span, 'day')
        .format(ISO),
    });
  const named = (one: string) => {
    const away = dayjs(one).diff(dayjs(today), 'day');
    return away === 0
      ? t('history.today')
      : away === -1
        ? t('history.yesterday')
        : away === 1
          ? t('orders.dayTomorrow')
          : undefined;
  };
  return (
    <div className={classes.bar}>
      <StepPress label={t('orders.dayBefore')} onClick={() => move(-1)}>
        <IconChevronLeft size={icons.bar} aria-hidden />
      </StepPress>
      <DaysBox
        id={BOX_ID}
        className={classes.box}
        classNames={{ input: classes.input }}
        aria-label={t('orders.sendDay')}
        leftSection={<IconCalendar size={icons.bar} aria-hidden />}
        leftSectionPointerEvents="none"
        day={day}
        to={to}
        most={MOST_DAYS}
        error={error}
        named={named}
        presets={DAY_PRESETS.map((preset) => {
          const { day: first, to: last } = presetRange(preset, today);
          return { value: [first, last] as [string, string], label: t(PRESET_WORDS[preset]) };
        })}
        onChange={onChange}
      />
      <StepPress label={t('orders.dayAfter')} onClick={() => move(1)}>
        <IconChevronRight size={icons.bar} aria-hidden />
      </StepPress>
    </div>
  );
}
