import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { Providers } from '../frame/Providers';
import { PAGES } from '../nav';
import { PageDock } from './PageDock';

const orders = PAGES.find((page) => page.id === 'orders')!;

const routed = (entries: string[], index: number, back?: string) => {
  const router = createMemoryRouter(
    [
      { path: '/orders', element: <p>the orders</p> },
      { path: '/orders/:id', element: <PageDock kind={orders} back={back} /> },
    ],
    { initialEntries: entries, initialIndex: index },
  );
  render(
    <Providers colour="#2f7d6d" language="en" test>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
};

describe('PageDock', () => {
  it('goes back in the browser’s history where the person came from inside the app', async () => {
    const router = routed(['/orders', '/orders/5'], 1);

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(router.state.location.pathname).toBe('/orders');
    expect(screen.getByText('the orders')).toBeTruthy();
  });

  it('goes to the kind’s list where the page was opened first (a link from elsewhere, a reload)', async () => {
    const router = routed(['/orders/5'], 0);

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(router.state.location.pathname).toBe('/orders');
  });

  it('goes to the page’s own way back, not the bare list, where it was opened first', async () => {
    const router = routed(['/orders/5'], 0, '/orders?day=2026-12-01');

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(router.state.location.pathname).toBe('/orders');
    expect(router.state.location.search).toBe('?day=2026-12-01');
  });

  it('names the list by the kind and leads home', () => {
    draw(<PageDock kind={orders} />);

    expect(screen.getByRole('link', { name: 'Orders' }).getAttribute('href')).toBe('/orders');
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/home');
  });

  it('draws outside the app’s router as the gallery does, its back going nowhere', async () => {
    render(
      <Providers colour="#2f7d6d" language="en" test>
        <PageDock kind={orders} />
      </Providers>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/home');
  });
});
