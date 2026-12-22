import { MultiSelect, type ComboboxItem } from '@mantine/core';
import classes from './CountSelect.module.css';

/** One choice of the select: its key and its words. */
type Choice = { value: string; label: string };

/** A filter’s select that takes several choices and never grows: Mantine’s `MultiSelect` with no pills, its box saying `all` while none is chosen, the one choice’s words for one, and `many(count)` for more ("3 trạng thái"), always in the text’s colour; a ✕ clears the choice while any is chosen. It is as wide as its longest words, so none is cut. Where it stands in a popover (`inPopover`) its list draws inside it, so a press on a choice is no press outside. */
export function CountSelect({
  label,
  all,
  many,
  data,
  value,
  onChange,
  inPopover,
}: {
  label: string;
  all: string;
  many: (count: number) => string;
  data: Choice[];
  value: string[];
  onChange: (value: string[]) => void;
  inPopover?: boolean;
}) {
  // The longest of its words, in characters, which the box is as wide as and a ✕ and a chevron beside.
  const longest = Math.max(
    all.length,
    many(data.length).length,
    ...data.map((choice) => choice.label.length),
  );
  return (
    <MultiSelect
      aria-label={label}
      placeholder={value.length === 0 ? all : undefined}
      value={value}
      onChange={onChange}
      data={data}
      clearable
      classNames={{ inputField: classes.field }}
      style={{ minWidth: `calc(${longest}ch + 4rem)` }}
      comboboxProps={inPopover ? { withinPortal: false } : undefined}
      renderPill={({ option, value: chosen }) =>
        chosen === value[0] ? (
          <span className={classes.said}>
            {value.length === 1
              ? ((option as ComboboxItem | undefined)?.label ?? chosen)
              : many(value.length)}
          </span>
        ) : null
      }
    />
  );
}
