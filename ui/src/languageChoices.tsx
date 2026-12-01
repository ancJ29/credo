import type { Language } from '@credo/shared';
import { LanguageFlag } from './components/atoms/LanguageFlag';
import { LANGUAGE_NAMES } from './i18n';

/** The languages a company offers as the choices of its pickers: each one's key, its own name and its flag. The header's menu, the More page's sheet and the gallery's sample all draw from these, so the items are built once. */
export const languageChoices = (languages: readonly Language[]) =>
  languages.map((language) => ({
    value: language,
    label: LANGUAGE_NAMES[language],
    lead: <LanguageFlag language={language} name={LANGUAGE_NAMES[language]} />,
  }));
