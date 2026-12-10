import { Flex, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, SIZES, SPACING, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { PersonAvatar } from '../atoms/PersonAvatar';

// A label never runs wider than this, so a long one breaks in two lines centred under its picture and never fills the column to its edge, where it reads as sitting at the side.
const LABEL_WIDTH = 120;

/** A picture as it will be kept: the large square, and the small circle it becomes in a list, in one row at every width, each centred over its words, the small one level with the square’s middle; the person’s letters stand where there is no picture. The square’s words say it will be saved, so they show only once a picture is chosen (`chosen`, set unless said otherwise). */
export function PhotoPreview({
  name,
  letters,
  photo,
  department,
  chosen = true,
}: {
  name: string;
  letters: string;
  photo?: string | null;
  /** The person’s department (the name its badge draws), so the letters sit on the tone the page and the list draw; `null` is none, not given is the name’s own tone. */
  department?: string | null;
  chosen?: boolean;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  // Each picture sits centred in a slot as tall as the square, so the two words start on one line.
  const slot = phone ? SIZES.avatarPagePhoneHeight : SIZES.avatarPage;
  return (
    <Flex gap={SPACING.lg} align="flex-start" justify="center" w="100%">
      <Stack gap={SPACING.xs} align="center" flex={1} miw={0}>
        <Flex h={slot} align="center">
          <PersonAvatar name={name} letters={letters} photo={photo} department={department} place="page" />
        </Flex>
        {chosen && (
          <Text
            ta="center"
            style={{ maxWidth: LABEL_WIDTH, textWrap: 'balance' }}
            {...TYPE.caption}
          >
            {t('person.photoSquare')}
          </Text>
        )}
      </Stack>
      <Stack gap={SPACING.xs} align="center" flex={1} miw={0}>
        <Flex h={slot} align="center">
          <PersonAvatar name={name} letters={letters} photo={photo} department={department} place="row" />
        </Flex>
        <Text ta="center" style={{ maxWidth: LABEL_WIDTH, textWrap: 'balance' }} {...TYPE.caption}>
          {t('person.photoSmall')}
        </Text>
      </Stack>
    </Flex>
  );
}
