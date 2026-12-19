import { COLOUR_SLOTS } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { buildPalette, contrast, greysOf, neutralOf, onTint, oklch, tenOf } from './brandPalette';

/** The design agent's memo's four exact vectors, each key (its Python reference's output, 2026-12-11); the `departments` are not the memo's but the campaign's rule of 2026-12-11 (nine hues over the arc 173° to 7.5°, one lightness). */
const MEMO = {
  '#3e618c': {
    brand: '#3e618c',
    tint: '#e6f0fc',
    tintStrong: '#d2e3f9',
    text: '#202730',
    textMuted: '#555f6a',
    border: '#e3e6eb',
    borderStrong: '#c9ced6',
    surfaceSunken: '#f3f5f8',
    avatarOff: '#e3e7ec',
    danger: '#a3322b',
    success: '#1b7138',
    warning: '#834900',
    departments: [
      '#3a5aa8',
      '#5c50a4',
      '#744797',
      '#864082',
      '#933a67',
      '#006f60',
      '#026d72',
      '#026a83',
      '#01649c',
    ],
  },
  '#047857': {
    brand: '#047857',
    tint: '#e3f3eb',
    tintStrong: '#cde9dc',
    text: '#1d2a24',
    textMuted: '#52625b',
    border: '#e2e8e5',
    borderStrong: '#c7d0cc',
    surfaceSunken: '#f2f6f4',
    avatarOff: '#e2e8e5',
    danger: '#a8372f',
    success: '#21763c',
    warning: '#884d01',
    departments: [
      '#017462',
      '#007275',
      '#036f86',
      '#006a9f',
      '#3a60ad',
      '#5d56a9',
      '#764c9d',
      '#894488',
      '#973f6e',
    ],
  },
  '#854a00': {
    brand: '#854a00',
    tint: '#f9ece1',
    tintStrong: '#f3ddca',
    text: '#2e241c',
    textMuted: '#675b51',
    border: '#eae5e2',
    borderStrong: '#d4ccc6',
    surfaceSunken: '#f8f4f2',
    avatarOff: '#eae5e1',
    danger: '#9e2d27',
    success: '#146d34',
    warning: '#7d4601',
    departments: [
      '#006a5d',
      '#00686e',
      '#00657f',
      '#005f99',
      '#3a55a3',
      '#5a4b9e',
      '#714290',
      '#833a7b',
      '#8f3561',
    ],
  },
  '#ea580c': {
    brand: '#ca4901',
    tint: '#fbeae4',
    tintStrong: '#f7dad0',
    text: '#2f231f',
    textMuted: '#695a54',
    border: '#ebe5e3',
    borderStrong: '#d5cbc8',
    surfaceSunken: '#f8f4f2',
    avatarOff: '#ebe5e2',
    danger: '#a8372f',
    success: '#027835',
    warning: '#884d01',
    departments: [
      '#037367',
      '#017179',
      '#026e8b',
      '#0267a8',
      '#3d59bd',
      '#644db6',
      '#8041a4',
      '#95378a',
      '#a43069',
    ],
  },
} as const;

