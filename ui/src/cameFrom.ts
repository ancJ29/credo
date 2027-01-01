import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router';
import { historyPlace } from './historyPlace';

/** The path drawn at each place of the browser's history, as the router numbers them. Held by this run of the app alone:
 * after a reload nothing is known of what stood before. */
const drawn = new Map<number, string>();

/** Notes the path drawn at the history's place: the frame calls it, so that a page can ask what was before it. */
export function useCameFrom() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const place = historyPlace();
    if (place !== undefined) drawn.set(place, pathname);
  });
}

/** The path the browser's back would show; none where the history holds nothing before, or nothing known of it. */
export function pathBefore(): string | undefined {
  const place = historyPlace();
  return place === undefined ? undefined : drawn.get(place - 1);
}
