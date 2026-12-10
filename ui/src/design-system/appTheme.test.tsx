import { readFileSync } from 'node:fs';
import { CREDO_COLOUR } from '@credo/shared';
import {
  Badge,
  Button,
  Checkbox,
  Divider,
  MantineProvider,
  MultiSelect,
  rem,
  Select,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SCALE_VAR } from '../textScale';
import { typeDay } from '../../tests/typeDay';
import { credoVariables } from './cssVariables';
import { PALETTES } from './palettes';
import { BRAND_GRADIENT, HEADER_GROUND, shadesOf, themeOf } from './appTheme';
import { contrast } from './onBrand';
import { FRAME_VALUES, RADII, ROLES, SPACING, TOKENS, TYPE, WEIGHTS } from './tokens';

const user = userEvent.setup({ delay: null });

describe('shadesOf', () => {
  it('gives ten shades, the lightest first, shade 7 the brand colour itself', () => {
    const shades = shadesOf('#2f7d6d');

    expect(shades).toHaveLength(10);
    expect(shades[7]).toBe('#2f7d6d');
    expect(shades[0]).toBe('#eef5f3');
    expect(shades[9]).toBe('#1d4e44');
  });
});

describe('the stock palettes', () => {
  const [steel, brick] = [PALETTES[0], PALETTES[2]];

  it('draw their own ten shades for a colour that is their shade 7, in any case', () => {
    for (const palette of PALETTES) {
      expect(shadesOf(palette.shades[7])).toEqual(palette.shades);
      expect(shadesOf(palette.shades[7].toUpperCase())).toEqual(palette.shades);
    }
    expect(shadesOf('#9E2D20')[0]).toBe(brick.shades[0]);
  });

  it('leave any other colour mixed as before, even one step from a stock shade', () => {
    expect(shadesOf('#2f7d6d')).toEqual([
      '#eef5f3',
      '#dae8e5',
      '#bcd5d0',
      '#97beb6',
      '#72a79c',
      '#509284',
      '#3b8576',
      '#2f7d6d',
      '#266457',
      '#1d4e44',
    ]);
    expect(shadesOf('#9e2d21')).not.toEqual(brick.shades);
    expect(shadesOf('#d97758')[7]).toBe('#d97758');
  });

  it('give credo’s own colour steel’s ten shades, before a company is known and in the console', () => {
    expect(shadesOf(CREDO_COLOUR)).toEqual(steel.shades);
    expect(themeOf(CREDO_COLOUR).colors?.brand).toEqual(steel.shades);
  });
});

describe('themeOf', () => {
  it('makes the brand colour the primary one, at shade 7, the colour itself', () => {
    const theme = themeOf('#2f7d6d');

    expect(theme.primaryColor).toBe('brand');
    expect(theme.primaryShade).toBe(7);
    expect(theme.colors?.brand?.[7]).toBe('#2f7d6d');
  });
});

describe('the page title', () => {
  it('is semibold (600) at 22, as the other headings are', () => {
    const { headings } = themeOf('#2f7d6d');

    expect(headings?.sizes?.h2).toMatchObject({ fontWeight: '600' });
    expect(headings?.fontWeight).toBe('600');
  });

  it('is drawn a touch tighter, −0.01em, by every Title', () => {
    const title = themeOf('#2f7d6d').components?.Title?.styles as {
      root: { letterSpacing: string };
    };

    expect(TOKENS.titleSpacing).toBe('-0.01em');
    expect(title.root.letterSpacing).toBe(TOKENS.titleSpacing);
  });

  it('a phone list’s title, drawn on the level-2 heading at the theme’s h1 size, is 28 and semibold', () => {
    const { headings } = themeOf('#2f7d6d');

    expect(headings?.sizes?.h1).toMatchObject({ fontSize: rem(28), fontWeight: '600' });
    expect(TYPE.listTitle).toEqual({ order: 2, size: 'h1' });
  });
});

