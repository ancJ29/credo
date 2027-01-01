import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth, backToWide } from '../../tests/width';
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

describe('the header’s press on a phone', () => {
  it('draws one person icon, no letter and no arrow, and is named by the person', () => {
    atWidth('phone');
    draw(
      <Shell
        brand={brand}
        user="Nguyễn Thị Lan"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
      >
        <p>the page</p>
      </Shell>,
    );
    const press = screen.getByRole('button', { name: 'Nguyễn Thị Lan' });
    expect(press.textContent).toBe('');
    expect(press.querySelectorAll('svg')).toHaveLength(1);
    expect(press.querySelector('svg')?.getAttribute('width')).toBe('24');
    backToWide();
  });
});
