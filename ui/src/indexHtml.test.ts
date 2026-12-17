import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import config, { TARGET } from '../vite.config';
import { DICTIONARIES } from './i18n';
import { iosFloor, UNSUPPORTED_MARK, unsupportedPage } from '../unsupportedPage';

const SOURCE = readFileSync(`${import.meta.dirname}/../index.html`, 'utf8');

const { target } = config({ command: 'build', mode: 'production' }).build!;

/** The page as the build ships it: the old-browser page written where the source keeps its mark. */
const HTML = SOURCE.replace(UNSUPPORTED_MARK, () =>
  unsupportedPage(DICTIONARIES.vi, DICTIONARIES.en, iosFloor(TARGET)),
);

/** The page's one classic script, as it ships: what asks whether this browser can run the app. */
const CHECK = /<script>([^]*?)<\/script>/.exec(HTML)!;

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

/** A browser at the floor, as far as the check asks. */
const PAGE = 'https://credo.test/orders?day=1#top';
const FLOOR = {
  isSecureContext: true,
  location: { href: PAGE, origin: 'https://credo.test' },
  crypto: { getRandomValues: () => {}, subtle: {} },
  indexedDB: {},
  DecompressionStream: () => {},
  CSS: {
    supports: (name: string, value: string) =>
      name === 'color' && value === 'color-mix(in srgb, red, blue)',
  },
};

/**
 * The page as `browser` has it once it is read: the check runs where it stands, with no body yet,
 * and what it writes is read before the rest. The test's own page runs no script, so the app draws
 * only what a test draws for it.
 */
function open(browser: object) {
  const read = parse(HTML);
  const { body } = read;
  body.remove();
  let written = '';
  read.write = (text: string) => void (written += text);
  const window = new EventTarget();
  Object.defineProperties(window, Object.getOwnPropertyDescriptors(browser));
  runInNewContext(CHECK[1], { window, document: read });

  const after = CHECK.index + CHECK[0].length;
  if (written !== '')
    return { window, page: parse(HTML.slice(0, after) + written + HTML.slice(after)) };
  read.documentElement.append(body);
  return { window, page: read };
}

/** Whether the page says that the browser is too old, in place of the app: neither its root nor its
 * code is left in the body. */
function saysTooOld(page: Document) {
  const said = page.querySelector('body > .unsupported') !== null;
  expect(page.querySelector('#root') === null, 'the app’s root is gone with the words').toBe(said);
  expect(page.querySelector('script[type="module"]') === null, 'and so is its code').toBe(said);
  return said;
}

const fails = (window: EventTarget, message: string, filename = 'https://credo.test/assets/a.js') =>
  window.dispatchEvent(new ErrorEvent('error', { message, filename }));

describe('the page’s own head', () => {
  it('holds the three phone metas, which a phone reads before any script runs', () => {
    const metas = [...HTML.matchAll(/<meta name="([^"]+)" content="([^"]+)"/g)].map(
      (found) => [found[1], found[2]] as const,
    );

    expect(metas).toEqual(
      expect.arrayContaining([
        ['apple-mobile-web-app-capable', 'yes'],
        ['mobile-web-app-capable', 'yes'],
        ['apple-mobile-web-app-status-bar-style', 'default'],
      ]),
    );
  });

  it('names its head’s two tags once, where the build and the deploy write their own tags', () => {
    expect(HTML.match(/<\/?head\b/gi)).toEqual(['<head', '</head']);
  });
});

describe('a browser too old for the app', () => {
  it.each<[string, object]>([
    ['crypto', { crypto: undefined }],
    ['crypto.getRandomValues', { crypto: { subtle: {} } }],
    ['crypto.subtle', { crypto: { getRandomValues: () => {} } }],
    ['CSS', { CSS: undefined }],
    ['CSS.supports', { CSS: {} }],
    ['color-mix()', { CSS: { supports: () => false } }],
  ])('is told so where it lacks %s alone, and the app never runs', (_name, lacking) => {
    expect(saysTooOld(open({ ...FLOOR, ...lacking }).page)).toBe(true);
  });

  it.each(['indexedDB', 'DecompressionStream'] as const)(
    'is told so where it has no %s at all, and the app never runs',
    (name) => {
      const { [name]: _lacking, ...browser } = FLOOR;

      expect(saysTooOld(open(browser).page)).toBe(true);
    },
  );

  it('reads what to do in Vietnamese, then in English, under credo’s name, with the build’s iOS floor', () => {
    const { page } = open({});
    const lines = [...page.querySelectorAll('.unsupported :is(h1, h2, p)')].map((line) => [
      line.closest('[lang]')!.getAttribute('lang'),
      line.textContent.trim().replace(/\s+/g, ' '),
    ]);
    const ios = iosFloor(TARGET);

    expect(lines).toEqual([
      ['vi', 'Credo'],
      ['vi', 'Thiết bị này chưa dùng được Credo'],
      ['vi', 'Trình duyệt trên máy này đã cũ, nên Credo không chạy được.'],
      [
        'vi',
        `Hãy cập nhật Chrome hoặc Safari lên bản mới nhất rồi mở lại. iPhone cần iOS ${ios} trở lên (iPhone 8 trở về sau).`,
      ],
      ['vi', 'Nếu bạn mở từ Zalo, hãy mở đường dẫn này bằng Chrome.'],
      ['vi', 'Nếu máy không cập nhật được, hãy mở Credo trên điện thoại hoặc máy tính khác.'],
      ['en', 'Credo does not work on this device'],
      ['en', 'The browser on this device is too old to run Credo.'],
      [
        'en',
        `Update Chrome or Safari to the latest version and open Credo again. An iPhone needs iOS ${ios} or later (iPhone 8 and newer).`,
      ],
      ['en', 'If you opened this from Zalo, open this link in Chrome.'],
      ['en', 'If this device cannot be updated, open Credo on another phone or computer.'],
    ]);
  });

  it.each(['Uncaught SyntaxError: Unexpected token ‘{’', 'SyntaxError: Unexpected token ‘{’'])(
    'is told so where it cannot read the app’s code (%s)',
    (message) => {
      const { window, page } = open(FLOOR);

      fails(window, message);

      expect(page.querySelector('body > .unsupported')).not.toBeNull();
      expect(page.querySelector('#root')).toBeNull();
    },
  );

  it.each([
    ['another address', 'https://cdn.other.test/extension.js'],
    ['a look-alike address', 'https://credo.test.other.test/assets/a.js'],
    ['the page’s own address', PAGE],
    ['the page’s address with another mark', 'https://credo.test/orders?day=1#other'],
    ['no file at all', ''],
  ])('is not told so for a syntax error of %s', (_name, filename) => {
    const { window, page } = open(FLOOR);

    fails(window, 'Uncaught SyntaxError: Unexpected token ‘{’', filename);

    expect(saysTooOld(page)).toBe(false);
  });

  it('can read the check itself, which is ES5 alone', () => {
    const read = new Linter().verify(CHECK[1], {
      languageOptions: { ecmaVersion: 5, sourceType: 'script' },
    });

    expect(read).toEqual([]);
  });
});

