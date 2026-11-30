import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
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

  it('given an address outside the app it follows it as a link, and framed it wears the default look', () => {
    draw(<IconAction framed label="Call" icon={<svg />} href="tel:0903111001" />);

    const link = screen.getByRole('link', { name: 'Call' });
    expect(link.getAttribute('href')).toBe('tel:0903111001');
    expect(link.getAttribute('data-variant')).toBe('default');
  });

  it('as a record’s main act it is filled, even framed', () => {
    draw(<IconAction main framed label="Approve" icon={<svg />} onClick={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Approve' }).getAttribute('data-variant')).toBe(
      'filled',
    );
  });
});
