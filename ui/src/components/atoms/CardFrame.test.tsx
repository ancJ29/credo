import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardFrame } from './CardFrame';

describe('CardFrame', () => {
  it('is a named section holding what it is given', () => {
    render(<CardFrame label="Nam">Rows</CardFrame>);

    const frame = screen.getByRole('region', { name: 'Nam' });
    expect(frame.tagName).toBe('SECTION');
    expect(frame.textContent).toBe('Rows');
  });
});
