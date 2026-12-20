import { LANDING_PAGES_FILE, LANGUAGES, landingFile } from '@credo/shared';
import { DICTIONARIES } from '../i18n';
import { landingPageHtml } from './page';
import { LANDING_PAGES, type LandingPage } from './pages';
import { checkSlugs } from './slugs';
import { type FontFace, landingStyle } from './style';

/**
 * Every file the landing adds to the build, by its path under the build's folder: each page in each
 * language, and the list of their slugs, which the local front reads. A slug that is outside the form
 * or kept back stops the build, naming it.
 */
export function landingFiles(
  faces: readonly FontFace[],
  pages: readonly LandingPage[] = LANDING_PAGES,
): Record<string, string> {
  const slugs = pages.map((page) => page.slug);
  checkSlugs(slugs);
  const style = landingStyle(faces);
  const files: Record<string, string> = { [LANDING_PAGES_FILE]: JSON.stringify(slugs) };
  for (const page of pages) {
    for (const language of LANGUAGES) {
      files[landingFile(language, page.slug)] = landingPageHtml(
        page,
        language,
        DICTIONARIES[language],
        style,
      );
    }
  }
  return files;
}
