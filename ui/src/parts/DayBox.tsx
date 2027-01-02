import type { InputBaseProps } from '@mantine/core';
import { DateInput, type DateInputProps } from '@mantine/dates';
import { useUncontrolled } from '@mantine/hooks';
import type { Language } from '@credo/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { localToday, readDay, weekdayDay } from '../day';
import { PRESET_WORDS } from '../dayPresets';
import { opensOn, quickDays, spanOf } from '../dayWheel';
import { usePhone } from '../usePhone';
import { BoxPress } from './BoxPress';
import { DaySheet } from './DayWheels';

/** The day in the box's own order: day/month/year. */
const inBox = (day: string) => day.split('-').reverse().join('/');

/** `YYYY-MM-DD`, as the app keeps a day. */
type Day = string;

type Props = Omit<
  DateInputProps,
  'minDate' | 'maxDate' | 'onBlur' | 'onInput' | 'placeholder' | 'label' | 'aria-label'
> &
  // A box is always named: the phone's sheet takes its title from the name.
  ({ label: string; 'aria-label'?: never } | { label?: never; 'aria-label': string }) & {
    minDate?: Day;
    /** The last day the box takes: a typed day after it is refused with words, as one before `minDate` is. */
    maxDate?: Day;
    /** What an empty box says, for a day that must be given: as it opens empty, is cleared or is left; not while typed in. */
    needed?: string;
    /** What an empty box that may stay so says, in place of the order it reads a day in. */
    emptySays?: string | undefined;
  };

/** The box from 768: typed, or picked on the calendar. */
function TypedDayBox({ error, minDate, maxDate, onChange, needed, emptySays, ...rest }: Props) {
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
      placeholder={emptySays ?? t('fields.dayOrder')}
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

/** The box on a phone: pressed, it opens the day wheels; no keyboard. */
function WheelDayBox({
  error,
  minDate,
  maxDate,
  onChange,
  needed,
  emptySays,
  value,
  defaultValue,
  clearable = true,
  readOnly,
  disabled,
  opensYearsBack,
  ...rest
}: Props & { opensYearsBack?: number | undefined }) {
  const { t, i18n } = useTranslation();
  const [day, setDay] = useUncontrolled<Day | null>({
    value: value as Day | null | undefined,
    defaultValue: (defaultValue as Day | undefined) ?? null,
    finalValue: null,
    onChange: (next) => onChange?.(next),
  });
  // The day on the wheels while the sheet is open.
  const [turning, setTurning] = useState<Day | null>(null);
  const box = useRef<HTMLButtonElement>(null);
  const today = localToday();
  const bounds = { min: minDate, max: maxDate };
  const span = spanOf(bounds, today, day);
  const close = () => {
    setTurning(null);
    box.current?.focus({ preventScroll: true });
  };
  const keep = (next: Day) => {
    setDay(next);
    close();
  };
  // The caller's markup-only props are an input's, which the press takes as they are.
  const input = rest as unknown as InputBaseProps & { 'aria-label'?: string };
  return (
    <>
      <BoxPress
        {...input}
        boxRef={box}
        disabled={disabled}
        readOnly={readOnly}
        shown={day ? inBox(day) : ''}
        placeholder={emptySays ?? t('fields.dayOrder')}
        error={error ?? (day ? undefined : needed)}
        onOpen={() => setTurning(opensOn(day, today, span, opensYearsBack))}
        clearLabel={t('fields.dayClear')}
        onClear={clearable && day && !readOnly && !disabled ? () => setDay(null) : undefined}
      />
      {turning !== null && (
        <DaySheet
          title={rest.label ?? rest['aria-label']}
          subject={weekdayDay(turning, i18n.language as Language)}
          presses={quickDays(bounds, today).map((quick) => ({
            label: t(PRESET_WORDS[quick.key]),
            onPress: () => keep(quick.day),
          }))}
          day={turning}
          span={span}
          onDay={setTurning}
          done={t('parts.done')}
          other={{ label: t('parts.cancel'), onClick: close }}
          onKeep={keep}
          onClose={close}
        />
      )}
    </>
  );
}

/**
 * The app's one date box. From 768 it is Mantine's `DateInput` as the theme sets it, with a placeholder naming the order
 * it reads (day, month, year), and, when it is left holding typed text it did not take (not a real day, or outside its
 * bounds: the box goes back to the day it held, or empties), the words that name that text under it until the next
 * change. On a phone it is pressed, never typed, and opens the day wheels, which keep only a day inside the bounds;
 * `opensYearsBack` is where they open on an empty box, that many years before today. The caller's own `error` wins.
 */
export function DayBox({
  opensYearsBack,
  ...props
}: Props & { opensYearsBack?: number | undefined }) {
  return usePhone() ? (
    <WheelDayBox {...props} opensYearsBack={opensYearsBack} />
  ) : (
    <TypedDayBox {...props} />
  );
}
