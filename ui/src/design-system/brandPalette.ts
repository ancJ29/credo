import type { MantineColorsTuple } from '@mantine/core';

/**
 * Every colour of the UI, made from the company's one colour by the design agent's rules (its memo of
 * 2026-12-11, "The colour algorithm", ported value for value from its Python reference; the nine departments
 * follow the campaign's own rule of the same day, below), and the campaign's four
 * additions: the ten shades of a colour (`tenOf`), the greys' ladder (`greysOf`), the app's neutral ten
 * (`neutralOf`) and the text on a tint (`onTint`). Each is computed once a colour.
 */

const WHITE = '#ffffff';

/** The hues of the three meanings, in OKLCH degrees. */
const DANGER_H = 27.5;
const SUCCESS_H = 150.0;
const WARNING_H = 62.0;

/** Where the departments' arc starts, in OKLCH degrees: the memo's band 45° to 140° drew rust, brown, mustard and olive at this depth, so the arc begins just past it. */
const ARC_FROM = 145;

/** Where the arc ends, going up through 360°: 20° short of danger red (27.5°), so no department reads as an error. */
const ARC_TO = 7.5;

/** The arc's width (145° up through 360° to 7.5°), over which the nine departments are spread evenly. */
const ARC_WIDTH = 360 - ARC_FROM + ARC_TO;

/** How many departments there are: the slots the app stores. */
const SLOTS = 9;

/** One lightness for all nine, as the prototype's four department colours share one (0.48): the strong colour's, kept between these. */
const DEPT_L = [0.47, 0.5] as const;

/** The nine's chroma, kept between these: the prototype's four run from 0.09 to 0.17, and the memo's 0.10 to 0.14 drew them dull. */
const DEPT_C = [0.13, 0.16] as const;

/** The ratio small text needs against its ground. */
const MIN_RATIO = 4.5;

/** The ratio `darkenUntil` aims for. */
const TARGET_RATIO = 4.6;

type Triple = [number, number, number];

