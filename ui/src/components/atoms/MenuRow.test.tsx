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
  it('231 case 9: a row draws its icon, its words and the arrow, and opens its address', async () => {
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
    expect(row.children[0].getAttribute('width')).toBe('20');
    expect(row.children[1].textContent).toBe('Settings');
    const arrow = row.children[2];
    expect(arrow.tagName.toLowerCase()).toBe('svg');
    expect(arrow.getAttribute('width')).toBe(String(ICON_SIZES.field));
    expect(arrow.getAttribute('class')).toContain('go');

    await userEvent.click(row);
    expect(screen.getByTestId('here').textContent).toBe('/settings/more');
  });

  it('231 case 9: a row with no address acts when pressed, with no arrow and no icon where none is given', async () => {
    const act = vi.fn();
    draw(<MenuRow onClick={act}>Sign out</MenuRow>);

    const row = screen.getByRole('button', { name: 'Sign out' });
    expect(row.children).toHaveLength(1);
    expect(row.querySelector('svg')).toBeNull();
    await userEvent.click(row);
    expect(act).toHaveBeenCalledTimes(1);
  });
});
