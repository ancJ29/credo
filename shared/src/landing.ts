import { type Language } from './config';

/** The first labels of a host that is the landing's: `app.<env>.cr3do.dev` and `www.<env>.cr3do.dev` in an
 * environment, `app.localhost:<port>` and `www.localhost:<port>` on a Mac; `www` is `app`'s twin, the same pages.
 * The CloudFront function of `ops/env.yml` is this rule's twin on the CDN; it can import nothing, so its
 * note in `ops/README.md` ("UiRewrite") names this constant. */
export const LANDING_LABELS: readonly string[] = ['app', 'www'];

/** The folder of the build that holds the landing's pages, and the file that lists their slugs. */
export const LANDING_DIR = 'landing';
export const LANDING_PAGES_FILE = `${LANDING_DIR}/pages.json`;

/** The path a page is sent from in the build: the first page's slug is `''`, which is `index`. */
export const landingFile = (language: Language, slug: string): string =>
  `${LANDING_DIR}/${slug === '' ? 'index' : slug}.${language}.html`;

/** The path a page is read at: `/` and `/<slug>` in Vietnamese, `/en` and `/en/<slug>` in English;
 * the inverse of `landingTarget`'s reading. */
export const landingPath = (language: Language, slug: string): string => {
  if (language === 'vi') return `/${slug}`;
  return slug === '' ? '/en' : `/en/${slug}`;
};

/** Whether a host (`Host`'s value, port and all) is the landing's: its first label is one of
 * `LANDING_LABELS` and it has a second one, so `app` alone is a machine's own name, not the landing's. */
export const isLandingHost = (host: string | undefined): boolean => {
  const [name = ''] = (host ?? '').toLowerCase().split(':');
  return LANDING_LABELS.some((label) => name.startsWith(`${label}.`));
};

/**
 * The file of the build a request on the landing's host is answered with, or `null` where the app
 * answers: `/` is the first page in Vietnamese, `/en` and `/en/` in English, `/<slug>` and
 * `/en/<slug>` the page of a slug `slugs` lists. Every other host, and every other path, is the app's.
 */
export const landingTarget = (
  host: string | undefined,
  pathname: string,
  slugs: readonly string[],
): string | null => {
  if (!isLandingHost(host)) return null;
  if (pathname === '/') return landingFile('vi', '');
  if (pathname === '/en' || pathname === '/en/') return landingFile('en', '');
  const english = pathname.startsWith('/en/');
  const slug = pathname.slice(english ? '/en/'.length : '/'.length);
  return slug !== '' && slugs.includes(slug) ? landingFile(english ? 'en' : 'vi', slug) : null;
};
