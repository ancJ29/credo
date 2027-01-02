import { type ComboboxItem, Group, Select, Stack, Text } from '@mantine/core';
import { useMergedRef } from '@mantine/hooks';
import { IconPlus } from '@tabler/icons-react';
import { type ReactNode, type Ref, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, PRESS, ROLES, TYPE } from '../design-system/tokens';
import { holdsTyped, namedFirst } from '../listSearch';
import { usePhone } from '../usePhone';
import { BoxPress } from './BoxPress';
import { useSheetBox } from './PickBox';
import { PickSheet, SheetPress } from './PickSheet';
import boxClasses from './PickSheet.module.css';

/** What the picker knows of one record: its name (what the box holds once chosen), the grey line drawn under it in the list, the words it is looked for by and its phone (found in any typed form). */
export type Pickable = {
  id: string;
  name: string;
  code?: string;
  line: string;
  words: string[];
  phone: string;
};

/** The id the last row carries: no record's id (a record's is 26 letters and digits). */
const ADD = '+';
/** Where the list stands: under its own box, as wide as the box, drawn inside the window the box is in (never carried to the page's end, where a window's own position moves it: a list opened in a phone's full-screen window stood 200 px from the left and 160 px past the right edge), flipped above where the room under is short and shifted back where it would pass an edge. */
const LIST_PLACE = {
  withinPortal: false,
  position: 'bottom-start',
  width: 'target',
  middlewares: { flip: true, shift: true },
} as const;
/** The most records drawn at once: a person who does not see theirs types one more letter. */
const DRAWN_MAX = 50;

type Props = {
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
  /** The box's text as it changes: the page closes the acts that need a choice while a name is typed and not chosen. */
  onText?: (text: string) => void;
  /** The text the page holds for the box while nothing is chosen: a box drawn anew (the window crossed 768) starts from it, so a name typed is not lost. */
  text?: string;
  /** An icon at the box's left; none draws the box as before. */
  icon?: ReactNode;
  /** In a window, which focuses its first box by itself: the list then opens at a press or a letter alone. */
  inWindow?: boolean;
  /** The label is read and not drawn, and `strong` draws the chosen name in bold; none draws the box as before. */
  labelHidden?: boolean;
  strong?: boolean;
  /** A phone's sheet alone: the ids that stand first in it (`PickSheet`); none draws it as before. */
  recent?: (() => readonly string[]) | undefined;
};

/** The box from 768: typed in, its list under it. */
function TypedPicker({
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
  onText,
  text,
  icon,
  inWindow,
  labelHidden,
  strong,
}: Props) {
  const { t } = useTranslation();
  const [search, setSearch] = useState(text ?? '');
  /** The box was left since the last key, press or choice. */
  const [left, setLeft] = useState(false);
  const byId = useMemo(() => new Map(records.map((one) => [one.id, one])), [records]);
  const chosen = byId.get(value);
  // Set while a typed text has just let the choice go: the library empties its box as its value turns to none, and that one emptying is not the person's.
  const letGo = useRef(false);
  // Set from the capture of the blur and put down by its end: only the library's own emptying inside the blur is let by.
  const leaving = useRef(false);
  // Put up once the box has been drawn: until then the library's own emptying of a box that starts from a held text is not the person's.
  const settled = useRef(false);
  useEffect(() => {
    settled.current = true;
  }, []);
  useEffect(() => {
    letGo.current = false;
  }, [value]);
  /** The box's text changed: once it is no longer the chosen record's name, the choice is let go and the text kept, so what the box says and what is chosen never differ. A choice whose record the list no longer holds is let go by any text typed; the library's own empty text (at the mount, at the blur) lets nothing go. */
  const typedIn = (text: string) => {
    if (letGo.current && text === '') return;
    if (!settled.current && text === '' && search !== '') return;
    // The library empties the box as it is left while nothing is chosen: a name typed stays, so that the page can refuse it.
    if (text === '' && value === '' && search !== '' && leaving.current) return;
    setSearch(text);
    setLeft(false);
    onText?.(text);
    if (value !== '' && (chosen ? text !== chosen.name : text !== '')) {
      letGo.current = true;
      onChange('');
    }
  };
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
      {...(labelHidden || strong
        ? {
            classNames: {
              ...(labelHidden ? { label: boxClasses.labelHidden } : {}),
              ...(strong && chosen ? { input: boxClasses.strong } : {}),
            },
          }
        : {})}
      placeholder={placeholder}
      leftSection={icon}
      comboboxProps={LIST_PLACE}
      openOnFocus={!inWindow}
      required={required}
      error={left && value === '' && search.trim() !== '' ? t('lists.pickFromList') : undefined}
      onBlurCapture={() => {
        leaving.current = true;
      }}
      onBlur={() => {
        leaving.current = false;
        setLeft(true);
      }}
      searchable
      clearable={clearable}
      value={value || null}
      searchValue={search}
      onSearchChange={typedIn}
      nothingFoundMessage={noMatch}
      data={data}
      filter={({ options, search: words }) => {
        // The data holds no group, so every option has a value; an option but the last is a record of `records`.
        const all = options as ComboboxItem[];
        const found = all.filter((option) => {
          if (option.value === ADD) return false;
          const one = byId.get(option.value)!;
          return words.trim() === '' || holdsTyped(words, one.words, one.phone);
        });
        const best = namedFirst(words, found, (option) => {
          const one = byId.get(option.value)!;
          return [one.name, one.code ?? ''];
        });
        return [...best.slice(0, DRAWN_MAX), ...all.filter((option) => option.value === ADD)];
      }}
      renderOption={({ option }) =>
        option.value === ADD ? (
          <Group gap="xs" wrap="nowrap" mih={PRESS} align="center">
            <IconPlus size={ICON_SIZES.field} color={ROLES['brand-text']} aria-hidden />
            <Text {...TYPE.bodyStrong} c={ROLES['brand-text']}>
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
        if (next === ADD) {
          // The typed words go to the window the row opens: the box is left as it was, empty, or with the chosen record's name (the library empties a box whose own text it did not hold).
          setSearch(chosen ? chosen.name : '');
          setLeft(false);
          onText?.('');
          return add?.onAdd(typed);
        }
        onChange(next ?? '');
      }}
      onClear={() => {
        setSearch('');
        setLeft(false);
        onText?.('');
      }}
    />
  );
}

