import { rem } from '@mantine/core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { colourSlotOfName } from '@credo/shared';
import { SIZES, WEIGHTS } from '../../design-system/tokens';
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

  it('draws the person icon in place of the letter for a person not named yet, and the letter for any other', () => {
    const nameless = draw(<PersonAvatar name="USR-0005" letters="U" place="list" nameless />);
    expect(root(nameless.container).querySelector('svg.tabler-icon-user')).not.toBeNull();
    expect(root(nameless.container).textContent).toBe('');
    nameless.unmount();
    const named = draw(<PersonAvatar name="Lê Minh" letters="M" place="list" />);
    expect(root(named.container).querySelector('svg')).toBeNull();
  });

  it('draws the person icon about half the circle at each place, the page on a phone smaller', () => {
    const size = (place: 'row' | 'list' | 'page') => {
      const drawn = draw(<PersonAvatar name="USR-1" letters="U" place={place} nameless />);
      const px = root(drawn.container).querySelector('svg')!.getAttribute('width');
      drawn.unmount();
      return px;
    };
    expect(size('row')).toBe(String(SIZES.avatarIconRow));
    expect(size('list')).toBe(String(SIZES.avatarIconList));
    expect(size('page')).toBe(String(SIZES.avatarIconPage));
    atWidth('phone');
    expect(size('page')).toBe(String(SIZES.avatarIconPagePhone));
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

  it('draws its letter at the size table’s phone letter, semibold, on a phone’s page, and at the default elsewhere', () => {
    atWidth('phone');
    const phone = draw(<PersonAvatar name="An" letters="A" place="page" />);
    const letter = () => document.querySelector('.mantine-Avatar-placeholder') as HTMLElement;
    expect(letter().getAttribute('style') ?? '').toContain(`${SIZES.avatarLetterPhone}px`);
    expect(letter().getAttribute('style') ?? '').toContain(String(WEIGHTS.emphasis));
    expect(root(phone.container).getAttribute('style') ?? '').toContain(rem(SIZES.avatarPagePhone));
    expect(root(phone.container).getAttribute('style') ?? '').not.toContain('height');
    phone.unmount();
    atWidth('wide');
    draw(<PersonAvatar name="An" letters="A" place="page" />);
    expect(letter().getAttribute('style') ?? '').not.toContain(`${SIZES.avatarLetterPhone}px`);
  });

  it('draws the letter in white on the colour the name hashes to where no slot is given, a colour of the nine', () => {
    for (const name of ['An', 'Lê Minh Châu', 'Trần Hùng', 'Nguyễn Thị Lan', 'Phạm Bảo']) {
      const { container, unmount } = draw(<PersonAvatar name={name} letters="A" place="row" />);
      const letter = container.querySelector('.mantine-Avatar-placeholder') as HTMLElement;
      expect(letter.getAttribute('style') ?? '').toContain('--mantine-color-white');
      expect(root(container).getAttribute('style') ?? '').toContain(
        `--avatar-bg: var(--credo-dept-${colourSlotOfName(name)})`,
      );
      unmount();
    }
  });

  it('draws the colour of its department’s slot, so the avatar and the badge match, and two names of one slot draw one colour', () => {
    for (const slot of [1, 5, 9]) {
      const first = draw(<PersonAvatar name="An" letters="A" slot={slot} place="list" />);
      const second = draw(
        <PersonAvatar name="Lê Minh Châu" letters="C" slot={slot} place="list" />,
      );
      for (const { container } of [first, second]) {
        expect(root(container).getAttribute('style') ?? '').toContain(
          `--avatar-bg: var(--credo-dept-${slot})`,
        );
        const letter = container.querySelector('.mantine-Avatar-placeholder') as HTMLElement;
        expect(letter.getAttribute('style') ?? '').toContain('--mantine-color-white');
      }
      first.unmount();
      second.unmount();
    }
  });

  it('draws a person with no department as a white avatar in a 1.5-px dashed ring with a muted letter', () => {
    const { container } = draw(<PersonAvatar name="An" letters="A" slot={null} place="list" />);
    const style = root(container).getAttribute('style') ?? '';
    expect(style).toContain('1.5px dashed var(--credo-border-strong)');
    expect(style).toContain('--avatar-bg: var(--mantine-color-white)');
    expect(
      container.querySelector('.mantine-Avatar-placeholder')!.getAttribute('style') ?? '',
    ).toContain('--credo-text-muted');
    expect(container.querySelector('[aria-hidden] svg.tabler-icon-lock')).toBeNull();
  });

  it('draws a locked person pale grey with a muted letter and a small padlock at its corner, whatever their department, and a photo with the padlock too', () => {
    const letters = draw(<PersonAvatar name="An" letters="A" slot={7} locked place="list" />);
    expect(root(letters.container).getAttribute('style') ?? '').toContain(
      '--avatar-bg: var(--credo-avatar-off)',
    );
    expect(
      letters.container.querySelector('.mantine-Avatar-placeholder')!.getAttribute('style') ?? '',
    ).toContain('--credo-text-muted');
    expect(letters.container.querySelector('svg.tabler-icon-lock')).not.toBeNull();
    letters.unmount();
    const photo = draw(
      <PersonAvatar
        name="An"
        letters="A"
        photo="data:image/png;base64,AAAA"
        slot={null}
        locked
        place="row"
      />,
    );
    expect(photo.container.querySelector('svg.tabler-icon-lock')).not.toBeNull();
    expect(root(photo.container).getAttribute('style') ?? '').not.toContain('dashed');
  });

  it('draws a list avatar’s letter at the row’s name size and semibold, and no other place’s', () => {
    const list = draw(<PersonAvatar name="An" letters="A" place="list" />);
    const letter = list.container.querySelector('.mantine-Avatar-placeholder') as HTMLElement;
    expect(letter.style.fontSize).toBe('var(--mantine-font-size-md)');
    expect(letter.style.fontWeight).toBe(String(WEIGHTS.emphasis));
    list.unmount();
    const row = draw(<PersonAvatar name="An" letters="A" place="row" />);
    const small = row.container.querySelector('.mantine-Avatar-placeholder') as HTMLElement;
    expect(small.style.fontSize).toBe('');
    expect(small.style.fontWeight).toBe('');
  });
});
