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

  it('inline, it keeps a few pixels of room at its end so the italic’s last letter is not cut, and a line of its own keeps none', () => {
    const inline = draw(<Placeholder inline>No position</Placeholder>);
    expect(screen.getByText('No position').getAttribute('style')).toContain('padding-inline-end');
    inline.unmount();
    draw(<Placeholder>Nothing yet</Placeholder>);
    expect(screen.getByText('Nothing yet').getAttribute('style') ?? '').not.toContain('padding');
  });
});
