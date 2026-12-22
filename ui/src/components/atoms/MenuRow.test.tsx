import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IconSettings } from '@tabler/icons-react';
import { useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { ICON_SIZES } from '../../design-system/tokens';
import { MenuRow } from './MenuRow';
import { Tag } from './Tag';

/** The path the router is at. */
function Here() {
  return <p data-testid="here">{useLocation().pathname}</p>;
}

describe('MenuRow', () => {
  it('a row given another site’s address is a real link opened in a new tab, with the arrow', () => {
    draw(<MenuRow outside="https://site.example.test/">Site</MenuRow>);

    const row = screen.getByRole('link', { name: 'Site' });
    expect(row.getAttribute('href')).toBe('https://site.example.test/');
    expect(row.getAttribute('target')).toBe('_blank');
    expect(row.getAttribute('rel')).toBe('noopener noreferrer');
    expect(row.querySelector('svg')).not.toBeNull();
  });

  it('a row draws its icon, its words and the arrow, and opens its address', async () => {
    draw(
      <>
        <MenuRow icon={IconSettings} to="/settings/more">
          Settings
        </MenuRow>
        <Here />
      </>,
    );

    const row = screen.getByRole('link', { name: 'Settings' });
    expect(row.getAttribute('href')).toBe('/settings/more');
    expect(row.children).toHaveLength(3);
    expect(row.children[0].tagName.toLowerCase()).toBe('svg');
    expect(row.children[0].getAttribute('width')).toBe(String(ICON_SIZES.button));
    expect(row.children[1].textContent).toBe('Settings');
    const arrow = row.children[2];
    expect(arrow.tagName.toLowerCase()).toBe('svg');
    expect(arrow.getAttribute('width')).toBe(String(ICON_SIZES.field));
    expect(arrow.getAttribute('class')).toContain('go');

    await userEvent.click(row);
    expect(screen.getByTestId('here').textContent).toBe('/settings/more');
  });

  it('a row with no address acts when pressed, with no arrow and no icon where none is given', async () => {
    const act = vi.fn();
    draw(<MenuRow onClick={act}>Sign out</MenuRow>);

    const row = screen.getByRole('button', { name: 'Sign out' });
    expect(row.children).toHaveLength(1);
    expect(row.querySelector('svg')).toBeNull();
    await userEvent.click(row);
    expect(act).toHaveBeenCalledTimes(1);
  });

  it('a row with what sits before its arrow draws it, then the arrow, and passes hiddenFrom and the dialog mark', () => {
    draw(
      <MenuRow
        icon={IconSettings}
        end={<span>English</span>}
        opens="dialog"
        hiddenFrom="sm"
        onClick={vi.fn()}
      >
        Language
      </MenuRow>,
    );

    const row = screen.getByRole('button', { name: /Language/ });
    expect(row.getAttribute('aria-haspopup')).toBe('dialog');
    const end = row.children[2];
    expect(end.children[0].textContent).toBe('English');
    expect(end.children[1].tagName.toLowerCase()).toBe('svg');
    expect(row.className).toContain('mantine-hidden-from-sm');
  });

  it('a row in a section draws a grey line under its words and the arrow at its end, and opens its address', async () => {
    draw(
      <>
        <MenuRow inset to="/deliveries/2026-11-04/gh-1" line="Giao ngày 04/11/2026">
          GH-00010 · Nam
        </MenuRow>
        <Here />
      </>,
    );

    const row = screen.getByRole('link', { name: /GH-00010/ });
    expect(row.children).toHaveLength(2);
    expect(row.children[0].children[0].textContent).toBe('GH-00010 · Nam');
    expect(row.children[0].children[1].textContent).toBe('Giao ngày 04/11/2026');
    expect(row.children[1].tagName.toLowerCase()).toBe('svg');

    await userEvent.click(row);
    expect(screen.getByTestId('here').textContent).toBe('/deliveries/2026-11-04/gh-1');
  });

  it('a row given none of the settings list’s options draws exactly as it did: no tag, no colour, no class of theirs', () => {
    draw(
      <MenuRow icon={IconSettings} to="/settings/more" line="Grey">
        Settings
      </MenuRow>,
    );

    const row = screen.getByRole('link', { name: /Settings/ });
    expect(row.className).not.toMatch(/even|danger|tick/);
    expect(row.children[1].children).toHaveLength(2);
    expect(row.children[1].children[0].tagName.toLowerCase()).toBe('span');
    expect(row.children[1].children[0].children).toHaveLength(0);
    expect(row.querySelector('[class*="value"]')).toBeNull();
    expect(row.querySelector('input')).toBeNull();
  });

  it('a tag stands beside the name, in the name’s own block, with the grey line under both', () => {
    draw(
      <MenuRow to="/settings/branding" tag={<Tag>Root</Tag>} line="Minh Phát">
        Branding
      </MenuRow>,
    );

    const row = screen.getByRole('link', { name: /Branding/ });
    const [name, line] = row.children[0].children;
    expect(name.className).toContain('named');
    expect(name.children[0].textContent).toBe('Branding');
    expect(name.children[1].textContent).toBe('Root');
    expect(line.textContent).toBe('Minh Phát');
  });

  it('a tag with no grey line is the name’s block alone', () => {
    draw(
      <MenuRow to="/settings/branding" tag={<Tag>Root</Tag>}>
        Branding
      </MenuRow>,
    );

    expect(screen.getByRole('link').children[0].textContent).toBe('BrandingRoot');
  });

  it('a colour is drawn before the grey line, and none where the row has no line', () => {
    const { container, unmount } = draw(
      <MenuRow to="/a" swatch="#123456" line="Teal">
        Branding
      </MenuRow>,
    );
    const dot = container.querySelector('[style*="rgb(18, 52, 86)"]')!;
    expect(dot.getAttribute('aria-hidden')).toBe('true');
    expect(dot.nextElementSibling?.textContent).toBe('Teal');
    unmount();

    const bare = draw(
      <MenuRow to="/a" swatch="#123456">
        Branding
      </MenuRow>,
    );
    expect(bare.container.querySelector('[style*="rgb(18, 52, 86)"]')).toBeNull();
  });

  it('a danger row is marked, and an even row too, each by a class of its own', () => {
    draw(
      <>
        <MenuRow to="/a" danger>
          Delete
        </MenuRow>
        <MenuRow to="/b" even>
          Even
        </MenuRow>
      </>,
    );

    expect(screen.getByRole('link', { name: 'Delete' }).className).toContain('danger');
    expect(screen.getByRole('link', { name: 'Delete' }).className).not.toContain('even');
    expect(screen.getByRole('link', { name: 'Even' }).className).toContain('even');
    expect(screen.getByRole('link', { name: 'Even' }).className).not.toContain('danger');
  });

  it('a tick row is the label of its checkbox, named by its words alone, in the arrow’s place, with no grey line', async () => {
    const change = vi.fn();
    draw(
      <MenuRow icon={IconSettings} tick={{ on: false, onChange: change }} line="not drawn" to="/a">
        Branding
      </MenuRow>,
    );

    const box = screen.getByRole('checkbox', { name: 'Branding' });
    expect((box as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByText('not drawn')).toBeNull();
    expect(box.closest('label')?.className).toContain('tick');
    expect(screen.queryByRole('link')).toBeNull();

    // pressing the row anywhere ticks it
    await userEvent.click(screen.getByText('Branding'));
    expect(change).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('a ticked row reads as ticked, and unticking says so', async () => {
    const change = vi.fn();
    draw(<MenuRow tick={{ on: true, onChange: change }}>Languages</MenuRow>);

    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Languages' });
    expect(box.checked).toBe(true);
    await userEvent.click(box);
    expect(change).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('a long grey line is held to two lines beside an icon and an arrow that never shrink, with or without a colour', () => {
    draw(
      <>
        <MenuRow icon={IconSettings} to="/a" line="A long line">
          Plain
        </MenuRow>
        <MenuRow icon={IconSettings} to="/b" swatch="#3b5bdb" line="Another long line">
          Coloured
        </MenuRow>
      </>,
    );

    for (const [name, line] of [
      [/Plain/, 'A long line'],
      [/Coloured/, 'Another long line'],
    ] as const) {
      const row = screen.getByRole('link', { name });
      expect(row.children[0].getAttribute('class')).toMatch(/(^| )_icon_/);
      expect(row.children[2].getAttribute('class')).toContain('go');
      expect(screen.getByText(line).className).toContain('line');
    }
  });
});
