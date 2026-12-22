import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { MenuRow } from './MenuRow';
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

  it('holds the rows of a group that draws no panel of its own, as it holds a framed one', () => {
    draw(
      <MenuGroup framed={false}>
        <MenuRow to="/products">Products</MenuRow>
        <MenuRow to="/settings">Settings</MenuRow>
      </MenuGroup>,
    );

    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Products', 'Settings']);
    expect(links[0].parentElement).toBe(links[1].parentElement);
  });

  it('sets its rows in two columns where asked, and draws no such class where not', () => {
    const { unmount } = draw(
      <MenuGroup columns={2}>
        <MenuRow to="/products">Products</MenuRow>
        <MenuRow to="/settings">Settings</MenuRow>
      </MenuGroup>,
    );
    expect(screen.getAllByRole('link')[0].parentElement?.className).toContain('twice');
    unmount();

    draw(
      <MenuGroup>
        <MenuRow to="/products">Products</MenuRow>
      </MenuGroup>,
    );
    expect(screen.getByRole('link').parentElement?.className).not.toContain('twice');
  });
});
