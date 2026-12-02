import { useRef } from 'react';
import classes from './SheetHandle.module.css';

// How far down a pull on the handle, in px, closes the sheet.
const PULL_CLOSES = 48;

/** The grab handle at the top of every bottom sheet: a small pill, and a pull of the strip down closes the sheet unchanged. */
export function SheetHandle({ onClose }: { onClose: () => void }) {
  const from = useRef<number | null>(null);
  return (
    <div
      className={classes.handle}
      data-testid="picker-handle"
      onPointerDown={(event) => {
        from.current = event.clientY;
      }}
      onPointerMove={(event) => {
        if (from.current !== null && event.clientY - from.current > PULL_CLOSES) {
          from.current = null;
          onClose();
        }
      }}
      onPointerUp={() => {
        from.current = null;
      }}
      onPointerCancel={() => {
        from.current = null;
      }}
    >
      <div className={classes.grip} aria-hidden />
    </div>
  );
}
