import type { SettingsShown } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { GroupColumns } from '../components/atoms/GroupColumns';
import { MenuGroup } from '../components/atoms/MenuGroup';
import { MenuRow } from '../components/atoms/MenuRow';
import { GROUPS, SECTIONS } from '../settingsGroups';
import { GroupHeading } from './SettingsLanding';

/** The eleven sections the company's root may set, each a tick row, in the four groups and the places the company's page draws them (two to a line where the page is wide, one column at most `WIDTHS.column` wide otherwise). The ticks are the caller's. */
export function ShownTicks({
  ticks,
  onTick,
}: {
  ticks: SettingsShown;
  onTick: (key: keyof SettingsShown, on: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <GroupColumns>
      {SECTIONS.map(({ section, word }) => (
        <Stack key={section} gap="xs" component="section">
          <GroupHeading>{t(word)}</GroupHeading>
          <MenuGroup framed={false}>
            {GROUPS.filter((group) => group.section === section).map((group) => (
              <MenuRow
                key={group.id}
                even
                icon={group.icon}
                tick={{ on: ticks[group.id], onChange: (on) => onTick(group.id, on) }}
              >
                {t(`settings.group.${group.id}.name`)}
              </MenuRow>
            ))}
          </MenuGroup>
        </Stack>
      ))}
    </GroupColumns>
  );
}
