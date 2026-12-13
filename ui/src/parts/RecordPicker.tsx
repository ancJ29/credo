import { type ComboboxItem, Group, Select, Stack, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { type Ref, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, PRESS, ROLES, TYPE, WEIGHTS } from '../design-system/tokens';
import { holdsTyped } from '../listSearch';

/** What the picker knows of one record: its name (what the box holds once chosen), the grey line drawn under it in the list, the words it is looked for by and its phone (found in any typed form). */
export type Pickable = { id: string; name: string; line: string; words: string[]; phone: string };

/** The id the last row carries: no record's id (a record's is a UUID). */
const ADD = '+';

/**
 * The box an order's customer and product are chosen in: what is typed is looked for first (`holdsTyped`: no case, no accents, a phone in any form), each found record drawn as its name with one grey line under it, and, whatever was found, one last row that adds: the typed words ("Thêm “Hưng Thịnh”") or, with nothing typed, the bare act ("Thêm khách hàng"). The row is there only for whoever may add (`add`); anyone else reads `noMatch` when nothing is found. Pressing it hands the typed words to `add.onAdd` and chooses nothing. The box holds the name alone, and may be emptied (`clearable`) where a mistaken choice must be let go.
 */
export function RecordPicker({
  label,
  placeholder,
  records,
  value,
  onChange,
  add,
  noMatch,
  clearable,
  required,
  inputRef,
}: {
  label: string;
  placeholder: string;
  records: Pickable[];
  /** The id chosen, `''` for none. */
  value: string;
  onChange: (id: string) => void;
  /** The last row: its words with nothing typed (with a text typed it says `lists.addTyped`), and what pressing it does. None where the person may not add. */
  add?: { bare: string; onAdd: (typed: string) => void };
  noMatch: string;
  clearable?: boolean;
  required?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const byId = useMemo(() => new Map(records.map((one) => [one.id, one])), [records]);
  const chosen = byId.get(value);
  // A box that holds the chosen name shows the whole list, so the row that adds is the bare one.
  const typed = chosen && search === chosen.name ? '' : search.trim();
  const data = [
    ...records.map((one) => ({ value: one.id, label: one.name })),
    ...(add
      ? [{ value: ADD, label: typed === '' ? add.bare : t('lists.addTyped', { name: typed }) }]
      : []),
  ];
  return (
    <Select
      ref={inputRef}
      label={label}
      placeholder={placeholder}
      required={required}
      searchable
      clearable={clearable}
      value={value || null}
      searchValue={search}
      onSearchChange={setSearch}
      nothingFoundMessage={noMatch}
      data={data}
      filter={({ options, search: words }) =>
        // The data holds no group, so every option has a value; an option but the last is a record of `records`.
        (options as ComboboxItem[]).filter((option) => {
          if (option.value === ADD) return true;
          const one = byId.get(option.value)!;
          return words.trim() === '' || holdsTyped(words, one.words, one.phone);
        })
      }
      renderOption={({ option }) =>
        option.value === ADD ? (
          <Group gap="xs" wrap="nowrap" mih={PRESS} align="center">
            <IconPlus size={ICON_SIZES.field} color={ROLES['brand-text']} aria-hidden />
            <Text fw={WEIGHTS.emphasis} c={ROLES['brand-text']}>
              {option.label}
            </Text>
          </Group>
        ) : (
          <Stack gap={0} mih={PRESS} justify="center">
            <Text>{option.label}</Text>
            {/* a space between the two lines, which draws nothing in a column and lets a reader say the name and its line apart */}{' '}
            <Text {...TYPE.caption}>{byId.get(option.value)?.line}</Text>
          </Stack>
        )
      }
      onChange={(next) => {
        if (next === ADD) return add?.onAdd(typed);
        onChange(next ?? '');
      }}
      onClear={() => setSearch('')}
    />
  );
}
