import { useSheetPull } from '../../useMatches';
import classes from './SheetHandle.module.css';

/** The grab handle at the top of every bottom sheet: a small pill, and a pull of the strip down closes the sheet unchanged. */
export function SheetHandle({ onClose }: { onClose: () => void }) {
  return (
    <div className={classes.handle} data-testid="picker-handle" {...useSheetPull(onClose)}>
      <div className={classes.grip} aria-hidden />
    </div>
  );
}
