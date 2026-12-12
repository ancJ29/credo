import { tenOf } from './brandPalette';
import { groundOf, onBrand } from './onBrand';
import { TOKENS } from './tokens';

/** What the browser's bar shows for a white header. */
const WHITE = '#ffffff';

/** The colour of the browser's bar: white for a white header, else the header's own flat ground, the shade `groundOf` picks from the header's span (`--credo-header-ground`, the same arguments `credoVariables` gives it). */
export function barColour(colour: string, whiteHeader: boolean) {
  if (whiteHeader) return WHITE;
  const shades = tenOf(colour);
  return shades[groundOf(onBrand(shades, 'header').span, TOKENS.primaryShade)];
}
