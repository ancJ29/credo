import type { TenantConfig } from '@credo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { FrameContext } from '../frame/Shell';
import { PAGES } from '../nav';
import { SettingsLanding } from './SettingsLanding';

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

const landing = () => <SettingsLanding config={config} unsaved={[]} />;

describe('SettingsLanding', () => {
  it('on a phone, opened by a row of the More page, has More before its title, at the list title’s size', () => {
    atWidth('phone');
    draw(
      <FrameContext
        value={{
          pages: PAGES,
          links: [],
          languages: ['en'],
          onLanguage: vi.fn(),
          onSignOut: vi.fn(),
        }}
      >
        {landing()}
      </FrameContext>,
      'en',
      '/settings',
    );

    expect(screen.getByRole('link', { name: 'More' }).getAttribute('href')).toBe('/more');
    expect(
      screen.getByRole('heading', { level: 2, name: 'Settings' }).getAttribute('style'),
    ).toContain('--mantine-h1-font-size');
  });

  it('drawn outside the frame has no way back to More', () => {
    atWidth('phone');
    draw(landing(), 'en', '/settings');

    expect(screen.queryByRole('link', { name: 'More' })).toBeNull();
  });
});
