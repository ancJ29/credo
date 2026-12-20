import { LANGUAGES } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { landingFiles } from './build';
import { LANDING_PAGES } from './pages';
import { type FontFace } from './style';

const FACES: FontFace[] = [
  { weight: 400, file: 'a.woff2', range: 'U+0000-00FF', url: '/assets/a-1.woff2' },
];

describe('the landing’s files', () => {
  it('are each page in each language, and the list of their slugs', () => {
    const files = landingFiles(FACES);
    expect(Object.keys(files).sort()).toEqual([
      'landing/index.en.html',
      'landing/index.vi.html',
      'landing/pages.json',
    ]);
    expect(JSON.parse(files['landing/pages.json'])).toEqual(LANDING_PAGES.map((page) => page.slug));
    for (const language of LANGUAGES) {
      const html = files[`landing/index.${language}.html`];
      expect(html.startsWith('<!doctype html>')).toBe(true);
      expect(html).toContain(`<html lang="${language}">`);
      expect(html).toContain('/assets/a-1.woff2');
    }
    expect(files['landing/index.vi.html']).not.toBe(files['landing/index.en.html']);
  });

  it('hold each page under 20 KB with the real stylesheet’s own faces', () => {
    const files = landingFiles([
      ...FACES,
      { weight: 600, file: 'b.woff2', range: 'U+0000-00FF', url: '/assets/b-2.woff2' },
    ]);
    for (const [path, text] of Object.entries(files)) {
      expect(text.length, path).toBeLessThan(20 * 1024);
    }
  });

  it('grow by a page: a slug, its two languages, and its place in the list', () => {
    const first = LANDING_PAGES[0];
    const files = landingFiles(FACES, [first, { ...first, slug: 'prices' }]);
    expect(Object.keys(files).sort()).toEqual([
      'landing/index.en.html',
      'landing/index.vi.html',
      'landing/pages.json',
      'landing/prices.en.html',
      'landing/prices.vi.html',
    ]);
    expect(JSON.parse(files['landing/pages.json'])).toEqual(['', 'prices']);
  });

  it('stop the build at a slug outside the form or kept back, naming it, and at a first page with a slug', () => {
    const first = LANDING_PAGES[0];
    expect(() => landingFiles(FACES, [first, { ...first, slug: 'Bad Slug' }])).toThrow(
      '"Bad Slug"',
    );
    expect(() => landingFiles(FACES, [first, { ...first, slug: 'assets' }])).toThrow('"assets"');
    expect(() => landingFiles(FACES, [{ ...first, slug: 'prices' }])).toThrow('first landing page');
  });
});
