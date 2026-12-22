import { type Language, LANGUAGES } from '@credo/shared';
import { Select, Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { GroupPageProps } from '../groupPage';
import { LANGUAGE_NAMES } from '../i18n';
import { TickList } from '../components/atoms/TickList';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { WIDTHS } from '../design-system/tokens';
import classes from './settings.module.css';

/** The languages in use, each with its line (the default one cannot be turned off, and says why), and the default among those in use. */
export function LanguagesPage({ draft, change }: GroupPageProps) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg" className={classes.sections}>
      <SettingsSection title={t('settings.languages')} split>
        <TickList
          items={LANGUAGES.map((language) => ({
            key: language,
            label: LANGUAGE_NAMES[language],
            ticked: draft.languages.includes(language),
            disabled: language === draft.defaultLanguage,
            description:
              language === draft.defaultLanguage ? t('settings.languageDefaultLine') : undefined,
          }))}
          onChange={(key, ticked) =>
            change({
              languages: LANGUAGES.filter((language) =>
                language === key ? ticked : draft.languages.includes(language),
              ),
            })
          }
        />
      </SettingsSection>
      <SettingsSection split title={t('settings.defaultLanguage')}>
        <Select
          aria-label={t('settings.defaultLanguage')}
          maw={WIDTHS.field}
          value={draft.defaultLanguage}
          data={draft.languages.map((language) => ({
            value: language,
            label: LANGUAGE_NAMES[language],
          }))}
          onChange={(value) => change({ defaultLanguage: value as Language })}
        />
      </SettingsSection>
    </Stack>
  );
}
