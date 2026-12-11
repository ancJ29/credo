import { CREDO_COLOUR } from '@credo/shared';
import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { IconRefresh } from '@tabler/icons-react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { themeOf } from '../../design-system/appTheme';
import { GUIDELINE } from '../../design-system/guideline';
import { TONES } from '../../design-system/tokens';
import { atWidth, backToWide } from '../../../tests/width';
import { ActionButton } from './ActionButton';
import { ActionRow } from './ActionRow';

const draw = (node: React.ReactNode) =>
  render(
    <MantineProvider theme={themeOf(CREDO_COLOUR)} env="test">
      <MemoryRouter>{node}</MemoryRouter>
    </MantineProvider>,
  );

describe('ActionButton', () => {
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
      'describedBy:content',
      'visibleFrom:meaning',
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
