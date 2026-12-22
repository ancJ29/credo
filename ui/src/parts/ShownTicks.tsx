import type { SettingsShown } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { MenuGroup } from '../components/atoms/MenuGroup';
import { MenuRow } from '../components/atoms/MenuRow';
import { WIDTHS } from '../design-system/tokens';
import { GROUPS, SECTIONS } from '../settingsGroups';
import { GroupHeading } from './SettingsLanding';

/** The ten sections the company's root may set, each a tick row, in the four groups and the places the company's page draws them (one column at most `WIDTHS.column` wide). The ticks are the caller's. */
export function ShownTicks({
  ticks,
  onTick,
}: {
  ticks: SettingsShown;
  onTick: (key: keyof SettingsShown, on: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="xl" maw={WIDTHS.column}>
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
    </Stack>
  );
}
