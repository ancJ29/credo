import type { SettingsShown, TenantConfig, UserView } from '@credo/shared';
import { Box, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { GroupColumns } from '../components/atoms/GroupColumns';
import { MenuGroup } from '../components/atoms/MenuGroup';
import { MenuRow } from '../components/atoms/MenuRow';
import { Tag } from '../components/atoms/Tag';
import { PageHeader } from '../components/organisms/PageHeader';
import { useMoreWay } from '../frame/moreWay';
import { TYPE, WIDTHS } from '../design-system/tokens';
import { type GroupId, isSaved, openGroups, SECTIONS, type SettingsGroup } from '../settingsGroups';
import { settingsAddress } from '../settingsAddress';

/** Up to this many open sections are one plain group; more are the four groups. */
const FEW_OPEN = 4;

/** A group's heading: a heading of level `order` (3, or 4 under a block's own level-3 head) in small grey capitals, as a list's group has it, at every width. */
export function GroupHeading({ children, order = 3 }: { children: string; order?: 3 | 4 }) {
  return (
    <Text component={order === 3 ? 'h3' : 'h4'} {...TYPE.groupLabel}>
      {children}
    </Text>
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
      tag={
        isSaved(group) && unsaved ? <Tag meaning="warning">{t('settings.unsaved')}</Tag> : undefined
      }
    >
      {t(`settings.group.${group.id}.name`)}
    </MenuRow>
  );
}

/** Settings' landing, by how many sections are open for the person (`openGroups`): none, the title alone; two to four, one plain group of rows with no label; five or more, the four groups under their labels (a group with nothing open left out). The rows are plain at every width, one column at most `WIDTHS.column` wide, a hairline under each; the four groups two to a line where the page is wide. (One open section is not drawn here: `SettingsPage` takes the person to it.) */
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
    <MenuGroup framed={false}>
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
      {open.length >= FEW_OPEN + 1 ? (
        <GroupColumns>
          {SECTIONS.map(({ section, word }) => {
            const groups = open.filter((group) => group.section === section);
            return (
              groups.length > 0 && (
                <Stack key={section} gap="xs" component="section">
                  <GroupHeading>{t(word)}</GroupHeading>
                  {rows(groups)}
                </Stack>
              )
            );
          })}
        </GroupColumns>
      ) : (
        open.length > 0 && <Box maw={WIDTHS.column}>{rows(open)}</Box>
      )}
    </Stack>
  );
}
