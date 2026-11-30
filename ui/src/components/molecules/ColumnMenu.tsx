import { folded } from '@credo/shared';
import {
  ActionIcon,
  Checkbox,
  Group,
  Menu,
  Popover,
  ScrollArea,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import {
  IconArrowsSort,
  IconCheck,
  IconFilter,
  IconFilterFilled,
  IconSortAscendingLetters,
  IconSortDescendingLetters,
} from '@tabler/icons-react';
import { useContext, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, ROLES, TYPE, WEIGHTS } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { ColumnWidths } from '../atoms/columnWidths';

/** The small button after a column’s heading and the dropdown it opens, as Excel’s: a sort (A to Z, Z to A, none), or a filter by values (a search and a ticked list) or by a formula such as >=01/01/2025. The button is grey at rest and takes the theme’s colour, its name saying so, while something is set; the ticks are a draft that Apply keeps. */
export function ColumnMenu({
  column,
  sort,
  onSort,
  values,
  onValues,
  formula,
  onFormula,
}: {
  column: string;
  sort?: SortState;
  onSort?: (next: SortState) => void;
  values?: ColumnValues;
  onValues?: (chosen: string[]) => void;
  formula?: ColumnFormula;
  onFormula?: (typed: string) => void;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  // In a table whose columns resize, the menu holds the one entry that puts every width back.
  const widths = useContext(ColumnWidths);
  const set =
    sort !== undefined ? sort !== null : (values?.chosen.length ?? 0) > 0 || !!formula?.typed;
  const name =
    sort !== undefined
      ? t(
          sort === 'up'
            ? 'column.sortByUp'
            : sort === 'down'
              ? 'column.sortByDown'
              : 'column.sortBy',
          { column },
        )
      : t(set ? 'column.filterByOn' : 'column.filterBy', { column });
  const mark =
    sort !== undefined
      ? sort === 'up'
        ? IconSortAscendingLetters
        : sort === 'down'
          ? IconSortDescendingLetters
          : IconArrowsSort
      : set
        ? IconFilterFilled
        : IconFilter;
  const Mark = mark;
  const button = (
    <ActionIcon
      variant="subtle"
      size={ICON_SIZES.button}
      aria-label={name}
      c={set ? ROLES['brand-text'] : ROLES['text-muted']}
    >
      <Mark size={ICON_SIZES.inline} />
    </ActionIcon>
  );
  if (sort !== undefined) {
    const pick = (next: SortState, words: string, shown: SortState) => (
      <Menu.Item
        leftSection={sort === shown ? <IconCheck size={ICON_SIZES.field} /> : undefined}
        onClick={() => onSort?.(next)}
      >
        {words}
      </Menu.Item>
    );
    return (
      <Menu
        position="bottom-start"
        withinPortal={false}
        floatingStrategy="fixed"
        width={MENU_WIDTH}
      >
        <Menu.Target>{button}</Menu.Target>
        <Menu.Dropdown style={DROPDOWN_TEXT}>
          {pick('up', t('column.sortUp'), 'up')}
          {pick('down', t('column.sortDown'), 'down')}
          {sort !== null && (
            <>
              <Menu.Divider />
              {pick(null, t('column.sortOff'), null)}
            </>
          )}
          {widths && (
            <>
              <Menu.Divider />
              <Menu.Item disabled={!widths.custom} onClick={widths.reset}>
                {t('column.resetWidths')}
              </Menu.Item>
            </>
          )}
        </Menu.Dropdown>
      </Menu>
    );
  }
  const close = () => setOpened(false);
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      position="bottom-start"
      withinPortal={false}
      floatingStrategy="fixed"
      width={MENU_WIDTH}
      trapFocus
    >
      <Popover.Target>
        {/* The popover's target takes the press. */}
        <span onClick={() => setOpened((now) => !now)} style={{ display: 'inline-flex' }}>
          {button}
        </span>
      </Popover.Target>
      <Popover.Dropdown style={DROPDOWN_TEXT}>
        {values && <ValuesForm {...values} onApply={onValues} onDone={close} />}
        {formula && <FormulaForm {...formula} onApply={onFormula} onDone={close} />}
        {widths && (
          <Group justify="flex-end" mt={4}>
            <ActionButton
              meaning="quiet"
              disabled={!widths.custom}
              onClick={() => {
                widths.reset();
                close();
              }}
            >
              {t('column.resetWidths')}
            </ActionButton>
          </Group>
        )}
      </Popover.Dropdown>
    </Popover>
  );
}

/** The dropdown's width: wide enough for each of its lines to read whole. */
const MENU_WIDTH = 280;

/** The order a column is sorted in, none where it is not. */
export type SortState = 'up' | 'down' | null;

/** A column's value filter: the values to pick from (an option's key and its words; the empty cell, where someone has one, is the last, as the screen words it) and the keys chosen now (none: no filter). */
export type ColumnValues = { options: { value: string; label: string }[]; chosen: string[] };

/** A column's formula filter: the formula as typed now (empty: no filter), whether it is for a date or a number (which sets the example), and whether a text is understood. */
export type ColumnFormula = {
  typed: string;
  kind: 'date' | 'number';
  understood: (text: string) => boolean;
};

/** The dropdown reads as plain text, not as the heading it hangs from. */
const DROPDOWN_TEXT = {
  fontWeight: 'normal',
  textTransform: 'none',
  textAlign: 'start',
  whiteSpace: 'normal',
} as const;

/** The foot of a filter's dropdown: its clear, where something is set, and Apply, which is off where it cannot be pressed. */
function Foot({
  set,
  canApply,
  onClear,
  onApply,
}: {
  set: boolean;
  canApply: boolean;
  onClear: () => void;
  onApply: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Group justify={set ? 'space-between' : 'flex-end'} wrap="nowrap" mt="xs">
      {set && (
        <ActionButton meaning="quiet" onClick={onClear}>
          {t('column.clear')}
        </ActionButton>
      )}
      <ActionButton meaning="main" disabled={!canApply} onClick={onApply}>
        {t('column.apply')}
      </ActionButton>
    </Group>
  );
}

/** Enter applies, but never while a Vietnamese syllable is still being typed. */
function useEnter(apply: () => void) {
  const composing = useRef(false);
  return {
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: () => {
      composing.current = false;
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Enter' || composing.current || event.nativeEvent.isComposing) return;
      event.preventDefault();
      apply();
    },
  };
}

/** The value list, Excel's: a search, "select all", each value ticked or not, kept as a draft until Apply; nothing set starts with everything ticked, and everything ticked with no search clears the filter. */
function ValuesForm({
  options,
  chosen,
  onApply,
  onDone,
}: ColumnValues & { onApply?: (chosen: string[]) => void; onDone: () => void }) {
  const { t } = useTranslation();
  const every = options.map(({ value }) => value);
  const [draft, setDraft] = useState(chosen.length > 0 ? chosen : every);
  const [search, setSearch] = useState('');
  const needle = folded(search.trim());
  const shown = options.filter(({ label }) => folded(label).includes(needle));
  const ticked = shown.filter(({ value }) => draft.includes(value));
  const all = shown.length > 0 && ticked.length === shown.length;
  const toggle = (value: string) =>
    setDraft((now) => (now.includes(value) ? now.filter((one) => one !== value) : [...now, value]));
  const toggleAll = () => {
    const among = shown.map(({ value }) => value);
    setDraft((now) =>
      all ? now.filter((one) => !among.includes(one)) : [...new Set([...now, ...among])],
    );
  };
  const apply = () => {
    if (ticked.length === 0) return;
    // The search narrows what is kept: the ticked among those shown. Every value ticked with no search is no filter.
    onApply?.(
      needle === '' && ticked.length === options.length ? [] : ticked.map(({ value }) => value),
    );
    onDone();
  };
  const enter = useEnter(apply);
  return (
    <Stack gap="xs">
      <TextInput
        aria-label={t('column.search')}
        placeholder={t('column.search')}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        data-autofocus
        {...enter}
      />
      <ScrollArea.Autosize mah={220}>
        <Stack gap="xs">
          {shown.length > 0 ? (
            <>
              <Checkbox
                label={t('column.all')}
                checked={all}
                indeterminate={!all && ticked.length > 0}
                onChange={toggleAll}
                fw={WEIGHTS.label}
              />
              {shown.map(({ value, label }) => (
                <Checkbox
                  key={value}
                  label={label}
                  checked={draft.includes(value)}
                  onChange={() => toggle(value)}
                />
              ))}
            </>
          ) : (
            <Text {...TYPE.caption}>{t('column.noValue')}</Text>
          )}
        </Stack>
      </ScrollArea.Autosize>
      <Foot
        set={chosen.length > 0}
        canApply={ticked.length > 0}
        onClear={() => {
          onApply?.([]);
          onDone();
        }}
        onApply={apply}
      />
    </Stack>
  );
}

/** The formula box, Excel's custom filter: typed, applied with Apply or Enter; a formula that is not understood keeps the dropdown open with its message, and an empty one clears the filter. */
function FormulaForm({
  typed,
  kind,
  understood,
  onApply,
  onDone,
}: ColumnFormula & { onApply?: (typed: string) => void; onDone: () => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(typed);
  const [wrong, setWrong] = useState(false);
  const apply = () => {
    if (text.trim() !== '' && !understood(text)) {
      setWrong(true);
      return;
    }
    onApply?.(text.trim());
    onDone();
  };
  const enter = useEnter(apply);
  const hints: ReactNode[] = [
    t('column.formulaSigns'),
    t(kind === 'date' ? 'column.formulaDay' : 'column.formulaNumber'),
    t('column.formulaBlank'),
  ];
  return (
    <Stack gap="xs">
      <TextInput
        label={t('column.formula')}
        value={text}
        onChange={(event) => {
          setText(event.currentTarget.value);
          setWrong(false);
        }}
        error={wrong ? t('column.formulaInvalid') : undefined}
        data-autofocus
        {...enter}
      />
      <Stack gap={2}>
        {hints.map((hint, at) => (
          <Text key={at} {...TYPE.caption}>
            {hint}
          </Text>
        ))}
      </Stack>
      <Foot
        set={typed.trim() !== ''}
        canApply
        onClear={() => {
          onApply?.('');
          onDone();
        }}
        onApply={apply}
      />
    </Stack>
  );
}