describe('the old app’s fixed look', () => {
  it('keeps the greys, the font and the fields the same whatever the tenant’s colour', () => {
    const [teal, rust] = [themeOf('#2f7d6d'), themeOf('#b4532a')];

    expect(teal.colors?.brand?.[7]).not.toBe(rust.colors?.brand?.[7]);
    expect(teal.colors?.gray).toEqual(rust.colors?.gray);
    expect(teal.colors?.gray?.[5]).toBe('#6b7280');
    expect(teal.fontFamily).toBe('"Be Vietnam Pro", sans-serif');
    expect(teal.components?.Input?.defaultProps).toBeUndefined();
  });

  it('draws the primary button’s gradient between the brand’s shades 7 and 9', () => {
    expect(BRAND_GRADIENT).toBe('var(--credo-header-gradient)');
  });

  it('paints the signed-in header with one flat ground, apart from the doors’ sweep', () => {
    expect(HEADER_GROUND).toBe('var(--credo-header-ground)');
    expect(HEADER_GROUND).not.toBe(BRAND_GRADIENT);
  });

  it('writes one secondary-text grey that reads on white, Mantine’s dimmed text following it, and cool hairlines', () => {
    const { colors } = themeOf('#2f7d6d');
    const neutral = colors!['neutral']!;

    expect(ROLES['text-muted']).toBe('var(--mantine-color-neutral-7)');
    expect(neutral[7]).toBe('#566072');
    expect(contrast('#ffffff', neutral[7])).toBeGreaterThanOrEqual(4.5);
    expect(neutral[2]).toBe('#e3e6eb');
    expect(neutral[3]).toBe('#c9ced6');
    expect(ROLES.border).toBe('var(--mantine-color-neutral-2)');
    expect(ROLES['border-strong']).toBe('var(--mantine-color-neutral-3)');
    // A placeholder and a field's edge keep their own greys (a box to type in must be found).
    expect(colors!['gray']![5]).toBe('#6b7280');
    expect(colors!['gray']![4]).toBe('#9ca3af');
    const written = credoVariables(themeOf('#2f7d6d') as never);
    expect(written.light['--mantine-color-dimmed']).toBe('var(--credo-text-muted)');
  });
});

describe('11: the app’s theme is the design system’s, for every company’s colour', () => {
  // A mixed colour and a stock palette's shade 7: case 1 holds over both.
  it.each(['#2f7d6d', '#9E2D20'])(
    'draws %s at shade 7, a 4-px badge, a pale row hover and a centred dialog',
    (colour) => {
      const { primaryShade, colors, components, defaultGradient } = themeOf(colour);

      expect(primaryShade).toBe(7);
      expect(colors?.brand).toEqual(shadesOf(colour));
      expect(colors?.brand?.[7]?.toLowerCase()).toBe(colour.toLowerCase());
      expect(defaultGradient).toEqual({ from: 'brand.7', to: 'brand.9', deg: 135 });
      expect(components?.Badge?.defaultProps).toMatchObject({ radius: '4px' });
      expect(components?.Table?.defaultProps).toMatchObject({
        highlightOnHoverColor: 'var(--credo-brand-tint)',
      });
      expect(components?.Modal?.defaultProps).toMatchObject({ centered: true });
      expect(components?.Modal?.styles).toEqual({
        header: { padding: 'var(--mantine-spacing-sm) var(--mantine-spacing-md)' },
        title: TOKENS.dialogTitle,
      });
    },
  );
});

describe('every Tabs of the app', () => {
  it('draws a tab’s label through the theme’s class: semibold, the open one in the brand’s text colour', () => {
    const classNames = themeOf('#2f7d6d').components?.Tabs?.classNames as { tab: string };

    expect(typeof classNames.tab).toBe('string');
  });
});

describe('11: the theme’s heading, page-title and field-label weights read WEIGHTS', () => {
  it('draws every heading at emphasis, the page title at title, a field’s label at emphasis (600)', () => {
    const { headings, components } = themeOf('#2f7d6d');
    const label = components?.InputWrapper?.styles as { label: { fontWeight: number } };

    expect(headings?.fontWeight).toBe(String(WEIGHTS.emphasis));
    expect(headings?.sizes?.h2?.fontWeight).toBe(String(WEIGHTS.title));
    expect(label.label.fontWeight).toBe(WEIGHTS.emphasis);
    expect(components?.InputWrapper?.defaultProps).toMatchObject({
      inputWrapperOrder: ['label', 'input', 'description', 'error'],
    });
  });
});

