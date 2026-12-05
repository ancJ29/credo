import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { hashFrom } from '../design-system/tokens';
import { Shell } from './Shell';

const brand = { name: 'Minh Phát', logo: 'data:image/png;base64,AAAA', logoOnColour: null };

const header = (user: string) => {
  draw(
    <Shell brand={brand} user={user} languages={['en']} onLanguage={vi.fn()} onSignOut={vi.fn()}>
      <p>the page</p>
    </Shell>,
  );
  return document.querySelector('header [aria-hidden="true"]') as HTMLElement;
};

describe('the header’s own avatar', () => {
  it('draws the given name’s one letter on the person’s own tone (later 15)', () => {
    const mark = header('Nguyễn Thị Lan');
    const { color, ink } = hashFrom('Nguyễn Thị Lan');
    expect(mark.textContent).toBe('L');
    expect(mark.style.background).toContain(`--mantine-color-${color.replace('.', '-')}`);
    expect(mark.style.color).toBe(ink);
  });
});
