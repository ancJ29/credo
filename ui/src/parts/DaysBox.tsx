import { DatePickerInput, type DatePickerInputProps } from '@mantine/dates';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DAY_FORMAT } from '../day';
import { usePhone } from '../usePhone';
import classes from './DaysBox.module.css';

/** `YYYY-MM-DD`, as the app keeps a day. */
type Day = string;

/** How many days from `day` to `to`, both counted. */
const daysIn = (day: Day, to: Day) => dayjs(to).diff(dayjs(day), 'day') + 1;

/**
 * The app's one range date box: Mantine's `DatePickerInput` as a range, pressed and not typed (its range takes no typed
 * day), day/month/year as the single-day box shows it. It holds the pick under way: a press on a first day is a half pick,
 * and a calendar closed on a half pick is that day alone (Mantine sends `[null, null]` then). One day, pressed twice or
 * pressed and left, shows as one date. A range of more than `most` days is refused: the box keeps the days it had and
 * says why under it until the next pick. The caller's own `error` wins. With no days (`null` both) the box is empty and
 * shows its placeholder. Given Mantine's own `presets`, they stand beside the calendar, a press tall below a PC, and on a phone in a wrapping row
 * above it, so the drop-down never passes the screen.
 */
export function DaysBox({
  day,
  to,
  most,
  onChange,
  error,
  named,
  ...rest
}: Omit<
  DatePickerInputProps<'range'>,
  'type' | 'value' | 'defaultValue' | 'onChange' | 'valueFormat' | 'valueFormatter' | 'clearable'
> & {
  /** The first day, or none while the box holds no range. */
  day: Day | null;
  /** The last day, or none while the box holds no range. */
  to: Day | null;
  /** The most days a range may hold, both ends counted. */
  most: number;
  onChange: (range: { day: Day; to: Day }) => void;
  /** A word to draw before a single day ("Hôm nay") where it has one; left out, the date alone as before. */
  named?: (day: Day) => string | undefined;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [refused, setRefused] = useState<string | null>(null);
  // The pick under way, kept from the days the page gives until the page gives other days.
  const of = `${day}|${to}`;
  const [kept, setKept] = useState<{ of: string; from: Day | null; until: Day | null }>({
    of,
    from: day,
    until: to,
  });
  const pick = kept.of === of ? kept : { of, from: day, until: to };
  const settle = (from: Day, until: Day) => {
    const n = daysIn(from, until);
    if (n > most) {
      setRefused(t('fields.daysTooMany', { most, n }));
      return setKept({ of, from: day, until: to });
    }
    setKept({ of, from, until });
    onChange({ day: from, to: until });
  };
  return (
    <DatePickerInput
      {...rest}
      {...(rest.presets
        ? {
            classNames: {
              // A press is its height below a PC at every width; the wrapping row above the calendar is the phone's alone.
              presetButton: classes.preset,
              ...(phone
                ? { datePickerRoot: classes.root, presetsList: classes.list }
                : { presetsList: classes.column }),
            },
          }
        : {})}
      type="range"
      allowSingleDateInRange
      clearable={false}
      valueFormat={DAY_FORMAT}
      // One day, pressed twice or pressed and left, is one date and not "18/12/2026 – 18/12/2026".
      valueFormatter={({ date, format, locale, labelSeparator }) => {
        // A half pick is its first day alone; a box with no range has none to draw.
        const [first, last] = date as [Day | null, Day | null];
        if (first === null) return '';
        const draw = (one: Day) => dayjs(one).locale(locale).format(format);
        if (last === null) return `${draw(first)} ${labelSeparator} `;
        if (first !== last) return `${draw(first)} ${labelSeparator} ${draw(last)}`;
        const word = named?.(first);
        return word === undefined ? draw(first) : `${word} · ${draw(first)}`;
      }}
      value={[pick.from, pick.until]}
      error={error ?? refused ?? undefined}
      onChange={([first, last]) => {
        setRefused(null);
        // A first press is a half pick; the second makes the range.
        if (first !== null && last === null) return setKept({ of, from: first, until: null });
        // Closed on a half pick (Mantine sends none): that day alone.
        if (first === null) return settle(pick.from as Day, pick.until ?? (pick.from as Day));
        settle(first, last as Day);
      }}
    />
  );
}
