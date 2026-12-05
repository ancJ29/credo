import { ActionIcon, Avatar, Box } from '@mantine/core';
import { IconCamera } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { hashFrom, ICON_SIZES, PHONE_QUERY, SIZES } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './PersonAvatar.module.css';

/** A person’s picture: their photo, or their one letter on a strong solid tone made from their name (`hashFrom`, the palette the value badges share). It is drawn small in a table’s row, medium (40 px) in a phone list’s row and large on the person’s page (smaller on a phone); its letters are a mark beside the name, so a reader of the screen skips them, and its photo is named by the person. Given an act to change the photo, it draws a camera at its corner, named for what it does, drawn 28 px and pressed over 44. */
export function PersonAvatar({
  name,
  letters,
  photo,
  place,
  onChange,
}: {
  name: string;
  letters: string;
  photo?: string | null;
  place: 'row' | 'list' | 'page';
  onChange?: () => void;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const { color, ink } = hashFrom(name);
  const avatar = (
    <Avatar
      name={name}
      color={color}
      variant="filled"
      styles={{
        placeholder: {
          color: ink,
          // the portrait tile's letter, 32 px
          fontSize: place === 'page' && phone ? 32 : undefined,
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
  if (onChange === undefined) return avatar;
  return (
    <Box pos="relative" w="fit-content">
      {avatar}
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
    </Box>
  );
}
