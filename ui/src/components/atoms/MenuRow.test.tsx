import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IconSettings } from '@tabler/icons-react';
import { useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { ICON_SIZES } from '../../design-system/tokens';
import { MenuRow } from './MenuRow';

/** The path the router is at. */
function Here() {
  return <p data-testid="here">{useLocation().pathname}</p>;
}

describe('MenuRow', () => {
  it('a row draws its icon, its words and the arrow, and opens its address', async () => {
    draw(
      <>
        <MenuRow icon={IconSettings} to="/settings/more">
          Settings
        </MenuRow>
        <Here />
      </>,
    );

    const row = screen.getByRole('link', { name: 'Settings' });
    expect(row.getAttribute('href')).toBe('/settings/more');
    expect(row.children).toHaveLength(3);
    expect(row.children[0].tagName.toLowerCase()).toBe('svg');
    expect(row.children[0].getAttribute('width')).toBe(String(ICON_SIZES.button));
    expect(row.children[1].textContent).toBe('Settings');
    const arrow = row.children[2];
    expect(arrow.tagName.toLowerCase()).toBe('svg');
    expect(arrow.getAttribute('width')).toBe(String(ICON_SIZES.field));
    expect(arrow.getAttribute('class')).toContain('go');

    await userEvent.click(row);
    expect(screen.getByTestId('here').textContent).toBe('/settings/more');
  });

  it('a row with no address acts when pressed, with no arrow and no icon where none is given', async () => {
    const act = vi.fn();
    draw(<MenuRow onClick={act}>Sign out</MenuRow>);

    const row = screen.getByRole('button', { name: 'Sign out' });
    expect(row.children).toHaveLength(1);
    expect(row.querySelector('svg')).toBeNull();
    await userEvent.click(row);
    expect(act).toHaveBeenCalledTimes(1);
  });

  it('a row with what sits before its arrow draws it, then the arrow, and passes hiddenFrom and the dialog mark', () => {
    draw(
      <MenuRow
        icon={IconSettings}
        end={<span>English</span>}
        opens="dialog"
        hiddenFrom="sm"
        onClick={vi.fn()}
      >
        Language
      </MenuRow>,
    );

    const row = screen.getByRole('button', { name: /Language/ });
    expect(row.getAttribute('aria-haspopup')).toBe('dialog');
    const end = row.children[2];
    expect(end.children[0].textContent).toBe('English');
    expect(end.children[1].tagName.toLowerCase()).toBe('svg');
    expect(row.className).toContain('mantine-hidden-from-sm');
  });

  it('a row that a width hides takes the class that draws its own line below and none above the next row, so no line stays when it is hidden', () => {
    draw(
      <>
        <MenuRow hiddenFrom="sm" onClick={vi.fn()}>
          Language
        </MenuRow>
        <MenuRow to="/password">Change password</MenuRow>
      </>,
    );

    expect(screen.getByRole('button', { name: 'Language' }).className).toContain('below');
    expect(screen.getByRole('link', { name: 'Change password' }).className).not.toContain('below');
  });

  it('a row in a section draws a grey line under its words and the arrow at its end, and opens its address', async () => {
    draw(
      <>
        <MenuRow inset to="/deliveries/2026-11-04/gh-1" line="Giao ngày 04/11/2026">
          GH-00010 · Nam
        </MenuRow>
        <Here />
      </>,
    );

    const row = screen.getByRole('link', { name: /GH-00010/ });
    expect(row.children).toHaveLength(2);
    expect(row.children[0].children[0].textContent).toBe('GH-00010 · Nam');
    expect(row.children[0].children[1].textContent).toBe('Giao ngày 04/11/2026');
    expect(row.children[1].tagName.toLowerCase()).toBe('svg');

    await userEvent.click(row);
    expect(screen.getByTestId('here').textContent).toBe('/deliveries/2026-11-04/gh-1');
  });
});