const toLinear = (channel8: number) => {
  const c = channel8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

const rgbOf = (hex: string): Triple =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Triple;

const luminance = (hex: string) => {
  const [r, g, b] = rgbOf(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The WCAG contrast ratio of two `#rrggbb` colours, from 1 to 21 (the sRGB threshold 0.04045). */
export const contrast = (one: string, other: string) => {
  const [a, b] = [luminance(one), luminance(other)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

const cubeRoot = (x: number) => Math.sign(x) * Math.abs(x) ** (1 / 3);

/** A colour as OKLCH (Ottosson's OKLab): lightness, chroma, hue in degrees. */
export function oklch(hex: string): Triple {
  const [r, g, b] = rgbOf(hex).map(toLinear);
  const l = cubeRoot(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = cubeRoot(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = cubeRoot(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const degrees = (Math.atan2(bb, a) * 180) / Math.PI;
  return [L, Math.hypot(a, bb), ((degrees % 360) + 360) % 360];
}

function linearRgb(L: number, C: number, H: number): Triple {
  const radians = (H * Math.PI) / 180;
  const a = C * Math.cos(radians);
  const b = C * Math.sin(radians);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** An OKLCH colour as `#rrggbb`, fitted into sRGB by lowering the chroma in steps of 0.001, keeping lightness and hue. */
function toHex(L: number, C0: number, H: number) {
  let C = C0;
  while (C > 0 && !linearRgb(L, C, H).every((x) => x >= -1e-4 && x <= 1 + 1e-4)) C -= 0.001;
  return `#${linearRgb(L, C, H)
    .map((x) => Math.round(Math.min(1, Math.max(0, toSrgb(x))) * 255))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** The colour at this hue and chroma, its lightness lowered by 0.005 a step until it reaches `target` against `against`; the colour and the lightness it stopped at. */
function darkenUntil(
  L0: number,
  C: number,
  H: number,
  against = WHITE,
  target = TARGET_RATIO,
): [string, number] {
  let L = L0;
  let hex = toHex(L, C, H);
  while (contrast(hex, against) < target) {
    L -= 0.005;
    hex = toHex(L, C, H);
  }
  return [hex, L];
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

const modulo = (x: number, n: number) => ((x % n) + n) % n;

/** Everything the memo's rules make from one colour. `departments[0]` is slot 1; the nine run from the colour's hue upward round the arc 145° to 7.5°, one lightness, each 4.6:1 or more on white. */
export type Palette = {
  brand: string;
  onBrand: string;
  tint: string;
  tintStrong: string;
  accountLetter: string;
  text: string;
  textMuted: string;
  border: string;
  borderStrong: string;
  surfaceSunken: string;
  avatarOff: string;
  danger: string;
  success: string;
  warning: string;
  departments: string[];
};

const palettes = new Map<string, Palette>();

/** The memo's palette of a company colour (`#rrggbb`, any case): computed once a colour. Its departments are the campaign's rule: nine hues evenly spaced over the arc, one lightness and chroma, darkened to 4.6:1 on white. */
export function buildPalette(colour: string): Palette {
  const key = colour.toLowerCase();
  const known = palettes.get(key);
  if (known) return known;
  const [L, C, H] = oklch(key);
  const [strong, Ls] = contrast(key, WHITE) >= MIN_RATIO ? [key, L] : darkenUntil(L, C, H);
  const Ld = clamp(Ls, 0.44, 0.5);
  const Cd = clamp(C, 0.1, 0.14);
  const step = ARC_WIDTH / SLOTS;
  const phase = modulo(H + step / 2 - ARC_FROM, step);
  const hues = Array.from({ length: SLOTS }, (_, k) =>
    modulo(ARC_FROM + phase + k * step, 360),
  ).sort((a, b) => modulo(a - H, 360) - modulo(b - H, 360));
  const departments = hues.map(
    (hue) => darkenUntil(clamp(Ls, ...DEPT_L), clamp(C, ...DEPT_C), hue)[0],
  );
  const grey = (l: number, c: number) => toHex(l, c, H);
  const tint = toHex(0.95, Math.min(0.02, 0.3 * C), H);
  const [Lst, Cst] = oklch(strong);
  const made: Palette = {
    brand: strong,
    onBrand: WHITE,
    tint,
    tintStrong: toHex(0.91, Math.min(0.035, 0.45 * C), H),
    accountLetter: darkenUntil(Lst, Cst, H, tint)[0],
    text: grey(0.27, 0.02),
    textMuted: grey(0.48, 0.022),
    border: grey(0.925, 0.007),
    borderStrong: grey(0.85, 0.012),
    surfaceSunken: grey(0.97, 0.005),
    avatarOff: grey(0.925, 0.008),
    danger: darkenUntil(Ld, Math.max(0.15, Cd), DANGER_H)[0],
    success: darkenUntil(Ld, Math.max(0.12, Cd), SUCCESS_H)[0],
    warning: darkenUntil(Ld - 0.02, Math.max(0.11, Cd), WARNING_H)[0],
    departments,
  };
  palettes.set(key, made);
  return made;
}

/** How far shades 2 to 6 sit from the colour's lightness up to the strong tint's (0.91), and at what share of its chroma. */
const MID_L = [0.94, 0.78, 0.6, 0.4, 0.15];
const MID_C = [0.45, 0.68, 0.88, 1.0, 1.08];

const tens = new Map<string, MantineColorsTuple>();

/** The ten shades of a colour, the lightest first: 0 the tint, 1 the strong tint, 2 to 6 between, 7 the colour itself, 8 and 9 deeper. */
export function tenOf(colour: string): MantineColorsTuple {
  const key = colour.toLowerCase();
  const known = tens.get(key);
  if (known) return known;
  const [L, C, H] = oklch(key);
  const made = [
    toHex(0.95, Math.min(0.02, 0.3 * C), H),
    toHex(0.91, Math.min(0.035, 0.45 * C), H),
    ...MID_L.map((t, i) => toHex(L + (0.91 - L) * t, C * MID_C[i], H)),
    key,
    toHex(L - 0.065, C * 0.88, H),
    toHex(L - 0.13, C * 0.75, H),
  ] as unknown as MantineColorsTuple;
  tens.set(key, made);
  return made;
}

/** Mantine's grey ten at the brand's hue: each shade's contrast on white (target) and chroma, today's grey's. Shade 4 is a field's edge, shade 5 the placeholder. */
const LADDER = [
  [1.045, 0.002],
  [1.1, 0.003],
  [1.24, 0.006],
  [1.47, 0.009],
  [2.54, 0.019],
  [4.83, 0.023],
  [7.56, 0.026],
  [10.31, 0.031],
  [14.68, 0.03],
  [17.74, 0.032],
] as const;

const greys = new Map<string, MantineColorsTuple>();

/** The greys of a colour: the ladder's ten at its hue, each keeping the contrast on white of the grey it replaces. */
export function greysOf(colour: string): MantineColorsTuple {
  const key = colour.toLowerCase();
  const known = greys.get(key);
  if (known) return known;
  const H = oklch(key)[2];
  const made = LADDER.map(
    ([target, chroma]) => darkenUntil(1.0, chroma, H, WHITE, target)[0],
  ) as unknown as MantineColorsTuple;
  greys.set(key, made);
  return made;
}

const neutrals = new Map<string, MantineColorsTuple>();

/** The app's neutral ten, which `ROLES` reads: the memo's greys at their roles, the ladder's elsewhere; 9 is the dark ink on a light colour. */
export function neutralOf(colour: string): MantineColorsTuple {
  const key = colour.toLowerCase();
  const known = neutrals.get(key);
  if (known) return known;
  const p = buildPalette(key);
  const g = greysOf(key);
  const made = [
    g[0],
    p.surfaceSunken,
    p.border,
    p.borderStrong,
    g[4],
    g[5],
    g[6],
    p.textMuted,
    p.text,
    g[9],
  ] as unknown as MantineColorsTuple;
  neutrals.set(key, made);
  return made;
}

const onTints = new Map<string, string>();

/** The text on either tint: the palette's brand darkened until it reaches 4.6:1 on the strong tint, so it reads on both. */
export function onTint(colour: string): string {
  const key = colour.toLowerCase();
  const known = onTints.get(key);
  if (known) return known;
  const p = buildPalette(key);
  const [L, C, H] = oklch(p.brand);
  const made = darkenUntil(L, C, H, p.tintStrong)[0];
  onTints.set(key, made);
  return made;
}
