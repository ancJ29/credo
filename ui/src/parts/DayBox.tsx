import { DateInput, type DateInputProps } from '@mantine/dates';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readDay } from '../day';

/** The day in the box's own order: day/month/year. */
const inBox = (day: string) => day.split('-').reverse().join('/');

/** `YYYY-MM-DD`, as the app keeps a day. */
type Day = string;

/**
 * The app's one date box: Mantine's `DateInput` as the theme sets it, with a placeholder naming the order it reads (day,
 * month, year), and, when it is left holding typed text it did not take (not a real day, or outside its bounds: the box goes back to the day it held, or empties), the words that name that text under it until the next change. The caller's own `error` wins.
 */
export function DayBox({
  error,
  minDate,
  maxDate,
  onChange,
  needed,
  ...rest
}: Omit<DateInputProps, 'minDate' | 'maxDate' | 'onBlur' | 'onInput' | 'placeholder'> & {
  minDate?: Day;
  /** The last day the box takes: a typed day after it is refused with words, as one before `minDate` is. */
  maxDate?: Day;
  /** What an empty box says, for a day that must be given: as it opens empty, is cleared or is left; not while typed in. */
  needed?: string;
}) {
  const { t } = useTranslation();
  const [refused, setRefused] = useState<string | null>(null);
  // Only text a person typed is judged: a day the box was given outside its bounds is the caller's to say.
  const edited = useRef(false);
  // The box holds no day yet while one is typed: nothing is missing until it is left.
  const [typing, setTyping] = useState(false);
  const missing = !rest.value && !typing ? needed : undefined;
  return (
    <DateInput
      {...rest}
      minDate={minDate}
      maxDate={maxDate}
      placeholder={t('fields.dayOrder')}
      error={error ?? refused ?? missing}
      onChange={(value) => {
        setRefused(null);
        onChange?.(value);
      }}
      onInput={() => {
        edited.current = true;
        setTyping(true);
        setRefused(null);
      }}
      onBlur={(event) => {
        setTyping(false);
        if (!edited.current) return;
        edited.current = false;
        const typed = event.currentTarget.value.trim();
        const day = readDay(typed);
        if (typed === '') return setRefused(null);
        if (day === null) return setRefused(t('fields.typedNotDay', { typed }));
        if (minDate !== undefined && day < minDate)
          return setRefused(t('fields.beforeDay', { typed, day: inBox(minDate) }));
        if (maxDate !== undefined && day > maxDate)
          return setRefused(t('fields.afterDay', { typed, day: inBox(maxDate) }));
        setRefused(null);
      }}
    />
  );
}
