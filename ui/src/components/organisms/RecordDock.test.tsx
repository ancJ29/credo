import { IconClipboardList } from '@tabler/icons-react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { Providers } from '../../frame/Providers';
import { RecordDock } from './RecordDock';

const dock = (onBack = vi.fn()) => (
  <RecordDock
    back="Back"
    onBack={onBack}
    list={{ to: '/orders', label: 'Orders', icon: IconClipboardList }}
    home={{ to: '/home', label: 'Home', icon: IconClipboardList }}
  />
);

describe('RecordDock', () => {
  it('draws the back press at one end and the list’s and the home page’s presses in one pill at the other, each named', async () => {
    const onBack = vi.fn();
    draw(dock(onBack));

    const all = screen.getByTestId('record-dock').querySelectorAll('button, a');
    expect([...all].map((one) => one.getAttribute('aria-label'))).toEqual([
      'Back',
      'Orders',
      'Home',
    ]);
    expect(screen.getByRole('link', { name: 'Orders' }).getAttribute('href')).toBe('/orders');
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/home');
    expect(screen.getByRole('link', { name: 'Home' }).parentElement).toBe(
      screen.getByRole('link', { name: 'Orders' }).parentElement,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledOnce();
    // a phone refreshes by a pull: no refresh press
    expect(screen.queryByRole('button', { name: /refresh/i })).toBeNull();
  });

  it('draws plain links outside the app’s router, as the gallery does', () => {
    render(
      <Providers colour="#2f7d6d" language="en" test>
        {dock()}
      </Providers>,
    );

    expect(screen.getByRole('link', { name: 'Orders' }).getAttribute('href')).toBe('/orders');
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/home');
  });
});
