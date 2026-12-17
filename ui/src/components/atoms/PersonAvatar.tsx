import { ActionIcon, Avatar, Box } from '@mantine/core';
import { IconCamera, IconLock, IconUser } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { colourSlotOfName } from '@credo/shared';
import { deptColour } from '../../design-system/cssVariables';
import { ICON_SIZES, PHONE_QUERY, SIZES, WEIGHTS } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './PersonAvatar.module.css';

// The padlock mark of a locked person: its round size and its icon's, by place.
const LOCK_MARK = { row: 14, list: 18, page: 24 } as const;

/** A person’s picture: their photo, or their one letter in white on their department’s colour (`slot`, 1 to 9: `--credo-dept-<slot>`, the colour of the department’s name beside it). A person with no department (`slot` null) is a white avatar in a 1.5-px dashed ring with a muted letter; a locked one is pale grey (`--credo-avatar-off`) with a muted letter and a small padlock at its corner. Where the caller does not know the department (`slot` not given) the colour is the one the person’s name hashes to (`colourSlotOfName`), a colour of the same nine. It is drawn small in a table’s row, medium (`SIZES.avatarList`, its letter at the medium text size and `WEIGHTS.emphasis`) in a phone list’s row and large and round on the person’s page (`SIZES.avatarPagePhone` on a phone, its letter at `SIZES.avatarLetterPhone` and `WEIGHTS.emphasis`); its letters are a mark beside the name, so a reader of the screen skips them, and its photo is named by the person. A person not named yet (`nameless`) draws the person icon in place of the letter, since a code has no first letter to give, about half the circle (`SIZES.avatarIconRow`, `avatarIconList`, `avatarIconPage`, `avatarIconPagePhone`). Given an act to change the photo, it draws a camera at its corner, named for what it does, drawn 28 px and pressed over 44. */
export function PersonAvatar({
  name,
  letters,
  photo,
  slot,
  locked,
  nameless,
  place,
  onChange,
}: {
  name: string;
  letters: string;
  photo?: string | null;
  slot?: number | null;
  locked?: boolean;
  nameless?: boolean;
  place: 'row' | 'list' | 'page';
  onChange?: () => void;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const colour = slot === undefined ? colourSlotOfName(name) : slot;
  // A locked person is pale grey and one with no department white in a dashed ring: roles of the palette, never a shade named here.
  const look = locked
    ? { bg: 'var(--credo-avatar-off)', bd: '1px solid transparent', ink: 'var(--credo-text-muted)' }
    : colour === null
      ? {
          bg: 'var(--mantine-color-white)',
          bd: '1.5px dashed var(--credo-border-strong)',
          ink: 'var(--credo-text-muted)',
        }
      : {
          bg: deptColour(colour),
          bd: '1px solid transparent',
          ink: 'var(--mantine-color-white)',
        };
  const iconSize =
    place === 'row'
      ? SIZES.avatarIconRow
      : place === 'list'
        ? SIZES.avatarIconList
        : phone
          ? SIZES.avatarIconPagePhone
          : SIZES.avatarIconPage;
  const avatar = (
    <Avatar
      name={name}
      variant="filled"
      style={{ '--avatar-bg': look.bg, '--avatar-bd': look.bd }}
      styles={{
        placeholder: {
          color: look.ink,
          fontSize:
            place === 'page' && phone
              ? SIZES.avatarLetterPhone
              : place === 'list'
                ? 'var(--mantine-font-size-md)'
                : undefined,
          fontWeight:
            place === 'list' || (place === 'page' && phone) ? WEIGHTS.emphasis : undefined,
        },
      }}
      src={photo ?? undefined}
      alt={name}
      size={
        place === 'row'
          ? SIZES.avatarRow
          : place === 'list'
            ? SIZES.avatarList
            : phone
              ? SIZES.avatarPagePhone
              : SIZES.avatarPage
      }
      aria-hidden={photo ? undefined : true}
    >
      {nameless ? <IconUser size={iconSize} aria-hidden /> : letters}
    </Avatar>
  );
  if (onChange === undefined && !locked) return avatar;
  const mark = LOCK_MARK[place];
  return (
    <Box pos="relative" w="fit-content">
      {avatar}
      {locked && (
        <Box
          className={classes.lock}
          w={mark}
          h={mark}
          pos="absolute"
          bottom={-2}
          right={-2}
          aria-hidden
        >
          <IconLock size={mark - 6} />
        </Box>
      )}
      {onChange !== undefined && (
        <ActionIcon
          variant="default"
          size="md"
          radius="xl"
          className={classes.camera}
          pos="absolute"
          bottom={-6}
          right={-6}
          aria-label={t('person.photoChange')}
          onClick={onChange}
        >
          <IconCamera size={ICON_SIZES.inline} />
        </ActionIcon>
      )}
    </Box>
  );
}
