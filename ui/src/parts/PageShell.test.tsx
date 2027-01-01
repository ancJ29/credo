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

  it('given a `card` and a way back to a kind’s list on a phone, it draws the card under the top row, which holds the way back, and the stack close as a head’s is', () => {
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

    const back = within(screen.getByTestId('record-top')).getByRole('link', {
      name: 'Back to staff',
    });
    expect(back.textContent).toBe('Staff');
    expect(screen.getByText('NV-001')).toBeTruthy();
    const stack = screen.getByText('Body').closest('.mantine-Stack-root') as HTMLElement;
    expect(stack.style.getPropertyValue('--stack-gap')).toContain('xs');

  });

  it('given a `card` and a way back that leads to no kind’s list (Settings), it keeps the title row’s way back and draws no top row', () => {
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
    expect(screen.queryByTestId('record-top')).toBeNull();
  });

  const record = (editing: boolean, over: { kept?: boolean; ownBack?: boolean } = {}) => (
    <PageShell
      title="Order"
      status="ready"
      onRetry={NO_RETRY}
      back={{ href: '/orders', children: 'Back to orders' }}
      ownBack={over.ownBack}
      foot={<button>Next</button>}
      card={{
        parent: 'Orders',
        kept: over.kept,
        more: { label: 'More', acts: [{ label: 'Copy', onClick: vi.fn() }] },
        edit: { edit: 'Edit', stop: 'Cancel', editing, onEdit: vi.fn(), onStop: vi.fn() },
      }}
    >
      <p>Body</p>
    </PageShell>
  );

  it('on a phone a record holds the way back and "⋯" on top and the foot last; edited, "Hủy" alone and no foot', () => {
    atWidth('phone');
    const { rerender } = draw(record(false));
    const top = within(screen.getByTestId('record-top'));
    expect(top.getByRole('link', { name: 'Back to orders' }).getAttribute('href')).toBe('/orders');
    expect(top.getByRole('button', { name: 'More' })).toBeTruthy();
    const next = screen.getByRole('button', { name: 'Next' });
    expect(screen.getByText('Body').compareDocumentPosition(next) & 4).toBe(4);

    rerender(record(true));
    const edited = within(screen.getByTestId('record-top'));
    expect(edited.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(edited.queryByRole('button', { name: 'More' })).toBeNull();
    // the way back would drop what was typed
    expect(edited.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });

  it('keeps the way back over an edit whose typed boxes are kept', () => {
    atWidth('phone');
    draw(record(true, { kept: true }));

    expect(screen.getByRole('link', { name: 'Back to orders' })).toBeTruthy();
  });

  it('draws no top row for a page whose own foot holds the way back', () => {
    atWidth('phone');
    draw(record(false, { ownBack: true }));

    expect(screen.queryByTestId('record-top')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('on a phone with a card and a back, a record with no other act has the way back alone on top', () => {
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
    expect(screen.getByRole('link', { name: 'Back to orders' })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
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
