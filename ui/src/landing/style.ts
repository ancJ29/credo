import { BREAK_QUERIES, CREDO_COLOUR } from '@credo/shared';
import { buildPalette, tenOf } from '../design-system/brandPalette';
import { onBrand, onWhite } from '../design-system/onBrand';
import { type FontFile } from './fonts';

/** A file of the typeface as the page names it: where the build put it. */
export type FontFace = FontFile & { url: string };

/** The angle of the doors' sweep, the app's `ANGLES.header` (`style.test.ts` holds the two together:
 * the tokens draw icons, which the build never loads). */
export const SWEEP_DEG = 135;

/** The weights the typeface has files for: text and a name or heading. */
const WEIGHT = { text: 400, strong: 600 } as const;

/** The sizes, in rem so a person's own text size scales them. */
const SIZE = {
  small: '0.875rem',
  body: '1rem',
  lede: '1.125rem',
  h3: '1.0625rem',
  h2: '1.375rem',
  h2Wide: '1.75rem',
  h1: '1.75rem',
  h1Wide: '2.5rem',
} as const;

/** The widths the page reads: the app's own breaks. */
const FROM_TABLET = `@media ${BREAK_QUERIES['from-tablet']}`;
const FROM_WIDE = `@media ${BREAK_QUERIES.wide}`;

/** The rule for each weight and subset of the typeface. */
const faceRule = (face: FontFace) =>
  `@font-face{font-family:'Be Vietnam Pro';font-style:normal;font-display:swap;font-weight:${face.weight};src:url(${face.url}) format('woff2');unicode-range:${face.range}}`;

/**
 * The page's one stylesheet, made from the app's palette of credo's own colour: every colour is a
 * variable written from `buildPalette` and its tens, and no colour is typed here. One column on a
 * phone; two from 768; the closing band side by side and the steps four across from 1200.
 */
