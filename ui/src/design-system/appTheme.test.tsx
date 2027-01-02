import { CREDO_COLOUR } from '@credo/shared';
import {
  Badge,
  Button,
  Checkbox,
  Divider,
  MantineProvider,
  MultiSelect,
  Select,
  Textarea,
  TextInput,
} from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SCALE_VAR } from '../textScale';
import { seeded } from '../../tests/seeded';
import { typeDay } from '../../tests/typeDay';
import { buildPalette, contrast, tenOf } from './brandPalette';
import { credoVariables } from './cssVariables';
import { PALETTES, paletteOfColour } from './palettes';
import { BRAND_GRADIENT, HEADER_GROUND, themeOf } from './appTheme';
import classes from './theme.module.css';
import { deptColour, FRAME_VALUES, RADII, SPACING, TOKENS, TYPE, WEIGHTS } from './tokens';
import { typedOptions } from '../listSearch';

const user = userEvent.setup({ delay: null });

describe('tenOf', () => {
  it('gives ten shades, the lightest first, shade 7 the brand colour itself', () => {
    const shades = tenOf('#2f7d6d');

    expect(shades).toHaveLength(10);
    expect(shades[7]).toBe('#2f7d6d');
    expect(shades[0]).toBe('#e1f3ee');
    expect(shades[9]).toBe('#1e5449');
    expect(shades).toBe(tenOf('#2f7d6d'));
  });
});

