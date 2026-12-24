import { CloseButton, TextInput } from '@mantine/core';
import { IconSearch, IconX } from '@tabler/icons-react';
import { useRef } from 'react';
import { PHONE_QUERY, PRESS } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { useIconSizes } from '../../iconSizes';
import classes from './SearchBox.module.css';

/** See its gallery entry. */
export function SearchBox({
  label,
  hint,
  typed,
  onType,
  onSearch,
  clear,
}: {
  label: string;
  hint: string;
  typed: string;
  onType: (text: string) => void;
  onSearch: (text: string) => void;
  clear?: string;
}) {
  const icons = useIconSizes();
  const phone = useMatches(null, PHONE_QUERY);
  const composing = useRef(false);
  const box = useRef<HTMLInputElement>(null);
  return (
    <TextInput
      ref={box}
      className={phone ? classes.phone : undefined}
      data-search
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
