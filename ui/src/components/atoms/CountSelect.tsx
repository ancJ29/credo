import { MultiSelect, type ComboboxItem } from '@mantine/core';
import classes from './CountSelect.module.css';

/** One choice of the select: its key and its words. */
type Choice = { value: string; label: string };

/** See its gallery entry. */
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
      // Its one line is centred in its height, as the selects' beside it.
      styles={{ input: { alignContent: 'center' } }}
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
