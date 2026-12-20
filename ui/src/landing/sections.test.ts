import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../i18n';
import { type Dictionary } from '../i18n/en';
import { LANDING_PAGES, type Section } from './pages';
import {
  appWord,
  type Context,
  escaped,
  renderSection,
  renderSections,
  SIGN_IN_HREF,
  SIGN_UP_HREF,
  signUpLink,
  word,
} from './sections';

const HOME = LANDING_PAGES[0];
const section = (kind: Section['kind']) =>
  HOME.sections.find((one) => one.kind === kind) as Section;
const contextOf = (language: 'en' | 'vi'): Context => ({
  words: DICTIONARIES[language].landing.home,
  dictionary: DICTIONARIES[language],
});
const EN = contextOf('en');
const words = EN.words;

describe('escaping', () => {
  it('makes text safe between tags and inside a quoted attribute', () => {
    expect(escaped('a & b < c > d "e"')).toBe('a &amp; b &lt; c &gt; d &quot;e&quot;');
    expect(escaped('Anh/Chị “x”')).toBe('Anh/Chị “x”');
  });
});

describe('the words of a page', () => {
  it('are read by key, escaped, and a key the page lacks stops the build', () => {
    const odd: Context = { ...EN, words: { a: '<b>&' } };
    expect(word(odd, 'a')).toBe('&lt;b&gt;&amp;');
    expect(() => word(odd, 'b')).toThrow('the landing\'s words have no "b"');
  });

  it('include the app’s own words, read by their dictionary path', () => {
    expect(appWord(EN, 'myDeliveries.send')).toBe(DICTIONARIES.en.myDeliveries.send);
    expect(appWord(contextOf('vi'), 'myDeliveries.send')).toBe(DICTIONARIES.vi.myDeliveries.send);
    expect(() => appWord(EN, 'myDeliveries.nothing')).toThrow('no word at "myDeliveries.nothing"');
    expect(() => appWord(EN, 'nothing.at.all')).toThrow('no word at "nothing.at.all"');
    expect(() => appWord(EN, 'myDeliveries')).toThrow('no word at "myDeliveries"');
  });
});

describe('the sections', () => {
  it('write the hero: the badge, the one h1, the lead, and the sign-up button', () => {
    const html = renderSection(section('hero'), EN);
    expect(html).toBe(
      `<section class="hero"><div class="wrap"><p class="badge">${words.badge}</p><h1>${words.heroTitle}</h1><p class="lead">${words.heroLead}</p><a class="button hero-button" href="/sign-up">${words.signUp}</a></div></section>`,
    );
    expect(html.match(/<h1>/g)).toHaveLength(1);
  });

  it('write the four cards in the entry’s order', () => {
    const html = renderSection(section('cards'), EN);
    expect(html).toContain(`<h2>${words.cardsTitle}</h2>`);
    const at = [words.card1, words.card2, words.card3, words.card4].map((card) =>
      html.indexOf(card),
    );
    expect(at.every((place) => place > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html.match(/<li>/g)).toHaveLength(4);
  });

  it('write the four steps, each its title then its text', () => {
    const html = renderSection(section('steps'), EN);
    expect(html).toContain(`<h2>${words.stepsTitle}</h2>`);
    for (const n of ['1', '2', '3', '4']) {
      const title = words[`step${n}Title`];
      const text = words[`step${n}Text`];
      expect(html, n).toContain(`<li><h3>${title}</h3><p>${text}</p></li>`);
    }
  });

  it('write the band’s sentence', () => {
    expect(renderSection(section('band'), EN)).toBe(
      `<section class="band"><div class="wrap"><p>${words.band}</p></div></section>`,
    );
  });

  it('write the try-it steps with the app’s own word for the button, however it is spelt', () => {
    const html = renderSection(section('howto'), EN);
    expect(html).toContain(`<h2>${words.howtoTitle}</h2>`);
    expect(html).toContain(`<p class="lede">${words.howtoLead}</p>`);
    expect(html).toContain(`<li>${words.howto1}</li>`);
    expect(html).toContain(DICTIONARIES.en.myDeliveries.send);
    expect(html).not.toContain('{{button}}');
    const odd: Context = {
      words: { t: 'T', l: 'L', one: 'press “{{button}}”' },
      dictionary: {
        ...EN.dictionary,
        myDeliveries: { ...EN.dictionary.myDeliveries, send: '$& <go>' },
      },
    };
    const own = renderSection(
      { kind: 'howto', title: 't', lead: 'l', items: ['one'], button: 'myDeliveries.send' },
      odd,
    );
    expect(own).toContain('<li>press “$&amp; &lt;go&gt;”</li>');
  });

  it('write the contact block with the sign-up button', () => {
    expect(renderSection(section('contact'), EN)).toBe(
      `<div class="half contact"><h2>${words.contactTitle}</h2><p>${words.contactText}</p><a class="button contact-button" href="/sign-up">${words.signUp}</a></div>`,
    );
  });

  it('lead every call to action to the app’s sign-up, and the sign-in to its login', () => {
    expect(SIGN_UP_HREF).toBe('/sign-up');
    expect(SIGN_IN_HREF).toBe('/login');
    expect(signUpLink(EN, 'signUp', 'x')).toBe(
      `<a class="button x" href="/sign-up">${words.signUp}</a>`,
    );
  });
});

describe('the sections in order', () => {
  it('put the try-it steps and the contact block side by side in one closing band, the rest each alone', () => {
    const html = renderSections(HOME.sections, EN);
    const kinds = [...html.matchAll(/<section class="(\w+)"/g)].map((found) => found[1]);
    expect(kinds).toEqual(['hero', 'cards', 'steps', 'band', 'closing']);
    expect(html.match(/class="wrap pair"/g)).toHaveLength(1);
    expect(html.indexOf('class="half howto"')).toBeLessThan(html.indexOf('class="half contact"'));
  });

  it('write each run of halves as a band of its own and nothing for none', () => {
    const [hero, cards, , , howto, contact] = HOME.sections;
    expect(renderSections([], EN)).toBe('');
    const html = renderSections([howto, hero, contact, cards], EN);
    expect(html.match(/<section class="closing">/g)).toHaveLength(2);
    expect(html.match(/<section class="cards">/g)).toHaveLength(1);
  });

  it('read both languages’ words in the same entry', () => {
    const vi = renderSections(HOME.sections, contextOf('vi'));
    const dictionary: Dictionary = DICTIONARIES.vi;
    expect(vi).toContain(dictionary.landing.home.heroTitle);
    expect(vi).not.toContain(DICTIONARIES.en.landing.home.heroTitle);
  });
});
