import { useState } from 'react';

/** `list` as it was last handed out while it holds the very same members in the same order, so that what is worked out
 * from it is worked out again only when one of them changes. The members must keep their identity from draw to draw. */
export function useSteady<T>(list: readonly T[]): readonly T[] {
  const [held, setHeld] = useState(list);
  if (held.length === list.length && held.every((one, at) => one === list[at])) return held;
  setHeld(list);
  return list;
}
