import { ICON_LETTERS, glyphStrokes } from '@credo/shared';
import { inkOn, WHITE } from './design-system/onBrand';

/** The side of the logo's square, its corner radius and the line the letter is drawn with. */
const SIDE = 48;
const CORNER = 10;
const LINE = 4;
/** The letters drawn wide and low, as the sample's M: their box is 22 by 18; every other is 16 by 20. */
const WIDE = ['M', 'W'];
/** Đ is drawn 20 wide and 20 high, its bar from the box's left edge to the middle of the bowl: it stops inside the bowl and does not cross it. */
const BAR: number[][] = [
  [0, 3],
  [2, 3],
];

/** Where the maker's M comes down to: the sample's point. */
const M_POINT = 27;

/** The letter a person typed as the set draws it: its marks dropped (`Ă` gives `A`), in capitals, or null where nothing is typed or the app has no drawing for it. */
export function logoLetter(typed: string): string | null {
  const first = [...typed.trim()][0];
  if (first === undefined) return null;
  const plain = first.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  return ICON_LETTERS.includes(plain) ? plain : null;
}

/** The letter's strokes in the square, as one path: the glyph's grid stretched over its box in the middle, a point of the M's middle at the sample's. */
export function letterPath(letter: string): string {
  const [width, height] = WIDE.includes(letter) ? [22, 18] : letter === 'Đ' ? [20, 20] : [16, 20];
  const left = (SIDE - width) / 2;
  const top = (SIDE - height) / 2;
  const strokes = letter === 'Đ' ? [glyphStrokes(letter)[0], BAR] : glyphStrokes(letter);
  return strokes
    .map((points) =>
      points
        .map(([gx, gy], i) => {
          const y = letter === 'M' && gx === 2 && gy === 3 ? M_POINT : top + (gy * height) / 6;
          return `${i === 0 ? 'M' : 'L'}${left + (gx * width) / 4} ${y}`;
        })
        .join(''),
    )
    .join('');
}

const svg = (ground: string, ink: string, letter: string, corner: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}"><rect width="${SIDE}" height="${SIDE}" rx="${corner}" fill="${ground}"/><path d="${letterPath(letter)}" fill="none" stroke="${ink}" stroke-width="${LINE}" stroke-linejoin="round"/></svg>`;

/** A company's set from its letter and its colour: the four drawings, each an SVG. The logo and the tab icon are the rounded square (the tab icon's corners clear); the phone-app icon is the full square, the phone cuts its own corners; the logo for the coloured header is a white square with the letter in the colour, or in its dark ink where the colour is too pale for white. */
export function logoSet(letter: string, colour: string) {
  const ink = inkOn(colour);
  return {
    logo: svg(colour, ink, letter, CORNER),
    onColour: svg(WHITE, ink === WHITE ? colour : ink, letter, CORNER),
    tab: svg(colour, ink, letter, CORNER),
    app: svg(colour, ink, letter, 0),
  };
}

/** An SVG as a data URL. */
export const svgUrl = (drawing: string) => `data:image/svg+xml;base64,${btoa(drawing)}`;
