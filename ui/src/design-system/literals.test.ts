import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FRAME_VALUES, SIZES } from './tokens';

/** A colour written as a literal: a hex value, or a function that makes one. */
const COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\(/;

/** A numbered shade: a quoted `brand.7`, or Mantine's `--mantine-color-brand-7`. */
const SHADE = /(["'`])[a-z]+\.[0-9]+\1|--mantine-color-[a-z]+-[0-9]/;

/** A weight or size written as a number: `fw={600}`, `fz={12}`, `fontWeight: 600`, `fontSize: 14`,
 * `font-weight: 600;`, `font-size: 14px;`. */
const TYPE_NUMBER =
  /\b(?:fw|fz)=\{?\s*[0-9]|\b(?:fontWeight|fontSize)['"]?\s*:\s*['"]?[0-9]|font-(?:weight|size)['"]?\s*:\s*['"]?[0-9]/;

/** Markup set from a string: the React prop, an assignment to either HTML property, or the insert call. */
const MARKUP =
  /dangerouslySetInnerHTML|\b(?:inner|outer)HTML\s*(?:\+|-|\*)?=(?!=)|insertAdjacentHTML/;

const SRC = `${import.meta.dirname}/..`;

/** A palette's name: Mantine's fourteen palettes, the client's `brand`, `white` and `black`. */
const PALETTE =
  '(?:dark|gray|red|pink|grape|violet|indigo|blue|cyan|teal|green|lime|yellow|orange|brand|white|black)';

/** A colour named by its palette: `c`, `color` or `bg` set by `=` or `:` to a quoted name, or to a
 * braced expression holding one, or a palette's Mantine variable. */
const COLOUR_NAME = new RegExp(
  `\\b(?:c|color|bg)\\s*[=:]\\s*(?:["'\`]|\\{[^}]*?["'\`])${PALETTE}(?![\\w-])|--mantine-color-${PALETTE}\\b`,
);

/** A size written as a rem string: `fz="0.875rem"`, `size='1rem'`, `fz={"1rem"}`, `fontSize: '1.25rem'`, `lineHeight: "1.5rem"`. */
const REM_SIZE = /\b(?:fz|size|fontSize|lh|lineHeight)['"]?\s*[=:]\s*(?:\{\s*)?["'`]\s*[0-9.]+rem/;

/** The muted grey named as a word: `c="dimmed"`, or a braced expression holding it. `TYPE.caption` (`Caption`) is the one place it is written. */
const DIMMED = /\bc\s*=\s*(?:["']|\{[^}]*["'`])dimmed["'`]/;

/** A length written in px: `12px`, `-4px`, `1.5px`; not a variable's name (`--credo-fs-0_875rem`) or a spaced number in a comment (`12 px`). */
const PX = /(?<![\w-])-?[0-9]+(?:\.[0-9]+)?px\b/;

/** `Intl` written as a formatter: `new Intl.NumberFormat(...)`, or called without `new`. */
const INTL = /\bIntl\.[A-Z]/;

/** The places that write a number, a day, a time or a text's order by `Intl`. */
const FORMAT_PLACES = ['day.ts', 'number.ts', 'order.ts'];

describe('The stylesheets', () => {
  it('No stylesheet outside the design system writes a colour of its own', () => {
    const all = globSync('**/*.module.css', { cwd: SRC });
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(all.length).toBeGreaterThanOrEqual(4);
    const own = all.filter((path) => !path.startsWith('design-system/'));
    expect(own.length).toBeGreaterThanOrEqual(1);
    const written = own.filter((path) => COLOUR.test(readFileSync(`${SRC}/${path}`, 'utf8')));
    expect(written).toEqual([]);
  });

  it('No stylesheet composes a class from a file; a component imports that stylesheet itself', () => {
    // Vite makes the composed declaration with no source file, and PostCSS then warns in every build.
    const all = globSync('**/*.module.css', { cwd: SRC });
    expect(all.length).toBeGreaterThanOrEqual(4);
    const composed = /composes\s*:[^;}]*\bfrom\s*['"]/;
    expect(all.filter((path) => composed.test(readFileSync(`${SRC}/${path}`, 'utf8')))).toEqual([]);
  });
});

describe('The shades', () => {
  it('No stylesheet or script outside the design system names a numbered shade', () => {
    const all = globSync('**/*.{css,ts,tsx}', { cwd: SRC });
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(all.some((path) => path.endsWith('.module.css'))).toBe(true);
    expect(all.some((path) => path.endsWith('.tsx'))).toBe(true);
    const own = all.filter(
      (path) =>
        !path.startsWith('design-system/') &&
        !path.startsWith('mock/') &&
        !/\.test\.tsx?$/.test(path),
    );
    expect(own.length).toBeGreaterThanOrEqual(50);
    const named = own.filter((path) => SHADE.test(readFileSync(`${SRC}/${path}`, 'utf8')));
    expect(named).toEqual([]);
  });
});

describe('The colour names', () => {
  it('No screen names a colour by a palette; the design system, its parts and the mock may', () => {
    const all = globSync('**/*.{css,ts,tsx}', { cwd: SRC });
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(all.some((path) => path.endsWith('.module.css'))).toBe(true);
    expect(all.some((path) => path.endsWith('.tsx'))).toBe(true);
    const own = all.filter(
      (path) =>
        !path.startsWith('design-system/') &&
        !path.startsWith('mock/') &&
        !path.startsWith('components/') &&
        !/\.test\.tsx?$/.test(path),
    );
    expect(own.length).toBeGreaterThanOrEqual(50);
    const named = own.filter((path) => COLOUR_NAME.test(readFileSync(`${SRC}/${path}`, 'utf8')));
    expect(named).toEqual([]);
  });

  it('the pattern refuses an attribute, a braced condition, a style key and a variable, and passes a tone', () => {
    for (const form of [
      '<Text c="red">',
      "<Badge color='yellow'>",
      "<Badge color={row.odd ? 'green' : 'gray'}>",
      '<Text c={`orange`}>',
      "{ color: 'blue' }",
      "{ bg: 'brand' }",
      'color: var(--mantine-color-red);',
      '<Text c="brand.6">',
    ])
      expect(COLOUR_NAME.test(form), form).toBe(true);
    for (const form of [
      '<Text c={TONES.danger}>',
      '<Badge color={TONES[tone]}>',
      '<Text c="dimmed">',
      '<Text {...TYPE.caption}>',
      '<Avatar color="initials">',
      "head(classes.brand, 'brand')",
      'color: var(--mantine-color-body);',
      "<Text color={ROLES['brand-text']}>",
    ])
      expect(COLOUR_NAME.test(form), form).toBe(false);
  });
});

describe('The weights and sizes', () => {
  it('No stylesheet or script outside the design system writes a weight or size as a number', () => {
    const all = globSync('**/*.{css,ts,tsx}', { cwd: SRC });
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(all.some((path) => path.endsWith('.module.css'))).toBe(true);
    expect(all.some((path) => path.endsWith('.tsx'))).toBe(true);
    const own = all.filter(
      (path) =>
        !path.startsWith('design-system/') &&
        !path.startsWith('mock/') &&
        !/\.test\.tsx?$/.test(path),
    );
    expect(own.length).toBeGreaterThanOrEqual(50);
    const written = own.filter((path) => TYPE_NUMBER.test(readFileSync(`${SRC}/${path}`, 'utf8')));
    expect(written).toEqual([]);
  });

  it('the pattern refuses each form, and not a name or a variable', () => {
    for (const form of [
      '<Text fw={600}>',
      '<Text fw={ 600 }>',
      '<Text fz={12}>',
      '{ fontWeight: 600 }',
      "{ fontSize: '14px' }",
      "{ 'fontSize': 14 }",
      'font-weight: 600;',
      'font-size: 14px;',
    ])
      expect(TYPE_NUMBER.test(form), form).toBe(true);
    for (const form of [
      '<Text fw={WEIGHTS.label}>',
      '<Text fz="xs">',
      'font-weight: var(--credo-weight-label);',
      'font-size: var(--credo-chip-size);',
      '{ fontWeight: WEIGHTS.title }',
    ])
      expect(TYPE_NUMBER.test(form), form).toBe(false);
  });
});

describe('The sizes in rem', () => {
  it('No screen writes a size as a rem string; a size is a `TYPE` style or a size name', () => {
    const all = globSync('**/*.{ts,tsx}', { cwd: SRC });
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(all.some((path) => path.endsWith('.tsx'))).toBe(true);
    const own = all.filter(
      (path) =>
        !path.startsWith('design-system/') &&
        !path.startsWith('mock/') &&
        !/\.test\.tsx?$/.test(path),
    );
    expect(own.length).toBeGreaterThanOrEqual(50);
    const written = own.filter((path) => REM_SIZE.test(readFileSync(`${SRC}/${path}`, 'utf8')));
    expect(written).toEqual([]);
  });

  it('the pattern refuses each form, and not a name, a padding or a variable', () => {
    for (const form of [
      '<Text fz="0.875rem">',
      "<Text size='1rem'>",
      '<Text fz={"1rem"}>',
      '<Text fz={ `1.25rem` }>',
      "{ fontSize: '1.25rem' }",
      '{ \'lineHeight\': "1.5rem" }',
      '<Text lh="1.5rem">',
    ])
      expect(REM_SIZE.test(form), form).toBe(true);
    for (const form of [
      '<Text fz="sm">',
      '<Text size="xs">',
      "{ padding: '0.5rem 1rem' }",
      'font-size: var(--credo-fs-1rem);',
      '<Text fz={TYPE.caption.size}>',
    ])
      expect(REM_SIZE.test(form), form).toBe(false);
  });
});

describe('The muted grey', () => {
  it('No page or part writes `c="dimmed"`; a note is a `Caption`, a muted word the `TYPE` style', () => {
    const all = globSync('{pages,parts}/**/*.tsx', { cwd: SRC });
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(all.some((path) => path.startsWith('pages/'))).toBe(true);
    expect(all.some((path) => path.startsWith('parts/'))).toBe(true);
    const own = all.filter((path) => !/\.test\.tsx?$/.test(path));
    expect(own.length).toBeGreaterThanOrEqual(50);
    const written = own.filter((path) => DIMMED.test(readFileSync(`${SRC}/${path}`, 'utf8')));
    expect(written).toEqual([]);
  });

  it('the pattern refuses the attribute and a braced condition, and not the style it is read from', () => {
    for (const form of [
      '<Text c="dimmed">',
      "<Text c='dimmed'>",
      "<Text c={failed ? TONES.danger : 'dimmed'}>",
      "<Text c={cancelled ? 'dimmed' : undefined}>",
    ])
      expect(DIMMED.test(form), form).toBe(true);
    for (const form of [
      '<Text {...TYPE.caption}>',
      '<Text c={failed ? TONES.danger : TYPE.caption.c}>',
      '<Text c={TONES.danger}>',
      '<Text fs="dimmedItalic">',
      '// a cancelled one dimmed',
    ])
      expect(DIMMED.test(form), form).toBe(false);
  });
});

describe('The lengths in px', () => {
  it('No page or part stylesheet writes a length in px; it reads `var(--credo-px-<number>)`', () => {
    const all = globSync('{pages,parts}/**/*.module.css', { cwd: SRC });
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(all.some((path) => path.startsWith('pages/'))).toBe(true);
    expect(all.some((path) => path.startsWith('parts/'))).toBe(true);
    expect(all.length).toBeGreaterThanOrEqual(20);
    const written = all.filter((path) => PX.test(readFileSync(`${SRC}/${path}`, 'utf8')));
    expect(written).toEqual([]);
  });

  it('the numbered lengths are the small steps, 72 px at most; a wider length is a name in `SIZES`', () => {
    const frame: Record<string, string> = FRAME_VALUES;
    const numbered = Object.keys(frame).filter((name) => name.startsWith('px-'));
    // A key list that lost its prefix would quiet the check below.
    expect(numbered.length).toBeGreaterThan(20);
    for (const name of numbered) {
      expect(Number(name.slice(3).replace('_', '.')), name).toBeLessThanOrEqual(72);
    }
    // No stylesheet reads a numbered length wider than that.
    const wide = globSync('{pages,parts}/**/*.module.css', { cwd: SRC }).filter((path) =>
      [...readFileSync(`${SRC}/${path}`, 'utf8').matchAll(/--credo-px-([0-9_]+)/g)].some(
        (found) => Number(found[1].replace('_', '.')) > 72,
      ),
    );
    expect(wide).toEqual([]);
    // Each sized name is read by its stylesheet and holds its `SIZES` value.
    expect(frame['size-notes-day']).toBe(`${SIZES.notesDay}px`);
    expect(frame['size-flow-main']).toBe(`${SIZES.flowMain}px`);
  });

  it('the pattern refuses each form of a length, and not a variable, a name or a spaced number', () => {
    for (const form of [
      'gap: 12px;',
      'margin: 4px 0 -4px;',
      'border: 1.5px solid red;',
      'width: calc(28px * var(--credo-scale, 1));',
      'grid-template-columns: repeat(auto-fill, 44px);',
    ])
      expect(PX.test(form), form).toBe(true);
    for (const form of [
      'gap: var(--credo-px-12);',
      'font-size: var(--credo-fs-0_875rem);',
      'margin: calc(-1 * var(--credo-px-4));',
      '/* a card of 280 px */',
      'width: 12rem;',
    ])
      expect(PX.test(form), form).toBe(false);
  });
});

/** A text size in a stylesheet that would not grow with "Cỡ chữ": one in px, or a token that holds px. */
const fixedSizes = (css: string) => {
  const frame: Record<string, string> = FRAME_VALUES;
  return [...css.matchAll(/(?<![\w-])font(?:-size)?\s*:\s*([^;{}]+)/g)]
    .map(([, value]) => value)
    .filter(
      (value) =>
        PX.test(value) ||
        [...value.matchAll(/--credo-([\w-]+)/g)].some(([, name]) => PX.test(frame[name] ?? '')),
    );
};

/** A text size in px typed in a script: `fz="14px"`, `fontSize: '14px'`. */
const PX_SIZE = /\b(?:fz|fontSize)['"]?\s*[=:]\s*(?:\{\s*)?["'`]\s*[0-9.]+px/;

describe('The text sizes', () => {
  it('No component, page, part or frame writes a text size in px, so that each grows with the text size', () => {
    const all = globSync('{components,pages,parts,frame}/**/*.{css,ts,tsx}', { cwd: SRC });
    const own = all.filter((path) => !/\.test\.tsx?$/.test(path));
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(own.some((path) => path.startsWith('components/') && path.endsWith('.css'))).toBe(true);
    const fixed = own.filter((path) => {
      const text = readFileSync(`${SRC}/${path}`, 'utf8');
      return path.endsWith('.css') ? fixedSizes(text).length > 0 : PX_SIZE.test(text);
    });
    expect(fixed).toEqual([]);
  });

  it('every `fs-` token is in rem', () => {
    const sizes = Object.entries(FRAME_VALUES).filter(([name]) => name.startsWith('fs-'));
    // A key list that lost its prefix would quiet the check below.
    expect(sizes.length).toBeGreaterThan(5);
    expect(sizes.filter(([, value]) => !/^[0-9.]+rem$/.test(value))).toEqual([]);
  });

  it('the patterns refuse a size in px by each way, and not a rem or a variable of rem', () => {
    for (const css of [
      'font-size: 14px;',
      'font: 600 14px/1 sans-serif;',
      'font-size: var(--credo-px-14);',
    ])
      expect(fixedSizes(css), css).toHaveLength(1);
    for (const css of [
      'font-size: var(--credo-fs-1rem);',
      'font-size: inherit;',
      'font-weight: 600;',
    ])
      expect(fixedSizes(css), css).toEqual([]);
    expect(PX_SIZE.test('<Text fz="14px">')).toBe(true);
    expect(PX_SIZE.test("{ fontSize: '0.875rem' }")).toBe(false);
  });
});

describe('The formats', () => {
  it('No screen writes `new Intl`; a number, a day and a time are written by `number.ts` and `day.ts`', () => {
    const all = globSync('**/*.{ts,tsx}', { cwd: SRC });
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(all.some((path) => path.endsWith('.tsx'))).toBe(true);
    expect(all).toContain('day.ts');
    expect(all).toContain('number.ts');
    const own = all.filter(
      (path) =>
        !path.startsWith('mock/') && !/\.test\.tsx?$/.test(path) && !FORMAT_PLACES.includes(path),
    );
    expect(own.length).toBeGreaterThanOrEqual(50);
    const written = own.filter((path) => INTL.test(readFileSync(`${SRC}/${path}`, 'utf8')));
    expect(written).toEqual([]);
  });

  it('the pattern refuses each form of `Intl`, and not a word that holds it', () => {
    for (const form of [
      'new Intl.NumberFormat(language)',
      'new Intl.DateTimeFormat(locale, {})',
      'new  Intl.PluralRules(language)',
      'Intl.NumberFormat(language)',
    ])
      expect(INTL.test(form), form).toBe(true);
    for (const form of ['Internal notes', 'an Intl-free word', 'const intl = 1'])
      expect(INTL.test(form), form).toBe(false);
  });
});

describe('The markup', () => {
  it('No app file sets markup from a string; the company name is built as elements by BrandName', () => {
    const all = globSync('**/*.{ts,tsx}', { cwd: SRC });
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(all.some((path) => path.endsWith('.tsx'))).toBe(true);
    expect(all).toContain('components/atoms/BrandName.tsx');
    const own = all.filter((path) => !/\.test\.tsx?$/.test(path));
    expect(own.length).toBeGreaterThanOrEqual(50);
    const written = own.filter((path) => MARKUP.test(readFileSync(`${SRC}/${path}`, 'utf8')));
    expect(written).toEqual([]);
  });

  it('the pattern refuses each way to set markup, and not a read of it or a word that holds one', () => {
    for (const form of [
      '<div dangerouslySetInnerHTML={{ __html: x }} />',
      'node.innerHTML = x;',
      'node.innerHTML=x',
      'node.outerHTML = x',
      'node.innerHTML += x',
      'node.insertAdjacentHTML("beforeend", x)',
    ])
      expect(MARKUP.test(form), form).toBe(true);
    for (const form of [
      'expect(node.innerHTML).toBe(x)',
      'const html = node.innerHTML;',
      'if (node.innerHTML === x) return',
      'innerHtml',
    ])
      expect(MARKUP.test(form), form).toBe(false);
  });
});