/** The box on a phone: pressed, it opens the sheet; nothing is typed into it, so it never holds a name that is not chosen. */
function PressedPicker({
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
  onText,
  text,
  icon,
  recent,
  labelHidden,
  strong,
}: Props) {
  const { t } = useTranslation();
  const sheet = useSheetBox();
  const chosen = records.find((one) => one.id === value);
  const box = useMergedRef(sheet.box, inputRef as Ref<HTMLButtonElement> | undefined);
  // A text the page still holds (a kept draft, a window made narrow) is what the sheet's search opens on.
  const [held, setHeld] = useState('');
  if (value === '' && text && text !== held) setHeld(text);
  // The page holds no text for a box that cannot be typed in, so no act stays closed for it.
  useEffect(() => {
    if (value === '' && text) onText?.('');
  }, [value, text, onText]);
  const letGo = () => {
    setHeld('');
    onText?.('');
  };
  return (
    <>
      <BoxPress
        label={label}
        leftSection={icon}
        withAsterisk={required}
        picks
        labelHidden={labelHidden}
        strong={strong}
        boxRef={box}
        shown={chosen?.name ?? ''}
        placeholder={placeholder}
        clearLabel={t('parts.unpick')}
        onOpen={sheet.show}
        onClear={
          clearable && chosen
            ? () => {
                letGo();
                onChange('');
              }
            : undefined
        }
      />
      {sheet.open && (
        <PickSheet
          title={label}
          rows={records.map((one) => ({
            value: one.id,
            label: one.name,
            code: one.code,
            line: one.line,
            words: one.words,
            phone: one.phone,
          }))}
          chosen={value}
          seed={chosen ? '' : held}
          none={noMatch}
          recent={recent}
          onClose={sheet.close}
          onPick={(id) => {
            sheet.close();
            if (id === value) return;
            letGo();
            onChange(id);
          }}
          foot={
            add &&
            ((typed) => (
              <SheetPress
                icon={<IconPlus size={ICON_SIZES.field} aria-hidden />}
                onPress={() => {
                  sheet.close();
                  letGo();
                  add.onAdd(typed);
                }}
              >
                {typed === '' ? add.bare : t('lists.addTyped', { name: typed })}
              </SheetPress>
            ))
          }
        />
      )}
    </>
  );
}

/**
 * The box an order's customer and product are chosen in: what is typed is looked for first (`holdsTyped`: no case, no accents, a phone in any form), the first found records (`DRAWN_MAX` at most) each drawn as its name with one grey line under it, and, whatever was found, one last row that adds: the typed words ("Thêm “Hưng Thịnh”") or, with nothing typed, the bare act ("Thêm khách hàng"). The row is there only for whoever may add (`add`); anyone else reads `noMatch` when nothing is found. Pressing it hands the typed words to `add.onAdd` and chooses nothing. The box holds the name alone and never differs from the choice: once its text is no longer the chosen record's name (a letter typed, the box emptied by hand), the choice is let go (`onChange('')`) and the text kept, and a name typed chooses nothing by itself, only a row pressed does, and it stays in the box as the box is left (the box says `lists.pickFromList` under it once it is left so, and `onText` lets the page close its acts); the cross (`clearable`) lets it go too.
 *
 * On a phone it is pressed, never typed (`PickSheet`): a row is the whole answer, the row that adds stands at the sheet's foot, and `lists.pickFromList` never shows.
 */
export function RecordPicker(props: Props) {
  return usePhone() ? <PressedPicker {...props} /> : <TypedPicker {...props} />;
}
