import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { GroupColumns } from './GroupColumns';

describe('GroupColumns', () => {
  it('holds the groups it is given, in order, in the one grid its stylesheet reads', () => {
    draw(
      <GroupColumns>
        <section>First</section>
        <section>Second</section>
        <section>Third</section>
      </GroupColumns>,
    );

    const groups = screen.getAllByText(/First|Second|Third/);
    expect(groups.map((group) => group.textContent)).toEqual(['First', 'Second', 'Third']);
    const grid = groups[0].parentElement;
    expect(groups.every((group) => group.parentElement === grid)).toBe(true);
    expect(grid?.className).toContain('grid');
    expect(grid?.parentElement?.className).toContain('box');
  });
});
