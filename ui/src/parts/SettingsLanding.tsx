import type { TenantConfig, UserView } from '@credo/shared';
import { Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Tag } from '../components/atoms/Tag';
import { PageHeader } from '../components/organisms/PageHeader';
import { TOKENS, TONES, TYPE, WEIGHTS } from '../design-system/tokens';
import {
  GROUPS,
  type GroupId,
  isApart,
  isSaved,
  SECTIONS,
  type SettingsGroup,
  settingsAddress,
} from '../settingsGroups';
import classes from './settings.module.css';

/** One card of a landing, the whole of it a link: an icon tile, the name, what it is for and, under them, a live line of what is set now (with a swatch beside it where it has a colour) and a mark while it holds an unsaved change. A card still to come is muted, says so in `coming` (the tag's words) and still opens its page; `danger` draws the tile and the name in the danger tone. The root's Settings and the operator's company page draw their cards with it. */
export function LandingCard({
  to,
  icon: Icon,
  name,
  purpose,
  line,
  swatch,
  unsaved,
  coming,
  danger,
}: {
  to: string;
  icon: ComponentType<{ size?: number }>;
  name: string;
  purpose: string;
  /** What is set now; none draws none. */
  line?: string;
  swatch?: string;
  /** The mark's words while the card holds an unsaved change. */
  unsaved?: string;
  coming?: string;
  danger?: boolean;
}) {
  return (
    <Link to={to} className={classes.card} data-coming={coming !== undefined}>
      <ThemeIcon
        variant="light"
        color={danger ? TONES.danger : undefined}
        size={TOKENS.logoTile.size}
        radius="md"
        aria-hidden
      >
        <Icon size={22} />
      </ThemeIcon>
      <span className={classes.words}>
        <Text fw={WEIGHTS.title} c={danger ? TONES.danger : undefined}>
          {name}
        </Text>
        <Text {...TYPE.caption}>{purpose}</Text>
        {line !== undefined && (
          <span className={classes.line}>
            {swatch !== undefined && (
              <span className={classes.dot} style={{ background: swatch }} aria-hidden />
            )}
            <Text component="span" size="sm">
              {line}
            </Text>
          </span>
        )}
        {unsaved !== undefined && (
          <Text size="sm" c="var(--credo-warning-text)">
            {unsaved}
          </Text>
        )}
      </span>
      {coming === undefined ? (
        <IconChevronRight size={18} className={classes.go} aria-hidden />
      ) : (
        <Tag meaning="info">{coming}</Tag>
      )}
    </Link>
  );
}

/** A heading with its cards under it: the grid is three to a row at 1280, two at 768, one on a phone. */
export function LandingSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <Stack gap="sm" component="section">
      <Title order={3} fz="md" fw={WEIGHTS.title}>
        {heading}
      </Title>
      <div className={classes.grid}>{children}</div>
    </Stack>
  );
}

/** One group of the root's settings as a card: a ready group says what is set now, with a mark while it holds an unsaved change; one still to come says so. */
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
  const named = {
    to: settingsAddress(group.id),
    icon: group.icon,
    name: t(`settings.group.${group.id}.name`),
  };
  if (!isSaved(group) && !isApart(group)) {
    return (
      <LandingCard {...named} purpose={t('settings.comingLine')} coming={t('settings.coming')} />
    );
  }
  return (
    <LandingCard
      {...named}
      purpose={t(`settings.group.${group.id}.purpose`)}
      line={isSaved(group) ? group.summary(config, t) : undefined}
      swatch={isSaved(group) && 'swatch' in group ? group.swatch(config) : undefined}
      unsaved={isSaved(group) && unsaved ? t('settings.unsaved') : undefined}
    />
  );
}

/** Settings' landing: every group as a card under its heading, Company then Operations, the cards three to a row at 1280, two at 768, one on a phone. */
export function SettingsLanding({
  config,
  unsaved,
  user,
}: {
  config: TenantConfig;
  /** The groups holding an unsaved change. */
  unsaved: readonly GroupId[];
  /** Who is signed in: a group that keeps its own record is drawn only for those it allows; none given draws none. */
  user?: UserView;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="xl">
      <PageHeader title={t('settings.title')} subtitle={t('settings.intro')} />
      {SECTIONS.map(({ section, word }) => (
        <LandingSection key={section} heading={t(word)}>
          {GROUPS.filter(
            (group) =>
              group.section === section &&
              (!isApart(group) || (user !== undefined && group.allowed(user))),
          ).map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              config={config}
              unsaved={unsaved.includes(group.id)}
            />
          ))}
        </LandingSection>
      ))}
    </Stack>
  );
}
