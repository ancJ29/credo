import { tenOf } from './brandPalette';

/** The six stock colours, in the human's order (2026-11-20; the old app's nine before): each a name and the one colour, which is shade 7 of its ten. */
const STOCK = [
  { name: 'steel', colour: '#3e618c' },
  { name: 'emerald', colour: '#047857' },
  { name: 'brick', colour: '#9e2d20' },
  { name: 'bronze', colour: '#854a00' },
  { name: 'plum', colour: '#863b70' },
  { name: 'indigo', colour: '#484dae' },
] as const;

/** The six stock palettes: each name and its ten shades, the lightest first, made from its colour by the same rule as any typed colour (`tenOf`). */
export const PALETTES = STOCK.map(({ name, colour }) => ({
  name,
  shades: tenOf(colour),
}));

/** The stock palette whose shade 7 is this colour, in any case; none for any other colour. */
export const paletteOfColour = (colour: string) => {
  const lower = colour.toLowerCase();
  return PALETTES.find((palette) => palette.shades[7] === lower);
};
