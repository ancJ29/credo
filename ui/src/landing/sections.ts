import { type Dictionary } from '../i18n/en';
import { type Language } from '@credo/shared';
import { type PictureRef, type Section } from './pages';
import { type PictureSet, pictureFile } from './pictures';

/** The address a visitor's two doors lead to: the app's own sign-up and its sign-in. */
export const SIGN_UP_HREF = '/sign-up';
export const SIGN_IN_HREF = '/login';

/** Text made safe to write between tags or inside a quoted attribute. */
export const escaped = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** What a section needs to write its words: the page's group, and the dictionary the app's own words are read from. */
export type Context = {
  language: Language;
  pictures: PictureSet;
  words: Readonly<Record<string, string>>;
  dictionary: Dictionary;
};

/** One word of the page's group, escaped; a key the group lacks is the entry's fault and stops the build. */
export function word({ words }: Context, key: string): string {
  const found = words[key];
  if (found === undefined) throw new Error(`the landing's words have no "${key}"`);
  return escaped(found);
}

/** The app's own word at a dictionary path (`myDeliveries.send`), as written in the dictionary. */
export function appWord({ dictionary }: Context, path: string): string {
  let at: unknown = dictionary;
  for (const part of path.split('.')) at = (at as Record<string, unknown> | undefined)?.[part];
  if (typeof at !== 'string') throw new Error(`the dictionary has no word at "${path}"`);
  return at;
}

/**
 * A picture of the app in the context's language, its words as `alt` and its size as attributes so
 * the page does not move as it loads: the first is loaded at once, the others when they come near.
 * A picture the build lacks is the entry's fault and stops it.
 */
export function pictureTag(context: Context, ref: PictureRef, place: 'hero' | 'step'): string {
  const file = pictureFile(ref.name, context.language);
  const picture = context.pictures[file];
  if (picture === undefined) throw new Error(`the landing's pictures have no "${file}"`);
  const how = place === 'hero' ? 'fetchpriority="high"' : 'loading="lazy"';
  return `<img class="shot" src="${picture.url}" alt="${word(context, ref.alt)}" width="${picture.width}" height="${picture.height}" ${how}>`;
}

/** The link that leads to the app's sign-up, which the hero and the contact block both draw. */
export const signUpLink = (context: Context, key: string, place: string): string =>
  `<a class="button ${place}" href="${SIGN_UP_HREF}">${word(context, key)}</a>`;

/** One section as HTML, its words in the order its entry names them. */
export function renderSection(section: Section, context: Context): string {
  const w = (key: string) => word(context, key);
  switch (section.kind) {
    case 'hero':
      return [
        '<section class="hero"><div class="wrap">',
        '<div class="hero-words">',
        `<p class="badge">${w(section.badge)}</p>`,
        `<h1>${w(section.title)}</h1>`,
        `<p class="lead">${w(section.lead)}</p>`,
        signUpLink(context, section.cta, 'hero-button'),
        '</div>',
        pictureTag(context, section.picture, 'hero'),
        '</div></section>',
      ].join('');
    case 'cards':
      return [
        '<section class="cards"><div class="wrap">',
        `<h2>${w(section.title)}</h2>`,
        `<ul>${section.items.map((key) => `<li>${w(key)}</li>`).join('')}</ul>`,
        '</div></section>',
      ].join('');
    case 'steps':
      return [
        '<section class="steps"><div class="wrap">',
        `<h2>${w(section.title)}</h2>`,
        '<ol>',
        section.items
          .map(
            (item) =>
              `<li>${pictureTag(context, item.picture, 'step')}<h3>${w(item.title)}</h3><p>${w(item.text)}</p></li>`,
          )
          .join(''),
        '</ol></div></section>',
      ].join('');
    case 'band':
      return `<section class="band"><div class="wrap"><p>${w(section.text)}</p></div></section>`;
    case 'howto': {
      const button = escaped(appWord(context, section.button));
      return [
        '<div class="half howto">',
        `<h2>${w(section.title)}</h2>`,
        `<p class="lede">${w(section.lead)}</p>`,
        `<ol>${section.items.map((key) => `<li>${w(key).replace('{{button}}', () => button)}</li>`).join('')}</ol>`,
        '</div>',
      ].join('');
    }
    case 'contact':
      return [
        '<div class="half contact">',
        `<h2>${w(section.title)}</h2>`,
        `<p>${w(section.text)}</p>`,
        signUpLink(context, section.cta, 'contact-button'),
        '</div>',
      ].join('');
  }
}

/** Whether a section is a half of the closing band, where the try-it steps and the contact stand side by side. */
const isHalf = (section: Section) => section.kind === 'howto' || section.kind === 'contact';

/** The sections in order; each run of halves is one band on the brand's sweep. */
export function renderSections(sections: readonly Section[], context: Context): string {
  const out: string[] = [];
  let run: string[] = [];
  const close = () => {
    if (run.length > 0)
      out.push(`<section class="closing"><div class="wrap pair">${run.join('')}</div></section>`);
    run = [];
  };
  for (const section of sections) {
    if (isHalf(section)) {
      run.push(renderSection(section, context));
    } else {
      close();
      out.push(renderSection(section, context));
    }
  }
  close();
  return out.join('\n');
}
