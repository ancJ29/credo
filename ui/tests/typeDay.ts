import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

/** What a date box shows for a day kept as `YYYY-MM-DD`: day, month and year, as the box is set in the theme. */
export function boxDay(day: string) {
  const [year, month, date] = day.split('-');
  return `${date}/${month}/${year}`;
}

/**
 * Types a day into one of the date boxes as a person does: the day, month and year in the box's own order, then the
 * box is left. `day` is `YYYY-MM-DD`; an empty one clears the box; any other text is typed as it is.
 */
export function typeDay(field: HTMLElement, day: string) {
  const typed = /^\d{4}-\d{2}-\d{2}$/.test(day) ? boxDay(day) : day;
  fireEvent.input(field, { target: { value: typed } });
  fireEvent.blur(field);
}

/** What the range box shows for the days `day` to `to` (`YYYY-MM-DD`): one date for one day, else two with a dash. */
export function boxDays(day: string, to: string = day) {
  return day === to ? boxDay(day) : `${boxDay(day)} – ${boxDay(to)}`;
}

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** A day button's name in the calendar, in the language shown: Vietnamese `18 tháng 12 2026`, English `18 December 2026`. */
const dayName = (day: string, language: 'vi' | 'en') => {
  const [year, month, date] = day.split('-').map(Number);
  return language === 'vi'
    ? `${date} tháng ${month} ${year}`
    : `${date} ${MONTHS_EN[month - 1]} ${year}`;
};

/** The month the open calendar shows, as year * 12 + month, read from its header. */
function shownMonth(language: 'vi' | 'en') {
  const header = document.querySelector(
    '[data-dates-dropdown] [class*="calendarHeaderLevel"]',
  )!.textContent;
  const year = Number(/\d{4}/.exec(header)![0]);
  const month =
    language === 'vi'
      ? Number(/\d+/.exec(header)![0])
      : MONTHS_EN.findIndex((name) => header.startsWith(name)) + 1;
  return year * 12 + month;
}

/** Presses one day of the open calendar, moving to its month by the calendar's own controls first. */
function pressDay(day: string, language: 'vi' | 'en') {
  const [year, month] = day.split('-').map(Number);
  const steps = year * 12 + month - shownMonth(language);
  for (let at = 0; at < Math.abs(steps); at += 1) {
    fireEvent.click(
      document.querySelector(
        `[data-dates-dropdown] [data-direction="${steps > 0 ? 'next' : 'previous'}"]`,
      )!,
    );
  }
  fireEvent.click(screen.getByRole('button', { name: dayName(day, language) }));
}

/**
 * Picks days in the range box as a person does: opens the box, presses `day`, then `to` (the calendar closes), or, with
 * no `to`, closes the calendar on that first press by Escape, which is that day alone. The days are named as the calendar
 * names them, in the language shown (Vietnamese unless said).
 */
export async function pickDays(
  box: HTMLElement,
  day: string,
  to?: string,
  language: 'vi' | 'en' = 'vi',
) {
  fireEvent.click(box);
  await waitFor(() => expect(document.querySelector('[data-dates-dropdown]')).not.toBeNull());
  pressDay(day, language);
  if (to !== undefined) return pressDay(to, language);
  fireEvent.keyDown(document.querySelector('[data-dates-dropdown]')!, { key: 'Escape' });
}
