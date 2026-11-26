import { Group, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Tag } from '../components/atoms/Tag';
import { TOKENS, WEIGHTS, TYPE } from '../design-system/tokens';
import { type GroupId, ICONS, isSaved } from '../settingsGroups';

/** A group's header: its icon, its name (with "Coming" beside it while it holds nothing yet) and the one line of what it is for. */
export function SettingsGroupHead({ id }: { id: GroupId }) {
  const { t } = useTranslation();
  const Icon = ICONS[id];
  return (
    <Group gap="md" wrap="nowrap" align="flex-start">
      <ThemeIcon variant="light" size={TOKENS.logoTile.size} radius="md" aria-hidden>
        <Icon size={22} />
      </ThemeIcon>
      <Stack gap={2}>
        <Group gap="xs">
          <Title order={3} fw={WEIGHTS.title}>
            {t(`settings.group.${id}.name`)}
          </Title>
          {!isSaved(id) && <Tag meaning="warning">{t('settings.coming')}</Tag>}
        </Group>
        <Text {...TYPE.caption}>{t(`settings.group.${id}.line`)}</Text>
      </Stack>
    </Group>
  );
}