/** The campaign's additions' vectors (`ext.py` beside the memo's reference): the ten, the greys, the neutral, the three meanings' tens and the text on a tint. */
const ADDED = {
  '#3e618c': {
    ten: [
      '#e6f0fc',
      '#d2e3f9',
      '#c9dbf1',
      '#abc6e7',
      '#8caed7',
      '#6e93c2',
      '#4d74a3',
      '#3e618c',
      '#314f73',
      '#253d5b',
    ],
    greys: [
      '#f9fafb',
      '#f2f3f5',
      '#e3e6ea',
      '#d0d5da',
      '#9aa2ad',
      '#67717e',
      '#4a5562',
      '#354150',
      '#1d2836',
      '#0d1825',
    ],
    neutral: [
      '#f9fafb',
      '#f3f5f8',
      '#e3e6eb',
      '#c9ced6',
      '#9aa2ad',
      '#67717e',
      '#4a5562',
      '#555f6a',
      '#202730',
      '#0d1825',
    ],
    dangerTen: [
      '#fceae7',
      '#f8d9d5',
      '#ffcbc3',
      '#feaa9f',
      '#f3887c',
      '#dd675c',
      '#bd4138',
      '#a3322b',
      '#872621',
      '#6b1c17',
    ],
    successTen: [
      '#e6f3e8',
      '#d2e8d5',
      '#c1e4c7',
      '#9dd2a7',
      '#78be87',
      '#55a569',
      '#298546',
      '#1b7138',
      '#125c2c',
      '#0b4821',
    ],
    warningTen: [
      '#f9ece1',
      '#f3ddca',
      '#f1d2b9',
      '#e5b891',
      '#d39b69',
      '#bc7d43',
      '#9b5a12',
      '#834900',
      '#6a3a00',
      '#522c00',
    ],
    onTint: '#3e618c',
  },
  '#047857': {
    ten: [
      '#e3f3eb',
      '#cde9dc',
      '#bde4d2',
      '#99d4ba',
      '#71c1a0',
      '#4ba986',
      '#158c67',
      '#047857',
      '#006347',
      '#004f38',
    ],
    greys: [
      '#f9fafa',
      '#f2f4f3',
      '#e3e7e5',
      '#cfd6d3',
      '#97a59f',
      '#64756d',
      '#45574f',
      '#2f443b',
      '#192c24',
      '#061b13',
    ],
    neutral: [
      '#f9fafa',
      '#f2f6f4',
      '#e2e8e5',
      '#c7d0cc',
      '#97a59f',
      '#64756d',
      '#45574f',
      '#52625b',
      '#1d2a24',
      '#061b13',
    ],
    dangerTen: [
      '#fceae7',
      '#f8d9d5',
      '#ffcbc3',
      '#ffaba0',
      '#f58a7e',
      '#e06a5e',
      '#c2453b',
      '#a8372f',
      '#8b2b25',
      '#6f211b',
    ],
    successTen: [
      '#e6f3e8',
      '#d2e8d5',
      '#c1e4c7',
      '#9ed4a8',
      '#7ac089',
      '#57a86b',
      '#2e8a4a',
      '#21763c',
      '#186130',
      '#114d24',
    ],
    warningTen: [
      '#f9ece1',
      '#f3ddca',
      '#f1d2b8',
      '#e6b991',
      '#d69d69',
      '#bf8043',
      '#9f5e12',
      '#884d01',
      '#6f3e01',
      '#572f00',
    ],
    onTint: '#037152',
  },
  '#ea580c': {
    ten: [
      '#fbeae4',
      '#f7dad0',
      '#ffd0bf',
      '#ffbda4',
      '#ffa584',
      '#ff895c',
      '#ff5e02',
      '#ea580c',
      '#ca4d11',
      '#aa4315',
    ],
    greys: [
      '#faf8f7',
      '#f5f3f2',
      '#eae5e3',
      '#dad2d0',
      '#ae9f9a',
      '#7e6d67',
      '#614f49',
      '#4e3a33',
      '#36241d',
      '#25130d',
    ],
    neutral: [
      '#faf8f7',
      '#f8f4f2',
      '#ebe5e3',
      '#d5cbc8',
      '#ae9f9a',
      '#7e6d67',
      '#614f49',
      '#695a54',
      '#2f231f',
      '#25130d',
    ],
    dangerTen: [
      '#fceae7',
      '#f8d9d5',
      '#ffcbc3',
      '#ffaba0',
      '#f58a7e',
      '#e06a5e',
      '#c2453b',
      '#a8372f',
      '#8b2b25',
      '#6f211b',
    ],
    successTen: [
      '#e6f3e8',
      '#d2e8d5',
      '#bde5c4',
      '#98d6a4',
      '#71c283',
      '#4bab65',
      '#148c42',
      '#027835',
      '#01632a',
      '#004e20',
    ],
    warningTen: [
      '#f9ece1',
      '#f3ddca',
      '#f1d2b8',
      '#e6b991',
      '#d69d69',
      '#bf8043',
      '#9f5e12',
      '#884d01',
      '#6f3e01',
      '#572f00',
    ],
    onTint: '#ac3d01',
  },
  '#2f7d6d': {
    ten: [
      '#e1f3ee',
      '#cae9e1',
      '#c2e2d9',
      '#a1d3c6',
      '#7fc0b1',
      '#5fab99',
      '#3a8f7d',
      '#2f7d6d',
      '#26685b',
      '#1e5449',
    ],
    greys: [
      '#f9fafa',
      '#f1f4f3',
      '#e2e7e6',
      '#ced6d4',
      '#96a6a1',
      '#627570',
      '#435752',
      '#2c443e',
      '#152b26',
      '#041c17',
    ],
    neutral: [
      '#f9fafa',
      '#f2f6f5',
      '#e2e8e6',
      '#c6d0cd',
      '#96a6a1',
      '#627570',
      '#435752',
      '#51625d',
      '#1c2a26',
      '#041c17',
    ],
    dangerTen: [
      '#fceae7',
      '#f8d9d5',
      '#ffcbc3',
      '#ffaba0',
      '#f58a7e',
      '#e06a5e',
      '#c2453b',
      '#a8372f',
      '#8b2b25',
      '#6f211b',
    ],
    successTen: [
      '#e6f3e8',
      '#d2e8d5',
      '#c1e4c7',
      '#9ed4a8',
      '#7ac089',
      '#57a86b',
      '#2e8a4a',
      '#21763c',
      '#186130',
      '#114d24',
    ],
    warningTen: [
      '#f9ece1',
      '#f3ddca',
      '#f1d2b8',
      '#e6b991',
      '#d69d69',
      '#bf8043',
      '#9f5e12',
      '#884d01',
      '#6f3e01',
      '#572f00',
    ],
    onTint: '#1d6e5f',
  },
} as const;
/** A seeded stream of colours (mulberry32), the same on every run. */
function seeded(seed: number, count: number) {
  let state = seed;
  return Array.from({ length: count }, () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const unit = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return `#${Math.floor(unit * 0x1000000)
      .toString(16)
      .padStart(6, '0')}`;
  });
}

