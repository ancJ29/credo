import { useEffect, useRef, useState } from 'react';

/** A ready message held in a read-only box and copied whole. Where the browser cannot copy, the box
 * is selected for the person to copy by hand and `refused` says so. `copied` stands for a moment
 * after a copy; `onCopied` is told of each. */
export function useMessageCopy(message: string, onCopied?: () => void) {
  const [copied, setCopied] = useState(false);
  const [refused, setRefused] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  /** Called inside the press, with nothing awaited before it. */
  const copy = () => {
    setRefused(false);
    const done = () => {
      setCopied(true);
      onCopied?.();
    };
    const byHand = () => {
      // Where the browser cannot copy, the message is selected for the person to copy by hand.
      box.current?.select();
      if (document.execCommand?.('copy')) done();
      else setRefused(true);
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(message).then(done, byHand);
    else byHand();
  };

  return { box, copied, refused, copy, clearRefused: () => setRefused(false) };
}
