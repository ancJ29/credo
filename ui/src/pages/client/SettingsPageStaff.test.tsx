import { type ConfigDoc, NO_PICTURES, type TenantConfig, type UserView } from '@credo/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { ApiError, type Api } from '../../api';
import type { PageProps } from '../../page';
import { SettingsPage } from './SettingsPage';

/** The staff page stands in for the real one, which has its own tests: a press says a 403 met there. */
vi.mock('../../parts/StaffSettings', () => ({
  StaffSettings: (page: PageProps) => <button onClick={page.onForbidden}>forbidden there</button>,
}));

const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#2f7d6d',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: false,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
};
const doc: ConfigDoc = { config, version: 'v1', pictures: NO_PICTURES };
const ROOT: UserView = { name: 'root', root: true, permissions: {} };

describe('the staff group on the settings page, after a 403 there', () => {
  const page = (getConfig: Api['getConfig']) => {
    const onDoc = vi.fn();
    const onSignedOut = vi.fn();
    const apartForbidden = vi.fn();
    draw(
      <SettingsPage
        api={{ getConfig } as unknown as Api}
        doc={doc}
        onDoc={onDoc}
        onSignedOut={onSignedOut}
        onForbidden={vi.fn()}
        apart={{
          api: {} as never,
          user: ROOT,
          onSignedOut: vi.fn(),
          onForbidden: apartForbidden,
          today: () => '2026-11-28',
          shrink: vi.fn(),
        }}
      />,
      'en',
      '/settings/staff',
    );
    return { onDoc, onSignedOut, apartForbidden };
  };

  it('reads the settings again and takes them', async () => {
    const { onDoc, apartForbidden } = page(() => Promise.resolve(doc));

    await userEvent.click(await screen.findByRole('button', { name: 'forbidden there' }));

    await waitFor(() => expect(onDoc).toHaveBeenCalledWith(doc));
    expect(apartForbidden).toHaveBeenCalledOnce();
  });

  it('signs the person out where that read finds the session ended', async () => {
    const { onDoc, onSignedOut } = page(() => Promise.reject(new ApiError(401)));

    await userEvent.click(await screen.findByRole('button', { name: 'forbidden there' }));

    await waitFor(() => expect(onSignedOut).toHaveBeenCalledOnce());
    expect(onDoc).not.toHaveBeenCalled();
  });

  it('keeps the page as it is where that read fails otherwise', async () => {
    const { onDoc, onSignedOut } = page(() => Promise.reject(new ApiError(503)));

    await userEvent.click(await screen.findByRole('button', { name: 'forbidden there' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'forbidden there' })).toBeTruthy(),
    );
    expect(onDoc).not.toHaveBeenCalled();
    expect(onSignedOut).not.toHaveBeenCalled();
  });
});
