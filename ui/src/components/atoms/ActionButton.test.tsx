import { colourValues, CREDO_COLOUR, FLOW_COLOURS, type FlowColour } from '@credo/shared';
import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { IconRefresh } from '@tabler/icons-react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { themeOf } from '../../design-system/appTheme';
import { GUIDELINE } from '../../design-system/guideline';
import { PRESS, scaledPx, STATUS_BUTTON, TONES } from '../../design-system/tokens';
import { keepTextSize } from '../../textScale';
import { atWidth, backToWide } from '../../../tests/width';
import { ActionButton } from './ActionButton';
import { ActionRow } from './ActionRow';
import { NoteMark } from './NoteMark';
import { StatusBadge } from './StatusBadge';

const draw = (node: React.ReactNode) =>
  render(
    <MantineProvider theme={themeOf(CREDO_COLOUR)} env="test">
      <MemoryRouter>{node}</MemoryRouter>
    </MantineProvider>,
  );

/** The markup a bare button drew before a colour could be given: a fixed string, the button's own element. */
const BEFORE = {
  main: '<button style="--button-height: var(--button-height-sm); --button-padding-x: var(--button-padding-x-sm); --button-fz: var(--mantine-font-size-sm); --button-bg: var(--mantine-color-brand-filled); --button-hover: var(--mantine-color-brand-filled-hover); --button-color: var(--mantine-color-white); --button-bd: calc(0.0625rem * var(--mantine-scale)) solid transparent; width: fit-content; font-weight: 600;" class="mantine-focus-auto mantine-active _press_d4c859 m_77c9d27d mantine-Button-root m_87cf2631 mantine-UnstyledButton-root" data-variant="filled" data-size="sm" type="button" data-meaning="main"><span class="m_80f1301b mantine-Button-inner"><span class="m_811560b9 mantine-Button-label">Act</span></span></button>',
  other:
    '<button style="--button-height: var(--button-height-sm); --button-padding-x: var(--button-padding-x-sm); --button-fz: var(--mantine-font-size-sm); --button-bg: var(--mantine-color-default); --button-hover: var(--mantine-color-default-hover); --button-color: var(--mantine-color-default-color); --button-bd: calc(0.0625rem * var(--mantine-scale)) solid var(--mantine-color-default-border); width: fit-content; font-weight: 600;" class="mantine-focus-auto mantine-active _press_d4c859 m_77c9d27d mantine-Button-root m_87cf2631 mantine-UnstyledButton-root" data-variant="default" data-size="sm" type="button" data-meaning="other"><span class="m_80f1301b mantine-Button-inner"><span class="m_811560b9 mantine-Button-label">Act</span></span></button>',
  quiet:
    '<button style="--button-height: var(--button-height-sm); --button-padding-x: var(--button-padding-x-sm); --button-fz: var(--mantine-font-size-sm); --button-bg: transparent; --button-hover: var(--mantine-color-brand-light-hover); --button-color: var(--mantine-color-brand-light-color); --button-bd: calc(0.0625rem * var(--mantine-scale)) solid transparent; width: fit-content; font-weight: 600;" class="mantine-focus-auto mantine-active _press_d4c859 m_77c9d27d mantine-Button-root m_87cf2631 mantine-UnstyledButton-root" data-variant="subtle" data-size="sm" type="button" data-meaning="quiet"><span class="m_80f1301b mantine-Button-inner"><span class="m_811560b9 mantine-Button-label">Act</span></span></button>',
  danger:
    '<button style="--button-height: var(--button-height-sm); --button-padding-x: var(--button-padding-x-sm); --button-fz: var(--mantine-font-size-sm); --button-bg: var(--mantine-color-danger-filled); --button-hover: var(--mantine-color-danger-filled-hover); --button-color: var(--mantine-color-white); --button-bd: calc(0.0625rem * var(--mantine-scale)) solid transparent; width: fit-content; font-weight: 600;" class="mantine-focus-auto mantine-active _press_d4c859 m_77c9d27d mantine-Button-root m_87cf2631 mantine-UnstyledButton-root" data-variant="filled" data-size="sm" type="button" data-meaning="danger"><span class="m_80f1301b mantine-Button-inner"><span class="m_811560b9 mantine-Button-label">Act</span></span></button>',
} as const;

