import { CloseButton, TextInput } from '@mantine/core';
import { IconSearch, IconX } from '@tabler/icons-react';
import { useRef } from 'react';
import { PHONE_QUERY, PRESS } from '../../design-system/tokens';
import { useIconSizes, useMatches } from '../../useMatches';
import classes from './SearchBox.module.css';

/** A search box: a text field with a magnifier at its start, named for a reader of the screen by `label` and hinting at what it searches by `hint`. It keeps what is typed as the screen holds it (`typed`, `onType` at every change) and says a search only once a syllable is whole (`onSearch`): a Vietnamese letter is composed from several keystrokes, and a search rewritten mid-way would break it. `focused` takes the keyboard where the box opens by a press. Given `clear` (its words), a small x at the end empties the box while it holds words. On a phone the box draws its own look: its words and hint at the medium text size, its edge the strong border at rest, its magnifier and the x (light, at the `inline` size; its press stays 44) in the placeholder's grey. */
export function SearchBox({
  label,
  hint,
  typed,
  onType,
  onSearch,
  focused,
  className,
  flex,
  clear,
}: {
  label: string;
  hint: string;
  typed: string;
  onType: (text: string) => void;
  onSearch: (text: string) => void;
  focused?: boolean;
  className?: string;
  flex?: number;
  clear?: string;
}) {
  const icons = useIconSizes();
  const phone = useMatches(null, PHONE_QUERY);
  const composing = useRef(false);
  const box = useRef<HTMLInputElement>(null);
  return (
    <TextInput
      ref={box}
      flex={flex}
      className={phone ? [className, classes.phone].filter(Boolean).join(' ') : className}
      data-autofocus={focused || undefined}
      data-search
      autoFocus={focused}
      aria-label={label}
      placeholder={hint}
      leftSection={<IconSearch size={icons.field} aria-hidden />}
      rightSectionWidth={PRESS}
      rightSection={
        clear !== undefined && typed !== '' ? (
          <CloseButton
            aria-label={clear}
            {...(phone
              ? {
                  icon: <IconX size={icons.inline} stroke={1.5} aria-hidden />,
                  c: 'var(--mantine-color-placeholder)',
                }
              : {})}
            onClick={() => {
              onType('');
              onSearch('');
              box.current?.focus();
            }}
          />
        ) : undefined
      }
      value={typed}
      onChange={(event) => {
        onType(event.currentTarget.value);
        if (!composing.current) onSearch(event.currentTarget.value);
      }}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={(event) => {
        composing.current = false;
        onSearch(event.currentTarget.value);
      }}
    />
  );
}
