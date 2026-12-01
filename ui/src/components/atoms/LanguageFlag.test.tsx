import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LanguageFlag } from './LanguageFlag';

describe('LanguageFlag', () => {
  it('draws Vietnam’s flag, named Tiếng Việt, a red field with a yellow star', () => {
    const { container } = render(<LanguageFlag language="vi" name="Tiếng Việt" />);

    expect(screen.getByRole('img', { name: 'Tiếng Việt' })).toBeTruthy();
    expect(container.querySelector('rect')?.getAttribute('fill')).toBe('#da251d');
    expect(container.querySelector('path')?.getAttribute('fill')).toBe('#ffff00');
  });

  it('draws the United Kingdom’s flag, named English, a blue field with crosses, at 22 by 15', () => {
    const { container } = render(<LanguageFlag language="en" name="English" />);

    const flag = screen.getByRole('img', { name: 'English' });
    expect(flag.getAttribute('width')).toBe('22');
    expect(flag.getAttribute('height')).toBe('15');
    expect(container.querySelector('rect')?.getAttribute('fill')).toBe('#012169');
    expect(container.querySelectorAll('path')).toHaveLength(4);
  });
});
