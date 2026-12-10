import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { FrameContext } from '../frame/Shell';
import { PAGES } from '../nav';
import { PageShell } from './PageShell';

const NO_RETRY = () => undefined;

describe('PageShell', () => {
  it('222 case 12: a back link sits above the title and a record’s status beside it', () => {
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

  it('222 case 12: a subtitle sits tight under the title, not a gap below it', () => {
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

  it('222 case 12: given neither, it draws neither', () => {
    draw(
      <PageShell title="Staff" status="ready" onRetry={NO_RETRY}>
        <p>Body</p>
      </PageShell>,
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(document.querySelector('[data-status]')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Staff' })).toBeDefined();
  });

  it('222 case 12: given no retry, a failed page still draws its retry and a press does nothing', async () => {
    draw(
      <PageShell title="Staff" status="failed">
        <p>Body</p>
      </PageShell>,
    );
    await userEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('heading', { name: 'Staff' })).toBeDefined();
    expect(screen.queryByText('Body')).toBeNull();
  });

  it('given a `card` and a way back on a phone, it draws the record’s title row and card, the stack close as a head’s is', () => {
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

    expect(screen.getByRole('link', { name: 'Back to staff' }).textContent).toBe('Staff');
    expect(screen.getByText('NV-001')).toBeTruthy();
    const stack = screen.getByText('Body').closest('.mantine-Stack-root') as HTMLElement;
    expect(stack.style.getPropertyValue('--stack-gap')).toContain('xs');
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
