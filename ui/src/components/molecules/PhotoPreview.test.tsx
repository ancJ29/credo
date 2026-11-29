import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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
  });

  it('draws the letters twice where there is no picture', () => {
    const { container } = draw(<PhotoPreview name="Lê Minh Châu" letters="C" />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getAllByText('C')).toHaveLength(2);
  });
});
