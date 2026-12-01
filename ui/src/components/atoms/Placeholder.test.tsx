import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { Placeholder } from './Placeholder';

describe('Placeholder', () => {
  it('draws its words as a line of its own in italic muted text', () => {
    draw(<Placeholder>Nothing yet</Placeholder>);

    const line = screen.getByText('Nothing yet');
    expect(line.tagName).toBe('P');
    expect(line.style.fontStyle).toBe('italic');
    expect(line.style.color).toBe('var(--credo-text-muted)');
  });

  it('inline, it is a span in the line’s own size', () => {
    draw(<Placeholder inline>No position</Placeholder>);

    const line = screen.getByText('No position');
    expect(line.tagName).toBe('SPAN');
    expect(line.style.fontStyle).toBe('italic');
  });
});
