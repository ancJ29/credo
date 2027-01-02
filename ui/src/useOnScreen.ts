import { useEffect, useRef } from 'react';

/** Whether the page is still the one on screen, for an answer that lands after the person left it: what the app holds
 * takes the answer, and the page goes nowhere. */
export function useOnScreen() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return here;
}
