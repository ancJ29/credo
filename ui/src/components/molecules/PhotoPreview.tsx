import { Flex, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, SIZES, SPACING, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { PersonAvatar } from '../atoms/PersonAvatar';

// A label never runs wider than this, so a long one breaks in two lines centred under its picture and never fills the column to its edge, where it reads as sitting at the side.
const LABEL_WIDTH = 120;

/** A picture as it will be kept: the large picture, and the small circle it becomes in a list, in one row at every width, each centred over its words, the small one level with the large picture’s middle; the person’s letters stand where there is no picture, the person icon where they are not named yet (`nameless`). The large picture’s words say it will be saved, so they show only once a picture is chosen (`chosen`, set unless said otherwise). */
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
  // Each picture sits centred in a slot as tall as the large picture, so the two words start on one line.
  const room = phone ? SIZES.avatarPagePhone : SIZES.avatarPage;
  return (
    <Flex gap={SPACING.lg} align="flex-start" justify="center" w="100%">
      <Stack gap={SPACING.xs} align="center" flex={1} miw={0}>
        <Flex h={room} align="center">
          <PersonAvatar
            name={name}
            letters={letters}
            photo={photo}
            slot={slot}
            nameless={nameless}
            place="page"
          />
        </Flex>
        {chosen && (
          <Text
            ta="center"
            style={{ maxWidth: LABEL_WIDTH, textWrap: 'balance' }}
            {...TYPE.caption}
          >
            {t('person.photoLarge')}
          </Text>
        )}
      </Stack>
      <Stack gap={SPACING.xs} align="center" flex={1} miw={0}>
        <Flex h={room} align="center">
          <PersonAvatar
            name={name}
            letters={letters}
            photo={photo}
            slot={slot}
            nameless={nameless}
            place="row"
          />
        </Flex>
        <Text ta="center" style={{ maxWidth: LABEL_WIDTH, textWrap: 'balance' }} {...TYPE.caption}>
          {t('person.photoSmall')}
        </Text>
      </Stack>
    </Flex>
  );
}
