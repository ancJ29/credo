import type { Plugin } from 'vite';

/** Where `index.html` keeps the old-browser page: the build writes the page in its place. */
export const UNSUPPORTED_MARK = '<!--unsupported-page-->';

/** The words the page needs: the dictionaries' `unsupported` group and the app's name. */
export interface UnsupportedWords {
  app: { name: string };
  unsupported: { title: string; old: string; update: string; zalo: string; other: string };
}

/** The oldest iPhone's iOS the app runs on, read from the build's target (`ios16.4` is `16.4`). */
export function iosFloor(target: readonly string[]): string {
  const ios = target.find((name) => name.startsWith('ios'));
  if (ios === undefined) throw new Error('the build target names no iOS floor');
  return ios.slice('ios'.length);
}

const escaped = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The page is shown where no app and no design system has loaded: its colours are its own.
const STYLE = `<style>
  body {
    margin: 0;
    background: #fff;
  }
  .unsupported {
    max-width: 32em;
    margin: 0 auto;
    padding: 24px 20px;
    color: #222;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
    font-size: 16px;
    line-height: 1.5;
  }
  .unsupported h1,
  .unsupported h2 {
    margin: 0 0 12px;
    font-size: 22px;
    line-height: 1.3;
  }
  .unsupported p {
    margin: 0 0 12px;
  }
  .unsupported .name {
    margin-bottom: 24px;
    font-size: 18px;
    font-weight: bold;
  }
  .unsupported .english {
    margin-top: 24px;
    padding-top: 24px;
    border-top: 1px solid #ccc;
  }
</style>`;

/**
 * The page an old browser is shown, Vietnamese then English, written from the dictionaries and
 * the build's iOS floor, so its words and its version have no copy of their own.
 */
export function unsupportedPage(vi: UnsupportedWords, en: UnsupportedWords, ios: string): string {
  const lines = (words: UnsupportedWords['unsupported'], tag: string) =>
    [
      `<${tag}>${escaped(words.title)}</${tag}>`,
      `<p>${escaped(words.old)}</p>`,
      `<p>${escaped(words.update.replace('{{ios}}', ios))}</p>`,
      `<p>${escaped(words.zalo)}</p>`,
      `<p>${escaped(words.other)}</p>`,
    ].join('\n');
  return [
    STYLE,
    '<div class="unsupported">',
    `<p class="name">${escaped(vi.app.name)}</p>`,
    lines(vi.unsupported, 'h1'),
    '<div class="english" lang="en">',
    lines(en.unsupported, 'h2'),
    '</div>',
    '</div>',
  ].join('\n');
}

/** The build step that writes the page where `index.html` holds the mark. */
export function unsupportedPagePlugin(
  vi: UnsupportedWords,
  en: UnsupportedWords,
  target: readonly string[],
): Plugin {
  return {
    name: 'credo-unsupported-page',
    transformIndexHtml: (html) =>
      html.replace(UNSUPPORTED_MARK, () => unsupportedPage(vi, en, iosFloor(target))),
  };
}
