import { colourSlotOfName } from '@credo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PHONE_QUERY } from '../../design-system/tokens';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { PhotoPreview } from './PhotoPreview';

const words = DICTIONARIES.en.person;

describe('PhotoPreview', () => {
  it('draws the picture twice, the large picture and the small circle, each in a group named for it, and both named by the person', () => {
    const { container } = draw(
      <PhotoPreview name="Lê Minh Châu" letters="C" photo="data:image/png;base64,AAAA" />,
    );
    expect(screen.getAllByRole('img', { name: 'Lê Minh Châu' })).toHaveLength(2);
    expect(container.querySelectorAll('img[src="data:image/png;base64,AAAA"]')).toHaveLength(2);
    for (const name of [words.photoLarge, words.photoSmall]) {
      const group = screen.getByRole('group', { name });
      expect(group.querySelector('img')).not.toBeNull();
      // the words are the group's name, never a caption on the screen
      expect(screen.queryByText(name)).toBeNull();
    }
  });

  it('draws the letters twice where there is no picture', () => {
    const { container } = draw(<PhotoPreview name="Lê Minh Châu" letters="C" />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getAllByText('C')).toHaveLength(2);
  });

  it('draws the person icon twice, no letter, for a person not named yet', () => {
    const { container } = draw(<PhotoPreview name="NV-007" letters="U" nameless />);
    expect(container.querySelectorAll('svg.tabler-icon-user')).toHaveLength(2);
    expect(screen.queryByText('U')).toBeNull();
  });

  it('draws the letters on the department’s colour, the one the page and the list draw, and on the name’s where none is given', () => {
    const { container, unmount } = draw(<PhotoPreview name="Lê Minh Châu" letters="C" slot={4} />);
    const roots = () => [...container.querySelectorAll('.mantine-Avatar-root')];
    expect(roots()).toHaveLength(2);
    for (const root of roots())
      expect(root.getAttribute('style') ?? '').toContain('--avatar-bg: var(--credo-dept-4)');
    unmount();
    const own = draw(<PhotoPreview name="Lê Minh Châu" letters="C" />);
    for (const root of own.container.querySelectorAll('.mantine-Avatar-root'))
      expect(root.getAttribute('style') ?? '').toContain(
        `--avatar-bg: var(--credo-dept-${colourSlotOfName('Lê Minh Châu')})`,
      );
  });

  it('names the large picture as to be saved only once a picture is chosen, the small one always', () => {
    draw(<PhotoPreview name="Lê Minh Châu" letters="C" chosen={false} />);
    expect(screen.queryByRole('group', { name: words.photoLarge })).toBeNull();
    expect(screen.getByRole('group', { name: words.photoSmall })).toBeTruthy();
  });

  it('draws the two in one row on a phone too, each in a slot as tall as the large picture', () => {
    const realMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = vi.fn((query: string) => ({
      ...realMatchMedia(query),
      matches: query === PHONE_QUERY,
    }));
    try {
      draw(<PhotoPreview name="Lê Minh Châu" letters="C" />);
      const slot = screen.getByRole('group', { name: words.photoLarge });
      expect(slot.getAttribute('style')).toContain('5rem');
    } finally {
      window.matchMedia = realMatchMedia;
    }
  });
});