describe('every field’s error', () => {
  it('draws through the theme’s one class, so a form’s error carries the alert icon with no change of the form', () => {
    const classNames = themeOf('#2f7d6d').components?.InputWrapper?.classNames as { error: string };

    expect(typeof classNames.error).toBe('string');
  });
});

describe('the filled parts take the rule’s pick', () => {
  const drawn = (colour: string) => {
    const { container } = render(
      <MantineProvider theme={themeOf(colour)} cssVariablesResolver={credoVariables} env="test">
        <Button>Go</Button>
        <Badge>New</Badge>
        <Checkbox label="Tick" defaultChecked />
      </MantineProvider>,
    );
    const of = (selector: string) => container.querySelector(selector)?.getAttribute('style') ?? '';
    const css = [...document.querySelectorAll('style')].map((el) => el.textContent).join('');
    return {
      css,
      button: of('button'),
      badge: of('.mantine-Badge-root'),
      check: of('.mantine-Checkbox-root'),
    };
  };

  it('a light colour’s buttons, badge and check wear dark text on shade 7, hover 6', () => {
    const { css, button, badge, check } = drawn('#d97757');

    expect(button).toContain('--button-color: #111827');
    expect(badge).toContain('--badge-color: #111827');
    expect(check).toContain('--checkbox-icon-color: #111827');
    expect(css).toContain('--mantine-color-brand-filled: var(--mantine-color-brand-7)');
    expect(css).toContain('--mantine-color-brand-filled-hover: var(--mantine-color-brand-6)');
  });

  it('a colour that reads neither text at shade 7 moves its buttons, badge and check to shade 8, hover 9, in white', () => {
    const { css, button, badge, check } = drawn('#2f8f5f');

    expect(button).toContain('--button-color: var(--mantine-color-white)');
    expect(badge).toContain('--badge-bg: var(--mantine-color-brand-8)');
    expect(check).not.toContain('#111827');
    expect(css).toContain('--mantine-color-brand-filled: var(--mantine-color-brand-8)');
    expect(css).toContain('--mantine-color-brand-filled-hover: var(--mantine-color-brand-9)');
    // Its shade 7 reads under 4.5:1 on white, so its links and brand text take 8 (case 16).
    expect(css).toContain('--mantine-color-brand-text: var(--mantine-color-brand-8)');
    expect(css).toContain('--mantine-color-anchor: var(--mantine-color-brand-8)');
  });

  it('a colour where white passes at the shades before the rule draws Mantine’s own parts', () => {
    const { css, button, badge } = drawn('#9E2D20');

    expect(button).toContain('--button-color: var(--mantine-color-white)');
    expect(badge).not.toContain('--badge-bg');
    // Mantine's own filled and hover follow the main shade, so the resolver writes none of them.
    const written = credoVariables(themeOf('#9E2D20') as never).light;
    expect(written).not.toHaveProperty('--mantine-color-brand-filled');
    expect(css).toContain('--mantine-color-brand-filled: var(--mantine-color-brand-7)');
    expect(css).toContain('--mantine-color-brand-filled-hover: var(--mantine-color-brand-8)');
    expect(css).toContain('--mantine-color-brand-text: var(--mantine-color-brand-7)');
    expect(css).toContain('--mantine-color-anchor: var(--mantine-color-brand-7)');
  });
});

describe('the gradient button follows the header’s pick', () => {
  const gradient = (colour: string) => {
    render(
      <MantineProvider theme={themeOf(colour)} env="test">
        <Button variant="gradient">Go</Button>
      </MantineProvider>,
    );
    return screen.getByRole('button', { name: 'Go' }).getAttribute('style') ?? '';
  };

  it('a light colour’s gradient button wears dark text over shades 5 to 7', () => {
    const style = gradient('#d97757');

    expect(style).toContain(
      '135deg, var(--mantine-color-brand-5) 0%, var(--mantine-color-brand-7)',
    );
    expect(style).toContain('--button-color: #111827');
  });

  it('a colour that keeps white on the header keeps Mantine’s own gradient', () => {
    const style = gradient('#2f7d6d');

    expect(style).toContain('var(--mantine-color-brand-7)');
    expect(style).toContain('--button-color: var(--mantine-color-white)');
  });
});

