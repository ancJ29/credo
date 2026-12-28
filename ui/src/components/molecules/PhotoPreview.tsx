import { Flex } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, SIZES, SPACING } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { PersonAvatar } from '../atoms/PersonAvatar';

/** See its gallery entry. */
export function PhotoPreview({
  name,
  letters,
  photo,
  slot,
  nameless,
  chosen = true,
}: {
  name: string;
  letters: string;
  photo?: string | null;
  slot?: number | null;
  nameless?: boolean;
  chosen?: boolean;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  // Each picture sits centred in a slot as tall as the large picture; its words are its name, not a caption.
  const room = phone ? SIZES.avatarPagePhone : SIZES.avatarPage;
  return (
    <Flex gap={SPACING.lg} align="flex-start" justify="center" w="100%">
      <Flex
        h={room}
        align="center"
        justify="center"
        flex={1}
        miw={0}
        role="group"
        aria-label={chosen ? t('person.photoLarge') : undefined}
      >
        <PersonAvatar
          name={name}
          letters={letters}
          photo={photo}
          slot={slot}
          nameless={nameless}
          place="page"
        />
      </Flex>
      <Flex
        h={room}
        align="center"
        justify="center"
        flex={1}
        miw={0}
        role="group"
        aria-label={t('person.photoSmall')}
      >
        <PersonAvatar
          name={name}
          letters={letters}
          photo={photo}
          slot={slot}
          nameless={nameless}
          place="row"
        />
      </Flex>
    </Flex>
  );
}
