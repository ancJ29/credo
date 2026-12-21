import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANDING_PAGES } from './pages';
import {
  checkPictures,
  MAX_PICTURE_BYTES,
  pictureFile,
  pictureFilesOf,
  webpSize,
} from './pictures';

const FOLDER = join(__dirname, 'pictures');
const REAL = Object.fromEntries(
  readdirSync(FOLDER).map((file) => [file, new Uint8Array(readFileSync(join(FOLDER, file)))]),
);

/** The head of a WebP with an extended header, `width` by `height` px, and `rest` bytes after it. */
function webp(width: number, height: number, rest = 0): Uint8Array {
  const bytes = new Uint8Array(30 + rest);
  bytes.set(
    [...'RIFF'].map((c) => c.charCodeAt(0)),
    0,
  );
  bytes.set(
    [...'WEBP'].map((c) => c.charCodeAt(0)),
    8,
  );
  bytes.set(
    [...'VP8X'].map((c) => c.charCodeAt(0)),
    12,
  );
  bytes.set([(width - 1) & 255, ((width - 1) >> 8) & 255, (width - 1) >> 16], 24);
  bytes.set([(height - 1) & 255, ((height - 1) >> 8) & 255, (height - 1) >> 16], 27);
  return bytes;
}

const GOOD = Object.fromEntries(pictureFilesOf(LANDING_PAGES).map((file) => [file, webp(8, 9)]));

describe('the landing’s pictures', () => {
  it('are named by their name and language', () => {
    expect(pictureFile('home', 'vi')).toBe('home.vi.webp');
    expect(pictureFilesOf(LANDING_PAGES).sort()).toEqual(
      ['home', 'order', 'given', 'collect', 'proof']
        .flatMap((name) => [`${name}.en.webp`, `${name}.vi.webp`])
        .sort(),
    );
  });

  it('are the files of the folder: each named picture in both languages, each under 80 KB, none unnamed', () => {
    const sizes = checkPictures(REAL);
    expect(Object.keys(sizes).sort()).toEqual(Object.keys(REAL).sort());
    for (const [file, bytes] of Object.entries(REAL)) {
      expect(bytes.length, file).toBeLessThanOrEqual(MAX_PICTURE_BYTES);
      expect(sizes[file], file).toEqual({ width: 600, height: 1300 });
    }
  });

  it('are read for their size from the header, past 256 and 65536 px as well', () => {
    expect(webpSize('x.webp', webp(600, 1300))).toEqual({ width: 600, height: 1300 });
    expect(webpSize('x.webp', webp(70000, 66000))).toEqual({ width: 70000, height: 66000 });
  });

  it('refuse a file that is not a WebP with an extended header, naming it', () => {
    expect(() => webpSize('a.webp', new Uint8Array(30))).toThrow('"a.webp" is not a WebP');
    const lossy = webp(8, 8);
    lossy.set(
      [...'VP8 '].map((c) => c.charCodeAt(0)),
      12,
    );
    expect(() => webpSize('b.webp', lossy)).toThrow('"b.webp" is not a WebP');
  });

  it('stop the build at a picture a page names that the folder lacks', () => {
    const { 'proof.en.webp': _gone, ...rest } = GOOD;
    expect(() => checkPictures(rest)).toThrow("is not in the pictures' folder");
  });

  it('stop the build at a file no page names', () => {
    expect(() => checkPictures({ ...GOOD, 'old.vi.webp': webp(8, 8) })).toThrow(
      '"old.vi.webp" is named by no page',
    );
  });

  it('stop the build at a picture over 80 KB, and hold one of exactly 80 KB', () => {
    expect(
      checkPictures({ ...GOOD, 'home.vi.webp': webp(8, 9, MAX_PICTURE_BYTES - 30) }),
    ).toBeTruthy();
    expect(() =>
      checkPictures({ ...GOOD, 'home.vi.webp': webp(8, 9, MAX_PICTURE_BYTES - 29) }),
    ).toThrow('"home.vi.webp" is 81921 bytes');
  });

  it('are read against the pages given, the first’s by default', () => {
    expect(checkPictures(GOOD, LANDING_PAGES)).toEqual(checkPictures(GOOD));
    expect(() => checkPictures(GOOD, [{ ...LANDING_PAGES[0], sections: [] }])).toThrow(
      'named by no page',
    );
  });
});