describe('ActionButton', () => {
  it('status-colors#S14: a button given no colour draws exactly as before, and none of the thirteen leaves a trace on it', () => {
    for (const meaning of ['main', 'other', 'quiet', 'danger'] as const) {
      const { unmount } = draw(
        <ActionButton meaning={meaning} actColour={undefined}>
          Act
        </ActionButton>,
      );
      expect(screen.getByRole('button').outerHTML, meaning).toBe(BEFORE[meaning]);
      unmount();
    }
  });

  it('status-colors#S14: a colour no list holds (an inherited name) leaves the button in the plain look, no colour and no trace of the name’s values', () => {
    for (const meaning of ['main', 'other'] as const) {
      const { unmount } = draw(
        <ActionButton meaning={meaning} actColour={'constructor' as FlowColour}>
          Act
        </ActionButton>,
      );
      const style = screen.getByRole('button').getAttribute('style') ?? '';
      expect(style, meaning).toContain(`--button-bg: ${STATUS_BUTTON.plain.bg}`);
      expect(style, meaning).toContain(`--button-color: ${STATUS_BUTTON.plain.text}`);
      expect(style, meaning).toContain('--button-bd: 1.5px solid transparent');
      unmount();
    }
  });

  it('status-colors#S14: a main is filled in the colour it is given and another is outlined in it, each of the thirteen, from the design’s table', () => {
    for (const colour of FLOW_COLOURS) {
      const { unmount } = draw(
        <>
          <ActionButton meaning="main" actColour={colour}>
            Filled
          </ActionButton>
          <ActionButton meaning="other" actColour={colour}>
            Outlined
          </ActionButton>
        </>,
      );
      const filled = screen.getByRole('button', { name: 'Filled' });
      const outlined = screen.getByRole('button', { name: 'Outlined' });
      expect(filled.getAttribute('data-look'), colour).toBe('filled');
      expect(outlined.getAttribute('data-look'), colour).toBe('outline');
      expect(filled.getAttribute('data-colour'), colour).toBe(colour);
      expect(outlined.getAttribute('data-colour'), colour).toBe(colour);
      const tone = colourValues(colour)!;
      const filledStyle = filled.getAttribute('style') ?? '';
      const outlinedStyle = outlined.getAttribute('style') ?? '';
      // filled: the solid as ground and edge, white words, the pressed value on hover
      expect(filledStyle, colour).toContain(`--button-bg: ${tone.solid}`);
      expect(filledStyle, colour).toContain(`--button-hover: ${tone.hover}`);
      expect(filledStyle, colour).toContain(`--button-color: ${STATUS_BUTTON.white}`);
      expect(filledStyle, colour).toContain(`--button-bd: 1.5px solid ${tone.solid}`);
      // outline: a white ground, the solid as words and edge, the tint on hover
      expect(outlinedStyle, colour).toContain(`--button-bg: ${STATUS_BUTTON.white}`);
      expect(outlinedStyle, colour).toContain(`--button-hover: ${tone.tint}`);
      expect(outlinedStyle, colour).toContain(`--button-color: ${tone.solid}`);
      expect(outlinedStyle, colour).toContain(`--button-bd: 1.5px solid ${tone.solid}`);
      unmount();
    }
  });

  it('status-colors#S14: a quiet one and a danger never take a colour', () => {
    for (const meaning of ['quiet', 'danger'] as const) {
      const { unmount } = draw(
        <ActionButton meaning={meaning} actColour="hue-4">
          Act
        </ActionButton>,
      );
      expect(screen.getByRole('button').outerHTML, meaning).toBe(BEFORE[meaning]);
      unmount();
    }
  });

  it('a quiet danger is red words with no fill, a subtle button of the danger tone, that takes no colour', () => {
    draw(
      <>
        <ActionButton meaning="quietDanger" actColour="hue-4">
          Remove
        </ActionButton>
        <ActionButton meaning="danger">Delete</ActionButton>
      </>,
    );
    const quiet = screen.getByRole('button', { name: 'Remove' });
    const filled = screen.getByRole('button', { name: 'Delete' });
    expect(quiet.getAttribute('data-meaning')).toBe('quietDanger');
    expect(quiet.getAttribute('data-variant')).toBe('subtle');
    expect(quiet.getAttribute('data-colour')).toBeNull();
    expect(quiet.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.danger}-`);
    expect(quiet.getAttribute('style') ?? '').toContain('--button-bg: transparent');
    expect(filled.getAttribute('data-variant')).toBe('filled');
  });

  it('a coloured button, and a plain one, is a link where given an address, inside the app or outside it, and keeps its look and its icon', () => {
    draw(
      <>
        <ActionButton meaning="main" actColour="success" actIcon="truck" to="/orders">
          Inside
        </ActionButton>
        <ActionButton meaning="other" actColour="hue-2" href="tel:0903111001">
          Outside
        </ActionButton>
        <ActionButton meaning="plain" to="/clients" icon={<IconRefresh aria-hidden />}>
          Plain link
        </ActionButton>
      </>,
    );

    const inside = screen.getByRole('link', { name: 'Inside' });
    expect(inside.getAttribute('href')).toBe('/orders');
    expect(inside.getAttribute('data-look')).toBe('filled');
    expect(inside.querySelector('svg')).not.toBeNull();
    const outside = screen.getByRole('link', { name: 'Outside' });
    expect(outside.getAttribute('href')).toBe('tel:0903111001');
    expect(outside.getAttribute('data-look')).toBe('outline');
    const plain = screen.getByRole('link', { name: 'Plain link' });
    expect(plain.getAttribute('data-look')).toBe('plain');
    expect(plain.getAttribute('style') ?? '').toContain(`--button-bg: ${STATUS_BUTTON.plain.bg}`);
    expect(plain.querySelector('svg')).not.toBeNull();
  });

  it('a coloured button is 48 px high on a phone as the page’s main, 44 elsewhere, and takes the width of its block where wide', () => {
    atWidth('phone');
    draw(
      <>
        <ActionButton meaning="main" actColour="info" wide>
          Main
        </ActionButton>
        <ActionButton meaning="other" actColour="info">
          Other
        </ActionButton>
      </>,
    );
    const main = screen.getByRole('button', { name: 'Main' }).getAttribute('style') ?? '';
    expect(main).toContain(`--button-height: ${scaledPx(48)}`);
    expect(main).toContain('width: 100%');
    expect(screen.getByRole('button', { name: 'Other' }).getAttribute('style') ?? '').toContain(
      `--button-height: ${PRESS}`,
    );
    backToWide();
  });

  it('at the largest text size on a phone a status button, a badge and a note’s mark grow their words, heights and icons', () => {
    atWidth('phone');
    keepTextSize('larger');
    const { container } = draw(
      <>
        <ActionButton meaning="main" actColour="info" actIcon="truck">
          Main
        </ActionButton>
        <StatusBadge status="delivered" stepIcon="check" />
        <NoteMark kind="late" />
      </>,
    );
    const button = screen.getByRole('button', { name: 'Main' });
    const style = button.getAttribute('style') ?? '';
    expect(style).toContain(`--button-fz: ${scaledPx(15)}`);
    expect(style).toContain(`--button-padding-x: ${scaledPx(12)}`);
    // the phone's button icon, 24, grown by 1.3
    expect(button.querySelector('svg')?.getAttribute('width')).toBe('31');
    const badge = container.querySelector<HTMLElement>('[data-status="delivered"]')!;
    expect(badge.getAttribute('style')).toContain(`--badge-height: ${scaledPx(26)}`);
    expect(badge.getAttribute('style')).toContain(`--badge-fz: ${scaledPx(13)}`);
    expect(badge.querySelector('svg')?.getAttribute('width')).toBe('20');
    const mark = container.querySelector<HTMLElement>('[data-mark="late"]')!;
    expect(mark.style.getPropertyValue('--mark-fz')).toBe(scaledPx(11));
    expect(mark.style.getPropertyValue('--mark-height')).toBe(scaledPx(20));
    expect(mark.querySelector('svg')?.getAttribute('width')).toBe('16');
    keepTextSize('normal');
    backToWide();
  });

  it('a coloured button presses, submits its form, takes a label and keeps its break, as any other, and a busy or held one takes no press', () => {
    const press = vi.fn();
    const sent = vi.fn((event: React.SubmitEvent) => event.preventDefault());
    draw(
      <form onSubmit={sent}>
        <ActionButton meaning="main" actColour="success" submit>
          Send
        </ActionButton>
        <ActionButton
          meaning="other"
          actColour="info"
          label="Move Rice"
          visibleFrom="sm"
          onClick={press}
        >
          Move
        </ActionButton>
        <ActionButton meaning="other" actColour="info" busy onClick={press}>
          Busy
        </ActionButton>
        <ActionButton meaning="other" actColour="info" disabled onClick={press}>
          Held
        </ActionButton>
      </form>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(sent).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Move Rice' }));
    expect(press).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Move Rice' }).className).toContain(
      'mantine-visible-from-sm',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Busy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Held' }));
    expect(press).toHaveBeenCalledTimes(1);
  });

  it('each meaning draws its look at one size and its words’ width', () => {
    const looks = [
      ['main', 'filled', false],
      ['other', 'default', false],
      ['quiet', 'subtle', false],
      ['danger', 'filled', true],
    ] as const;
    for (const [meaning, variant, red] of looks) {
      const { unmount } = draw(<ActionButton meaning={meaning}>{`Act ${meaning}`}</ActionButton>);
      const button = screen.getByRole('button', { name: `Act ${meaning}` });
      expect(button.getAttribute('data-variant'), meaning).toBe(variant);
      expect(button.getAttribute('data-size'), meaning).toBe('sm');
      expect(button.getAttribute('style') ?? '', meaning).toContain('width: fit-content');
      const danger = `--mantine-color-${TONES.danger}-`;
      expect(button.getAttribute('style') ?? '', meaning).toEqual(
        red ? expect.stringContaining(danger) : expect.not.stringContaining(danger),
      );
      unmount();
    }
  });

  it('an address makes a link, busy shows the loader and takes no second press, submit sends its form', () => {
    const { unmount } = draw(
      <ActionButton meaning="quiet" to="/clients">
        Back to clients
      </ActionButton>,
    );
    const link = screen.getByRole('link', { name: 'Back to clients' });
    expect(link.getAttribute('href')).toBe('/clients');
    expect(link.getAttribute('data-variant')).toBe('subtle');
    unmount();

    const press = vi.fn();
    const busy = draw(
      <ActionButton meaning="main" busy onClick={press}>
        Save
      </ActionButton>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button.querySelector('.mantine-Button-loader')).not.toBeNull();
    fireEvent.click(button);
    expect(press).not.toHaveBeenCalled();
    busy.unmount();

    const idle = draw(
      <ActionButton meaning="main" onClick={press} icon={<IconRefresh aria-hidden />}>
        Reload
      </ActionButton>,
    );
    expect(screen.getByRole('button', { name: 'Reload' }).querySelector('svg')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(press).toHaveBeenCalledTimes(1);
    idle.unmount();

    const off = vi.fn();
    const held = draw(
      <ActionButton meaning="other" disabled onClick={off}>
        Held
      </ActionButton>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Held' }));
    expect(off).not.toHaveBeenCalled();
    held.unmount();

    const sent = vi.fn((event: React.SubmitEvent) => event.preventDefault());
    draw(
      <form onSubmit={sent}>
        <ActionButton meaning="main" submit>
          Send
        </ActionButton>
        <ActionButton meaning="other" onClick={press}>
          Plain
        </ActionButton>
      </form>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(sent).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Plain' }));
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('an act that opens a dialog says so, and without it says nothing', () => {
    draw(
      <>
        <ActionButton meaning="quiet" opens="dialog">
          Preview
        </ActionButton>
        <ActionButton meaning="quiet">Plain</ActionButton>
      </>,
    );

    expect(screen.getByRole('button', { name: 'Preview' }).getAttribute('aria-haspopup')).toBe(
      'dialog',
    );
    expect(screen.getByRole('button', { name: 'Plain' }).hasAttribute('aria-haspopup')).toBe(false);
  });

  it('every take the contract gains is a content or a meaning, never a style', () => {
    const { takes } = GUIDELINE.contracts.find((contract) => contract.part === 'ActionButton')!;
    expect(takes.map(({ prop, is }) => `${prop}:${is}`)).toEqual([
      'meaning:meaning',
      'children:content',
      'onClick:content',
      'to:content',
      'href:content',
      'submit:meaning',
      'busy:meaning',
      'disabled:meaning',
      'icon:content',
      'label:content',
      'wide:meaning',
      'visibleFrom:meaning',
      'actColour:content',
      'actIcon:meaning',
      'opens:meaning',
      'expanded:meaning',
      // the size of an act standing beside a status button, so a person reads the two as one row's acts
      'tall:meaning',
    ]);
  });

  it('an address outside the app makes a link that leaves the router, at the meaning’s look, and the answers that follow stay put', () => {
    draw(
      <ActionButton meaning="other" href="tel:0903111001">
        Call
      </ActionButton>,
    );

    const link = screen.getByRole('link', { name: 'Call' });
    expect(link.getAttribute('href')).toBe('tel:0903111001');
    expect(link.getAttribute('data-variant')).toBe('default');
  });

  it('a wide button takes the width of its block, and the others the width of their words', () => {
    draw(
      <>
        <ActionButton meaning="main" wide>
          Wide
        </ActionButton>
        <ActionButton meaning="other">Narrow</ActionButton>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Wide' }).getAttribute('style') ?? '').toContain(
      'width: 100%',
    );
    expect(screen.getByRole('button', { name: 'Narrow' }).getAttribute('style') ?? '').toContain(
      'width: fit-content',
    );
  });

  it('on a phone, in an ActionRow, every button takes the width of the row at the full-width height', () => {
    atWidth('phone');
    draw(
      <ActionRow>
        <ActionButton meaning="other">Narrow</ActionButton>
        <ActionButton meaning="danger">Danger</ActionButton>
      </ActionRow>,
    );
    for (const name of ['Narrow', 'Danger']) {
      const button = screen.getByRole('button', { name });
      expect(button.getAttribute('style') ?? '', name).toContain('width: 100%');
      expect(button.hasAttribute('data-block'), name).toBe(true);
    }
    backToWide();
  });

  it('above a phone, in an ActionRow, a button keeps the width of its words', () => {
    atWidth('wide');
    draw(
      <ActionRow>
        <ActionButton meaning="other">Narrow</ActionButton>
      </ActionRow>,
    );
    expect(screen.getByRole('button', { name: 'Narrow' }).getAttribute('style') ?? '').toContain(
      'width: fit-content',
    );
  });

  it('a label is the name a screen reader says, where the words alone do not say which one', () => {
    draw(
      <ActionButton meaning="quiet" label="Remove Rice" onClick={() => {}}>
        Remove
      </ActionButton>,
    );
    expect(screen.getByRole('button', { name: 'Remove Rice' }).textContent).toBe('Remove');
  });
});
