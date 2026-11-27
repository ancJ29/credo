import type { TenantConfig } from '@credo/shared';
import { Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Tag } from '../components/atoms/Tag';
import { PageHeader } from '../components/organisms/PageHeader';
import { TOKENS, TYPE, WEIGHTS } from '../design-system/tokens';
import {
  GROUPS,
  type GroupId,
  isSaved,
  SECTIONS,
  type SettingsGroup,
  settingsAddress,
} from '../settingsGroups';
import classes from './settings.module.css';

/** One group's card, the whole of it a link to the group's page. A ready group says what is set now, with a mark while it holds an unsaved change; one still to come is muted, says so, and still opens its page. */
function GroupCard({
  group,
  config,
  unsaved,
}: {
  group: SettingsGroup;
  config: TenantConfig;
  unsaved: boolean;
}) {
  const { t } = useTranslation();
  const Icon = group.icon;
  const name = t(`settings.group.${group.id}.name`);
  return (
    <Link to={settingsAddress(group.id)} className={classes.card} data-coming={!isSaved(group)}>
      <ThemeIcon variant="light" size={TOKENS.logoTile.size} radius="md" aria-hidden>
        <Icon size={22} />
      </ThemeIcon>
      <span className={classes.words}>
        <Text fw={WEIGHTS.title}>{name}</Text>
        {isSaved(group) ? (
          <>
            <Text {...TYPE.caption}>{t(`settings.group.${group.id}.purpose`)}</Text>
            <span className={classes.line}>
              {group.id === 'branding' && (
                <span
                  className={classes.dot}
                  style={{ background: group.swatch(config) }}
                  aria-hidden
                />
              )}
              <Text component="span" size="sm">
                {group.summary(config, t)}
              </Text>
            </span>
            {unsaved && (
              <Text size="sm" c="var(--credo-warning-text)">
                {t('settings.unsaved')}
              </Text>
            )}
          </>
        ) : (
          <Text {...TYPE.caption}>{t('settings.comingLine')}</Text>
        )}
      </span>
      {isSaved(group) ? (
        <IconChevronRight size={18} className={classes.go} aria-hidden />
      ) : (
        <Tag meaning="info">{t('settings.coming')}</Tag>
      )}
    </Link>
  );
}

/** Settings' landing: every group as a card under its heading, Company then Operations, the cards three to a row at 1280, two at 768, one on a phone. */
export function SettingsLanding({
  config,
  unsaved,
}: {
  config: TenantConfig;
  /** The groups holding an unsaved change. */
  unsaved: readonly GroupId[];
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="xl">
      <PageHeader title={t('settings.title')} subtitle={t('settings.intro')} />
      {SECTIONS.map(({ section, word }) => (
        <Stack key={section} gap="sm" component="section">
          <Title order={3} fz="md" fw={WEIGHTS.title}>
            {t(word)}
          </Title>
          <div className={classes.grid}>
            {GROUPS.filter((group) => group.section === section).map((group) => (
              <GroupCard
                key={group.id}
                group={group}
                config={config}
                unsaved={unsaved.includes(group.id)}
              />
            ))}
          </div>
        </Stack>
      ))}
    </Stack>
  );
}
