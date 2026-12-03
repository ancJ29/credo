import { type Language, LANGUAGES } from '@credo/shared';
import { Checkbox, Select, Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { GroupPageProps } from '../groupPage';
import { LANGUAGE_NAMES } from '../i18n';
import { SettingsSection } from '../components/atoms/SettingsSection';
import classes from './settings.module.css';

/** The languages in use, each with its line (the default one cannot be turned off, and says why), and the default among those in use. */
export function LanguagesPage({ draft, change }: GroupPageProps) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg" className={classes.sections}>
      <SettingsSection title={t('settings.languages')} split>
        <Checkbox.Group
          value={draft.languages}
          onChange={(languages) =>
            change({ languages: LANGUAGES.filter((language) => languages.includes(language)) })
          }
        >
          <Stack gap="sm">
            {LANGUAGES.map((language) => (
              <Checkbox
                key={language}
                value={language}
                label={LANGUAGE_NAMES[language]}
                disabled={language === draft.defaultLanguage}
                description={t(
                  language === draft.defaultLanguage
                    ? 'settings.languageDefaultLine'
                    : 'settings.languageLine',
                )}
              />
            ))}
          </Stack>
        </Checkbox.Group>
      </SettingsSection>
      <SettingsSection
        split
        title={t('settings.defaultLanguage')}
        line={t('settings.defaultLanguageHint')}
      >
        <Select
          aria-label={t('settings.defaultLanguage')}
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
