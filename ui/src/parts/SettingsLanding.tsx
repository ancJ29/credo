import type { SettingsShown, TenantConfig, UserView } from '@credo/shared';
import { Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from '../components/organisms/PageHeader';
import { useMoreWay } from '../frame/moreWay';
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
import { useIconSizes } from '../useMatches';

/** One card of a landing, the whole of it a link: an icon tile, the name, what it is for and, under them, a live line of what is set now (with a swatch beside it where it has a colour) and a mark while it holds an unsaved change. `danger` draws the tile and the name in the danger tone. The root's Settings and the operator's company page draw their cards with it. */
export function LandingCard({
  to,
  icon: Icon,
  name,
  purpose,
  line,
  swatch,
  unsaved,
  danger,
}: {
  to: string;
  icon: ComponentType<{ size?: number }>;
  name: string;
  /** What it holds, where its name does not say; none draws none. */
  purpose?: string;
  /** What is set now; none draws none. */
  line?: string;
  swatch?: string;
  /** The mark's words while the card holds an unsaved change. */
  unsaved?: string;
  danger?: boolean;
}) {
  const icons = useIconSizes();
  return (
    <Link to={to} className={classes.card}>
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
        {purpose !== undefined && <Text {...TYPE.caption}>{purpose}</Text>}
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
      <IconChevronRight size={icons.button} className={classes.go} aria-hidden />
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

/** One group of the root's settings as a card: what is set now, with a mark while it holds an unsaved change. */
function GroupCard({
  group,
  config,
  unsaved,
}: {
  group: Exclude<SettingsGroup, { status: 'coming' }>;
  config: TenantConfig;
  unsaved: boolean;
}) {
  const { t } = useTranslation();
  return (
    <LandingCard
      to={settingsAddress(group.id)}
      icon={group.icon}
      name={t(`settings.group.${group.id}.name`)}
      purpose={group.id === 'staff' ? t('settings.group.staff.purpose') : undefined}
      line={isSaved(group) ? group.summary(config, t) : undefined}
      swatch={isSaved(group) && 'swatch' in group ? group.swatch(config) : undefined}
      unsaved={isSaved(group) && unsaved ? t('settings.unsaved') : undefined}
    />
  );
}

/** The groups still to come: one short muted list of their names under one heading, each still a link to its page. */
function ComingList({ groups }: { groups: readonly SettingsGroup[] }) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  return (
    <Stack gap="xs" component="section">
      <Title order={3} fz="md" fw={WEIGHTS.title}>
        {t('settings.coming')}
      </Title>
      <ul className={classes.coming}>
        {groups.map(({ id, icon: Icon }) => (
          <li key={id}>
            <Link to={settingsAddress(id)} className={classes.comingLink}>
              <Icon size={icons.button} aria-hidden />
              <Text {...TYPE.caption}>{t(`settings.group.${id}.name`)}</Text>
            </Link>
          </li>
        ))}
      </ul>
    </Stack>
  );
}

/** Settings' landing: the groups that are live as cards under their headings, Company then Operations, three to a row at 1280, two at 768, one on a phone; those still to come after them, in one short muted list. */
export function SettingsLanding({
  config,
  unsaved,
  user,
  shown,
}: {
  config: TenantConfig;
  /** The groups holding an unsaved change. */
  unsaved: readonly GroupId[];
  /** Who is signed in: a group that keeps its own record is drawn only for those it allows; none given draws none. */
  user?: UserView;
  /** The groups the company is shown: one set false is not drawn. None draws every group. */
  shown?: SettingsShown;
}) {
  const { t } = useTranslation();
  const more = useMoreWay();
  const live = (group: SettingsGroup): group is Exclude<SettingsGroup, { status: 'coming' }> =>
    group.status !== 'coming' &&
    shown?.[group.id] !== false &&
    (!isApart(group) || (user !== undefined && group.allowed(user)));
  const coming = GROUPS.filter((group) => group.status === 'coming');
  // Credo hides every group the person could open: the landing says who sets the company's settings.
  const noneShown = !GROUPS.some(live);
  return (
    <Stack gap="xl">
      <PageHeader title={t('settings.title')} level="list" phoneBack={more} />
      {noneShown && <Text {...TYPE.body}>{t('settings.noneShown')}</Text>}
      {SECTIONS.map(({ section, word }) => {
        const groups = GROUPS.filter((group) => group.section === section).filter(live);
        return (
          groups.length > 0 && (
            <LandingSection key={section} heading={t(word)}>
              {groups.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  config={config}
                  unsaved={unsaved.includes(group.id)}
                />
              ))}
            </LandingSection>
          )
        );
      })}
      {coming.length > 0 && <ComingList groups={coming} />}
    </Stack>
  );
}
