import { useCallback, useState } from 'react';

/** Whether something on the page has said it holds a part of the frame: `lend` says so until the function it returns is called. */
export function useLent() {
  const [held, setHeld] = useState(0);
  const lend = useCallback(() => {
    setHeld((n) => n + 1);
    return () => setHeld((n) => n - 1);
  }, []);
  return [held > 0, lend] as const;
}
