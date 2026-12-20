/** The form of a slug: lowercase letters and digits, single hyphens between them. */
const FORM = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The words no page takes for its slug: the wire's prefix, the build's own folders, the two languages'
 * tags, the file that is the first page's name, and the kinds of record to come (`code.md`'s C31).
 * A path the app routes is refused beside this, by `slugs.test.ts`, since the routes are the UI's own.
 */
export const KEPT_SLUGS: readonly string[] = [
  'api',
  'assets',
  'landing',
  'index',
  'en',
  'vi',
  'purchases',
  'stock',
  'payments',
  'expenses',
  'timesheets',
];

/** Why a slug is refused, in words that name it, or `null` where it is a good one. */
export function slugRefusal(slug: string): string | null {
  if (!FORM.test(slug)) {
    return `the landing slug "${slug}" is outside the form (lowercase letters and digits, single hyphens)`;
  }
  return KEPT_SLUGS.includes(slug) ? `the landing slug "${slug}" is a word kept back` : null;
}

/** The slugs of the pages in order, or an error that names the first fault: the first page's is `''`,
 * every other is a good one, and none is written twice. */
export function checkSlugs(slugs: readonly string[]): void {
  if (slugs[0] !== '') throw new Error('the first landing page has the slug ""');
  slugs.forEach((slug, at) => {
    const refusal = at === 0 ? null : slugRefusal(slug);
    if (refusal !== null) throw new Error(refusal);
    if (slugs.indexOf(slug) !== at) throw new Error(`the landing slug "${slug}" is written twice`);
  });
}
