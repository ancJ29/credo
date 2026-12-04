import { Paper, Stack } from '@mantine/core';
import { IconLogout, IconUserCircle } from '@tabler/icons-react';
import { useContext, useState } from 'react';
import { Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Language } from '@credo/shared';
import { LANGUAGE_NAMES } from '../i18n';
import { languageChoices } from '../languageChoices';
import { MenuRow } from '../components/atoms/MenuRow';
import { LanguageRow } from '../components/molecules/LanguageRow';
import { PickerSheet } from '../components/organisms/PickerSheet';
import { PageHeader } from '../components/organisms/PageHeader';
import { BAR_PAGES, FrameContext } from '../frame/Shell';
import { WIDE_QUERY } from '../design-system/tokens';
import { useMatches } from '../components/atoms/useMatches';

/** The phone's and the tablet's More: the pages its bar leaves out, then the person's own links and sign-out. Drawn
 * inside the frame, which knows them. A PC has no More (its side menu, its language menu and its user's menu hold all of it):
 * there its address opens `home`, the person's first page. */
export function MorePage({ home }: { home: string }) {
  const { t, i18n } = useTranslation();
  const frame = useContext(FrameContext);
  const [choosing, setChoosing] = useState(false);
  // The window More is drawn in decides (a frame is another window than the page's): known once the root is there, before the first paint.
  const [node, watch] = useState<HTMLDivElement | null>(null);
  const pc = useMatches(node, WIDE_QUERY);
  if (!frame) throw new Error('MorePage is drawn inside the frame');
  const { pages, links, languages, onLanguage, onSignOut } = frame;
  const others = pages.slice(BAR_PAGES);

  return (
    <Stack ref={watch} gap="md" maw={560}>
      {pc ? (
        <Navigate to={home} replace />
      ) : (
        <>
          <PageHeader title={t('nav.more')} />
          <Stack gap="md">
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
          </Stack>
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
        </>
      )}
    </Stack>
  );
}
