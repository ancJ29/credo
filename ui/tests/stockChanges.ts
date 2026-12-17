import { screen, within } from '@testing-library/react';

/** The rows of a product's list of changes as their texts, newest first: the act's words, the order's code or the words that an order moved it, who, and the time. A row is the smallest block that holds its act's heading and its time; the day headings (one level above the acts') are no row. */
export function stockRows(): string[] {
  const changes = within(screen.getByTestId('stock-changes'));
  const headings = changes.getAllByRole('heading');
  const level = Math.max(...headings.map((one) => Number(one.getAttribute('aria-level'))));
  return headings
    .filter((one) => Number(one.getAttribute('aria-level')) === level)
    .map((title) => {
      let row: HTMLElement = title;
      while (row.parentElement && within(row).queryAllByTestId('history-when').length === 0) {
        row = row.parentElement;
      }
      return row.textContent ?? '';
    });
}

/** The days' grey headings of the list of changes, in order. */
export function stockDays(): string[] {
  const headings = within(screen.getByTestId('stock-changes')).getAllByRole('heading');
  const level = Math.max(...headings.map((one) => Number(one.getAttribute('aria-level'))));
  return headings
    .filter((one) => Number(one.getAttribute('aria-level')) < level)
    .map((one) => one.textContent ?? '');
}
