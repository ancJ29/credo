import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { deepToneFrom, PHONE_QUERY } from '../../design-system/tokens';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { PhotoPreview } from './PhotoPreview';

const words = DICTIONARIES.en.person;

describe('PhotoPreview', () => {
  it('draws the picture twice, the large square and the small circle, each under its words, and both named by the person', () => {
    const { container } = draw(
      <PhotoPreview name="Lê Minh Châu" letters="C" photo="data:image/png;base64,AAAA" />,
    );
    expect(screen.getAllByRole('img', { name: 'Lê Minh Châu' })).toHaveLength(2);
    expect(container.querySelectorAll('img[src="data:image/png;base64,AAAA"]')).toHaveLength(2);
    expect(screen.getByText(words.photoSquare)).toBeTruthy();
    expect(screen.getByText(words.photoSmall)).toBeTruthy();
    // F23: each label is centred under its picture and kept narrower than its column
    for (const label of [words.photoSquare, words.photoSmall]) {
      const text = screen.getByText(label);
      expect(text.style.textAlign).toBe('center');
      expect(text.style.maxWidth).toBe('120px');
    }
  });

  it('draws the letters twice where there is no picture', () => {
    const { container } = draw(<PhotoPreview name="Lê Minh Châu" letters="C" />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getAllByText('C')).toHaveLength(2);
  });

  it('draws the letters on the department’s tone, the one the page and the list draw, and on the name’s where none is given', () => {
    const { container, unmount } = draw(
      <PhotoPreview name="Lê Minh Châu" letters="C" department="Kho" />,
    );
    const tone = deepToneFrom('Kho');
    expect(tone.color).not.toBe(deepToneFrom('Lê Minh Châu').color);
    const roots = () => [...container.querySelectorAll('.mantine-Avatar-root')];
    expect(roots()).toHaveLength(2);
    for (const root of roots())
      expect(root.getAttribute('style') ?? '').toContain(tone.color.replace('.', '-'));
    unmount();
    const own = draw(<PhotoPreview name="Lê Minh Châu" letters="C" />);
    for (const root of own.container.querySelectorAll('.mantine-Avatar-root'))
      expect(root.getAttribute('style') ?? '').toContain(
        deepToneFrom('Lê Minh Châu').color.replace('.', '-'),
      );
  });

  it('says the square will be saved only once a picture is chosen, the small one’s words always', () => {
    draw(<PhotoPreview name="Lê Minh Châu" letters="C" chosen={false} />);
    expect(screen.queryByText(words.photoSquare)).toBeNull();
    expect(screen.getByText(words.photoSmall)).toBeTruthy();
  });

  it('draws the two in one row on a phone too, each in a slot as tall as the square', () => {
    const realMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = vi.fn((query: string) => ({
      ...realMatchMedia(query),
      matches: query === PHONE_QUERY,
    }));
    try {
      draw(<PhotoPreview name="Lê Minh Châu" letters="C" />);
      const slot = screen.getByText(words.photoSquare).previousElementSibling as HTMLElement;
      expect(slot.getAttribute('style')).toContain('5rem');
      expect(slot.parentElement?.parentElement?.className).not.toContain('column');
    } finally {
      window.matchMedia = realMatchMedia;
    }
  });
});