describe('a browser that can run the app', () => {
  it('is shown nothing at the floor, and the page is as it was', () => {
    const { page } = open(FLOOR);

    expect(page.documentElement.outerHTML).toBe(parse(HTML).documentElement.outerHTML);
  });

  it('is let through on a plain http address, where no browser has crypto.subtle', () => {
    const plain = { ...FLOOR, isSecureContext: false, crypto: { getRandomValues: () => {} } };

    expect(saysTooOld(open(plain).page)).toBe(false);
  });

  it('is let through where its storage is refused', () => {
    const refused = Object.defineProperty({ ...FLOOR }, 'indexedDB', {
      get: () => {
        throw new DOMException('refused', 'SecurityError');
      },
    });

    expect(saysTooOld(open(refused).page)).toBe(false);
    expect(saysTooOld(open({ ...FLOOR, indexedDB: null }).page)).toBe(false);
  });

  it('is not called too old for a fault that is not of syntax, or an error with no words', () => {
    const { window, page } = open(FLOOR);

    fails(window, 'Uncaught TypeError: Failed to fetch dynamically imported module: /assets/a.js');
    window.dispatchEvent(new Event('error'));

    expect(saysTooOld(page)).toBe(false);
  });

  it('is not called too old for a syntax error once the app has drawn', () => {
    const { window, page } = open(FLOOR);
    page.querySelector('#root')!.append('the app');

    fails(window, 'Uncaught SyntaxError: Unexpected end of JSON input');

    expect(saysTooOld(page)).toBe(false);
  });

  it('is not called too old for a syntax error that empties the app later', () => {
    const { window, page } = open(FLOOR);
    page.dispatchEvent(new Event('DOMContentLoaded'));

    fails(window, 'Uncaught SyntaxError: Unexpected end of JSON input');

    expect(saysTooOld(page)).toBe(false);
  });
});

describe('the least browser', () => {
  it('is one floor in the build’s target and the page’s check; the page’s words are written from the target', () => {
    const asked = [...CHECK[1].matchAll(/crypto\.\w+|'\w+' in window|color-mix/g)];

    expect({ target, asked: [...new Set(asked.map(([name]) => name))] }).toEqual({
      target: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'],
      asked: [
        'crypto.getRandomValues',
        'crypto.subtle',
        "'indexedDB' in window",
        "'DecompressionStream' in window",
        'color-mix',
      ],
    });
    expect(SOURCE).toContain(UNSUPPORTED_MARK);
    expect(SOURCE).not.toMatch(/iOS\s+\d/);
  });

  it('is read from the target’s iOS name, and a target with none is refused', () => {
    expect(iosFloor(['chrome111', 'ios17.2'])).toBe('17.2');
    expect(() => iosFloor(['chrome111'])).toThrow('no iOS floor');
  });

  it('is written into the page by the build’s own step, where the source keeps its mark', () => {
    const step = config({ command: 'build', mode: 'production' })
      .plugins!.flat()
      .find(
        (plugin) => plugin && 'name' in plugin && plugin.name === 'credo-unsupported-page',
      ) as unknown as {
      transformIndexHtml: (html: string) => string;
    };

    expect(step.transformIndexHtml(SOURCE)).toBe(HTML);
    expect(step.transformIndexHtml('<p>no mark</p>')).toBe('<p>no mark</p>');
  });

  it('writes its words as text, never as markup', () => {
    const words = { ...DICTIONARIES.en.unsupported, old: 'a < b & c > d' };
    const page = unsupportedPage(
      DICTIONARIES.vi,
      { ...DICTIONARIES.en, unsupported: words },
      '16.4',
    );

    expect(page).toContain('<p>a &lt; b &amp; c &gt; d</p>');
  });
});
