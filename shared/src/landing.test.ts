import { describe, expect, it } from 'vitest';
import {
  isLandingHost,
  LANDING_LABELS,
  LANDING_PAGES_FILE,
  landingFile,
  landingPath,
  landingTarget,
} from './landing';

describe('the landing’s host', () => {
  it('is a name whose first label is `app` or `www` and that has another label', () => {
    expect(LANDING_LABELS).toEqual(['app', 'www']);
    for (const host of [
      'app.localhost:3180',
      'app.ridge.cr3do.dev',
      'APP.Ridge.cr3do.dev:443',
      'www.localhost:3180',
      'www.ridge.cr3do.dev',
      'WWW.Ridge.cr3do.dev:443',
    ]) {
      expect(isLandingHost(host), host).toBe(true);
    }
  });

  it('is no other name: a company’s, the operator’s, the machine’s own, none', () => {
    for (const host of [
      'localhost:3180',
      'acme.ridge.cr3do.dev',
      'operator.ridge.cr3do.dev',
      'app',
      'app:3180',
      'www',
      'www:3180',
      'wwwx.ridge.cr3do.dev',
      'x.www.localhost',
      'myapp.localhost',
      'x.app.localhost',
      '',
      undefined,
    ]) {
      expect(isLandingHost(host), String(host)).toBe(false);
    }
  });
});

describe('the files of the landing', () => {
  it('names a page by its slug and language, the first as `index`', () => {
    expect(landingFile('vi', '')).toBe('landing/index.vi.html');
    expect(landingFile('en', '')).toBe('landing/index.en.html');
    expect(landingFile('en', 'prices')).toBe('landing/prices.en.html');
    expect(LANDING_PAGES_FILE).toBe('landing/pages.json');
  });
});

describe('the path of a page', () => {
  it('is the one the landing’s host reads back as that page', () => {
    expect(landingPath('vi', '')).toBe('/');
    expect(landingPath('vi', 'prices')).toBe('/prices');
    expect(landingPath('en', '')).toBe('/en');
    expect(landingPath('en', 'prices')).toBe('/en/prices');
    for (const language of ['vi', 'en'] as const) {
      for (const slug of ['', 'prices']) {
        const host = 'app.localhost:3180';
        expect(landingTarget(host, landingPath(language, slug), ['', 'prices'])).toBe(
          landingFile(language, slug),
        );
      }
    }
  });
});

describe('what the landing’s host answers', () => {
  const host = 'app.localhost:3180';

  it('sends `/` as the first page in Vietnamese, `/en` and `/en/` in English', () => {
    expect(landingTarget(host, '/', [''])).toBe('landing/index.vi.html');
    expect(landingTarget(host, '/en', [''])).toBe('landing/index.en.html');
    expect(landingTarget(host, '/en/', [''])).toBe('landing/index.en.html');
  });

  it('sends `/<slug>` and `/en/<slug>` as a page only where the slug is listed', () => {
    const slugs = ['', 'prices'];
    expect(landingTarget(host, '/prices', slugs)).toBe('landing/prices.vi.html');
    expect(landingTarget(host, '/en/prices', slugs)).toBe('landing/prices.en.html');
    expect(landingTarget(host, '/other', slugs)).toBeNull();
    expect(landingTarget(host, '/en/other', slugs)).toBeNull();
    expect(landingTarget(host, '/prices/more', slugs)).toBeNull();
  });

  it('leaves every other path to the app, whatever the slugs', () => {
    expect(landingTarget(host, '/sign-up', [''])).toBeNull();
    expect(landingTarget(host, '/login', [''])).toBeNull();
    expect(landingTarget(host, '/assets/app.js', [''])).toBeNull();
  });

  it('leaves every path of any other host to the app', () => {
    for (const other of ['localhost:3180', 'acme.localhost:3180', undefined]) {
      expect(landingTarget(other, '/', ['', 'prices']), String(other)).toBeNull();
      expect(landingTarget(other, '/en', ['', 'prices']), String(other)).toBeNull();
      expect(landingTarget(other, '/prices', ['', 'prices']), String(other)).toBeNull();
    }
  });
});
