import { ICON_LETTERS, drawnLetters, glyphStrokes, plainLetter } from '@credo/shared';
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
  const plain = plainLetter(first);
  return ICON_LETTERS.includes(plain) ? plain : null;
}

type Point = [number, number];

/** The distance of a point from a segment. */
function apart([px, py]: Point, [[x1, y1], [x2, y2]]: [Point, Point]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const along = Math.min(1, Math.max(0, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - x1 - along * dx, py - y1 - along * dy);
}

/** The segments of the strokes, each with the stroke it is of and its place in it. */
const segmentsOf = (strokes: Point[][]) =>
  strokes.flatMap((points, of) =>
    points.slice(1).map((to, at) => ({ of, at, line: [points[at], to] as [Point, Point] })),
  );

/** Two open strokes of a letter that share an end (the 4's slanted stroke and its stem) are one line through it, so that the corner is joined round like the others: two flat ends never make a corner. */
function merged(strokes: Point[][]): Point[][] {
  const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];
  const open = (points: Point[]) => !same(points[0], points[points.length - 1]);
  const out = strokes.map((points) => [...points]);
  for (let a = 0; a < out.length; a++) {
    for (let b = a + 1; b < out.length; b++) {
      const [one, other] = [out[a], out[b]];
      if (!open(one) || !open(other)) continue;
      const ends = [
        [one, other],
        [one, [...other].reverse()],
        [[...one].reverse(), other],
        [[...one].reverse(), [...other].reverse()],
      ] as Point[][][];
      const join = ends.find(([x, y]) => same(x[x.length - 1], y[0]));
      if (join === undefined) continue;
      out[a] = [...join[0], ...join[1].slice(1)];
      out.splice(b, 1);
      b--;
    }
  }
  return out;
}

/** A stroke's open end that lies on another line of the letter, met square (the E's bar on its stem), is drawn half a line further in, so that its flat end leaves no gap at the join. An end that meets the line slanted stays where it is: further in, its corner would stick out past the line (the 4's top, the R's bowl). */
function joined(strokes: Point[][]): Point[][] {
  const segments = segmentsOf(strokes);
  const reach = (stroke: number, end: Point, from: Point, adjacent: number): Point => {
    const touched = segments.find((other) =>
      other.of !== stroke || other.at !== adjacent ? apart(end, other.line) < 0.01 : false,
    );
    const length = Math.hypot(end[0] - from[0], end[1] - from[1]);
    const toward: Point = [(end[0] - from[0]) / length, (end[1] - from[1]) / length];
    if (touched === undefined) return end;
    const [[x1, y1], [x2, y2]] = touched.line;
    const along = Math.hypot(x2 - x1, y2 - y1);
    const square = Math.abs((toward[0] * (x2 - x1) + toward[1] * (y2 - y1)) / along) < 0.05;
    return square ? [end[0] + toward[0] * (LINE / 2), end[1] + toward[1] * (LINE / 2)] : end;
  };
  return strokes.map((points, of) => {
    const last = points.length - 1;
    const closed = points[0][0] === points[last][0] && points[0][1] === points[last][1];
    if (closed) return points;
    const out = [...points];
    out[0] = reach(of, points[0], points[1], 0);
    out[last] = reach(of, points[last], points[last - 1], last - 1);
    return out;
  });
}

/** The width and height of a letter's box in the logo's square. */
const boxOf = (letter: string): [number, number] =>
  WIDE.includes(letter) ? [22, 18] : letter === 'Đ' ? [20, 20] : [16, 20];

