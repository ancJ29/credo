import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { FrameContext } from '../frame/Shell';
import { PAGES } from '../nav';
import { PageShell } from './PageShell';

const NO_RETRY = () => undefined;

describe('PageShell', () => {
  it('a back link sits above the title and a record’s status beside it', () => {
    draw(
      <PageShell
        title="Staff member"
        status="ready"
        onRetry={NO_RETRY}
        back={{ href: '/staff', children: 'Back to staff' }}
        recordStatus="inactive"
      >
        <p>Body</p>
      </PageShell>,
    );
    const link = screen.getByRole('link', { name: 'Back to staff' });
    expect(link.getAttribute('href')).toBe('/staff');
    const title = screen.getByRole('heading', { name: 'Staff member' });
    expect(link.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const chip = document.querySelector('[data-status="inactive"]')!;
    expect(chip).not.toBeNull();
    expect(chip.parentElement).toBe(title.parentElement);
    expect(screen.getByText('Body')).toBeDefined();
  });

  it('a subtitle sits tight under the title, not a gap below it', () => {
    draw(
      <PageShell title="Staff member" subtitle="NV-001" status="ready" onRetry={NO_RETRY}>
        <p>Body</p>
      </PageShell>,
    );
    const title = screen.getByRole('heading', { name: 'Staff member' });
    expect(screen.getByText('NV-001').parentElement).toBe(title.parentElement);
  });

  it('a head takes the place of the way back and the heading, whatever else the page gives', () => {
    draw(
      <PageShell
        title="Staff"
        status="ready"
        onRetry={NO_RETRY}
        back={{ href: '/x', children: 'Back' }}
        actions={<button type="button">Act</button>}
        head={<p>Head row</p>}
      >
        <p>Body</p>
      </PageShell>,
    );

    expect(screen.getByText('Head row')).toBeDefined();
    // a phone's list sits closer than a page's blocks do
    expect(screen.getByText('Head row').parentElement!.getAttribute('style')).toContain(
      '--stack-gap: var(--mantine-spacing-xs)',
    );
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Act' })).toBeNull();
    expect(screen.getByText('Body')).toBeDefined();
  });

  it('given neither, it draws neither', () => {
    draw(
      <PageShell title="Staff" status="ready" onRetry={NO_RETRY}>
        <p>Body</p>
      </PageShell>,
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(document.querySelector('[data-status]')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Staff' })).toBeDefined();
  });

  it('given no retry, a failed page still draws its retry and a press does nothing', async () => {
    draw(
      <PageShell title="Staff" status="failed">
        <p>Body</p>
      </PageShell>,
    );
    await userEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('heading', { name: 'Staff' })).toBeDefined();
    expect(screen.queryByText('Body')).toBeNull();
  });

  it('given a `card` and a way back to a kind’s list on a phone, it draws the card, the way back being the dock’s, and the stack close as a head’s is', () => {
    atWidth('phone');
    draw(
      <PageShell
        title="Staff member"
        status="ready"
        onRetry={NO_RETRY}
        back={{ href: '/staff', children: 'Back to staff' }}
        card={{ code: 'NV-001', parent: 'Staff' }}
      >
        <p>Body</p>
      </PageShell>,
    );

    expect(screen.queryByRole('link', { name: 'Back to staff' })).toBeNull();
    expect(screen.getByText('NV-001')).toBeTruthy();
    const stack = screen.getByText('Body').closest('.mantine-Stack-root') as HTMLElement;
    expect(stack.style.getPropertyValue('--stack-gap')).toContain('xs');
    expect(stack.style.getPropertyValue('padding-bottom')).toContain('--credo-press');
    expect(screen.getByTestId('record-dock')).toBeTruthy();
  });

  it('given a `card` and a way back that leads to no kind’s list (Settings), it keeps the title row’s way back and draws no dock', () => {
    atWidth('phone');
    draw(
      <PageShell
        title="Rules"
        status="ready"
        onRetry={NO_RETRY}
        back={{ href: '/settings', children: 'Back to settings' }}
        card={{ parent: 'Settings' }}
      >
        <p>Body</p>
      </PageShell>,
    );

    expect(screen.getByRole('link', { name: 'Back to settings' })).toBeTruthy();
    expect(screen.queryByTestId('record-dock')).toBeNull();
  });

  it('draws the dock’s three presses named, the list’s being the kind’s, and no dock while the record edits, its cancel staying', () => {
    atWidth('phone');
    const page = (editing: boolean) => (
      <PageShell
        title="Order"
        status="ready"
        onRetry={NO_RETRY}
        back={{ href: '/orders', children: 'Back to orders' }}
        card={{
          parent: 'Orders',
          edit: {
            edit: 'Edit',
            stop: 'Cancel',
            editing,
            onEdit: vi.fn(),
            onStop: vi.fn(),
          },
        }}
      >
        <p>Body</p>
      </PageShell>
    );
    const { rerender } = draw(page(false));
    const dock = within(screen.getByTestId('record-dock'));
    expect(dock.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(dock.getByRole('link', { name: 'Orders' }).getAttribute('href')).toBe('/orders');
    expect(dock.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/home');
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();

    rerender(page(true));
    expect(screen.queryByTestId('record-dock')).toBeNull();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });

  it('on a phone with a card and a back, a record with no edit draws no title row at all', () => {
    atWidth('phone');
    draw(
      <PageShell
        title="Order"
        status="ready"
        onRetry={NO_RETRY}
        back={{ href: '/orders', children: 'Back to orders' }}
        card={{ parent: 'Orders' }}
      >
        <p>Body</p>
      </PageShell>,
    );

    expect(screen.getByRole('heading', { name: 'Order' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Back to orders' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Edit|Cancel/ })).toBeNull();
  });

  it('on a phone a page a row of the More page opened has More before its title, and a page of the bar has none', () => {
    atWidth('phone');
    const inFrame = (path: string) =>
      draw(
        <FrameContext
          value={{
            pages: PAGES,
            links: [],
            languages: ['en'],
            onLanguage: vi.fn(),
            onSignOut: vi.fn(),
            morePath: '/more',
            pathname: path,
          }}
        >
          <PageShell title="Page" status="ready" onRetry={NO_RETRY}>
            <p>Body</p>
          </PageShell>
        </FrameContext>,
        'en',
        path,
      );
    const opened = inFrame('/products');
    expect(screen.getByRole('link', { name: 'More' }).getAttribute('href')).toBe('/more');
    opened.unmount();

    inFrame('/orders');

    expect(screen.queryByRole('link')).toBeNull();
  });

  it('on a phone a way back with long words draws the parent’s name beside its chevron, and a PC keeps the long words', () => {
    atWidth('phone');
    const phone = draw(
      <PageShell
        title="Staff member"
        status="ready"
        onRetry={NO_RETRY}
        back={{ href: '/staff', children: 'Back to the staff list' }}
      >
        <p>Body</p>
      </PageShell>,
    );
    const link = screen.getByRole('link', { name: 'Back to the staff list' });
    expect(link.textContent).toBe('Staff');
    phone.unmount();

    atWidth('wide');
    draw(
      <PageShell
        title="Staff member"
        status="ready"
        onRetry={NO_RETRY}
        back={{ href: '/staff', children: 'Back to the staff list' }}
      >
        <p>Body</p>
      </PageShell>,
    );

    expect(screen.getByRole('link', { name: 'Back to the staff list' }).textContent).toBe(
      'Back to the staff list',
    );
  });
});