export function landingStyle(faces: readonly FontFace[]): string {
  const palette = buildPalette(CREDO_COLOUR);
  const tens = tenOf(CREDO_COLOUR);
  const header = onBrand(tens, 'header');
  const filled = onBrand(tens, 'filled');
  const sweep = `linear-gradient(${SWEEP_DEG}deg,${tens[header.span[0]]},${tens[header.span[header.span.length - 1]]})`;
  const link = onWhite(tens, 7).colour;
  return [
    ...faces.map(faceRule),
    `:root{--surface:${palette.onBrand};--sunken:${palette.surfaceSunken};--text:${palette.text};--muted:${palette.textMuted};--border:${palette.border};--tint:${palette.tint};--link:${link};--ink:${header.colour};--fill:${tens[filled.span[0]]};--fill-hover:${tens[filled.span[1]]};--on-fill:${filled.colour};--sweep:${sweep}}`,
    `*{box-sizing:border-box}`,
    `body{margin:0;background:var(--surface);color:var(--text);font-family:'Be Vietnam Pro',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-size:${SIZE.body};font-weight:${WEIGHT.text};line-height:1.55}`,
    `h1,h2,h3,p,ul,ol{margin:0}ul,ol{padding:0;list-style:none}img{display:block}`,
    `a{color:var(--link)}`,
    `.wrap{max-width:70rem;margin:0 auto;padding:0 1.25rem}`,
    // the sticky header: the mark left, the call to action right at every width
    `.top{position:sticky;top:0;z-index:1;background:var(--surface);border-bottom:1px solid var(--border)}`,
    `.top .wrap,footer .wrap{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:3.5rem}`,
    `.brand{display:flex;align-items:center;gap:.5rem;color:var(--text);font-weight:${WEIGHT.strong};text-decoration:none}`,
    `nav{display:flex;align-items:center;gap:1.25rem}`,
    `nav a:not(.button){color:var(--link);font-weight:${WEIGHT.strong};text-decoration:none}`,
    `.top .sign-in,.top .other{display:none}`,
    `.button{display:inline-block;padding:.625rem 1.125rem;border-radius:.625rem;background:var(--fill);color:var(--on-fill);font-weight:${WEIGHT.strong};text-decoration:none;text-align:center}`,
    `.button:hover{background:var(--fill-hover)}`,
    `.hero{background:var(--sweep);color:var(--ink);padding:3rem 0}`,
    `.badge{display:inline-block;padding:.25rem .75rem;border-radius:999px;background:color-mix(in srgb,var(--ink) 18%,transparent);font-size:${SIZE.small};font-weight:${WEIGHT.strong}}`,
    `.hero h1{margin-top:1rem;font-size:${SIZE.h1};line-height:1.25;font-weight:${WEIGHT.strong};letter-spacing:-.01em}`,
    `.hero .lead{margin-top:1rem;max-width:40rem;font-size:${SIZE.lede}}`,
    // the app's phone: under the words on a phone, beside them from 1200; the capture's frame is the phone
    `.shot{width:100%;max-width:18rem;height:auto;margin:2rem auto 0}`,
    `.hero-button{display:block;margin-top:1.5rem;background:var(--ink);color:var(--link)}`,
    `.hero-button:hover{background:var(--ink);opacity:.9}`,
    `section h2{font-size:${SIZE.h2};line-height:1.3;font-weight:${WEIGHT.strong};color:var(--link)}`,
    `.cards,.steps,.band{padding:2.5rem 0}`,
    `.steps{background:var(--sunken)}`,
    `.cards ul,.steps ol{display:grid;gap:1rem;margin-top:1.25rem;grid-template-columns:minmax(0,1fr)}`,
    `.cards li{padding:1rem 1.125rem;border:1px solid var(--border);border-radius:.75rem;background:var(--sunken)}`,
    `.steps li{counter-increment:step;padding:1.125rem;border-radius:.75rem;background:var(--surface);border:1px solid var(--border)}`,
    `.steps li::before{content:counter(step);display:inline-flex;align-items:center;justify-content:center;width:1.75rem;height:1.75rem;border-radius:50%;background:var(--fill);color:var(--on-fill);font-weight:${WEIGHT.strong};font-size:${SIZE.small}}`,
    `.steps ol{counter-reset:step}`,
    `.steps li{display:flex;flex-direction:column;align-items:flex-start}`,
    `.steps .shot{max-width:14rem;margin:0 auto 1rem}`,
    `.steps h3{margin-top:.625rem;font-size:${SIZE.h3};line-height:1.3;font-weight:${WEIGHT.strong}}`,
    `.steps p{margin-top:.375rem;color:var(--muted)}`,
    `.band p{padding:1rem 1.25rem;border-radius:.75rem;background:var(--tint);color:var(--text);font-weight:${WEIGHT.strong};text-align:center}`,
    `.closing{background:var(--sweep);color:var(--ink);padding:3rem 0}`,
    `.pair{display:grid;gap:2rem;grid-template-columns:minmax(0,1fr)}`,
    `.closing h2{color:var(--ink)}`,
    `.closing .lede,.closing .contact p{margin-top:.5rem}`,
    `.howto ol{display:grid;gap:.75rem;margin-top:1rem;counter-reset:how}`,
    `.howto li{counter-increment:how;display:flex;gap:.75rem;align-items:flex-start}`,
    `.howto li::before{content:counter(how);flex:none;display:inline-flex;align-items:center;justify-content:center;width:1.5rem;height:1.5rem;border-radius:50%;background:var(--ink);color:var(--link);font-size:${SIZE.small};font-weight:${WEIGHT.strong}}`,
    `.contact-button{display:block;margin-top:1.25rem;background:var(--ink);color:var(--link)}`,
    `.contact-button:hover{background:var(--ink);opacity:.9}`,
    `footer{border-top:1px solid var(--border);background:var(--sunken)}`,
    `footer nav{flex-wrap:wrap}`,
    `${FROM_TABLET}{.top .sign-in,.top .other{display:inline}.hero{padding:4.5rem 0}.hero h1{font-size:${SIZE.h1Wide}}.hero-button,.contact-button{display:inline-block}section h2{font-size:${SIZE.h2Wide}}.cards ul,.steps ol{grid-template-columns:repeat(2,minmax(0,1fr))}}`,
    `${FROM_WIDE}{.hero .wrap{display:grid;grid-template-columns:minmax(0,1fr) 18rem;gap:4rem;align-items:center}.hero .shot{margin:0}.steps ol{grid-template-columns:repeat(4,minmax(0,1fr))}.pair{grid-template-columns:repeat(2,minmax(0,1fr));gap:4rem}}`,
  ].join('\n');
}
