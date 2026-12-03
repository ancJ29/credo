import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { IconFilterOff } from '@tabler/icons-react';
import { ICON_SIZES } from '../../design-system/tokens';
import { FilterChip } from '../atoms/FilterChip';
import classes from './FilterChips.module.css';

// One chip of the row: its key, the filter’s name, the choice’s words once one is set, and what a press does.
type ChipSpec = { key: string; label: string; value?: string; onClick: () => void };

// The clear chip: its words and what a press does.
type ChipClear = { label: string; onClick: () => void };

/** A list’s filter chips (a `FilterChip` each) in one sideways row, 8 px apart, led by a “Clear filters” chip only while `clear` is given (a list passes it while something narrows), named as a group for a reader of the screen. Where the chips run past the row’s edge the row scrolls and its end fades, so a chip nobody sees is not hidden; the fade goes once the last chip is in view, and is measured again whenever the chips’ words change. */
export function FilterChips({
  label,
  chips,
  clear,
}: {
  label: string;
  chips: ChipSpec[];
  clear?: ChipClear;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const measure = useCallback(() => {
    const { scrollLeft, clientWidth, scrollWidth } = row.current!;
    setMore(scrollLeft + clientWidth < scrollWidth - 1);
  }, []);
  // The chips' words, so the fade is measured again when a pick lengthens or shortens a chip as well as when one comes or goes.
  const words = chips.map((chip) => `${chip.label}\u0000${chip.value ?? ''}`).join('\u0001');
  useLayoutEffect(() => {
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(row.current!);
    return () => watch.disconnect();
  }, [measure, words]);
  return (
    <div className={classes.wrap}>
      <div ref={row} className={classes.row} role="group" aria-label={label} onScroll={measure}>
        {clear && (
          <button type="button" className={classes.clear} onClick={clear.onClick}>
            <IconFilterOff size={ICON_SIZES.inline} aria-hidden />
            {clear.label}
          </button>
        )}
        {chips.map(({ key, ...chip }) => (
          <FilterChip key={key} {...chip} />
        ))}
      </div>
      {more && <div className={classes.fade} data-testid="chips-fade" aria-hidden />}
    </div>
  );
}
