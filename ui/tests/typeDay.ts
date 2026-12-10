import { fireEvent } from '@testing-library/react';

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
  fireEvent.change(field, { target: { value: typed } });
  fireEvent.blur(field);
}
