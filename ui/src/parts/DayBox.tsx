import { DateInput, type DateInputProps } from '@mantine/dates';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readDay } from '../day';

/** `YYYY-MM-DD`, as the app keeps a day. */
type Day = string;

/**
 * The app's one date box: Mantine's `DateInput` as the theme sets it, with a placeholder naming the order it reads (day,
 * month, year), and, when it is left holding typed text it did not take (not a real day, or outside `minDate` or
 * `maxDate`, so the box empties it), the words that say so under it until the next change. The caller's own `error` wins.
 */
export function DayBox({
  error,
  minDate,
  maxDate,
  ...rest
}: Omit<DateInputProps, 'minDate' | 'maxDate' | 'onBlur' | 'onInput' | 'placeholder'> & {
  minDate?: Day;
  maxDate?: Day;
}) {
  const { t } = useTranslation();
  const [refused, setRefused] = useState(false);
  // Only text a person typed is judged: a day the box was given outside its bounds is the caller's to say.
  const edited = useRef(false);
  return (
    <DateInput
      {...rest}
      minDate={minDate}
      maxDate={maxDate}
      placeholder={t('fields.dayOrder')}
      error={error ?? (refused ? t('fields.invalidDate') : undefined)}
      onInput={() => {
        edited.current = true;
        setRefused(false);
      }}
      onBlur={(event) => {
        if (!edited.current) return;
        edited.current = false;
        const typed = event.currentTarget.value.trim();
        const day = readDay(typed);
        setRefused(
          typed !== '' &&
            (day === null ||
              (minDate !== undefined && day < minDate) ||
              (maxDate !== undefined && day > maxDate)),
        );
      }}
    />
  );
}
