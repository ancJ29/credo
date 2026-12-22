import { ALL_SHOWN, STARTING_SHOWN, type TenantConfig, type UserView } from '@credo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { FrameContext } from '../frame/Shell';
import { PAGES } from '../nav';
import { SettingsLanding } from './SettingsLanding';

const words = DICTIONARIES.en.settings;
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

const headings = () => screen.getAllByRole('heading', { level: 3 });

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
          morePath: '/more',
          pathname: '/settings',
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
    ).toContain('--title-fz: 1.625rem');
  });

  it('drawn outside the frame has no way back to More', () => {
    atWidth('phone');
    draw(landing(), 'en', '/settings');

    expect(screen.queryByRole('link', { name: 'More' })).toBeNull();
  });

  it('draws each group’s heading in small grey capitals on a phone, and as a plain heading from 768', () => {
    atWidth('phone');
    const phone = draw(landing(), 'en', '/settings');
    expect(headings().map((heading) => heading.getAttribute('style') ?? '')[0]).toContain(
      'text-transform: uppercase',
    );
    phone.unmount();

    atWidth('rows');
    draw(landing(), 'en', '/settings');

    expect(headings()[0].getAttribute('style') ?? '').not.toContain('text-transform');
  });

  it('draws the live groups’ cards under their headings, the apart ones left out for no one signed in', () => {
    draw(landing(), 'en', '/settings');

    // the prices' and the stock's cards are always live, under Operations, whoever is signed in
    expect(headings().map((heading) => heading.textContent)).toEqual([
      words.groupsCompany,
      words.groupsOperations,
    ]);
    expect(screen.getAllByRole('link')).toHaveLength(4);
  });

  it('draws a section the root may not set no card for, each of the ten by its own tick, and every card where none is saved', () => {
    const root: UserView = { name: 'root', root: true, permissions: {} };
    const names = Object.values(words.group).map((group) => group.name);
    const cards = () => screen.queryAllByRole('link').map((link) => link.textContent ?? '');
    const has = (name: string) => cards().some((card) => card.startsWith(name));

    const none = draw(
      <SettingsLanding config={config} unsaved={[]} user={root} />,
      'en',
      '/settings',
    );
    expect(names.every(has)).toBe(true);
    none.unmount();

    const starting = draw(
      <SettingsLanding config={config} unsaved={[]} user={root} shown={STARTING_SHOWN} />,
      'en',
      '/settings',
    );
    expect(names.filter(has)).toEqual([words.group.branding.name]);
    starting.unmount();

    for (const id of Object.keys(ALL_SHOWN) as (keyof typeof ALL_SHOWN)[]) {
      const one = draw(
        <SettingsLanding
          config={config}
          unsaved={[]}
          user={root}
          shown={{ ...STARTING_SHOWN, [id]: true }}
        />,
        'en',
        '/settings',
      );
      expect(names.filter(has).sort()).toEqual(
        [...new Set([words.group.branding.name, words.group[id].name])].sort(),
      );
      one.unmount();
    }
  });

  it('holds the sections in one block, so a computer draws them side by side as columns', () => {
    draw(landing(), 'en', '/settings');

    const [company, operations] = headings().map((heading) => heading.closest('section')!);
    expect(company.parentElement?.children).toHaveLength(2);
    expect(operations.parentElement).toBe(company.parentElement);
  });
});
