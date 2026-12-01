import { rem } from '@mantine/core';
import { readFileSync } from 'node:fs';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { SIZES } from '../../design-system/tokens';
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

  it('the camera is drawn 28 px and its press reaches 8 px past its edge, 44 px over', () => {
    draw(<PersonAvatar name="An" letters="A" place="page" onChange={vi.fn()} />);

    const css = readFileSync(`${import.meta.dirname}/PersonAvatar.module.css`, 'utf8');
    const camera = screen.getByRole('button', { name: DICTIONARIES.en.person.photoChange });
    expect(camera.className).toContain('camera');
    expect(css).toMatch(/\.camera::before \{[^}]*inset: -8px;/);
  });
});
