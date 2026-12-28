import { sameValue } from '@credo/shared';
import { useState } from 'react';

/** A record as a window's save reads it: its version and the values the window's boxes are of. */
type Read = { v: string; values: Readonly<Record<string, unknown>> };

/**
 * The version a window that changes a record saves over: the one it opened on where a box the person has typed in
 * (`typed`) was written by somebody else since, so that the save meets their write as a conflict and never replaces
 * it unseen; else the newest, so that a step or a photo meanwhile refuses nothing. `now` is the record while the
 * window is open, none while it is closed. `shown` is told their record as the person asks to see it: the next save
 * goes over that.
 */
export function useOpenedOn(now: Read | null, typed: readonly string[]) {
  const [opened, setOpened] = useState<Read | null>(null);
  if (
    now === null
      ? opened !== null
      : opened === null ||
        ((opened.v !== now.v || !sameValue(opened.values, now.values)) &&
          typed.every((key) => sameValue(opened.values[key], now.values[key])))
  )
    setOpened(now);
  return { v: opened?.v ?? now?.v ?? '', shown: setOpened };
}
