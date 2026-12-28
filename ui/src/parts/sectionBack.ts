import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import type { WayBack } from '../components/organisms/PageHeader';
import { FrameContext } from '../frame/Shell';
import { PHONE_QUERY } from '../design-system/tokens';
import { settingsAddress } from '../settingsAddress';
import { useMatches } from '../useMatches';

/** Whether the person has one section of Settings open, and so no landing to go back to: set by the company's `SettingsPage`, left false by the console and the gallery, whose heads draw as ever. */
export const OnlySection = createContext(false);

/** The way back every section page's head draws: to the landing (Settings), where the person has more than one section open or none sets it; with one section open none from 768 (the side menu's lit Settings is the page) and, on a phone in the frame, More (`Khác`), where the page's row of the menu is. */
export function useSectionBack(): WayBack | undefined {
  const { t } = useTranslation();
  const only = useContext(OnlySection);
  const frame = useContext(FrameContext);
  const phone = useMatches(null, PHONE_QUERY);
  if (!only) return { href: settingsAddress(), children: t('settings.title') };
  return phone && frame ? { href: frame.morePath, children: t('nav.more') } : undefined;
}
