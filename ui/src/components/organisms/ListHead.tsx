import { Group } from '@mantine/core';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { useState } from 'react';
import { ICON_SIZES, PRESS } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { IconAction } from '../atoms/IconAction';
import { SearchBox } from '../atoms/SearchBox';
import { TitleRow, type TitleBack } from '../molecules/TitleRow';

/** A phone list’s title row: the title, a search behind its icon and the page’s add as the last icon in the brand’s colour. The search icon turns the row into the search box, focused, with a "cancel" at its end that empties the words and gives the title back; the screen says whether it is open (`searching`), so words already in the address open it, and only its icon focuses it (a box opened by the address leaves the keyboard down) and only “cancel” closes it (emptied letter by letter, it stays). Given `back` (More’s, for a page a row of the More page opened), the way back stands before the title. The box keeps what is typed as the screen holds it (`typed`, `onType` at every change) and says a search only once a syllable is whole (`onSearch`): a Vietnamese letter is composed from several keystrokes, and a search rewritten mid-way would break it. */
export function ListHead({
  title,
  searching,
  onSearching,
  typed,
  onType,
  onSearch,
  words,
  add,
  back,
}: {
  title: string;
  searching: boolean;
  onSearching: (searching: boolean) => void;
  typed: string;
  onType: (text: string) => void;
  onSearch: (text: string) => void;
  words: { open: string; box: string; hint: string; cancel: string };
  add?: { label: string; to: string };
  back?: TitleBack;
}) {
  // Focus the box only where a press of the icon opened it: opened by the address, it leaves the keyboard down.
  const [byIcon, setByIcon] = useState(false);
  if (searching) {
    return (
      <Group gap="xs" wrap="nowrap" h={PRESS}>
        <SearchBox
          flex={1}
          focused={byIcon}
          label={words.box}
          hint={words.hint}
          typed={typed}
          onType={onType}
          onSearch={onSearch}
        />
        <ActionButton
          meaning="quiet"
          onClick={() => {
            onType('');
            onSearch('');
            setByIcon(false);
            onSearching(false);
          }}
        >
          {words.cancel}
        </ActionButton>
      </Group>
    );
  }
  return (
    <TitleRow
      title={title}
      back={back}
      acts={
        <>
          <IconAction
            label={words.open}
            icon={<IconSearch size={ICON_SIZES.bar} aria-hidden />}
            onClick={() => {
              setByIcon(true);
              onSearching(true);
            }}
          />
          {add && (
            <IconAction
              accent
              to={add.to}
              label={add.label}
              icon={<IconPlus size={ICON_SIZES.bar} aria-hidden />}
            />
          )}
        </>
      }
    />
  );
}