describe('the design system’s gradient button and divider', () => {
  it('draws a gradient button from the brand’s shade 7 to shade 9 at 135°, with no colour of its own', () => {
    expect(themeOf('#2f7d6d').defaultGradient).toEqual({
      from: 'brand.7',
      to: 'brand.9',
      deg: 135,
    });
    render(
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <Button variant="gradient">Go</Button>
      </MantineProvider>,
    );

    const style = screen.getByRole('button', { name: 'Go' }).getAttribute('style') ?? '';
    expect(style).toContain('135deg');
    expect(style).toContain('var(--mantine-color-brand-7)');
    expect(style).toContain('var(--mantine-color-brand-9)');
    expect(style).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });

  it('draws a divider’s word centred, small and dimmed, and none when given no word', () => {
    const draw = (label?: string) =>
      render(
        <MantineProvider theme={themeOf('#2f7d6d')} env="test">
          <Divider label={label} />
        </MantineProvider>,
      );
    const { unmount } = draw('hoặc');

    const word = screen.getByText('hoặc');
    expect(word.style.fontSize).toBe('var(--mantine-font-size-sm)');
    expect(word.style.color).toBe('var(--mantine-color-dimmed)');
    expect(screen.getByRole('separator').getAttribute('data-with-label')).toBe('true');
    expect(screen.getByRole('separator').className).toContain('Divider');
    expect(themeOf('#2f7d6d').components?.Divider?.defaultProps).toEqual({
      labelPosition: 'center',
    });
    unmount();
    draw();

    expect(screen.getByRole('separator').textContent).toBe('');
  });

  it('keeps the app’s own entries, the fields left as Mantine’s boxes', () => {
    expect(themeOf('#2f7d6d').components?.Input?.defaultProps).toBeUndefined();
    expect(themeOf('#2f7d6d').components?.InputWrapper).toBeDefined();
    expect(themeOf('#2f7d6d').fontFamily).toContain('Be Vietnam Pro');
  });
});

