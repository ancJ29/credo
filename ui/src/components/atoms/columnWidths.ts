import { createContext } from 'react';

/** A table's widths as this device keeps them: by the column's key, in pixels. Never sent anywhere. A stored width for a column the table no longer has, or one that is not a sensible number, is ignored; storage that is broken, full or denied gives the default widths, silently. */
export function readWidths(storeAs: string, ids: readonly string[]): Record<string, number> {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(storeAs) ?? '{}');
    if (typeof stored !== 'object' || stored === null) return {};
    return Object.fromEntries(
      Object.entries(stored).filter(
        (entry): entry is [string, number] =>
          ids.includes(entry[0]) &&
          typeof entry[1] === 'number' &&
          Number.isFinite(entry[1]) &&
          entry[1] > 0 &&
          entry[1] < 4000,
      ),
    );
  } catch {
    return {};
  }
}

/** Keeps a table's widths; none kept removes the entry. A storage that refuses is not an error: the widths last this visit only. */
export function writeWidths(storeAs: string, widths: Record<string, number>) {
  try {
    if (Object.keys(widths).length === 0) window.localStorage.removeItem(storeAs);
    else window.localStorage.setItem(storeAs, JSON.stringify(widths));
  } catch {
    // the widths last this visit only
  }
}

/** What a table with resizable columns lets its headings' controls do: whether any width is set, and put every column back to its default. */
export const ColumnWidths = createContext<{ custom: boolean; reset: () => void } | null>(null);

/** The least width of a column: no part of its heading is cut (the longest word, or part between “ · ” where the heading has a control, and room for the control and the padding), and never under 72. */
export function leastWidth(heading: string, hasControl: boolean) {
  const words = hasControl ? heading.split(' · ') : heading.split(/\s+/);
  const longest = Math.max(...words.map((word) => word.length));
  return Math.max(72, Math.ceil(longest * 9) + (hasControl ? 56 : 32));
}
