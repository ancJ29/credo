import { CREDO_COLOUR, LANGUAGES, type Language, landingPath } from '@credo/shared';
import { CREDO_DRAWN } from '../brand';
import { type Dictionary } from '../i18n/en';
import { type PictureSet } from './pictures';
import { LANGUAGE_NAMES } from '../i18n';
import { type LandingPage } from './pages';
import {
  escaped,
  renderSections,
  SIGN_IN_HREF,
  SIGN_UP_HREF,
  word,
  type Context,
} from './sections';

/** The `og:locale` of each language. */
const LOCALES: Record<Language, string> = { vi: 'vi_VN', en: 'en_US' };

/** The size the mark is drawn at, in px. */
const MARK = 32;

/** The mark and the name, one link to the page's own address. */
const brand = (home: string, name: string) =>
  `<a class="brand" href="${home}"><img src="${CREDO_DRAWN.logo}" alt="" width="${MARK}" height="${MARK}"><span>${escaped(name)}</span></a>`;

/**
 * One page of the landing in one language, whole: its head, its sticky header, its sections and its
 * footer. Plain HTML with no script; the words are the page's group of the dictionary, each escaped,
 * and the style is the one `style.ts` wrote.
 */
export function landingPageHtml(
  page: LandingPage,
  language: Language,
  dictionary: Dictionary,
  style: string,
  pictures: PictureSet,
): string {
  const context: Context = { language, pictures, words: dictionary.landing[page.id], dictionary };
  const other = LANGUAGES.find((candidate) => candidate !== language) as Language;
  const here = landingPath(language, page.slug);
  const title = word(context, page.title);
  const description = word(context, page.description);
  const switcher = `<a class="other" href="${landingPath(other, page.slug)}" lang="${other}" hreflang="${other}">${escaped(LANGUAGE_NAMES[other])}</a>`;
  const signIn = `<a class="sign-in" href="${SIGN_IN_HREF}">${word(context, page.signIn)}</a>`;
  return [
    '<!doctype html>',
    `<html lang="${language}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:locale" content="${LOCALES[language]}">`,
    `<meta name="theme-color" content="${CREDO_COLOUR}">`,
    `<link rel="icon" type="image/svg+xml" href="${CREDO_DRAWN.logo}">`,
    `<style>${style}</style>`,
    '</head>',
    '<body>',
    `<header class="top"><div class="wrap">${brand(here, dictionary.app.name)}<nav>${signIn}${switcher}<a class="button" href="${SIGN_UP_HREF}">${word(context, page.signUp)}</a></nav></div></header>`,
    '<main>',
    renderSections(page.sections, context),
    '</main>',
    `<footer><div class="wrap">${brand(here, dictionary.app.name)}<nav>${signIn}${switcher}</nav></div></footer>`,
    '</body>',
    '</html>',
  ].join('\n');
}
