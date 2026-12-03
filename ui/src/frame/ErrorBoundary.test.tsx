import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { ErrorBoundary } from './ErrorBoundary';

const words = DICTIONARIES.en;

function Broken(): never {
  throw new Error('a slip while drawing');
}

describe('the error boundary', () => {
  afterEach(() => vi.restoreAllMocks());

  it('a child that throws while it draws leaves one plain page with a button that reloads, and not a white screen', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    draw(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );

    expect((await screen.findByRole('status')).textContent).toContain(words.crash.title);
    expect(screen.getByText(words.crash.text)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.crash.reload }));

    expect(reload).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it('says it in Vietnamese too, and draws the next address afresh', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    draw(
      <>
        <Link to="/fine">fine</Link>
        <ErrorBoundary>
          <Page />
        </ErrorBoundary>
      </>,
      'vi',
    );
    expect(await screen.findByText(DICTIONARIES.vi.crash.title)).toBeTruthy();

    await userEvent.click(screen.getByRole('link', { name: 'fine' }));

    expect(await screen.findByText('it draws')).toBeTruthy();
  });

  it('set above the routes, another address does not try the broken part again: its reload alone does', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    draw(
      <>
        <Link to="/fine">fine</Link>
        <ErrorBoundary reloadOnly>
          <Page />
        </ErrorBoundary>
      </>,
      'vi',
    );
    expect(await screen.findByText(DICTIONARIES.vi.crash.title)).toBeTruthy();

    await userEvent.click(screen.getByRole('link', { name: 'fine' }));

    expect(screen.getByText(DICTIONARIES.vi.crash.title)).toBeTruthy();
    expect(screen.queryByText('it draws')).toBeNull();
  });
});

/** Throws at the first address and draws at any other. */
function Page() {
  if (useLocation().pathname === '/settings') return <Broken />;
  return <p>it draws</p>;
}
