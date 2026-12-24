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

  it('given `last`, is marked as the last thing of its section, which draws no line under it', () => {
    draw(
      <MenuGroup framed={false} last>
        <MenuRow to="/products">Products</MenuRow>
      </MenuGroup>,
    );
    expect(screen.getByRole('link').parentElement?.className).toContain('last');
  });

  it('draws a panel of its own where framed, the default, and none where not, the rows in one column either way', () => {
    const { unmount } = draw(
      <MenuGroup>
        <MenuRow to="/products">Products</MenuRow>
        <MenuRow to="/settings">Settings</MenuRow>
      </MenuGroup>,
    );
    expect(screen.getAllByRole('link')[0].parentElement?.className).toContain('framed');
    unmount();

    draw(
      <MenuGroup framed={false}>
        <MenuRow to="/products">Products</MenuRow>
      </MenuGroup>,
    );
    const group = screen.getByRole('link').parentElement;
    expect(group?.className).not.toContain('framed');
    expect(group?.className).toContain('group');
  });
});