describe('the stock palettes', () => {
  const [steel, brick] = [PALETTES[0], PALETTES[2]];

  it('draw their own ten shades for a colour that is their shade 7, in any case', () => {
    for (const palette of PALETTES) {
      expect(tenOf(palette.shades[7])).toEqual(palette.shades);
      expect(tenOf(palette.shades[7].toUpperCase())).toEqual(palette.shades);
    }
    expect(tenOf('#9E2D20')[0]).toBe(brick.shades[0]);
  });

  it('make any other colour by the same rule from its own colour, even one step from a stock shade', () => {
    expect(tenOf('#2f7d6d')).toEqual([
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
    ]);
    expect(tenOf('#9e2d21')).not.toEqual(brick.shades);
    expect(tenOf('#d97758')[7]).toBe('#d97758');
  });

  it('are found by their colour, in any case, and no other colour is one', () => {
    for (const palette of PALETTES) {
      expect(paletteOfColour(palette.shades[7])).toBe(palette);
      expect(paletteOfColour(palette.shades[7].toUpperCase())).toBe(palette);
    }
    expect(paletteOfColour('#9e2d21')).toBeUndefined();
    expect(PALETTES.map((palette) => palette.shades[7])).toEqual([
      '#3e618c',
      '#047857',
      '#9e2d20',
      '#854a00',
      '#863b70',
      '#484dae',
    ]);
  });

  it('give credo’s own colour steel’s ten shades, before a company is known and in the console', () => {
    expect(tenOf(CREDO_COLOUR)).toEqual(steel.shades);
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

  it('a phone list’s title is the level-2 heading at 26 (1.625rem), semibold as the other headings are', () => {
    const { headings } = themeOf('#2f7d6d');

    expect(headings?.sizes?.h2).toMatchObject({ fontWeight: '600' });
    expect(TYPE.listTitle).toEqual({ order: 2, size: '1.625rem' });
  });
});

describe('the old app’s look, made from the tenant’s colour', () => {
  it('makes the greys at the colour’s hue, and keeps the font and the fields the same whatever the colour', () => {
    const [teal, rust] = [themeOf('#2f7d6d'), themeOf('#b4532a')];

    expect(teal.colors?.brand?.[7]).not.toBe(rust.colors?.brand?.[7]);
    expect(teal.colors?.gray).not.toEqual(rust.colors?.gray);
    expect(teal.colors?.gray).toEqual([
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
    ]);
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

    const written = credoVariables(themeOf('#2f7d6d') as never);
    expect(written.variables['--credo-text-muted']).toBe('var(--mantine-color-neutral-7)');
    expect(neutral[7]).toBe('#51625d');
    expect(contrast('#ffffff', neutral[7])).toBeGreaterThanOrEqual(4.5);
    expect(neutral[2]).toBe('#e2e8e6');
    expect(neutral[3]).toBe('#c6d0cd');
    expect(written.variables['--credo-border']).toBe('var(--mantine-color-neutral-2)');
    expect(written.variables['--credo-border-strong']).toBe('var(--mantine-color-neutral-3)');
    // A placeholder and a field's edge keep today's contrasts (4.83:1 and 2.54:1), in a grey of the colour's hue (a box to type in must be found).
    expect(colors!['gray']![5]).toBe('#627570');
    expect(colors!['gray']![4]).toBe('#96a6a1');
    expect(contrast('#ffffff', colors!['gray']![5])).toBeGreaterThanOrEqual(4.83);
    expect(contrast('#ffffff', colors!['gray']![4])).toBeGreaterThanOrEqual(2.54);
    expect(written.light['--mantine-color-dimmed']).toBe('var(--credo-text-muted)');
  });
});

describe('every colour is made from the tenant’s colour', () => {
  const written = (colour: string) => credoVariables(themeOf(colour) as never);

  it('takes the body text, the three meanings and the greys from the palette of the colour', () => {
    const theme = themeOf('#2f7d6d');
    const palette = buildPalette('#2f7d6d');

    expect(theme.black).toBe(palette.text);
    expect(theme.colors?.danger).toEqual(tenOf(palette.danger));
    expect(theme.colors?.success).toEqual(tenOf(palette.success));
    expect(theme.colors?.warning).toEqual(tenOf(palette.warning));
    expect(theme.colors?.danger?.[7]).toBe(palette.danger);
  });

  it('writes the nine department colours, the locked avatar’s ground by the palette', () => {
    const { variables } = written('#2f7d6d');
    const palette = buildPalette('#2f7d6d');

    for (let slot = 1; slot <= 9; slot += 1)
      expect(variables[`--credo-dept-${slot}`]).toBe(palette.departments[slot - 1]);
    expect(deptColour(4)).toBe('var(--credo-dept-4)');
    expect(variables['--credo-avatar-off']).toBe(palette.avatarOff);
    expect(variables['--credo-brand-tint']).toBe('var(--mantine-color-brand-0)');
    expect(themeOf('#2f7d6d').colors?.brand?.[0]).toBe(palette.tint);
    expect(variables['--credo-warning-text']).toBe('var(--mantine-color-warning-filled)');
    // One fixed orange for every client colour, a mark over the 3:1 on white.
    expect(variables['--credo-warning-dot']).toBe('#f76707');
    expect(contrast('#ffffff', '#f76707')).toBeGreaterThanOrEqual(3);
    expect(written('#2f7d6d').variables['--credo-warning-dot']).toBe('#f76707');
    expect(written('#2f7d6d').light['--mantine-color-error']).toBe(
      'var(--mantine-color-danger-text)',
    );
  });

  it('writes one red for words that reads at 4.5:1 on white and on the hover under it, over the seeded colours', () => {
    const failed = seeded(20261211, 3000).filter((colour) => {
      const { light } = written(colour);
      const red = light['--mantine-color-danger-text'];
      // The hover's ground: its wash laid over white.
      const [r, g, b, share] = light['--mantine-color-danger-light-hover']
        .match(/[\d.]+/g)!
        .map(Number);
      const ground = `#${[r, g, b]
        .map((channel) => Math.round(channel * share + 255 * (1 - share)))
        .map((channel) => channel.toString(16).padStart(2, '0'))
        .join('')}`;
      return contrast(red, '#ffffff') < 4.5 || contrast(red, ground) < 4.5;
    });
    expect(failed).toEqual([]);
  }, 60_000);

  it('writes the brand’s light chips in the text on a tint where shade 9 does not read on shade 1, and leaves the stock colours’ as Mantine reads them', () => {
    for (const colour of ['#d97757', '#ffbf00']) {
      const shades = tenOf(colour);
      expect(contrast(shades[9], shades[1])).toBeLessThan(4.5);
      const { light, variables } = written(colour);
      expect(light['--mantine-color-brand-light-color']).toBe(variables['--credo-on-brand-tint']);
      expect(
        contrast(light['--mantine-color-brand-light-color'], shades[1]),
      ).toBeGreaterThanOrEqual(4.5);
    }
    for (const { shades } of PALETTES)
      expect(written(shades[7]).light['--mantine-color-brand-light-color']).toBeUndefined();
    expect(written('#2f7d6d').light['--mantine-color-success']).toBe(
      'var(--mantine-color-success-filled)',
    );
  });

  it('writes the text on a tint as the colour where it reads there, and darkened where it does not', () => {
    expect(written('#3e618c').variables['--credo-on-brand-tint']).toBe('#3e618c');
    expect(written('#047857').variables['--credo-on-brand-tint']).toBe('#037152');
    expect(written('#ea580c').variables['--credo-on-brand-tint']).toBe('#ac3d01');
  });
});

describe('the app’s theme is the design system’s, for every company’s colour', () => {
  // A mixed colour and a stock palette's shade 7: case 1 holds over both.
  it.each(['#2f7d6d', '#9E2D20'])(
    'draws %s at shade 7, a 4-px badge, a pale row hover and a centred dialog',
    (colour) => {
      const { primaryShade, colors, components, defaultGradient } = themeOf(colour);

      expect(primaryShade).toBe(7);
      expect(colors?.brand).toEqual(tenOf(colour));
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

describe('the theme’s heading, page-title and field-label weights read WEIGHTS', () => {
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

    expect(button).toContain('--button-color: #25130d');
    expect(badge).toContain('--badge-color: #25130d');
    expect(check).toContain('--checkbox-icon-color: #25130d');
    expect(css).toContain('--mantine-color-brand-filled: var(--mantine-color-brand-7)');
    expect(css).toContain('--mantine-color-brand-filled-hover: var(--mantine-color-brand-6)');
  });

  it('a colour that reads neither text at shade 7 moves its buttons, badge and check to shade 8, hover 9, in white', () => {
    const { css, button, badge, check } = drawn('#2f8f5f');

    expect(button).toContain('--button-color: var(--mantine-color-white)');
    expect(badge).toContain('--badge-bg: var(--mantine-color-brand-8)');
    expect(check).not.toContain('--checkbox-icon-color: #');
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
    expect(style).toContain('--button-color: #25130d');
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

describe('the badge’s corners and the card’s padding are written once, read from the theme', () => {
  it('are the theme’s own sm radius and lg spacing, handed to Mantine as the one table', () => {
    const theme = themeOf('#2f7d6d');
    expect(theme.radius).toBe(RADII);
    expect(theme.spacing).toBe(SPACING);
    expect(TOKENS.badgeRadius).toBe(RADII.sm);
    expect(TOKENS.cardPadding).toBe(SPACING.lg);
    expect(theme.components?.Badge?.defaultProps).toMatchObject({ radius: theme.radius?.sm });
  });
});

describe('a box that stands one line, grown with its text, in the middle of the press', () => {
  // The theme's rule `.pressInput[data-one-line]` (theme.module.css) is on the textarea itself: the class
  // is the theme's for every Input, and the mark is the box's own, never a note box's of several rows.
  const rule = `.${classes.pressInput}[data-one-line]`;
  const drawn = () => {
    render(
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <Textarea aria-label="Name" autosize minRows={1} data-one-line />
        <Textarea aria-label="Note" autosize minRows={3} />
        <TextInput aria-label="Code" />
      </MantineProvider>,
    );
    return (name: string) => screen.getByRole('textbox', { name });
  };

  it('is selected on the textarea itself, and on no note box or one-line input', () => {
    const box = drawn();

    expect(box('Name').tagName).toBe('TEXTAREA');
    expect(box('Name').matches(rule)).toBe(true);
    expect(box('Note').matches(rule)).toBe(false);
    expect(box('Code').matches(rule)).toBe(false);
    expect(box('Note').matches(`.${classes.pressInput}`)).toBe(true);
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
});

describe('every drop-down of the app: Mantine’s Select and MultiSelect', () => {
  it('sets once in the theme: a chosen option is never pressed off, its check sits on the right, and a search with no match says so', () => {
    const { components } = themeOf('#2f7d6d', 'Nothing found');

    expect(components?.Select?.defaultProps).toEqual({
      allowDeselect: false,
      checkIconPosition: 'right',
      nothingFoundMessage: 'Nothing found',
      filter: typedOptions,
    });
    expect(components?.MultiSelect?.defaultProps).toEqual({
      checkIconPosition: 'right',
      nothingFoundMessage: 'Nothing found',
      filter: typedOptions,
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
