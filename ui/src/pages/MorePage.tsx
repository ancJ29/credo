import { Stack } from '@mantine/core';
import { IconExternalLink, IconLogout, IconUserCircle } from '@tabler/icons-react';
import { useContext, useState } from 'react';
import { Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Language } from '@credo/shared';
import { LANGUAGE_NAMES } from '../i18n';
import { languageChoices } from '../languageChoices';
import { MenuRow } from '../components/atoms/MenuRow';
import { LanguageRow } from '../components/molecules/LanguageRow';
import { MenuGroup } from '../components/atoms/MenuGroup';
import { PickerSheet } from '../components/organisms/PickerSheet';
import { PageHeader } from '../components/organisms/PageHeader';
import { barOf, FrameContext } from '../frame/Shell';
import { WIDE_QUERY, WIDTHS } from '../design-system/tokens';
import { keepTextSize, useKeptTextSize } from '../textScale';
import { asTextSize, textSizeChoices } from '../textSize';
import { usePhone } from '../usePhone';
import { useMatches } from '../useMatches';
import { FrameVersion } from '../parts/FrameVersion';
import { TextSizeChoice } from '../components/atoms/TextSizeChoice';

/** The phone's and the tablet's More: the pages its bar leaves out, then the person's own links and sign-out, the groups plain rows between hairlines, never framed. Drawn
 * inside the frame, which knows them. A PC has no More (its side menu, its language menu and its user's menu hold all of it):
 * there its address opens `home`, the person's first page. */
export function MorePage({ home }: { home: string }) {
  const { t, i18n } = useTranslation();
  const frame = useContext(FrameContext);
  const [choosing, setChoosing] = useState(false);
  // The window More is drawn in decides (a frame is another window than the page's): known once the root is there, before the first paint.
  const [node, watch] = useState<HTMLDivElement | null>(null);
  const pc = useMatches(node, WIDE_QUERY);
  // The text size is a phone's alone, kept once for the device: the user menu's row and this one show the same choice.
  const phone = usePhone();
  const textSize = useKeptTextSize();
  if (!frame) throw new Error('MorePage is drawn inside the frame');
  const { pages, links, top = [], languages, onLanguage, onSignOut, build } = frame;
  const others = pages.slice(barOf(pages).length);

  return (
    <Stack ref={watch} gap="md" maw={WIDTHS.column}>
      {pc ? (
        <Navigate to={home} replace />
      ) : (
        <>
          <PageHeader title={t('nav.more')} level="list" />
          <Stack gap="md">
            {top.length + others.length > 0 && (
              <MenuGroup framed={false}>
                {top.map((link) => (
                  <MenuRow key={link.to} icon={link.icon ?? IconUserCircle} to={link.to}>
                    {link.label}
                  </MenuRow>
                ))}
                {others.map(({ id, path, label, icon: Icon }) => (
                  <MenuRow key={id} icon={Icon} to={path}>
                    {t(label)}
                  </MenuRow>
                ))}
              </MenuGroup>
            )}
            {/* A group with no row would be two lines around nothing; the language's row is a phone's alone. */}
            {(phone || links.length > 0) && (
              <MenuGroup framed={false}>
                {languages.length > 1 && (
                  <LanguageRow
                    label={t('user.language')}
                    current={i18n.language as Language}
                    name={LANGUAGE_NAMES[i18n.language as Language]}
                    onOpen={() => setChoosing(true)}
                  />
                )}
                {phone && (
                  <TextSizeChoice
                    label={t('user.textSize')}
                    value={textSize}
                    data={textSizeChoices({
                      normal: t('user.textSizes.normal'),
                      large: t('user.textSizes.large'),
                      larger: t('user.textSizes.larger'),
                    })}
                    onChange={(value) => keepTextSize(asTextSize(value))}
                  />
                )}
                {links.map((link) => (
                  <MenuRow
                    key={link.to ?? link.href}
                    icon={link.icon ?? (link.to === undefined ? IconExternalLink : IconUserCircle)}
                    to={link.to}
                    outside={link.href}
                  >
                    {link.label}
                  </MenuRow>
                ))}
              </MenuGroup>
            )}
            <MenuGroup framed={false}>
              <MenuRow icon={IconLogout} onClick={onSignOut}>
                {t('user.signOut')}
              </MenuRow>
            </MenuGroup>
            {build !== undefined && <FrameVersion build={build} />}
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
