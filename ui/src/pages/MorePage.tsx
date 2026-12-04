import { Paper, SimpleGrid, Stack } from '@mantine/core';
import { IconLogout, IconUserCircle } from '@tabler/icons-react';
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Language } from '@credo/shared';
import { LANGUAGE_NAMES } from '../i18n';
import { languageChoices } from '../languageChoices';
import { MenuRow } from '../components/atoms/MenuRow';
import { LanguageRow } from '../components/molecules/LanguageRow';
import { PickerSheet } from '../components/organisms/PickerSheet';
import { PageHeader } from '../components/organisms/PageHeader';
import { BAR_PAGES, FrameContext } from '../frame/Shell';

/** The phone's More: the pages its bar leaves out, then the person's own links and sign-out. Drawn
 * inside the frame, which knows them. */
export function MorePage() {
  const { t, i18n } = useTranslation();
  const frame = useContext(FrameContext);
  const [choosing, setChoosing] = useState(false);
  if (!frame) throw new Error('MorePage is drawn inside the frame');
  const { pages, links, languages, onLanguage, onSignOut } = frame;
  const others = pages.slice(BAR_PAGES);

  return (
    <Stack gap="md" maw={{ base: 560, lg: 'none' }}>
      <PageHeader title={t('nav.more')} />
      {/* A PC sets its groups of links side by side, three to a row; a tablet and a phone, one column. */}
      <SimpleGrid cols={{ base: 1, lg: 3 }} spacing="md" style={{ alignItems: 'start' }}>
        {others.length > 0 && (
          <Paper withBorder>
            {others.map(({ id, path, label, icon: Icon }) => (
              <MenuRow key={id} icon={Icon} to={path}>
                {t(label)}
              </MenuRow>
            ))}
          </Paper>
        )}
        <Paper withBorder>
          {languages.length > 1 && (
            <LanguageRow
              label={t('user.language')}
              current={i18n.language as Language}
              name={LANGUAGE_NAMES[i18n.language as Language]}
              onOpen={() => setChoosing(true)}
            />
          )}
          {links.map(({ to, label, icon: Icon = IconUserCircle }) => (
            <MenuRow key={to} icon={Icon} to={to}>
              {label}
            </MenuRow>
          ))}
        </Paper>
        <Paper withBorder>
          <MenuRow icon={IconLogout} onClick={onSignOut}>
            {t('user.signOut')}
          </MenuRow>
        </Paper>
      </SimpleGrid>
      <PickerSheet
        opened={choosing}
        onClose={() => setChoosing(false)}
        title={t('user.language')}
        choices={languageChoices(languages)}
        chosen={i18n.language}
        onPick={(value) => {
          onLanguage(value as Language);
          setChoosing(false);
        }}
      />
    </Stack>
  );
}
