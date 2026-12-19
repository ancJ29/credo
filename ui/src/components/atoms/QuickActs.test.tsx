import type { FlowColour } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { flowInk } from '../../design-system/tokens';
import { QuickActs } from './QuickActs';

describe('QuickActs', () => {
  it('draws each act as its words under an icon, a press or a link, in one group named for a reader', async () => {
    const onClick = vi.fn();
    draw(
      <QuickActs
        label="Acts"
        acts={[
          { key: 'qr', label: 'QR code', icon: <svg data-testid="qr" />, onClick },
          { key: 'call', label: 'Call', icon: <svg />, href: 'tel:0901' },
          { key: 'password', label: 'Set a password', icon: <svg />, onClick },
        ]}
      />,
    );

    const group = screen.getByRole('group', { name: 'Acts' });
    expect(group.children).toHaveLength(3);
    const press = screen.getByRole('button', { name: 'QR code' });
    expect(press.textContent).toBe('QR code');
    expect(screen.getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:0901');
    expect(screen.getByRole('button', { name: 'Set a password' }).textContent).toBe(
      'Set a password',
    );
    await userEvent.click(press);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('an act with `short` draws it in place of its words and is still named, and found, by its whole label', () => {
    draw(
      <QuickActs
        label="Acts"
        acts={[
          {
            key: 'password',
            label: 'Set a password',
            short: 'Password',
            icon: <svg />,
            onClick: vi.fn(),
          },
          { key: 'call', label: 'Call the person', short: 'Call', icon: <svg />, href: 'tel:0901' },
        ]}
      />,
    );

    expect(screen.getByRole('button', { name: 'Set a password' }).textContent).toBe('Password');
    expect(screen.getByRole('link', { name: 'Call the person' }).textContent).toBe('Call');
    expect(screen.queryByText('Set a password')).toBeNull();
  });

  it('a row of two acts has two columns and no more', () => {
    draw(
      <QuickActs
        label="Acts"
        acts={[
          { key: 'unlock', label: 'Unlock', icon: <svg />, onClick: vi.fn() },
          { key: 'call', label: 'Call', icon: <svg />, href: 'tel:0901' },
        ]}
      />,
    );

    expect(screen.getByRole('group', { name: 'Acts' }).children).toHaveLength(2);
  });

  it('leaves out an act that is only the PC’s head’s', () => {
    draw(
      <QuickActs
        label="Acts"
        acts={[
          { key: 'edit', label: 'Edit', icon: <svg />, onClick: vi.fn(), only: 'pc' },
          { key: 'call', label: 'Call', icon: <svg />, href: 'tel:0901', only: 'phone' },
          { key: 'qr', label: 'QR code', icon: <svg />, onClick: vi.fn(), tight: true },
        ]}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Acts' }).children).toHaveLength(2);
  });

  it('status-colors#S14: an act given a colour draws its icon in it and its words as before, and one given none draws exactly as before', () => {
    const { container } = draw(
      <QuickActs
        label="Acts"
        acts={[
          { key: 'a', label: 'Chốt đơn', icon: <svg />, onClick: vi.fn(), colour: 'hue-2' },
          { key: 'b', label: 'Gọi', icon: <svg />, href: 'tel:0901', colour: 'success' },
          { key: 'c', label: 'Khác', icon: <svg />, onClick: vi.fn() },
          {
            key: 'd',
            label: 'Lạ',
            icon: <svg />,
            onClick: vi.fn(),
            colour: 'constructor' as FlowColour,
          },
        ]}
      />,
    );
    const iconOf = (name: string) =>
      screen.getByRole(name === 'Gọi' ? 'link' : 'button', { name }).firstElementChild!;
    // the icon wears the design's ink for the colour, read as the browser keeps it
    const inkOf = (colour: FlowColour) => {
      const probe = document.createElement('i');
      probe.style.color = flowInk(colour)!;
      return `color: ${probe.style.color}`;
    };
    expect(inkOf('hue-2')).not.toBe('color: ');
    expect(iconOf('Chốt đơn').getAttribute('style')).toContain(inkOf('hue-2'));
    expect(iconOf('Gọi').getAttribute('style')).toContain(inkOf('success'));
    expect(iconOf('Khác').hasAttribute('style')).toBe(false);
    // a colour no list holds draws no colour
    expect(iconOf('Lạ').hasAttribute('style')).toBe(false);
    expect(container.querySelectorAll('span[style]')).toHaveLength(2);
  });
});
