import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth, backToWide } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { PageState } from './PageState';

describe('PageState', () => {
  it('each state draws its title and words, at its role', () => {
    for (const state of ['forbidden', 'nothing', 'empty', 'notFound'] as const) {
      const { unmount } = draw(
        <PageState state={state} title={`Title of ${state}`}>
          {`Words of ${state}`}
        </PageState>,
      );
      const spoken = screen.getByRole('status');
      expect(screen.getByRole('heading', { name: `Title of ${state}` }), state).toBeTruthy();
      expect(spoken.textContent, state).toContain(`Words of ${state}`);
      expect(screen.queryByRole('alert'), state).toBeNull();
      unmount();
    }
  });

  it('a title sits above its words', () => {
    draw(
      <PageState state="forbidden" title="Denied">
        Ask the owner.
      </PageState>,
    );
    const title = screen.getByRole('heading', { name: 'Denied' });
    const words = screen.getByText('Ask the owner.');
    expect(title.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('loading draws the loader by its spoken name and no message', () => {
    draw(<PageState state="loading" />);
    expect(screen.getByLabelText(DICTIONARIES.en.common.loading)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('failed speaks an alert with its own words and a retry that acts', async () => {
    const onRetry = vi.fn();
    draw(<PageState state="failed" onRetry={onRetry} />);
    expect(screen.getByRole('alert').textContent).toBe(DICTIONARIES.en.common.loadFailed);
    await userEvent.click(screen.getByRole('button', { name: DICTIONARIES.en.common.retry }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('failed says the words it is given instead', () => {
    draw(
      <PageState state="failed" onRetry={vi.fn()}>
        The service is down.
      </PageState>,
    );
    expect(screen.getByRole('alert').textContent).toBe('The service is down.');
  });

  it('failed with no act offers no retry', () => {
    draw(<PageState state="failed" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('an empty list offers an add only where it is given', () => {
    const { unmount } = draw(
      <PageState state="empty" title="No staff" add={<button type="button">Add staff</button>}>
        None yet.
      </PageState>,
    );
    expect(screen.getByRole('button', { name: 'Add staff' })).toBeTruthy();
    unmount();
    draw(
      <PageState state="empty" title="No staff">
        None yet.
      </PageState>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('the retry is the default look, not the filled one', () => {
    render(
      <MantineProvider env="test">
        <PageState state="failed" onRetry={vi.fn()} />
      </MantineProvider>,
    );
    expect(screen.getByRole('button').getAttribute('data-variant')).toBe('default');
  });

  it('an empty list says a hint under its add, with one link to where it leads, and no other state does', () => {
    const hint = {
      text: 'Before adding people, set up',
      link: 'Settings › Staff',
      to: '/settings/staff',
    };
    const { unmount } = draw(
      <PageState state="empty" title="No staff" hint={hint}>
        None yet.
      </PageState>,
    );
    const link = screen.getByRole('link', { name: 'Settings › Staff' });
    expect(link.getAttribute('href')).toBe('/settings/staff');
    expect(link.parentElement?.textContent).toBe('Before adding people, set up Settings › Staff');
    unmount();
    draw(
      <PageState state="forbidden" title="Denied" hint={hint}>
        Ask the owner.
      </PageState>,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('an empty or a nothing state is centred, and the others stay at the left', () => {
    for (const [state, centred] of [
      ['empty', true],
      ['nothing', true],
      ['forbidden', false],
      ['notFound', false],
    ] as const) {
      const { unmount } = draw(<PageState state={state}>Words</PageState>);
      expect(screen.getByRole('status').getAttribute('style') ?? '', state).toContain(
        centred ? '--stack-align: center' : '--stack-align: flex-start',
      );
      unmount();
    }
  });

  it('an empty state given a mark begins with it, and no other state draws it', () => {
    const view = draw(
      <PageState state="empty" title="Nobody yet" mark={<svg data-icon="people" />}>
        Add the first.
      </PageState>,
    );
    const status = screen.getByRole('status');
    expect(status.firstElementChild?.querySelector('[data-icon="people"]')).not.toBeNull();
    view.unmount();
    draw(
      <PageState state="nothing" mark={<svg data-icon="people" />}>
        Words
      </PageState>,
    );
    expect(document.querySelector('[data-icon="people"]')).toBeNull();
  });

  it('on a phone a centred state is the phone block, its title at 18 in its class, its words and its acts under it', () => {
    atWidth('phone');
    draw(
      <PageState
        state="empty"
        title="Nobody yet"
        mark={<svg data-icon="people" />}
        add={<button type="button">Add</button>}
        hint={{ text: 'See', link: 'setup', to: '/settings' }}
      >
        Add the first.
      </PageState>,
    );
    const title = screen.getByRole('heading', { name: 'Nobody yet' });
    expect(title.getAttribute('style')).toContain('--title-fz: var(--mantine-font-size-lg)');
    expect(screen.getByRole('status').className).toContain('phone');
    expect(screen.getByText('Add the first.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'setup' })).toBeTruthy();
    backToWide();
  });

  it('on a phone a no-match is its title and one act, with no words; from 768 the state is as it was', () => {
    atWidth('phone');
    const view = draw(
      <PageState state="empty" title="Nothing found" add={<button type="button">Clear</button>} />,
    );
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();
    view.unmount();
    backToWide();
    draw(
      <PageState state="empty" title="Nothing found">
        Words
      </PageState>,
    );
    expect(
      screen.getByRole('heading', { name: 'Nothing found' }).getAttribute('style') ?? '',
    ).not.toContain('--title-fz: var(--mantine-font-size-lg)');
    expect(screen.getByRole('status').className).not.toContain('phone');
  });

  it('on a phone only the centred states change: a forbidden page stays at the left', () => {
    atWidth('phone');
    draw(
      <PageState state="forbidden" title="Denied">
        Words
      </PageState>,
    );
    expect(screen.getByRole('status').className).not.toContain('phone');
    backToWide();
  });
});
