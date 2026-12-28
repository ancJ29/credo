import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { TitleRow } from './TitleRow';

describe('TitleRow', () => {
  it('draws the title as a level-2 heading at the list title’s size, and the acts it is given at the end', () => {
    draw(<TitleRow title="Staff" acts={<button type="button">Search</button>} />);

    const title = screen.getByRole('heading', { level: 2, name: 'Staff' });
    expect(title.getAttribute('style')).toContain('--title-fz: 1.625rem');
    expect(screen.getByRole('button', { name: 'Search' })).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('holds the piece it is given on one line inside the title, the heading reading as before', () => {
    draw(<TitleRow title="Note GH-1 today" whole="GH-1" level="page" />);

    const title = screen.getByRole('heading', { level: 2, name: 'Note GH-1 today' });
    expect(screen.getByText('GH-1').className).toContain('whole');
    expect(title.textContent).toBe('Note GH-1 today');
  });

  it('draws the way back as a chevron and the parent’s name, named by its full label, 44 px to press, and no heading where it has no title', () => {
    draw(
      <TitleRow back={{ to: '/staff', label: 'Back to staff', words: 'Staff' }} />,
      'en',
      '/staff/1',
    );

    const link = screen.getByRole('link', { name: 'Back to staff' });
    expect(link.getAttribute('href')).toBe('/staff');
    expect(link.textContent).toBe('Staff');
    expect(link.style.minHeight).toBe('var(--credo-press)');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('a title beside its way back is a page title’s size (22 px) and the parent’s name stays', () => {
    draw(
      <TitleRow
        title="Add passkey"
        level="page"
        back={{ to: '/more', label: 'More', words: 'More' }}
      />,
      'en',
      '/passkey',
    );

    const title = screen.getByRole('heading', { level: 2, name: 'Add passkey' });
    expect(title.getAttribute('style') ?? '').not.toContain('--title-fz: 1.625rem');
    expect(screen.getByRole('link', { name: 'More' }).textContent).toBe('More');
  });

  it('a long title keeps the parent’s name whole, which takes at most the row and wraps inside it, the title taking a line of its own under it', () => {
    draw(
      <TitleRow
        title="Settings: Staff and their fields"
        back={{ to: '/settings', label: 'Settings', words: 'Settings' }}
      />,
      'en',
      '/settings/staff',
    );

    const link = screen.getByRole('link', { name: 'Settings' });
    expect(link.textContent).toBe('Settings');
    expect(link.style.maxWidth).toBe('100%');
    expect(link.style.whiteSpace).toBe('');
    expect(link.style.flexShrink).toBe('0');
    expect(link.lastElementChild?.getAttribute('style')).toContain('overflow-wrap: anywhere');
    expect(screen.getByRole('heading', { name: 'Settings: Staff and their fields' })).toBeDefined();
    expect(screen.getByRole('heading').getAttribute('style') ?? '').not.toContain('line-clamp');
  });

  it('with no title the way back takes the room the acts leave, not half of the row, and shrinks to break a long name inside it', () => {
    draw(
      <TitleRow
        back={{
          to: '/customers',
          label: 'Back',
          words: 'Thương mại và Dịch vụ An Phát Thịnh Vượng',
        }}
        acts={<button type="button">Edit</button>}
      />,
      'en',
      '/customers/1',
    );

    const link = screen.getByRole('link', { name: 'Back' });
    expect(link.style.maxWidth).toBe('');
    expect(link.style.flexShrink).toBe('');
    expect(link.style.minWidth).toBe('0px');
    expect(link.style.minHeight).toBe('var(--credo-press)');
  });

  it('a title takes the size of its page’s level: a form’s or a record’s is the page title’s even with no way back', () => {
    draw(<TitleRow title="Password" level="page" />);

    expect(
      screen.getByRole('heading', { name: 'Password' }).getAttribute('style') ?? '',
    ).not.toContain('1.625rem');
  });

  it('a list’s title keeps the list title’s size with a way back before it', () => {
    draw(
      <TitleRow title="Products" back={{ to: '/more', label: 'More', words: 'More' }} />,
      'en',
      '/products',
    );

    expect(screen.getByRole('heading', { name: 'Products' }).getAttribute('style')).toContain(
      '--title-fz: 1.625rem',
    );
  });

  it('a list’s title is the list title’s size and the acts reach 8 px into the page’s side; a page’s title keeps its size', () => {
    const view = draw(<TitleRow title="Staff" acts={<button type="button">Add</button>} />);
    const title = screen.getByRole('heading', { level: 2, name: 'Staff' });
    expect(title.getAttribute('style')).toContain('--title-fz: 1.625rem');
    const row = screen.getByRole('button', { name: 'Add' }).parentElement!.parentElement!;
    expect(row.style.marginInlineEnd).toBe('calc(-8px * var(--credo-scale, 1))');
    view.unmount();
    draw(<TitleRow title="Form" level="page" />);
    expect(screen.getByRole('heading', { name: 'Form' }).getAttribute('style') ?? '').not.toContain(
      '1.625rem',
    );
  });

  it('is one row of words: the way back first, then the acts (floated to the end, so they stay at the way back’s line), then the title, which moves whole under the way back where it does not fit beside it', () => {
    draw(
      <TitleRow
        title="Settings: Staff and their fields"
        back={{ to: '/settings', label: 'Settings', words: 'Settings' }}
        acts={<button type="button">Edit</button>}
      />,
      'en',
      '/settings/staff',
    );

    const row = screen.getByRole('heading').closest<HTMLElement>('[data-title-row]')!;
    const order = Array.from(row.children).map((child) => child.tagName.toLowerCase());
    expect(order).toEqual(['a', 'div', 'h2']);
    expect(row.children[1]?.className).toContain('acts');
    expect(row.getAttribute('data-titled')).toBe('true');
    expect(screen.getByRole('heading').className).toContain('title');
  });

  it('with no title the row is not marked titled, so it draws as a flex row: the way back, then the acts', () => {
    draw(
      <TitleRow
        back={{ to: '/settings', label: 'Settings', words: 'Settings' }}
        acts={<button type="button">Edit</button>}
      />,
      'en',
      '/settings/staff',
    );

    const row = document.querySelector<HTMLElement>('[data-title-row]')!;
    expect(row.hasAttribute('data-titled')).toBe(false);
    expect(Array.from(row.children).map((child) => child.tagName.toLowerCase())).toEqual([
      'a',
      'div',
    ]);
  });
});
