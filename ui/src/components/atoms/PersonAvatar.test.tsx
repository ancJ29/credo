import { rem } from '@mantine/core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { deepToneFrom, SIZES } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';
import { PersonAvatar } from './PersonAvatar';

const root = (container: HTMLElement) =>
  container.querySelector('.mantine-Avatar-root') as HTMLElement;

describe('PersonAvatar', () => {
  it('draws the letters it is given, not the name’s own initials', () => {
    const { container } = draw(<PersonAvatar name="Nguyễn Thị Lan" letters="L" place="row" />);
    expect(root(container).textContent).toBe('L');
    expect(container.querySelector('img')).toBeNull();
  });

  it('draws two letters as given', () => {
    const { container } = draw(<PersonAvatar name="Trần Hùng" letters="HT" place="row" />);
    expect(root(container).textContent).toBe('HT');
  });

  it('draws the photo, named by the person, when there is one, and the letters when there is none', () => {
    const photo = draw(
      <PersonAvatar
        name="Lê Minh Châu"
        letters="C"
        photo="data:image/png;base64,AAAA"
        place="page"
      />,
    );
    const image = photo.container.querySelector('img');
    expect(image?.getAttribute('alt')).toBe('Lê Minh Châu');
    expect(image?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    photo.unmount();
    const none = draw(<PersonAvatar name="Lê Minh Châu" letters="C" photo={null} place="page" />);
    expect(none.container.querySelector('img')).toBeNull();
    expect(root(none.container).textContent).toBe('C');
  });

  it('draws small in a table’s row, medium in a phone list’s row and large on the person’s page, and its letters are a mark the screen reader skips, its photo not', () => {
    const row = draw(<PersonAvatar name="An" letters="A" place="row" />);
    expect(root(row.container).getAttribute('style')).toContain(rem(SIZES.avatarRow));
    expect(root(row.container).getAttribute('aria-hidden')).toBe('true');
    row.unmount();
    const photo = draw(
      <PersonAvatar name="An" letters="A" photo="data:image/png;base64,AAAA" place="row" />,
    );
    expect(root(photo.container).getAttribute('aria-hidden')).toBeNull();
    photo.unmount();
    const list = draw(<PersonAvatar name="An" letters="A" place="list" />);
    expect(root(list.container).getAttribute('style')).toContain(rem(SIZES.avatarList));
    list.unmount();
    const page = draw(<PersonAvatar name="An" letters="A" place="page" />);
    expect(root(page.container).getAttribute('style')).toContain(rem(SIZES.avatarPage));
  });

  it('draws a camera at its corner only where it is given an act to change the photo, named for what it does, and the press acts', async () => {
    const none = draw(<PersonAvatar name="An" letters="A" place="page" />);
    expect(screen.queryByRole('button')).toBeNull();
    none.unmount();
    const onChange = vi.fn();
    draw(<PersonAvatar name="An" letters="A" place="page" onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: DICTIONARIES.en.person.photoChange }));
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('the camera is its own part of the avatar, drawn only where a photo can change', () => {
    draw(<PersonAvatar name="An" letters="A" place="page" onChange={vi.fn()} />);

    const camera = screen.getByRole('button', { name: DICTIONARIES.en.person.photoChange });
    expect(camera.className).toContain('camera');
  });

  it('draws its letter at the size table’s portrait letter on a phone’s page, and at the default elsewhere', () => {
    atWidth('phone');
    const phone = draw(<PersonAvatar name="An" letters="A" place="page" />);
    const letter = () => document.querySelector('.mantine-Avatar-placeholder') as HTMLElement;
    expect(letter().getAttribute('style') ?? '').toContain(`${SIZES.avatarLetterPhone}px`);
    phone.unmount();
    atWidth('wide');
    draw(<PersonAvatar name="An" letters="A" place="page" />);
    expect(letter().getAttribute('style') ?? '').not.toContain(`${SIZES.avatarLetterPhone}px`);
  });

  it('draws the letter on the deep shade of the name’s tone, never the light one', () => {
    for (const name of ['An', 'Lê Minh Châu', 'Trần Hùng', 'Nguyễn Thị Lan', 'Phạm Bảo']) {
      const { container, unmount } = draw(<PersonAvatar name={name} letters="A" place="row" />);
      const letter = container.querySelector('.mantine-Avatar-placeholder') as HTMLElement;
      expect(letter.getAttribute('style') ?? '').toContain(deepToneFrom(name).ink);
      expect(root(container).getAttribute('style') ?? '').toContain(
        deepToneFrom(name).color.replace('.', '-'),
      );
      unmount();
    }
  });
});
