import { CREDO_COLOUR, LANGUAGES, type Language } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { DICTIONARIES, LANGUAGE_NAMES } from '../i18n';
import { type Dictionary } from '../i18n/en';
import { landingPageHtml } from './page';
import { LANDING_PAGES } from './pages';
import { type PictureSet, pictureFilesOf } from './pictures';

const HOME = LANDING_PAGES[0];
const PICTURES: PictureSet = Object.fromEntries(
  pictureFilesOf(LANDING_PAGES).map((file) => [
    file,
    { url: `/assets/${file}-h1.webp`, width: 600, height: 1300 },
  ]),
);

const STYLE = '.x{color:red}';
const pageOf = (language: Language, dictionary: Dictionary = DICTIONARIES[language]) =>
  landingPageHtml(HOME, language, dictionary, STYLE, PICTURES);

describe.each(LANGUAGES)('the first landing page in %s', (language) => {
  const dictionary = DICTIONARIES[language];
  const words = dictionary.landing.home;
  const html = pageOf(language);

  it('holds no script, a doctype, its language, and one h1', () => {
    expect(html.startsWith('<!doctype html>\n')).toBe(true);
    expect(html).toContain(`<html lang="${language}">`);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\son[a-z]+=/i);
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).toContain(`<style>${STYLE}</style>`);
  });

  it('has its title, the hero’s lead as its description, og lines, the brand as theme colour and the drawn C as its icon', () => {
    expect(html).toContain(`<title>${words.title}</title>`);
    expect(html).toContain(`<meta name="description" content="${words.heroLead}">`);
    expect(html).toContain(`<meta property="og:title" content="${words.title}">`);
    expect(html).toContain(`<meta property="og:description" content="${words.heroLead}">`);
    expect(html).toContain('<meta property="og:type" content="website">');
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html).toContain(`<meta name="theme-color" content="${CREDO_COLOUR}">`);
    expect(html).toMatch(
      /<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml;base64,[^"]+">/,
    );
  });

  it('says its locale', () => {
    expect(html).toContain(language === 'vi' ? 'content="vi_VN"' : 'content="en_US"');
  });

  it('links to itself in the other language by that language’s own name, in the header and the footer', () => {
    const other = language === 'vi' ? 'en' : 'vi';
    const href = other === 'en' ? '/en' : '/';
    const link = `<a class="other" href="${href}" lang="${other}" hreflang="${other}">${LANGUAGE_NAMES[other]}</a>`;
    expect(html.split(link)).toHaveLength(3);
  });

  it('leads every call to action to the sign-up and every sign-in to the login', () => {
    expect(html.match(/href="\/sign-up"/g)).toHaveLength(3);
    expect(html.match(/<a class="sign-in" href="\/login">/g)).toHaveLength(2);
    expect(html).toContain(`href="/login">${words.signIn}</a>`);
    expect(html).toContain(`href="/sign-up">${words.signUp}</a>`);
  });

  it('has the header, the main with the sections in order, and the footer with the mark', () => {
    const at = [
      '<header class="top">',
      '<main>',
      'class="hero"',
      'class="cards"',
      'class="steps"',
      'class="band"',
      'class="closing"',
      '</main>',
      '<footer>',
    ].map((part) => html.indexOf(part));
    expect(at.every((place) => place >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(
      html.match(/<img src="data:image\/svg\+xml;base64,[^"]+" alt="" width="32" height="32">/g),
    ).toHaveLength(2);
    expect(html.match(new RegExp(`<span>${dictionary.app.name}</span>`, 'g'))).toHaveLength(2);
    expect(html.match(/<a class="brand" href="\/(en)?"/g)).toHaveLength(2);
  });

  it('shows five phones of its own language: the hero’s first, then the four steps’, each with its alt', () => {
    const shots = [...html.matchAll(/<img class="shot" src="([^"]+)" alt="([^"]+)"/g)];
    expect(shots.map((shot) => shot[1])).toEqual(
      ['home', 'order', 'given', 'collect', 'proof'].map(
        (name) => `/assets/${name}.${language}.webp-h1.webp`,
      ),
    );
    expect(shots.map((shot) => shot[2])).toEqual([
      words.pictureHome,
      words.pictureOrder,
      words.pictureGiven,
      words.pictureCollect,
      words.pictureProof,
    ]);
  });

  it('says every word of its group', () => {
    for (const [key, value] of Object.entries(words)) {
      const text = value.split('{{button}}')[0];
      expect(html, key).toContain(text.replace(/&/g, '&amp;'));
    }
  });

  it('is under 20 KB with the stylesheet it is given', () => {
    expect(html.length).toBeLessThan(20 * 1024);
  });
});

describe('a page’s words', () => {
  it('are escaped wherever they are written', () => {
    const words = {
      ...DICTIONARIES.en.landing.home,
      title: 'T <b>"&"</b>',
      heroLead: 'L <i>"x"</i>',
      card1: '<script>alert(1)</script>',
    };
    const html = pageOf('en', { ...DICTIONARIES.en, landing: { home: words } });
    expect(html).toContain('<title>T &lt;b&gt;&quot;&amp;&quot;&lt;/b&gt;</title>');
    expect(html).toContain('content="L &lt;i&gt;&quot;x&quot;&lt;/i&gt;"');
    expect(html).toContain('<li>&lt;script&gt;alert(1)&lt;/script&gt;</li>');
    expect(html).not.toMatch(/<script/i);
  });

  it('are read from the page’s own group, so the other language shows none of the first’s', () => {
    expect(pageOf('vi')).not.toContain(DICTIONARIES.en.landing.home.heroTitle);
    expect(pageOf('en')).not.toContain(DICTIONARIES.vi.landing.home.heroTitle);
  });

  it('give a page with a slug its own address in the language link and in the brand', () => {
    const second = { ...HOME, slug: 'prices' };
    const html = landingPageHtml(second, 'vi', DICTIONARIES.vi, STYLE, PICTURES);
    expect(html).toContain('<a class="brand" href="/prices">');
    expect(html).toContain('<a class="other" href="/en/prices"');
  });
});
