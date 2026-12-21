import { LANGUAGES, type Language } from '@credo/shared';
import { LANDING_PAGES, type LandingPage, type Section } from './pages';

/** A picture of the page as the build wrote it: where it is served, and its size in px. */
type Picture = { url: string; width: number; height: number };

/** Every picture of the build by its file's name (`home.vi.webp`). */
export type PictureSet = Readonly<Record<string, Picture>>;

/** The largest a picture may be, in bytes: a phone on a poor line draws five of them. */
export const MAX_PICTURE_BYTES = 80 * 1024;

/** A picture's file: its name and the language it is taken in. */
export const pictureFile = (name: string, language: Language): string => `${name}.${language}.webp`;

/** The pictures a section names, in the order it draws them. */
const namedBy = (section: Section): string[] => {
  if (section.kind === 'hero') return [section.picture.name];
  if (section.kind === 'steps') return section.items.map((item) => item.picture.name);
  return [];
};

/** Every file the pages name: each picture in each language. */
export function pictureFilesOf(pages: readonly LandingPage[]): string[] {
  const names = pages.flatMap((page) => page.sections.flatMap(namedBy));
  return [...new Set(names)].flatMap((name) =>
    LANGUAGES.map((language) => pictureFile(name, language)),
  );
}

/** The size of a WebP file from its extended header (`VP8X`), which the capture writes; any other form is refused. */
export function webpSize(file: string, bytes: Uint8Array): { width: number; height: number } {
  const at = (from: number) => String.fromCharCode(...bytes.slice(from, from + 4));
  if (at(0) !== 'RIFF' || at(8) !== 'WEBP' || at(12) !== 'VP8X')
    throw new Error(`the landing's picture "${file}" is not a WebP file with an extended header`);
  const size = (from: number) => 1 + bytes[from] + bytes[from + 1] * 256 + bytes[from + 2] * 65536;
  return { width: size(24), height: size(27) };
}

/**
 * The folder's files read against the pages: each picture a page names must be there in both
 * languages, none may be over 80 KB, and no file may be named by none. Returns each file's size in
 * px; the first fault stops the build, naming the file.
 */
export function checkPictures(
  listing: Readonly<Record<string, Uint8Array>>,
  pages: readonly LandingPage[] = LANDING_PAGES,
): Record<string, { width: number; height: number }> {
  const wanted = pictureFilesOf(pages);
  for (const file of wanted) {
    if (listing[file] === undefined)
      throw new Error(`the landing's picture "${file}" is not in the pictures' folder`);
  }
  for (const file of Object.keys(listing)) {
    if (!wanted.includes(file))
      throw new Error(`the landing's picture "${file}" is named by no page`);
  }
  return Object.fromEntries(
    wanted.map((file) => {
      const bytes = listing[file];
      if (bytes.length > MAX_PICTURE_BYTES)
        throw new Error(
          `the landing's picture "${file}" is ${bytes.length} bytes, over ${MAX_PICTURE_BYTES}`,
        );
      return [file, webpSize(file, bytes)];
    }),
  );
}
