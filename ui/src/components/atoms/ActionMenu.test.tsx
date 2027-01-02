import { IconTrash } from '@tabler/icons-react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { TOKENS, TONES } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';
import { pointer } from '../../../tests/pointer';
import { ActionMenu } from './ActionMenu';
import { drawInFrame } from '../../../tests/frame';

const open = async (acts: Parameters<typeof ActionMenu>[0]['acts']) => {
  draw(<ActionMenu label="More" acts={acts} />);
  await userEvent.click(screen.getByRole('button', { name: 'More' }));
};

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);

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

  it('its button is a small input’s height from 1200 and 44 px square below it', () => {
    const wide = draw(<ActionMenu label="More" acts={[{ label: 'Act', onClick: vi.fn() }]} />);
    const size = () => screen.getByRole('button', { name: 'More' }).getAttribute('style') ?? '';
    expect(size()).toContain('--ai-size: var(--ai-size-input-sm)');
    wide.unmount();
    atWidth('rows');
    draw(<ActionMenu label="More" acts={[{ label: 'Act', onClick: vi.fn() }]} />);
    expect(size()).toContain('--ai-size: var(--credo-press)');
  });

  it('on a phone the button opens a bottom sheet titled by its name, one row an act (the dangers last), a press doing the act and closing it', async () => {
    atWidth('phone');
    const rename = vi.fn();
    draw(
      <ActionMenu
        label="Row menu"
        acts={[
          { label: 'Delete', onClick: vi.fn(), danger: true },
          { label: 'Rename', onClick: rename },
        ]}
      />,
    );
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Row menu' }).getAttribute('aria-haspopup')).toBe(
      'dialog',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Row menu' }));
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByText('Row menu')).toBeDefined();
    expect(sheet.getAllByRole('button').map((row) => row.textContent)).toEqual(
      expect.arrayContaining(['Rename', 'Delete']),
    );
    await userEvent.click(sheet.getByRole('button', { name: 'Rename' }));
    expect(rename).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('review suggestion 4: the phone’s sheet is dressed as the other sheets: a grab handle a pull down closes, the name in bold as the title, and a close', async () => {
    atWidth('phone');
    draw(<ActionMenu label="Row menu" acts={[{ label: 'Rename', onClick: vi.fn() }]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Row menu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Row menu' });
    const sheet = within(dialog);

    expect(sheet.getByText('Row menu').style.fontWeight).toBe(
      String(TOKENS.dialogTitle.fontWeight),
    );
    expect(sheet.getByRole('button', { name: DICTIONARIES.en.parts.close })).toBeDefined();
    const handle = sheet.getByTestId('picker-handle');
    pointer(handle, 'pointerdown', { y: 100 });
    pointer(handle, 'pointermove', { y: 220 });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // the close closes it too
    await userEvent.click(screen.getByRole('button', { name: 'Row menu' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: DICTIONARIES.en.parts.close,
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('on a phone the sheet is held open by its parent where it is given `opened`, which hears each press and each close', async () => {
    atWidth('phone');
    const change = vi.fn();
    draw(
      <ActionMenu
        label="Row menu"
        acts={[{ label: 'Rename', onClick: vi.fn() }]}
        opened
        onChange={change}
      />,
    );
    expect(await screen.findByRole('dialog')).toBeDefined();

    await userEvent.click(screen.getByRole('button', { name: 'Row menu' }));
    expect(change).toHaveBeenLastCalledWith(false);
    await userEvent.click(screen.getByRole('button', { name: 'Rename' }));
    expect(change).toHaveBeenLastCalledWith(false);
  });

  it('a pull down of the handle of a sheet held open by its parent asks the parent to close it', async () => {
    atWidth('phone');
    const change = vi.fn();
    draw(
      <ActionMenu
        label="Row menu"
        acts={[{ label: 'Rename', onClick: vi.fn() }]}
        opened
        onChange={change}
      />,
    );
    const handle = (await screen.findByRole('dialog')).querySelector(
      '[data-testid="picker-handle"]',
    )!;
    pointer(handle, 'pointerdown', { y: 100 });
    pointer(handle, 'pointermove', { y: 220 });
    await waitFor(() => expect(change).toHaveBeenLastCalledWith(false));
  });

  it('a bare menu is the sheet alone: no button, open as its parent says at any width, each act closing it, and the dangers last', async () => {
    atWidth('wide');
    const onChange = vi.fn();
    const rename = vi.fn();
    const { rerender } = draw(
      <ActionMenu
        bare
        label="Row menu"
        opened={false}
        onChange={onChange}
        acts={[
          { label: 'Delete', onClick: vi.fn(), danger: true },
          { label: 'Rename', onClick: rename },
        ]}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(
      <ActionMenu
        bare
        label="Row menu"
        opened
        onChange={onChange}
        acts={[
          { label: 'Delete', onClick: vi.fn(), danger: true },
          { label: 'Rename', onClick: rename },
        ]}
      />,
    );
    const sheet = within(await screen.findByRole('dialog'));
    expect(sheet.getByText('Row menu')).toBeDefined();
    expect(
      sheet
        .getAllByRole('button')
        .map((row) => row.textContent)
        .filter((words) => words === 'Rename' || words === 'Delete'),
    ).toEqual(['Rename', 'Delete']);
    await userEvent.click(sheet.getByRole('button', { name: 'Rename' }));
    expect(onChange).toHaveBeenCalledWith(false);
    expect(rename).toHaveBeenCalledOnce();
  });

  it('review break 5: drawn in a frame whose window is a phone’s, it is the phone’s bottom-sheet button though the page’s window is a PC’s', () => {
    const { body, leave } = drawInFrame(
      <ActionMenu label="More" acts={[{ label: 'Rename', onClick: vi.fn() }]} />,
      true,
    );

    expect(within(body).getByRole('button', { name: 'More' }).getAttribute('aria-haspopup')).toBe(
      'dialog',
    );
    leave();
  });

  it('on a phone each row of the sheet carries its icon before its words, and a danger act is marked as one (the plain acts are not), the hairlines between acts being the stylesheet’s', async () => {
    atWidth('phone');
    const view = draw(
      <ActionMenu
        label="Row menu"
        acts={[
          { label: 'Rename', icon: <svg data-icon="pencil" />, onClick: vi.fn() },
          {
            label: 'Delete',
            icon: <IconTrash size={18} />,
            onClick: vi.fn(),
            danger: true,
          },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Row menu' }));
    const sheet = await screen.findByRole('dialog');
    expect(
      within(sheet).getByRole('button', { name: 'Rename' }).querySelector('[data-icon="pencil"]'),
    ).not.toBeNull();
    expect(within(sheet).getByRole('button', { name: 'Delete' }).hasAttribute('data-danger')).toBe(
      true,
    );
    expect(within(sheet).getByRole('button', { name: 'Rename' }).hasAttribute('data-danger')).toBe(
      false,
    );
    view.unmount();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    draw(
      <ActionMenu label="Row menu" acts={[{ label: 'Delete', onClick: vi.fn(), danger: true }]} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Row menu' }));
    expect(within(await screen.findByRole('dialog')).queryByRole('separator')).toBeNull();
  });
});
