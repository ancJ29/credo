import { cleanup, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { drawnLogos } from '../../logoSet';
import { HeaderLogo } from './HeaderLogo';

const DRAWN = drawnLogos('An Phat', '#b5472a');

const LOGO = '/logo.png';
const ON_COLOUR = '/logo-on-colour.png';

afterEach(cleanup);

/** What the header's mark is: the address of the picture it draws and its tile. */
function seen(white: boolean, logo?: string, logoOnColour?: string, drawn = DRAWN) {
  const { container, unmount } = draw(
    <HeaderLogo logo={logo} logoOnColour={logoOnColour} drawn={drawn} white={white} />,
  );
  const image = container.querySelector('img');
  const found = {
    src: image?.getAttribute('src') ?? null,
    tile: image?.style.backgroundColor ?? '',
  };
  unmount();
  return found;
}

describe('HeaderLogo, which logo where', () => {
  it('on the coloured header the coloured header’s logo is drawn bare where both are set', () => {
    expect(seen(false, LOGO, ON_COLOUR)).toEqual({ src: ON_COLOUR, tile: '' });
  });

  it('on the coloured header the one logo alone sits on a white tile', () => {
    const found = seen(false, LOGO, undefined);

    expect(found.src).toBe(LOGO);
    expect(found.tile).toContain('white');
  });

  it('on the coloured header the coloured header’s logo alone is drawn bare', () => {
    expect(seen(false, undefined, ON_COLOUR)).toEqual({ src: ON_COLOUR, tile: '' });
  });

  it('on the coloured header with no logo the drawn logo for it is drawn bare', () => {
    expect(seen(false)).toEqual({ src: DRAWN.onColour, tile: '' });
  });

  it('on the white header the logo is drawn, with or without the coloured header’s', () => {
    expect(seen(true, LOGO, ON_COLOUR)).toEqual({ src: LOGO, tile: '' });
    expect(seen(true, LOGO, undefined)).toEqual({ src: LOGO, tile: '' });
  });

  it('on the white header the coloured header’s logo alone is not drawn, nor is none: the drawn logo is', () => {
    expect(seen(true, undefined, ON_COLOUR)).toEqual({ src: DRAWN.logo, tile: '' });
    expect(seen(true)).toEqual({ src: DRAWN.logo, tile: '' });
  });

  it('the picture fills the stand-in’s 36-pixel square, contained, with an empty alt', () => {
    const { container } = draw(<HeaderLogo logo={LOGO} white />);
    const image = container.querySelector('img')!;

    expect(image.getAttribute('alt')).toBe('');
    expect(image.style.width).toBe('36px');
    expect(image.style.height).toBe('36px');
    expect(image.style.objectFit).toBe('contain');
  });
});

describe('HeaderLogo, a logo that fails to load', () => {
  it('draws the drawn logo, and draws a new address again', () => {
    const { container, rerender } = draw(<HeaderLogo logo="/gone.png" drawn={DRAWN} white />);
    fireEvent.error(container.querySelector('img')!);

    expect(container.querySelector('img')?.getAttribute('src')).toBe(DRAWN.logo);

    rerender(<HeaderLogo logo="/back.png" drawn={DRAWN} white />);

    expect(container.querySelector('img')?.getAttribute('src')).toBe('/back.png');
  });

  it('draws nothing where there is no drawn logo, or where the drawn one fails too', () => {
    const { container, rerender } = draw(<HeaderLogo logo="/gone.png" white />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();

    rerender(<HeaderLogo logo="/gone2.png" drawn={DRAWN} white />);
    fireEvent.error(container.querySelector('img')!);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
  });
});
