import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { UNSAFE_LocationContext } from 'react-router';
import { type MenuPage, PAGES } from '../nav';
import { OPERATOR_PAGES } from '../operatorNav';
import { BAR_PAGES, FrameContext } from './Shell';

/** The way back to More from a page More's row opened (`to`: the More page's address; `label` and `words`: its name), as a phone's title row draws it before the page's own title. */
export type MoreWay = { to: string; label: string; words: string };

/** Where the More page is: the operator's own under `/operator`, the client's otherwise. */
const moreAddress = (pathname: string) =>
  pathname.startsWith('/operator/') ? '/operator/more' : '/more';

/** Tells a page that a row of the More page opened it: the page's address is one of the pages the bar leaves out (the frame's `pages` past `BAR_PAGES`) or one of the person's own links, exactly (a sub-page of one has its own way back). Returns the way back to More for such a page, and nothing for any other, and for a page drawn outside the frame (the gallery's). It reads where the app is from the router, so it holds no state of its own. */
export function useMoreWay(): MoreWay | undefined {
  const frame = useContext(FrameContext);
  const location = useContext(UNSAFE_LocationContext)?.location;
  const { t } = useTranslation();
  if (!frame || !location) return undefined;
  const path = location.pathname.replace(/\/$/, '');
  const held = [
    ...frame.pages.slice(BAR_PAGES).map((page) => page.path),
    ...frame.links.map((link) => link.to),
  ];
  if (!held.includes(path)) return undefined;
  return { to: moreAddress(path), label: t('nav.more'), words: t('nav.more') };
}

/** The name of the menu page an address leads back to (its words in the person's language), for a phone's way back to draw beside its chevron: a list's name instead of the long "back to the list" words. A query after the address is left out. None where no page of either menu is at that address (a company's own page draws the company's name already). */
export function useParentName(href: string): string | undefined {
  const { t } = useTranslation();
  const path = href.split('?')[0];
  const page = [...PAGES, ...OPERATOR_PAGES].find((each: MenuPage) => each.path === path);
  return page && t(page.label);
}
