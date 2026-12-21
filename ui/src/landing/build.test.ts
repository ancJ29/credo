import { LANGUAGES } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { landingFiles } from './build';
import { LANDING_PAGES } from './pages';
import { type PictureSet, pictureFilesOf } from './pictures';
import { type FontFace } from './style';

const PICTURES: PictureSet = Object.fromEntries(
  pictureFilesOf(LANDING_PAGES).map((file) => [
    file,
    { url: `/assets/${file}-h1.webp`, width: 600, height: 1300 },
  ]),
);

const FACES: FontFace[] = [
  { weight: 400, file: 'a.woff2', range: 'U+0000-00FF', url: '/assets/a-1.woff2' },
];

describe('the landing’s files', () => {
  it('are each page in each language, and the list of their slugs', () => {
    const files = landingFiles(FACES, PICTURES);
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

  it('name each language’s pictures in its page, and stop at a picture the build lacks', () => {
    const files = landingFiles(FACES, PICTURES);
    for (const language of LANGUAGES) {
      for (const name of ['home', 'order', 'given', 'collect', 'proof']) {
        expect(files[`landing/index.${language}.html`]).toContain(
          `/assets/${name}.${language}.webp-h1.webp`,
        );
      }
    }
    const { 'order.vi.webp': _gone, ...lacking } = PICTURES;
    expect(() => landingFiles(FACES, lacking)).toThrow('no "order.vi.webp"');
  });

  it('hold each page under 20 KB with the real stylesheet’s own faces', () => {
    const files = landingFiles(
      [...FACES, { weight: 600, file: 'b.woff2', range: 'U+0000-00FF', url: '/assets/b-2.woff2' }],
      PICTURES,
    );
    for (const [path, text] of Object.entries(files)) {
      expect(text.length, path).toBeLessThan(20 * 1024);
    }
  });

  it('grow by a page: a slug, its two languages, and its place in the list', () => {
    const first = LANDING_PAGES[0];
    const files = landingFiles(FACES, PICTURES, [first, { ...first, slug: 'prices' }]);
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
    expect(() => landingFiles(FACES, PICTURES, [first, { ...first, slug: 'Bad Slug' }])).toThrow(
      '"Bad Slug"',
    );
    expect(() => landingFiles(FACES, PICTURES, [first, { ...first, slug: 'assets' }])).toThrow(
      '"assets"',
    );
    expect(() => landingFiles(FACES, PICTURES, [{ ...first, slug: 'prices' }])).toThrow(
      'first landing page',
    );
  });
});