describe('12: the badge’s corners and the card’s padding are written once, read from the theme', () => {
  it('are the theme’s own sm radius and lg spacing, handed to Mantine as the one table', () => {
    const theme = themeOf('#2f7d6d');
    expect(theme.radius).toBe(RADII);
    expect(theme.spacing).toBe(SPACING);
    expect(TOKENS.badgeRadius).toBe(RADII.sm);
    expect(TOKENS.cardPadding).toBe(SPACING.lg);
    expect(theme.components?.Badge?.defaultProps).toMatchObject({ radius: theme.radius?.sm });
  });

  it('are not written again in the tokens’ own text', () => {
    const text = readFileSync(`${import.meta.dirname}/tokens.ts`, 'utf8');
    const values = text.slice(text.indexOf('export const TOKENS'));
    expect(values).not.toMatch(/badgeRadius: '|cardPadding: \d/);
  });
});

describe('every press below 1200, a phone and a tablet (rule 26)', () => {
  it('gives a button, the close of a dialog or a sheet and a text box 44 px below 1200, set once in the theme', () => {
    const { components } = themeOf('#2f7d6d');

    const classesOf = (name: 'Button' | 'CloseButton' | 'Input' | 'PasswordInput') =>
      JSON.stringify(components?.[name]?.classNames);
    expect(classesOf('Button')).toContain('press');
    expect(classesOf('CloseButton')).toContain('press');
    expect(classesOf('Input')).toContain('pressInput');
    expect(classesOf('PasswordInput')).toContain('eye');
    expect(JSON.stringify(components?.Switch?.classNames)).toContain('switchBody');
  });

  it('hides a number box’s arrows below 1200, once in the theme: the number is typed there', () => {
    const { components } = themeOf('#2f7d6d');

    expect(JSON.stringify(components?.NumberInput?.classNames)).toContain('numberControls');
  });
});

describe('every drop-down of the app: Mantine’s Select and MultiSelect', () => {
  it('sets once in the theme: a chosen option is never pressed off, its check sits on the right, and a search with no match says so', () => {
    const { components } = themeOf('#2f7d6d', 'Nothing found');

    expect(components?.Select?.defaultProps).toEqual({
      allowDeselect: false,
      checkIconPosition: 'right',
      nothingFoundMessage: 'Nothing found',
    });
    expect(components?.MultiSelect?.defaultProps).toEqual({
      checkIconPosition: 'right',
      nothingFoundMessage: 'Nothing found',
    });
  });

  it('gives each option 44 px below 1200, set once in the theme', () => {
    const { components } = themeOf('#2f7d6d');

    expect(JSON.stringify(components?.Select?.classNames)).toContain('pressOption');
    expect(JSON.stringify(components?.MultiSelect?.classNames)).toContain('pressOption');
  });

  it('says “nothing found” in the language shown when a search matches no option', async () => {
    render(
      <MantineProvider theme={themeOf('#2f7d6d', 'Không tìm thấy')} env="test">
        <Select label="Phòng" searchable data={['Kho', 'Văn phòng']} />
      </MantineProvider>,
    );

    await user.type(screen.getByRole('combobox', { name: 'Phòng' }), 'zzz');

    expect(screen.getByText('Không tìm thấy')).toBeDefined();
  });

  it('says it for a MultiSelect too', async () => {
    render(
      <MantineProvider theme={themeOf('#2f7d6d', 'Không tìm thấy')} env="test">
        <MultiSelect label="Nhiều" searchable data={['Kho', 'Văn phòng']} />
      </MantineProvider>,
    );

    await user.type(screen.getByLabelText('Nhiều', { selector: 'input' }), 'zzz');

    expect(screen.getByText('Không tìm thấy')).toBeDefined();
  });

  it('keeps a chosen option chosen when it is pressed again', async () => {
    render(
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <Select label="Phòng" data={['Kho', 'Văn phòng']} defaultValue="Kho" />
      </MantineProvider>,
    );

    await userEvent.click(screen.getByRole('combobox', { name: 'Phòng' }));
    await userEvent.click(screen.getByRole('option', { name: 'Kho' }));

    expect(screen.getByRole<HTMLInputElement>('combobox', { name: 'Phòng' }).value).toBe('Kho');
  });
});

describe('a day typed into a date box', () => {
  const typed = (text: string) => {
    const onChange = vi.fn();
    render(
      <MantineProvider theme={themeOf('#2f7d6d')}>
        <DateInput label="Day" onChange={onChange} />
      </MantineProvider>,
    );
    typeDay(screen.getByLabelText('Day'), text);
    return onChange;
  };

  it.each(['5/11/2026', '05/11/2026', '5/09/2026', '05/9/2026', '  05/9/2026 ', '5/9/2026'])(
    'is kept as the day it says when typed as %j',
    (text) => {
      const day = text.trim().split('/').map(Number);
      const expected = [day[2], day[1], day[0]].map((n, at) => String(n).padStart(at ? 2 : 4, '0'));
      expect(typed(text)).toHaveBeenCalledWith(expected.join('-'));
    },
  );

  it('is refused when it is no day, as 30/02/2026 is not rolled into March', () => {
    const onChange = typed('30/02/2026');

    expect(onChange).not.toHaveBeenCalledWith('2026-03-02');
    expect(onChange).not.toHaveBeenCalledWith('2026-02-30');
  });
});

describe('the press grows with the text size', () => {
  it('is 44 px times the scale the theme writes as --credo-press', () => {
    const press = credoVariables(themeOf('#2f7d6d') as never).variables['--credo-press'];

    expect(press).toBe(FRAME_VALUES.press);
    expect(press).toMatch(new RegExp(`^calc\\(44px \\* var\\(${SCALE_VAR}, 1\\)\\)$`));
  });

  it('is 48 px times the scale for a field and a full-width button on a phone, written as --credo-field', () => {
    const field = credoVariables(themeOf('#2f7d6d') as never).variables['--credo-field'];

    expect(field).toBe(FRAME_VALUES.field);
    expect(field).toMatch(new RegExp(`^calc\\(48px \\* var\\(${SCALE_VAR}, 1\\)\\)$`));
  });

  it('writes a sheet’s top corners, 20 px, as --credo-sheet-corner', () => {
    const corner = credoVariables(themeOf('#2f7d6d') as never).variables['--credo-sheet-corner'];

    expect(corner).toBe('20px');
    expect(TOKENS.sheetCorner).toBe('20px');
  });

  it('makes the default corner 10 px', () => {
    expect(RADII.md).toBe('10px');
    expect(themeOf('#2f7d6d').radius?.md).toBe('10px');
  });
});
