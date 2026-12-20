/** One file of the landing's typeface: the weight, the file's name in `@fontsource/be-vietnam-pro/files`, and the characters it is for. */
export type FontFile = { weight: number; file: string; range: string };

/** The subsets the landing's words are written in: Vietnamese's own marks, and the Latin below them. */
export const SUBSETS = ['vietnamese', 'latin'] as const;

/**
 * The files of one weight the page needs, read from the package's own stylesheet for that weight
 * (`@fontsource/be-vietnam-pro/<weight>.css`), so that the characters each file covers are the
 * package's and none is copied here. A subset the stylesheet lacks stops the build.
 */
export function fontFilesOf(css: string, weight: number): FontFile[] {
  return SUBSETS.map((subset) => {
    const name = `be-vietnam-pro-${subset}-${weight}-normal`;
    const block = new RegExp(
      `/\\* ${name} \\*/\\s*@font-face\\s*\\{[^}]*?unicode-range:\\s*([^;]+);`,
    ).exec(css);
    if (block === null)
      throw new Error(`the typeface's ${weight} stylesheet has no ${subset} subset`);
    return { weight, file: `${name}.woff2`, range: block[1].trim() };
  });
}
