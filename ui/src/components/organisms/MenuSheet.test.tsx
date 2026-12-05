import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { en } from '../../i18n/en';
import { MenuSheet } from './MenuSheet';

const sheet = (over: Partial<Parameters<typeof MenuSheet>[0]> = {}) => (
  <MenuSheet
    opened
    onClose={vi.fn()}
    title="Lan"
    acts={[
      { label: 'Change password', to: '/password' },
      { label: 'Sign out', onClick: vi.fn() },
    ]}
    {...over}
  />
);

describe('MenuSheet', () => {
  it('draws a dialog named by the menu where it stands, with a close, a handle and a row an act, a link where it has an address', () => {
    const { container } = draw(sheet());

    const dialog = screen.getByRole('dialog', { name: 'Lan' });
    expect(container.contains(dialog)).toBe(true);
    expect(within(dialog).getByRole('button', { name: en.parts.close })).toBeDefined();
    expect(within(dialog).getByTestId('picker-handle')).toBeDefined();
    expect(within(dialog).getByRole('link', { name: 'Change password' }).getAttribute('href')).toBe(
      '/password',
    );
    expect(within(dialog).getByRole('button', { name: 'Sign out' })).toBeDefined();
  });

  it('is as tall as its rows: the drawer is given an auto height', () => {
    draw(sheet());

    const root = document.querySelector<HTMLElement>('.mantine-Drawer-root')!;
    expect(root.style.getPropertyValue('--drawer-height')).toBe('auto');
  });

  it('does a button row’s act and closes, and closes on a link row, never doing anything else', async () => {
    const onClose = vi.fn();
    const onClick = vi.fn();
    draw(
      sheet({
        onClose,
        acts: [
          { label: 'Change password', to: '/password' },
          { label: 'Sign out', onClick },
          { label: 'Nothing' },
        ],
      }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('link', { name: 'Change password' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    await userEvent.click(screen.getByRole('button', { name: 'Nothing' }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('closes by the close button and by Escape, and draws nothing while closed', async () => {
    const onClose = vi.fn();
    const { rerender } = draw(sheet({ onClose }));

    await userEvent.click(screen.getByRole('button', { name: en.parts.close }));
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);

    rerender(sheet({ opened: false }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('draws what the screen gives as `above` over its rows', () => {
    draw(sheet({ above: <p>Text size</p> }));

    const dialog = within(screen.getByRole('dialog', { name: 'Lan' }));
    const above = dialog.getByText('Text size');
    const first = dialog.getByRole('link', { name: 'Change password' });
    expect(above.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
