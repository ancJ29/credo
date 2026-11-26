import { Group, Paper, Skeleton, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Tag } from '../components/atoms/Tag';
import { FormMessage } from '../components/molecules/FormMessage';
import { TOKENS, WEIGHTS, TYPE } from '../design-system/tokens';
import { PLANNED } from '../settingsGroups';
import classes from './settings.module.css';

/** What a group not built yet shows: a note that it is coming and, for each planned section, a dashed card with its name, its line and bars where its fields will be. The Staff one also points to the page that holds those settings today. */
export function SettingsPlaceholder({ id }: { id: keyof typeof PLANNED }) {
  const { t } = useTranslation();
  return (
    <Stack gap="md">
      <FormMessage kind="info" title={t('settings.comingTitle')}>
        {t('settings.comingText')}
      </FormMessage>
      {id === 'staff' && (
        <Stack gap="xs" align="flex-start">
          <Text {...TYPE.caption}>{t('settings.staffNow')}</Text>
          <ActionButton meaning="other" to="/staff-setup">
            {t('nav.staffSetup')}
          </ActionButton>
        </Stack>
      )}
      {PLANNED[id].map((card) => (
        <Paper
          key={card}
          component="section"
          withBorder
          p={TOKENS.cardPadding}
          className={classes.coming}
        >
          <Stack gap="xs">
            <Group justify="space-between" wrap="nowrap">
              <Text fw={WEIGHTS.emphasis}>
                {t(`settings.group.${id}.${card}.title` as 'settings.group.staff.roles.title')}
              </Text>
              <Tag meaning="warning">{t('settings.coming')}</Tag>
            </Group>
            <Text {...TYPE.caption}>
              {t(`settings.group.${id}.${card}.line` as 'settings.group.staff.roles.line')}
            </Text>
            <Stack gap={6} aria-hidden>
              <Skeleton height={10} width="55%" animate={false} />
              <Skeleton height={10} width="80%" animate={false} />
              <Skeleton height={10} width="40%" animate={false} />
            </Stack>
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
}
