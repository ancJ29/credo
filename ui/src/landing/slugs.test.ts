import { clientLinkPath, LOCAL_PASSKEY_PATH } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { GALLERY_PATH, OPERATOR_PATH, SIGN_UP_PATH } from '../App';
import { CLIENT_ROUTES } from '../nav';
import { LANDING_PAGES } from './pages';
import { checkSlugs, KEPT_SLUGS, slugRefusal } from './slugs';

/** The first segment of a path, its query left off: `/orders/new?x` is `orders`. */
const firstSegment = (path: string) => path.split('?')[0].split('/')[1];

describe('a landing slug', () => {
  it('is lowercase letters and digits with single hyphens between them', () => {
    for (const slug of ['prices', 'for-dealers', 'a1', '2026', 'a-b-c']) {
      expect(slugRefusal(slug), slug).toBeNull();
    }
    for (const slug of [
      '',
      'Prices',
      'for_dealers',
      '-a',
      'a-',
      'a--b',
      'a b',
      'a/b',
      'giá',
      'a.b',
    ]) {
      expect(slugRefusal(slug), slug).toContain(`"${slug}" is outside the form`);
    }
  });

  it('is none of the words kept back', () => {
    for (const word of [
      'api',
      'assets',
      'landing',
      'en',
      'vi',
      'purchases',
      'stock',
      'payments',
      'expenses',
      'timesheets',
    ]) {
      expect(KEPT_SLUGS).toContain(word);
      expect(slugRefusal(word), word).toBe(`the landing slug "${word}" is a word kept back`);
    }
    expect(slugRefusal('index')).toContain('kept back');
  });
});

describe('the slugs of the pages', () => {
  it('pass where the first is empty, the rest are good and none is written twice', () => {
    expect(() => checkSlugs([''])).not.toThrow();
    expect(() => checkSlugs(['', 'prices', 'for-dealers'])).not.toThrow();
  });

  it('refuse a first page that has a slug, or none, by name', () => {
    expect(() => checkSlugs(['prices'])).toThrow('the first landing page has the slug ""');
    expect(() => checkSlugs([])).toThrow('the first landing page has the slug ""');
  });

  it('refuse a bad slug and a kept one, by name, and a slug written twice', () => {
    expect(() => checkSlugs(['', 'Bad Slug'])).toThrow('"Bad Slug" is outside the form');
    expect(() => checkSlugs(['', 'api'])).toThrow('"api" is a word kept back');
    expect(() => checkSlugs(['', 'prices', 'prices'])).toThrow('"prices" is written twice');
  });

  it('are the entries’ own, which pass', () => {
    expect(() => checkSlugs(LANDING_PAGES.map((page) => page.slug))).not.toThrow();
  });
});

describe('the landing’s slugs and the app’s routes', () => {
  /** The first segment of every path the app routes: its client routes, the operator’s, the sign-up’s, the gallery’s, the sign-in link’s and the local passkey’s. */
  const ROUTED = [
    ...CLIENT_ROUTES.map((route) => firstSegment(route.path)),
    firstSegment(OPERATOR_PATH),
    firstSegment(SIGN_UP_PATH),
    firstSegment(GALLERY_PATH),
    firstSegment(clientLinkPath('acme')),
    firstSegment(LOCAL_PASSKEY_PATH),
  ];

  it('are never the first segment of a path the app routes', () => {
    // A reading that found too few paths would quiet the check below.
    expect(ROUTED).toEqual(
      expect.arrayContaining(['orders', 'operator', 'sign-up', 'login', 'local']),
    );
    expect(ROUTED.every((segment) => segment !== undefined && segment !== '')).toBe(true);
    const slugs = LANDING_PAGES.map((page) => page.slug).filter((slug) => slug !== '');
    expect(slugs.filter((slug) => ROUTED.includes(slug))).toEqual([]);
  });
});
