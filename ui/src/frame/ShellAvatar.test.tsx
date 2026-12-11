import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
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
  it('draws the given name’s one letter, with no colour of its own', () => {
    const mark = header('Nguyễn Thị Lan');
    expect(mark.textContent).toBe('L');
    expect(mark.getAttribute('style')).toBeNull();
  });
});