/** The letter's strokes in the square, as one path: the glyph's grid stretched over its box in the middle, a point of the M's middle at the sample's. A stroke that ends where it starts is closed (`Z`), so its corner is joined round like the others. */
export function letterPath(letter: string): string {
  const [width, height] = boxOf(letter);
  const left = (SIDE - width) / 2;
  const top = (SIDE - height) / 2;
  const grid = letter === 'Đ' ? [glyphStrokes(letter)[0], BAR] : glyphStrokes(letter);
  const placed = grid.map((points) =>
    points.map(([gx, gy]): Point => [
      left + (gx * width) / 4,
      letter === 'M' && gx === 2 && gy === 3 ? M_POINT : top + (gy * height) / 6,
    ]),
  );
  return joined(merged(placed))
    .map((points) => {
      const closed =
        points.length > 2 &&
        points[0][0] === points[points.length - 1][0] &&
        points[0][1] === points[points.length - 1][1];
      const drawn = closed ? points.slice(0, -1) : points;
      return `${drawn.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join('')}${closed ? 'Z' : ''}`;
    })
    .join('');
}

/** How far apart the two boxes of a pair of letters are, and the scale and the line they are drawn at (the line scales with them). */
const PAIR_GAP = 6;
const PAIR_SCALE = 0.75;

/** The letters as the square's drawing: one letter as its path; two, each at three quarters, side by side and the pair in the middle. */
function lettersMark(letters: readonly string[], ink: string): string {
  const pen = `fill="none" stroke="${ink}" stroke-width="${LINE}" stroke-linejoin="round"`;
  if (letters.length === 1) return `<path d="${letterPath(letters[0])}" ${pen}/>`;
  const [w1, w2] = letters.map((letter) => boxOf(letter)[0]);
  const start = (SIDE - PAIR_SCALE * (w1 + w2) - PAIR_GAP) / 2;
  const centres = [
    start + (PAIR_SCALE * w1) / 2,
    start + PAIR_SCALE * w1 + PAIR_GAP + (PAIR_SCALE * w2) / 2,
  ];
  return letters
    .map(
      (letter, at) =>
        `<path transform="translate(${centres[at] - (SIDE * PAIR_SCALE) / 2} 6) scale(${PAIR_SCALE})" d="${letterPath(letter)}" ${pen}/>`,
    )
    .join('');
}

const svg = (ground: string, ink: string, letters: readonly string[], corner: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}"><rect width="${SIDE}" height="${SIDE}" rx="${corner}" fill="${ground}"/>${lettersMark(letters, ink)}</svg>`;

/** A company's set from its letter and its colour: the four drawings, each an SVG. The logo and the tab icon are the rounded square (the tab icon's corners clear); the phone-app icon is the full square, the phone cuts its own corners; the logo for the coloured header is a white square with the letter in the colour, or in its dark ink where the colour is too pale for white. */
export function logoSet(letters: string, colour: string) {
  const ink = inkOn(colour);
  const drawn = [...letters];
  return {
    logo: svg(colour, ink, drawn, CORNER),
    onColour: svg(WHITE, ink === WHITE ? colour : ink, drawn, CORNER),
    tab: svg(colour, ink, drawn, CORNER),
    app: svg(colour, ink, drawn, 0),
  };
}

/** An SVG as a data URL. */
export const svgUrl = (drawing: string) => `data:image/svg+xml;base64,${btoa(drawing)}`;

/** The two logos a screen draws for a company with none uploaded, as addresses: the maker's logo of its mark (the company's one or two letters, else its name's first letter, what the tab icon draws for a letter the app cannot draw) in its colour, and the one for the coloured header. Drawn on the screen, never stored. */
export type Drawn = { logo: string; onColour: string };
export function drawnLogos(name: string, colour: string, code = '', markLetters?: string): Drawn {
  const set = logoSet(drawnLetters(name, code, markLetters).join(''), colour);
  return { logo: svgUrl(set.logo), onColour: svgUrl(set.onColour) };
}

/** What a person typed in the mark-letters box as the company's setting: marks dropped, in capitals, spaces left out, the first two characters kept; none where nothing is typed. A character the app cannot draw stays in, so the box refuses it. */
export function markLettersOf(typed: string): string | undefined {
  const kept = [...typed]
    .map(plainLetter)
    .filter((char) => !/\s/.test(char))
    .slice(0, 2)
    .join('');
  return kept === '' ? undefined : kept;
}
