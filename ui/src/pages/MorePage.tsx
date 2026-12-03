import { Paper, SimpleGrid, Stack, UnstyledButton } from '@mantine/core';
import { IconChevronRight, IconLogout, IconUserCircle } from '@tabler/icons-react';
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Language } from '@credo/shared';
import { Link } from 'react-router';
import { ICON_SIZES } from '../design-system/tokens';
import classes from '../frame/frame.module.css';
import { LANGUAGE_NAMES } from '../i18n';
import { languageChoices } from '../languageChoices';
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
              <UnstyledButton key={id} component={Link} to={path} className={classes.moreRow}>
                <Icon size={ICON_SIZES.button} stroke={1.6} />
                <span>{t(label)}</span>
                <IconChevronRight size={ICON_SIZES.field} className={classes.go} />
              </UnstyledButton>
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
            <UnstyledButton key={to} component={Link} to={to} className={classes.moreRow}>
              <Icon size={ICON_SIZES.button} stroke={1.6} aria-hidden />
              <span>{label}</span>
              <IconChevronRight size={ICON_SIZES.field} className={classes.go} />
            </UnstyledButton>
          ))}
        </Paper>
        <Paper withBorder>
          <UnstyledButton className={classes.moreRow} onClick={onSignOut}>
            <IconLogout size={ICON_SIZES.button} stroke={1.6} aria-hidden />
            <span>{t('user.signOut')}</span>
          </UnstyledButton>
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
