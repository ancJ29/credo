import type { SettingsShown, TenantConfig, UserView } from '@credo/shared';
import { Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { MenuGroup } from '../components/atoms/MenuGroup';
import { MenuRow } from '../components/atoms/MenuRow';
import { Tag } from '../components/atoms/Tag';
import { PageHeader } from '../components/organisms/PageHeader';
import { useMoreWay } from '../frame/moreWay';
import { PHONE_QUERY, TOKENS, TONES, TYPE, WEIGHTS } from '../design-system/tokens';
import {
  type GroupId,
  isSaved,
  openGroups,
  SECTIONS,
  type SettingsGroup,
  settingsAddress,
} from '../settingsGroups';
import classes from './settings.module.css';
import { useMatches } from '../useMatches';
import { useIconSizes } from '../iconSizes';

/** Up to this many open sections are one plain group; more are the four groups. */
const FEW_OPEN = 4;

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
        <Icon size={icons.bar} />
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

/** A group's heading: a level-3 heading, on a phone in small grey capitals as a list's group has it. */
function GroupHeading({ children }: { children: string }) {
  const phone = useMatches(null, PHONE_QUERY);
  return phone ? (
    <Text component="h3" {...TYPE.groupLabel}>
      {children}
    </Text>
  ) : (
    <Title order={3} fz="md" fw={WEIGHTS.title}>
      {children}
    </Title>
  );
}

/** A heading with its cards under it: the grid is three to a row at 1280 (one to a row inside the landing's columns), one to a row below, and on a phone plain rows to the screen's edges under a small grey capitals heading (`TYPE.groupLabel`), as every list of a phone. */
export function LandingSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <Stack gap="sm" component="section">
      <GroupHeading>{heading}</GroupHeading>
      <MenuGroup framed={false}>
        <div className={classes.grid}>{children}</div>
      </MenuGroup>
    </Stack>
  );
}

/** One section of the company's settings as a plain row: what is set now under its name (with a swatch before it where it has a colour), and a mark while it holds an unsaved change. */
function GroupRow({
  group,
  config,
  unsaved,
}: {
  group: SettingsGroup;
  config: TenantConfig;
  unsaved: boolean;
}) {
  const { t } = useTranslation();
  return (
    <MenuRow
      even
      to={settingsAddress(group.id)}
      icon={group.icon}
      line={isSaved(group) ? group.summary(config, t) : undefined}
      swatch={isSaved(group) && 'swatch' in group ? group.swatch(config) : undefined}
      tag={isSaved(group) && unsaved ? <Tag>{t('settings.unsaved')}</Tag> : undefined}
    >
      {t(`settings.group.${group.id}.name`)}
    </MenuRow>
  );
}

/** Settings' landing, by how many sections are open for the person (`openGroups`): none, the title alone; two to four, one plain group of rows with no label; five or more, the four groups under their labels (a group with nothing open left out). The rows are plain at every width, two to a line from 768. (One open section is not drawn here: `SettingsPage` takes the person to it.) */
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
  /** The sections its root may set: one set false is not drawn. None draws every section. */
  shown?: SettingsShown;
}) {
  const { t } = useTranslation();
  const more = useMoreWay();
  const open = openGroups(shown, user);
  const rows = (groups: readonly SettingsGroup[]) => (
    <MenuGroup framed={false} columns={2}>
      {groups.map((group) => (
        <GroupRow
          key={group.id}
          group={group}
          config={config}
          unsaved={unsaved.includes(group.id)}
        />
      ))}
    </MenuGroup>
  );
  return (
    <Stack gap="xl">
      <PageHeader title={t('settings.title')} level="list" phoneBack={more} />
      {open.length >= FEW_OPEN + 1
        ? SECTIONS.map(({ section, word }) => {
            const groups = open.filter((group) => group.section === section);
            return (
              groups.length > 0 && (
                <Stack key={section} gap="sm" component="section">
                  <GroupHeading>{t(word)}</GroupHeading>
                  {rows(groups)}
                </Stack>
              )
            );
          })
        : open.length > 0 && rows(open)}
    </Stack>
  );
}
