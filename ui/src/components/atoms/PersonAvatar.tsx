import { ActionIcon, Avatar, Box } from '@mantine/core';
import { IconCamera, IconLock } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { deepToneFrom, ICON_SIZES, PHONE_QUERY, SIZES } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './PersonAvatar.module.css';

// The padlock mark of a locked person: its round size and its icon's, by place.
const LOCK_MARK = { row: 14, list: 18, page: 24 } as const;

/** A person’s picture: their photo, or their one letter on the deep tone of their department’s badge (`deepToneFrom` of the department’s name, so the avatar and the badge beside it match; two departments whose badges share a hue share the avatar’s colour). A person with no department (`department` null) is a pale avatar in a dashed ring; a locked one is grey with a small padlock at its corner. Where the caller does not know the department (`department` not given) the tone is made from the person’s name, as before. It is drawn small in a table’s row, medium (40 px) in a phone list’s row and large on the person’s page (smaller on a phone); its letters are a mark beside the name, so a reader of the screen skips them, and its photo is named by the person. Given an act to change the photo, it draws a camera at its corner, named for what it does, drawn 28 px and pressed over 44. */
export function PersonAvatar({
  name,
  letters,
  photo,
  department,
  locked,
  place,
  onChange,
}: {
  name: string;
  letters: string;
  photo?: string | null;
  department?: string | null;
  locked?: boolean;
  place: 'row' | 'list' | 'page';
  onChange?: () => void;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const none = department === null && !locked;
  // A locked person is grey and a person with no department pale in a dashed ring: roles of the theme, never a shade named here.
  const neutral = locked
    ? { bg: 'var(--credo-border-strong)', bd: '1px solid transparent' }
    : none
      ? { bg: 'var(--credo-surface-sunken)', bd: '1.5px dashed var(--credo-border-strong)' }
      : null;
  const { color, ink } = neutral
    ? { color: undefined, ink: locked ? 'var(--credo-text)' : 'var(--credo-text-muted)' }
    : deepToneFrom(department ?? name);
  const avatar = (
    <Avatar
      name={name}
      color={color}
      variant="filled"
      style={neutral ? { '--avatar-bg': neutral.bg, '--avatar-bd': neutral.bd } : undefined}
      styles={{
        placeholder: {
          color: ink,
          fontSize: place === 'page' && phone ? SIZES.avatarLetterPhone : undefined,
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
      radius={place === 'page' ? 'md' : undefined}
      h={place === 'page' && phone ? SIZES.avatarPagePhoneHeight : undefined}
      aria-hidden={photo ? undefined : true}
    >
      {letters}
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
