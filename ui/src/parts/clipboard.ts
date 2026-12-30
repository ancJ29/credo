/** What a paste, a drop or "Dán" carries: pictures, and words that stand beside them. */

/** The image files a paste or a drop carries: its files, else the items that are files. */
export function picturesOf(data: DataTransfer | null) {
  if (!data) return [];
  const files = data.files.length
    ? [...data.files]
    : [...data.items].flatMap((item) => (item.kind === 'file' ? [item.getAsFile()!] : []));
  return files.filter((file) => file.type.startsWith('image/'));
}

const PICTURE_NAME = /\.(png|jpe?g|gif|webp|bmp|tiff?|hei[cf])$/i;

/** Whether `text`, carried beside a picture, is words to take in its place: a list copied from a spreadsheet brings a
 * picture of itself too. A picture file copied brings its name, which is no words: `isName` says which line is one,
 * by default a picture file's name of any kind, where the file's own is not told. */
export const hasWords = (
  text: string,
  isName: (line: string) => boolean = (line) => PICTURE_NAME.test(line),
) =>
  text
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .some((line) => line !== '' && !isName(line));

/** Whether a paste's files and words are to be left to the browser: the words win over the picture of them. */
export const wordsWin = (data: DataTransfer, files: readonly File[]) =>
  hasWords(data.getData?.('text/plain') ?? '', (line) =>
    files.some(({ name }) => line === name || line.endsWith(`/${name}`)),
  );
