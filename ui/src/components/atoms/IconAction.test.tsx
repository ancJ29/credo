import { render, screen } from '@testing-library/react';
import { Providers } from '../../frame/Providers';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { IconAction } from './IconAction';

describe('IconAction', () => {
  it('draws its icon alone, named by its words for a reader of the screen, and pressed it acts', async () => {
    const press = vi.fn();
    draw(<IconAction label="QR code" icon={<svg data-icon="qr" />} onClick={press} />);

    const button = screen.getByRole('button', { name: 'QR code' });
    expect(button.textContent).toBe('');
    expect(button.querySelector('[data-icon="qr"]')).not.toBeNull();
    expect(button.getAttribute('data-variant')).toBe('subtle');
    await userEvent.click(button);
    expect(press).toHaveBeenCalledOnce();
  });

  it('shows its words as a tip under the pointer, drawn where it stands', async () => {
    const { container } = draw(<IconAction label="QR code" icon={<svg />} onClick={vi.fn()} />);

    await userEvent.hover(screen.getByRole('button', { name: 'QR code' }));

    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toBe('QR code');
    expect(container.contains(tip)).toBe(true);
  });

  it('on a phone a press shows no bubble, and the button keeps its name', async () => {
    atWidth('phone');
    draw(<IconAction label="QR code" icon={<svg />} onClick={vi.fn()} />);

    await userEvent.hover(screen.getByRole('button', { name: 'QR code' }));

    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('given an address outside the app it follows it as a link, and framed it wears the default look', () => {
    draw(<IconAction framed label="Call" icon={<svg />} href="tel:0903111001" />);

    const link = screen.getByRole('link', { name: 'Call' });
    expect(link.getAttribute('href')).toBe('tel:0903111001');
    expect(link.getAttribute('data-variant')).toBe('default');
  });

  it('given an address in the app it is a router link, and as the phone title row’s main act (accent) it is bare in the brand’s text colour, never filled', () => {
    draw(<IconAction accent label="Add" icon={<svg />} to="/staff/new?q=lan" />, 'en', '/staff');

    const link = screen.getByRole('link', { name: 'Add' });
    expect(link.getAttribute('href')).toBe('/staff/new?q=lan');
    expect(link.getAttribute('data-variant')).toBe('subtle');
    expect(link.getAttribute('style')).toContain('var(--credo-brand-text)');
  });

  it('outside the app’s router an address in the app is a plain link', () => {
    render(
      <Providers colour="#2f7d6d" language="en" test>
        <IconAction label="Add" icon={<svg />} to="/staff/new" />
      </Providers>,
    );

    expect(screen.getByRole('link', { name: 'Add' }).getAttribute('href')).toBe('/staff/new');
  });

  it('without accent it keeps the theme’s colour, and a main act stays filled whatever accent says', () => {
    const plain = draw(<IconAction label="Plain" icon={<svg />} onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Plain' }).getAttribute('style') ?? '').not.toContain(
      'credo-brand-text',
    );
    plain.unmount();
    draw(<IconAction main accent label="Main" icon={<svg />} onClick={vi.fn()} />);
    const main = screen.getByRole('button', { name: 'Main' });
    expect(main.getAttribute('data-variant')).toBe('filled');
    expect(main.getAttribute('style') ?? '').not.toContain('credo-brand-text');
  });

  it('may be held, busy or open in place, and without those it draws as before', async () => {
    const press = vi.fn();
    const plain = draw(<IconAction label="Act" icon={<svg />} onClick={press} />);
    const bare = screen.getByRole('button', { name: 'Act' });
    expect(bare.hasAttribute('disabled')).toBe(false);
    expect(bare.hasAttribute('data-loading')).toBe(false);
    expect(bare.hasAttribute('aria-expanded')).toBe(false);
    plain.unmount();

    draw(<IconAction label="Act" icon={<svg />} onClick={press} disabled busy expanded />);
    const held = screen.getByRole('button', { name: 'Act' });
    expect(held.hasAttribute('disabled')).toBe(true);
    expect(held.hasAttribute('data-loading')).toBe(true);
    expect(held.getAttribute('aria-expanded')).toBe('true');
    await userEvent.click(held);
    expect(press).not.toHaveBeenCalled();
  });

  it('is 44 px square on a phone and a tablet and the height of a small input from 1200', () => {
    const wide = draw(<IconAction label="Act" icon={<svg />} onClick={vi.fn()} />);
    const size = () => screen.getByRole('button', { name: 'Act' }).getAttribute('style') ?? '';
    expect(size()).toContain('--ai-size: var(--ai-size-input-sm)');
    wide.unmount();
    atWidth('phone');
    draw(<IconAction label="Act" icon={<svg />} onClick={vi.fn()} />);
    expect(size()).toContain('--ai-size: var(--credo-press)');
  });

  it('is 44 px square on a tablet too', () => {
    atWidth('rows');
    draw(<IconAction label="Act" icon={<svg />} onClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Act' }).getAttribute('style') ?? '').toContain(
      '--ai-size: var(--credo-press)',
    );
  });

  it('as a record’s main act it is filled, even framed', () => {
    draw(<IconAction main framed label="Approve" icon={<svg />} onClick={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Approve' }).getAttribute('data-variant')).toBe(
      'filled',
    );
  });

  it('tells a reader of the screen that a press opens a dialog only when it does', () => {
    draw(
      <>
        <IconAction label="Preview" icon={<svg />} onClick={vi.fn()} opens="dialog" />
        <IconAction label="Other" icon={<svg />} onClick={vi.fn()} />
      </>,
    );

    expect(screen.getByRole('button', { name: 'Preview' }).getAttribute('aria-haspopup')).toBe(
      'dialog',
    );
    expect(screen.getByRole('button', { name: 'Other' }).getAttribute('aria-haspopup')).toBeNull();
  });
});