const WHITE = '#ffffff';

/** The shortest way round the circle between two hues, in degrees. */
const apart = (a: number, b: number) => 180 - Math.abs(180 - Math.abs(a - b));

/** Whether the nine hues keep at least 20° between any two. */
const closestApart = (hues: number[]) =>
  hues.every((one, at) => hues.slice(at + 1).every((other) => apart(one, other) >= 20));

describe('buildPalette: the memo, value for value', () => {
  it.each(Object.entries(MEMO))("makes the memo's palette of %s", (colour, expected) => {
    expect(buildPalette(colour)).toMatchObject(expected);
    expect(buildPalette(colour).onBrand).toBe(WHITE);
  });

  it('reads a colour in any case, and computes it once', () => {
    expect(buildPalette('#3E618C')).toBe(buildPalette('#3e618c'));
    expect(tenOf('#3E618C')).toBe(tenOf('#3e618c'));
    expect(greysOf('#3E618C')).toBe(greysOf('#3e618c'));
    expect(neutralOf('#3E618C')).toBe(neutralOf('#3e618c'));
    expect(onTint('#3E618C')).toBe(onTint('#3e618c'));
  });

  it('keeps the colour itself as the strong one where white reads on it, and darkens it where white does not', () => {
    expect(buildPalette('#047857').brand).toBe('#047857');
    expect(buildPalette('#ea580c').brand).toBe('#ca4901');
    expect(contrast(buildPalette('#ea580c').brand, WHITE)).toBeGreaterThanOrEqual(4.5);
  });

  it('draws every department colour, all different', () => {
    const { departments } = buildPalette('#3e618c');
    expect(departments).toHaveLength(COLOUR_SLOTS);
    expect(new Set(departments).size).toBe(COLOUR_SLOTS);
  });

  it('makes a palette of white, black and a grey without a hue', () => {
    for (const colour of ['#ffffff', '#000000', '#808080']) {
      const p = buildPalette(colour);
      expect(p.departments).toHaveLength(COLOUR_SLOTS);
      expect(contrast(p.text, WHITE)).toBeGreaterThan(4.5);
    }
  });

  it("holds the memo's sweep: 3,000 seeded colours, every colour that stands on white reads there at 4.5:1", () => {
    const failed: string[] = [];
    for (const colour of seeded(20261211, 3000)) {
      const p = buildPalette(colour);
      // the thirteen step colours a button may wear, white words on them or theirs on white: the nine hues, the four tones (the grey at shade 7, its ladder's)
      const onWhite = [
        ...p.departments,
        p.brand,
        p.danger,
        p.success,
        p.warning,
        p.textMuted,
        greysOf(colour)[7],
      ];
      if (onWhite.some((shade) => contrast(shade, WHITE) < 4.5)) failed.push(colour);
      else if (p.departments.some((shade) => contrast(shade, p.tint) < 4.5)) failed.push(colour);
      else if (new Set(p.departments).size !== 9) failed.push(colour);
      else if (p.departments.some((shade) => apart(oklch(shade)[2], oklch(p.success)[2]) < 20))
        failed.push(colour);
      else if (!closestApart(p.departments.map((shade) => oklch(shade)[2]))) failed.push(colour);
    }
    expect(failed).toEqual([]);
  }, 60_000);
});

describe("the campaign's additions", () => {
  it.each(Object.entries(ADDED))(
    'makes the ten, the greys, the neutral and the text on a tint of %s',
    (colour, expected) => {
      const p = buildPalette(colour);
      expect(tenOf(colour)).toEqual(expected.ten);
      expect(greysOf(colour)).toEqual(expected.greys);
      expect(neutralOf(colour)).toEqual(expected.neutral);
      expect(tenOf(p.danger)).toEqual(expected.dangerTen);
      expect(tenOf(p.success)).toEqual(expected.successTen);
      expect(tenOf(p.warning)).toEqual(expected.warningTen);
      expect(onTint(colour)).toBe(expected.onTint);
    },
  );

  it('keeps the colour itself at shade 7 of its ten, and the field edge and placeholder as strong as before', () => {
    const bad: string[] = [];
    for (const colour of seeded(7, 3000)) {
      const grey = greysOf(colour);
      const p = buildPalette(colour);
      const on = onTint(colour);
      if (
        tenOf(colour)[7] !== colour ||
        contrast(grey[4], WHITE) < 2.54 ||
        contrast(grey[5], WHITE) < 4.83 ||
        contrast(on, p.tint) < 4.5 ||
        contrast(on, p.tintStrong) < 4.5
      )
        bad.push(colour);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it("gives the dark ink of a light colour at the neutral ten's last shade", () => {
    expect(neutralOf('#3e618c')[9]).toBe('#0d1825');
    expect(neutralOf('#ffbf00')[9]).toBe(greysOf('#ffbf00')[9]);
  });
});

describe('contrast', () => {
  it('is 21:1 for black on white and 1:1 for a colour on itself', () => {
    expect(contrast('#000000', WHITE)).toBeCloseTo(21, 5);
    expect(contrast('#3e618c', '#3e618c')).toBe(1);
  });
});
