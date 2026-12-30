import { addDays, type Language } from '@credo/shared';
import type { TFunction } from 'i18next';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat.js';

// A typed day is read in the box's own format (day, month, year), which dayjs does only with this plugin.
dayjs.extend(customParseFormat);

/** The format a date box shows and reads first: day, month, year. The box's own format (`appTheme.ts`) and the reader below are this one. */
export const DAY_FORMAT = 'DD/MM/YYYY';

/** A day typed into a date box, read strictly as day, month and year: 30/02/2026 is no day, and is not rolled into March. A space around it is trimmed, and a day padded in one part only (5/09/2026, 05/9/2026) is the day it says. */
export const readDay = (typed: string) => {
  const day = dayjs(typed.trim(), [DAY_FORMAT, 'D/M/YYYY', 'D/MM/YYYY', 'DD/M/YYYY'], true);
  return day.isValid() ? day.format('YYYY-MM-DD') : null;
};

const LOCALE: Record<Language, string> = { vi: 'vi-VN', en: 'en-GB' };

const formatters = new Map<string, Intl.DateTimeFormat>();
/** One formatter a language and its options, made once and kept: a list draws one for every row otherwise. */
function formatterOf(language: Language, options: Intl.DateTimeFormatOptions) {
  const key = `${language}|${JSON.stringify(options)}`;
  let kept = formatters.get(key);
  if (!kept) {
    kept = new Intl.DateTimeFormat(LOCALE[language], options);
    formatters.set(key, kept);
  }
  return kept;
}

/** A time as the day it names in the browser's time zone and the language shown: `29/10/2026` in
 * Vietnamese, `29 Oct 2026` in English; a dash for none. */
export function dayOf(time: number | null, language: Language) {
  if (time === null) return '—';
  return formatterOf(
    language,
    language === 'vi'
      ? { day: '2-digit', month: '2-digit', year: 'numeric' }
      : { day: 'numeric', month: 'short', year: 'numeric' },
  ).format(time);
}

/** A time as the clock reads it in the browser's time zone, to the second, on 24 hours: `19:00:00`. */
export function timeOf(time: number, language: Language) {
  return formatterOf(language, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(time);
}

/** A time as the clock reads it to the minute, as `13:47`, in the browser's time zone, on 24 hours. */
export function minuteOf(time: number, language: Language) {
  return formatterOf(language, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(time);
}

/** A build's moment as the version's line says it: the clock, then the day and month, `17:02, 29/12`,
 * in the browser's time zone; the year is said only where it is not `now`'s. */
export function momentOf(time: number, language: Language, now = Date.now()) {
  const day =
    new Date(time).getFullYear() !== new Date(now).getFullYear()
      ? dayOf(time, language)
      : language === 'vi'
        ? shortDay(localDayOf(time))
        : formatterOf(language, { day: 'numeric', month: 'short' }).format(time);
  return `${minuteOf(time, language)}, ${day}`;
}

/** A time on a page about `day`: the clock alone where the time is that day's, else the day beside it. */
export function timeOn(time: number, day: string, language: Language) {
  const clock = minuteOf(time, language);
  return localDayOf(time) === day ? clock : `${clock} · ${dayOf(time, language)}`;
}

/** The office's calendar day at this browser: today as `YYYY-MM-DD`, the day a new order is filed
 * under. The walk fixes the browser's clock, and the fake build takes the data set's. */
export function localToday() {
  return localDayOf(Date.now());
}

/** The calendar day a time falls on in the browser's time zone, as `YYYY-MM-DD`. */
export function localDayOf(time: number) {
  const at = new Date(time);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

/** A `YYYY-MM-DD` day as the language writes it, the same everywhere: `04/11/2026` in Vietnamese,
 * `4 Nov 2026` in English. */
export function shownDay(day: string, language: Language) {
  return formatterOf(
    language,
    language === 'vi'
      ? { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' },
  ).format(Date.parse(`${day}T00:00:00Z`));
}

/** A `YYYY-MM-DD` day with its weekday before it: `Thứ Hai, 28/12/2026`. */
export function weekdayDay(day: string, language: Language) {
  return formatterOf(language, {
    weekday: 'long',
    day: language === 'vi' ? '2-digit' : 'numeric',
    month: language === 'vi' ? '2-digit' : 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.parse(`${day}T00:00:00Z`));
}

/** A `YYYY-MM-DD` day with its weekday and no year: `Thứ Năm 31/12`. */
export function weekdayShort(day: string, language: Language) {
  const weekday = formatterOf(language, { weekday: 'long', timeZone: 'UTC' }).format(
    Date.parse(`${day}T00:00:00Z`),
  );
  return `${weekday} ${shortDay(day)}`;
}

/** A day as a list's head names it: "Hôm nay · 19/12/2026" today, "Hôm qua · …" yesterday, any other the date alone. */
export function namedDay(t: TFunction, day: string, today: string, language: Language) {
  const shown = shownDay(day, language);
  if (day === today) return `${t('orders.dayToday')} · ${shown}`;
  return day === addDays(today, -1) ? `${t('orders.dayYesterday')} · ${shown}` : shown;
}

/** A `YYYY-MM-DD` day as day and month, `04/11`. */
export const shortDay = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`;

/** Whether a time falls on the same calendar day as `now`, or the one before it, in the browser's time zone; none for any other day. */
export function nearDay(time: number, now: number): 'today' | 'yesterday' | null {
  const day = (at: number) => {
    const date = new Date(at);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  };
  const back = Math.round((day(now) - day(time)) / 86_400_000);
  if (back === 0) return 'today';
  if (back === 1) return 'yesterday';
  return null;
}
