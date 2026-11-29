import { Flex, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { SPACING, TYPE } from '../../design-system/tokens';
import { PersonAvatar } from '../atoms/PersonAvatar';

/** A picture as it will be kept: the large square, and the small circle it becomes in a list, side by side and stacked on a phone, each under its words; the person’s letters stand where there is no picture. */
export function PhotoPreview({
  name,
  letters,
  photo,
}: {
  name: string;
  letters: string;
  photo?: string | null;
}) {
  const { t } = useTranslation();
  return (
    <Flex direction={{ base: 'column', sm: 'row' }} gap={SPACING.lg} align="center">
      <Stack gap={SPACING.xs} align="center">
        <PersonAvatar name={name} letters={letters} photo={photo} place="page" />
        <Text {...TYPE.caption}>{t('person.photoSquare')}</Text>
      </Stack>
      <Stack gap={SPACING.xs} align="center">
        <PersonAvatar name={name} letters={letters} photo={photo} place="row" />
        <Text {...TYPE.caption}>{t('person.photoSmall')}</Text>
      </Stack>
    </Flex>
  );
}
