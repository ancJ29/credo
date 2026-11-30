import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { TONES } from '../../design-system/tokens';
import { ActionMenu } from './ActionMenu';

const open = async (acts: Parameters<typeof ActionMenu>[0]['acts']) => {
  draw(<ActionMenu label="More" acts={acts} />);
  await userEvent.click(screen.getByRole('button', { name: 'More' }));
};

describe('ActionMenu', () => {
  it('is closed until its button is pressed, then draws each act as a menu item with its icon, in the order given', async () => {
    const change = vi.fn();
    draw(
      <ActionMenu
        label="More"
        acts={[
          { label: 'Change code', icon: <svg data-icon="key" />, onClick: change },
          { label: 'Rename', onClick: vi.fn() },
        ]}
      />,
    );
    expect(screen.queryByRole('menuitem')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'More' }));

    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['Change code', 'Rename']);
    expect(items[0].querySelector('[data-icon="key"]')).not.toBeNull();
    await userEvent.click(items[0]);
    expect(change).toHaveBeenCalledOnce();
  });

  it('is drawn where it stands, never in a portal, and placed against the window so a list’s frame cannot cut it', async () => {
    draw(
      <div data-testid="frame">
        <ActionMenu label="More" acts={[{ label: 'Change code', onClick: vi.fn() }]} />
      </div>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'More' }));

    const menu = screen.getByRole('menu');
    expect(screen.getByTestId('frame').contains(menu)).toBe(true);
    // Mantine marks a menu placed against the window, and its stylesheet makes that `position: fixed`
    expect(menu.getAttribute('data-fixed')).toBe('true');
  });

  it('puts the dangers last after a line, in the danger tone, whatever order they were given in', async () => {
    await open([
      { label: 'Mark as left', onClick: vi.fn(), danger: true },
      { label: 'Change code', onClick: vi.fn() },
    ]);

    const menu = within(screen.getByRole('menu'));
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Change code',
      'Mark as left',
    ]);
    expect(screen.getByRole('menu').querySelector('.mantine-Menu-divider')).not.toBeNull();
    expect(
      menu.getByRole('menuitem', { name: 'Mark as left' }).getAttribute('style') ?? '',
    ).toContain(`--menu-item-color: var(--mantine-color-${TONES.danger}-`);
    expect(
      menu.getByRole('menuitem', { name: 'Change code' }).getAttribute('style') ?? '',
    ).not.toContain(TONES.danger);
  });

  it('draws no line when there are only plain acts, or only dangers', async () => {
    await open([{ label: 'Change code', onClick: vi.fn() }]);
    expect(screen.getByRole('menu').querySelector('.mantine-Menu-divider')).toBeNull();
  });

  it('draws no line over a danger that stands alone', async () => {
    await open([{ label: 'Mark as left', onClick: vi.fn(), danger: true }]);
    expect(screen.getByRole('menu').querySelector('.mantine-Menu-divider')).toBeNull();
  });

  it('draws its menu where it stands, not in a portal, so a screen’s markup holds it', async () => {
    const { container } = draw(
      <ActionMenu label="More" acts={[{ label: 'Act', onClick: vi.fn() }]} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'More' }));

    expect(container.contains(screen.getByRole('menu'))).toBe(true);
  });

  it('is held open by its parent where it is given `opened`, and reports each opening and closing', async () => {
    const change = vi.fn();
    const { rerender } = draw(
      <ActionMenu
        label="More"
        acts={[{ label: 'Rename', onClick: vi.fn() }]}
        opened={false}
        onChange={change}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(change).toHaveBeenLastCalledWith(true);
    expect(screen.queryByRole('menuitem')).toBeNull();

    rerender(
      <ActionMenu
        label="More"
        acts={[{ label: 'Rename', onClick: vi.fn() }]}
        opened
        onChange={change}
      />,
    );
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeDefined();
  });
});
