import { type Language, LANGUAGES } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import type { GroupPageProps } from '../groupPage';
import { LANGUAGE_NAMES } from '../i18n';
import { TickList } from '../components/atoms/TickList';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { WIDTHS } from '../design-system/tokens';
import classes from './settings.module.css';
import { PickBox } from './PickBox';

/** The languages in use, the default one ticked and greyed (it cannot be turned off), and the default among those in use. */
export function LanguagesPage({ draft, change }: GroupPageProps) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg" className={classes.sections}>
      <SettingsSection
        title={t('settings.languages')}
        split
        fold={{ line: draft.languages.map((language) => LANGUAGE_NAMES[language]).join(', ') }}
      >
        <TickList
          items={LANGUAGES.map((language) => ({
            key: language,
            label: LANGUAGE_NAMES[language],
            ticked: draft.languages.includes(language),
            disabled: language === draft.defaultLanguage,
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
      <SettingsSection
        split
        title={t('settings.defaultLanguage')}
        fold={{ line: LANGUAGE_NAMES[draft.defaultLanguage] }}
      >
        <PickBox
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
