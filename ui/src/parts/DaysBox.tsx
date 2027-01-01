import { addDays, type Language } from '@credo/shared';
import type { InputBaseProps } from '@mantine/core';
import { DatePickerInput, type DatePickerInputProps } from '@mantine/dates';
import dayjs from 'dayjs';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DAY_FORMAT, localToday, shownDay, weekdayDay } from '../day';
import { opensOn, spanOf } from '../dayWheel';
import { usePhone } from '../usePhone';
import { BoxPress } from './BoxPress';
import { DaySheet } from './DayWheels';
import classes from './DaysBox.module.css';

/** `YYYY-MM-DD`, as the app keeps a day. */
type Day = string;

/** A bound of Mantine's, as the app keeps a day. */
const asDay = (bound: string | Date | undefined) =>
  bound === undefined ? undefined : dayjs(bound).format('YYYY-MM-DD');

/** How many days from `day` to `to`, both counted. */
const daysIn = (day: Day, to: Day) => dayjs(to).diff(dayjs(day), 'day') + 1;

/**
 * The app's one range date box, pressed and not typed, day/month/year as the single-day box shows it. From 768 it is
 * Mantine's `DatePickerInput` as a range. It holds the pick under way: a press on a first day is a half pick, and a
 * calendar closed on a half pick is that day alone (Mantine sends `[null, null]` then). On a phone it opens the day
 * wheels twice, the first day then the last, which offers none before the first nor past `most` days. One day, taken
 * twice, shows as one date. A range of more than `most` days is refused: the box keeps the days it had and says why
 * under it until the next pick. The caller's own `error` wins. With no days (`null` both) the box is empty and shows its
 * placeholder. Given Mantine's own `presets`, they stand beside the calendar, a press tall below a PC, and on a phone in
 * a wrapping row over the first step's wheels.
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
  const { t, i18n } = useTranslation();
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
  // One day, pressed twice or pressed and left, is one date and not "18/12/2026 – 18/12/2026".
  const written = (first: Day, last: Day, locale: string, format: string, between: string) => {
    const draw = (one: Day) => dayjs(one).locale(locale).format(format);
    if (first !== last) return `${draw(first)} ${between} ${draw(last)}`;
    const word = named?.(first);
    return word === undefined ? draw(first) : `${word} · ${draw(first)}`;
  };
  // The phone's sheet: its first step while `from` is none, else its second; `on` is the day on the wheels.
  const [turning, setTurning] = useState<{ from: Day | null; on: Day } | null>(null);
  const box = useRef<HTMLButtonElement>(null);
  if (phone) {
    const {
      presets,
      minDate,
      maxDate,
      defaultDate: _month,
      popoverProps: _,
      value: __,
      ...input
    } = rest as typeof rest & {
      popoverProps?: unknown;
      value?: unknown;
    };
    const today = localToday();
    const min = asDay(minDate);
    const max = asDay(maxDate);
    const from = turning?.from ?? null;
    const last = from === null ? undefined : addDays(from, most - 1);
    const span =
      last === undefined
        ? spanOf({ min, max }, today, day)
        : spanOf({ min: from!, max: max !== undefined && max < last ? max : last }, today);
    const open = () => setTurning({ from: null, on: opensOn(day, today, span) });
    const close = () => {
      setTurning(null);
      box.current?.focus({ preventScroll: true });
    };
    const take = (first: Day, until: Day) => {
      setRefused(null);
      settle(first, until);
      close();
    };
    // The last day opens on the range's own where it still fits, else on the first.
    const next = (first: Day) => {
      const end = addDays(first, most - 1);
      const fits = to !== null && to >= first && to <= end && (max === undefined || to <= max);
      setTurning({ from: first, on: fits ? to : first });
    };
    const language = i18n.language as Language;
    return (
      <>
        <BoxPress
          {...(input as unknown as InputBaseProps)}
          multiline
          boxRef={box}
          shown={
            pick.from === null || pick.until === null
              ? ''
              : written(pick.from, pick.until, i18n.language, DAY_FORMAT, '–')
          }
          placeholder={input.placeholder}
          readOnly={input.readOnly}
          error={error ?? refused ?? undefined}
          onOpen={open}
        />
        {turning !== null && (
          <DaySheet
            title={t(from === null ? 'fields.fromDay' : 'fields.toDay')}
            subject={
              from === null
                ? weekdayDay(turning.on, language)
                : `${shownDay(from, language)} – ${weekdayDay(turning.on, language)}`
            }
            presses={
              from === null
                ? presets?.map((preset) => ({
                    label: preset.label as string,
                    onPress: () => take(preset.value[0] as Day, preset.value[1] as Day),
                  }))
                : undefined
            }
            day={turning.on}
            span={span}
            step={from === null ? 'from' : 'to'}
            onDay={(on) => setTurning({ from, on })}
            done={from === null ? t('fields.rangeNext') : t('parts.done')}
            other={
              from === null
                ? { label: t('parts.cancel'), onClick: close }
                : {
                    label: t('fields.rangeBack'),
                    onClick: () => setTurning({ from: null, on: from }),
                  }
            }
            onKeep={(on) => (from === null ? next(on) : take(from, on))}
            onClose={close}
          />
        )}
      </>
    );
  }
  return (
    <DatePickerInput
      {...rest}
      {...(rest.presets
        ? {
            // A press is its height below a PC.
            classNames: { presetButton: classes.preset, presetsList: classes.column },
          }
        : {})}
      type="range"
      allowSingleDateInRange
      clearable={false}
      valueFormat={DAY_FORMAT}
      valueFormatter={({ date, format, locale, labelSeparator }) => {
        // A half pick is its first day alone; a box with no range has none to draw.
        const [first, last] = date as [Day | null, Day | null];
        if (first === null) return '';
        if (last === null)
          return `${dayjs(first).locale(locale).format(format)} ${labelSeparator} `;
        return written(first, last, locale, format, labelSeparator);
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
