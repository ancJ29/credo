import type { SHOWN_GROUPS } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import type { Api } from '../../api';
import { rootTagged } from '../../companySections';
import { useLoad } from '../../page';

/**
 * The tag "Root" of an operator page's head: set where the company's root may set the section the page draws
 * (credo's operator ticks it) and not all eleven sections are set. Read on its own, under a key of its own, since the page's record is another;
 * a read that fails draws no tag. A phone draws none (the company page's row shows it).
 */
export function useRootTag(
  api: Api,
  code: string,
  section: (typeof SHOWN_GROUPS)[number],
  onSignedOut: () => void,
): string | undefined {
  const { t } = useTranslation();
  const loaded = useLoad(['client-root-tag', code], () => api.getSettingsShown(code), {
    onSignedOut,
  });
  return loaded.data && rootTagged(loaded.data.shown, section) ? t('settings.rootTag') : undefined;
}
