import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { MenuRow } from '../components/atoms/MenuRow';
import { MenuGroup } from './MenuGroup';

describe('MenuGroup', () => {
  it('holds the rows it is given, in order, as one group', () => {
    draw(
      <MenuGroup>
        <MenuRow to="/products">Products</MenuRow>
        <MenuRow to="/settings">Settings</MenuRow>
      </MenuGroup>,
    );

    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Products', 'Settings']);
    expect(links[0].parentElement).toBe(links[1].parentElement);
  });
});
