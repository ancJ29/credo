import { type MouseEvent, useState } from 'react';

/**
 * The record a list's quick view is open on. `shown` is that record, found among all the records the list has read (never only the
 * rows drawn, so a search or a page changed under the panel never closes it); `open(key)` opens it and `close()` lets it go. A key
 * whose record has left the list (deleted elsewhere) is let go at once, so the panel never springs open again when the record comes back.
 */
export function useQuick<T>(records: readonly T[], keyOf: (record: T) => string) {
  const [key, setKey] = useState<string | null>(null);
  const shown = key === null ? undefined : records.find((record) => keyOf(record) === key);
  if (key !== null && shown === undefined) setKey(null);
  return { shown, open: (next: string) => setKey(next), close: () => setKey(null) };
}

/** A name link's `onClick`: a plain press opens the quick view; a press with Ctrl, Cmd, Shift or Alt, or a middle press, is the browser's own (a new tab or window, a saved link). */
export function plainPress(open: () => void) {
  return (event: MouseEvent) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    open();
  };
}
